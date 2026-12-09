import React, { useMemo, useState } from "react";
import { sourceTypeLabel } from "../../../shared/const/source-type-labels";
import CashboxFilters, {
  applyCashboxFilters,
  EMPTY_FILTERS,
  hasActiveFilters,
  type CashboxFilterState,
} from "./cashboxFilters";
import HistoryPopup from "./historyPopup";
import { TrendingDown, Clock, ChevronRight, Banknote, CreditCard, Calendar, ArrowUpRight, ArrowDownLeft, ArrowLeftRight, Sparkles, LineChart } from "../../../shared/ui/icons";
// Dizayndagi «trend» belgisi (chiziqli grafik) — icons.tsx da yo'q.
import { IconTile, TONE_SOFT } from "../../../shared/ui/bp";
import { useTranslation } from "react-i18next";

/** Kirim / Chiqim kartasi (dizayn «BrCashDetail»): oq karta, rang faqat summa va belgida. */
const TOTAL_CARD =
  "flex min-w-0 flex-col gap-2.5 rounded-bp-card border border-bp-border bg-bp-card px-3.5 py-3.5 text-bp-text shadow-bp-card md:gap-3 md:px-5 md:py-[18px]";
/** Kichik kulrang yorliq (manba turi, «Ichki harakat»). */
const SUB_PILL =
  "inline-flex h-5 items-center whitespace-nowrap rounded-bp-pill bg-bp-sub px-2 text-xs font-semibold text-bp-muted";

type Props = {
  form: { from: string; to: string };
  income: number;
  outcome: number;
  cashboxHistory: any[];
  movements?: any[];
  /** Kassa kartalari — «Karta» filtrida nom ko'rsatish uchun. */
  cards?: any[];
};

const movementLabel = (m: any) => {
  if (m?.type === "card_to_card")
    return `O'tkazma: ${m?.fromCard?.name || "?"} → ${m?.toCard?.name || "?"}`;
  if (m?.type === "cash_to_card")
    return `Naqddan kartaga: ${m?.toCard?.name || "?"}`;
  if (m?.type === "card_to_cash")
    return `Kartadan naqdga: ${m?.fromCard?.name || "?"}`;
  return "Ko'chirma";
};

const CashboxHistoryComponent: React.FC<Props> = ({
  income,
  outcome,
  cashboxHistory,
  movements = [],
  cards = [],
}) => {
  const [filters, setFilters] = useState<CashboxFilterState>(EMPTY_FILTERS);
  const filtering = hasActiveFilters(filters);

  /**
   * ⚠️ `useMemo` MAJBURIY — komponent pastda `React.memo` bilan
   * o'ralgan. JSX ichida inline `.filter(...)` yozilsa har renderda
   * yangi massiv tug'iladi va memo ishlamay qoladi.
   */
  const rows = useMemo(
    () => applyCashboxFilters(cashboxHistory || [], filters),
    [cashboxHistory, filters],
  );

  /**
   * ⚠️ FILTR QO'YILGANDA `movements` YASHIRILADI.
   *
   * Ichki ko'chirmalarda `source_type`, `operation_type`,
   * `payment_method` va `card_id` maydonlari UMUMAN YO'Q — ular boshqa
   * jadvaldan (`cashbox_card_movement`). Filtrlanmasa «Kuryer to'lovi»
   * tanlanganda ham ko'chirma qatori ro'yxatda turib qolardi va
   * hisoblagich yolg'on gapirardi.
   */
  const shownMovements = filtering ? [] : movements;

  /**
   * ⚠️ YIG'INDILAR FILTRLANGAN TO'PLAMDAN QAYTA HISOBLANADI.
   *
   * Server `income`/`outcome` ni BUTUN davr bo'yicha qaytaradi. Agar
   * filtr qo'yilib kartalar tegilmasa — ro'yxatda 5 qator, kartada esa
   * 42 qatorning yig'indisi turardi. Pul sahifasida bu yolg'on.
   *
   * ⚠️ `Number()` shart: `amount` bigint transformer orqali keladi.
   */
  const totals = useMemo(() => {
    if (!filtering) return { income: income ?? 0, outcome: outcome ?? 0 };
    let i = 0;
    let o = 0;
    for (const r of rows) {
      const a = Number(r?.amount) || 0;
      if (r?.operation_type === "income") i += a;
      else o += a;
    }
    return { income: i, outcome: o };
  }, [filtering, rows, income, outcome]);
  const { t } = useTranslation("payment");
  const [showHistory, setShowHistory] = useState(false);
  const [select, setSelect] = useState("");

  const handleHistoryPopup = (id: string) => {
    setSelect(id);
    setShowHistory(true);
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const isToday = date.toDateString() === today.toDateString();
    const isYesterday = date.toDateString() === yesterday.toDateString();

    if (isToday) {
      return {
        primary: date.toLocaleTimeString("uz-UZ", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        secondary: "Bugun"
      };
    }
    if (isYesterday) {
      return {
        primary: date.toLocaleTimeString("uz-UZ", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        secondary: "Kecha"
      };
    }
    return {
      primary: date.toLocaleDateString("uz-UZ", {
        day: "2-digit",
        month: "short",
      }),
      secondary: date.toLocaleTimeString("uz-UZ", {
        hour: "2-digit",
        minute: "2-digit",
      })
    };
  };

  const getPaymentMethodIcon = (method: string) => {
    if (method === "cash") return <Banknote size={12} className="text-green-600 dark:text-green-400" />;
    return <CreditCard size={12} className="text-blue-600 dark:text-blue-400" />;
  };

  const getRoleBadge = (role: string) => {
    const styles: Record<string, { bg: string; text: string; label: string }> = {
      superadmin: { bg: TONE_SOFT.red, text: "", label: "SA" },
      admin: { bg: TONE_SOFT.violet, text: "", label: "AD" },
      registrator: { bg: TONE_SOFT.blue, text: "", label: "RG" },
      courier: { bg: TONE_SOFT.amber, text: "", label: "KR" },
      market: { bg: TONE_SOFT.emerald, text: "", label: "MK" },
    };
    return styles[role] || { bg: TONE_SOFT.neutral, text: "", label: role?.slice(0, 2).toUpperCase() };
  };


  return (
    <div className="flex w-full flex-col gap-4">
      {/* Income va Outcome Summary Cards - Modern Glass Design */}
      <div className="grid grid-cols-2 gap-2.5 md:gap-4">
        {/* Income Card */}
        <div className={TOTAL_CARD}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 md:gap-2.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-bp-ok-soft text-bp-ok md:size-[38px] md:rounded-[10px]">
                  <ArrowDownLeft className="size-4 md:size-[18px]" />
                </div>
                <span className="truncate text-[13px] font-semibold text-bp-muted capitalize">
                  {t("income") || "kirim"}
                </span>
              </div>
              <LineChart aria-hidden="true" className="size-4 shrink-0 text-bp-ok md:size-[18px]" />
            </div>
            <p className="m-0 mt-2.5 text-xl font-bold tracking-[-0.02em] text-bp-ok tabular-nums break-all md:mt-3 md:text-[26px] md:leading-tight">
              +{totals.income.toLocaleString("uz-UZ")}
            </p>
            <p className="m-0 mt-0.5 text-xs font-medium text-bp-muted md:text-[13px]">UZS</p>
          </div>
        </div>

        {/* Outcome Card */}
        <div className={TOTAL_CARD}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 md:gap-2.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-bp-bad-soft text-bp-bad md:size-[38px] md:rounded-[10px]">
                  <ArrowUpRight className="size-4 md:size-[18px]" />
                </div>
                <span className="truncate text-[13px] font-semibold text-bp-muted capitalize">
                  {t("expense") || "chiqim"}
                  {filtering && " (filtr)"}
                </span>
              </div>
              <TrendingDown className="size-4 shrink-0 text-bp-bad md:size-[18px]" />
            </div>
            <p className="m-0 mt-2.5 text-xl font-bold tracking-[-0.02em] text-bp-bad tabular-nums break-all md:mt-3 md:text-[26px] md:leading-tight">
              -{totals.outcome.toLocaleString("uz-UZ")}
            </p>
            <p className="m-0 mt-0.5 text-xs font-medium text-bp-muted md:text-[13px]">UZS</p>
          </div>
        </div>
      </div>

      {/* History List - Modern Card Design */}
      <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card">
        {/* Header */}
        <div className="relative z-[2] border-b border-bp-border px-4 py-3.5 md:px-5 md:py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <IconTile icon={<Clock />} />
              <div className="min-w-0">
                <h3 className="m-0 text-base font-bold tracking-[-0.01em] text-bp-text">
                  {t("to'lovTarixi") || "To'lov tarixi"}
                </h3>
                <p className="m-0 text-xs text-bp-muted">So'nggi operatsiyalar</p>
              </div>
            </div>
            <div className="flex h-7 items-center gap-1.5 rounded-full bg-bp-brand-soft px-2.5 text-bp-brand-ink">
              <Sparkles size={14} />
              <span className="text-xs font-semibold">
                {/*
                  ⚠️ Filtr faol bo'lsa «N tadan M tasi» ko'rsatiladi —
                  admin nechta yozuv YASHIRINGANINI bilishi shart, aks
                  holda «yozuvlarim yo'qoldi» degan xulosa chiqadi.
                */}
                {filtering
                  ? `${cashboxHistory?.length || 0} tadan ${rows.length} tasi`
                  : `${(cashboxHistory?.length || 0) + (movements?.length || 0)} ta`}
              </span>
            </div>
          </div>

          {/* Filtrlar */}
          <div className="mt-3.5">
            <CashboxFilters
              rows={cashboxHistory || []}
              cards={cards}
              value={filters}
              onChange={setFilters}
            />
            {filtering && (movements?.length || 0) > 0 && (
              <p className="m-0 mt-2 text-xs text-bp-muted">
                {movements?.length} ta ichki ko'chirma yashirildi — ularda
                amal turi va to'lov usuli bo'lmaydi.
              </p>
            )}
          </div>
        </div>

        {/* History Items */}
        <div className="max-h-[520px] overflow-y-auto">
          {rows.length + (shownMovements?.length || 0) === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center md:py-16">
              <div className="mb-1 flex size-[72px] items-center justify-center rounded-full bg-bp-sub text-bp-faint">
                <Clock size={30} />
              </div>
              {/*
                ⚠️ IKKI XIL BO'SH HOLAT.
                Filtr faolligida sabab boshqacha: yozuv yo'qolgani emas,
                tanlangan SANA ORALIG'IDA shu turdagi yozuv yo'qligi.
                Buni aytmasak admin «maosh yo'qolibdi» deb o'ylaydi.
              */}
              {filtering ? (
                <>
                  <p className="m-0 text-sm font-semibold text-bp-text">Filtrga mos yozuv yo'q</p>
                  <p className="m-0 max-w-[280px] text-center text-xs text-bp-muted">
                    Tanlangan sana oralig'ida bu turdagi amal bo'lmagan.
                    Sana oralig'ini kengaytiring yoki filtrni tozalang.
                  </p>
                </>
              ) : (
                <>
                  <p className="m-0 text-sm font-semibold text-bp-text">{t("noHistory")}</p>
                  <p className="m-0 text-xs text-bp-muted">Hozircha operatsiyalar yo'q</p>
                </>
              )}
            </div>
          ) : (
            <div className="divide-y divide-bp-border">
              {[
                ...(rows || []).map((h: any) => ({
                  ...h,
                  __movement: false,
                })),
                ...(shownMovements || []).map((m: any) => ({
                  ...m,
                  __movement: true,
                })),
              ]
                .sort(
                  (a: any, b: any) =>
                    Number(b?.created_at) - Number(a?.created_at),
                )
                .map((item: any, inx: number) => {
                const dateInfo = formatDate(Number(item?.created_at));

                // Ichki ko'chirma/konvertatsiya — NEYTRAL satr (kirim/chiqimga sanalmaydi)
                if (item.__movement) {
                  return (
                    <div
                      key={`mv-${item.id}`}
                      className="flex items-center justify-between gap-3 bg-bp-strip px-4 py-3 md:gap-3.5 md:px-5"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1 md:gap-3.5">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-bp-sub md:size-[42px]">
                          <ArrowLeftRight
                            size={20}
                            className="text-bp-muted"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="m-0 mb-1 truncate text-[13px] font-semibold text-bp-text">
                            {movementLabel(item)}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={SUB_PILL}>
                              Ichki harakat
                            </span>
                            <span className="truncate text-xs text-bp-faint">
                              {item?.createdByUser?.name || ""}
                              {item?.comment ? ` · ${item.comment}` : ""}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1 text-right md:mr-[30px]">
                        <p className="m-0 whitespace-nowrap text-sm font-semibold text-bp-muted tabular-nums">
                          {(item?.amount ?? 0).toLocaleString("uz-UZ")}
                          <span className="ml-0.5 text-xs font-medium">
                            so'm
                          </span>
                        </p>
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap text-xs tabular-nums">
                          <Calendar
                            size={12}
                            className="text-bp-faint"
                          />
                          <span className="text-bp-muted">
                            {dateInfo.primary}
                          </span>
                          <span className="text-bp-faint">
                            {dateInfo.secondary}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }

                const roleBadge = getRoleBadge(item?.createdByUser?.role);
                const isIncome = item?.operation_type !== "expense";

                return (
                  <div
                    onClick={() => handleHistoryPopup(item.id)}
                    key={inx}
                    className="group flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-bp-row-hover md:gap-3.5 md:px-5"
                  >
                    {/* Left Side - Icon & Info */}
                    <div className="flex items-center gap-3 min-w-0 flex-1 md:gap-3.5">
                      {/* Operation Icon */}
                      <div className="relative">
                        <div
                          className={`flex size-10 items-center justify-center rounded-[10px] md:size-[42px] ${
                            isIncome
                              ? "bg-bp-ok-soft"
                              : "bg-bp-bad-soft"
                          }`}
                        >
                          {isIncome ? (
                            <LineChart
                              aria-hidden="true"
                              size={20}
                              className="text-bp-ok"
                            />
                          ) : (
                            <TrendingDown
                              size={20}
                              className="text-bp-bad"
                            />
                          )}
                        </div>
                        {/* Role badge */}
                        <div className={`absolute -bottom-1.5 -right-1.5 flex h-5 min-w-6 items-center justify-center rounded-md border-2 border-bp-card px-0.5 ${roleBadge.bg}`}>
                          <span className={`text-xs font-extrabold leading-none ${roleBadge.text}`}>
                            {roleBadge.label}
                          </span>
                        </div>
                      </div>

                      {/* Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="m-0 truncate text-sm font-semibold text-bp-text">
                            {item?.createdByUser?.name || "Noma'lum"}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Source Type */}
                          <span className={SUB_PILL}>
                            {sourceTypeLabel(item?.source_type)}
                            {/* Qo'lda chiqim kategoriyasi (bo'lsa) */}
                            {item?.expense_category_name
                              ? ` · ${item.expense_category_name}`
                              : ""}
                          </span>
                          {/* Payment Method */}
                          {item?.payment_method && (
                            <span className="flex items-center gap-1 text-xs text-bp-muted">
                              {getPaymentMethodIcon(item?.payment_method)}
                              {item?.payment_method === "cash"
                                ? "Naqd"
                                : item?.payment_method === "click_to_market"
                                ? "Click (Market)"
                                : "Click"}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right Side - Amount & Time */}
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <div className="flex flex-col items-end gap-1 text-right">
                        <p
                          className={`m-0 whitespace-nowrap text-[15px] font-bold tabular-nums ${
                            isIncome
                              ? "text-bp-ok"
                              : "text-bp-bad"
                          }`}
                        >
                          {isIncome ? "+" : "-"}
                          {(item?.amount ?? 0).toLocaleString("uz-UZ")}
                          <span className="ml-0.5 text-xs font-medium">so'm</span>
                        </p>
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap text-xs tabular-nums">
                          <Calendar size={12} className="text-bp-faint" />
                          <span className="text-bp-muted">
                            {dateInfo.primary}
                          </span>
                          <span className="text-bp-faint">
                            {dateInfo.secondary}
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        size={16}
                        className="text-bp-faint transition-transform group-hover:translate-x-0.5 group-hover:text-bp-brand-ink max-md:hidden"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {showHistory && (
        <HistoryPopup id={select} onClose={() => setShowHistory(false)} />
      )}
    </div>
  );
};

export const CashboxHistory = React.memo(CashboxHistoryComponent);
