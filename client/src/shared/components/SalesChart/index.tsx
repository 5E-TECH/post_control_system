import { memo } from "react";
import { useTranslation } from "react-i18next";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  TrendingUp,
  Store,
  Truck,
  ChevronDown,
  ChevronUp,
  Target,
  Award,
  Zap,
} from "../../ui/icons";
import { Button, Card, EmptyState, IconTile, type Tone } from "../../ui/bp";

interface ChartItem {
  nomi: string;
  buyurtmalar: number;
  sotilgan: number;
  rate?: number;
}

interface SalesChartProps {
  title: string;
  data: ChartItem[];
  type: "markets" | "couriers";
  showAll: boolean;
  setShowAll: (v: boolean) => void;
}

// Gradient ranglar
const GRADIENT_COLORS = {
  markets: {
    primary: "#0E7490", // Purple
    secondary: "#22D3EE",
    success: "#10B981", // Green
    tone: "violet" as Tone,
    icon: Store,
  },
  couriers: {
    primary: "#3B82F6", // Blue
    secondary: "#60A5FA",
    success: "#10B981", // Green
    tone: "blue" as Tone,
    icon: Truck,
  },
};

// Custom Tooltip
const CustomTooltip = ({ active, payload, type }: any) => {
  const { t } = useTranslation(["dashboard"]);

  if (!active || !payload || !payload.length) return null;

  const item = payload[0].payload;
  const rate =
    item.buyurtmalar > 0
      ? ((item.sotilgan / item.buyurtmalar) * 100).toFixed(1)
      : 0;
  const colors = GRADIENT_COLORS[type as keyof typeof GRADIENT_COLORS];

  return (
    <div className="min-w-[200px] rounded-bp-in border border-bp-border bg-bp-card p-4 text-bp-text shadow-bp-pop">
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-bp-border">
        <IconTile
          size="sm"
          tone={colors.tone}
          icon={
            type === "markets" ? (
              <Store className="w-4 h-4" />
            ) : (
              <Truck className="w-4 h-4" />
            )
          }
        />
        <span className="font-semibold text-sm truncate max-w-[150px]">
          {item.nomi?.split(" (")[0]}
        </span>
      </div>

      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-bp-muted text-sm">
            {t("orders")}:
          </span>
          <span className="font-bold text-bp-text">
            {item.buyurtmalar}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-bp-muted text-sm">
            {t("solded")}:
          </span>
          <span className="font-bold text-bp-ok">{item.sotilgan}</span>
        </div>
        <div className="flex justify-between items-center pt-2 border-t border-bp-border">
          <span className="text-bp-muted text-sm">
            {t("rate")}:
          </span>
          <div className="flex items-center gap-1">
            <TrendingUp
              className={`w-4 h-4 ${
                Number(rate) >= 70
                  ? "text-bp-ok"
                  : Number(rate) >= 50
                  ? "text-bp-warn"
                  : "text-bp-bad"
              }`}
            />
            <span
              className={`font-bold ${
                Number(rate) >= 70
                  ? "text-bp-ok"
                  : Number(rate) >= 50
                  ? "text-bp-warn"
                  : "text-bp-bad"
              }`}
            >
              {rate}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

// Custom Bar Shape with gradient
const GradientBar = (props: any) => {
  const { x, y, width, height, payload, type } = props;
  const colors = GRADIENT_COLORS[type as keyof typeof GRADIENT_COLORS];

  const soldWidth =
    payload.buyurtmalar > 0
      ? (payload.sotilgan / payload.buyurtmalar) * width
      : 0;
  const rate =
    payload.buyurtmalar > 0
      ? ((payload.sotilgan / payload.buyurtmalar) * 100).toFixed(0)
      : 0;

  return (
    <g>
      {/* Background bar (total orders) */}
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={colors.secondary}
        opacity={0.3}
        rx={4}
        ry={4}
      />
      {/* Foreground bar (sold orders) */}
      <rect
        x={x}
        y={y}
        width={soldWidth}
        height={height}
        fill={`url(#gradient-${type})`}
        rx={4}
        ry={4}
      />
      {/* Rate badge */}
      {width > 50 && (
        <g>
          <rect
            x={x + width - 45}
            y={y + height / 2 - 10}
            width={40}
            height={20}
            fill={
              Number(rate) >= 70
                ? "#10B981"
                : Number(rate) >= 50
                ? "#F59E0B"
                : "#EF4444"
            }
            rx={10}
            ry={10}
          />
          <text
            x={x + width - 25}
            y={y + height / 2 + 4}
            textAnchor="middle"
            fill="white"
            fontSize={11}
            fontWeight="bold"
          >
            {rate}%
          </text>
        </g>
      )}
    </g>
  );
};

// Stats Summary Component
const SUMMARY_TILE =
  "flex min-w-0 flex-col gap-1 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5";
const SUMMARY_LABEL =
  "flex min-h-7 items-start gap-1.5 text-[11px] leading-[14px] text-bp-muted";

const StatsSummary = ({
  data,
  type,
}: {
  data: ChartItem[];
  type: "markets" | "couriers";
}) => {
  const { t } = useTranslation(["dashboard"]);
  const colors = GRADIENT_COLORS[type];

  const totalOrders = data.reduce((sum, item) => sum + item.buyurtmalar, 0);
  const totalSold = data.reduce((sum, item) => sum + item.sotilgan, 0);
  const avgRate = totalOrders > 0 ? ((totalSold / totalOrders) * 100).toFixed(1) : 0;
  const topPerformer = data[0];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {/* Total Orders */}
      <div
        className={SUMMARY_TILE}
      >
        <div className={SUMMARY_LABEL}>
          <Target className="size-[13px] shrink-0" style={{ color: colors.primary }} />
          <span>
            {t("totalOrders")}
          </span>
        </div>
        <p className="m-0 truncate text-[15px] font-bold text-bp-text">{totalOrders}</p>
      </div>

      {/* Total Sold */}
      <div className={SUMMARY_TILE}>
        <div className={SUMMARY_LABEL}>
          <Zap className="size-[13px] shrink-0 text-bp-ok" />
          <span>
            {t("solded")}
          </span>
        </div>
        <p className="m-0 truncate text-[15px] font-bold text-bp-ok">
          {totalSold}
        </p>
      </div>

      {/* Average Rate */}
      <div className={SUMMARY_TILE}>
        <div className={SUMMARY_LABEL}>
          <TrendingUp className="size-[13px] shrink-0 text-bp-warn" />
          <span>
            {t("rate")}
          </span>
        </div>
        <p className="m-0 truncate text-[15px] font-bold text-bp-warn">{avgRate}%</p>
      </div>

      {/* Top Performer */}
      <div className={SUMMARY_TILE}>
        <div className={SUMMARY_LABEL}>
          <Award className="size-[13px] shrink-0 text-rose-600 dark:text-rose-300" />
          <span>Top 1</span>
        </div>
        <p
          className="m-0 truncate text-[15px] font-bold text-rose-700 dark:text-rose-300"
          title={topPerformer?.nomi?.split(" (")[0]}
        >
          {topPerformer?.nomi?.split(" (")[0]?.slice(0, 12) || "-"}
        </p>
      </div>
    </div>
  );
};

// Main Component
const SalesChart = memo(
  ({ title, data, type, showAll, setShowAll }: SalesChartProps) => {
    const { t } = useTranslation(["dashboard"]);
    const colors = GRADIENT_COLORS[type];
    const IconComponent = colors.icon;

    // Format data with rate
    const formattedData = data.map((item) => ({
      ...item,
      rate:
        item.buyurtmalar > 0
          ? Number(((item.sotilgan / item.buyurtmalar) * 100).toFixed(1))
          : 0,
      shortName:
        item.nomi.split(" (")[0].length > 15
          ? item.nomi.split(" (")[0].slice(0, 12) + "..."
          : item.nomi.split(" (")[0],
    }));

    // Dynamic height based on data length
    const chartHeight = Math.max(data.length * 50, 300);

    if (data.length === 0) {
      return (
        <Card className="flex min-w-0 flex-col gap-3.5 p-4 sm:px-5 sm:py-[18px]">
          <div className="flex items-center gap-3">
            <IconTile icon={<IconComponent />} tone={colors.tone} />
            <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text">{title}</h3>
          </div>
          <EmptyState
            className="py-10"
            icon={<Target />}
            title={t("noData")}
          />
        </Card>
      );
    }

    return (
      <Card className="flex min-w-0 flex-col gap-3.5 overflow-hidden p-4 sm:px-5 sm:py-[18px]">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <IconTile icon={<IconComponent />} tone={colors.tone} />
            <div className="min-w-0">
              <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text">{title}</h3>
              <p className="m-0 text-xs text-bp-muted">
                {/* Avval `t("topMarkets").split(" ")[1]` edi — "Top 10 Marketlar"
                    dan 2-so'z "10" bo'lib, sarlavha ostida "10 10" chiqardi. */}
                {t(type === "markets" ? "marketsCount" : "couriersCount", {
                  n: data.length,
                })}
              </p>
            </div>
          </div>
        </div>

        {/* Stats Summary */}
        <StatsSummary data={data} type={type} />

        {/* Chart */}
        <div>
          <ResponsiveContainer width="100%" height={chartHeight}>
            <BarChart
              data={formattedData}
              layout="vertical"
              margin={{ top: 10, right: 10, left: 10, bottom: 10 }}
              barCategoryGap="15%"
            >
              {/* Gradient definitions */}
              <defs>
                <linearGradient
                  id={`gradient-${type}`}
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="0"
                >
                  <stop offset="0%" stopColor={colors.primary} />
                  <stop offset="100%" stopColor={colors.success} />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={true}
                vertical={false}
                stroke="var(--bp-border)"
              />

              <XAxis
                type="number"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "var(--bp-faint)" }}
              />

              <YAxis
                type="category"
                dataKey="shortName"
                width={100}
                axisLine={false}
                tickLine={false}
                tick={({ x, y, payload }) => (
                  <g transform={`translate(${x},${y})`}>
                    <text
                      x={-5}
                      y={0}
                      dy={4}
                      textAnchor="end"
                      className="fill-bp-text"
                      fontSize={12}
                      fontWeight={500}
                    >
                      {payload.value}
                    </text>
                  </g>
                )}
              />

              <Tooltip
                content={<CustomTooltip type={type} />}
                cursor={{ fill: "var(--bp-sub)", opacity: 0.6 }}
              />

              <Bar
                dataKey="buyurtmalar"
                shape={(props: any) => <GradientBar {...props} type={type} />}
                radius={[4, 4, 4, 4]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-center gap-4 border-t border-bp-border pt-2.5">
          <div className="flex items-center gap-1.5">
            <div
              className="size-2.5 rounded-[3px]"
              style={{ backgroundColor: colors.secondary, opacity: 0.3 }}
            />
            <span className="text-xs text-bp-muted">
              {t("orders")}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div
              className="size-2.5 rounded-[3px]"
              style={{
                background: `linear-gradient(90deg, ${colors.primary}, ${colors.success})`,
              }}
            />
            <span className="text-xs text-bp-muted">
              {t("solded")}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="rounded-full bg-bp-ok-soft px-1.5">
              <span className="text-[10px] font-bold text-bp-ok">%</span>
            </div>
            <span className="text-xs text-bp-muted">
              {t("rate")}
            </span>
          </div>
        </div>

        {/* Show More/Less Button */}
        {data.length > 0 && (
          <div className="flex justify-center">
            <Button
              variant="secondary"
              onClick={() => setShowAll(!showAll)}
              className="h-9"
            >
              {showAll ? (
                <>
                  <ChevronUp className="w-4 h-4" />
                  {t("showLess")}
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" />
                  {t("showMore")}
                </>
              )}
            </Button>
          </div>
        )}
      </Card>
    );
  }
);

export default SalesChart;
