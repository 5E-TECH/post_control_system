import { memo, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ClipboardList,
  Clock,
  XCircle,
  Search,
  Calendar,
  ChevronDown,
  MapPin,
  Store,
  Truck,
  ShoppingBag,
} from "../../../../shared/ui/icons";
import { PageHeader, TONE_SOFT, cx } from "../../../../shared/ui/bp";
import dayjs from "dayjs";
import { DatePicker, Select } from "antd";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { setDateRange } from "../../../../shared/lib/features/datafilterSlice";
import { setUserFilter } from "../../../../shared/lib/features/user-filters";
import { buildAdminPath } from "../../../../shared/const";
import { useRegion } from "../../../../shared/api/hooks/useRegion/useRegion";
import { useMarket } from "../../../../shared/api/hooks/useMarket/useMarket";
import { useOrder } from "../../../../shared/api/hooks/useOrder";
import CourierDeadlineBanner from "../../../../shared/components/CourierDeadlineBanner";

const { RangePicker } = DatePicker;

/* «Okean» maydonlari: telefon/planshetda 44 px (shrift 16 — iOS kattalashtirmasin), kompyuterda 40 px. */
const FIELD_SELECT =
  "w-full [&_.ant-select-selector]:h-11! [&_.ant-select-selector]:items-center! [&_.ant-select-selector]:rounded-bp-ctl! lg:[&_.ant-select-selector]:h-10! max-md:[&_.ant-select-selection-item]:text-base! max-md:[&_.ant-select-selection-placeholder]:text-base! [&_.ant-select-selection-placeholder_svg]:text-bp-faint";
const FIELD_INPUT =
  "w-full h-11 rounded-bp-ctl border border-bp-line bg-bp-card text-base text-bp-text placeholder:text-bp-faint outline-none transition hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:text-sm lg:h-10";

// Tab badge soni — katta sonlarni qisqartiradi (mobil UI buzilmasligi uchun):
// 0–999 → o'zicha, 1000+ → "1.2k", 10k+ → "15k", 1M+ → "2M". Maksimal ~4 belgi.
const formatBadgeCount = (n: number): string => {
  if (!n || n < 0) return "0";
  if (n < 1000) return String(n);
  if (n < 10000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`; // 1k, 1.5k, 9.9k
  if (n < 1_000_000) return `${Math.floor(n / 1000)}k`; // 10k–999k
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`; // 1.2M
};

const CourierOrders = () => {
  const { t } = useTranslation("orderList");
  const dispatch = useDispatch();
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [form, setForm] = useState({
    from: "",
    to: "",
  });

  useEffect(() => {
    setForm({ from: "", to: "" });
  }, [location.pathname]);

  useEffect(() => {
    dispatch(setDateRange({ from: form.from, to: form.to }));
  }, [form, dispatch]);

  // Search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(setUserFilter({ name: "search", value: searchQuery }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, dispatch]);

  // ===== Qo'shimcha filtrlar (tuman / market / yetkazish turi) =====
  const districtId = useSelector((s: RootState) => s.setUserFilter.district_id);
  const marketId = useSelector((s: RootState) => s.setUserFilter.marketId);
  const whereDeliver = useSelector(
    (s: RootState) => s.setUserFilter.where_deliver,
  );

  const { getMyDistricts } = useRegion();
  const { getMarkets } = useMarket();
  const { getCourierOrderCounts } = useOrder();
  const { data: districtsData } = getMyDistricts();
  const { data: marketsData } = getMarkets(true, { limit: 0 });
  const { data: countsData } = getCourierOrderCounts();
  const counts = countsData?.data || { waiting: 0, all: 0, cancelled: 0 };

  const districtOptions =
    districtsData?.data?.map((d: any) => ({ value: d.id, label: d.name })) ||
    [];
  const marketOptions =
    marketsData?.data?.data?.map((m: any) => ({
      value: m.id,
      label: m.name,
    })) || [];
  const deliverOptions = [
    { value: "center", label: "Markazga" },
    { value: "address", label: "Uyga" },
  ];

  // Sahifaga kirilganda/chiqilganda filtrlarni tozalaymiz (toza boshlash uchun)
  useEffect(() => {
    const clear = () => {
      dispatch(setUserFilter({ name: "district_id", value: null }));
      dispatch(setUserFilter({ name: "marketId", value: null }));
      dispatch(setUserFilter({ name: "where_deliver", value: null }));
    };
    clear();
    return clear;
  }, [dispatch]);

  const tabs = [
    {
      to: buildAdminPath("courier-orders/orders"),
      label: t("kutilayotganBuyurtmalar"),
      shortLabel: "Kutilayotgan",
      icon: Clock,
      color: "amber",
      end: true,
      count: counts.waiting,
      desc: "Ustingizda ishlashingiz kerak bo'lgan buyurtmalar — soting yoki bekor qiling.",
    },
    {
      to: buildAdminPath("courier-orders/orders/all"),
      label: t("hammaBuyurtmalar"),
      shortLabel: "Hammasi",
      icon: ClipboardList,
      color: "blue",
      count: counts.all,
      desc: "Barcha buyurtmalar — qidirish va ko'rib chiqish uchun.",
    },
    {
      to: buildAdminPath("courier-orders/orders/cancelled"),
      label: t("bekorBuyurtmalar"),
      shortLabel: "Bekor",
      icon: XCircle,
      color: "red",
      count: counts.cancelled,
      desc: "Bekor qilingan buyurtmalarni tanlab, pochtaga qaytaring.",
    },
  ];

  // Faol tab izohi (pathname bo'yicha)
  const activeTab = location.pathname.endsWith("/all")
    ? tabs[1]
    : location.pathname.endsWith("/cancelled")
      ? tabs[2]
      : tabs[0];

  const getTabColors = (color: string, isActive: boolean) => {
    // Faol tab: och fon + rangli 1.5px chegara; faol emas: oq karta (dizayn).
    const colors: Record<string, { active: string; inactive: string }> = {
      amber: {
        active:
          "border-[1.5px] border-amber-600 bg-amber-100 text-amber-800 dark:border-amber-300 dark:bg-amber-500/15 dark:text-amber-300",
        inactive:
          "border border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover hover:bg-bp-strip",
      },
      blue: {
        active:
          "border-[1.5px] border-blue-600 bg-blue-100 text-blue-700 dark:border-blue-300 dark:bg-blue-500/15 dark:text-blue-300",
        inactive:
          "border border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover hover:bg-bp-strip",
      },
      red: {
        active:
          "border-[1.5px] border-red-600 bg-red-100 text-red-700 dark:border-red-300 dark:bg-red-500/15 dark:text-red-300",
        inactive:
          "border border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover hover:bg-bp-strip",
      },
    };
    return isActive ? colors[color].active : colors[color].inactive;
  };

  const getIconBgColors = (color: string, isActive: boolean) => {
    if (isActive) return "bg-bp-card";
    const colors: Record<string, string> = {
      amber: TONE_SOFT.amber,
      blue: TONE_SOFT.blue,
      red: TONE_SOFT.red,
    };
    return colors[color];
  };

  const formatDateRange = () => {
    if (form.from && form.to) {
      return `${dayjs(form.from).format("DD.MM")} - ${dayjs(form.to).format("DD.MM")}`;
    }
    if (form.from) {
      return dayjs(form.from).format("DD.MM.YYYY");
    }
    return t("start") + " - " + t("end");
  };

  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
        {/* Header */}
        <PageHeader
          icon={<ShoppingBag />}
          title={t("title")}
          subtitle="Buyurtmalarni boshqarish va sotish"
        />

        {/*
          MUDDAT OGOHLANTIRISHI — konteynerda, tabning ichida EMAS.
          Kuryer «Hammasi» yoki «Bekor» tabida yurganda ham ko'rishi kerak:
          ogohlantirish faqat bitta tabda chiqsa, u eng ko'p ochiladigan
          joyda ko'rinmay qolishi mumkin edi.
          (O'rovchi: banner chiqmasa bo'sh joy qolmaydi; ichki `mb-4` o'rniga
          sahifa oralig'i ishlaydi — banner «Tezkor amal»da ham ishlatiladi.)
        */}
        <div className="empty:hidden *:mb-0!">
          <CourierDeadlineBanner />
        </div>

        {/* Search & Date Filter + qo'shimcha filtrlar */}
        <div className="flex flex-col gap-2.5 md:gap-4 lg:gap-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-2.5 lg:gap-3">
          {/* Search Input */}
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-bp-faint lg:size-4" />
            <input
              type="text"
              placeholder={t("placeholder.searchOrder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cx(FIELD_INPUT, "pl-10 pr-3.5")}
            />
          </div>

          {/* Date Picker - Mobile */}
          <div className="relative z-10 md:hidden">
            <button
              onClick={() => setShowDatePicker(!showDatePicker)}
              className="bp-focus flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-base text-bp-text transition hover:border-bp-line-hover"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Calendar className="size-4 flex-shrink-0 text-bp-brand-ink" />
                <span className="truncate">{formatDateRange()}</span>
              </div>
              <ChevronDown
                className={`size-4 flex-shrink-0 text-bp-faint transition-transform ${showDatePicker ? "rotate-180" : ""}`}
              />
            </button>
            {showDatePicker && (
              <>
                {/* Backdrop */}
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowDatePicker(false)}
                />
                {/* Dropdown */}
                <div className="absolute left-0 right-0 z-30 mt-2 rounded-bp-in border border-bp-line bg-bp-card p-3.5 shadow-bp-pop">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-bp-muted">
                        {t("start")}
                      </label>
                      <input
                        type="date"
                        value={form.from}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, from: e.target.value }))
                        }
                        className="h-11 w-full rounded-bp-ctl border border-bp-line bg-bp-card px-2.5 text-base text-bp-text outline-none focus:border-bp-focus focus:shadow-bp-ring"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-bp-muted">
                        {t("end")}
                      </label>
                      <input
                        type="date"
                        value={form.to}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, to: e.target.value }))
                        }
                        className="h-11 w-full rounded-bp-ctl border border-bp-line bg-bp-card px-2.5 text-base text-bp-text outline-none focus:border-bp-focus focus:shadow-bp-ring"
                      />
                    </div>
                  </div>
                  {(form.from || form.to) && (
                    <button
                      onClick={() => {
                        setForm({ from: "", to: "" });
                        setShowDatePicker(false);
                      }}
                      className="bp-focus mt-3 h-11 w-full cursor-pointer rounded-bp-ctl border border-bp-line bg-bp-card text-sm font-semibold text-bp-text transition hover:border-bp-line-hover hover:bg-bp-strip"
                    >
                      Tozalash
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Date Picker - Desktop */}
          <div className="hidden shrink-0 md:block">
            <RangePicker
              value={[
                form.from ? dayjs(form.from) : null,
                form.to ? dayjs(form.to) : null,
              ]}
              onChange={(dates: any) => {
                setForm({
                  from: dates?.[0] ? dates[0].format("YYYY-MM-DD") : "",
                  to: dates?.[1] ? dates[1].format("YYYY-MM-DD") : "",
                });
              }}
              placeholder={[`${t("start")}`, `${t("end")}`]}
              format="YYYY-MM-DD"
              className="h-11! w-[290px] rounded-bp-ctl! lg:h-10! lg:w-[320px]"
            />
          </div>
        </div>

        {/* Qo'shimcha filtrlar: Tuman / Market / Yetkazish turi */}
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          <Select
            showSearch
            allowClear
            size="large"
            optionFilterProp="label"
            filterOption={(input, option) =>
              (option?.label ?? "")
                .toString()
                .toLowerCase()
                .includes(input.toLowerCase())
            }
            value={districtId || undefined}
            onChange={(v) =>
              dispatch(setUserFilter({ name: "district_id", value: v ?? null }))
            }
            options={districtOptions}
            placeholder={
              <span className="inline-flex items-center gap-2">
                <MapPin className="size-4" /> Tuman
              </span>
            }
            className={FIELD_SELECT}
          />
          <Select
            showSearch
            allowClear
            size="large"
            optionFilterProp="label"
            filterOption={(input, option) =>
              (option?.label ?? "")
                .toString()
                .toLowerCase()
                .includes(input.toLowerCase())
            }
            value={marketId || undefined}
            onChange={(v) =>
              dispatch(setUserFilter({ name: "marketId", value: v ?? null }))
            }
            options={marketOptions}
            placeholder={
              <span className="inline-flex items-center gap-2">
                <Store className="size-4" /> Market
              </span>
            }
            className={FIELD_SELECT}
          />
          <Select
            allowClear
            size="large"
            value={whereDeliver || undefined}
            onChange={(v) =>
              dispatch(
                setUserFilter({ name: "where_deliver", value: v ?? null }),
              )
            }
            options={deliverOptions}
            placeholder={
              <span className="inline-flex items-center gap-2">
                <Truck className="size-4" /> Yetkazish turi
              </span>
            }
            className={FIELD_SELECT}
          />
        </div>
        </div>

        <div className="flex flex-col gap-2">
        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `bp-focus flex h-[50px] min-w-0 items-center justify-center gap-2 rounded-bp-ctl font-semibold transition-colors cursor-pointer lg:h-[52px] lg:px-3 ${getTabColors(
                    tab.color,
                    isActive,
                  )}`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`flex size-8 flex-shrink-0 items-center justify-center rounded-[10px] ${getIconBgColors(
                        tab.color,
                        isActive,
                      )}`}
                    >
                      <Icon className="size-4" />
                    </div>
                    <span className="hidden truncate text-sm lg:inline">
                      {tab.label}
                    </span>
                    {tab.count > 0 && (
                      <span
                        title={String(tab.count)}
                        className={`flex h-5 min-w-[22px] flex-shrink-0 items-center justify-center whitespace-nowrap rounded-full px-[7px] text-xs font-bold tabular-nums ${
                          isActive
                            ? "bg-bp-card"
                            : "bg-bp-sub text-bp-muted"
                        }`}
                      >
                        {formatBadgeCount(tab.count)}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </div>

        {/* Faol tab izohi */}
        <p className="m-0 px-0.5 text-xs leading-[1.45] text-bp-muted">
          {activeTab.desc}
        </p>
        </div>

        {/* Content */}
        <Outlet />
    </div>
  );
};

export default memo(CourierOrders);
