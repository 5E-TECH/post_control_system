import { Search, X, Store, Building2, Truck, TrendingUp, TrendingDown, ChevronDown, Calendar, User, CreditCard, Banknote, Clock, ArrowUpRight, ArrowDownLeft, SlidersHorizontal, LineChart } from "../../shared/ui/icons";
// Dizayndagi «trend» belgisi (chiziqli grafik) — icons.tsx da yo'q.
import {
  Button,
  Card,
  CardHeader,
  IconTile,
  PageHeader,
  TABLE,
  TONE_SOFT,
  cx,
} from "../../shared/ui/bp";
import React, { useCallback, useState, useRef, useEffect } from "react";
import { sourceTypeLabel } from "../../shared/const/source-type-labels";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useMarket } from "../../shared/api/hooks/useMarket/useMarket";
import { useCourier } from "../../shared/api/hooks/useCourier";
import { useCashBox } from "../../shared/api/hooks/useCashbox";
import { useUser } from "../../shared/api/hooks/useRegister";
import CountUp from "react-countup";
import { useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import { Pagination, type PaginationProps } from "antd";
import { useParamsHook } from "../../shared/hooks/useParams";
import HistoryPopup from "./components/historyPopup";
import { debounce } from "../../shared/helpers/DebounceFunc";
import { useTranslation } from "react-i18next";
import Popup from "../../shared/ui/Popup";
import LoadErrorBanner from "../../shared/components/load-error-banner";

/**
 * Planshet (768–1023): tarix jadvali 4 ustun — «#» va «To'lov kuni»
 * yashiriladi, sana miqdor ostida (dizayn «CorePaymentsTab»).
 * `index.css` dagi `@media (max-width: 900px)` qoidasi jadvalni kartaga
 * aylantiradi — shu yerda `!` bilan oddiy jadval ko'rinishi qaytariladi.
 */
const MD_ROW = "max-lg:border-b-0!";
const MD_TH = "max-lg:table-cell! max-lg:px-3.5";
const MD_TD = "max-lg:table-cell! max-lg:border-b-0! max-lg:px-3.5! max-lg:py-2.5!";
const LG_ONLY = "max-lg:hidden!";

/** Okean sahifalash (Buyurtmalar / Pochta ro'yxatidagi bilan bir xil). */
const PAGINATION_CLS =
  "cursor-pointer tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 sm:w-full sm:[&_.ant-pagination-total-text]:me-auto [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center";

/** Kassa kartasi (oq): telefonda belgi — matn — strelka bir qatorda, planshet/kompyuterda ustma-ust. */
const KPI_CARD =
  "cursor-pointer rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 text-bp-text shadow-bp-card transition hover:border-bp-line-hover hover:shadow-bp-hover md:p-4 lg:p-5";
const KPI_GRID =
  "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 md:flex md:flex-col md:items-stretch md:gap-3 lg:gap-3.5";
const KPI_LABEL = "m-0 text-[13px] text-bp-muted";
const KPI_VALUE =
  "m-0 whitespace-nowrap text-xl font-bold tracking-[-0.02em] tabular-nums text-bp-text lg:text-2xl";
const KPI_UNIT = "text-xs font-medium text-bp-muted lg:text-[13px]";

/** «Saralash» maydoni (dizayn: 40 px, telefonda 48 px / 16 px). Qiymat tanlangan bo'lsa — focus chegara + halqa. */
const DD_LABEL = "mb-1.5 block text-xs font-semibold";
const DD_BTN =
  "bp-focus flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-left text-sm transition hover:border-bp-line-hover max-md:h-12 max-md:text-base";
const DD_ON = "border-bp-focus! shadow-bp-ring";
const DD_MENU =
  "absolute z-20 mt-1 flex max-h-64 w-full flex-col gap-0.5 overflow-y-auto rounded-bp-in border border-bp-line bg-bp-card p-1.5 shadow-bp-pop";
const DD_OPT =
  "flex min-h-9 cursor-pointer items-center gap-2 rounded-bp-seg px-3 py-1.5 text-sm transition-colors max-md:min-h-11";
const DD_OPT_ON = "bg-bp-brand-soft font-semibold text-bp-brand-ink";
const DD_OPT_OFF = "text-bp-text hover:bg-bp-row-hover";

/** Kirim — yashil, chiqim — qizil (yorliq va summa). */
const OP_PILL =
  "inline-flex h-6 items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold";
const OK_SOFT = "bg-bp-ok-soft text-bp-ok";
const BAD_SOFT = "bg-bp-bad-soft text-bp-bad";
const METHOD_PILL =
  "inline-flex h-[22px] w-fit items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold [&_svg]:size-3";

/** «Berilishi kerak» / «Olinishi kerak» tanlash oynasi: telefonda pastki varaqa, kompyuterda 560 px. */
const PICK_SHEET =
  "relative flex max-h-[88dvh] w-full flex-col rounded-t-[24px] border border-bp-border bg-bp-card px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-6 text-bp-text shadow-bp-pop md:max-h-[calc(100dvh-48px)] md:w-[560px] md:rounded-bp-card md:p-6";
const PICK_HANDLE =
  "absolute left-1/2 top-2 block h-1 w-10 -translate-x-1/2 rounded-full bg-bp-border md:hidden";
const PICK_CLOSE =
  "bp-focus absolute right-4 top-5 z-10 flex size-10 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:bg-bp-strip hover:text-bp-text md:right-5 md:top-5 md:size-9";
const PICK_SEARCH =
  "flex h-12 items-center gap-2 rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 transition hover:border-bp-line-hover focus-within:border-bp-focus focus-within:shadow-bp-ring md:h-10";
const PICK_INPUT =
  "w-full bg-transparent text-base text-bp-text outline-none placeholder:text-bp-faint md:text-sm";
const PICK_LIST =
  "mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-bp-in border border-bp-border";
const PICK_HEAD =
  "flex items-center text-xs font-semibold uppercase tracking-[0.02em] text-bp-head-ink";
const PICK_ROW =
  "flex min-h-12 cursor-pointer items-center border-b border-bp-border px-3 py-2.5 transition-colors last:border-b-0 sm:px-4";

export interface IPaymentFilter {
  operationType?: string | null;
  sourceType?: string | null;
  createdBy?: string | null;
  cashboxType?: string | null;
}

const initialState: IPaymentFilter = {
  operationType: null,
  sourceType: null,
  createdBy: null,
  cashboxType: null,
};

const Payments = () => {
  const { t } = useTranslation("payment");
  const user = useSelector((state: RootState) => state.roleSlice);
  const role = user.role;
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // Dropdown states
  const [operationDropdownOpen, setOperationDropdownOpen] = useState(false);
  const [sourceDropdownOpen, setSourceDropdownOpen] = useState(false);
  const [creatorDropdownOpen, setCreatorDropdownOpen] = useState(false);
  const [cashboxDropdownOpen, setCashboxDropdownOpen] = useState(false);

  const operationDropdownRef = useRef<HTMLDivElement>(null);
  const sourceDropdownRef = useRef<HTMLDivElement>(null);
  const creatorDropdownRef = useRef<HTMLDivElement>(null);
  const cashboxDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (role === "courier" || role === "market") {
      navigate(`cash-box`);
    }
  }, [user, role, pathname]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        operationDropdownRef.current &&
        !operationDropdownRef.current.contains(event.target as Node)
      ) {
        setOperationDropdownOpen(false);
      }
      if (
        sourceDropdownRef.current &&
        !sourceDropdownRef.current.contains(event.target as Node)
      ) {
        setSourceDropdownOpen(false);
      }
      if (
        creatorDropdownRef.current &&
        !creatorDropdownRef.current.contains(event.target as Node)
      ) {
        setCreatorDropdownOpen(false);
      }
      if (
        cashboxDropdownRef.current &&
        !cashboxDropdownRef.current.contains(event.target as Node)
      ) {
        setCashboxDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [showMarket, setShowMarket] = useState(false);
  const [showCurier, setShowCurier] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [select, setSelect] = useState<null | string>(null);
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] =
    useState<IPaymentFilter>(initialState);

  const { getMarkets } = useMarket();
  const { getCourier } = useCourier();
  const { getCashBoxInfo } = useCashBox();
  const searchParam = search ? { search: search } : {};

  // Get all users with cashbox access (superadmin, admin, registrator, courier)
  const { getUsersExceptMarket } = useUser();
  const { data: cashboxUsersData } = getUsersExceptMarket({
    limit: 100,
  });

  // Pagination start
  const { getParam, setParam, removeParam } = useParamsHook();
  const page = Number(getParam("page") || 1);
  const limit = Number(getParam("limit") || 10);
  const { data: cashBoxData, refetch, isError: cashBoxError } = getCashBoxInfo(
    role === "superadmin" || role === "admin",
    {
      operationType: paymentFilter.operationType,
      sourceType: paymentFilter.sourceType,
      createdBy: paymentFilter.createdBy,
      cashboxType: paymentFilter.cashboxType,
      page,
      limit,
    }
  );

  const { data, refetch: marketRefetch } = getMarkets(showMarket, {
    ...searchParam,
    limit: 0,
  });
  const { data: courierData } = getCourier(showCurier, { ...searchParam, limit: 0 });
  const total = cashBoxData?.data?.pagination?.total || 0;
  const onChange: PaginationProps["onChange"] = (newPage, limit) => {
    if (newPage === 1) {
      removeParam("page");
    } else {
      setParam("page", newPage);
    }

    if (limit === 10) {
      removeParam("limit");
    } else {
      setParam("limit", limit);
    }
  };

  useEffect(() => {
    if (role === "superadmin" || "admin") {
      marketRefetch();
    }
  }, [showMarket]);

  const handleNavigate = () => {
    navigate(`cash-detail/${select}`);
    setSelect(null);
    setShowMarket(false);
    setShowCurier(false);
  };

  const hendlerClose = () => {
    setShowCurier(false);
    setShowMarket(false);
    setSelect(null);
    setSearch("");
  };

  const debouncedSearch = useCallback(
    debounce((value: string) => {
      setSearch(value);
    }, 500),
    []
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    debouncedSearch(e.target.value);
  };

  const operationType = ["income", "expense"];
  const operationOptions = operationType.map((role: string) => ({
    value: role,
    label: t(`${role}`),
  }));

  const sourceType = [
    "courier_payment",
    "market_payment",
    "manual_expense",
    "manual_income",
    "correction",
    "salary",
    "sell",
    "cancel",
    "extra_cost",
    "bills",
  ];
  const sourceOptions = sourceType.map((status: string) => ({
    value: status,
    label: t(`sourceTypes.${status}`),
  }));

  // Get all users with cashbox access (admins + registrators)
  const createdByOptions = cashboxUsersData?.data?.data?.map((user: any) => ({
    value: user?.id,
    label: user?.name,
    role: user?.role,
  }));

  const cashboxType = ["market", "courier", "main"];
  const cashboxOptions = cashboxType.map((status: string) => ({
    value: status,
    label: t(`${status}`),
  }));

  useEffect(() => {
    if (role === "admin" || role === "superadmin") {
      refetch();
    }
  }, [pathname, paymentFilter]);

  if (pathname.startsWith("/payments/")) {
    return <Outlet />;
  }

  const handleHistoryPopup = (id: string) => {
    setSelect(id);
    setShowHistory(true);
  };

  const handleChange = (name: keyof IPaymentFilter, value: string | null) => {
    setPaymentFilter((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const formatDate = (timestamp: string) => {
    return new Date(Number(timestamp)).toLocaleString("uz-UZ");
  };


  const getPaymentMethodBadge = (method: string) => {
    if (method === "click_to_market") {
      return (
        <span className={cx(METHOD_PILL, TONE_SOFT.blue)}>
          <CreditCard />
          Click
        </span>
      );
    }
    if (method === "cash") {
      return (
        <span className={cx(METHOD_PILL, TONE_SOFT.emerald)}>
          <Banknote />
          Naqd
        </span>
      );
    }
    if (method === "click") {
      return (
        <span className={cx(METHOD_PILL, TONE_SOFT.sky)}>
          <CreditCard />
          Click
        </span>
      );
    }
    return (
      <span className={cx(METHOD_PILL, TONE_SOFT.neutral)}>
        —
      </span>
    );
  };

  const hasActiveFilters =
    paymentFilter.operationType ||
    paymentFilter.sourceType ||
    paymentFilter.createdBy ||
    paymentFilter.cashboxType;

  return (
    <div>
      <LoadErrorBanner show={cashBoxError} onRetry={() => refetch()} />
      <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
        {/* Header */}
        <PageHeader
          icon={<Building2 />}
          title={t("payments") || "To'lovlar"}
          subtitle="Kassa va to'lovlarni boshqarish"
        />

        {/* 3 Main Cards — telefonda ustma-ust, planshet/kompyuterda 3 ustun */}
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-3 lg:gap-4">
          {/* Card 1 - Market Debt (To be paid) */}
          <div
            onClick={() => setShowMarket(true)}
            className={KPI_CARD}
          >
            <div className={KPI_GRID}>
              <div className="contents md:flex md:items-center md:justify-between">
                <IconTile icon={<Store />} tone="emerald" size="lg" className="max-md:size-10" />
                <ArrowUpRight className="order-last size-[18px] text-emerald-700 md:order-none dark:text-emerald-300" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5 md:gap-3 lg:gap-3.5">
                <p className={KPI_LABEL}>
                  {t("berilishiKerak")}
                </p>
                <p className={KPI_VALUE}>
                  <CountUp
                    end={cashBoxData?.data?.marketCashboxTotal || 0}
                    duration={1.5}
                    separator=" "
                    suffix=""
                  />{" "}
                  <span className={KPI_UNIT}>UZS</span>
                </p>
              </div>
            </div>
          </div>

          {/* Card 2 - Main Cashbox (sahifadagi yagona qahramon karta) */}
          <div
            onClick={() =>
              navigate("main-cashbox", {
                state: {
                  role: "pochta",
                },
              })
            }
            className="bp-hero cursor-pointer rounded-bp-card p-4 shadow-bp-brand transition hover:shadow-bp-hover lg:p-5"
          >
            <div className="flex flex-col gap-2.5 md:gap-3 lg:gap-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-white/15 lg:size-11">
                  <LineChart aria-hidden="true" className="size-5" />
                </div>
                <div className="text-[15px] font-bold lg:text-base">
                  Asosiy kassa
                </div>
              </div>
              <div className="flex flex-col gap-0.5 md:gap-3 lg:gap-3.5">
                <p className="m-0 text-[13px] text-white/80">
                  {t("kassadagiMiqdor")}
                </p>
                <p className="m-0 whitespace-nowrap text-[26px] font-bold leading-tight tracking-[-0.02em] tabular-nums md:text-[22px] lg:text-[28px]">
                  <CountUp
                    end={cashBoxData?.data?.mainCashboxTotal || 0}
                    duration={1.5}
                    separator=" "
                    suffix=""
                  />{" "}
                  <span className="text-xs font-medium text-white/80 lg:text-[13px]">UZS</span>
                </p>
              </div>
            </div>
          </div>

          {/* Card 3 - Courier Debt (To be received) */}
          <div
            onClick={() => setShowCurier(true)}
            className={KPI_CARD}
          >
            <div className={KPI_GRID}>
              <div className="contents md:flex md:items-center md:justify-between">
                <IconTile icon={<Truck />} tone="amber" size="lg" className="max-md:size-10" />
                <ArrowDownLeft className="order-last size-[18px] text-amber-700 md:order-none dark:text-amber-300" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5 md:gap-3 lg:gap-3.5">
                <p className={KPI_LABEL}>
                  {t("olinishiKerak")}
                </p>
                <p className={KPI_VALUE}>
                  <CountUp
                    end={cashBoxData?.data?.courierCashboxTotal || 0}
                    duration={1.5}
                    separator=" "
                    suffix=""
                  />{" "}
                  <span className={KPI_UNIT}>UZS</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Market Popup */}
        <Popup isShow={showMarket} onClose={hendlerClose} sheetOnPhone>
          <div className={PICK_SHEET}>
            <span aria-hidden="true" className={PICK_HANDLE} />
            <button
              onClick={hendlerClose}
              className={PICK_CLOSE}
            >
              <X size={18} />
            </button>

            <div className="mb-4 flex items-center gap-3 pr-14">
              <IconTile icon={<Store />} tone="emerald" />
              <h1 className="m-0 truncate text-[17px] font-bold tracking-[-0.01em] text-bp-text md:text-lg">
                {t("berilishiKerak")}
              </h1>
            </div>

            <div className={PICK_SEARCH}>
              <Search className="size-4 shrink-0 text-bp-faint" />
              <input
                defaultValue={search}
                onChange={handleSearchChange}
                type="text"
                placeholder={`${t("search")}...`}
                className={PICK_INPUT}
              />
            </div>

            <div className={PICK_LIST}>
              <div className="bg-bp-head px-3 py-2.5 sm:px-4">
                <div className={PICK_HEAD}>
                  <div className="w-8 sm:w-10">#</div>
                  <div className="flex-1 min-w-0">{t("marketName")}</div>
                  <div className="text-right flex-shrink-0">
                    {t("berilishiKerakSumma")}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto">
                {(data?.data?.data || [])
                  .slice()
                  .sort(
                    (a: any, b: any) =>
                      Number(b?.cashbox?.balance || 0) - Number(a?.cashbox?.balance || 0),
                  )
                  .map((item: any, inx: number) => (
                    <div
                      key={item?.id}
                      onClick={() => setSelect(item?.id)}
                      className={cx(PICK_ROW, item.id === select ? "bg-bp-row-sel" : "hover:bg-bp-row-hover")}
                    >
                      <div className="w-8 text-sm font-semibold text-bp-brand-ink tabular-nums sm:w-10">
                        {inx + 1}
                      </div>
                      <div className="flex-1 min-w-0 truncate text-sm font-semibold text-bp-text">
                        {item?.name}
                      </div>
                      <div className="ml-2 shrink-0 whitespace-nowrap text-right text-sm font-semibold text-bp-text tabular-nums">
                        {item?.cashbox?.balance?.toLocaleString()}{" "}
                        <span className="text-xs font-medium text-bp-muted">UZS</span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            <div className="flex justify-end mt-4">
              <Button
                variant="primary"
                disabled={!select}
                onClick={handleNavigate}
                className="max-md:h-12 max-md:w-full max-md:text-[15px]"
              >
                {t("tanlash")}
              </Button>
            </div>
          </div>
        </Popup>

        {/* Courier Popup */}
        <Popup isShow={showCurier} onClose={hendlerClose} sheetOnPhone>
          <div className={PICK_SHEET}>
            <span aria-hidden="true" className={PICK_HANDLE} />
            <button
              onClick={() => hendlerClose()}
              className={PICK_CLOSE}
            >
              <X size={18} />
            </button>

            <div className="mb-4 flex items-center gap-3 pr-14">
              <IconTile icon={<Truck />} tone="amber" />
              <h1 className="m-0 truncate text-[17px] font-bold tracking-[-0.01em] text-bp-text md:text-lg">
                {t("olinishiKerak")}
              </h1>
            </div>

            <div className={PICK_SEARCH}>
              <Search className="size-4 shrink-0 text-bp-faint" />
              <input
                defaultValue={search}
                onChange={handleSearchChange}
                type="text"
                placeholder={`${t("search")}...`}
                className={PICK_INPUT}
              />
            </div>

            <div className={PICK_LIST}>
              <div className="bg-bp-head px-3 py-2.5 sm:px-4">
                <div className={PICK_HEAD}>
                  <div className="w-8 sm:w-10">#</div>
                  <div className="flex-1 min-w-0">{t("courierName")}</div>
                  <div className="hidden sm:block w-[120px] text-center">{t("region")}</div>
                  <div className="text-right flex-shrink-0">
                    {t("olinishiKerakSumma")}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto">
                {(courierData?.data || [])
                  .slice()
                  .sort(
                    (a: any, b: any) =>
                      Number(b?.cashbox?.balance || 0) - Number(a?.cashbox?.balance || 0),
                  )
                  .map((item: any, inx: number) => (
                    <div
                      key={item?.id}
                      onClick={() => setSelect(item?.id)}
                      className={cx(PICK_ROW, item.id === select ? "bg-bp-row-sel" : "hover:bg-bp-row-hover")}
                    >
                      <div className="w-8 text-sm font-semibold text-bp-brand-ink tabular-nums sm:w-10">
                        {inx + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="m-0 truncate text-sm font-semibold text-bp-text">
                          {item?.name}
                        </p>
                        <p className="m-0 truncate text-xs text-bp-muted sm:hidden">
                          {item?.region?.name}
                        </p>
                      </div>
                      <div className="hidden sm:block w-[120px] truncate text-center text-sm text-bp-muted">
                        {item?.region?.name}
                      </div>
                      <div className="ml-2 shrink-0 whitespace-nowrap text-right text-sm font-semibold text-bp-text tabular-nums">
                        {item?.cashbox?.balance?.toLocaleString()}{" "}
                        <span className="text-xs font-medium text-bp-muted">UZS</span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            <div className="flex justify-end mt-4">
              <Button
                variant="primary"
                disabled={!select}
                onClick={handleNavigate}
                className="max-md:h-12 max-md:w-full max-md:text-[15px]"
              >
                {t("tanlash")}
              </Button>
            </div>
          </div>
        </Popup>

        {/* Filters Section */}
        <Card className="relative z-[2]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bp-border px-4 py-3.5 md:px-5 md:py-4">
            <h2 className="m-0 flex items-center gap-3 text-base font-bold tracking-[-0.01em] text-bp-text">
              <IconTile icon={<SlidersHorizontal />} />
              {t("filter")}
            </h2>
            {hasActiveFilters && (
              <Button
                variant="danger"
                onClick={() => setPaymentFilter(initialState)}
                className="max-md:h-11 md:h-9"
              >
                <X />
                {t("tozalash")}
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 px-4 py-4 sm:grid-cols-2 md:gap-3 md:px-5 md:pb-[18px] lg:grid-cols-4">
            {/* Operation Type Dropdown */}
            <div className="relative" ref={operationDropdownRef}>
              <label className={cx(DD_LABEL, paymentFilter.operationType ? "text-bp-brand-ink" : "text-bp-muted")}>
                {t("operationType")}
              </label>
              <button
                type="button"
                onClick={() => setOperationDropdownOpen(!operationDropdownOpen)}
                className={cx(DD_BTN, (paymentFilter.operationType || operationDropdownOpen) && DD_ON)}
              >
                <span
                  className={cx("truncate", paymentFilter.operationType ? "text-bp-text" : "text-bp-faint")}
                >
                  {paymentFilter.operationType
                    ? operationOptions.find(
                        (o) => o.value === paymentFilter.operationType
                      )?.label
                    : "Tanlang"}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-bp-faint transition-transform ${operationDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>
              {operationDropdownOpen && (
                <div className={DD_MENU}>
                  <div
                    onClick={() => {
                      handleChange("operationType", null);
                      setOperationDropdownOpen(false);
                    }}
                    className={cx(DD_OPT, !paymentFilter.operationType ? DD_OPT_ON : DD_OPT_OFF)}
                  >
                    Barchasi
                  </div>
                  {operationOptions.map((option) => (
                    <div
                      key={option.value}
                      onClick={() => {
                        handleChange("operationType", option.value);
                        setOperationDropdownOpen(false);
                      }}
                      className={cx(DD_OPT, paymentFilter.operationType === option.value ? DD_OPT_ON : DD_OPT_OFF)}
                    >
                      {option.value === "income" ? (
                        <TrendingUp className="size-4 shrink-0 text-bp-ok" />
                      ) : (
                        <TrendingDown className="size-4 shrink-0 text-bp-bad" />
                      )}
                      {option.label}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Source Type Dropdown */}
            <div className="relative" ref={sourceDropdownRef}>
              <label className={cx(DD_LABEL, paymentFilter.sourceType ? "text-bp-brand-ink" : "text-bp-muted")}>
                {t("sourceType")}
              </label>
              <button
                type="button"
                onClick={() => setSourceDropdownOpen(!sourceDropdownOpen)}
                className={cx(DD_BTN, (paymentFilter.sourceType || sourceDropdownOpen) && DD_ON)}
              >
                <span
                  className={cx("truncate", paymentFilter.sourceType ? "text-bp-text" : "text-bp-faint")}
                >
                  {paymentFilter.sourceType
                    ? sourceOptions.find(
                        (o) => o.value === paymentFilter.sourceType
                      )?.label
                    : "Tanlang"}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-bp-faint transition-transform ${sourceDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>
              {sourceDropdownOpen && (
                <div className={DD_MENU}>
                  <div
                    onClick={() => {
                      handleChange("sourceType", null);
                      setSourceDropdownOpen(false);
                    }}
                    className={cx(DD_OPT, !paymentFilter.sourceType ? DD_OPT_ON : DD_OPT_OFF)}
                  >
                    Barchasi
                  </div>
                  {sourceOptions.map((option) => (
                    <div
                      key={option.value}
                      onClick={() => {
                        handleChange("sourceType", option.value);
                        setSourceDropdownOpen(false);
                      }}
                      className={cx(DD_OPT, paymentFilter.sourceType === option.value ? DD_OPT_ON : DD_OPT_OFF)}
                    >
                      {option.label}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Creator Dropdown */}
            <div className="relative" ref={creatorDropdownRef}>
              <label className={cx(DD_LABEL, paymentFilter.createdBy ? "text-bp-brand-ink" : "text-bp-muted")}>
                {t("createdBy")}
              </label>
              <button
                type="button"
                onClick={() => setCreatorDropdownOpen(!creatorDropdownOpen)}
                className={cx(DD_BTN, (paymentFilter.createdBy || creatorDropdownOpen) && DD_ON)}
              >
                <span
                  className={cx("truncate", paymentFilter.createdBy ? "text-bp-text" : "text-bp-faint")}
                >
                  {paymentFilter.createdBy
                    ? createdByOptions?.find(
                        (o: any) => o.value === paymentFilter.createdBy
                      )?.label
                    : "Tanlang"}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-bp-faint transition-transform ${creatorDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>
              {creatorDropdownOpen && (
                <div className={DD_MENU}>
                  <div
                    onClick={() => {
                      handleChange("createdBy", null);
                      setCreatorDropdownOpen(false);
                    }}
                    className={cx(DD_OPT, !paymentFilter.createdBy ? DD_OPT_ON : DD_OPT_OFF)}
                  >
                    Barchasi
                  </div>
                  {createdByOptions?.map((option: any) => (
                    <div
                      key={option.value}
                      onClick={() => {
                        handleChange("createdBy", option.value);
                        setCreatorDropdownOpen(false);
                      }}
                      className={cx(DD_OPT, paymentFilter.createdBy === option.value ? DD_OPT_ON : DD_OPT_OFF)}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <User className="size-4 shrink-0 text-bp-faint" />
                        <div className="min-w-0">
                          <p className="m-0 truncate">{option.label}</p>
                          <p className="m-0 text-xs font-normal text-bp-muted">{option.role}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Cashbox Type Dropdown */}
            <div className="relative" ref={cashboxDropdownRef}>
              <label className={cx(DD_LABEL, paymentFilter.cashboxType ? "text-bp-brand-ink" : "text-bp-muted")}>
                {t("cashboxtype")}
              </label>
              <button
                type="button"
                onClick={() => setCashboxDropdownOpen(!cashboxDropdownOpen)}
                className={cx(DD_BTN, (paymentFilter.cashboxType || cashboxDropdownOpen) && DD_ON)}
              >
                <span
                  className={cx("truncate", paymentFilter.cashboxType ? "text-bp-text" : "text-bp-faint")}
                >
                  {paymentFilter.cashboxType
                    ? cashboxOptions.find(
                        (o) => o.value === paymentFilter.cashboxType
                      )?.label
                    : "Tanlang"}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-bp-faint transition-transform ${cashboxDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>
              {cashboxDropdownOpen && (
                <div className={DD_MENU}>
                  <div
                    onClick={() => {
                      handleChange("cashboxType", null);
                      setCashboxDropdownOpen(false);
                    }}
                    className={cx(DD_OPT, !paymentFilter.cashboxType ? DD_OPT_ON : DD_OPT_OFF)}
                  >
                    Barchasi
                  </div>
                  {cashboxOptions.map((option) => (
                    <div
                      key={option.value}
                      onClick={() => {
                        handleChange("cashboxType", option.value);
                        setCashboxDropdownOpen(false);
                      }}
                      className={cx(DD_OPT, paymentFilter.cashboxType === option.value ? DD_OPT_ON : DD_OPT_OFF)}
                    >
                      {option.value === "market" ? (
                        <Store className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      ) : option.value === "courier" ? (
                        <Truck className="size-4 shrink-0 text-amber-700 dark:text-amber-300" />
                      ) : (
                        <Building2 className="size-4 shrink-0 text-bp-brand-ink" />
                      )}
                      {option.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* History Table */}
        <Card className="overflow-hidden">
          <CardHeader
            icon={<Clock />}
            title={t("history")}
            className="max-md:px-4 max-md:py-3.5"
          />

          {/* Desktop Table (planshetda 4 ustun) */}
          <div className={cx("hidden md:block", TABLE.wrap)}>
            <table className={cx(TABLE.table, "lg:min-w-[860px]")}>
              <thead>
                <tr className={cx(TABLE.headRow, MD_ROW)}>
                  <th className={cx(TABLE.th, "w-14", LG_ONLY)}>
                    #
                  </th>
                  <th className={cx(TABLE.th, MD_TH)}>
                    {t("createdBy")}
                  </th>
                  <th className={cx(TABLE.th, MD_TH)}>
                    {t("cashboxtype")}
                  </th>
                  <th className={cx(TABLE.th, MD_TH)}>
                    {t("operationType")}
                  </th>
                  <th className={cx(TABLE.th, "text-right", MD_TH)}>
                    {t("amount")}
                  </th>
                  <th className={cx(TABLE.th, LG_ONLY)}>
                    {t("paymentDate")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {cashBoxData?.data?.allCashboxHistories?.map(
                  (item: any, inx: number) => (
                    <tr
                      key={item.id}
                      onClick={() => handleHistoryPopup(item.id)}
                      className={cx(TABLE.row, "cursor-pointer", MD_ROW)}
                    >
                      <td className={cx(TABLE.td, LG_ONLY)}>
                        <span className="text-sm text-bp-faint tabular-nums">
                          {(page - 1) * limit + inx + 1}
                        </span>
                      </td>
                      <td className={cx(TABLE.td, MD_TD)}>
                        <div className="flex items-center gap-2.5">
                          <IconTile icon={<User />} size="sm" className="rounded-full!" />
                          <div className="min-w-0">
                            <p className="m-0 whitespace-nowrap text-sm font-semibold text-bp-text">
                              {item?.createdByUser?.name}
                            </p>
                            <p
                              className={`m-0 text-xs ${
                                item?.createdByUser?.role === "superadmin"
                                  ? "text-red-600 dark:text-red-300"
                                  : item?.createdByUser?.role === "admin"
                                    ? "text-bp-brand-ink"
                                    : "text-bp-muted"
                              }`}
                            >
                              {item?.createdByUser?.role}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className={cx(TABLE.td, MD_TD)}>
                        <div className="flex flex-col items-start gap-1 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2">
                          <span className="text-[13px] text-bp-text lg:text-sm">
                            {sourceTypeLabel(item?.source_type)}
                          </span>
                          {item?.payment_method && (
                            getPaymentMethodBadge(item?.payment_method)
                          )}
                        </div>
                      </td>
                      <td className={cx(TABLE.td, MD_TD)}>
                        <span
                          className={cx(OP_PILL, item?.operation_type === "income" ? OK_SOFT : BAD_SOFT)}
                        >
                          {t(item?.operation_type)}
                        </span>
                      </td>
                      <td className={cx(TABLE.td, TABLE.num, MD_TD)}>
                        <span
                          className={cx("font-bold", item?.operation_type === "income" ? "text-bp-ok" : "text-bp-bad")}
                        >
                          {item?.operation_type === "income" ? "+" : "-"}
                          {Number(item?.amount || 0).toLocaleString("uz-UZ")}{" "}
                          <span className="text-xs font-medium">UZS</span>
                        </span>
                        {/* Planshet: to'lov kuni miqdor ostida (ustuni yashirin) */}
                        <span className="block text-xs text-bp-muted lg:hidden">
                          {formatDate(item?.created_at)}
                        </span>
                      </td>
                      <td className={cx(TABLE.td, LG_ONLY)}>
                        <div className="flex items-center gap-1.5 whitespace-nowrap text-sm text-bp-muted tabular-nums">
                          <Calendar className="size-3.5 shrink-0 text-bp-faint" />
                          {formatDate(item?.created_at)}
                        </div>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="divide-y divide-bp-border md:hidden">
            {cashBoxData?.data?.allCashboxHistories?.map(
              (item: any, _inx: number) => (
                <div
                  key={item.id}
                  onClick={() => handleHistoryPopup(item.id)}
                  className="cursor-pointer px-4 py-3 transition-colors hover:bg-bp-row-hover active:bg-bp-row-sel"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={cx("flex size-9 shrink-0 items-center justify-center rounded-full [&_svg]:size-[18px]", item?.operation_type === "income" ? OK_SOFT : BAD_SOFT)}
                      >
                        {item?.operation_type === "income" ? (
                          <LineChart aria-hidden="true" />
                        ) : (
                          <TrendingDown />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <p className="m-0 truncate text-sm font-semibold text-bp-text">
                          {item?.createdByUser?.name}
                        </p>
                        <p className="m-0 text-xs text-bp-muted">
                          {item?.createdByUser?.role}
                        </p>
                        <div className="flex items-center gap-1.5">
                          {getPaymentMethodBadge(item?.payment_method)}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                      <p
                        className={cx("m-0 whitespace-nowrap text-[15px] font-bold tabular-nums", item?.operation_type === "income" ? "text-bp-ok" : "text-bp-bad")}
                      >
                        {item?.operation_type === "income" ? "+" : "-"}
                        {Number(item?.amount || 0).toLocaleString("uz-UZ")}
                      </p>
                      <p className="m-0 text-xs font-medium text-bp-muted">UZS</p>
                      <p className="m-0 flex items-center justify-end gap-1 text-xs text-bp-muted tabular-nums">
                        <Clock className="size-3 shrink-0 text-bp-faint" />
                        {formatDate(item?.created_at)}
                      </p>
                    </div>
                  </div>
                </div>
              )
            )}
          </div>

          {/* Pagination */}
          {total > 0 && (
            <div className="flex flex-col items-center gap-2.5 border-t border-bp-border px-3 py-3.5 sm:flex-row sm:justify-center md:px-5">
              <span className="text-sm text-bp-muted tabular-nums sm:hidden">
                Jami: <b className="text-bp-text">{total}</b> ta
              </span>
              <Pagination
                showSizeChanger
                current={page}
                total={total}
                pageSize={limit}
                onChange={onChange}
                size="small"
                responsive
                className={PAGINATION_CLS}
                showTotal={(total) => (
                  <span className="hidden text-sm text-bp-muted tabular-nums sm:inline">
                    Jami: <b className="text-bp-text">{total}</b> ta
                  </span>
                )}
              />
            </div>
          )}
        </Card>
      </div>

      {showHistory && (
        <HistoryPopup id={select} onClose={() => setShowHistory(false)} />
      )}
    </div>
  );
};

export default React.memo(Payments);
