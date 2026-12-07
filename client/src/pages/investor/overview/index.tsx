import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  LineChart,
  ShoppingCart,
  PackageCheck,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  PieChart,
} from "../../../shared/ui/icons";
import { Card, IconTile, PageHeader } from "../../../shared/ui/bp";
import { useInvestor } from "../../../shared/api/hooks/useInvestor";
import StatCard from "../components/StatCard";
import InvestorRevenueChart from "../components/InvestorRevenueChart";
import DateRangeFilter from "../components/DateRangeFilter";
import ExportButton from "../components/ExportButton";
import { formatMoney } from "../components/format";

const InvestorOverview = () => {
  const { t } = useTranslation(["investor"]);
  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const range = { startDate: from, endDate: to };

  const { getOverview, getRevenue, getCashPosition, getOrderFlow } = useInvestor();
  const { data: ovRes, isLoading: ovLoading } = getOverview(range);
  const { data: revRes, isLoading: revLoading } = getRevenue({ ...range, period: "daily" });
  const { data: cashRes } = getCashPosition();
  const { data: flowRes } = getOrderFlow(range);

  const ov = ovRes?.data ?? {};
  const rev = revRes?.data ?? {};
  const cash = cashRes?.data ?? {};
  const flow = flowRes?.data ?? {};
  const series = Array.isArray(rev.data) ? rev.data : [];

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      {/* Sarlavha + sana filtri */}
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <PageHeader
          icon={<PieChart />}
          title={t("overviewTitle", "Umumiy ko'rinish")}
          subtitle={t("overviewSubtitle", "Biznes salomatligi — ulushdor ko'rinishi")}
        />
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:flex-wrap md:items-center md:gap-2.5">
          <DateRangeFilter
            from={from}
            to={to}
            onChange={(f, tt) => {
              setFrom(f);
              setTo(tt);
            }}
          />
          <ExportButton scope="business" from={from} to={to} />
        </div>
      </div>

      {/* KPI kartalari */}
      <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard
          icon={<LineChart />}
          label={t("netProfit", "Sof foyda (davr)")}
          value={ovLoading ? "…" : formatMoney(ov.profit)}
          tone="emerald"
        />
        <StatCard
          icon={<ShoppingCart />}
          label={t("acceptedOrders", "Qabul qilingan buyurtmalar")}
          value={ovLoading ? "…" : ov.acceptedCount ?? 0}
          tone="blue"
        />
        <StatCard
          icon={<PackageCheck />}
          label={t("soldPaid", "Sotilgan / to'langan")}
          value={ovLoading ? "…" : ov.soldAndPaid ?? 0}
          tone="violet"
        />
        <StatCard
          icon={<Wallet />}
          label={t("netCash", "Sof naqd pozitsiya")}
          value={formatMoney(cash.netCashPosition)}
          tone="rose"
          badge={t("current", "joriy")}
        />
      </div>

      {/* Foyda dinamikasi grafigi */}
      <InvestorRevenueChart
        data={series}
        loading={revLoading}
        title={t("profitTrend", "Foyda dinamikasi")}
      />

      {/* Buyurtma oqimi qisqacha */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-4">
        <Card className="flex items-center justify-between gap-3 p-4 md:p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="m-0 text-[13px] text-bp-muted">
              {t("successRate", "Muvaffaqiyat darajasi")}
            </p>
            <p className="m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums text-emerald-600 md:text-[26px] dark:text-emerald-300">
              {flow.successRate ?? 0}%
            </p>
          </div>
          <IconTile icon={<ArrowUpRight />} tone="emerald" size="lg" />
        </Card>
        <Card className="flex items-center justify-between gap-3 p-4 md:p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="m-0 text-[13px] text-bp-muted">
              {t("returnRate", "Qaytish / bekor darajasi")}
            </p>
            <p className="m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums text-rose-600 md:text-[26px] dark:text-rose-300">
              {flow.returnRate ?? 0}%
            </p>
          </div>
          <IconTile icon={<ArrowDownRight />} tone="rose" size="lg" />
        </Card>
      </div>
    </div>
  );
};

export default memo(InvestorOverview);
