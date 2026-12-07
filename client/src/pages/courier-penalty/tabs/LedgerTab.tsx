import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pagination } from "antd";
import { Undo2 } from "../../../shared/ui/icons";
import {
  useCourierPenaltyAdmin,
  type PenaltyEntry,
} from "../../../shared/api/hooks/useCourierPenalty";
import { formatSum } from "../../../shared/lib/deadlineTone";
import { useApiNotification } from "../../../shared/hooks/useApiNotification";
import { dayEndMs, dayStartMs, formatDate } from "../lib/penaltyFormat";
import { TabError } from "../components/TabState";
import {
  Button,
  Card,
  FIELD,
  IconTile,
  TONE_SOFT,
  cx,
} from "../../../shared/ui/bp";

/**
 * «Okean» ko'rinish bo'laklari (dizayn «CourierPenaltyLedger» / «…Mob»).
 *
 * Jadval faqat md+ (≥ 768) da; telefonda o'sha yozuvlar kartalarda.
 * `index.css` dagi eski `@media (max-width: 900px)` qoidasi th ni
 * yashirib, td ni kartaga aylantiradi — 768–900 oralig'ida `!` bilan
 * oddiy jadval qaytariladi (`order-view` dagi `MD_*` naqshi); `max-[901px]`,
 * chunki Tailwind `max-[N]` — `width < N`, CSS qoidasi esa `≤ 900`).
 */
const INPUT = cx(FIELD, "w-full max-md:h-12 max-md:text-base");
const LABEL = "flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-bp-text";
const ROW = "border-t border-bp-border max-[901px]:border-b-0!";
const HEAD_ROW = "max-[901px]:border-b-0!";
const TH = "h-10 whitespace-nowrap px-3.5 font-semibold max-[901px]:table-cell!";
const TD =
  "px-3.5 py-2.5 max-[901px]:table-cell! max-[901px]:border-b-0! max-[901px]:px-3.5! max-[901px]:py-2.5! max-[901px]:text-sm!";
/** Yuklanish / bo'sh qator — butun enida, kattaroq chekka. */
const TD_WIDE =
  "px-3.5 py-6 text-center text-bp-faint! max-[901px]:table-cell! max-[901px]:border-b-0! max-[901px]:py-6!";
/** Sahifalash — `order-view` dagi Okean ko'rinishi. */
const PAGER =
  "tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white!";
/** Oyna pastidagi tugmalar: kompyuterda 40 px, telefonda (pastki varaqa) to'liq enida 48 px. */
const MODAL_FOOT =
  "[&_.ant-modal-footer_.ant-btn]:h-10! [&_.ant-modal-footer_.ant-btn]:px-4! [&_.ant-modal-footer_.ant-btn]:font-semibold! max-md:[&_.ant-modal-footer]:flex max-md:[&_.ant-modal-footer]:flex-col-reverse max-md:[&_.ant-modal-footer]:gap-2.5 max-md:[&_.ant-modal-footer_.ant-btn]:ms-0! max-md:[&_.ant-modal-footer_.ant-btn]:h-12! max-md:[&_.ant-modal-footer_.ant-btn]:w-full!";
const KIND_PILL =
  "inline-flex h-[22px] items-center whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold";
const SHADOW_PILL =
  "inline-flex h-[22px] items-center rounded-bp-pill border border-dashed border-bp-warn px-1.5 text-xs font-semibold text-bp-warn";

/**
 * SHTRAF DAFTARI + BEKOR QILISH.
 *
 * ⚠️ BEKOR QILISH O'CHIRISH EMAS. Asl qator joyida qoladi, ustiga
 * teskari ishorali `waiver` qatori yoziladi — shuning uchun ro'yxatda
 * ikkala qator ham ko'rinadi. Bu ataylab: «kim, qachon, nega bekor
 * qildi» degan dalil ko'rinib turishi kerak.
 */
const LedgerTab = () => {
  const { t } = useTranslation("penalty");
  const { handleSuccess, handleApiError } = useApiNotification();
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState<string>("");
  const [target, setTarget] = useState<PenaltyEntry | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [courierId, setCourierId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const { getEntries, getWaiverReasons, getCouriers, waive } =
    useCourierPenaltyAdmin();
  /**
   * ⚠️ BO'SH SATR YUBORILMAYDI. Server global `forbidNonWhitelisted` va
   * `@IsUUID()` ostida ishlaydi: `?courierId=` (bo'sh satr) 422 qaytaradi
   * va butun jadval bo'shab qolardi. Shuning uchun har filtr faqat
   * to'ldirilgan bo'lsa qo'shiladi.
   */
  const { data, isLoading, isError, refetch } = getEntries({
    page,
    limit: 25,
    ...(kind ? { kind } : {}),
    ...(courierId ? { courierId } : {}),
    ...(from ? { from: dayStartMs(from) } : {}),
    ...(to ? { to: dayEndMs(to) } : {}),
  });
  const { data: reasons } = getWaiverReasons();
  const { data: couriers } = getCouriers();

  const resetFilters = () => {
    setKind("");
    setCourierId("");
    setFrom("");
    setTo("");
    setPage(1);
  };
  const filtered = !!(kind || courierId || from || to);

  const close = () => {
    setTarget(null);
    setReason("");
    setNote("");
  };

  const submit = () => {
    if (!target || !reason) return;
    waive.mutate(
      { id: target.id, reason, note: note.trim() || undefined },
      {
        onSuccess: () => {
          handleSuccess(t("ledger.waived"));
          close();
        },
        onError: (e: unknown) => handleApiError(e, t("ledger.waiveFailed")),
      },
    );
  };

  const kindChip = (k: PenaltyEntry["kind"]) => {
    const map = {
      penalty: TONE_SOFT.red,
      bonus: TONE_SOFT.green,
      waiver: TONE_SOFT.zinc,
    } as const;
    return (
      <span className={`${KIND_PILL} ${map[k]}`}>
        {t(`kind.${k}`)}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {["", "penalty", "bonus", "waiver"].map((k) => (
          <button
            key={k || "all"}
            type="button"
            onClick={() => {
              setKind(k);
              setPage(1);
            }}
            className={`bp-focus h-10 cursor-pointer whitespace-nowrap rounded-bp-seg px-3.5 text-[13px] font-semibold transition-colors max-md:flex-auto md:h-[34px] ${
              kind === k
                ? "bp-primary"
                : "bg-bp-sub text-bp-muted hover:text-bp-text"
            }`}
          >
            {k ? t(`kind.${k}`) : t("ledger.all")}
          </button>
        ))}
      </div>

      {/*
        ⚠️ KURYER VA SANA FILTRI. Daftar faqat turga qarab filtrlanardi,
        ya'ni «shu kuryerga qancha yozilgan» yoki «o'tgan hafta nima
        bo'ldi» degan eng ko'p so'raladigan ikki savolga ekran javob
        bera olmasdi — yozuvlar ko'paygach ro'yxat umuman o'qilmas edi.
      */}
      <div className="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap md:items-end md:gap-3">
        <label className={cx(LABEL, "col-span-2 md:w-[200px]")}>
          {t("courier")}
          <select
            value={courierId}
            onChange={(e) => {
              setCourierId(e.target.value);
              setPage(1);
            }}
            className={INPUT}
          >
            <option value="">{t("ledger.all")}</option>
            {couriers?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className={cx(LABEL, "md:w-[170px]")}>
          {t("ledger.from")}
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            className={INPUT}
          />
        </label>

        <label className={cx(LABEL, "md:w-[170px]")}>
          {t("ledger.to")}
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            className={INPUT}
          />
        </label>

        {filtered && (
          <Button
            onClick={resetFilters}
            className="max-md:col-span-2 max-md:h-12"
          >
            {t("ledger.reset")}
          </Button>
        )}

        {typeof data?.total === "number" && (
          <span className="col-span-2 text-[13px] text-bp-muted md:ml-auto md:pb-2.5">
            {t("ledger.found", { count: data.total })}
          </span>
        )}
      </div>

      {isError && <TabError onRetry={() => refetch()} />}

      {/* ─── Telefon: o'sha yozuvlar kartalarda (dizayn «…LedgerMob») ─── */}
      <div className="flex flex-col gap-2.5 md:hidden">
        {isLoading && (
          <Card className="px-3.5 py-6 text-center text-bp-faint">…</Card>
        )}
        {!isLoading && !isError && !data?.items?.length && (
          <Card className="px-3.5 py-6 text-center text-sm text-bp-faint">
            {t("ledger.empty")}
          </Card>
        )}
        {data?.items?.map((e) => (
          <Card key={e.id} className="flex flex-col gap-2 px-3.5 py-3">
            <div className="flex items-center gap-1.5">
              {kindChip(e.kind)}
              {e.shadow && (
                <span className={SHADOW_PILL} title={t("ledger.shadowHint")}>
                  {t("ledger.shadow")}
                </span>
              )}
              <span className="ml-auto text-xs text-bp-faint tabular-nums">
                {formatDate(e.created_at)}
              </span>
            </div>
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0 text-[15px] font-bold tabular-nums">
                #{e.order_number ?? "—"}
              </span>
              <span className="truncate text-sm text-bp-muted">
                {e.courier_name || "—"}
              </span>
            </div>
            <div className="text-[13px] text-bp-muted">
              {t(`reason.${e.reason}`, { defaultValue: e.reason })}
              {e.note && <div className="text-xs text-bp-faint">{e.note}</div>}
            </div>
            <div className="flex items-center justify-between gap-2.5 border-t border-bp-border pt-2">
              <div
                className={`flex flex-col text-[15px] font-bold tabular-nums ${
                  e.amount > 0 ? "text-bp-bad" : "text-bp-ok"
                }`}
              >
                <span>
                  {e.amount > 0 ? "+" : ""}
                  {formatSum(e.amount)}
                </span>
                <span className="text-xs font-normal text-bp-faint">
                  {e.amount > 0 ? t("ledger.debtUp") : t("ledger.debtDown")}
                </span>
              </div>
              {e.kind === "penalty" && e.waived && (
                <span className="text-xs font-semibold text-bp-faint">
                  {t("ledger.alreadyWaived")}
                </span>
              )}
              {e.kind === "penalty" && !e.waived && (
                <Button variant="danger" onClick={() => setTarget(e)}>
                  <Undo2 />
                  {t("ledger.waive")}
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* ─── Planshet / kompyuter: jadval ─── */}
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="bg-bp-head text-xs uppercase tracking-[0.02em] text-bp-head-ink">
              <tr className={HEAD_ROW}>
                <th className={cx(TH, "text-left")}>{t("ledger.date")}</th>
                <th className={cx(TH, "text-left")}>{t("order")}</th>
                <th className={cx(TH, "text-left")}>{t("courier")}</th>
                <th className={cx(TH, "text-left")}>{t("ledger.kind")}</th>
                <th className={cx(TH, "text-left")}>{t("ledger.reason")}</th>
                <th className={cx(TH, "text-right")}>{t("ledger.amount")}</th>
                <th className={cx(TH, "text-right")}>{t("ledger.action")}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr className={ROW}>
                  <td colSpan={7} className={TD_WIDE}>
                    …
                  </td>
                </tr>
              )}
              {!isLoading && !isError && !data?.items?.length && (
                <tr className={ROW}>
                  <td colSpan={7} className={TD_WIDE}>
                    {t("ledger.empty")}
                  </td>
                </tr>
              )}
              {data?.items?.map((e) => (
                <tr key={e.id} className={cx(ROW, "transition-colors hover:bg-bp-row-hover")}>
                  <td className={cx(TD, "whitespace-nowrap text-bp-muted! tabular-nums")}>
                    {formatDate(e.created_at)}
                  </td>
                  <td className={cx(TD, "font-semibold text-bp-text! tabular-nums")}>
                    #{e.order_number ?? "—"}
                  </td>
                  <td className={cx(TD, "text-bp-text!")}>
                    {e.courier_name || "—"}
                  </td>
                  <td className={TD}>
                    <div className="flex items-center gap-1.5">
                      {kindChip(e.kind)}
                      {/* Soya — pul tegilmagani ochiq ko'rinsin */}
                      {e.shadow && (
                        <span
                          className={SHADOW_PILL}
                          title={t("ledger.shadowHint")}
                        >
                          {t("ledger.shadow")}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={cx(TD, "text-bp-muted!")}>
                    {t(`reason.${e.reason}`, { defaultValue: e.reason })}
                    {e.note && (
                      <div className="text-xs text-bp-faint">{e.note}</div>
                    )}
                  </td>
                  {/*
                    ⚠️ ISHORANING O'ZI YETARLI EMAS. «+20 000» ni admin
                    «kuryer yutdi» deb o'qishi mumkin — aslida plyus
                    kuryerning QARZI oshgani. Shuning uchun raqam ostida
                    yo'nalish so'zi turadi.
                  */}
                  <td
                    className={`${TD} whitespace-nowrap text-right font-bold tabular-nums ${
                      e.amount > 0
                        ? "text-bp-bad!"
                        : "text-bp-ok!"
                    }`}
                  >
                    {e.amount > 0 ? "+" : ""}
                    {formatSum(e.amount)}
                    <div className="text-xs font-normal text-bp-faint">
                      {e.amount > 0 ? t("ledger.debtUp") : t("ledger.debtDown")}
                    </div>
                  </td>
                  <td className={cx(TD, "whitespace-nowrap text-right")}>
                    {/*
                      Bekor qilish faqat shtrafga. Bonusni bekor qilish
                      ma'nosiz, `waiver` ning o'zini esa server rad etadi.

                      ⚠️ ALLAQACHON BEKOR QILINGANDA TUGMA YO'Q. Belgi
                      SERVERDAN keladi: daftar sahifalanadi, ya'ni bekor
                      qilish qatori boshqa sahifada bo'lishi mumkin va uni
                      ekranda hisoblab bo'lmasdi — tugma bosilganda server
                      xato qaytarardi.
                    */}
                    {e.kind === "penalty" && e.waived && (
                      <span className="text-xs font-semibold text-bp-faint">
                        {t("ledger.alreadyWaived")}
                      </span>
                    )}
                    {e.kind === "penalty" && !e.waived && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setTarget(e)}
                      >
                        <Undo2 />
                        {t("ledger.waive")}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {!!data?.total && data.total > data.limit && (
        <div className="flex justify-center">
          <Pagination
            current={page}
            total={data.total}
            pageSize={data.limit}
            showSizeChanger={false}
            onChange={setPage}
            className={PAGER}
          />
        </div>
      )}

      <Modal
        open={!!target}
        onCancel={close}
        onOk={submit}
        okButtonProps={{ disabled: !reason, loading: waive.isPending }}
        okText={t("ledger.waive")}
        title={
          <span className="flex items-center gap-3 pr-6">
            <IconTile icon={<Undo2 />} tone="amber" />
            {t("ledger.waiveTitle", { n: target?.order_number ?? "" })}
          </span>
        }
        className={MODAL_FOOT}
      >
        {/*
          ⚠️ SABAB MAJBURIY va YOPIQ RO'YXATDAN — qulflangan qaror.
          Erkin matn bo'lsa, oylar o'tib «nega bu shtraflar bekor
          qilingan» savoliga javob «kelishildi», «ok» kabi ma'nosiz
          qatorlar bo'lardi.
        */}
        <div className="flex flex-col gap-4 pt-2">
          <div className="rounded-bp-in border border-bp-border bg-bp-strip px-3.5 py-3 text-sm text-bp-text">
            {t("ledger.waiveAmount")}:{" "}
            <b className="tabular-nums">{formatSum(target?.amount ?? 0)}</b>{" "}
            {t("currency")}
          </div>

          <label className={LABEL}>
            <span>
              {t("ledger.reason")} <span className="text-bp-danger">*</span>
            </span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={INPUT}
            >
              <option value="">—</option>
              {reasons?.map((r) => (
                <option key={r} value={r}>
                  {t(`reason.${r}`, { defaultValue: r })}
                </option>
              ))}
            </select>
          </label>

          <label className={LABEL}>
            <span>
              {t("ledger.note")}
            </span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={256}
              placeholder={t("ledger.notePlaceholder")}
              className={INPUT}
            />
          </label>
        </div>
      </Modal>
    </div>
  );
};

export default memo(LedgerTab);
