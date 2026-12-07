import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { message } from "antd";
import {
  PieChart,
  Banknote,
  Wallet,
  LineChart,
  HandCoins,
  CalendarDays,
  Info,
  Check,
  History,
} from "../../../shared/ui/icons";
import {
  Button,
  Card,
  IconTile,
  PageHeader,
  TABLE,
  TONE_SOFT,
  cx,
  type Tone,
} from "../../../shared/ui/bp";
import { useInvestor } from "../../../shared/api/hooks/useInvestor";
import DateRangeFilter from "../components/DateRangeFilter";
import ExportButton from "../components/ExportButton";
import { formatMoney } from "../components/format";

// 'YYYY-MM-DD' → 'DD.MM.YYYY'
const fmtYmd = (ymd?: string) => {
  if (!ymd) return "—";
  const [y, m, d] = ymd.split("-");
  return d && m && y ? `${d}.${m}.${y}` : ymd;
};

/**
 * Planshet (768–1023) da amallar tarixi jadval bo'lib qoladi, lekin
 * `index.css` dagi eski `@media (max-width: 900px)` qoidasi jadvalni kartaga
 * aylantiradi (th yashiriladi, td grid bo'ladi) — `!` bilan qaytariladi.
 */
const MD_ROW = "max-lg:border-b-0!";
const MD_TH = "max-lg:table-cell! max-lg:px-3.5";
const MD_TD =
  "max-lg:table-cell! max-lg:border-b-0! px-4! py-[11px]! text-[13px]! max-lg:px-3.5!";

/** Amal turi yorlig'ining ohangi (dizayn «InvestorMyInvestment»). */
const TYPE_TONE: Record<string, Tone> = {
  capital: "blue",
  capital_withdrawal: "orange",
  distribution: "emerald",
  stake: "violet",
};

/** Ohang matnlari (Okean `tone()`: fg / ink), tungi rejimda och. */
const AMBER_FG = "text-amber-600 dark:text-amber-300";
const EMERALD_FG = "text-emerald-600 dark:text-emerald-300";
const ROSE_FG = "text-rose-600 dark:text-rose-300";
/** Kunlik jadvalda yechib olingan kun qatori. */
const WITHDRAW_ROW = "bg-amber-50 dark:bg-amber-500/[0.06]";
/** Ichki karta (jami / kunlik kartalar). */
const IN_CARD = "rounded-bp-in border border-bp-border";

const fmtDate = (ms?: number) => {
  if (!ms) return "—";
  const d = new Date(Number(ms));
  return d.toLocaleDateString("uz-UZ", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const InvestorMyInvestment = () => {
  const { t } = useTranslation(["investor"]);
  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const [page, setPage] = useState(1);

  const { getMyInvestment, getMyLedger, getMyDaily, getMyBasisRequest, approveBasis, rejectBasis } = useInvestor();
  const { data: basisReqRes } = getMyBasisRequest();
  const basisReq = basisReqRes?.data;
  // Hero balanslari HAR DOIM lifetime (joriy holat) — sana filtriga bog'liq emas.
  const { data: miRes, isLoading } = getMyInvestment();
  const { data: ledRes } = getMyLedger({ page, limit: 20 });
  const { data: dailyRes } = getMyDaily({ startDate: from, endDate: to });
  const daily = dailyRes?.data ?? {};
  const dailyDays: any[] = Array.isArray(daily.days) ? daily.days : [];
  const dailyTotals = daily.totals ?? { revenue: 0, postProfit: 0, investorShare: 0, distributed: 0 };
  // Eng yangi kun yuqorida
  const daysDesc = [...dailyDays].reverse();

  const mi = miRes?.data ?? {};
  const led = ledRes?.data ?? {};
  const items = Array.isArray(led.items) ? led.items : [];
  const totalPages = Math.max(1, Math.ceil((led.total ?? 0) / (led.limit ?? 20)));

  // "Hozir olishingiz mumkin" = ishlab topilgan − yechib olingan. Manfiy bo'lsa
  // (ishlab topilgandan ko'proq olingan) — yechishga narsa yo'q (0), ortig'i AVANS.
  const undistributedRaw = Number(mi.undistributed) || 0;
  const availableToWithdraw = Math.max(0, undistributedRaw);
  const advanceTaken = undistributedRaw < 0 ? -undistributedRaw : 0;

  const typeLabel: Record<string, string> = {
    capital: t("typeCapital", "Kapital kiritish"),
    capital_withdrawal: t("typeCapitalWithdrawal", "Kapital qaytarish"),
    distribution: t("typeDistribution", "Foyda olish"),
    stake: t("typeStake", "Ulush o'zgarishi"),
  };

  const dash = "—";

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      {/* Sarlavha */}
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <PageHeader
          icon={<PieChart />}
          title={t("myMoneyTitle", "Mening foydam")}
          subtitle={t("myMoneySubtitle", "Qancha foyda topdingiz, qanchasini oldingiz va qancha qoldi")}
        />
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:flex-wrap md:items-center md:gap-2.5">
          <DateRangeFilter from={from} to={to} onChange={(f, tt) => { setFrom(f); setTo(tt); }} />
          <ExportButton scope="personal" from={from} to={to} />
        </div>
      </div>

      {/* Foyda asosi o'zgarishi taklifi — tasdiqlash */}
      {basisReq && (
        <div className="flex flex-col gap-3 rounded-bp-card border border-amber-600 bg-bp-warn-soft p-3.5 md:flex-row md:flex-wrap md:items-center md:justify-between md:px-[18px] md:py-4 dark:border-amber-300">
          <div className="flex items-start gap-3">
            <IconTile icon={<Info />} tone="amber" size="sm" />
            <div className="flex flex-col gap-0.5">
              <p className="m-0 text-sm font-bold text-bp-warn">
                {t("basisRequestTitle", "Foyda asosini o'zgartirish taklifi")}
              </p>
              <p className="m-0 text-[13px] text-bp-text">
                {t("basisRequestBody", "Yangi asos")}:{" "}
                <b>{basisReq.requested_basis === "net" ? t("basisNet", "Sof foyda") : t("basisGross", "Yalpi marja")}</b>
                {" — "}
                {t("basisRequestConfirm", "tasdiqlaysizmi?")}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 md:flex">
            <Button
              variant="primary"
              onClick={() =>
                approveBasis.mutate(undefined, {
                  onSuccess: () => message.success(t("basisApproved", "Tasdiqlandi")),
                })
              }
              className="max-md:h-11"
            >
              <Check />
              {t("approve", "Tasdiqlash")}
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                rejectBasis.mutate(undefined, {
                  onSuccess: () => message.success(t("basisRejected", "Rad etildi")),
                })
              }
              className="max-md:h-11"
            >
              {t("reject", "Rad etish")}
            </Button>
          </div>
        </div>
      )}

      {/* HERO — 3 ta asosiy raqam (sodda til) */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 lg:grid-cols-3 lg:gap-4">
        {/* Jami ishlab topilgan foyda */}
        <div className="bp-hero flex flex-col gap-2.5 rounded-bp-card p-[18px] shadow-bp-brand md:col-span-2 md:gap-3 md:p-5 lg:col-span-1 lg:p-[22px]">
          <div className="flex items-center justify-between">
            <div className="flex size-10 items-center justify-center rounded-[10px] bg-white/[0.18] lg:size-11">
              <LineChart className="size-5 lg:size-[22px]" />
            </div>
            <span className="rounded-bp-pill bg-white/20 px-2.5 py-[3px] text-xs font-semibold">{mi.ownershipPct ?? 0}% {t("share", "ulush")}</span>
          </div>
          <p className="m-0 text-[13px] text-white/85">{t("totalEarned", "Jami ishlab topgan foydangiz")}</p>
          <p className="m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums lg:text-[28px]">{isLoading ? "…" : formatMoney(mi.accruedProfitShare)}</p>
        </div>

        {/* Yechib olingan */}
        <Card className="flex flex-col gap-2.5 border-t-[3px] border-t-amber-600 p-[18px] md:gap-3 md:p-5 lg:p-[22px] dark:border-t-amber-300">
          <div className="flex items-center justify-between">
            <div className="flex size-10 items-center justify-center rounded-[10px] bg-amber-100 text-amber-600 lg:size-11 dark:bg-amber-500/15 dark:text-amber-300">
              <HandCoins className="size-5 lg:size-[22px]" />
            </div>
          </div>
          <p className="m-0 text-[13px] text-bp-muted">{t("totalWithdrawn", "Yechib olgan pulingiz")}</p>
          <p className="m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums text-amber-800 lg:text-[28px] dark:text-amber-300">{isLoading ? "…" : formatMoney(mi.distributionsPaid)}</p>
        </Card>

        {/* Qoldiq — olishingiz mumkin (hech qachon manfiy emas; ortig'i = avans) */}
        <div
          className={cx(
            "flex flex-col gap-2.5 rounded-bp-card border p-[18px] md:gap-3 md:p-5 lg:p-[22px]",
            advanceTaken > 0
              ? "border-bp-border bg-bp-card shadow-bp-card"
              : "border-emerald-600 bg-emerald-100 shadow-bp-ring dark:border-emerald-300 dark:bg-emerald-500/15",
          )}
        >
          <div className="flex items-center justify-between">
            <div
              className={cx(
                "flex size-10 items-center justify-center rounded-[10px] lg:size-11",
                advanceTaken > 0 ? "bg-bp-sub text-bp-muted" : cx("bg-emerald-100 dark:bg-emerald-500/15", EMERALD_FG),
              )}
            >
              <Wallet className="size-5 lg:size-[22px]" />
            </div>
            <span
              className={cx(
                "rounded-bp-pill px-2.5 py-[3px] text-xs font-semibold",
                advanceTaken > 0 ? "bg-bp-sub text-bp-muted" : cx("bg-emerald-100 dark:bg-emerald-500/15", EMERALD_FG),
              )}
            >
              {t("available", "mavjud")}
            </span>
          </div>
          <p className="m-0 text-[13px] text-bp-muted">{t("availableToWithdraw", "Hozir olishingiz mumkin")}</p>
          <p
            className={cx(
              "m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums lg:text-[28px]",
              advanceTaken > 0 ? "text-bp-text" : "text-emerald-700 dark:text-emerald-300",
            )}
          >
            {isLoading ? "…" : formatMoney(availableToWithdraw)}
          </p>
          {advanceTaken > 0 && (
            <p className="m-0 rounded-bp-in bg-bp-sub px-2.5 py-1.5 text-xs leading-[1.45] text-bp-muted">
              {t("advanceNote", "Ishlab topilgandan ko'proq olingan")}:{" "}
              <b className="text-bp-text">{formatMoney(advanceTaken)}</b>.{" "}
              {t("advanceNote2", "Bu qarz emas — kelgusi foydadan hisobga olinadi.")}
            </p>
          )}
        </div>
      </div>

      {/* Ikkilamchi — kapital, ulush, ROI (kichik, aniq izohli) */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-3 lg:gap-4">
        <Card className="flex items-center gap-3 p-3.5 md:flex-col md:items-start md:gap-2 md:px-4 lg:flex-row lg:items-center lg:gap-3 lg:p-4">
          <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.blue)}>
            <Banknote className="size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="m-0 text-xs text-bp-muted">{t("capitalInvested", "Kiritilgan kapital")}</p>
            <p className="m-0 text-[17px] font-bold tabular-nums text-bp-text lg:text-lg">{formatMoney(mi.capitalInvested)}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-3.5 md:flex-col md:items-start md:gap-2 md:px-4 lg:flex-row lg:items-center lg:gap-3 lg:p-4">
          <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.violet)}>
            <PieChart className="size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="m-0 text-xs text-bp-muted">{t("ownership", "Egalik ulushi")}</p>
            <p className="m-0 text-[17px] font-bold tabular-nums text-bp-text lg:text-lg">{mi.ownershipPct ?? 0}%</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-3.5 md:flex-col md:items-start md:gap-2 md:px-4 lg:flex-row lg:items-center lg:gap-3 lg:p-4">
          <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.emerald)}>
            <LineChart className="size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="m-0 text-xs text-bp-muted">{t("roiPlain", "Qaytim (foyda / kapital)")}</p>
            <p className="m-0 text-[17px] font-bold tabular-nums text-bp-text lg:text-lg">
              {mi.accruedRoiPct != null ? `${mi.accruedRoiPct}%` : dash}
            </p>
          </div>
        </Card>
      </div>

      {/* KUNLIK JADVAL — asosiy: qaysi kuni qancha tushum + sizning foydangiz + yechib olgan */}
      <Card className="flex flex-col gap-3 p-3.5 md:gap-3.5 md:px-5 md:py-[18px] lg:pb-5 lg:pt-4">
        <div className="flex items-center gap-3">
          <IconTile icon={<CalendarDays />} />
          <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
            {t("dailyTitle2", "Kunlik hisobot")}
          </h3>
        </div>
        <p className="m-0 flex items-start gap-1.5 text-xs leading-[1.45] text-bp-muted lg:-mt-1">
          <Info className="mt-px size-3.5 shrink-0" />
          {t("dailyHint", "Har kuni qancha tushum bo'lgani, undan biznes foydasi va sizning ulushingiz, hamda o'sha kuni yechib olgan pulingiz.")}
        </p>

        {/* Jami strip */}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-2.5">
          <div className={cx(IN_CARD, "flex min-w-0 flex-col gap-1 bg-bp-card-2 px-3 py-2.5 md:px-3.5 md:py-3")}>
            <p className="m-0 text-xs text-bp-muted">{t("totalRevenue", "Jami tushum")}</p>
            <p className="m-0 text-sm font-bold tabular-nums text-bp-text [overflow-wrap:anywhere] md:text-[15px]">{formatMoney(dailyTotals.revenue)}</p>
          </div>
          <div className={cx(IN_CARD, "flex min-w-0 flex-col gap-1 bg-bp-card-2 px-3 py-2.5 md:px-3.5 md:py-3")}>
            <p className="m-0 text-xs text-bp-muted">{t("totalProfit", "Jami foyda")}</p>
            <p className="m-0 text-sm font-bold tabular-nums text-bp-text [overflow-wrap:anywhere] md:text-[15px]">{formatMoney(dailyTotals.postProfit)}</p>
          </div>
          <div className={cx(IN_CARD, "flex min-w-0 flex-col gap-1 bg-emerald-100 px-3 py-2.5 md:px-3.5 md:py-3 dark:bg-emerald-500/15")}>
            <p className="m-0 text-xs text-bp-muted">{t("totalYourProfit", "Jami sizning foydangiz")}</p>
            <p className={cx("m-0 text-sm font-bold tabular-nums [overflow-wrap:anywhere] md:text-[15px]", EMERALD_FG)}>{formatMoney(dailyTotals.investorShare)}</p>
          </div>
          <div className={cx(IN_CARD, "flex min-w-0 flex-col gap-1 bg-amber-100 px-3 py-2.5 md:px-3.5 md:py-3 dark:bg-amber-500/15")}>
            <p className="m-0 text-xs text-bp-muted">{t("periodWithdrawn", "Davrda yechib olgan")}</p>
            <p className={cx("m-0 text-sm font-bold tabular-nums [overflow-wrap:anywhere] md:text-[15px]", AMBER_FG)}>{formatMoney(dailyTotals.distributed)}</p>
          </div>
        </div>

        {daysDesc.length === 0 ? (
          <p className="m-0 px-5 pb-8 pt-7 text-center text-sm text-bp-faint">{t("noData", "Ma'lumot yo'q")}</p>
        ) : (
          <>
            {/* Kompyuter: jadval */}
            <div className="max-h-96 overflow-auto rounded-bp-in border border-bp-border max-lg:hidden">
              <table className="w-full min-w-[760px] border-collapse text-[13px]">
                <thead className="sticky top-0 z-10 bg-bp-head">
                  <tr className={TABLE.headRow}>
                    <th className="h-10 px-3.5 font-semibold whitespace-nowrap">{t("date", "Sana")}</th>
                    <th className="h-10 px-3.5 text-right font-semibold whitespace-nowrap">{t("dayRevenue", "Tushum")}</th>
                    <th className="h-10 px-3.5 text-right font-semibold whitespace-nowrap">{t("dayExpense", "Xarajat")}</th>
                    <th className="h-10 px-3.5 text-right font-semibold whitespace-nowrap">{t("dayProfit", "Foyda")}</th>
                    <th className="h-10 px-3.5 text-center font-semibold whitespace-nowrap">{t("share", "Ulush")}</th>
                    <th className="h-10 px-3.5 text-right font-semibold whitespace-nowrap">{t("yourProfit", "Sizning foydangiz")}</th>
                    <th className="h-10 px-3.5 text-right font-semibold whitespace-nowrap">{t("withdrawnDay", "Yechib olgan")}</th>
                  </tr>
                </thead>
                <tbody>
                  {daysDesc.map((d: any) => (
                    <tr
                      key={d.date}
                      className={cx("border-t border-bp-border", d.distributed > 0 ? WITHDRAW_ROW : "")}
                    >
                      <td className="whitespace-nowrap px-3.5 py-2.5 tabular-nums text-bp-muted">{fmtYmd(d.date)}</td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right tabular-nums text-bp-text">{formatMoney(d.revenue)}</td>
                      <td className={cx("whitespace-nowrap px-3.5 py-2.5 text-right tabular-nums", d.opex > 0 ? ROSE_FG : "text-bp-faint")}>{d.opex > 0 ? formatMoney(d.opex) : dash}</td>
                      <td className={cx("whitespace-nowrap px-3.5 py-2.5 text-right tabular-nums", d.postProfit < 0 ? ROSE_FG : "text-bp-text")}>{formatMoney(d.postProfit)}</td>
                      <td className="px-3.5 py-2.5 text-center tabular-nums text-bp-muted">{d.ownershipPct}%</td>
                      <td className={cx("whitespace-nowrap px-3.5 py-2.5 text-right font-bold tabular-nums", d.investorShare < 0 ? ROSE_FG : EMERALD_FG)}>{formatMoney(d.investorShare)}</td>
                      <td className={cx("whitespace-nowrap px-3.5 py-2.5 text-right font-semibold tabular-nums", d.distributed > 0 ? AMBER_FG : "text-bp-faint")}>
                        {d.distributed > 0 ? formatMoney(d.distributed) : dash}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Telefon va planshet: kunlik kartalar (planshetda 2 ustun) */}
            <div className="flex flex-col gap-2 md:grid md:grid-cols-2 md:items-start md:gap-2.5 lg:hidden">
              {daysDesc.map((d) => (
                <div
                  key={d.date}
                  className={cx(IN_CARD, "flex flex-col gap-2.5 p-3", d.distributed > 0 ? WITHDRAW_ROW : "")}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <b className="text-sm tabular-nums text-bp-text">{fmtYmd(d.date)}</b>
                    <span className="flex flex-col items-end">
                      <span className="text-xs text-bp-muted">{t("yourProfit", "Sizning foydangiz")}</span>
                      <b className={cx("text-[15px] tabular-nums", d.investorShare < 0 ? ROSE_FG : EMERALD_FG)}>{formatMoney(d.investorShare)}</b>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-dashed border-bp-border pt-2.5 tabular-nums">
                    <span className="flex flex-col gap-0.5">
                      <span className="text-xs text-bp-muted">{t("dayRevenue", "Tushum")}</span>
                      <span className="text-[13px] text-bp-text">{formatMoney(d.revenue)}</span>
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-xs text-bp-muted">{t("dayExpense", "Xarajat")}</span>
                      <span className={cx("text-[13px]", d.opex > 0 ? ROSE_FG : "text-bp-faint")}>{d.opex > 0 ? formatMoney(d.opex) : dash}</span>
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-xs text-bp-muted">{t("dayProfit", "Foyda")}</span>
                      <span className={cx("text-[13px]", d.postProfit < 0 ? ROSE_FG : "text-bp-text")}>{formatMoney(d.postProfit)}</span>
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-xs text-bp-muted">{t("share", "Ulush")}</span>
                      <span className="text-[13px] text-bp-text">{d.ownershipPct}%</span>
                    </span>
                    <span className="col-span-2 flex justify-between gap-2">
                      <span className="text-xs text-bp-muted">{t("withdrawnDay", "Yechib olgan")}</span>
                      <b className={cx("text-[13px]", d.distributed > 0 ? AMBER_FG : "text-bp-faint")}>
                        {d.distributed > 0 ? formatMoney(d.distributed) : dash}
                      </b>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Ledger tarixi */}
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-bp-border px-3.5 py-3.5 md:px-5 md:py-4">
          <IconTile icon={<History />} />
          <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
            {t("ledgerHistory", "Barcha amallar tarixi")}
          </h3>
        </div>
        {items.length === 0 ? (
          <p className="m-0 px-5 pb-8 pt-7 text-center text-sm text-bp-faint">
            {t("noData", "Ma'lumot yo'q")}
          </p>
        ) : (
          <>
            {/* Planshet va kompyuter: jadval */}
            <div className={cx(TABLE.wrap, "max-md:hidden")}>
              <table className={cx(TABLE.table, "lg:min-w-[640px]")}>
                <thead>
                  <tr className={cx(TABLE.headRow, MD_ROW)}>
                    <th className={cx(TABLE.th, MD_TH)}>{t("date", "Sana")}</th>
                    <th className={cx(TABLE.th, MD_TH)}>{t("type", "Tur")}</th>
                    <th className={cx(TABLE.th, MD_TH)}>{t("amount", "Miqdor")}</th>
                    <th className={cx(TABLE.th, MD_TH)}>{t("note", "Izoh")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((e: any, i: number) => (
                    <tr
                      key={`${i}-${e.type}-${e.occurred_at}`}
                      className={cx(TABLE.row, MD_ROW)}
                    >
                      <td className={cx(MD_TD, "whitespace-nowrap tabular-nums text-bp-muted!")}>
                        {fmtDate(e.occurred_at)}
                      </td>
                      <td className={MD_TD}>
                        <span className={cx("inline-flex items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold h-6", TONE_SOFT[TYPE_TONE[e.type] ?? "neutral"])}>
                          {typeLabel[e.type] ?? e.type}
                        </span>
                      </td>
                      <td className={cx(MD_TD, "whitespace-nowrap font-semibold tabular-nums text-bp-text!")}>
                        {e.type === "stake" && e.ownershipBps != null
                          ? `${(e.ownershipBps / 100).toFixed(2)}%`
                          : formatMoney(e.amount)}
                      </td>
                      <td className={cx(MD_TD, "text-bp-muted!")}>
                        {e.note || dash}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Telefon: amallar ro'yxati (kartalar) */}
            <div className="md:hidden">
              {items.map((e: (typeof items)[number], i: number) => (
                <div
                  key={`${i}-${e.type}-${e.occurred_at}`}
                  className="flex flex-col gap-1.5 border-t border-bp-border px-3.5 py-3 first:border-t-0"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <span className="text-[13px] tabular-nums text-bp-muted">{fmtDate(e.occurred_at)}</span>
                    <span className={cx("inline-flex items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold h-[26px]", TONE_SOFT[TYPE_TONE[e.type] ?? "neutral"])}>
                      {typeLabel[e.type] ?? e.type}
                    </span>
                  </div>
                  <b className="text-[15px] tabular-nums text-bp-text">
                    {e.type === "stake" && e.ownershipBps != null
                      ? `${(e.ownershipBps / 100).toFixed(2)}%`
                      : formatMoney(e.amount)}
                  </b>
                  <span className="text-[13px] text-bp-muted">{e.note || dash}</span>
                </div>
              ))}
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2.5 border-t border-bp-border px-3.5 py-3 tabular-nums md:justify-end md:gap-2 md:px-5">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="bp-focus flex size-11 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-base text-bp-text transition-colors hover:bg-bp-strip disabled:cursor-not-allowed disabled:bg-bp-sub disabled:text-bp-faint disabled:opacity-50 md:size-8 md:rounded-bp-seg md:text-sm"
                >
                  ‹
                </button>
                <span className="min-w-12 text-center text-sm text-bp-muted md:min-w-0">
                  {page} / {totalPages}
                </span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="bp-focus flex size-11 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-base text-bp-text transition-colors hover:bg-bp-strip disabled:cursor-not-allowed disabled:bg-bp-sub disabled:text-bp-faint disabled:opacity-50 md:size-8 md:rounded-bp-seg md:text-sm"
                >
                  ›
                </button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
};

export default memo(InvestorMyInvestment);
