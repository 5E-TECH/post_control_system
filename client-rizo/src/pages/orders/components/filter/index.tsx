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
    /*
     * «Okean» joylashuvi (mantiq o'zgarmagan, faqat klasslar):
     *  - kompyuter (xl): bitta qator — «Saralash» | sana, qidiruv | qo'shish;
     *  - planshet va tor kompyuter (md–lg): «Saralash» | qo'shish, ostida
     *    sana + qidiruv, filtrlar 2 ustun;
     *  - telefon: karta ramkasi yo'q — to'liq kenglikdagi qo'shish tugmasi,
     *    qidiruv + panel tugmasi, so'ng «Saralash» kartasi (yig'iladi).
     *    Sarlavha va amallar o'ramlari telefonda `contents` bo'ladi, tartib
     *    `order-*` bilan beriladi.
     */
    <Card className="flex flex-col max-md:border-0 max-md:bg-transparent max-md:shadow-none md:block">
      {/* Header Section */}
      <div className="contents md:grid md:grid-cols-[minmax(0,1fr)_auto] xl:flex xl:flex-wrap xl:items-center xl:justify-between xl:gap-3 xl:border-b xl:border-bp-border xl:px-5 xl:py-4">
        {/* Title */}
        <div
          className={`order-3 flex min-w-0 items-center gap-3 border border-bp-border bg-bp-card px-4 py-3.5 ${
            showFilters ? "rounded-t-bp-card border-b-0" : "rounded-bp-card"
          } md:order-none md:col-start-1 md:row-start-1 md:rounded-none md:border-x-0 md:border-t-0 md:border-b md:bg-transparent md:py-4 md:pl-5 md:pr-3 xl:border-b-0 xl:p-0`}
        >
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
        </div>

        {/* Date, Search and Action Buttons */}
        <div className="contents xl:flex xl:flex-wrap xl:items-center xl:gap-2.5">
          <div className="order-2 mb-3 flex items-center gap-2 md:order-none md:col-span-2 md:row-start-2 md:mb-0 md:gap-3 md:px-5 md:pt-4 xl:gap-2.5 xl:p-0">
            {/* Date Range Picker */}
            {!isMobile && (
              <DatePicker.RangePicker
                size="large"
                format="YYYY-MM-DD"
                value={[
                  form.startDate ? dayjs(form.startDate) : null,
                  form.endDate ? dayjs(form.endDate) : null,
                ]}
                className="h-10 min-w-0 flex-[1_1_300px] rounded-bp-ctl! xl:flex-none [&.ant-picker-focused]:border-bp-focus! [&.ant-picker-focused]:shadow-bp-ring! [&_.ant-picker-input>input]:text-sm! [&_.ant-picker-suffix]:text-bp-faint! [&_.ant-picker-separator]:text-bp-faint!"
                onChange={handleDateChange}
                placeholder={[
                  t("placeholder.startDate"),
                  t("placeholder.endDate"),
                ]}
              />
            )}

            {/* Search Input */}
            <div className="relative min-w-0 flex-1 md:flex-[1_1_220px] xl:flex-none">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-bp-faint md:size-4" />
              <input
                ref={searchInputRef}
                type="text"
                name="search"
                defaultValue={form.search}
                onChange={handleSearchChange}
                placeholder={t("placeholder.searchOrder")}
                className="h-11 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-base text-bp-text placeholder:text-bp-faint outline-none transition hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-10 md:text-sm xl:w-60"
              />
            </div>

            {/* Filtr panelini ochish/yopish — faqat telefonda */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`bp-focus flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-bp-ctl border px-3 transition-colors md:hidden ${
                activeFilterCount > 0
                  ? "border-bp-focus bg-bp-brand-soft text-bp-brand-ink"
                  : "border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover"
              }`}
            >
              <SlidersHorizontal className="size-[18px]" />
              {showFilters ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Add Order Button */}
          <div className="order-1 mb-3 md:order-none md:col-start-2 md:row-start-1 md:mb-0 md:flex md:items-center md:border-b md:border-bp-border md:py-4 md:pr-5 xl:border-b-0 xl:p-0">
            <Button
              variant="primary"
              onClick={handleCheck}
              className="w-full max-md:h-12 max-md:text-[15px] max-md:[&_svg]:size-[18px] md:w-auto"
            >
              <Plus className="w-4 h-4" />
              <span>{t("button.addOrder")}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div
        className={`order-4 transition-all duration-300 ease-in-out ${
          showFilters
            ? "max-h-[1000px] opacity-100 max-md:rounded-b-bp-card max-md:border max-md:border-t-0 max-md:border-bp-border max-md:bg-bp-card max-md:shadow-bp-card"
            : "max-h-0 opacity-0 overflow-hidden"
        }`}
      >
        <div>
          {/* Filter Grid */}
          <div className="grid grid-cols-1 gap-3.5 border-t border-bp-border px-4 py-4 md:grid-cols-2 md:gap-3 md:border-t-0 md:px-5 md:pt-3.5 xl:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] xl:pt-4 max-md:[&_.ant-select]:min-h-11! max-md:[&_.ant-select-selector]:min-h-11!">
            {/* Market Select */}
            {!isMarketOrOperator && (
              <div className={`relative flex flex-col gap-1.5 ${
                form.marketId
                  ? "[&_.ant-select-selector]:border-bp-focus! [&_.ant-select-selector]:shadow-bp-ring!"
                  : ""
              }`}>
                <label className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.02em] ${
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
              <label className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.02em] ${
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
                <label className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.02em] ${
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
              <label className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.02em] ${
                form.status && form.status.length > 0
                  ? "text-bp-brand-ink"
                  : "text-bp-muted"
              }`}>
                <Tag className="w-3.5 h-3.5" />
                {t("status")}
                {form.status && form.status.length > 0 && (
                  <span className="bp-primary ml-auto inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-xs font-bold leading-none tabular-nums">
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
              <div className={`relative flex flex-col gap-1.5 md:col-span-2 [&_input]:rounded-bp-ctl! [&_input]:bg-bp-card! [&_input]:text-bp-text! max-md:[&_input]:h-11! max-md:[&_input]:text-base! max-md:[&_input+svg]:top-[22px]! ${
                form.startDate || form.endDate
                  ? "[&_input]:border-bp-focus! [&_input]:shadow-bp-ring!"
                  : "[&_input]:border-bp-line!"
              }`}>
                <label className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.02em] ${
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
          <div className="grid grid-cols-2 gap-2.5 border-t border-bp-border px-4 pt-3 pb-4 md:flex md:items-center md:justify-between md:px-5">
            {/* Left: Clear Button */}
            <Button
              variant="danger"
              onClick={handleClear}
              disabled={!hasActiveFilters}
              className="max-md:h-12 max-md:text-[15px]"
            >
              <X className="w-4 h-4" />
              {t("button.tozalash")}
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-bp-danger px-1.5 text-xs font-bold leading-none text-white tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </Button>

            {/* Right: Export Button */}
            <Button
              variant="secondary"
              onClick={handleDownload}
              disabled={disabled}
              className="max-md:h-12 max-md:text-[15px]"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4 text-bp-ok" />
              )}
              {t("button.export")} Excel
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
};

export default memo(Filter);
