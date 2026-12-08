import React, { useState, useMemo } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import dayjs from "dayjs";
import { DatePicker } from "antd";
import type { RootState } from "../../app/store";
import RegionMap from "./components/regionMap";
import StatisticsMap from "./components/statistics-map";
import RegionStatisticsModal from "./components/region-statistics-modal";
import { Settings, MapPin, Calendar, HeadphonesIcon } from "../../shared/ui/icons";
import { PageHeader, TONE_SOFT, cx } from "../../shared/ui/bp";

const { RangePicker } = DatePicker;

/**
 * «Okean» (dizayn «BRegions»): Tumanlar / SATO kodlari / Logist biriktirish
 * — och fonli 40 px tugmalar; telefonda 44 px, qator bo'ylab cho'ziladi.
 */
const NAV_BTN =
  "bp-focus inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl px-3.5 text-sm font-semibold transition hover:brightness-95 max-md:h-11 max-md:flex-auto max-md:text-[13px] max-md:[&_svg]:size-5";

// Mahalliy (O'zbekiston) kalendar sanasini YYYY-MM-DD ko'rinishida qaytaradi.
// MUHIM: `Date.toISOString()` ishlatib BO'LMAYDI — u sanani UTC'ga o'tkazadi va
// UTC+5 da yarim tun bir kun oldinga siljib, "Bugun" kechagi kunni ko'rsatardi.
// Backend bu sanani UZB sanasi deb qabul qiladi, shuning uchun mahalliy
// komponentlarni to'g'ridan-to'g'ri formatlaymiz.
const fmtLocalDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;

const Regions = () => {
  const { t } = useTranslation(["regions"]);
  const navigate = useNavigate();
  const { role, region } = useSelector((state: RootState) => state.roleSlice);
  const { pathname } = useLocation();

  const [selectedRegion, setSelectedRegion] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const [dateRange, setDateRange] = useState<
    "today" | "week" | "month" | "all" | "custom"
  >("today");

  const today = fmtLocalDate(new Date());
  const [customStartDate, setCustomStartDate] = useState(today);
  const [customEndDate, setCustomEndDate] = useState(today);

  const { startDate, endDate } = useMemo(() => {
    const now = new Date();
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    switch (dateRange) {
      case "today":
        return {
          startDate: fmtLocalDate(todayDate),
          endDate: fmtLocalDate(todayDate),
        };
      case "week": {
        const weekAgo = new Date(todayDate);
        weekAgo.setDate(weekAgo.getDate() - 7);
        return {
          startDate: fmtLocalDate(weekAgo),
          endDate: fmtLocalDate(todayDate),
        };
      }
      case "month": {
        const monthAgo = new Date(todayDate);
        monthAgo.setMonth(monthAgo.getMonth() - 1);
        return {
          startDate: fmtLocalDate(monthAgo),
          endDate: fmtLocalDate(todayDate),
        };
      }
      case "all":
        return { startDate: undefined, endDate: undefined };
      case "custom":
        return {
          startDate: customStartDate,
          endDate: customEndDate,
        };
      default:
        return {
          startDate: fmtLocalDate(todayDate),
          endDate: fmtLocalDate(todayDate),
        };
    }
  }, [dateRange, customStartDate, customEndDate]);

  const isChildRoute =
    pathname.includes("/regions/districts") ||
    pathname.includes("/regions/sato-management") ||
    pathname.includes("/regions/logist-assignment");

  if (isChildRoute) {
    return <Outlet />;
  }

  const handleRegionClick = (regionId: string, regionName: string) => {
    setSelectedRegion({ id: regionId, name: regionName });
  };

  const isAdminOrSuperadmin = role === "admin" || role === "superadmin" || role === "logist";
  // Faqat ko'rinish uchun: logistda bo'lim tugmalari yo'q (dizayn «RegionsLogist»).
  const isLogist = role === "logist";

  return (
    <div className="px-4 pb-6 pt-[18px] md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="flex flex-col gap-4 lg:gap-5">
        {/* Header — sarlavha, ostida davr va bo'lim tugmalari.
            Logist (dizayn «RegionsLogist»): kompyuterda davr sarlavha yonida, o'ngda. */}
        <div
          className={cx(
            "flex flex-col gap-4",
            isLogist && "lg:flex-row lg:flex-wrap lg:items-center lg:justify-between",
          )}
        >
          <PageHeader
            icon={<MapPin />}
            title={t("title")}
            subtitle={t("subtitle")}
          />

            {/* Controls */}
            <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-2.5">
              {isAdminOrSuperadmin && (
                <div
                  className={cx(
                    "flex flex-col md:flex-row md:items-center md:gap-1 md:rounded-bp-ctl md:border md:border-bp-border md:bg-bp-seg-bg md:p-1",
                    isLogist ? "gap-2" : "gap-3",
                  )}
                >
                  <div className="grid grid-cols-4 gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 md:flex md:items-center md:border-0 md:bg-transparent md:p-0">
                  <Calendar className="ml-2 mr-1 hidden size-4 shrink-0 text-bp-faint md:block" />
                  {(
                    [
                      { value: "today", label: t("today") },
                      { value: "week", label: t("week") },
                      { value: "month", label: t("month") },
                      { value: "all", label: t("all") },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setDateRange(option.value)}
                      className={cx(
                        "bp-focus h-8 cursor-pointer whitespace-nowrap rounded-bp-seg px-3.5 text-sm font-semibold transition max-md:px-1",
                        isLogist ? "max-md:h-11 max-md:text-[13px]" : "max-md:h-10",
                        dateRange === option.value
                          ? "bp-primary shadow-bp-brand"
                          : "text-bp-muted hover:text-bp-text",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                  </div>
                  <div aria-hidden="true" className="mx-1 hidden h-[22px] w-px bg-bp-border md:block" />
                  <RangePicker
                    value={
                      dateRange === "custom"
                        ? [
                            customStartDate ? dayjs(customStartDate) : null,
                            customEndDate ? dayjs(customEndDate) : null,
                          ]
                        : null
                    }
                    onChange={(dates) => {
                      if (dates?.[0] && dates?.[1]) {
                        setDateRange("custom");
                        setCustomStartDate(dates[0].format("YYYY-MM-DD"));
                        setCustomEndDate(dates[1].format("YYYY-MM-DD"));
                      }
                    }}
                    placeholder={[t("dateFrom"), t("dateTo")]}
                    className="h-11 w-full rounded-bp-ctl! md:h-8 md:w-[220px] md:border-0! md:bg-transparent! md:shadow-none!
                      [&_.ant-picker-input>input]:text-sm!
                      [&_.ant-picker-input>input]:text-bp-text!
                      max-md:[&_.ant-picker-input>input]:text-base!
                      [&_.ant-picker-input>input]:placeholder:text-bp-faint!
                      [&_.ant-picker-suffix]:text-bp-faint!
                      [&_.ant-picker-separator]:text-bp-faint!
                      [&_.ant-picker-clear]:text-bp-faint!"
                  />
                </div>
              )}

              {(role === "admin" || role === "superadmin") && (
                <div className="flex flex-wrap gap-2 md:gap-2.5">
                  {role === "superadmin" && (
                    <>
                      <button
                        onClick={() => navigate("districts")}
                        className={cx(NAV_BTN, TONE_SOFT.violet)}
                      >
                        <MapPin size={16} />
                        {t("districts")}
                      </button>
                      <button
                        onClick={() => navigate("sato-management")}
                        className={cx(NAV_BTN, TONE_SOFT.emerald)}
                      >
                        <Settings size={16} />
                        {t("satoCode")}
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => navigate("logist-assignment")}
                    className={cx(NAV_BTN, TONE_SOFT.teal)}
                  >
                    <HeadphonesIcon size={16} />
                    {t("assignLogist")}
                  </button>
                </div>
              )}
            </div>
        </div>

        {/* Map Content */}
        {role === "courier" ? (
          <RegionMap regionName={region} />
        ) : isAdminOrSuperadmin ? (
          <StatisticsMap
            onRegionClick={handleRegionClick}
            startDate={startDate}
            endDate={endDate}
          />
        ) : (
          <div className="rounded-bp-card border border-bp-border bg-bp-card px-6 py-14 text-center shadow-bp-card">
            <MapPin className="mx-auto mb-4 size-16 text-bp-faint" />
            <h3 className="mb-2 text-base font-bold text-bp-text">
              {t("noAccess")}
            </h3>
            <p className="text-bp-muted">
              {t("noAccessDesc")}
            </p>
          </div>
        )}

        {selectedRegion && (
          <RegionStatisticsModal
            isOpen={!!selectedRegion}
            onClose={() => setSelectedRegion(null)}
            regionId={selectedRegion.id}
            regionName={selectedRegion.name}
            startDate={startDate}
            endDate={endDate}
          />
        )}
      </div>
    </div>
  );
};

export default React.memo(Regions);
