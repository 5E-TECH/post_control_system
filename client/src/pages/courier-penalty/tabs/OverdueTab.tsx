import { memo, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Phone,
  ShieldCheck,
  Siren,
} from "../../../shared/ui/icons";
import { useCourierPenaltyAdmin } from "../../../shared/api/hooks/useCourierPenalty";
import type { OverdueCourier } from "../../../shared/api/hooks/useCourierPenalty";
import { formatSum } from "../../../shared/lib/deadlineTone";
import { formatDate, lateTone, lateToneClass } from "../lib/penaltyFormat";
import StatTile from "../components/StatTile";
import { TabEmpty, TabError, TabLoading } from "../components/TabState";
import { FIELD, cx } from "../../../shared/ui/bp";

/**
 * «Okean» ko'rinish bo'laklari (dizayn «CourierPenalty» / «…Tab» / «…Mob»).
 *
 * Ichki buyurtmalar jadvali faqat md+ (≥ 768) da chiziladi. `index.css`
 * dagi eski `@media (max-width: 900px)` qoidasi th ni yashirib, td ni
 * kartaga aylantiradi — 768–900 oralig'ida `!` bilan oddiy jadval
 * qaytariladi (`order-view` dagi `MD_*` naqshi); `max-[901px]`,
 * chunki Tailwind `max-[N]` — `width < N`, CSS qoidasi esa `≤ 900`). Planshetda ustunlar
 * ixcham (13 px, chekka 12 px), kompyuterda 14 px / 18 px.
 */
const SELECT = cx(FIELD, "w-full max-md:h-12 max-md:text-base md:h-9");
const ROW = "border-t border-bp-border max-[901px]:border-b-0!";
const HEAD_ROW = "max-[901px]:border-b-0!";
const TH =
  "h-10 whitespace-nowrap px-3 font-semibold lg:px-[18px] max-[901px]:table-cell!";
const TD =
  "whitespace-nowrap px-3 py-2.5 lg:px-[18px] max-[901px]:table-cell! max-[901px]:border-b-0! max-[901px]:px-3! max-[901px]:py-2.5! max-[901px]:text-[13px]!";

/**
 * KECHIKKANLAR — MODULNING ENG MUHIM EKRANI.
 *
 * ⚠️ Shtraf faqat kuryer tugmani BOSGANDA yoziladi, asosiy muammo esa
 * UMUMAN BOSMASLIK: hech qachon bosmagan kuryer hech narsa to'lamaydi.
 * Ya'ni bu ro'yxat qulaylik emas — usiz modul eng intizomli kuryerni
 * jazolab, eng beparvosini tegmay qo'yardi.
 *
 * ⚠️ FILTR HAR DOIM CHIZILADI. Ilgari ro'yxat bo'sh chiqsa butun yuqori
 * panel, jumladan `minDays` tanlovi ham yo'qolardi — ya'ni «30 kun» ni
 * tanlab bo'sh natija olgan admin filtrni ORQAGA QAYTARA OLMAY, sahifani
 * qayta yuklashga majbur bo'lardi.
 */

type SortKey = "penalty" | "late" | "name";

const OverdueTab = () => {
  const { t } = useTranslation("penalty");
  const [minDays, setMinDays] = useState(1);
  const [sort, setSort] = useState<SortKey>("penalty");
  const [open, setOpen] = useState<string | null>(null);

  const { getOverdue } = useCourierPenaltyAdmin();
  const { data, isLoading, isError, refetch } = getOverdue({ minDays });

  const couriers = useMemo(() => {
    const list = [...(data?.couriers ?? [])];
    if (sort === "penalty") list.sort((a, b) => b.penalty_now - a.penalty_now);
    if (sort === "late")
      list.sort((a, b) => b.oldest_late_days - a.oldest_late_days);
    if (sort === "name")
      list.sort((a, b) => (a.courier_name || "").localeCompare(b.courier_name || ""));
    return list;
  }, [data, sort]);

  /**
   * ⚠️ Bitta kuryer qolsa o'zi ochiladi. Aks holda ekranda bitta ingichka
   * qator turib, qolgan joy bo'm-bo'sh qolardi va admin «ma'lumot yo'q»
   * deb o'ylardi — aslida bitta bosish kerak edi.
   */
  const effectiveOpen =
    open ?? (couriers.length === 1 ? couriers[0].courier_id : null);

  const testMode = data ? !data.module.active : false;

  const toolbar = (
    <div className="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap md:items-center md:gap-4">
      <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-bp-text md:flex-row md:items-center md:gap-2.5 md:font-normal md:text-bp-muted">
        {t("overdue.minDays")}
        <select
          value={minDays}
          onChange={(e) => setMinDays(Number(e.target.value))}
          className={cx(SELECT, "md:w-[84px]")}
        >
          {[0, 1, 3, 7, 14, 30].map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>

      <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-bp-text md:flex-row md:items-center md:gap-2.5 md:font-normal md:text-bp-muted">
        {t("overdue.sort")}
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          className={cx(SELECT, "md:w-[190px]")}
        >
          <option value="penalty">{t("overdue.sortPenalty")}</option>
          <option value="late">{t("overdue.sortLate")}</option>
          <option value="name">{t("overdue.sortName")}</option>
        </select>
      </label>
    </div>
  );

  if (isError) return <TabError onRetry={() => refetch()} />;
  if (isLoading || !data) return <TabLoading />;

  return (
    <div className="space-y-4">
      {/* Uchta son — pul kattaroq, chunki ekranga shu savol bilan kelinadi */}
      {/*
        ⚠️ PUL KATAGI IKKI USTUN EGALLAYDI. Uchta teng katak bo'lganda
        «1» va «10» degan qisqa sonlar ikkita keng, deyarli bo'sh
        to'rtburchakni egallab, eng muhim son ular bilan teng og'irlikda
        turardi.
      */}
      <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4 lg:gap-4">
        <StatTile
          label={t("overdue.couriers")}
          value={data.summary.couriers}
          tone="neutral"
        />
        <StatTile
          label={t("overdue.orders")}
          value={data.summary.orders}
          tone="neutral"
        />
        <div className="col-span-2">
          <StatTile
            label={t("overdue.penaltyNow")}
            value={formatSum(data.summary.penalty_now)}
            unit={t("currency")}
            tone={data.summary.penalty_now > 0 ? "danger" : "muted"}
            emphasis
            hint={testMode ? t("overdue.testHint") : undefined}
            badge={
              testMode ? (
                <span className="inline-flex h-5 items-center rounded-[4px] bg-bp-warn-soft px-1.5 text-xs font-bold uppercase text-bp-warn">
                  {t("status.test")}
                </span>
              ) : undefined
            }
          />
        </div>
      </div>

      {toolbar}

      {!couriers.length ? (
        <TabEmpty
          icon={<ShieldCheck className="size-10" />}
          title={t("overdue.empty")}
          hint={minDays > 0 ? t("overdue.emptyFilterHint", { days: minDays }) : undefined}
          tone="good"
        />
      ) : (
        couriers.map((c) => (
          <CourierCard
            key={c.courier_id}
            courier={c}
            expanded={effectiveOpen === c.courier_id}
            onToggle={() =>
              setOpen(effectiveOpen === c.courier_id ? "" : c.courier_id)
            }
          />
        ))
      )}
    </div>
  );
};

const CourierCard = ({
  courier: c,
  expanded,
  onToggle,
}: {
  courier: OverdueCourier;
  expanded: boolean;
  onToggle: () => void;
}) => {
  const { t } = useTranslation("penalty");
  const immuneCount = c.orders.filter((o) => o.immune).length;

  return (
    <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
      {/*
        ⚠️ TOR EKRANDA USTMA-UST. Bitta qatorda ism va to'rtta nishon
        390px ga sig'masdi: ism `min-w-0` tufayli nolga qisilib, kartada
        «Qo'ng'iroq · 10 ta · 13 kun · 188 000» qolardi — ya'ni KIMNING
        qarzi ekani ko'rinmasdi. Shuning uchun mobil ustun, keng ekranda
        qator.

        Okean (telefon): 1-qatorda ism va summa, 2-qatorda telefon, son va
        kechikish — grid bilan; md+ da hammasi bitta qatorda (flex).
      */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2 px-3.5 py-3 md:flex md:flex-wrap md:gap-3 md:px-[18px]">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="bp-focus flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-bp-seg text-left md:min-h-0 md:gap-3"
        >
          {expanded ? (
            <ChevronDown className="size-4 shrink-0 text-bp-faint" />
          ) : (
            <ChevronRight className="size-4 shrink-0 text-bp-faint" />
          )}
          <div className="min-w-0">
            <div className="truncate text-[15px] font-bold text-bp-text md:text-sm md:font-semibold">
              {c.courier_name || "—"}
            </div>
            {immuneCount > 0 && (
              <div className="text-xs text-bp-muted">
                {t("overdue.immuneCount", { count: immuneCount })}
              </div>
            )}
          </div>
        </button>

        <div className="contents md:flex md:shrink-0 md:flex-wrap md:items-center md:justify-end md:gap-2">
          <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-2 md:contents">
            {/*
              ⚠️ Telefon tugmasi tugmaning TASHQARISIDA. Ilgari u ochish
              tugmasi ichida edi va bosilganda karta ham ochilib ketardi;
              telefonga bosish esa aynan «hozir qo'ng'iroq qilaman» harakati.
            */}
            {c.courier_phone && (
              <a
                href={`tel:${c.courier_phone}`}
                className="bp-focus inline-flex h-9 items-center gap-1.5 rounded-bp-seg bg-bp-ok-soft px-3 text-[13px] font-semibold text-bp-ok transition hover:brightness-95 md:h-7 md:px-2.5 md:text-xs"
              >
                <Phone className="size-3.5" />
                <span className="hidden tabular-nums sm:inline">{c.courier_phone}</span>
                <span className="sm:hidden">{t("overdue.call")}</span>
              </a>
            )}
            <span className="inline-flex h-7 items-center rounded-bp-seg bg-bp-sub px-2.5 text-xs font-semibold text-bp-muted tabular-nums">
              {c.overdue_count} {t("overdue.pcs")}
            </span>
            <span
              className={`inline-flex h-7 items-center gap-1 rounded-bp-seg px-2.5 text-xs font-semibold tabular-nums ${lateToneClass[lateTone(c.oldest_late_days)]}`}
            >
              <AlertTriangle className="size-3" />
              {c.oldest_late_days} {t("overdue.days")}
            </span>
          </div>
          <span
            className={`col-start-2 row-start-1 inline-flex h-[30px] items-center justify-end rounded-bp-seg px-3 text-sm font-bold tabular-nums md:min-w-[84px] ${
              c.penalty_now > 0
                ? "bg-bp-bad-soft text-bp-bad"
                : "bg-bp-sub text-bp-muted"
            }`}
          >
            {formatSum(c.penalty_now)}
          </span>
        </div>
      </div>

      {/*
        ⚠️ TOR EKRANDA JADVAL EMAS, KARTALAR. Olti ustunli jadval 640px
        dan tor joyga sig'masdi: gorizontal siljish bilan ham qatorlar
        cho'zilib ketib, telefonda ro'yxat umuman o'qilmas edi. Ayni
        ma'lumot mobil uchun kartaga aylantiriladi — siljish shart emas.
      */}
      {expanded && (
        <div className="border-t border-bp-border md:hidden">
          {c.orders.map((o) => (
            <div
              key={o.id}
              className={`flex items-start gap-2.5 border-t border-bp-border px-3.5 py-2.5 first:border-t-0 ${o.immune ? "opacity-60" : ""}`}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="shrink-0 text-sm font-bold text-bp-text tabular-nums">
                    #{o.order_number ?? "—"}
                  </div>
                  <div className="truncate text-[13px] text-bp-muted">
                    {o.market_name || "—"}
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-bp-faint">
                  <span className="tabular-nums">
                    {t("overdue.dispatched")}: {formatDate(o.dispatched_at)}
                  </span>
                  <span className="tabular-nums">
                    {t("overdue.deadline")}: {formatDate(o.deadline_at)}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                <span
                  className={`min-w-10 rounded-md px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${lateToneClass[lateTone(o.late_days)]}`}
                >
                  {o.late_days} {t("overdue.days")}
                </span>
                {/* Chegara — summaning chap tomonida (dizayndagidek). */}
                <div className="flex flex-row-reverse flex-wrap items-center gap-1.5">
                  {o.immune ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-bp-faint">
                      <ShieldCheck className="size-3.5" />
                      {t("overdue.immune")}
                    </span>
                  ) : (
                    <div className="whitespace-nowrap text-[13px] font-semibold tabular-nums text-bp-text">
                      {formatSum(o.penalty_now)} {t("currency")}
                    </div>
                  )}
                  {o.capped && !o.immune && (
                    <div className="inline-flex h-5 items-center rounded-[4px] bg-bp-warn-soft px-1.5 text-xs font-bold text-bp-warn">
                      {t("overdue.capped")}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {expanded && (
        <div className="hidden overflow-x-auto border-t border-bp-border md:block">
          <table className="w-full border-collapse text-[13px] lg:min-w-[640px] lg:text-sm">
            <thead className="bg-bp-head text-xs uppercase tracking-[0.02em] text-bp-head-ink">
              <tr className={HEAD_ROW}>
                <th className={cx(TH, "text-left")}>{t("order")}</th>
                <th className={cx(TH, "text-left")}>{t("market")}</th>
                <th className={cx(TH, "text-left")}>{t("overdue.dispatched")}</th>
                <th className={cx(TH, "text-left")}>{t("overdue.deadline")}</th>
                <th className={cx(TH, "text-center")}>{t("overdue.lateDays")}</th>
                <th className={cx(TH, "text-right")}>{t("overdue.penalty")}</th>
              </tr>
            </thead>
            <tbody>
              {c.orders.map((o) => (
                <tr
                  key={o.id}
                  className={cx(ROW, o.immune && "opacity-60")}
                >
                  <td className={cx(TD, "font-semibold text-bp-text! tabular-nums")}>
                    #{o.order_number ?? "—"}
                  </td>
                  <td className={cx(TD, "text-bp-muted! lg:whitespace-normal")}>
                    {o.market_name || "—"}
                  </td>
                  <td className={cx(TD, "text-bp-muted! tabular-nums")}>
                    {formatDate(o.dispatched_at)}
                  </td>
                  <td className={cx(TD, "text-bp-muted! tabular-nums")}>
                    {formatDate(o.deadline_at)}
                  </td>
                  <td className={cx(TD, "text-center")}>
                    <span
                      className={`inline-block min-w-10 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${lateToneClass[lateTone(o.late_days)]}`}
                    >
                      {o.late_days}
                    </span>
                  </td>
                  <td className={cx(TD, "text-right")}>
                    {o.immune ? (
                      /*
                        ⚠️ Modul langaridan OLDIN jo'natilgan — shtrafga
                        tushmaydi. Buni ko'rsatmasak admin «nega bunga
                        shtraf yo'q» deb hayron bo'lardi.
                      */
                      <span
                        className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-bp-faint"
                        title={t("overdue.immuneHint")}
                      >
                        <ShieldCheck className="size-3.5" />
                        {t("overdue.immune")}
                      </span>
                    ) : (
                      <span className="inline-flex flex-col items-end gap-1 lg:flex-row lg:items-center lg:justify-end lg:gap-1.5">
                        {/*
                          ⚠️ Chegara faqat URILGANDA ko'rsatiladi. Ilgari
                          har qatorda bir xil «50 000» turardi — o'nta
                          qatorda takrorlangan son ma'lumot emas, shovqin.
                        */}
                        {o.capped && (
                          <span
                            title={t("overdue.cappedHint", {
                              cap: formatSum(o.base_tariff),
                            })}
                            className="inline-flex h-5 items-center gap-0.5 rounded-[4px] bg-bp-warn-soft px-1.5 text-xs font-bold uppercase text-bp-warn"
                          >
                            <Siren className="size-3" />
                            {t("overdue.capped")}
                          </span>
                        )}
                        <span className="whitespace-nowrap font-semibold tabular-nums text-bp-text">
                          {formatSum(o.penalty_now)} {t("currency")}
                        </span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default memo(OverdueTab);
