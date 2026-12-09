import { memo, useCallback, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Pagination, type PaginationProps } from "antd";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ChevronRight,
  Package,
  Phone,
  RefreshCw,
  ShieldCheck,
  Store,
  Warehouse,
} from "../../../../../shared/ui/icons";
import { useMarketHandover } from "../../../../../shared/api/hooks/useMarketHandover";
import { formatPhone } from "../../../../../shared/helpers/formatPhone";
import SearchInput from "../../../../../shared/components/search-input";
import BatchList from "../../../../handovers/BatchList";
import {
  formatMoment,
  returnAgeTone,
} from "../../../../../shared/lib/returnStage";
import { useDebouncedValue } from "../../../../../shared/hooks/useDebouncedValue";
import {
  Card,
  EmptyState,
  IconTile,
  PageHeader,
  TABLE,
  TONE_SOFT,
  cx,
} from "../../../../../shared/ui/bp";

const PAGE_SIZE = 30;

/**
 * «Okean» ko'rinish bo'laklari (dizayn «AwaitingMarket»): holat yorlig'i
 * 22 px pill, jadval katagi gorizontal 10 px (8 ustun 980 px ga sig'adi),
 * statistika — telefonda ixcham qator, kattaroq ekranda karta.
 */
const CHIP =
  "inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold";
const TH = "h-10 whitespace-nowrap px-2.5 font-semibold";
const TD = "px-2.5 py-3";
const STAT =
  "flex items-center justify-between gap-3 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3 shadow-bp-card md:flex-col md:items-start md:justify-start md:gap-1.5 md:px-[18px] md:py-4";
const STAT_LABEL =
  "text-xs font-semibold uppercase tracking-[0.06em] text-bp-muted";
const STAT_VALUE =
  "whitespace-nowrap text-xl font-bold tracking-[-0.02em] tabular-nums md:text-2xl";

const money = (n?: number | null) =>
  `${Number(n ?? 0).toLocaleString("uz-UZ")} so'm`;

/** Yosh bo'yicha rang. Sinflar LITERAL (Tailwind shablondan sinf yasamaydi). */
/** Desktop skeleton — `order-view` dagi naqsh. */
const TableRowSkeleton = () => (
  <tr className="animate-pulse border-t border-bp-border">
    {[...Array(8)].map((_, i) => (
      <td key={i} className={cx(TD, "h-14")}>
        <div className="h-3.5 w-full rounded-md bg-bp-skel" />
      </td>
    ))}
  </tr>
);

/** Mobil skeleton. */
const MobileCardSkeleton = () => (
  <div className="flex animate-pulse flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card">
    <div className="flex items-center gap-2.5">
      <div className="size-8 rounded-bp-seg bg-bp-skel" />
      <div className="h-4 w-32 rounded-md bg-bp-skel" />
    </div>
    <div className="grid grid-cols-2 gap-2">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-3.5 rounded-md bg-bp-skel" />
      ))}
    </div>
  </div>
);

/**
 * XODIM NAVBATI — «Markazda, market kutilmoqda».
 *
 * ⚠️ MARKET BO'YICHA guruhlangan, POCHTA bo'yicha emas: market omborga O'Z
 * posilkalarini olishga keladi. Avval bu holat UMUMAN ko'rinmasdi (qabul
 * qilingan bekor pochta hech bir faol ro'yxatda yo'q edi), shuning uchun
 * posilkalar oylab jim qotib qolardi.
 *
 * Ko'rinish loyihaning ro'yxat naqshini ko'chiradi (`order-view`):
 * telefon/planshetda karta (`lg:hidden`), desktopda jadval (`hidden lg:block`),
 * Okean jadval sarlavhasi, skeleton yuklanish, `EmptyState`, markazlashgan
 * `Pagination`.
 */
function AwaitingMarket() {
  const navigate = useNavigate();
  const { t } = useTranslation("marketReturns");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [search, setSearch] = useState("");
  /**
   * TAB: navbat (hali topshirilmagan) yoki TOPSHIRILGANLAR tarixi.
   *
   * ⚠️ Alohida menyu bandi EMAS: ikkisi bitta ishning ikki tomoni —
   * «kim kutyapti» va «kimga berdik». Yon menyuda alohida band bo'lsa
   * xodim ikki joyni aylanib yurardi; mobil navda esa joy ham yo'q.
   *
   * ⚠️ HOLAT URL DA — partiya ichidan «Orqaga» qaytganda tab
   * tiklanishi uchun (mahalliy holat qayta mountda yo'qolardi).
   */
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: "queue" | "handed" =
    searchParams.get("tab") === "handed" ? "handed" : "queue";
  const setTab = useCallback(
    (next: "queue" | "handed") => {
      const params = new URLSearchParams(searchParams);
      if (next === "queue") params.delete("tab");
      else params.set("tab", next);
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams],
  );
  // ⚠️ Har harfda so'rov ketmasin — loyihadagi qidiruvlar debounce bilan.
  const debouncedSearch = useDebouncedValue(search, 400);

  const { getAwaitingMarkets } = useMarketHandover();
  const params = useMemo(
    () => ({
      page,
      limit,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    }),
    [page, limit, debouncedSearch],
  );
  const { data, isLoading, isFetching, refetch } = getAwaitingMarkets(params);

  const markets = data?.markets ?? [];
  const total = Number(data?.total_markets ?? 0);

  const onChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    setPage(newPage);
    if (newLimit && newLimit !== limit) setLimit(newLimit);
  };

  const open = (marketId: string) => navigate(`/awaiting-market/${marketId}`);

  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* ─────── Sarlavha ─────── */}
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <PageHeader
          icon={<Warehouse />}
          title={t("queueTitle")}
          subtitle={t("queueSubtitle")}
        />

        <div className="flex w-full items-center gap-2 md:w-auto">
          <SearchInput
            className="min-w-0 flex-1 md:w-[260px] md:flex-none"
            value={search}
            onChange={(next) => {
              setSearch(next);
              setPage(1);
            }}
            loading={isFetching && search !== debouncedSearch}
            placeholder={t("searchMarkets")}
          />
          <button
            type="button"
            aria-label={t("refresh")}
            title={t("refresh")}
            onClick={() => void refetch()}
            className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg"
          >
            <RefreshCw
              className={`size-4 ${isFetching ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* ─────── Xulosa ─────── */}
      {/* ─────── Tablar ─────── */}
      <div className="flex gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 md:self-start">
        {(["queue", "handed"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            // ⚠️ `whitespace-nowrap` — uzun nom ikkinchi qatorga tushib,
            // tab paneli qalinlashib ketardi.
            className={`bp-focus flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-[18px] text-sm font-semibold transition md:h-9 md:flex-none ${
              tab === key
                ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                : "text-bp-muted hover:text-bp-text"
            }`}
          >
            {key === "queue" ? t("tabQueue") : t("tabHandedOver")}
            {key === "queue" && total > 0 && (
              <span className={cx("inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs font-semibold bp-num", TONE_SOFT.sky)}>
                {total}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "handed" ? (
        <BatchList mode="staff" />
      ) : (
      <>
      {/* ⚠️ Plitkalar OMBORNING umumiy holati: qidiruv ularni toraytirmaydi
          (server ham shu mantiqda hisoblaydi). */}
      <div className="flex flex-col gap-2 md:grid md:grid-cols-2 md:gap-4 xl:grid-cols-4">
        <div className={STAT}>
          <div className={STAT_LABEL}>
            {t("statTotalParcels")}
          </div>
          <div className={cx(STAT_VALUE, "text-bp-text")}>
            {Number(data?.total_parcels ?? 0)}
          </div>
        </div>
        <div className={STAT}>
          <div className={STAT_LABEL}>
            {t("statWaitingMarkets")}
          </div>
          <div className={cx(STAT_VALUE, "text-bp-text")}>
            {total}
          </div>
        </div>
        {/* Omborda turgan PUL — admin uchun bu bosim o'lchovi. */}
        <div className={STAT}>
          <div className={STAT_LABEL}>
            {t("statTotalSum")}
          </div>
          <div className={cx(STAT_VALUE, "text-bp-text")}>
            {money(Number(data?.total_price ?? 0))}
          </div>
        </div>
        <div className={STAT}>
          <div className={STAT_LABEL}>
            {t("statEscalated")}
          </div>
          <div
            className={`${STAT_VALUE} ${
              Number(data?.total_escalated ?? 0) > 0
                ? "text-bp-danger"
                : "text-bp-text"
            }`}
          >
            {Number(data?.total_escalated ?? 0)}
          </div>
        </div>
      </div>

      {/* ─────── Mobil: karta ro'yxati ─────── */}
      {/* Telefonda 1 ustun, planshetda 2 ustun (dizayn «AwaitingMarketTab»). */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 lg:hidden">
        {isLoading ? (
          [...Array(4)].map((_, i) => <MobileCardSkeleton key={i} />)
        ) : markets.length === 0 ? (
          <div className="rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card md:col-span-2">
            <EmptyState icon={<Warehouse />} title={t("emptyQueue")} />
          </div>
        ) : (
          markets.map((m, index) => (
            <button
              key={m.market_id}
              type="button"
              onClick={() => open(m.market_id)}
              className="flex w-full cursor-pointer flex-col gap-2.5 rounded-bp-card border border-bp-border bg-bp-card p-3.5 text-left text-bp-text shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover active:scale-[0.99]"
            >
              <div className="flex w-full items-center gap-2.5">
                <IconTile icon={<Store />} tone="sky" size="sm" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="m-0 truncate text-[15px] font-semibold text-bp-text">
                    {m.market_name || "—"}
                  </p>
                  {/* Ism OSTIDA viloyatlar — jadvaldagidek. */}
                  <span
                    className="truncate text-xs text-bp-muted"
                    title={t("regionsHint")}
                  >
                    {m.regions || t("noRegion")}
                  </span>
                </div>
                <span className="shrink-0 text-xs tabular-nums text-bp-faint">
                  № {(page - 1) * limit + index + 1}
                </span>
                <ChevronRight className="size-4 shrink-0 text-bp-faint" />
              </div>

              <div className="flex w-full items-start justify-between gap-2.5 tabular-nums">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-bp-text">
                    <Package className="size-3.5 shrink-0 text-bp-faint" />
                    {t("parcelsCount", { count: m.parcel_count })}
                  </span>
                  <span className="text-xs text-bp-muted">
                    {t("pcs", { count: m.item_count })}
                    {m.district_count > 0 &&
                      ` · ${t("districtsCount", { count: m.district_count })}`}
                  </span>
                </div>
                <span className="whitespace-nowrap font-semibold text-bp-text">
                  {money(m.total_price)}
                </span>
              </div>

              <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
                {m.market_phone && (
                  <a
                    href={`tel:${m.market_phone}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex min-h-10 items-center gap-1.5 text-[15px] font-semibold tabular-nums text-bp-brand-ink"
                  >
                    <Phone className="size-4 shrink-0 text-bp-ok" />
                    {formatPhone(m.market_phone)}
                  </a>
                )}

                {/* Aniq sana — market bilan gaplashganda dalil kerak. */}
                <div
                  className="flex items-center gap-1 text-[13px] tabular-nums text-bp-muted"
                  title={t("oldestAgeHint")}
                >
                  <Warehouse className="size-3 shrink-0 text-bp-faint" />
                  {formatMoment(m.oldest_center_received_at)}
                  {m.newest_center_received_at !==
                    m.oldest_center_received_at && (
                    <span title={t("newestReceivedHint")}>
                      → {formatMoment(m.newest_center_received_at)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex w-full flex-wrap items-center gap-1.5 border-t border-bp-border pt-2.5">
                <span
                  className={`${CHIP} tabular-nums ${returnAgeTone(m.oldest_age_days)}`}
                  title={t("oldestAgeHint")}
                >
                  {t("days", { count: m.oldest_age_days })}
                </span>
                {m.active_session && (
                  <span
                    className={cx(CHIP, TONE_SOFT.green)}
                    title={t("activeSessionHint")}
                  >
                    <span className="size-1.5 animate-pulse rounded-full bg-bp-ok" />
                    {t("activeSession")}
                  </span>
                )}
                {m.replacement_count > 0 && (
                  <span
                    className={cx(CHIP, TONE_SOFT.amber)}
                    title={t("replacementReturnsHint")}
                  >
                    <RefreshCw className="size-3" />
                    {t("replacementReturns", { count: m.replacement_count })}
                  </span>
                )}
                {m.escalated_count > 0 && (
                  <span className={cx(CHIP, TONE_SOFT.red)}>
                    <AlertTriangle className="size-3" />
                    {t("escalatedCount", { count: m.escalated_count })}
                  </span>
                )}
                {m.consent_required && (
                  <span
                    className={cx(CHIP, TONE_SOFT.violet)}
                    title={t("consentRequiredHint")}
                  >
                    <ShieldCheck className="size-3" />
                    {t("consentRequired")}
                  </span>
                )}
              </div>
            </button>
          ))
        )}
      </div>

      {/* ─────── Desktop: jadval ─────── */}
      <Card className="hidden overflow-hidden lg:block">
        <div className={TABLE.wrap}>
          <table className={cx(TABLE.table, "min-w-[980px]")}>
            <thead>
              <tr className={TABLE.headRow}>
                <th className={cx(TH, "w-10")}>
                  {t("colIndex")}
                </th>
                <th className={cx(TH, "min-w-[170px]")}>
                  {t("colMarket")}
                </th>
                <th className={TH}>
                  {t("colPhone")}
                </th>
                <th className={TH}>
                  {t("colParcels")}
                </th>
                <th className={cx(TH, "text-right")}>
                  {t("colPrice")}
                </th>
                <th className={TH}>
                  {t("colReceived")}
                </th>
                <th className={cx(TH, "w-[290px]")}>
                  {t("colStatus")}
                </th>
                <th className={cx(TH, "w-8")} />
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                [...Array(8)].map((_, i) => <TableRowSkeleton key={i} />)
              ) : markets.length === 0 ? (
                <tr className="border-t border-bp-border">
                  <td colSpan={8}>
                    <EmptyState icon={<Warehouse />} title={t("emptyQueue")} />
                  </td>
                </tr>
              ) : (
                markets.map((m, index) => (
                  <tr
                    key={m.market_id}
                    onClick={() => open(m.market_id)}
                    className={cx(TABLE.row, "group cursor-pointer")}
                  >
                    <td className={cx(TD, "text-bp-faint tabular-nums")}>
                      {(page - 1) * limit + index + 1}
                    </td>
                    <td className={cx(TD, "min-w-[170px]")}>
                      <div className="flex items-center gap-2.5">
                        <IconTile icon={<Store />} tone="sky" size="sm" />
                        <div className="min-w-0">
                          <span className="block truncate font-semibold text-bp-text">
                            {m.market_name || "—"}
                          </span>
                          {/* Ism OSTIDA viloyatlar: admin «qaysi viloyatdan
                              yig'ilib qolgan» ni shu yerdan ko'radi. */}
                          <span
                            className="block truncate text-xs text-bp-muted"
                            title={t("regionsHint")}
                          >
                            {m.regions || t("noRegion")}
                          </span>
                        </div>
                      </div>
                    </td>
                    {/* ⚠️ TELEFON KATTA va alohida ustunda: ruxsat kelmasa
                        xodim marketga AYNAN shu yerdan qo'ng'iroq qiladi.
                        `stopPropagation` — qator ochilib ketmasin. */}
                    <td
                      className={cx(TD, "whitespace-nowrap")}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {m.market_phone ? (
                        <a
                          href={`tel:${m.market_phone}`}
                          className="text-[15px] font-semibold tabular-nums text-bp-brand-ink hover:underline"
                        >
                          {formatPhone(m.market_phone)}
                        </a>
                      ) : (
                        <span className="text-bp-faint">—</span>
                      )}
                    </td>
                    <td className={cx(TD, "whitespace-nowrap tabular-nums")}>
                      <div className="font-semibold text-bp-text">
                        {t("parcelsCount", { count: m.parcel_count })}
                      </div>
                      <div className="text-xs text-bp-muted">
                        {t("pcs", { count: m.item_count })}
                        {m.district_count > 0 &&
                          ` · ${t("districtsCount", { count: m.district_count })}`}
                      </div>
                    </td>
                    <td className={cx(TD, TABLE.num, "font-semibold text-bp-text")}>
                      {money(m.total_price)}
                    </td>
                    {/* Yosh yorlig'i «3 kun» deydi, LEKIN admin aniq sanani
                        so'raydi (market bilan gaplashganda dalil kerak).
                        Birinchi = eng keksa, ikkinchi = eng oxirgi. */}
                    <td className={cx(TD, "whitespace-nowrap tabular-nums text-bp-muted")}>
                      <div className="text-bp-text" title={t("oldestAgeHint")}>
                        {formatMoment(m.oldest_center_received_at)}
                      </div>
                      {m.newest_center_received_at !==
                        m.oldest_center_received_at && (
                        <div
                          className="text-xs text-bp-muted"
                          title={t("newestReceivedHint")}
                        >
                          → {formatMoment(m.newest_center_received_at)}
                        </div>
                      )}
                    </td>
                    <td className={TD}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`${CHIP} tabular-nums ${returnAgeTone(m.oldest_age_days)}`}
                          title={t("oldestAgeHint")}
                        >
                          {t("days", { count: m.oldest_age_days })}
                        </span>
                        {m.active_session && (
                          <span
                            className={cx(CHIP, TONE_SOFT.green)}
                            title={t("activeSessionHint")}
                          >
                            <span className="size-1.5 animate-pulse rounded-full bg-bp-ok" />
                            {t("activeSession")}
                          </span>
                        )}
                        {m.replacement_count > 0 && (
                          <span
                            className={cx(CHIP, TONE_SOFT.amber)}
                            title={t("replacementReturnsHint")}
                          >
                            <RefreshCw className="size-3" />
                            {t("replacementReturns", {
                              count: m.replacement_count,
                            })}
                          </span>
                        )}
                        {m.escalated_count > 0 && (
                          <span className={cx(CHIP, TONE_SOFT.red)}>
                            <AlertTriangle className="size-3" />
                            {t("escalatedCount", { count: m.escalated_count })}
                          </span>
                        )}
                        {m.consent_required && (
                          <span
                            className={cx(CHIP, TONE_SOFT.violet)}
                            title={t("consentRequiredHint")}
                          >
                            <ShieldCheck className="size-3" />
                            {t("consentRequired")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={cx(TD, "text-bp-faint")}>
                      <ChevronRight className="size-4" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ─────── Sahifalash ─────── */}
      {total > 0 && (
        <div className="flex justify-center">
          <Pagination
            showSizeChanger
            current={page}
            total={total}
            pageSize={limit}
            onChange={onChange}
            className="tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center"
          />
        </div>
      )}
      </>
      )}
    </div>
  );
}

export default memo(AwaitingMarket);
