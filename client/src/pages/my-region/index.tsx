import { memo, useMemo, useState } from "react";
import {
  MapPin,
  Loader2,
  Package,
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  Calendar,
} from "../../shared/ui/icons";
import { useRegion } from "../../shared/api/hooks/useRegion/useRegion";
import { PageHeader, TONE_SOFT, cx } from "../../shared/ui/bp";

interface DistrictRow {
  id: string;
  name: string;
  satoCode: string | null;
  totalOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  pendingOrders: number;
  totalRevenue: number;
  successRate: number;
}

// Mahalliy (UZB) kalendar sanasi YYYY-MM-DD (toISOString UTC siljishidan saqlanish)
const fmtLocalDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;

// Muvaffaqiyat foizi yorlig'i — «Okean» holat jadvali (`TONE_SOFT`).
const successColor = (rate: number) =>
  rate >= 70
    ? TONE_SOFT.emerald
    : rate >= 50
      ? TONE_SOFT.amber
      : TONE_SOFT.red;

// Buyurtma soniga qarab issiqlik-rangi (okean — asosiy rang tokeni,
// tungi rejimda ham o'sha). 0..1 intensivlik; eng to'q katakda ham matn
// o'qiladigan bo'lishi uchun 5% → 35%.
const heatStyle = (intensity: number): React.CSSProperties => ({
  backgroundColor: `color-mix(in srgb, var(--bp-primary) ${(5 + 30 * intensity).toFixed(1)}%, transparent)`,
});

/* «Okean» bo'laklari (dizayn «CourierMyRegion»). */
const CARD =
  "rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card";
/** Ko'rsatkich ranglari — holat tokenlari (tungi rejimda o'zi almashadi). */
const INK = {
  total: "text-bp-info",
  ok: "text-bp-ok",
  bad: "text-bp-bad",
  warn: "text-bp-warn",
  brand: "text-bp-brand-ink",
} as const;
/** Bo'sh holat: kulrang doira ichida belgi (dizayn tizimi → «Holatlar»). */
const EMPTY_ICON =
  "mb-1 flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint";

const MyRegion = () => {
  const { getMyRegionDistrictStats } = useRegion();
  const [dateRange, setDateRange] = useState<
    "today" | "week" | "month" | "all"
  >("all");
  const [activeId, setActiveId] = useState<string | null>(null);

  const { startDate, endDate } = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    switch (dateRange) {
      case "today":
        return { startDate: fmtLocalDate(today), endDate: fmtLocalDate(today) };
      case "week": {
        const from = new Date(today);
        from.setDate(from.getDate() - 7);
        return { startDate: fmtLocalDate(from), endDate: fmtLocalDate(today) };
      }
      case "month": {
        const from = new Date(today);
        from.setMonth(from.getMonth() - 1);
        return { startDate: fmtLocalDate(from), endDate: fmtLocalDate(today) };
      }
      default:
        return { startDate: undefined, endDate: undefined };
    }
  }, [dateRange]);

  const { data, isLoading } = getMyRegionDistrictStats(startDate, endDate);

  const payload = data?.data;
  const region = payload?.region;
  const summary = payload?.summary;
  const districts: DistrictRow[] = payload?.districts || [];

  const maxOrders = useMemo(
    () => Math.max(1, ...districts.map((d) => d.totalOrders)),
    [districts],
  );

  const active = useMemo(
    () => districts.find((d) => d.id === activeId) || null,
    [districts, activeId],
  );

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex w-full max-w-screen-xl flex-col gap-4 px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
        {/* Header — telefonda davr pastda to'liq enli, kengroqda o'ngda */}
        <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
          <PageHeader
            icon={<MapPin />}
            title={
              region?.name
                ? `${region.name} — tumanlar statistikasi`
                : "Mening viloyatim"
            }
            subtitle="Tuman ustiga bosib yoki olib borib batafsil ma'lumotni ko'ring"
          />

          {/* Period toggle */}
          <div
            role="group"
            aria-label="Davr"
            className="flex items-center gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 md:self-start"
          >
            <Calendar className="ml-1.5 mr-1 size-4 shrink-0 text-bp-faint" />
            {(
              [
                { value: "today", label: "Bugun" },
                { value: "week", label: "Hafta" },
                { value: "month", label: "Oy" },
                { value: "all", label: "Barchasi" },
              ] as const
            ).map((o) => (
              <button
                key={o.value}
                type="button"
                aria-pressed={dateRange === o.value}
                onClick={() => setDateRange(o.value)}
                className={cx(
                  "bp-focus h-10 flex-1 cursor-pointer whitespace-nowrap rounded-bp-seg px-2 text-sm font-semibold transition md:h-9 md:flex-none md:px-3.5",
                  dateRange === o.value
                    ? "bp-primary shadow-bp-brand"
                    : "text-bp-muted hover:text-bp-text",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-[88px]">
            <Loader2 className="size-10 animate-spin text-bp-brand-ink" />
            <p className="text-sm text-bp-muted">
              Yuklanmoqda...
            </p>
          </div>
        ) : !region ? (
          <div className={cx(CARD, "flex flex-col items-center gap-2 px-5 py-10 text-center")}>
            <span className={EMPTY_ICON}>
              <MapPin className="size-7" />
            </span>
            <h3 className="text-base font-bold text-bp-text">
              Sizga viloyat biriktirilmagan
            </h3>
            <p className="max-w-[300px] text-sm leading-normal text-bp-muted">
              Administrator sizni viloyatga biriktirgach, bu yerda tumanlar
              statistikasi ko'rinadi.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Summary cards — telefonda 2, planshetda 3, keng ekranda 6 ustun */}
            {summary && (
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 xl:grid-cols-6">
                <SummaryCard
                  label="Jami"
                  value={summary.totalOrders}
                  icon={Package}
                  color={INK.total}
                />
                <SummaryCard
                  label="Yetkazilgan"
                  value={summary.deliveredOrders}
                  icon={CheckCircle2}
                  color={INK.ok}
                />
                <SummaryCard
                  label="Bekor"
                  value={summary.cancelledOrders}
                  icon={XCircle}
                  color={INK.bad}
                />
                <SummaryCard
                  label="Kutilmoqda"
                  value={summary.pendingOrders}
                  icon={Clock}
                  color={INK.warn}
                />
                <SummaryCard
                  label="Muvaffaqiyat"
                  value={`${summary.successRate || 0}%`}
                  icon={TrendingUp}
                  color={INK.brand}
                />
                <SummaryCard
                  label="Tushum"
                  value={(summary.totalRevenue || 0).toLocaleString()}
                  icon={TrendingUp}
                  color={INK.brand}
                  small
                />
              </div>
            )}

            {/* Active district detail */}
            <div className={cx(CARD, "p-3.5 md:px-4")}>
              {active ? (
                <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-x-8">
                  <div className="flex items-center gap-2">
                    <div className="size-2 shrink-0 rounded-full bg-bp-focus" />
                    <span className="text-[15px] font-bold">
                      {active.name}
                    </span>
                    {active.satoCode && (
                      <span className="inline-flex h-5 items-center rounded-bp-seg bg-bp-sub px-2 text-xs tabular-nums text-bp-faint">
                        {active.satoCode}
                      </span>
                    )}
                  </div>
                  {/* Telefonda 2 ustun, kengroqda bir qatorda */}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 md:flex md:flex-wrap md:gap-x-7">
                    <DetailStat label="Jami" value={active.totalOrders} />
                    <DetailStat
                      label="Yetkazilgan"
                      value={active.deliveredOrders}
                      color={INK.ok}
                    />
                    <DetailStat
                      label="Bekor"
                      value={active.cancelledOrders}
                      color={INK.bad}
                    />
                    <DetailStat
                      label="Kutilmoqda"
                      value={active.pendingOrders}
                      color={INK.warn}
                    />
                    <DetailStat
                      label="Muvaffaqiyat"
                      value={`${active.successRate}%`}
                      color={INK.brand}
                    />
                    <DetailStat
                      label="Tushum"
                      value={`${active.totalRevenue.toLocaleString()} so'm`}
                      color={INK.brand}
                    />
                  </div>
                </div>
              ) : (
                <p className="py-0.5 text-center text-[13px] text-bp-faint">
                  Tuman tanlang — yoki katakcha ustiga sichqonchani olib boring
                </p>
              )}
            </div>

            {/* District heat grid */}
            {districts.length === 0 ? (
              <div className={cx(CARD, "flex flex-col items-center gap-2 px-5 py-10 text-center")}>
                <span className={EMPTY_ICON}>
                  <Package className="size-7" />
                </span>
                <p className="text-base font-bold text-bp-text">
                  Bu davrda tumanlarda buyurtma topilmadi
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 lg:grid-cols-4 xl:grid-cols-6">
                {districts.map((d) => {
                  const intensity = d.totalOrders / maxOrders;
                  const isActive = d.id === activeId;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={isActive}
                      style={heatStyle(intensity)}
                      onMouseEnter={() => setActiveId(d.id)}
                      onClick={() => setActiveId(d.id)}
                      className={cx(
                        "bp-focus flex min-w-0 cursor-pointer flex-col gap-1 rounded-bp-in border p-3 text-left text-bp-text transition-[border-color,box-shadow]",
                        isActive
                          ? "border-bp-focus shadow-bp-ring"
                          : "border-bp-border hover:border-bp-line-hover",
                      )}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="line-clamp-2 text-[13px] font-semibold leading-[1.3]">
                          {d.name}
                        </span>
                        <span
                          className={`inline-flex h-5 shrink-0 items-center rounded-bp-pill px-1.5 text-xs font-bold tabular-nums ${successColor(d.successRate)}`}
                        >
                          {d.successRate}%
                        </span>
                      </div>
                      <p className="text-2xl font-bold tracking-[-0.02em] tabular-nums">
                        {d.totalOrders}
                      </p>
                      <div className="flex items-center gap-2 self-start rounded-bp-pill bg-bp-card px-2 py-0.5 text-xs font-semibold tabular-nums">
                        <span className={`inline-flex items-center gap-0.5 ${INK.ok}`}>
                          <CheckCircle2 className="size-3" />
                          {d.deliveredOrders}
                        </span>
                        <span className={`inline-flex items-center gap-0.5 ${INK.bad}`}>
                          <XCircle className="size-3" />
                          {d.cancelledOrders}
                        </span>
                        <span className={`inline-flex items-center gap-0.5 ${INK.warn}`}>
                          <Clock className="size-3" />
                          {d.pendingOrders}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Legend */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs text-bp-muted">
              <span>Kam</span>
              <div className="flex items-center gap-1">
                {[0.1, 0.35, 0.6, 0.9].map((i) => (
                  <span
                    key={i}
                    className="h-3 w-5 rounded"
                    style={heatStyle(i)}
                  />
                ))}
              </div>
              <span>Ko'p (buyurtma soni bo'yicha)</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const SummaryCard = ({
  label,
  value,
  icon: Icon,
  color,
  small,
}: {
  label: string;
  value: number | string;
  icon: React.ElementType;
  color: string;
  small?: boolean;
}) => (
  <div className={cx(CARD, "flex min-w-0 flex-col gap-1.5 p-3")}>
    <div className="flex items-center gap-1.5">
      <Icon className={`size-4 shrink-0 ${color}`} />
      <p className="text-xs text-bp-muted">{label}</p>
    </div>
    <p className={`${small ? "text-sm" : "text-lg"} truncate font-bold tabular-nums ${color}`}>
      {typeof value === "number" ? value.toLocaleString() : value}
    </p>
  </div>
);

const DetailStat = ({
  label,
  value,
  color = "text-bp-text",
}: {
  label: string;
  value: number | string;
  color?: string;
}) => (
  <div className="flex min-w-0 flex-col gap-0.5">
    <p className="text-xs text-bp-faint">{label}</p>
    <p className={`truncate text-sm font-semibold tabular-nums ${color}`}>
      {typeof value === "number" ? value.toLocaleString() : value}
    </p>
  </div>
);

export default memo(MyRegion);
