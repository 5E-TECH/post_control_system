import { memo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Loader2 } from "../../../shared/ui/icons";
import { Card } from "../../../shared/ui/bp";
import { formatMoney, formatMoneyShort } from "./format";

export interface RevenuePoint {
  label: string;
  revenue: number;
  ordersCount: number;
}

interface Props {
  data: RevenuePoint[];
  loading?: boolean;
  title?: string;
}

// Investor daromad trendi (recharts AreaChart, data-as-prop).
// Mavjud RevenueChart o'zi dashboard/revenue'dan fetch qilgani (investorga ruxsat
// yo'q) sababli reuse o'rniga data-prop variant.
// Ranglar «Okean» grafik qoidasidan: bitta seriya — asosiy rang (tungida och
// moviy chiziq), maydon 12%, to'r faqat gorizontal uzuq, o'q yorliqlari 12px.
const InvestorRevenueChart = ({ data, loading, title }: Props) => {
  return (
    <Card className="flex flex-col gap-2.5 p-4 md:gap-3 md:px-5 md:py-[18px]">
      {title && (
        <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text">
          {title}
        </h3>
      )}
      {loading ? (
        <div className="flex h-[210px] items-center justify-center text-bp-faint md:h-72">
          <Loader2 className="size-6 animate-spin" />
        </div>
      ) : data.length === 0 ? (
        <div className="flex h-[210px] items-center justify-center text-sm text-bp-faint md:h-72">
          Ma'lumot yo'q
        </div>
      ) : (
        <div className="h-[210px] [--inv-line:var(--bp-primary)] md:h-72 dark:[--inv-line:var(--bp-brand-ink)]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="investorRevenueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--bp-primary)" stopOpacity={0.12} />
                  <stop offset="95%" stopColor="var(--bp-primary)" stopOpacity={0.12} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                strokeDasharray="4 6"
                stroke="var(--bp-border)"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: "var(--bp-faint)" }}
                stroke="var(--bp-border)"
                tickLine={false}
                minTickGap={16}
              />
              <YAxis
                tickFormatter={(v) => formatMoneyShort(v)}
                tick={{ fontSize: 12, fill: "var(--bp-faint)" }}
                axisLine={false}
                tickLine={false}
                width={48}
              />
              <Tooltip
                formatter={(value: any, name: string) =>
                  name === "revenue"
                    ? [formatMoney(value), "Foyda"]
                    : [value, "Buyurtma"]
                }
                cursor={{ stroke: "var(--bp-line-hover)", strokeDasharray: "3 4" }}
                contentStyle={{
                  borderRadius: 10,
                  border: "1px solid var(--bp-border)",
                  background: "var(--bp-card)",
                  color: "var(--bp-text)",
                  boxShadow: "var(--bp-shadow-pop)",
                  padding: "10px 12px",
                  fontSize: 13,
                }}
                labelStyle={{ color: "var(--bp-muted)", fontSize: 12, fontWeight: 600 }}
                itemStyle={{ color: "var(--bp-text)" }}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="var(--inv-line)"
                strokeWidth={2}
                fill="url(#investorRevenueFill)"
                activeDot={{ r: 4, fill: "var(--inv-line)", stroke: "var(--bp-card)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
};

export default memo(InvestorRevenueChart);
