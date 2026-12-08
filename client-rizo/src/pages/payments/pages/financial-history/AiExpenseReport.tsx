import React, { useState } from "react";
import { useFinancialAI } from "../../../../shared/api/hooks/useFinancialAI";
import AiResponseRenderer from "./AiResponseRenderer";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from "recharts";
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  Loader2,
  Tag,
  AlertCircle,
  Wallet,
  ChevronDown,
  ChevronRight,
  User,
  RefreshCw,
  Clock,
  Users,
  Receipt,
  ShoppingCart,
  BarChart3,
} from "../../../../shared/ui/icons";
import { TONE_SOFT, cx } from "../../../../shared/ui/bp";

type Period = "daily" | "weekly" | "monthly" | "yearly";

const som = (n?: number) =>
  String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") +
  " so'm";

const fmtDate = (ms?: number) =>
  ms
    ? new Date(ms).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

const PERIODS: { key: Period; label: string }[] = [
  { key: "daily", label: "Kunlik" },
  { key: "weekly", label: "Haftalik" },
  { key: "monthly", label: "Oylik" },
  { key: "yearly", label: "Yillik" },
];

// Okean toifa palitrasi (dizayn tizimi → «Grafik ranglari»): qat'iy tartib,
// 7-o'rindan keyingisi «Boshqa» (kulrang).
const CAT_COLORS = [
  "#0891B2",
  "#D97706",
  "#4F46E5",
  "#16A34A",
  "#2563EB",
  "#DB2777",
  "#94A3B8",
  "#94A3B8",
  "#94A3B8",
  "#94A3B8",
];

const cardCls =
  "rounded-bp-card bg-bp-card text-bp-text border border-bp-border shadow-bp-card";
/** Karta ichki chekkasi: telefonda 14, kattaroqda 18 × 20 (dizayn). */
const PAD = "p-3.5 md:px-5 md:py-[18px]";
/**
 * «Eng katta xarajatlar» jadvali. `index.css` dagi `@media (max-width: 900px)`
 * qoidasi jadvalni kartaga aylantiradi: telefonda (< 768) shu kartalar
 * Okean ko'rinishida (izoh + sana chapda, summa o'ngda), 768–900 da esa
 * `!` bilan oddiy jadval qaytariladi.
 */
const XP_ROW =
  "border-b-0! max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:px-3.5 max-md:py-3";
const XP_TD =
  "md:table-cell! md:border-b-0! md:px-5! md:py-3! max-md:block! max-md:border-b-0! max-md:p-0! before:hidden!";

const AiExpenseReport: React.FC = () => {
  const [period, setPeriod] = useState<Period>("monthly");
  const [openCat, setOpenCat] = useState<number | null>(null);
  const { getExpenseReport, refreshExpenseReport } = useFinancialAI();
  const { data, isLoading, isError } = getExpenseReport({ period });
  const r = data?.data;

  const total = r?.totals?.total || 0;
  const kpis = r
    ? [
        {
          label: "Jami xarajat",
          value: total,
          icon: Wallet,
          box: TONE_SOFT.violet,
          pct: null as number | null,
        },
        {
          label: "Oyliklar",
          value: r.totals?.bySource?.salary || 0,
          icon: Users,
          box: TONE_SOFT.blue,
          pct: total ? Math.round(((r.totals?.bySource?.salary || 0) / total) * 100) : 0,
        },
        {
          label: "Kommunal / hisob",
          value: r.totals?.bySource?.bills || 0,
          icon: Receipt,
          box: TONE_SOFT.amber,
          pct: total ? Math.round(((r.totals?.bySource?.bills || 0) / total) * 100) : 0,
        },
        {
          label: "Qo'lda chiqim",
          value: r.totals?.bySource?.manual_expense || 0,
          icon: ShoppingCart,
          box: TONE_SOFT.rose,
          pct: total ? Math.round(((r.totals?.bySource?.manual_expense || 0) / total) * 100) : 0,
        },
      ]
    : [];

  return (
    <div className="flex flex-col gap-4">
      {/* Sarlavha + davr tanlagich */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="bp-primary flex size-11 shrink-0 items-center justify-center rounded-[10px] shadow-bp-brand">
            <Sparkles className="size-[22px] text-white" />
          </div>
          <div className="flex min-w-0 flex-col">
            <h3 className="m-0 text-lg font-bold tracking-[-0.02em] text-bp-text">
              AI xarajat hisoboti
            </h3>
            <p className="m-0 text-[13px] text-bp-muted">
              Kategoriya, trend va statistika — sun'iy intellekt tahlili
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 max-md:w-full">
          <div className="flex flex-wrap gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 max-md:flex-1">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                className={`bp-focus h-8 cursor-pointer rounded-bp-seg px-3.5 text-sm font-semibold transition max-md:h-9 max-md:flex-auto max-md:px-2.5 ${
                  period === p.key
                    ? "bp-primary shadow-bp-brand"
                    : "text-bp-muted hover:text-bp-text"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => refreshExpenseReport.mutate()}
            disabled={refreshExpenseReport.isPending}
            title="Barcha davrlarni AI bilan qayta hisoblash"
            className="bp-focus flex size-[42px] shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg max-md:size-11"
          >
            <RefreshCw
              className={`size-[18px] ${refreshExpenseReport.isPending ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {r?.computedAt && (
        <div className="flex items-center gap-1.5 text-xs text-bp-faint">
          <Clock className="size-3.5" />
          Hisoblangan: {fmtDate(r.computedAt)}
          {r.cached === false ? " · jonli" : ""}
          {refreshExpenseReport.isPending ? " · yangilanmoqda..." : ""}
        </div>
      )}

      {isLoading && (
        <div className="flex items-center justify-center py-20 text-base text-bp-muted">
          <Loader2 className="mr-3 size-7 animate-spin text-bp-brand-ink" />
          AI xarajatlarni tahlil qilyapti...
        </div>
      )}

      {isError && (
        <div className="flex items-center gap-2.5 rounded-bp-card border border-bp-danger-line bg-bp-bad-soft p-4 text-[15px] text-bp-bad md:p-5">
          <AlertCircle className="size-6 shrink-0" />
          Hisobotni yuklashda xatolik. Qayta urinib ko'ring.
        </div>
      )}

      {!isLoading && !isError && r && (
        <>
          {/* ===== KPI kartalar ===== */}
          <div className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-4">
            {kpis.map((k, i) => {
              const Icon = k.icon;
              return (
                <div key={i} className={cx(cardCls, PAD, "flex flex-col gap-2")}>
                  <div className="flex items-center justify-between gap-2">
                    <div className={`flex size-11 shrink-0 items-center justify-center rounded-[10px] ${k.box}`}>
                      <Icon className="size-[22px]" />
                    </div>
                    {k.pct !== null && (
                      <span className="inline-flex h-[22px] items-center rounded-bp-pill bg-bp-sub px-2 text-xs font-semibold tabular-nums text-bp-muted">
                        {k.pct}%
                      </span>
                    )}
                  </div>
                  <div className="text-[13px] text-bp-muted">
                    {k.label}
                  </div>
                  <div className="text-[15px] font-bold tracking-[-0.02em] tabular-nums text-bp-text md:text-[19px]">
                    {som(k.value)}
                  </div>
                </div>
              );
            })}
          </div>

          {/* ===== AI xulosa ===== */}
          <div className={cx(cardCls, PAD, "flex flex-col gap-3")}>
            <div className="flex items-center gap-2.5 text-[15px] font-bold tracking-[-0.02em] text-bp-text">
              <div className="bp-primary flex size-8 shrink-0 items-center justify-center rounded-bp-seg">
                <Sparkles className="size-4 text-white" />
              </div>
              AI xulosa · {r.from} — {r.to}
            </div>
            {r.narrative ? (
              <div className="text-[15px]">
                <AiResponseRenderer text={r.narrative} />
              </div>
            ) : (
              <p className="m-0 text-sm text-bp-faint">
                {r.aiEnabled === false
                  ? "AI o'chiq (ANTHROPIC_API_KEY yo'q) — faqat raqamlar ko'rsatilmoqda."
                  : "Ushbu davr uchun xarajat topilmadi."}
              </p>
            )}
          </div>

          {/* ===== Peaklar ===== */}
          {(r.peaks?.highest || r.peaks?.lowest) && (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-4">
              {r.peaks?.highest && (
                <div className={cx(cardCls, PAD, "flex items-center gap-4")}>
                  <div className={cx("flex size-12 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.red)}>
                    <TrendingUp className="size-6" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="text-[13px] text-bp-muted">
                      Eng yuqori xarajat davri
                    </div>
                    <div className="text-base font-bold text-bp-text">
                      {r.peaks.highest.label}
                    </div>
                    <div className="text-[13px] font-bold tabular-nums text-bp-bad">
                      {som(r.peaks.highest.total)}
                    </div>
                  </div>
                </div>
              )}
              {r.peaks?.lowest && (
                <div className={cx(cardCls, PAD, "flex items-center gap-4")}>
                  <div className={cx("flex size-12 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.green)}>
                    <TrendingDown className="size-6" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="text-[13px] text-bp-muted">
                      Eng past xarajat davri
                    </div>
                    <div className="text-base font-bold text-bp-text">
                      {r.peaks.lowest.label}
                    </div>
                    <div className="text-[13px] font-bold tabular-nums text-bp-ok">
                      {som(r.peaks.lowest.total)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===== Trend grafigi ===== */}
          {Array.isArray(r.series) && r.series.length > 0 && (
            <div className={cx(cardCls, PAD, "flex flex-col gap-3.5")}>
              <div className="flex items-center gap-2 text-[15px] font-bold tracking-[-0.02em] text-bp-text">
                <BarChart3 className="size-[18px] text-bp-brand-ink" />
                Xarajat dinamikasi
              </div>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={r.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0E7490" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#0E7490" stopOpacity={0.5} />
                    </linearGradient>
                    <linearGradient id="barGradHi" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#EF4444" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#EF4444" stopOpacity={0.5} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--bp-border)"
                    strokeOpacity={1}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: "var(--bp-faint)" }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--bp-border)", strokeOpacity: 1 }}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: "var(--bp-faint)" }}
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    tickFormatter={(v: number) =>
                      v >= 1e6
                        ? `${(v / 1e6).toFixed(1)}M`
                        : v >= 1e3
                          ? `${Math.round(v / 1e3)}K`
                          : `${v}`
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "#0E7490", fillOpacity: 0.06 }}
                    formatter={(v: number) => [som(v), "Xarajat"]}
                    contentStyle={{
                      backgroundColor: "var(--bp-card)",
                      color: "var(--bp-text)",
                      borderRadius: 10,
                      border: "1px solid var(--bp-border)",
                      fontSize: 13,
                      boxShadow: "var(--bp-shadow-pop)",
                    }}
                  />
                  <Bar dataKey="total" radius={[8, 8, 0, 0]} maxBarSize={56}>
                    {r.series.map((s: any, i: number) => (
                      <Cell
                        key={i}
                        fill={
                          r.peaks?.highest && s.label === r.peaks.highest.label
                            ? "url(#barGradHi)"
                            : "url(#barGrad)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* ===== Kategoriya taqsimoti ===== */}
          {Array.isArray(r.byCategory) && r.byCategory.length > 0 && (
            <div className={cx(cardCls, PAD, "flex flex-col gap-4")}>
              <div className="flex flex-wrap items-center gap-2 text-[15px] font-bold tracking-[-0.02em] text-bp-text">
                <Tag className="size-[18px] text-bp-brand-ink" />
                Kategoriya bo'yicha
                <span className="text-xs font-normal tracking-normal text-bp-faint">
                  · ustiga bosib ichini ko'ring
                </span>
              </div>
              <div className="space-y-4">
                {r.byCategory.map((c: any, i: number) => {
                  const pct = total ? Math.round((c.total / total) * 100) : 0;
                  const isMembers = !!(c.members && c.members.length);
                  const detail = isMembers
                    ? c.members
                    : c.items && c.items.length
                      ? c.items
                      : null;
                  const isOpen = openCat === i;
                  const color = CAT_COLORS[i % CAT_COLORS.length];
                  return (
                    <div key={i}>
                      <div
                        onClick={() => detail && setOpenCat(isOpen ? null : i)}
                        className={`-mx-1 rounded-bp-seg px-1 ${detail ? "cursor-pointer" : ""}`}
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2.5">
                          <span className="flex min-w-0 items-center gap-2 text-[15px] font-medium text-bp-text max-md:text-sm">
                            {detail &&
                              (isOpen ? (
                                <ChevronDown className="size-4 shrink-0 text-bp-faint" />
                              ) : (
                                <ChevronRight className="size-4 shrink-0 text-bp-faint" />
                              ))}
                            <span
                              className="size-3 shrink-0 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            <span className="truncate">{c.name}</span>
                            {c.count ? (
                              <span className="shrink-0 text-xs text-bp-faint">
                                {c.count} ta
                              </span>
                            ) : null}
                          </span>
                          <span className="ml-2 whitespace-nowrap text-[15px] font-semibold tabular-nums text-bp-text max-md:text-sm">
                            {som(c.total)}
                            <span className="ml-1.5 text-[13px] font-normal text-bp-faint">
                              {pct}%
                            </span>
                          </span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-bp-sub">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                      {isOpen && detail && (
                        <div className="mt-2.5 ml-6 flex flex-col gap-2 border-l-2 border-bp-border pl-3">
                          {detail.map((d: any, j: number) => (
                            <div
                              key={j}
                              className="flex items-center justify-between gap-3 text-[13px]"
                            >
                              <span className="flex min-w-0 items-center gap-1.5 truncate text-bp-muted">
                                {isMembers && (
                                  <User className="size-3.5 shrink-0 text-bp-faint" />
                                )}
                                <span className="truncate">
                                  {isMembers ? d.name : d.comment}
                                </span>
                                {d.count ? (
                                  <span className="shrink-0 text-xs text-bp-faint">
                                    · {d.count}x
                                  </span>
                                ) : null}
                              </span>
                              <span className="whitespace-nowrap font-medium tabular-nums text-bp-text">
                                {som(d.total)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===== Eng katta xarajatlar (jadval) ===== */}
          {Array.isArray(r.topExpenses) && r.topExpenses.length > 0 && (
            <div className={cx(cardCls, "overflow-hidden")}>
              <div className="border-b border-bp-border px-3.5 py-4 text-[15px] font-bold tracking-[-0.02em] text-bp-text md:px-5">
                Eng katta xarajatlar
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm max-md:block">
                  <thead className="max-md:hidden">
                    <tr className="border-b-0! bg-bp-head text-left text-xs uppercase tracking-[.02em] text-bp-head-ink">
                      <th className="h-10 px-5 font-semibold whitespace-nowrap md:table-cell!">Sana</th>
                      <th className="h-10 px-5 font-semibold whitespace-nowrap md:table-cell!">Xarajat</th>
                      <th className="h-10 px-5 font-semibold whitespace-nowrap text-right md:table-cell!">Summa</th>
                    </tr>
                  </thead>
                  <tbody className="max-md:block">
                    {r.topExpenses.map((t: any, i: number) => (
                      <tr
                        key={i}
                        className={cx("border-t border-bp-border transition-colors hover:bg-bp-row-hover max-md:first:border-t-0", XP_ROW)}
                      >
                        <td className={cx("px-5 py-3 whitespace-nowrap tabular-nums text-bp-muted! max-md:col-start-1 max-md:row-start-2 max-md:text-xs!", XP_TD)}>
                          {t.date}
                        </td>
                        <td className={cx("px-5 py-3 max-md:col-start-1 max-md:row-start-1", XP_TD)}>
                          <div className="flex min-w-0 items-center gap-2 max-md:flex-wrap">
                            <span className="truncate text-bp-text max-md:whitespace-normal max-md:[overflow-wrap:anywhere]">
                              {t.comment || t.source_label}
                            </span>
                            <span className="inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-bp-pill bg-bp-sub px-2 text-xs text-bp-muted">
                              {t.source_label}
                            </span>
                          </div>
                        </td>
                        <td className={cx("px-5 py-3 text-right font-semibold whitespace-nowrap tabular-nums text-bp-bad! max-md:col-start-2 max-md:row-span-2 max-md:row-start-1 max-md:self-center", XP_TD)}>
                          {som(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AiExpenseReport;
