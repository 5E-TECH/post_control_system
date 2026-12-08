import { memo, useMemo, useState, type FC } from "react";
import { useSelector } from "react-redux";
import { MapPin, Loader2, Package, TrendingUp } from "../../../../shared/ui/icons";
import type { RootState } from "../../../../app/store";
import { useRegion } from "../../../../shared/api/hooks/useRegion/useRegion";
import { EmptyState, TABLE, TONE_SOFT, cx } from "../../../../shared/ui/bp";

interface RegionRow {
  regionId: string;
  regionName: string;
  satoCode: string | null;
  totalOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  pendingOrders: number;
  totalRevenue: number;
  successRate: number;
}

interface Props {
  courierId: string;
}

// Mahalliy (UZB) kalendar sanasini YYYY-MM-DD ko'rinishida qaytaradi
// (toISOString UTC'ga siljitib, "Bugun"ni kechaga aylantirib yuborardi).
const fmtLocalDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;

const successColor = (rate: number) =>
  rate >= 70
    ? TONE_SOFT.emerald
    : rate >= 50
      ? TONE_SOFT.amber
      : TONE_SOFT.red;

/* «Okean» bo'laklari (faqat klasslar). */
const SUM_BOX = "flex flex-col gap-1 rounded-bp-in border border-bp-border bg-bp-strip px-3.5 py-3";
const SUM_LABEL = "m-0 text-xs text-bp-muted";
const SUM_VALUE = "m-0 text-lg font-bold tabular-nums";
const RATE_PILL = "inline-flex h-[22px] items-center rounded-bp-pill px-2.5 text-xs font-semibold";
const TD = "px-4 py-[11px] text-center font-semibold";

const CourierRegionBreakdown: FC<Props> = ({ courierId }) => {
  const role = useSelector((state: RootState) => state.roleSlice.role);
  const isLogist = role === "logist";
  const { getCourierRegionBreakdown } = useRegion();

  const [dateRange, setDateRange] = useState<
    "today" | "week" | "month" | "all"
  >("all");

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

  const { data, isLoading } = getCourierRegionBreakdown(
    courierId,
    startDate,
    endDate,
  );

  const payload = data?.data;
  const summary = payload?.summary;
  const regions: RegionRow[] = payload?.regions || [];

  return (
    <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-bp-border p-4 md:flex-row md:flex-wrap md:items-center md:justify-between md:px-5 md:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.violet)}>
            <MapPin className="size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
              Viloyatlar bo'yicha statistika
            </h3>
            <p className="m-0 text-[13px] text-bp-muted">
              Super kuryerning har bir viloyatdagi natijasi
            </p>
          </div>
        </div>
        <div className="flex gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 max-md:w-full">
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
              onClick={() => setDateRange(o.value)}
              className={`bp-focus inline-flex h-9 cursor-pointer items-center justify-center rounded-bp-seg px-1.5 text-[13px] font-semibold transition max-md:flex-1 md:h-8 md:px-3.5 md:text-sm ${
                dateRange === o.value
                  ? "bp-primary shadow-bp-brand"
                  : "text-bp-muted hover:text-bp-text"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16">
          <Loader2 className="size-8 animate-spin text-bp-brand" />
          <p className="m-0 text-sm text-bp-muted">
            Yuklanmoqda...
          </p>
        </div>
      ) : regions.length === 0 ? (
        <EmptyState
          icon={<Package />}
          title="Bu davrda biror viloyatda buyurtma topilmadi"
        />
      ) : (
        <div className="flex flex-col gap-3 p-4 md:gap-4 md:p-5">
          {/* Summary cards */}
          {summary && (
            <div
              className={`grid grid-cols-2 ${isLogist ? "md:grid-cols-3" : "md:grid-cols-4"} gap-2 md:gap-3`}
            >
              <div className={SUM_BOX}>
                <p className={SUM_LABEL}>Jami</p>
                <p className={cx(SUM_VALUE, "text-bp-text")}>
                  {summary.totalOrders?.toLocaleString() || 0}
                </p>
              </div>
              <div className={SUM_BOX}>
                <p className={SUM_LABEL}>
                  Yetkazilgan
                </p>
                <p className={cx(SUM_VALUE, "text-bp-ok")}>
                  {summary.deliveredOrders?.toLocaleString() || 0}
                </p>
              </div>
              <div className={SUM_BOX}>
                <p className={SUM_LABEL}>
                  Muvaffaqiyat
                </p>
                <p className={cx(SUM_VALUE, "text-bp-brand-ink")}>
                  {summary.successRate || 0}%
                </p>
              </div>
              {!isLogist && (
                <div className={SUM_BOX}>
                  <p className={SUM_LABEL}>
                    Jami tushum
                  </p>
                  <p className={cx(SUM_VALUE, "flex items-center gap-1 text-bp-text")}>
                    <TrendingUp className="size-4 shrink-0 text-bp-ok" />
                    {(summary.totalRevenue || 0).toLocaleString()}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Per-region table — kompyuterda (≥ 1024); planshet va telefonda pastdagi kartalar */}
          <div className="overflow-x-auto rounded-bp-in border border-bp-border max-lg:hidden">
            <table className="w-full min-w-[640px] border-collapse text-sm tabular-nums">
              <thead>
                <tr className={TABLE.headRow}>
                  <th className={TABLE.th}>Viloyat</th>
                  <th className={cx(TABLE.th, "text-center")}>Jami</th>
                  <th className={cx(TABLE.th, "text-center")}>Yetkazilgan</th>
                  <th className={cx(TABLE.th, "text-center")}>Bekor</th>
                  <th className={cx(TABLE.th, "text-center")}>Kutilmoqda</th>
                  <th className={cx(TABLE.th, "text-center")}>Muvaffaqiyat</th>
                  {!isLogist && (
                    <th className={cx(TABLE.th, "text-right")}>Tushum</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {regions.map((r) => (
                  <tr
                    key={r.regionId}
                    className={TABLE.row}
                  >
                    <td className="px-4 py-[11px]">
                      <div className="flex items-center gap-2">
                        <div className="size-1.5 shrink-0 rounded-full bg-bp-primary" />
                        <span className="font-semibold text-bp-text">
                          {r.regionName}
                        </span>
                      </div>
                    </td>
                    <td className={cx(TD, "text-bp-text")}>
                      {r.totalOrders}
                    </td>
                    <td className={cx(TD, "text-bp-ok")}>
                      {r.deliveredOrders}
                    </td>
                    <td className={cx(TD, "text-bp-bad")}>
                      {r.cancelledOrders}
                    </td>
                    <td className={cx(TD, "text-bp-warn")}>
                      {r.pendingOrders}
                    </td>
                    <td className="px-4 py-[11px] text-center">
                      <span
                        className={`${RATE_PILL} ${successColor(r.successRate)}`}
                      >
                        {r.successRate}%
                      </span>
                    </td>
                    {!isLogist && (
                      <td className="whitespace-nowrap px-4 py-[11px] text-right font-semibold text-bp-text">
                        {r.totalRevenue.toLocaleString()}{" "}
                        <span className="text-xs font-medium text-bp-muted">so'm</span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Planshet va telefon: o'sha viloyatlar kartalarda (dizayn «UserProfileCourierTab/Mob») */}
          <div className="flex flex-col gap-2.5 lg:hidden">
            {regions.map((r) => (
              <div
                key={r.regionId}
                className="flex flex-col gap-2.5 rounded-bp-in border border-bp-border bg-bp-strip px-3.5 py-3 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 text-[15px] font-bold text-bp-text">
                    <span className="size-1.5 shrink-0 rounded-full bg-bp-primary" />
                    <span className="truncate">{r.regionName}</span>
                  </span>
                  <span className={`${RATE_PILL} ${successColor(r.successRate)}`}>
                    {r.successRate}%
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <span className="flex flex-col gap-0.5">
                    <b className="text-[15px] text-bp-text">{r.totalOrders}</b>
                    <span className="text-xs text-bp-muted">Jami</span>
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <b className="text-[15px] text-bp-ok">{r.deliveredOrders}</b>
                    <span className="text-xs text-bp-muted">Yetkazilgan</span>
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <b className="text-[15px] text-bp-bad">{r.cancelledOrders}</b>
                    <span className="text-xs text-bp-muted">Bekor</span>
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <b className="text-[15px] text-bp-warn">{r.pendingOrders}</b>
                    <span className="text-xs text-bp-muted">Kutilmoqda</span>
                  </span>
                </div>
                {!isLogist && (
                  <div className="flex justify-between gap-2 border-t border-bp-border pt-2 text-[13px]">
                    <span className="text-bp-muted">Tushum</span>
                    <b className="text-bp-text">
                      {r.totalRevenue.toLocaleString()} so'm
                    </b>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default memo(CourierRegionBreakdown);
