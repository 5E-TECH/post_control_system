import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Banknote,
  CreditCard,
  Wallet,
  Landmark,
  Truck,
  Store,
  Target,
  TrendingDown,
  Gauge,
  Percent,
  Boxes,
} from "../../../shared/ui/icons";
import { IconTile, PageHeader, cx } from "../../../shared/ui/bp";
import { useInvestor } from "../../../shared/api/hooks/useInvestor";
import StatCard from "../components/StatCard";
import InvestorRevenueChart from "../components/InvestorRevenueChart";
import DateRangeFilter from "../components/DateRangeFilter";
import ExportButton from "../components/ExportButton";
import { formatMoney } from "../components/format";

type Period = "daily" | "weekly" | "monthly" | "yearly";
const PERIODS: Period[] = ["daily", "weekly", "monthly", "yearly"];

/**
 * Ko'rsatkichlar to'ri: telefonda 2 ustun (toq sonli ro'yxatning oxirgi
 * kartasi to'liq enli), planshet va kompyuterda 3 ustun.
 */
const STAT_GRID =
  "grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 lg:gap-4 max-md:[&>*:last-child:nth-child(odd)]:col-span-2";
/** Bo'lim sarlavhasi (dizayn: 32px belgi + 16/700 nom). */
const SECTION_H2 =
  "m-0 mb-3 flex items-center gap-2.5 text-base font-bold tracking-[-0.02em] text-bp-text lg:mb-4";

const InvestorFinancials = () => {
  const { t } = useTranslation(["investor"]);
  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const [period, setPeriod] = useState<Period>("daily");

  const { getRevenue, getCashPosition, getNetProfit, getUnitEconomics } =
    useInvestor();
  const range = { startDate: from, endDate: to };
  const { data: revRes, isLoading: revLoading } = getRevenue({
    ...range,
    period,
  });
  const { data: cashRes } = getCashPosition();
  const { data: npRes } = getNetProfit(range);
  const { data: ueRes } = getUnitEconomics(range);

  const rev = revRes?.data ?? {};
  const cash = cashRes?.data ?? {};
  const np = npRes?.data ?? {};
  const ue = ueRes?.data ?? {};
  const series = Array.isArray(rev.data) ? rev.data : [];
  const summary = rev.summary ?? {};

  const periodLabel: Record<Period, string> = {
    daily: t("daily", "Kunlik"),
    weekly: t("weekly", "Haftalik"),
    monthly: t("monthly", "Oylik"),
    yearly: t("yearly", "Yillik"),
  };

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <PageHeader
          icon={<Banknote />}
          title={t("financialsTitle", "Moliya")}
          subtitle={t("financialsSubtitle", "Daromad, foyda va naqd pozitsiya")}
        />
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:flex-wrap md:items-center md:gap-2.5">
          <DateRangeFilter from={from} to={to} onChange={(f, tt) => { setFrom(f); setTo(tt); }} />
          <ExportButton scope="business" from={from} to={to} />
        </div>
      </div>

      {/* Daromad xulosasi */}
      <div className={STAT_GRID}>
        <StatCard
          icon={<Banknote />}
          label={t("totalProfit", "Jami foyda (davr)")}
          value={formatMoney(summary.totalRevenue)}
          tone="emerald"
        />
        <StatCard
          icon={<Store />}
          label={t("totalOrders", "Jami buyurtmalar")}
          value={summary.totalOrders ?? 0}
          tone="blue"
        />
        <StatCard
          icon={<Wallet />}
          label={t("avgProfit", "O'rtacha (davr birligi)")}
          value={formatMoney(summary.avgRevenue)}
          tone="violet"
        />
      </div>

      {/* Sof foyda (P&L) */}
      <div>
        <h2 className={SECTION_H2}>
          <IconTile icon={<Target />} size="sm" />
          {t("pnlTitle", "Sof foyda (P&L)")}
        </h2>
        <div className={STAT_GRID}>
          <StatCard
            icon={<Target />}
            label={t("grossProfit", "Gross foyda")}
            value={formatMoney(np.grossProfit)}
            tone="emerald"
          />
          <StatCard
            icon={<TrendingDown />}
            label={t("totalOpex", "Umumiy OpEx")}
            value={formatMoney(np.totalOpEx)}
            tone="rose"
          />
          <StatCard
            icon={<Wallet />}
            label={t("netProfitLabel", "Sof foyda")}
            value={formatMoney(np.netProfit)}
            tone="violet"
          />
        </div>
      </div>

      {/* Unit-economics */}
      <div>
        <h2 className={SECTION_H2}>
          <IconTile icon={<Gauge />} size="sm" />
          {t("unitEconomics", "Unit-economics")}
        </h2>
        <div className={STAT_GRID}>
          <StatCard
            icon={<Gauge />}
            label={t("revenuePerOrder", "Buyurtmaga foyda")}
            value={ue.revenuePerOrder != null ? formatMoney(ue.revenuePerOrder) : "—"}
            tone="blue"
          />
          <StatCard
            icon={<Percent />}
            label={t("takeRate", "Take-rate")}
            value={ue.takeRatePct != null ? `${ue.takeRatePct}%` : "—"}
            tone="amber"
          />
          <StatCard
            icon={<Boxes />}
            label={t("grossSold", "Savdo hajmi (GMV)")}
            value={formatMoney(ue.grossSold)}
            tone="teal"
          />
        </div>
      </div>

      {/* Period tanlash */}
      <div className="grid grid-cols-4 gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 md:flex md:flex-wrap md:self-start">
        {PERIODS.map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={cx(
              "bp-focus h-11 cursor-pointer rounded-bp-seg px-1 text-[13px] font-semibold transition md:h-8 md:px-3.5 md:text-sm",
              period === p
                ? "bp-primary shadow-bp-brand"
                : "text-bp-muted hover:text-bp-text",
            )}
          >
            {periodLabel[p]}
          </button>
        ))}
      </div>

      <InvestorRevenueChart
        data={series}
        loading={revLoading}
        title={t("profitTrend", "Foyda dinamikasi")}
      />

      {/* Naqd pozitsiya taqsimoti */}
      <div>
        <h2 className={SECTION_H2}>
          <IconTile icon={<Wallet />} size="sm" />
          {t("cashPosition", "Naqd pozitsiya")} ({t("current", "joriy")})
        </h2>
        <div className={STAT_GRID}>
          <StatCard
            icon={<Wallet />}
            label={t("netCash", "Sof naqd pozitsiya")}
            value={formatMoney(cash.netCashPosition)}
            tone="violet"
          />
          <StatCard
            icon={<Banknote />}
            label={t("cash", "Naqd")}
            value={formatMoney(cash.cash)}
            tone="green"
          />
          <StatCard
            icon={<CreditCard />}
            label={t("card", "Karta")}
            value={formatMoney(cash.card)}
            tone="sky"
          />
          <StatCard
            icon={<Landmark />}
            label={t("mainBalance", "Asosiy kassa")}
            value={formatMoney(cash.mainBalance)}
            tone="amber"
          />
          <StatCard
            icon={<Truck />}
            label={t("couriersTotal", "Kuryerlar (jami)")}
            value={formatMoney(cash.couriersTotal)}
            tone="teal"
          />
          <StatCard
            icon={<Store />}
            label={t("marketsTotal", "Marketlar (jami)")}
            value={formatMoney(cash.marketsTotal)}
            tone="rose"
          />
        </div>
      </div>
    </div>
  );
};

export default memo(InvestorFinancials);
