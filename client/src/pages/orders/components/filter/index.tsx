import { memo, useCallback, useEffect, useState, useRef } from "react";
import { statusOptions } from "../../../../shared/static/order";
import {
  Search,
  SlidersHorizontal,
  Download,
  Plus,
  X,
  Calendar,
  Store,
  MapPin,
  Tag,
  ChevronDown,
  ChevronUp,
  Loader2,
  Truck,
} from "../../../../shared/ui/icons";
import { DatePicker, Select } from "antd";
import { useDispatch, useSelector } from "react-redux";
import { useProfile } from "../../../../shared/api/hooks/useProfile";
import { useNavigate } from "react-router-dom";
import { togglePermission } from "../../../../shared/lib/features/add-order-permission";
import { useTranslation } from "react-i18next";
import type { RootState } from "../../../../app/store";
import {
  resetFilter,
  setFilter,
} from "../../../../shared/lib/features/order-filters";
import { useMarket } from "../../../../shared/api/hooks/useMarket/useMarket";
import { useRegion } from "../../../../shared/api/hooks/useRegion/useRegion";
import { useCourier } from "../../../../shared/api/hooks/useCourier";
import { debounce } from "../../../../shared/helpers/DebounceFunc";
import { requestDownload } from "../../../../shared/lib/features/excel-download-func/excelDownloadFunc";
import CustomCalendar from "../../../../shared/components/customDate";
import dayjs from "dayjs";
import { buildAdminPath } from "../../../../shared/const";
import { Button, Card, CountBadge, IconTile } from "../../../../shared/ui/bp";

const Filter = () => {
  const { t } = useTranslation("orderList");
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const { role } = useSelector((state: RootState) => state.roleSlice);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 900);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const isMarketOrOperator = role === "market" || role === "operator";

  const { getMarkets } = useMarket();
  const { data } = getMarkets(!isMarketOrOperator, { limit: 0 });
  const { getRegions } = useRegion();
  const { data: regionData } = getRegions();
  const { getCourier } = useCourier();

  const form = useSelector((state: RootState) => state.setFilter);

  // Courier query - barcha kuryerlarni olish (client-side filter qilamiz)
  const { data: courierData } = getCourier(role !== "courier" && !isMarketOrOperator, { limit: 0 });

  const { refetch } = useProfile().getUser(role === "market");

  // umumiy Select uchun handler
  const handleSelectChange = (name: string) => (value: string) => {
    dispatch(setFilter({ name, value }));

    // Viloyat o'zgarganda kuryerni tozalash
    if (name === "regionId") {
      dispatch(setFilter({ name: "courierId", value: undefined }));
    }
  };

  // search uchun debounce qilingan handler
  const debouncedSearch = useCallback(
    debounce((value: string) => {
      dispatch(setFilter({ name: "search", value }));
    }, 500),
    [dispatch]
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    debouncedSearch(e.target.value);
  };

  // RangePicker uchun
  const handleDateChange = (_: any, dateStrings: [string, string]) => {
    dispatch(setFilter({ name: "startDate", value: dateStrings[0] }));
    dispatch(setFilter({ name: "endDate", value: dateStrings[1] }));
  };

  // Permission check
  const handleCheck = async () => {
    const res = await refetch();
    const addOrder = res.data.data.add_order;
    if (!addOrder && res.data.data.role === "market") {
      dispatch(togglePermission(true));
      return;
    }
    navigate(buildAdminPath("orders/choose-market"));
  };

  // excel download
  const handleDownload = () => {
    setLoading(true);
    setDisabled(true);
    dispatch(requestDownload());
    setTimeout(() => {
      setLoading(false);
      setDisabled(false);
    }, 5000);
  };

  // options
  const marketOptions =
    data?.data?.data?.map((item: any) => ({
      value: item.id,
      label: item.name,
    })) || [];

  const regionOptions =
    regionData?.data?.map((item: any) => ({
      value: item.id,
      label: item.name,
    })) || [];

  // Kurierlarni region bo'yicha filterlash (client-side)
  const filteredCouriers = form.regionId
    ? courierData?.data?.filter(
        (item: any) =>
          item.region?.id === form.regionId ||
          item.region_id === form.regionId ||
          item.regionId === form.regionId
      )
    : courierData?.data;

  const courierOptions =
    (filteredCouriers || courierData?.data)?.map((item: any) => ({
      value: item.id,
      label: item.name,
    })) || [];

  const statusOpts =
    statusOptions.map((item) => ({
      value: item.value,
      label: t(`Status.${item.value}`),
    })) || [];

  const handleClear = () => {
    dispatch(resetFilter());
    // Clear the search input manually
    if (searchInputRef.current) {
      searchInputRef.current.value = "";
    }
  };

  // Check if any filter is active
  const hasActiveFilters =
    form.marketId ||
    form.regionId ||
    form.courierId ||
    (form.status && form.status.length > 0) ||
    form.startDate ||
    form.endDate ||
    form.search;

  // Count active filters
  const activeFilterCount = [
    form.marketId,
    form.regionId,
    form.courierId,
    form.status && form.status.length > 0,
    form.startDate || form.endDate,
  ].filter(Boolean).length;

  return (
    <Card className="overflow-hidden">
      {/* Header Section */}
      <div className="border-b border-bp-border px-4 py-4 sm:px-5">
        <div className="flex flex-col sm:flex-row flex-wrap items-start sm:items-center justify-between gap-3">
          {/* Title and Toggle */}
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <IconTile icon={<SlidersHorizontal />} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                  {t("filters")}
                </h2>
                {activeFilterCount > 0 && (
                  <CountBadge>
                    {activeFilterCount}
                  </CountBadge>
                )}
              </div>
              {hasActiveFilters && (
                <p className="m-0 text-xs text-bp-brand-ink">
                  {activeFilterCount} ta filter faol
                </p>
              )}
            </div>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="bp-focus sm:hidden flex size-9 items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted cursor-pointer"
            >
              {showFilters ? (
                <ChevronUp className="w-5 h-5" />
              ) : (
                <ChevronDown className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* Date, Search and Action Buttons */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {/* Date Range Picker */}
            {!isMobile && (
              <DatePicker.RangePicker
                size="large"
                format="YYYY-MM-DD"
                value={[
                  form.startDate ? dayjs(form.startDate) : null,
                  form.endDate ? dayjs(form.endDate) : null,
                ]}
                className="h-10 [&]:rounded-bp-ctl! [&_.ant-picker-input>input]:text-sm! [&_.ant-picker-suffix]:text-bp-faint! [&_.ant-picker-separator]:text-bp-faint! dark:[&]:border-bp-line! dark:[&]:bg-bp-card! dark:hover:border-bp-focus! dark:[&.ant-picker-focused]:border-bp-focus! dark:[&_.ant-picker-input>input]:text-bp-text! dark:[&_.ant-picker-input>input]:placeholder-bp-faint!"
                onChange={handleDateChange}
                placeholder={[
                  t("placeholder.startDate"),
                  t("placeholder.endDate"),
                ]}
              />
            )}

            {/* Search Input */}
            <div className="relative flex-1 sm:flex-none">
              <Search className="absolute left-3.5 top-1/2 transform -translate-y-1/2 w-4 h-4 text-bp-faint" />
              <input
                ref={searchInputRef}
                type="text"
                name="search"
                defaultValue={form.search}
                onChange={handleSearchChange}
                placeholder={t("placeholder.searchOrder")}
                className="w-full sm:w-60 h-10 pl-10 pr-3.5 rounded-bp-ctl border border-bp-line bg-bp-card text-sm text-bp-text placeholder:text-bp-faint outline-none transition focus:border-bp-focus focus:shadow-bp-ring"
              />
            </div>

            {/* Add Order Button */}
            <Button
              variant="primary"
              onClick={handleCheck}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t("button.addOrder")}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div
        className={`transition-all duration-300 ease-in-out ${
          showFilters
            ? "max-h-[500px] opacity-100"
            : "max-h-0 opacity-0 overflow-hidden"
        }`}
      >
        <div>
          {/* Filter Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 px-4 py-4 sm:px-5">
            {/* Market Select */}
            {!isMarketOrOperator && (
              <div className={`relative flex flex-col gap-1.5 ${
                form.marketId
                  ? "[&_.ant-select-selector]:border-bp-focus! [&_.ant-select-selector]:shadow-bp-ring!"
                  : ""
              }`}>
                <label className={`flex items-center gap-1.5 text-xs font-semibold tracking-[0.02em] ${
                  form.marketId
                    ? "text-bp-brand-ink"
                    : "text-bp-muted"
                }`}>
                  <Store className="w-3.5 h-3.5" />
                  {t("market")}
                  {form.marketId && (
                    <span className="ml-auto size-2 rounded-full bg-bp-focus" />
                  )}
                </label>
                <Select
                  size="large"
                  showSearch
                  optionFilterProp="label"
                  filterOption={(input, option) =>
                    (option?.label ?? "").toString().toLowerCase().includes(input.toLowerCase())
                  }
                  value={form.marketId}
                  onChange={handleSelectChange("marketId")}
                  placeholder={t("placeholder.selectMarket")}
                  className="w-full filter-select"
                  options={marketOptions}
                  allowClear
                />
              </div>
            )}

            {/* Region Select */}
            <div className={`relative flex flex-col gap-1.5 ${
              form.regionId
                ? "[&_.ant-select-selector]:border-bp-focus! [&_.ant-select-selector]:shadow-bp-ring!"
                : ""
            }`}>
              <label className={`flex items-center gap-1.5 text-xs font-semibold tracking-[0.02em] ${
                form.regionId
                  ? "text-bp-brand-ink"
                  : "text-bp-muted"
              }`}>
                <MapPin className="w-3.5 h-3.5" />
                {t("region")}
                {form.regionId && (
                  <span className="ml-auto size-2 rounded-full bg-bp-focus" />
                )}
              </label>
              <Select
                size="large"
                showSearch
                optionFilterProp="label"
                filterOption={(input, option) =>
                  (option?.label ?? "").toString().toLowerCase().includes(input.toLowerCase())
                }
                value={form.regionId}
                onChange={handleSelectChange("regionId")}
                placeholder={t("placeholder.selectRegion")}
                className="w-full filter-select"
                options={regionOptions}
                allowClear
              />
            </div>

            {/* Courier Select */}
            {role !== "courier" && !isMarketOrOperator && (
              <div className={`relative flex flex-col gap-1.5 ${
                form.courierId
                  ? "[&_.ant-select-selector]:border-bp-focus! [&_.ant-select-selector]:shadow-bp-ring!"
                  : ""
              }`}>
                <label className={`flex items-center gap-1.5 text-xs font-semibold tracking-[0.02em] ${
                  form.courierId
                    ? "text-bp-brand-ink"
                    : "text-bp-muted"
                }`}>
                  <Truck className="w-3.5 h-3.5" />
                  {t("courier")}
                  {form.courierId && (
                    <span className="ml-auto size-2 rounded-full bg-bp-focus" />
                  )}
                </label>
                <Select
                  size="large"
                  showSearch
                  optionFilterProp="label"
                  filterOption={(input, option) =>
                    (option?.label ?? "").toString().toLowerCase().includes(input.toLowerCase())
                  }
                  value={form.courierId}
                  onChange={handleSelectChange("courierId")}
                  placeholder={t("placeholder.selectCourier")}
                  className="w-full filter-select"
                  options={courierOptions}
                  allowClear
                />
              </div>
            )}

            {/* Status Multi-Select */}
            <div className={`relative flex flex-col gap-1.5 ${
              form.status && form.status.length > 0
                ? "[&_.ant-select-selector]:border-bp-focus! [&_.ant-select-selector]:shadow-bp-ring!"
                : ""
            }`}>
              <label className={`flex items-center gap-1.5 text-xs font-semibold tracking-[0.02em] ${
                form.status && form.status.length > 0
                  ? "text-bp-brand-ink"
                  : "text-bp-muted"
              }`}>
                <Tag className="w-3.5 h-3.5" />
                {t("status")}
                {form.status && form.status.length > 0 && (
                  <span className="bp-gradient ml-auto inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none text-white">
                    {form.status.length}
                  </span>
                )}
              </label>
              <Select
                size="large"
                mode="multiple"
                showSearch
                optionFilterProp="label"
                filterOption={(input, option) =>
                  (option?.label ?? "").toString().toLowerCase().includes(input.toLowerCase())
                }
                value={form.status || []}
                onChange={(value: string[]) => {
                  dispatch(
                    setFilter({
                      name: "status",
                      value: value.length > 0 ? value : null,
                    })
                  );
                }}
                placeholder={t("placeholder.selectStatuses")}
                className="w-full filter-select"
                options={statusOpts}
                maxTagCount="responsive"
                allowClear
              />
            </div>

            {/* Date Range Picker - Mobile only */}
            {isMobile && (
              <div className={`relative flex flex-col gap-1.5 [&_input]:rounded-bp-ctl! [&_input]:bg-bp-card! [&_input]:text-bp-text! ${
                form.startDate || form.endDate
                  ? "[&_input]:border-bp-focus! [&_input]:shadow-bp-ring!"
                  : "[&_input]:border-bp-line!"
              }`}>
                <label className={`flex items-center gap-1.5 text-xs font-semibold tracking-[0.02em] ${
                  form.startDate || form.endDate
                    ? "text-bp-brand-ink"
                    : "text-bp-muted"
                }`}>
                  <Calendar className="w-3.5 h-3.5" />
                  {t("sana")}
                  {(form.startDate || form.endDate) && (
                    <span className="ml-auto size-2 rounded-full bg-bp-focus" />
                  )}
                </label>
                <CustomCalendar
                  from={form.startDate ? dayjs(form.startDate) : null}
                  to={form.endDate ? dayjs(form.endDate) : null}
                  setFrom={(date: any) =>
                    dispatch(
                      setFilter({
                        name: "startDate",
                        value: date ? date.format("YYYY-MM-DD") : "",
                      })
                    )
                  }
                  setTo={(date: any) =>
                    dispatch(
                      setFilter({
                        name: "endDate",
                        value: date ? date.format("YYYY-MM-DD") : "",
                      })
                    )
                  }
                />
              </div>
            )}
          </div>

          {/* Action Buttons Row */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 border-t border-bp-border px-4 pt-3 pb-4 sm:px-5">
            {/* Left: Clear Button */}
            <button
              onClick={handleClear}
              disabled={!hasActiveFilters}
              className={`bp-focus h-10 px-4 rounded-bp-ctl border bg-transparent flex items-center justify-center gap-1.5 text-sm font-semibold transition ${
                hasActiveFilters
                  ? "border-bp-danger-line text-bp-danger hover:bg-bp-bad-soft cursor-pointer"
                  : "border-bp-border text-bp-faint cursor-not-allowed"
              }`}
            >
              <X className="w-4 h-4" />
              {t("button.tozalash")}
              {activeFilterCount > 0 && (
                <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-bp-danger px-1.5 text-[11px] font-bold leading-none text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* Right: Export Button */}
            <button
              onClick={handleDownload}
              disabled={disabled}
              className={`bp-focus h-10 px-4 rounded-bp-ctl border flex items-center justify-center gap-1.5 text-sm font-semibold transition ${
                disabled
                  ? "border-bp-border bg-bp-sub text-bp-faint cursor-not-allowed"
                  : "border-bp-line bg-bp-card text-bp-text hover:bg-bp-sub cursor-pointer"
              }`}
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4 text-bp-ok" />
              )}
              {t("button.export")} Excel
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
};

export default memo(Filter);
