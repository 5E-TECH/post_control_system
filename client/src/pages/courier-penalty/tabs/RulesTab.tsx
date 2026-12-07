import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal } from "antd";
import { ClipboardList, Pencil, Plus, Power } from "../../../shared/ui/icons";
import {
  useCourierPenaltyAdmin,
  type PenaltyRule,
} from "../../../shared/api/hooks/useCourierPenalty";
import { formatSum } from "../../../shared/lib/deadlineTone";
import { useApiNotification } from "../../../shared/hooks/useApiNotification";
import { TabError } from "../components/TabState";
import CourierPicker from "../components/CourierPicker";
import { Button, Card, FIELD, IconTile, cx } from "../../../shared/ui/bp";

/**
 * «Okean» ko'rinish bo'laklari (dizayn «CourierPenaltyRules» / «…Mob» /
 * «…DlgRule»). Jadval faqat md+ (≥ 768) da; telefonda o'sha qoidalar
 * kartalarda. `index.css` dagi eski `@media (max-width: 900px)` qoidasi
 * th ni yashirib, td ni kartaga aylantiradi — 768–900 oralig'ida `!` bilan
 * oddiy jadval qaytariladi (`order-view` dagi `MD_*` naqshi); `max-[901px]`,
 * chunki Tailwind `max-[N]` — `width < N`, CSS qoidasi esa `≤ 900`).
 */
const INPUT = cx(FIELD, "w-full max-md:h-12 max-md:text-base");
const LABEL = "flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-bp-text";
const ROW = "border-t border-bp-border max-[901px]:border-b-0!";
const HEAD_ROW = "max-[901px]:border-b-0!";
const TH = "h-10 whitespace-nowrap px-3.5 font-semibold max-[901px]:table-cell!";
const TD =
  "px-3.5 py-3 max-[901px]:table-cell! max-[901px]:border-b-0! max-[901px]:px-3.5! max-[901px]:py-3! max-[901px]:text-sm!";
/** Yuklanish / bo'sh qator — butun enida. */
const TD_WIDE =
  "px-3.5 text-center text-bp-faint! max-[901px]:table-cell! max-[901px]:border-b-0!";
const ICON_BTN =
  "bp-focus flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-bp-seg border transition-colors max-md:size-10 [&_svg]:size-[15px]";
const EDIT_BTN = cx(
  ICON_BTN,
  "border-bp-line bg-bp-card text-bp-muted hover:border-bp-line-hover hover:bg-bp-strip",
);
const OFF_BTN = cx(
  ICON_BTN,
  "border-bp-danger-line bg-transparent text-bp-danger hover:bg-bp-danger-soft-hover",
);
const COUNT_PILL =
  "ml-1.5 inline-flex h-5 items-center rounded-bp-pill bg-bp-brand-soft px-[7px] text-xs font-semibold tabular-nums text-bp-brand-ink";
const FACT = "flex flex-col gap-0.5 rounded-bp-in bg-bp-strip px-2.5 py-2";
/** Oyna pastidagi tugmalar: kompyuterda 40 px, telefonda (pastki varaqa) to'liq enida 48 px. */
const MODAL_FOOT =
  "[&_.ant-modal-footer_.ant-btn]:h-10! [&_.ant-modal-footer_.ant-btn]:px-4! [&_.ant-modal-footer_.ant-btn]:font-semibold! max-md:[&_.ant-modal-footer]:flex max-md:[&_.ant-modal-footer]:flex-col-reverse max-md:[&_.ant-modal-footer]:gap-2.5 max-md:[&_.ant-modal-footer_.ant-btn]:ms-0! max-md:[&_.ant-modal-footer_.ant-btn]:h-12! max-md:[&_.ant-modal-footer_.ant-btn]:w-full!";

type Draft = {
  id?: string;
  scope_type: PenaltyRule["scope_type"];
  scope_id: string | null;
  /** `courier` qamrovida tanlangan kuryerlar — bitta qoida, ko'p nishon. */
  scope_ids: string[];
  event: PenaltyRule["event"];
  threshold_days: number;
  calc: PenaltyRule["calc"];
  /** EKRANDA DOIM MUSBAT — ishora yuborishdan oldin qo'yiladi. */
  amount: number;
  max_amount: number | null;
};

const EMPTY: Draft = {
  scope_type: "global",
  scope_id: null,
  scope_ids: [],
  event: "late_mark",
  threshold_days: 4,
  calc: "per_day",
  amount: 2000,
  max_amount: null,
};

/**
 * QOIDALAR — barcha kombinatsiyalar shu jadvalda.
 *
 * ⚠️ ISHORA EKRANGA CHIQMAYDI. Bazada `amount` ishorali (shtraf manfiy,
 * bonus musbat), lekin admindan manfiy son kiritishni so'rash xatoga
 * ochiq taklif bo'lardi: «−2000» o'rniga «2000» yozilsa, shtraf deb
 * o'ylangan qoida BONUS bo'lib ishlardi va buni faqat kuryer kassasida
 * pul ko'paygach payqashardi. Shuning uchun ekranda doim musbat son
 * so'raladi, ishorani `event` ga qarab KOD qo'yadi. Server tomoni ham
 * tekshiradi (`assertRule`) — ikki devor.
 */
const RulesTab = () => {
  const { t } = useTranslation("penalty");
  const { handleSuccess, handleApiError } = useApiNotification();
  const [draft, setDraft] = useState<Draft | null>(null);

  const { getRules, getCouriers, createRule, updateRule, deactivateRule } =
    useCourierPenaltyAdmin();
  const { data: rules, isLoading, isError, refetch } = getRules();
  const { data: couriers } = getCouriers();

  const signed = (d: Draft) => {
    const abs = Math.abs(Number(d.amount) || 0);
    // Bonus musbat, shtraf va zarar manfiy.
    return d.event === "early_mark" ? abs : -abs;
  };

  const submit = () => {
    if (!draft) return;
    const body = {
      scope_type: draft.scope_type,
      /**
       * ⚠️ `scope_id` FAQAT viloyat uchun. Kuryer qamrovi endi ro'yxat
       * yuboradi; eski bitta-kuryer qoidasi tahrirlanganda ham ro'yxatga
       * aylanadi, shuning uchun bu yerda `null` ketadi.
       */
      scope_id: draft.scope_type === "region" ? draft.scope_id : null,
      scope_ids: draft.scope_type === "courier" ? draft.scope_ids : null,
      event: draft.event,
      threshold_days: Number(draft.threshold_days) || 0,
      calc: draft.calc,
      amount: signed(draft),
      max_amount:
        draft.max_amount == null || draft.max_amount === 0
          ? null
          : Math.abs(Number(draft.max_amount)),
    };
    const done = {
      onSuccess: () => {
        handleSuccess(t("rules.saved"));
        setDraft(null);
      },
      onError: (e: unknown) => handleApiError(e, t("rules.saveFailed")),
    };
    if (draft.id) updateRule.mutate({ id: draft.id, ...body }, done);
    else createRule.mutate(body, done);
  };

  const edit = (r: PenaltyRule) =>
    setDraft({
      id: r.id,
      scope_type: r.scope_type,
      scope_id: r.scope_id,
      // Eski bitta-nishonli qoida ham ro'yxat sifatida ochiladi.
      scope_ids:
        r.scope_ids?.length
          ? r.scope_ids
          : r.scope_type === "courier" && r.scope_id
            ? [r.scope_id]
            : [],
      event: r.event,
      threshold_days: r.threshold_days,
      calc: r.calc,
      // Ishorani yechib, ekranga musbat ko'rsatamiz.
      amount: Math.abs(r.amount),
      max_amount: r.max_amount,
    });

  /**
   * So'ndirish tasdig'i — jadval qatori va telefon kartasi bir xil
   * oynani ochadi (mazmuni o'zgarmagan, faqat ikki joydan chaqiriladi).
   */
  const askOff = (r: PenaltyRule) =>
    Modal.confirm({
      title: t("rules.offTitle"),
      content: t("rules.offHint"),
      okText: t("rules.off"),
      okButtonProps: { danger: true },
      onOk: () =>
        deactivateRule.mutateAsync(r.id).then(() => {
          handleSuccess(t("rules.turnedOff"));
        }),
    });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          variant="primary"
          onClick={() => setDraft({ ...EMPTY })}
          className="max-md:h-12 max-md:w-full"
        >
          <Plus />
          {t("rules.add")}
        </Button>
      </div>

      {isError && <TabError onRetry={() => refetch()} />}

      {/* ─── Telefon: o'sha qoidalar kartalarda (dizayn «…RulesMob») ─── */}
      <div className="flex flex-col gap-2.5 md:hidden">
        {isLoading && (
          <Card className="px-3.5 py-6 text-center text-bp-faint">…</Card>
        )}
        {!isLoading && !isError && !rules?.length && (
          <Card className="px-3.5 py-8 text-center text-sm text-bp-faint">
            {t("rules.empty")}
          </Card>
        )}
        {rules?.map((r) => (
          <Card
            key={r.id}
            className={`flex flex-col gap-2.5 px-3.5 py-3 ${r.is_active ? "" : "opacity-50"}`}
          >
            <div className="flex items-start gap-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="text-[15px] font-bold text-bp-text">
                  {t(`event.${r.event}`)}
                </div>
                <div className="text-[13px] text-bp-muted">
                  {t(`scope.${r.scope_type}`)}
                  {(r.scope_count ?? 0) > 1 && (
                    <span className={COUNT_PILL}>
                      {t("rules.courierCount", { count: r.scope_count })}
                    </span>
                  )}
                </div>
                {!!r.scope_names?.length && (
                  <div
                    className="truncate text-xs text-bp-faint"
                    title={r.scope_names
                      .map((n) => n ?? t("rules.deletedCourier"))
                      .join(", ")}
                  >
                    {r.scope_names
                      .map((n) => n ?? t("rules.deletedCourier"))
                      .join(", ")}
                  </div>
                )}
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => edit(r)}
                  className={EDIT_BTN}
                  title={t("rules.edit")}
                >
                  <Pencil />
                </button>
                {r.is_active && (
                  <button
                    type="button"
                    onClick={() => askOff(r)}
                    className={OFF_BTN}
                    title={t("rules.off")}
                  >
                    <Power />
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div className={FACT}>
                <span className="text-xs text-bp-muted">{t("rules.threshold")}</span>
                <b className="text-sm tabular-nums">{r.threshold_days}</b>
              </div>
              <div className={FACT}>
                <span className="text-xs text-bp-muted">{t("rules.calc")}</span>
                <b className="text-sm">{t(`calc.${r.calc}`)}</b>
              </div>
              <div className={FACT}>
                <span className="text-xs text-bp-muted">{t("rules.amount")}</span>
                <b
                  className={`text-sm tabular-nums ${
                    r.amount < 0 ? "text-bp-bad" : "text-bp-ok"
                  }`}
                >
                  {formatSum(Math.abs(r.amount))}
                </b>
              </div>
              <div className={FACT}>
                <span className="text-xs text-bp-muted">{t("rules.max")}</span>
                <b className="text-sm tabular-nums">
                  {r.max_amount == null ? t("rules.capTariff") : formatSum(r.max_amount)}
                </b>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* ─── Planshet / kompyuter: jadval ─── */}
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead className="bg-bp-head text-xs uppercase tracking-[0.02em] text-bp-head-ink">
              <tr className={HEAD_ROW}>
                <th className={cx(TH, "text-left")}>{t("rules.scope")}</th>
                <th className={cx(TH, "text-left")}>{t("rules.event")}</th>
                <th className={cx(TH, "text-center")}>{t("rules.threshold")}</th>
                <th className={cx(TH, "text-left")}>{t("rules.calc")}</th>
                <th className={cx(TH, "text-right")}>{t("rules.amount")}</th>
                <th className={cx(TH, "text-right")}>{t("rules.max")}</th>
                <th className={cx(TH, "text-right")}>{t("ledger.action")}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr className={ROW}>
                  <td colSpan={7} className={cx(TD_WIDE, "py-6 max-[901px]:py-6!")}>
                    …
                  </td>
                </tr>
              )}
              {/*
                ⚠️ BO'SH HOLAT QATORI. Ilgari ro'yxat bo'sh bo'lsa (yoki
                so'rov yiqilsa) jadval faqat sarlavhadan iborat bo'lib
                qolardi — ekranda hech qanday izoh yo'q, foydalanuvchi esa
                «yuklanmadimi yoki qoida yo'qmi» degan savol bilan qolardi.
              */}
              {!isLoading && !isError && !rules?.length && (
                <tr className={ROW}>
                  <td colSpan={7} className={cx(TD_WIDE, "py-8 text-sm max-[901px]:py-8!")}>
                    {t("rules.empty")}
                  </td>
                </tr>
              )}
              {rules?.map((r) => (
                <tr
                  key={r.id}
                  className={cx(ROW, "transition-colors hover:bg-bp-row-hover", r.is_active ? "" : "opacity-50")}
                >
                  {/*
                    ⚠️ KO'P NISHONDA SON + NOMLAR. Faqat son («3 kuryer»)
                    bo'lsa admin qaysi kuryerlar ekanini bilish uchun har
                    qoidani ochishga majbur bo'lardi; faqat nomlar bo'lsa
                    uzun ro'yxat jadvalni yorib yuborardi. Shuning uchun
                    son — sarlavha, nomlar — ostida va qisqartirilgan.
                  */}
                  <td className={cx(TD, "text-bp-text!")}>
                    <div className="font-semibold">
                      {t(`scope.${r.scope_type}`)}
                      {(r.scope_count ?? 0) > 1 && (
                        <span className={COUNT_PILL}>
                          {t("rules.courierCount", { count: r.scope_count })}
                        </span>
                      )}
                    </div>
                    {!!r.scope_names?.length && (
                      <div
                        className="max-w-[240px] truncate text-xs text-bp-faint"
                        title={r.scope_names
                          .map((n) => n ?? t("rules.deletedCourier"))
                          .join(", ")}
                      >
                        {r.scope_names
                          .map((n) => n ?? t("rules.deletedCourier"))
                          .join(", ")}
                      </div>
                    )}
                  </td>
                  <td className={cx(TD, "text-bp-text!")}>
                    {t(`event.${r.event}`)}
                  </td>
                  <td className={cx(TD, "text-center text-bp-text! tabular-nums")}>
                    {r.threshold_days}
                  </td>
                  <td className={cx(TD, "text-bp-muted!")}>
                    {t(`calc.${r.calc}`)}
                  </td>
                  <td
                    className={`${TD} whitespace-nowrap text-right font-semibold tabular-nums ${
                      r.amount < 0
                        ? "text-bp-bad!"
                        : "text-bp-ok!"
                    }`}
                  >
                    {formatSum(Math.abs(r.amount))}
                  </td>
                  <td className={cx(TD, "whitespace-nowrap text-right tabular-nums text-bp-muted!")}>
                    {r.max_amount == null ? t("rules.capTariff") : formatSum(r.max_amount)}
                  </td>
                  <td className={cx(TD, "text-right")}>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => edit(r)}
                        className={EDIT_BTN}
                        title={t("rules.edit")}
                      >
                        <Pencil />
                      </button>
                      {r.is_active && (
                        <button
                          type="button"
                          onClick={() => askOff(r)}
                          className={OFF_BTN}
                          title={t("rules.off")}
                        >
                          <Power />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={!!draft}
        onCancel={() => setDraft(null)}
        cancelText={t("rules.cancel")}
        onOk={submit}
        okText={t("rules.save")}
        okButtonProps={{
          loading: createRule.isPending || updateRule.isPending,
          disabled:
            !!draft &&
            draft.scope_type === "courier" &&
            !draft.scope_ids.length,
        }}
        title={
          <span className="flex items-center gap-3 pr-6">
            <IconTile icon={<ClipboardList />} tone="brand" />
            {draft?.id ? t("rules.edit") : t("rules.add")}
          </span>
        }
        className={MODAL_FOOT}
      >
        {draft && (
          <div className="flex flex-col gap-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <label className={LABEL}>
                <span>
                  {t("rules.event")}
                </span>
                <select
                  value={draft.event}
                  onChange={(e) =>
                    setDraft({ ...draft, event: e.target.value as Draft["event"] })
                  }
                  className={INPUT}
                >
                  {(["late_mark", "early_mark", "damage"] as const).map((e) => (
                    <option key={e} value={e}>
                      {t(`event.${e}`)}
                    </option>
                  ))}
                </select>
              </label>

              <label className={LABEL}>
                <span>
                  {t("rules.scope")}
                </span>
                <select
                  value={draft.scope_type}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      scope_type: e.target.value as Draft["scope_type"],
                      scope_id: null,
                      scope_ids: [],
                    })
                  }
                  className={INPUT}
                >
                  {(["global", "courier"] as const).map((s) => (
                    <option key={s} value={s}>
                      {t(`scope.${s}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/*
              ⚠️ KO'P KURYER. Ilgari bu yerda oddiy `<select>` turardi va
              qoidani faqat BITTA kuryerga qo'yish mumkin edi — o'n
              kuryerga bir xil shart kerak bo'lsa admin o'nta bir xil
              qoida yaratardi, keyin birini o'zgartirib qolganini unutardi.
            */}
            {draft.scope_type === "courier" && (
              <div>
                <span className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                  {t("rules.couriers")} <span className="text-bp-danger">*</span>
                </span>
                <CourierPicker
                  couriers={couriers ?? []}
                  value={draft.scope_ids}
                  onChange={(next) => setDraft({ ...draft, scope_ids: next })}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className={LABEL}>
                <span>
                  {draft.event === "early_mark"
                    ? t("rules.bonusTier")
                    : t("rules.threshold")}
                </span>
                <input
                  type="number"
                  min={0}
                  value={draft.threshold_days}
                  onChange={(e) =>
                    setDraft({ ...draft, threshold_days: Number(e.target.value) })
                  }
                  className={INPUT}
                />
              </label>

              <label className={LABEL}>
                <span>
                  {t("rules.calc")}
                </span>
                <select
                  value={draft.calc}
                  onChange={(e) =>
                    setDraft({ ...draft, calc: e.target.value as Draft["calc"] })
                  }
                  className={INPUT}
                >
                  {(["per_day", "once"] as const).map((c) => (
                    <option key={c} value={c}>
                      {t(`calc.${c}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className={LABEL}>
                <span>
                  {t("rules.amount")} ({t("currency")})
                </span>
                <input
                  type="number"
                  min={1}
                  value={draft.amount}
                  onChange={(e) =>
                    setDraft({ ...draft, amount: Number(e.target.value) })
                  }
                  className={INPUT}
                />
              </label>

              <label className={LABEL}>
                <span>
                  {t("rules.max")}
                </span>
                <input
                  type="number"
                  min={0}
                  value={draft.max_amount ?? ""}
                  placeholder={t("rules.capTariff")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      max_amount: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className={INPUT}
                />
              </label>
            </div>

            {/*
              Ekranda manfiy son so'ralmaydi — ishorani `event` belgilaydi.
              Admin nima bo'lishini oldindan ko'rib tursin.
            */}
            {/*
              ⚠️ UCHALA HODISA UCHUN ALOHIDA MATN. Ilgari `early_mark`
              bo'lmagan hamma narsa «Kechikkan har kun uchun…» deb
              ko'rsatilardi — ya'ni ZARAR qoidasi ham kechikish shtrafi
              deb tasvirlanardi va admin nima saqlayotganini noto'g'ri
              tushunardi.
            */}
            <div
              className={`rounded-bp-in px-3 py-2.5 text-[13px] leading-normal ${
                draft.event === "early_mark"
                  ? "bg-bp-ok-soft text-bp-ok"
                  : "bg-bp-bad-soft text-bp-bad"
              }`}
            >
              {draft.event === "early_mark" &&
                t("rules.previewBonus", {
                  amount: formatSum(Math.abs(draft.amount)),
                  days: draft.threshold_days,
                })}
              {draft.event === "late_mark" &&
                t("rules.previewPenalty", {
                  amount: formatSum(Math.abs(draft.amount)),
                  unit: t(`calc.${draft.calc}`),
                  days: draft.threshold_days,
                })}
              {draft.event === "damage" &&
                t("rules.previewDamage", {
                  amount: formatSum(Math.abs(draft.amount)),
                  unit: t(`calc.${draft.calc}`),
                })}
              {/* Qamrov — kimga tegishi ham oldindan ko'rinsin. */}
              <span className="ml-1 opacity-80">
                ·{" "}
                {draft.scope_type === "global"
                  ? t("rules.previewAll")
                  : t("rules.courierCount", { count: draft.scope_ids.length })}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default memo(RulesTab);
