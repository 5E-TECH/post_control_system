import React, { useEffect, useState, useMemo } from "react";
import Highcharts from "highcharts/highmaps";
import HighchartsReact from "highcharts-react-official";
import uzTopology from "@highcharts/map-collection/countries/uz/uz-all.topo.json";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { useRegion } from "../../../shared/api/hooks/useRegion/useRegion";
import { Package, TrendingUp, Loader2, MapPin, History } from "../../../shared/ui/icons";
import type { RootState } from "../../../app/store";
import { HC_KEY_UZ_LABEL } from "../lib/regionNames";
import { Button, TONE_SOFT } from "../../../shared/ui/bp";

/**
 * «Okean» xarita shkalasi (dizayn «BRegions», Highcharts colorAxis
 * 0 / .3 / .6 / 1 to'xtashlari) — dengiz ko'k-yashil. Highcharts SVG
 * atributlariga CSS o'zgaruvchisi o'tmaydi, shuning uchun aniq qiymatlar.
 */
const MAP_RAMP_LIGHT = ["#E0F2F7", "#8FD0E2", "#1C8FAE", "#0B4F6C"];
const MAP_RAMP_DARK = ["#15384F", "#155E75", "#0891B2", "#67E8F9"];

/**
 * Statistika kartalari va yuklanish skeleti — faqat klasslar, rolga qarab:
 *  - `admin` (superadmin/admin, dizayn «BRegions», «BRegionsLoading»): 4 karta,
 *    planshetda 2 ustun, karta yotiq; skelet — xarita shaklidagi fon + yorliq;
 *  - `logist` (dizayn «RegionsLogist», «RegionsLogistLoading»): tushumsiz 3 karta,
 *    planshetda 3 ustun, telefon va planshetda karta tik (belgi 38 px, qiymat 20 px,
 *    kompyuterda 22 px); skelet — ikki chiziqli kartalar va aylanuvchi belgili blok.
 */
const SUM_LOOK = {
  admin: {
    grid: "lg:grid-cols-4",
    card: "min-w-0 rounded-bp-card border border-bp-border bg-bp-card px-[18px] py-4 shadow-bp-card max-md:p-3",
    row: "flex items-center gap-3.5 max-md:flex-col max-md:items-start max-md:gap-2",
    tile: "flex size-11 shrink-0 items-center justify-center rounded-[10px] max-md:size-8 max-md:rounded-bp-seg",
    icon: "size-5 max-md:size-4",
    label: "m-0 text-[13px] text-bp-muted max-md:text-xs",
    value: "m-0 whitespace-nowrap text-xl font-bold tracking-[-0.02em] tabular-nums max-md:whitespace-normal max-md:text-[17px] max-md:leading-tight",
    skCard: "flex animate-pulse items-center gap-3.5 rounded-bp-card border border-bp-border bg-bp-card px-[18px] py-4 shadow-bp-card max-md:flex-col max-md:items-start max-md:gap-2 max-md:p-3",
    skTile: "size-11 shrink-0 rounded-[10px] bg-bp-skel max-md:size-8 max-md:rounded-bp-seg",
    skValue: "h-5 w-24 rounded-md bg-bp-skel",
    skMap: "relative flex h-[500px] w-full items-center justify-center overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card",
    skMapImg: "absolute inset-4 animate-pulse bg-[url('https://code.highcharts.com/mapdata/countries/uz/uz-all.svg')] bg-contain bg-center bg-no-repeat opacity-25 dark:opacity-15 dark:invert",
    skMapShine: "absolute inset-0 bg-gradient-to-r from-transparent via-bp-card/40 to-transparent animate-[shine_1.6s_infinite]",
    skBadge: "z-10 flex items-center gap-2 whitespace-nowrap rounded-full border border-bp-border bg-bp-card px-3.5 py-2 text-[13px] font-semibold text-bp-muted shadow-bp-pop",
    skSpin: "size-4 animate-spin",
  },
  logist: {
    grid: "md:grid-cols-3",
    card: "min-w-0 rounded-bp-card border border-bp-border bg-bp-card px-[18px] py-4 shadow-bp-card max-lg:p-3.5",
    row: "flex items-center gap-3.5 max-lg:flex-col max-lg:items-start max-lg:gap-2",
    tile: "flex size-11 shrink-0 items-center justify-center rounded-[10px] max-lg:size-[38px]",
    icon: "size-5 max-lg:size-[18px]",
    label: "m-0 text-xs text-bp-muted",
    value: "m-0 whitespace-nowrap text-xl font-bold tracking-[-0.02em] tabular-nums lg:text-[22px] max-md:whitespace-normal max-md:leading-tight",
    skCard: "flex animate-pulse flex-col gap-2.5 rounded-bp-card border border-bp-border bg-bp-card px-[18px] py-4 shadow-bp-card",
    skTile: "hidden",
    skValue: "h-[22px] w-16 rounded-lg bg-bp-skel",
    skMap: "flex h-[300px] w-full flex-col items-center justify-center gap-2.5 rounded-bp-card bg-bp-skel md:h-[500px]",
    skMapImg: "hidden",
    skMapShine: "hidden",
    skBadge: "flex flex-col items-center gap-2.5 text-sm text-bp-muted",
    skSpin: "size-8 animate-spin text-bp-faint",
  },
} as const;

// SATO kodi -> Highcharts hc-key mapping
// Bu mapping SATO kodlari asosida ishlaydi - nomlardan ko'ra ishonchli
const SATO_TO_HC_KEY: Record<string, string> = {
  "1703": "uz-an", // Andijon viloyati
  "1706": "uz-bu", // Buxoro viloyati
  "1708": "uz-ji", // Jizzax viloyati
  "1710": "uz-qa", // Qashqadaryo viloyati
  "1712": "uz-nw", // Navoiy viloyati
  "1714": "uz-ng", // Namangan viloyati
  "1718": "uz-sa", // Samarqand viloyati
  "1722": "uz-su", // Surxondaryo viloyati
  "1724": "uz-si", // Sirdaryo viloyati
  "1726": "uz-tk", // Toshkent shahri
  "1727": "uz-ta", // Toshkent viloyati
  "1730": "uz-fa", // Farg'ona viloyati
  "1733": "uz-kh", // Xorazm viloyati
  "1735": "uz-qr", // Qoraqalpog'iston Respublikasi
};

// SATO kodi yoki ID asosida hc-key olish
const getRegionHcKey = (satoCode: string | null): string | undefined => {
  if (!satoCode) return undefined;
  // SATO kodi 4 raqamli bo'lishi kerak
  const code = satoCode.trim();
  return SATO_TO_HC_KEY[code];
};

interface RegionStats {
  id: string;
  name: string;
  satoCode: string | null;
  districtsCount: number;
  couriersCount: number;
  totalOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  pendingOrders: number;
  totalRevenue: number;
  successRate: number;
}

interface StatisticsMapProps {
  onRegionClick?: (regionId: string, regionName: string) => void;
  startDate?: string;
  endDate?: string;
}

const StatisticsMap: React.FC<StatisticsMapProps> = ({
  onRegionClick,
  startDate,
  endDate,
}) => {
  const { t } = useTranslation(["regions"]);
  const [mapOptions, setMapOptions] = useState<any>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const { role } = useSelector((state: RootState) => state.roleSlice);
  const isLogist = role === "logist";
  const look = isLogist ? SUM_LOOK.logist : SUM_LOOK.admin;
  const { getAllRegionsStats } = useRegion();
  const { data: statsData, isLoading, isError } = getAllRegionsStats(startDate, endDate);

  // Dark mode detection
  useEffect(() => {
    const checkDarkMode = () => {
      setIsDarkMode(document.documentElement.classList.contains("dark"));
    };
    checkDarkMode();

    const observer = new MutationObserver(checkDarkMode);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, []);

  const regions: RegionStats[] = statsData?.data?.regions || [];
  const summary = statsData?.data?.summary;

  // Tooltip translation strings (captured as closure vars in useEffect)
  const tTotalOrders = t("totalOrders");
  const tDelivered = t("delivered");
  const tCancelled = t("cancelled");
  const tPending = t("pending");
  const tSuccessRate = t("successRate");
  const tRevenue = t("revenue");
  const tSum = t("sum");
  const tCouriers = t("couriers");
  const tClickForDetails = t("clickForDetails");

  // Xarita ma'lumotlarini yangilash
  useEffect(() => {
    if (!regions.length) return;

    const mapData = regions.map((region) => {
      const hcKey = getRegionHcKey(region.satoCode);
      return {
        "hc-key": hcKey,
        // Xaritadagi yorliq — o'zbekcha (topologiya nomlari inglizcha).
        uzLabel: (hcKey && HC_KEY_UZ_LABEL[hcKey]) || region.name,
        value: region.totalOrders,
        regionId: region.id,
        regionName: region.name,
        deliveredOrders: region.deliveredOrders,
        cancelledOrders: region.cancelledOrders,
        pendingOrders: region.pendingOrders,
        totalRevenue: region.totalRevenue,
        successRate: region.successRate,
        couriersCount: region.couriersCount,
        districtsCount: region.districtsCount,
      };
    });

    setMapOptions({
      chart: {
        map: uzTopology,
        backgroundColor: "transparent",
        style: {
          fontFamily: "inherit",
        },
      },
      title: {
        text: undefined,
      },
      credits: {
        enabled: false,
      },
      legend: {
        enabled: false,
      },
      colorAxis: {
        min: 0,
        minColor: isDarkMode ? MAP_RAMP_DARK[0] : MAP_RAMP_LIGHT[0],
        maxColor: isDarkMode ? MAP_RAMP_DARK[3] : MAP_RAMP_LIGHT[3],
        stops: isDarkMode
          ? [
              [0, MAP_RAMP_DARK[0]],
              [0.3, MAP_RAMP_DARK[1]],
              [0.6, MAP_RAMP_DARK[2]],
              [1, MAP_RAMP_DARK[3]],
            ]
          : [
              [0, MAP_RAMP_LIGHT[0]],
              [0.3, MAP_RAMP_LIGHT[1]],
              [0.6, MAP_RAMP_LIGHT[2]],
              [1, MAP_RAMP_LIGHT[3]],
            ],
      },
      tooltip: {
        useHTML: true,
        backgroundColor: isDarkMode ? "#0E2A3E" : "#FFFFFF",
        borderColor: isDarkMode ? "#17384F" : "#DCE6EC",
        borderRadius: 10,
        shadow: true,
        style: {
          fontSize: "13px",
        },
        formatter: function (this: any) {
          const point = this.point;
          const dark = document.documentElement.classList.contains("dark");
          const textColor = dark ? "#E6F1F7" : "#0F2233";
          const labelColor = dark ? "#9DB6C6" : "#4A6072";
          const borderColor = dark ? "#17384F" : "#DCE6EC";
          return `
            <div style="padding: 8px 4px;">
              <div style="font-weight: 600; font-size: 14px; margin-bottom: 8px; color: ${textColor};">
                ${point.regionName || point.name}
              </div>
              <div style="display: grid; gap: 4px;">
                <div style="display: flex; justify-content: space-between; gap: 16px;">
                  <span style="color: ${labelColor};">${tTotalOrders}:</span>
                  <span style="font-weight: 600; color: var(--bp-info);">${point.value?.toLocaleString() || 0}</span>
                </div>
                <div style="display: flex; justify-content: space-between; gap: 16px;">
                  <span style="color: ${labelColor};">${tDelivered}:</span>
                  <span style="font-weight: 600; color: var(--bp-ok);">${point.deliveredOrders?.toLocaleString() || 0}</span>
                </div>
                <div style="display: flex; justify-content: space-between; gap: 16px;">
                  <span style="color: ${labelColor};">${tCancelled}:</span>
                  <span style="font-weight: 600; color: var(--bp-bad);">${point.cancelledOrders?.toLocaleString() || 0}</span>
                </div>
                <div style="display: flex; justify-content: space-between; gap: 16px;">
                  <span style="color: ${labelColor};">${tPending}:</span>
                  <span style="font-weight: 600; color: var(--bp-warn);">${point.pendingOrders?.toLocaleString() || 0}</span>
                </div>
                <div style="display: flex; justify-content: space-between; gap: 16px;">
                  <span style="color: ${labelColor};">${tSuccessRate}:</span>
                  <span style="font-weight: 600; color: ${point.successRate >= 70 ? 'var(--bp-ok)' : point.successRate >= 50 ? 'var(--bp-warn)' : 'var(--bp-bad)'};">${point.successRate || 0}%</span>
                </div>
                ${!isLogist ? `<div style="display: flex; justify-content: space-between; gap: 16px; border-top: 1px solid ${borderColor}; padding-top: 4px; margin-top: 4px;">
                  <span style="color: ${labelColor};">${tRevenue}:</span>
                  <span style="font-weight: 600; color: var(--bp-brand-ink);">${(point.totalRevenue || 0).toLocaleString()} ${tSum}</span>
                </div>` : ''}
                <div style="display: flex; justify-content: space-between; gap: 16px;">
                  <span style="color: ${labelColor};">${tCouriers}:</span>
                  <span style="font-weight: 600; color: ${textColor};">${point.couriersCount || 0}</span>
                </div>
              </div>
              <div style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed ${borderColor}; text-align: center; color: ${dark ? '#93ADBE' : '#556B7D'}; font-size: 12px;">
                ${tClickForDetails}
              </div>
            </div>
          `;
        },
      },
      plotOptions: {
        series: {
          cursor: "pointer",
          point: {
            events: {
              click: function (this: any) {
                if (onRegionClick && this.regionId) {
                  onRegionClick(this.regionId, this.regionName);
                }
              },
            },
          },
          states: {
            hover: {
              brightness: 0.1,
              borderColor: isDarkMode ? "#22D3EE" : "#0E7490",
              borderWidth: 2,
            },
            select: {
              color: "#0E7490",
            },
          },
        },
      },
      series: [
        {
          name: "Buyurtmalar",
          data: mapData,
          joinBy: "hc-key",
          borderColor: isDarkMode ? "#0E2A3E" : "#FFFFFF",
          borderWidth: 1,
          dataLabels: {
            enabled: true,
            // `{point.name}` topologiyadan inglizcha nom berardi
            // («Samarkand», «Ferghana»…) — `uzLabel` o'zbekcha.
            format: "{point.uzLabel}",
            style: {
              color: isDarkMode ? "#E6F1F7" : "#0F2233",
              textOutline: isDarkMode ? "2px #0E2A3E" : "2px #FFFFFF",
              fontWeight: "500",
              fontSize: "12px",
            },
          },
        },
      ],
    });
  }, [regions, onRegionClick, isDarkMode, isLogist, tTotalOrders, tDelivered, tCancelled, tPending, tSuccessRate, tRevenue, tSum, tCouriers, tClickForDetails]);

  // Summary kartalar
  const summaryCards = useMemo(() => {
    if (!summary) return null;
    return [
      {
        label: t("totalOrders"),
        value: summary.totalOrders?.toLocaleString() || "0",
        icon: Package,
        color: TONE_SOFT.blue,
        textColor: "text-blue-700 dark:text-blue-300",
      },
      {
        label: t("delivered"),
        value: summary.totalDelivered?.toLocaleString() || "0",
        icon: TrendingUp,
        color: TONE_SOFT.emerald,
        textColor: "text-emerald-700 dark:text-emerald-300",
      },
      {
        label: t("cancelled"),
        value: summary.totalCancelled?.toLocaleString() || "0",
        icon: Package,
        color: TONE_SOFT.red,
        textColor: "text-red-700 dark:text-red-300",
      },
      ...(!isLogist ? [{
        label: t("totalRevenue"),
        value: `${(summary.totalRevenue || 0).toLocaleString()} ${t("sum")}`,
        icon: TrendingUp,
        color: TONE_SOFT.violet,
        textColor: "text-bp-brand-ink",
      }] : []),
    ];
  }, [summary, isLogist, t]);

  // Error holati (dizayn «RegionsLogistError»)
  if (isError) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-bp-card border border-bp-border bg-bp-card px-5 py-12 text-center shadow-bp-card">
        <span className="mb-1 flex size-16 items-center justify-center rounded-full bg-bp-bad-soft text-bp-bad">
          <MapPin className="size-7" />
        </span>
        <h3 className="m-0 text-base font-bold text-bp-text">
          API xatolik: Ma'lumotlarni yuklab bo'lmadi
        </h3>
        <p className="m-0 max-w-[300px] text-sm leading-normal text-bp-muted">
          Server javob bermadi yoki ruxsat yo'q. Sahifani yangilang.
        </p>
        <Button
          variant="primary"
          onClick={() => window.location.reload()}
          className="mt-2 h-11!"
        >
          <History />
          Qayta urinish
        </Button>
      </div>
    );
  }

  // Skeleton loading
  if (!mapOptions || isLoading) {
    return (
      <div className="flex flex-col gap-3 md:gap-4">
        {/* Summary skeleton */}
        <div className={`grid grid-cols-2 ${look.grid} gap-2.5 md:gap-3 lg:gap-4`}>
          {(isLogist ? [1, 2, 3] : [1, 2, 3, 4]).map((i) => (
            <div
              key={i}
              className={look.skCard}
            >
              <div className={look.skTile} />
              <div className="flex flex-col gap-2">
              <div className="h-3.5 w-20 rounded-md bg-bp-skel" />
              <div className={look.skValue} />
              </div>
            </div>
          ))}
        </div>
        {/* Map skeleton */}
        <div className={look.skMap}>
          <div className={look.skMapImg} />
          <div className={look.skMapShine} />
          <div className={look.skBadge}>
            <Loader2 className={look.skSpin} />
            <span>{t("loading")}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 md:gap-4">
      {/* Summary cards */}
      {summaryCards && (
        <div className={`grid grid-cols-2 ${look.grid} gap-2.5 md:gap-3 lg:gap-4`}>
          {summaryCards.map((card, idx) => (
            <div
              key={idx}
              className={look.card}
            >
              <div className={look.row}>
                <div
                  className={`${look.tile} ${card.color}`}
                >
                  <card.icon className={`${look.icon} ${card.textColor}`} />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className={look.label}>
                    {card.label}
                  </p>
                  <p className={`${look.value} ${card.textColor}`}>
                    {card.value}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Map */}
      <div className="rounded-bp-card border border-bp-border bg-bp-card p-3 shadow-bp-card md:px-5 md:pb-5 md:pt-[18px]">
        <HighchartsReact
          highcharts={Highcharts}
          constructorType="mapChart"
          options={{
            ...mapOptions,
            chart: {
              ...mapOptions.chart,
              height: 500,
            },
          }}
        />

        {/* Legend */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs md:mt-3.5 md:gap-x-5 md:text-[13px]">
          <div className="flex items-center gap-1.5 md:gap-2">
            <div className="size-3.5 rounded border border-bp-border md:size-4" style={{ backgroundColor: isDarkMode ? MAP_RAMP_DARK[0] : MAP_RAMP_LIGHT[0] }} />
            <span className="text-bp-muted">Kam</span>
          </div>
          <div className="flex items-center gap-1.5 md:gap-2">
            <div className="size-3.5 rounded border border-bp-border md:size-4" style={{ backgroundColor: isDarkMode ? MAP_RAMP_DARK[1] : MAP_RAMP_LIGHT[1] }} />
            <span className="text-bp-muted">O'rtacha</span>
          </div>
          <div className="flex items-center gap-1.5 md:gap-2">
            <div className="size-3.5 rounded border border-bp-border md:size-4" style={{ backgroundColor: isDarkMode ? MAP_RAMP_DARK[2] : MAP_RAMP_LIGHT[2] }} />
            <span className="text-bp-muted">Ko'p</span>
          </div>
          <div className="flex items-center gap-1.5 md:gap-2">
            <div className="size-3.5 rounded border border-bp-border md:size-4" style={{ backgroundColor: isDarkMode ? MAP_RAMP_DARK[3] : MAP_RAMP_LIGHT[3] }} />
            <span className="text-bp-muted">Juda ko'p</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StatisticsMap;
