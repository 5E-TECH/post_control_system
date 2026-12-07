import { memo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ShoppingCart,
  PackageCheck,
  XCircle,
  Percent,
  Store,
  Truck,
  MapPin,
} from "../../../shared/ui/icons";
import { Card, IconTile, PageHeader, TABLE, cx, type Tone } from "../../../shared/ui/bp";
import { useInvestor } from "../../../shared/api/hooks/useInvestor";
import StatCard from "../components/StatCard";
import DateRangeFilter from "../components/DateRangeFilter";
import ExportButton from "../components/ExportButton";
import { formatMoney, formatNumber } from "../components/format";

/**
 * `index.css` dagi eski `@media (max-width: 900px)` qoidasi jadvalni kartaga
 * aylantiradi (th yashiriladi, td grid bo'ladi). Reyting jadvali telefon va
 * planshetda ham oddiy jadval bo'lib qoladi (dizayn «InvestorOperationsMob»),
 * shuning uchun `!` bilan qaytariladi; rang va o'lcham ham `!` bilan.
 */
const MD_ROW = "max-lg:border-b-0!";
const MD_TH = "max-lg:table-cell! max-md:px-2 max-md:first:pl-3.5 max-md:last:pr-3.5";
const MD_TD =
  "max-lg:table-cell! max-lg:border-b-0! h-11 px-2! py-0! text-sm! max-md:first:pl-3.5! max-md:last:pr-3.5! md:h-auto md:px-4! md:py-[9px]! md:text-[13px]!";
/** Holat yorlig'i (muvaffaqiyat foizi). */
const RATE_PILL =
  "inline-flex items-center whitespace-nowrap rounded-bp-pill bg-bp-ok-soft px-2 text-xs font-semibold tabular-nums text-bp-ok";

interface LbRow {
  rank: number;
  totalOrders: number;
  successfulOrders: number;
  successRate: number;
}

const AnonLeaderboard = ({
  title,
  rows,
  icon,
  tone,
}: {
  title: string;
  rows: LbRow[];
  icon: ReactNode; // bezak: sarlavha belgisi
  tone: Tone;
}) => {
  const { t } = useTranslation(["investor"]);
  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="flex items-center gap-3 border-b border-bp-border px-3.5 py-3.5 md:px-5 md:py-4">
        <IconTile icon={icon} tone={tone} />
        <h3 className="m-0 min-w-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text">
          {title}
        </h3>
      </div>
      {rows.length === 0 ? (
        <p className="m-0 px-5 pb-8 pt-7 text-center text-sm text-bp-faint">
          {t("noData", "Ma'lumot yo'q")}
        </p>
      ) : (
        <div className={TABLE.wrap}>
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className={cx(TABLE.headRow, MD_ROW)}>
                <th className={cx(TABLE.th, "w-14 max-md:w-11", MD_TH)}>#</th>
                <th className={cx(TABLE.th, MD_TH)}>{t("orders", "Buyurtma")}</th>
                <th className={cx(TABLE.th, MD_TH)}>{t("successful", "Muvaffaqiyatli")}</th>
                <th className={cx(TABLE.th, MD_TH)}>{t("rate", "Daraja")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.rank}
                  className={cx(TABLE.row, MD_ROW)}
                >
                  <td className={cx(MD_TD, "font-bold text-bp-text!")}>
                    #{r.rank}
                  </td>
                  <td className={cx(MD_TD, "tabular-nums text-bp-muted!")}>
                    {formatNumber(r.totalOrders)}
                  </td>
                  <td className={cx(MD_TD, "tabular-nums text-bp-muted!")}>
                    {formatNumber(r.successfulOrders)}
                  </td>
                  <td className={MD_TD}>
                    <span className={cx(RATE_PILL, "h-6 md:h-[22px]")}>
                      {r.successRate}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};

const InvestorOperations = () => {
  const { t } = useTranslation(["investor"]);
  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const range = { startDate: from, endDate: to };

  const { getOrderFlow, getLeaderboards, getRegions } = useInvestor();
  const { data: flowRes, isLoading: flowLoading } = getOrderFlow(range);
  const { data: lbRes } = getLeaderboards();
  const { data: regRes } = getRegions(range);

  const flow = flowRes?.data ?? {};
  const lb = lbRes?.data ?? {};
  const regions = Array.isArray(regRes?.data?.regions) ? regRes.data.regions : [];

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <PageHeader
          icon={<PackageCheck />}
          title={t("operationsTitle", "Operatsiyalar")}
          subtitle={t("operationsSubtitle", "Buyurtma oqimi, reyting va regionlar")}
        />
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:flex-wrap md:items-center md:gap-2.5">
          <DateRangeFilter from={from} to={to} onChange={(f, tt) => { setFrom(f); setTo(tt); }} />
          <ExportButton scope="business" from={from} to={to} />
        </div>
      </div>

      {/* Buyurtma oqimi */}
      <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard
          icon={<ShoppingCart />}
          label={t("acceptedOrders", "Qabul qilingan")}
          value={flowLoading ? "…" : flow.acceptedCount ?? 0}
          tone="blue"
        />
        <StatCard
          icon={<PackageCheck />}
          label={t("soldPaid", "Sotilgan / to'langan")}
          value={flowLoading ? "…" : flow.soldAndPaid ?? 0}
          tone="emerald"
        />
        <StatCard
          icon={<XCircle />}
          label={t("cancelled", "Bekor / qaytgan")}
          value={flowLoading ? "…" : flow.cancelled ?? 0}
          tone="rose"
        />
        <StatCard
          icon={<Percent />}
          label={t("successRate", "Muvaffaqiyat darajasi")}
          value={`${flow.successRate ?? 0}%`}
          tone="violet"
        />
      </div>

      {/* Anonim reytinglar */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[repeat(auto-fit,minmax(420px,1fr))]">
        <AnonLeaderboard
          title={t("topMarkets", "Top marketlar (anonim, 30 kun)")}
          rows={Array.isArray(lb.markets) ? lb.markets : []}
          icon={<Store />}
          tone="violet"
        />
        <AnonLeaderboard
          title={t("topCouriers", "Top kuryerlar (anonim, 30 kun)")}
          rows={Array.isArray(lb.couriers) ? lb.couriers : []}
          icon={<Truck />}
          tone="blue"
        />
      </div>

      {/* Regionlar jadvali */}
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-bp-border px-3.5 py-3.5 md:px-5 md:py-4">
          <IconTile icon={<MapPin />} />
          <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
            {t("regions", "Regionlar bo'yicha")}
          </h3>
        </div>
        {regions.length === 0 ? (
          <p className="m-0 px-5 pb-8 pt-7 text-center text-sm text-bp-faint">
            {t("noData", "Ma'lumot yo'q")}
          </p>
        ) : (
          <>
            {/* Kompyuter: jadval */}
            <div className={cx(TABLE.wrap, "max-lg:hidden")}>
              <table className="w-full min-w-[720px] border-collapse text-[13px]">
                <thead>
                  <tr className={TABLE.headRow}>
                    <th className={TABLE.th}>{t("region", "Region")}</th>
                    <th className={TABLE.th}>{t("orders", "Buyurtma")}</th>
                    <th className={TABLE.th}>{t("delivered", "Yetkazilgan")}</th>
                    <th className={TABLE.th}>{t("profit", "Foyda")}</th>
                    <th className={TABLE.th}>{t("rate", "Daraja")}</th>
                  </tr>
                </thead>
                <tbody>
                  {regions.filter((r: any) => r && r.id).map((r: any) => (
                    <tr
                      key={r.id}
                      className={TABLE.row}
                    >
                      <td className="px-4 py-2.5 font-semibold text-bp-text">
                        {r.name}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-bp-muted">
                        {formatNumber(r.totalOrders)}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-bp-muted">
                        {formatNumber(r.deliveredOrders)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-bp-muted">
                        {formatMoney(r.totalRevenue)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={cx(RATE_PILL, "h-[22px]")}>
                          {r.successRate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Telefon va planshet: kartalar (planshetda 2 ustun) */}
            <div className="flex flex-col gap-2 p-3 md:grid md:grid-cols-2 md:gap-2.5 md:p-3.5 lg:hidden">
              {regions.filter((r: (typeof regions)[number]) => r && r.id).map((r: (typeof regions)[number]) => (
                <div
                  key={r.id}
                  className="flex flex-col gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 p-3"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <b className="min-w-0 text-sm font-semibold text-bp-text">{r.name}</b>
                    <span className={cx(RATE_PILL, "h-6 shrink-0")}>
                      {r.successRate}%
                    </span>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-x-3 gap-y-2 tabular-nums">
                    <span className="flex flex-col gap-0.5">
                      <span className="text-xs text-bp-muted">{t("orders", "Buyurtma")}</span>
                      <b className="text-sm text-bp-text">{formatNumber(r.totalOrders)}</b>
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-xs text-bp-muted">{t("delivered", "Yetkazilgan")}</span>
                      <b className="text-sm text-bp-text">{formatNumber(r.deliveredOrders)}</b>
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-xs text-bp-muted">{t("profit", "Foyda")}</span>
                      <b className="whitespace-nowrap text-sm text-bp-text">{formatMoney(r.totalRevenue)}</b>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
};

export default memo(InvestorOperations);
