import { memo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  FileSignature,
  MapPin,
  Package,
  Phone,
  QrCode,
} from "../../shared/ui/icons";
import { useMarketHandover } from "../../shared/api/hooks/useMarketHandover";
import { formatPhone } from "../../shared/helpers/formatPhone";
import { formatMoment } from "../../shared/lib/returnStage";
import { summarizeProducts } from "../../shared/lib/orderProducts";
import ReplacementBadge from "../../shared/components/replacement-badge";
import OrderEvidenceModal from "./OrderEvidenceModal";
import type { HandoverBatchOrder } from "../../shared/api/hooks/useMarketHandover";
import { EmptyState, IconTile, TABLE, cx } from "../../shared/ui/bp";

const money = (n: number) => `${Number(n || 0).toLocaleString()} so'm`;

/** Jadval katagi — dizayndagi 12/16 ichki oraliq, qator yuqoriga tekis. */
const TD = "px-4 py-3 align-top";

const RowSkeleton = () => (
  <tr className="animate-pulse border-t border-bp-border">
    {[...Array(6)].map((_, i) => (
      <td key={i} className={TD}>
        <div className="h-3.5 rounded-md bg-bp-skel" />
      </td>
    ))}
  </tr>
);

/**
 * BITTA PARTIYA ICHI — topshirilgan posilkalar, MAHSULOTLARI bilan.
 *
 * ⚠️ Market faqat O'Z partiyasini ocha oladi — bu SERVERDA qo'riqlanadi
 * (`market_id` tokendan WHERE shartiga qo'shiladi), begona sessiya 404
 * beradi. Klientda qo'shimcha tekshiruv YO'Q: ruxsatni ko'rinish
 * darajasida hal qilish IDOR'ga qarshi himoya EMAS.
 */
function BatchDetail() {
  const { sessionId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const role =
    useSelector((s: RootState) => s.roleSlice.role) ||
    localStorage.getItem("role") ||
    "";

  /**
   * ORQAGA — tarix bo'lsa tarix bo'yicha, bo'lmasa O'Z ro'yxatiga.
   *
   * ⚠️ `navigate(-1)` YOLG'IZ YETARLI EMAS. Partiya havolasi to'g'ridan
   * to'g'ri ochilsa (yangi tab, xabardagi havola, sahifa yangilansa)
   * tarixda oldingi yozuv YO'Q va `-1` foydalanuvchini ILOVADAN
   * CHIQARIB yuborardi.
   *
   * React Router birinchi yozuvni `key: "default"` bilan belgilaydi —
   * shu bo'lsa, rolga mos ro'yxatga va AYNAN «topshirilganlar» tabiga
   * qaytamiz (tab endi URL da, shuning uchun tiklanadi).
   */
  const goBack = () => {
    if (location.key !== "default") {
      navigate(-1);
      return;
    }
    const isMarketSide = role === "market" || role === "operator";
    navigate(
      isMarketSide ? "/market-returns?tab=history" : "/awaiting-market?tab=handed",
      { replace: true },
    );
  };
  const { t } = useTranslation("marketReturns");
  const { getHandoverBatch } = useMarketHandover();
  const { data, isLoading } = getHandoverBatch(sessionId);

  const orders = data?.orders ?? [];
  /**
   * Bosilgan posilka — to'liq DALIL oynasi uchun.
   *
   * ⚠️ Qatorga hammasi sig'maydi, lekin bahs chiqqanda aynan shu
   * savollar so'raladi: QANDAY topshirildi, KIM topshirdi, KIM markazga
   * qabul qilgan edi.
   */
  const [picked, setPicked] = useState<HandoverBatchOrder | null>(null);
  const session = data?.session;

  return (
    <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-4 px-4 pb-6 pt-[18px] text-bp-text sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={goBack}
          className="bp-focus flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-bp-ctl border border-bp-line bg-bp-card px-4 text-sm font-semibold text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip md:h-10"
        >
          <ArrowLeft className="size-4" />
          {t("backToHistory")}
        </button>
        <IconTile icon={<Package />} tone="gradient" size="lg" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="m-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
            {t("batchDetailTitle")}
          </h1>
          <p className="m-0 text-[13px] tabular-nums text-bp-muted">
            {t("batchOf", { count: data?.total ?? 0 })} ·{" "}
            {money(data?.total_price ?? 0)}
          </p>
        </div>

        {session?.channel === "offline" ? (
          <span className="ml-auto inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-bp-pill bg-amber-100 px-3 text-xs font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
            <FileSignature className="size-3.5 shrink-0" />
            {t("channelOffline")}
          </span>
        ) : (
          session && (
            <span className="ml-auto inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-bp-pill bg-green-100 px-3 text-xs font-semibold text-green-700 dark:bg-green-500/15 dark:text-green-300">
              <QrCode className="size-3.5 shrink-0" />
              {t("channelWeb")}
            </span>
          )
        )}
      </div>

      {/* Offline akt bo'lsa VAKIL dalili — hisobotda shu dalil so'raladi. */}
      {session?.channel === "offline" && (
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 rounded-bp-card border border-amber-600 bg-bp-warn-soft px-4 py-3 text-[13px] text-bp-warn md:px-[18px] dark:border-amber-300">
          <span className="font-semibold">
            {session.representative_name || "—"}
          </span>
          {session.representative_phone && (
            <span className="tabular-nums">
              {formatPhone(session.representative_phone)}
            </span>
          )}
          {session.override_reason && (
            <span className="italic">
              «{session.override_reason}»
            </span>
          )}
        </div>
      )}

      {/* ─────── Mobil va planshet (< 1280): karta ro'yxati, planshetda 2 ustun ─────── */}
      <div className="grid grid-cols-1 gap-2.5 rounded-bp-card border border-bp-border bg-bp-card p-3 shadow-bp-card md:grid-cols-2 xl:hidden">
        {isLoading ? (
          [...Array(4)].map((_, i) => (
            <div
              key={i}
              className="h-[148px] animate-pulse rounded-bp-in border border-bp-border bg-bp-card-2"
            />
          ))
        ) : orders.length === 0 ? (
          <div className="md:col-span-2">
            <EmptyState icon={<Package />} title={t("emptyHistory")} />
          </div>
        ) : (
          orders.map((o) => {
            const p = summarizeProducts(o.items, o.product_quantity);
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => setPicked(o)}
                className="bp-focus flex w-full min-w-0 cursor-pointer flex-col gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 px-3.5 py-3 text-left text-[13px] text-bp-text transition hover:border-bp-focus active:scale-[0.99]"
              >
                <div className="flex w-full items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-col gap-[3px]">
                    <div className="truncate text-[15px] font-semibold text-bp-text">
                      {o.customer_name || "—"}
                    </div>
                    <div className="flex items-center gap-2 text-xs tabular-nums text-bp-muted">
                      #{o.order_number}
                      <ReplacementBadge order={o} />
                    </div>
                  </div>
                  <span className="whitespace-nowrap font-semibold tabular-nums text-bp-text">
                    {money(o.total_price)}
                  </span>
                </div>
                {o.customer_phone && (
                  <a
                    href={`tel:${o.customer_phone}`}
                    className="inline-flex min-h-10 items-center gap-1.5 self-start text-[15px] font-semibold tabular-nums text-bp-brand-ink no-underline"
                  >
                    <Phone className="size-4 shrink-0 text-bp-ok" />
                    {formatPhone(o.customer_phone)}
                  </a>
                )}
                <div className="flex w-full min-w-0 flex-col gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                    {[o.region_name, o.district_name].filter(Boolean).join(", ")}
                  </span>
                  <span
                    className="flex min-w-0 items-center gap-1.5 border-t border-bp-border pt-2"
                    title={p.nameless ? t("noProductName") : p.fullText}
                  >
                    <Package className="size-3.5 shrink-0 text-bp-faint" />
                    <span className={`truncate ${p.nameless ? "text-bp-faint" : ""}`}>
                      {p.nameless
                        ? t("pcs", { count: p.totalQuantity })
                        : p.visible
                            .map((it) => `${it.name} x${it.quantity}`)
                            .join(", ")}
                      {p.hiddenCount > 0 &&
                        ` ${t("moreProducts", { count: p.hiddenCount })}`}
                    </span>
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* ─────── Desktop: jadval ─────── */}
      <div className="hidden overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card xl:block">
        <div className={TABLE.wrap}>
          <table className={cx(TABLE.table, "min-w-[900px]")}>
            <thead>
              <tr className={TABLE.headRow}>
                <th className={cx(TABLE.th, "w-14")}>
                  {t("colIndex")}
                </th>
                <th className={cx(TABLE.th, "min-w-[200px]")}>
                  {t("colCustomer")}
                </th>
                <th className={cx(TABLE.th, "min-w-[160px]")}>
                  {t("colPhone")}
                </th>
                <th className={cx(TABLE.th, "min-w-[150px]")}>
                  {t("colAddress")}
                </th>
                <th
                  className={cx(TABLE.th, "min-w-[160px]")}
                  title={t("productsHint")}
                >
                  {t("colProduct")}
                </th>
                <th className={cx(TABLE.th, "text-right")}>
                  {t("colPrice")}
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                [...Array(6)].map((_, i) => <RowSkeleton key={i} />)
              ) : orders.length === 0 ? (
                <tr className="border-t border-bp-border">
                  <td colSpan={6} className="p-0">
                    <EmptyState icon={<Package />} title={t("emptyHistory")} />
                  </td>
                </tr>
              ) : (
                orders.map((o, index) => {
                  const p = summarizeProducts(o.items, o.product_quantity);
                  return (
                    <tr
                      key={o.id}
                      onClick={() => setPicked(o)}
                      className={cx(TABLE.row, "cursor-pointer")}
                    >
                      <td className={cx(TD, "tabular-nums text-bp-faint")}>
                        {index + 1}
                      </td>
                      <td className={TD}>
                        <div className="flex min-w-0 flex-col items-start gap-[3px]">
                          <span className="block max-w-full truncate font-semibold text-bp-text">
                            {o.customer_name || "—"}
                          </span>
                          <span className="text-xs tabular-nums text-bp-muted">
                            #{o.order_number}
                          </span>
                          <ReplacementBadge order={o} />
                        </div>
                      </td>
                      <td
                        className={cx(TD, "whitespace-nowrap")}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {o.customer_phone ? (
                          <a
                            href={`tel:${o.customer_phone}`}
                            className="text-[15px] font-semibold tabular-nums text-bp-brand-ink no-underline hover:text-bp-link-hover hover:underline"
                          >
                            {formatPhone(o.customer_phone)}
                          </a>
                        ) : (
                          <span className="text-bp-faint">—</span>
                        )}
                      </td>
                      <td className={cx(TD, "text-[13px]")}>
                        <div className="font-medium text-bp-text">
                          {o.region_name || "—"}
                        </div>
                        <div className="text-xs text-bp-muted">
                          {o.district_name || "—"}
                        </div>
                      </td>
                      <td className={cx(TD, "max-w-[220px] text-[13px]")}>
                        {p.nameless ? (
                          <span
                            className="text-bp-faint"
                            title={t("noProductName")}
                          >
                            {t("pcs", { count: p.totalQuantity })}
                          </span>
                        ) : (
                          <div className="flex min-w-0 flex-col gap-0.5" title={p.fullText}>
                            {p.visible.map((it) => (
                              <div
                                key={it.name}
                                className="truncate text-bp-text"
                              >
                                {it.name}
                                <span className="ml-1 text-xs text-bp-muted">
                                  x{it.quantity}
                                </span>
                              </div>
                            ))}
                            {p.hiddenCount > 0 && (
                              <div className="text-xs text-bp-muted">
                                {t("moreProducts", { count: p.hiddenCount })}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className={cx(TD, "text-right")}>
                        <div className="whitespace-nowrap font-semibold tabular-nums text-bp-text">
                          {money(o.total_price)}
                        </div>
                        <div
                          className="mt-0.5 whitespace-nowrap text-xs tabular-nums text-bp-muted"
                          title={t("handedAt")}
                        >
                          {formatMoment(o.market_handover_at)}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <OrderEvidenceModal
        order={picked}
        session={session}
        onClose={() => setPicked(null)}
      />
    </div>
  );
}

export default memo(BatchDetail);
