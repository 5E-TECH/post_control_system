import { memo, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  AreaChart,
  Bar,
  BarChart,
  ComposedChart,
  Line,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Calendar,
  BarChart3,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  ShoppingCart,
  Info,
} from "../../ui/icons";
import { useRevenue } from "../../api/hooks/useRevenue";
import { Card, CardHeader, IconTile, type Tone } from "../../ui/bp";
import dayjs from "dayjs";
import isoWeek from "dayjs/plugin/isoWeek";

dayjs.extend(isoWeek);

type PeriodType = "daily" | "weekly" | "monthly" | "yearly";
type ChartViewType = "area" | "bar" | "composed";

interface AdvancedStatsChartProps {
  className?: string;
  startDate?: string;
  endDate?: string;
}

// Pul formatlash
const formatMoney = (value: number) => {
  if (value >= 1000000000) {
    return `${(value / 1000000000).toFixed(1)}B`;
  } else if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  } else if (value >= 1000) {
    return `${(value / 1000).toFixed(0)}K`;
  }
  return value.toLocaleString();
};

// Foiz o'zgarishini hisoblash
const calculatePercentChange = (current: number, previous: number): number => {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
};

// Custom Tooltip
const CustomTooltip = ({ active, payload }: any) => {
  const { t } = useTranslation("dashboard");

  if (!active || !payload || !payload.length) return null;

  const data = payload[0].payload;

  return (
    <div className="min-w-[220px] rounded-bp-in border border-bp-border bg-bp-card p-4 text-bp-text shadow-bp-pop">
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-bp-border">
        <Calendar className="w-4 h-4 text-bp-brand" />
        <span className="font-semibold text-sm text-bp-text">
          {data.label}
        </span>
      </div>

      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-bp-muted text-sm">
            {t("revenue")}:
          </span>
          <span className="font-bold text-bp-ok">
            {Number(data.revenue).toLocaleString()} UZS
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-bp-muted text-sm">
            {t("orders")}:
          </span>
          <span className="font-bold text-bp-text">
            {data.ordersCount}
          </span>
        </div>
        {data.avgOrderValue !== undefined && (
          <div className="flex justify-between items-center pt-2 border-t border-bp-border">
            <span className="text-bp-muted text-sm">
              {t("average")}:
            </span>
            <span className="font-semibold text-bp-brand-ink">
              {Number(data.avgOrderValue).toLocaleString()} UZS
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

// Comparison Card - soddalashtirilgan
const COMPARE_CARD =
  "min-w-0 rounded-bp-in border border-bp-border bg-bp-card-2 p-3.5";

const ComparisonCard = ({
  title,
  description,
  currentValue,
  previousValue,
  currentLabel,
  previousLabel,
  icon,
  tone,
  suffix = "",
  isLoading,
  infoText,
}: {
  title: string;
  description: string;
  currentValue: number;
  previousValue: number;
  currentLabel: string;
  previousLabel: string;
  icon: React.ReactNode;
  tone: Tone;
  suffix?: string;
  isLoading?: boolean;
  infoText?: string;
}) => {
  const percentChange = calculatePercentChange(currentValue, previousValue);
  const isPositive = percentChange > 0;
  const isNeutral = percentChange === 0;
  const difference = currentValue - previousValue;

  if (isLoading) {
    return (
      <div className={COMPARE_CARD}>
        <div className="animate-pulse">
          <div className="h-4 bg-bp-sub rounded-bp-seg w-20 mb-3" />
          <div className="h-8 bg-bp-sub rounded-bp-seg w-32 mb-2" />
          <div className="h-3 bg-bp-sub rounded-bp-seg w-24" />
        </div>
      </div>
    );
  }

  return (
    <div className={`${COMPARE_CARD} relative flex flex-col gap-2.5`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <IconTile icon={icon} tone={tone} size="sm" />
          <div className="min-w-0">
            <span className="text-[13px] font-semibold text-bp-text">
              {title}
            </span>
            <p className="m-0 text-xs text-bp-muted">{description}</p>
          </div>
        </div>
        {infoText && (
          <div className="relative group/info shrink-0">
            <Info className="size-[18px] text-bp-faint cursor-help" />
            <div className="absolute right-0 top-6 z-50 w-48 p-2 bg-bp-text text-bp-card text-xs rounded-bp-seg shadow-bp-pop opacity-0 invisible group-hover/info:opacity-100 group-hover/info:visible transition-all">
              {infoText}
            </div>
          </div>
        )}
      </div>

      {/* Current Value */}
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[22px] font-bold leading-tight tracking-[-0.02em] tabular-nums text-bp-text">
            {formatMoney(currentValue)}
            <span className="text-xs font-medium text-bp-muted ml-1">{suffix}</span>
          </div>
          <div className="text-xs text-bp-muted">{currentLabel}</div>
        </div>

        <div className="flex flex-col items-end gap-0.5 text-right">
          <div className={`flex h-6 items-center gap-1 px-2 rounded-bp-pill text-xs font-semibold ${
            isNeutral
              ? "bg-bp-sub text-bp-muted"
              : isPositive
              ? "bg-bp-ok-soft text-bp-ok"
              : "bg-bp-bad-soft text-bp-bad"
          }`}>
            {isNeutral ? <Minus className="w-3 h-3" /> : isPositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
            {Math.abs(percentChange)}%
          </div>
          <div className={`text-xs ${isNeutral ? "text-bp-muted" : isPositive ? "text-bp-ok" : "text-bp-bad"}`}>
            {isPositive ? "+" : ""}{formatMoney(difference)}
          </div>
        </div>
      </div>

      {/* Previous */}
      <div className="flex items-center justify-between pt-2 border-t border-bp-border text-xs">
        <span className="text-bp-muted flex items-center gap-1">
          {isPositive ? <TrendingUp className="w-3 h-3 text-bp-ok" /> : isNeutral ? <Minus className="w-3 h-3" /> : <TrendingDown className="w-3 h-3 text-bp-bad" />}
          {previousLabel}:
        </span>
        <span className="font-semibold text-bp-text">
          {formatMoney(previousValue)} {suffix}
        </span>
      </div>
    </div>
  );
};

// Period button
const PeriodButton = ({
  period,
  currentPeriod,
  onClick,
  label,
}: {
  period: PeriodType;
  currentPeriod: PeriodType;
  onClick: (p: PeriodType) => void;
  label: string;
}) => (
  <button
    onClick={() => onClick(period)}
    className={`
      bp-focus inline-flex h-8 items-center px-3 sm:px-3.5 rounded-bp-seg text-[13px] sm:text-sm font-semibold transition cursor-pointer
      ${
        currentPeriod === period
          ? "bp-gradient text-white shadow-bp-brand"
          : "text-bp-muted hover:text-bp-text"
      }
    `}
  >
    {label}
  </button>
);

// Main Component
const AdvancedStatsChart = memo(
  ({ className = "", startDate, endDate }: AdvancedStatsChartProps) => {
    const { t } = useTranslation("dashboard");
    const [period, setPeriod] = useState<PeriodType>("daily");
    const [chartView, setChartView] = useState<ChartViewType>("area");

    // Tanlangan kun oralig'i bor-yo'qligini tekshirish
    const hasCustomDateRange = !!(startDate && endDate);

    // Tanlangan kun oralig'i uchun comparison
    const customRangeComparison = useMemo(() => {
      if (!startDate || !endDate) return null;

      const start = dayjs(startDate);
      const end = dayjs(endDate);
      const daysDiff = end.diff(start, "day") + 1;

      const prevEnd = start.subtract(1, "day");
      const prevStart = prevEnd.subtract(daysDiff - 1, "day");

      return {
        current: { start: startDate, end: endDate, label: `${start.format("DD.MM")} - ${end.format("DD.MM")}`, days: daysDiff },
        previous: { start: prevStart.format("YYYY-MM-DD"), end: prevEnd.format("YYYY-MM-DD"), label: `${prevStart.format("DD.MM")} - ${prevEnd.format("DD.MM")}`, days: daysDiff },
      };
    }, [startDate, endDate]);

    // Standart date ranges (bugun, kecha, bu hafta, o'tgan hafta)
    const dateRanges = useMemo(() => {
      const today = dayjs();
      const yesterday = today.subtract(1, "day");
      const weekStart = today.startOf("isoWeek");
      const lastWeekStart = weekStart.subtract(1, "week");

      return {
        today: { start: today.format("YYYY-MM-DD"), end: today.format("YYYY-MM-DD") },
        yesterday: { start: yesterday.format("YYYY-MM-DD"), end: yesterday.format("YYYY-MM-DD") },
        thisWeek: { start: weekStart.format("YYYY-MM-DD"), end: today.format("YYYY-MM-DD") },
        lastWeek: { start: lastWeekStart.format("YYYY-MM-DD"), end: lastWeekStart.endOf("isoWeek").format("YYYY-MM-DD") },
      };
    }, []);

    // Fetch main chart data
    const { data: mainData, isLoading: mainLoading } = useRevenue().getRevenue({
      period,
      startDate,
      endDate,
    });

    // Tanlangan oraliq uchun data
    const { data: customCurrentData, isLoading: customCurrentLoading } = useRevenue().getRevenue({
      period: "daily",
      startDate: customRangeComparison?.current.start,
      endDate: customRangeComparison?.current.end,
    });

    const { data: customPreviousData, isLoading: customPreviousLoading } = useRevenue().getRevenue({
      period: "daily",
      startDate: customRangeComparison?.previous.start,
      endDate: customRangeComparison?.previous.end,
    });

    // Standart comparison data
    const { data: todayData, isLoading: todayLoading } = useRevenue().getRevenue({
      period: "daily",
      startDate: dateRanges.today.start,
      endDate: dateRanges.today.end,
    });

    const { data: yesterdayData, isLoading: yesterdayLoading } = useRevenue().getRevenue({
      period: "daily",
      startDate: dateRanges.yesterday.start,
      endDate: dateRanges.yesterday.end,
    });

    const { data: thisWeekData, isLoading: thisWeekLoading } = useRevenue().getRevenue({
      period: "daily",
      startDate: dateRanges.thisWeek.start,
      endDate: dateRanges.thisWeek.end,
    });

    const { data: lastWeekData, isLoading: lastWeekLoading } = useRevenue().getRevenue({
      period: "daily",
      startDate: dateRanges.lastWeek.start,
      endDate: dateRanges.lastWeek.end,
    });

    // Summary ma'lumotlari
    const chartData = mainData?.data?.data || [];
    const summary = mainData?.data?.summary || { totalRevenue: 0, totalOrders: 0, avgRevenue: 0 };

    const customCurrentSummary = customCurrentData?.data?.summary || { totalRevenue: 0, totalOrders: 0 };
    const customPreviousSummary = customPreviousData?.data?.summary || { totalRevenue: 0, totalOrders: 0 };

    const todaySummary = todayData?.data?.summary || { totalRevenue: 0, totalOrders: 0 };
    const yesterdaySummary = yesterdayData?.data?.summary || { totalRevenue: 0, totalOrders: 0 };
    const thisWeekSummary = thisWeekData?.data?.summary || { totalRevenue: 0, totalOrders: 0 };
    const lastWeekSummary = lastWeekData?.data?.summary || { totalRevenue: 0, totalOrders: 0 };

    // Hafta raqamini sana oralig'iga aylantirish
    const getWeekDateRange = (weekNum: number, year: number) => {
      const months = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
      // Hafta boshini topish (ISO week)
      const weekStart = dayjs().year(year).isoWeek(weekNum).startOf("isoWeek");
      const weekEnd = weekStart.endOf("isoWeek");
      return `${weekStart.date()}-${weekEnd.date()} ${months[weekStart.month()]}`;
    };

    const enrichedChartData = useMemo(() => {
      // Hafta raqamlari uchun to'g'ri yilni aniqlash
      const baseYear = startDate ? dayjs(startDate).year() : dayjs().year();
      let prevWeekNum = 0;
      let currentYear = baseYear;

      return chartData.map((item: any, index: number) => {
        let label = item.label;

        // Haftalik formatni aniqlash va o'zgartirish
        if (period === "weekly" && item.label) {
          // Label "W01", "W47", "01", "47" ko'rinishida bo'lishi mumkin
          const weekMatch = item.label.toString().match(/^W?(\d+)$/);
          if (weekMatch) {
            const weekNum = parseInt(weekMatch[1]);

            // Agar hafta raqami oldingi haftadan kichik bo'lsa, yangi yilga o'tgan
            // Masalan: 47 -> 48 -> 49 -> 50 -> 51 -> 52 -> 1 -> 2 -> 3
            if (index > 0 && weekNum < prevWeekNum && prevWeekNum > 40 && weekNum < 10) {
              currentYear++;
            }
            prevWeekNum = weekNum;

            label = getWeekDateRange(weekNum, currentYear);
          }
        }

        return {
          ...item,
          label,
          avgOrderValue: item.ordersCount > 0 ? Math.round(item.revenue / item.ordersCount) : 0,
        };
      });
    }, [chartData, period, startDate]);

    const periodLabels: Record<PeriodType, string> = {
      daily: t("daily"),
      weekly: t("weekly"),
      monthly: t("monthly"),
      yearly: t("yearly"),
    };

    const isComparisonLoading = todayLoading || yesterdayLoading || thisWeekLoading || lastWeekLoading || customCurrentLoading || customPreviousLoading;

    return (
      <Card className={`overflow-hidden ${className}`}>
        {/* Header */}
        <CardHeader
          className="max-sm:px-4"
          icon={<BarChart3 />}
          title={t("financialAnalysis")}
          subtitle={
            hasCustomDateRange
              ? `${dayjs(startDate).format("DD.MM.YYYY")} - ${dayjs(endDate).format("DD.MM.YYYY")}`
              : t("periodAnalysis")
          }
          actions={
            /* Period Selector - faqat grafik uchun */
            <div className="inline-flex flex-wrap gap-1 rounded-bp-ctl border border-bp-border bg-bp-sub p-1">
              {(["daily", "weekly", "monthly", "yearly"] as PeriodType[]).map((p) => (
                <PeriodButton
                  key={p}
                  period={p}
                  currentPeriod={period}
                  onClick={setPeriod}
                  label={periodLabels[p]}
                />
              ))}
            </div>
          }
        />

        {/* Comparison Cards - soddalashtirilgan 4 ta card */}
        <div className="border-b border-bp-border bg-bp-strip px-4 py-4 sm:px-5">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-3">
            {/* Agar tanlangan oraliq bo'lsa - daromad va buyurtmalar */}
            {hasCustomDateRange && customRangeComparison ? (
              <>
                <ComparisonCard
                  title={t("selectedPeriod")}
                  description={`${customRangeComparison.current.days} ${t("dayRevenue")}`}
                  currentValue={customCurrentSummary.totalRevenue}
                  previousValue={customPreviousSummary.totalRevenue}
                  currentLabel={customRangeComparison.current.label}
                  previousLabel={customRangeComparison.previous.label}
                  icon={<DollarSign className="w-4 h-4" />}
                  tone="violet"
                  suffix="UZS"
                  isLoading={isComparisonLoading}
                  infoText={t("selectedPeriodRevenueInfo")}
                />
                <ComparisonCard
                  title={t("selectedPeriod")}
                  description={`${customRangeComparison.current.days} ${t("dayOrders")}`}
                  currentValue={customCurrentSummary.totalOrders}
                  previousValue={customPreviousSummary.totalOrders}
                  currentLabel={customRangeComparison.current.label}
                  previousLabel={customRangeComparison.previous.label}
                  icon={<ShoppingCart className="w-4 h-4" />}
                  tone="blue"
                  isLoading={isComparisonLoading}
                  infoText={t("selectedPeriodOrdersInfo")}
                />
              </>
            ) : (
              <>
                {/* Bugungi daromad */}
                <ComparisonCard
                  title={t("todayRevenue")}
                  description={t("compareWithYesterday")}
                  currentValue={todaySummary.totalRevenue}
                  previousValue={yesterdaySummary.totalRevenue}
                  currentLabel={t("today")}
                  previousLabel={t("yesterday")}
                  icon={<DollarSign className="w-4 h-4" />}
                  tone="green"
                  suffix="UZS"
                  isLoading={isComparisonLoading}
                  infoText={t("todayRevenueInfo")}
                />
                {/* Bugungi buyurtmalar */}
                <ComparisonCard
                  title={t("todayOrders")}
                  description={t("compareWithYesterday")}
                  currentValue={todaySummary.totalOrders}
                  previousValue={yesterdaySummary.totalOrders}
                  currentLabel={t("today")}
                  previousLabel={t("yesterday")}
                  icon={<ShoppingCart className="w-4 h-4" />}
                  tone="blue"
                  isLoading={isComparisonLoading}
                  infoText={t("todayOrdersInfo")}
                />
              </>
            )}

            {/* Haftalik daromad */}
            <ComparisonCard
              title={t("thisWeekRevenue")}
              description={t("compareWithLastWeek")}
              currentValue={thisWeekSummary.totalRevenue}
              previousValue={lastWeekSummary.totalRevenue}
              currentLabel={t("thisWeek")}
              previousLabel={t("lastWeek")}
              icon={<DollarSign className="w-4 h-4" />}
              tone="amber"
              suffix="UZS"
              isLoading={isComparisonLoading}
              infoText={t("weekRevenueInfo")}
            />

            {/* Umumiy (grafik davri) */}
            <div className={`${COMPARE_CARD} relative flex flex-col gap-2.5`}>
              <div className="flex items-start gap-2.5">
                <IconTile icon={<BarChart3 className="w-4 h-4" />} tone="rose" size="sm" />
                <div className="min-w-0">
                  <span className="text-[13px] font-semibold text-bp-text">{t("chartPeriod")}</span>
                  <p className="m-0 text-xs text-bp-muted">{periodLabels[period]} {t("periodStats")}</p>
                </div>
              </div>
              <div className="flex flex-col gap-2 text-[13px]">
                <div className="flex justify-between gap-2">
                  <span className="text-bp-muted">{t("totalRevenue")}:</span>
                  <span className="font-bold text-bp-ok">{formatMoney(summary.totalRevenue)} UZS</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-bp-muted">{t("orders")}:</span>
                  <span className="font-bold text-bp-info">{summary.totalOrders}</span>
                </div>
                <div className="flex justify-between gap-2 pt-2 border-t border-bp-border">
                  <span className="text-bp-muted">{t("average")}:</span>
                  <span className="font-bold text-bp-brand-ink">{formatMoney(summary.avgRevenue)} UZS</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Chart Section */}
        <div className="flex flex-col gap-3 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h4 className="m-0 text-sm font-semibold text-bp-text">
              {periodLabels[period]} {t("revenueTrend")}
            </h4>
            <div className="inline-flex gap-1 rounded-bp-ctl border border-bp-border bg-bp-sub p-1">
              {(["area", "bar", "composed"] as ChartViewType[]).map((view) => (
                <button
                  key={view}
                  onClick={() => setChartView(view)}
                  className={`bp-focus inline-flex h-[30px] items-center px-3 text-[13px] font-semibold rounded-bp-seg transition cursor-pointer ${
                    chartView === view
                      ? "bg-bp-card shadow-bp-seg text-bp-brand-ink"
                      : "text-bp-muted hover:text-bp-text"
                  }`}
                >
                  {view === "composed" ? "Combo" : view.charAt(0).toUpperCase() + view.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Chart */}
          {mainLoading ? (
            <div className="h-[320px] flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-bp-brand" />
            </div>
          ) : enrichedChartData.length === 0 ? (
            <div className="h-[320px] flex flex-col items-center justify-center gap-2.5 text-bp-muted">
              <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
                <BarChart3 className="size-7" />
              </span>
              <p className="m-0 font-semibold text-bp-text">{t("noData")}</p>
            </div>
          ) : (
            <div className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                {chartView === "area" ? (
                  <AreaChart data={enrichedChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="revenueGradientAdv" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0E7490" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#0E7490" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--bp-border)" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--bp-faint)" }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--bp-faint)" }} tickFormatter={formatMoney} width={60} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area type="monotone" dataKey="revenue" stroke="#0E7490" strokeWidth={3} fill="url(#revenueGradientAdv)" dot={false} activeDot={{ r: 6, fill: "#0E7490", stroke: "var(--bp-card)", strokeWidth: 2 }} />
                  </AreaChart>
                ) : chartView === "bar" ? (
                  <BarChart data={enrichedChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--bp-border)" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--bp-faint)" }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--bp-faint)" }} tickFormatter={formatMoney} width={60} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="revenue" fill="#0E7490" radius={[4, 4, 0, 0]} maxBarSize={50} />
                  </BarChart>
                ) : (
                  <ComposedChart data={enrichedChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="revenueGradientComp" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0E7490" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#0E7490" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--bp-border)" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--bp-faint)" }} dy={10} />
                    <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--bp-faint)" }} tickFormatter={formatMoney} width={60} />
                    <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--bp-faint)" }} width={40} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area yAxisId="left" type="monotone" dataKey="revenue" stroke="#0E7490" strokeWidth={2} fill="url(#revenueGradientComp)" />
                    <Bar yAxisId="right" dataKey="ordersCount" fill="#22C55E" radius={[4, 4, 0, 0]} maxBarSize={30} opacity={0.8} />
                    <Line yAxisId="left" type="monotone" dataKey="avgOrderValue" stroke="#F59E0B" strokeWidth={2} dot={false} strokeDasharray="5 5" />
                  </ComposedChart>
                )}
              </ResponsiveContainer>
            </div>
          )}

          {/* Legend */}
          {chartView === "composed" && enrichedChartData.length > 0 && (
            <div className="flex flex-wrap justify-center gap-4 pt-3 border-t border-bp-border">
              <div className="flex items-center gap-1.5">
                <div className="size-2.5 rounded-[3px] bg-violet-500" />
                <span className="text-xs text-bp-muted">{t("revenue")}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="size-2.5 rounded-[3px] bg-green-500" />
                <span className="text-xs text-bp-muted">{t("orders")}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-0.5 bg-amber-500" />
                <span className="text-xs text-bp-muted">{t("average")}</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-bp-strip border-t border-bp-border">
          <p className="m-0 text-xs text-bp-muted text-center">
            {t("revenueInfo")}
          </p>
        </div>
      </Card>
    );
  }
);

AdvancedStatsChart.displayName = "AdvancedStatsChart";

export default AdvancedStatsChart;
