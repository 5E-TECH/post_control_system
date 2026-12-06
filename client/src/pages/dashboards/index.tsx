import { memo, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useChart } from "../../shared/api/hooks/useChart";
import { useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import { buildAdminPath } from "../../shared/const";
import {
  CheckCircle,
  DollarSign,
  ShoppingCart,
  XCircle,
  TrendingUp,
  X,
} from "../../shared/ui/icons";
import { useTranslation } from "react-i18next";
import { useCourierStatCard } from "../../shared/api/hooks/useCourierStatCard";
import { useMarketStatCard } from "../../shared/api/hooks/useMarketStatCard";

import { DatePicker } from "antd";

import dayjs from "dayjs";
import CustomCalendar from "../../shared/components/customDate";
import Leaderboard from "../../shared/components/Leaderboard";
import SalesChart from "../../shared/components/SalesChart";
import AdvancedStatsChart from "../../shared/components/AdvancedStatsChart";
import { Card, IconTile, PageHeader, Pill, type Tone } from "../../shared/ui/bp";

const { RangePicker } = DatePicker;

/** Ikki ustunli kartalar: tor ekranda bitta, keng ekranda yonma-yon. */
const PAIR_GRID =
  "grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] items-start gap-4";

const SkeletonBox = ({ className }: { className?: string }) => (
  <div
    className={`animate-pulse bg-bp-sub rounded-bp-seg ${className}`}
  />
);

const Dashboards = () => {
  const { t } = useTranslation(["dashboard"]);
  const [fromDate, setFromDate] = useState<string | undefined>(undefined);
  const [toDate, setToDate] = useState<string | undefined>(undefined);
  const [showAllMarkets, setShowAllMarkets] = useState(false);
  const [showAllCouriers, setShowAllCouriers] = useState(false);

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Redux'dan role va id olish
  const role = useSelector((state: RootState) => state.roleSlice.role);
  const currentUserId = useSelector((state: RootState) => state.roleSlice.id);

  // Investor bosh dashboard'dan foydalanmaydi — to'g'ridan-to'g'ri o'zining
  // equity (investitsiya) sahifasiga yo'naltiramiz. Aks holda login'dan keyin
  // bo'sh dashboard'da qolib ketardi.
  if (role === "investor") {
    return <Navigate to={buildAdminPath("investor")} replace />;
  }

  let data: any;
  let isLoading: boolean = false;

  if (role === "superadmin" || role === "admin" || role === "registrator" || role === "logist") {
    ({ data, isLoading } = useChart().getChart({
      startDate: fromDate,
      endDate: toDate,
    }));
  } else if (role === "courier") {
    ({ data, isLoading } = useCourierStatCard().getChart({
      startDate: fromDate,
      endDate: toDate,
    }));
  } else if (role === "market" || role === "operator") {
    ({ data, isLoading } = useMarketStatCard().getChart({
      startDate: fromDate,
      endDate: toDate,
    }));
  }

  const dashboard = data?.data?.orders?.data;
  const aboutCourier = data?.data?.myStat?.data;
  const aboutMarket = data?.data?.myStat?.data;

  const ordersData =
    data?.data?.markets?.data?.map((market: any) => ({
      nomi: market?.market?.name + ` (${market.sellingRate}%)`,
      buyurtmalar: market?.totalOrders,
      sotilgan: market?.soldOrders,
    })) ?? [];

  const couriersData =
    data?.data?.couriers?.data?.map((courier: any) => ({
      nomi: courier?.courier?.name + ` (${courier.successRate}%)`,
      buyurtmalar: courier?.totalOrders,
      sotilgan: courier?.soldOrders,
    })) ?? [];

  const couriers = data?.data?.topCouriers?.data ?? [];
  const markets = data?.data?.topMarkets?.data ?? [];
  const operators = data?.data?.topOperators?.data ?? [];

  const visibleMarkets = showAllMarkets ? ordersData : ordersData.slice(0, 10);
  const visibleCouriers = showAllCouriers
    ? couriersData
    : couriersData.slice(0, 10);

  // Success rate hisoblash
  const totalOrders = dashboard?.acceptedCount || 0;
  const soldOrders = dashboard?.soldAndPaid || 0;
  const successRate = totalOrders > 0 ? ((soldOrders / totalOrders) * 100).toFixed(1) : 0;

  // O'zbek formatida sana
  const formatDateUz = (dateStr: string) => {
    const months = [
      "yanvar", "fevral", "mart", "aprel", "may", "iyun",
      "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"
    ];
    const date = dayjs(dateStr);
    return `${date.date()}-${months[date.month()]}`;
  };

  let titleText = `${t("title")}`;

  if (fromDate && toDate && fromDate === toDate) {
    titleText = `${formatDateUz(fromDate)} statistikasi`;
  } else if (fromDate && toDate && fromDate !== toDate) {
    titleText = `${formatDateUz(fromDate)} - ${formatDateUz(toDate)}`;
  } else if (fromDate && !toDate) {
    titleText = `${formatDateUz(fromDate)} dan boshlab`;
  } else if (!fromDate && toDate) {
    titleText = `${formatDateUz(toDate)} gacha`;
  }

  return (
    <div className="flex w-full flex-col gap-4 px-4 pb-6 pt-[18px] sm:gap-5 sm:px-7 sm:pb-8 sm:pt-6">
      {/* Header */}
      <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
        {/* Title */}
        <PageHeader
          icon={<TrendingUp />}
          title={titleText}
          subtitle={t("dateRange")}
        />

        {/* Date Picker */}
        <div className="w-full sm:w-auto">
          {isLoading ? (
            <SkeletonBox className="w-full sm:w-72 h-10" />
          ) : (
            <>
              <div className="flex items-center gap-2">
                {!isMobile ? (
                  <RangePicker
                    size="large"
                    value={[
                      fromDate ? dayjs(fromDate) : null,
                      toDate ? dayjs(toDate) : null,
                    ]}
                    onChange={(dates) => {
                      setFromDate(
                        dates?.[0] ? dates[0].format("YYYY-MM-DD") : undefined
                      );
                      setToDate(
                        dates?.[1] ? dates[1].format("YYYY-MM-DD") : undefined
                      );
                    }}
                    className="h-10 w-full sm:w-72 [&]:rounded-bp-ctl! [&_.ant-picker-input>input]:text-sm! [&_.ant-picker-suffix]:text-bp-faint! [&_.ant-picker-separator]:text-bp-faint! dark:[&]:border-bp-line! dark:[&]:bg-bp-card! dark:hover:border-bp-focus! dark:[&.ant-picker-focused]:border-bp-focus! dark:[&_.ant-picker-input>input]:text-bp-text! dark:[&_.ant-picker-input>input]:placeholder-bp-faint!"
                  />
                ) : (
                  <CustomCalendar
                    from={fromDate ? dayjs(fromDate) : null}
                    to={toDate ? dayjs(toDate) : null}
                    setFrom={(date: any) =>
                      setFromDate(date ? date.format("YYYY-MM-DD") : undefined)
                    }
                    setTo={(date: any) =>
                      setToDate(date ? date.format("YYYY-MM-DD") : undefined)
                    }
                  />
                )}
                {/* Clear Button */}
                {(fromDate || toDate) && (
                  <button
                    onClick={() => {
                      setFromDate(undefined);
                      setToDate(undefined);
                    }}
                    className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-danger-line bg-bp-bad-soft text-bp-danger transition hover:brightness-95"
                  >
                    <X className="size-[18px]" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Stat Cards */}
      <div className={`grid grid-cols-2 ${role === "registrator" || role === "logist" || role === "operator" ? "lg:grid-cols-3" : "lg:grid-cols-4"} gap-3 sm:gap-4`}>
        {isLoading ? (
          [...Array(4)].map((_, i) => (
            <div key={i} className="flex flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card sm:p-[18px]">
              <SkeletonBox className="size-[38px]" />
              <SkeletonBox className="w-20 h-4" />
              <SkeletonBox className="w-16 h-8" />
            </div>
          ))
        ) : (
          <>
            {role === "courier" && (
              <>
                <StatCard
                  icon={<ShoppingCart className="w-5 h-5" />}
                  label={t("totalOrders")}
                  value={aboutCourier?.totalOrders || 0}
                  tone="blue"
                />
                <StatCard
                  icon={<CheckCircle className="w-5 h-5" />}
                  label={t("solded")}
                  value={aboutCourier?.soldOrders || 0}
                  tone="green"
                />
                <StatCard
                  icon={<XCircle className="w-5 h-5" />}
                  label={t("cancelled")}
                  value={aboutCourier?.canceledOrders || 0}
                  tone="red"
                />
                <StatCard
                  icon={<DollarSign className="w-5 h-5" />}
                  label={t("profit")}
                  value={`${Number(aboutCourier?.profit || 0).toLocaleString()}`}
                  suffix="UZS"
                  tone="amber"
                />
              </>
            )}

            {(role === "market" || role === "operator") && (
              <>
                <StatCard
                  icon={<ShoppingCart className="w-5 h-5" />}
                  label={t("totalOrders")}
                  value={aboutMarket?.totalOrders || 0}
                  tone="blue"
                />
                <StatCard
                  icon={<CheckCircle className="w-5 h-5" />}
                  label={t("solded")}
                  value={aboutMarket?.soldOrders || 0}
                  tone="green"
                />
                <StatCard
                  icon={<XCircle className="w-5 h-5" />}
                  label={t("cancelled")}
                  value={aboutMarket?.canceledOrders || 0}
                  tone="red"
                />
                {role === "market" && (
                  <StatCard
                    icon={<DollarSign className="w-5 h-5" />}
                    label={t("profit")}
                    value={`${Number(aboutMarket?.profit || 0).toLocaleString()}`}
                    suffix="UZS"
                    tone="amber"
                  />
                )}
              </>
            )}

            {(role === "superadmin" || role === "admin" || role === "registrator" || role === "logist") && (
              <>
                <StatCard
                  icon={<ShoppingCart className="w-5 h-5" />}
                  label={t("totalOrders")}
                  value={dashboard?.acceptedCount || 0}
                  tone="blue"
                />
                <StatCard
                  icon={<CheckCircle className="w-5 h-5" />}
                  label={t("solded")}
                  value={dashboard?.soldAndPaid || 0}
                  tone="green"
                  badge={`${successRate}%`}
                />
                <StatCard
                  icon={<XCircle className="w-5 h-5" />}
                  label={t("cancelled")}
                  value={dashboard?.cancelled || 0}
                  tone="red"
                />
                {(role === "superadmin" || role === "admin") && (
                  <StatCard
                    icon={<DollarSign className="w-5 h-5" />}
                    label={t("profit")}
                    value={`${Number(dashboard?.profit || 0).toLocaleString()}`}
                    suffix="UZS"
                    tone="amber"
                  />
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Role-based Rendering */}
      {(role === "superadmin" || role === "admin" || role === "registrator") && (
        <>
          {/* Advanced Stats Chart - Full Width (faqat admin/superadmin) */}
          {(role === "superadmin" || role === "admin") && (
            <div>
              <AdvancedStatsChart startDate={fromDate} endDate={toDate} />
            </div>
          )}

          {/* Charts Grid */}
          <div className={PAIR_GRID}>
            <SalesChart
              title={t("marketStatistics")}
              data={visibleMarkets}
              type="markets"
              showAll={showAllMarkets}
              setShowAll={setShowAllMarkets}
            />
            <SalesChart
              title={t("courierStatistics")}
              data={visibleCouriers}
              type="couriers"
              showAll={showAllCouriers}
              setShowAll={setShowAllCouriers}
            />
          </div>

          {/* Leaderboards Grid */}
          <div className={PAIR_GRID}>
            <Leaderboard
              title={t("topMarkets")}
              data={markets}
              type="markets"
              currentUserId={currentUserId}
            />
            <Leaderboard
              title={t("topCouriers")}
              data={couriers}
              type="couriers"
              currentUserId={currentUserId}
            />
          </div>
        </>
      )}

      {/* Logist - kurierlar statistikasi va top 10 */}
      {role === "logist" && (
        <>
          <div>
            <SalesChart
              title={t("courierStatistics")}
              data={visibleCouriers}
              type="couriers"
              showAll={showAllCouriers}
              setShowAll={setShowAllCouriers}
            />
          </div>

          <div className={PAIR_GRID}>
            <Leaderboard
              title={t("topCouriers")}
              data={couriers}
              type="couriers"
              currentUserId={currentUserId}
            />
            <Leaderboard
              title={t("topMarkets")}
              data={markets}
              type="markets"
              currentUserId={currentUserId}
            />
          </div>
        </>
      )}

      {/* Market faqat marketlar reytingi va o'z statistikasini ko'radi */}
      {role === "market" && (
        <div className={PAIR_GRID}>
          <Leaderboard
            title={t("topMarkets")}
            data={markets}
            type="markets"
            currentUserId={currentUserId}
          />
          {operators.length > 0 && (
            <Leaderboard
              title={t("topOperators", "Top operatorlar")}
              data={operators}
              type="operators"
              currentUserId={currentUserId}
            />
          )}
        </div>
      )}

      {/* Operator - top marketlar va shu marketning top operatorlarini ko'radi */}
      {role === "operator" && (
        <div className={PAIR_GRID}>
          <Leaderboard
            title={t("topMarkets")}
            data={markets}
            type="markets"
            currentUserId={currentUserId}
          />
          <Leaderboard
            title={t("topOperators", "Top operatorlar")}
            data={operators}
            type="operators"
            currentUserId={currentUserId}
          />
        </div>
      )}

      {/* Courier faqat kuryerlar reytingi va o'z statistikasini ko'radi */}
      {role === "courier" && (
        <div className="flex flex-col gap-4">
          <Leaderboard
            title={t("topCouriers")}
            data={couriers}
            type="couriers"
            currentUserId={currentUserId}
          />
        </div>
      )}
    </div>
  );
};

// Stat Card Component - Redesigned
const StatCard = ({
  icon,
  label,
  value,
  tone,
  suffix,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  tone: Tone;
  suffix?: string;
  badge?: string;
}) => (
  <Card className="flex min-w-0 flex-col gap-2.5 p-4 sm:gap-3 sm:p-[18px]">
    <div className="flex items-center justify-between gap-2">
      {/* Icon */}
      <IconTile icon={icon} tone={tone} />

      {/* Badge */}
      {badge && (
        <Pill tone="green">
          {badge}
        </Pill>
      )}
    </div>

    {/* Label */}
    <p className="m-0 truncate text-xs text-bp-muted sm:text-[13px]">
      {label}
    </p>

    {/* Value */}
    <div className="flex min-w-0 items-baseline gap-1">
      <h2 className="m-0 truncate text-[21px] font-bold leading-tight tracking-[-0.02em] tabular-nums text-bp-text sm:text-2xl">
        {value}
      </h2>
      {suffix && (
        <span className="shrink-0 text-xs font-medium text-bp-muted sm:text-[13px]">
          {suffix}
        </span>
      )}
    </div>
  </Card>
);

export default memo(Dashboards);
