import { Pagination, type PaginationProps } from "antd";
import { Store, Search, ArrowRight, Phone, CheckCircle2, Loader2, User, ShoppingCart, ListChecks, Inbox } from "../../../../../shared/ui/icons";
import {
  Button,
  Card,
  FIELD,
  IconTile,
  PageHeader,
  cx,
} from "../../../../../shared/ui/bp";
import { memo, useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useMarket } from "../../../../../shared/api/hooks/useMarket/useMarket";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import { debounce } from "../../../../../shared/helpers/DebounceFunc";
import { useTranslation } from "react-i18next";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { useParamsHook } from "../../../../../shared/hooks/useParams";
import { buildAdminPath } from "../../../../../shared/const";
import OrderModeModal from "./order-mode-modal";

interface OrderMode {
  marketId: string;
  marketName?: string;
  onAi: () => void;
  onManual: () => void;
  onClose: () => void;
}

const ChooseMarket = () => {
  const { t } = useTranslation("createOrder");
  const { getMarkets } = useMarket();
  const [searchMarket, setSearchMarket] = useState<string>("");
  const [selectedMarket, setSelectedMarket] = useState<any>(null);
  const [mode, setMode] = useState<OrderMode | null>(null);

  const { getParam, setParam, removeParam } = useParamsHook();
  const page = Number(getParam("page") || 1);
  const limit = Number(getParam("limit") || 10);

  const roleState = useSelector((state: RootState) => state.roleSlice);
  const isAdmin =
    roleState.role === "admin" ||
    roleState.role === "superadmin" ||
    roleState.role === "registrator";

  // Marketlar ro'yxatini faqat admin/registrator oladi (market/operator o'ziniki)
  const { data, isLoading } = getMarkets(isAdmin, {
    search: searchMarket || undefined,
    page,
    limit,
  });
  const markets = Array.isArray(data?.data?.data) ? data?.data?.data : [];
  const total = data?.data?.total || 0;

  const onChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    if (newPage === 1) {
      removeParam("page");
    } else {
      setParam("page", newPage);
    }
    if (newLimit === 10) {
      removeParam("limit");
    } else {
      setParam("limit", newLimit);
    }
  };

  const debouncedSearch = useMemo(
    () =>
      debounce((value: string) => {
        setSearchMarket(value);
      }, 500),
    []
  );

  const navigate = useNavigate();
  const { handleWarning } = useApiNotification();
  const user = useSelector((state: RootState) => state.roleSlice);
  const role = user.role;

  // Market/operator uchun market avtomatik — to'g'ridan o'tish o'rniga
  // AI/qo'lda tanlov modalini ochamiz.
  useEffect(() => {
    const goManual = (mid: string) => () => {
      localStorage.setItem("marketId", mid);
      navigate(buildAdminPath("orders/customer-info"));
    };
    const goAi = (mid: string, name?: string) => () => {
      localStorage.setItem("aiMarket", JSON.stringify({ id: mid, name }));
      navigate(buildAdminPath("orders/ai-create"));
    };
    if (role === "market" && user.id) {
      const mid = user.id;
      setMode({
        marketId: mid,
        marketName: user.name || undefined,
        onAi: goAi(mid, user.name || undefined),
        onManual: goManual(mid),
        onClose: () => navigate(buildAdminPath("orders")),
      });
    } else if (role === "operator" && user.market_id) {
      const mid = user.market_id;
      // Operator uchun user.name — shaxsiy ism, market nomi EMAS — ko'rsatilmaydi.
      setMode({
        marketId: mid,
        marketName: undefined,
        onAi: goAi(mid, undefined),
        onManual: goManual(mid),
        onClose: () => navigate(buildAdminPath("orders")),
      });
    }
  }, [role, user, navigate]);

  // Admin/registrator: market tanlangach tanlov modalini ochamiz
  const onClick = () => {
    if (!selectedMarket) {
      handleWarning(
        "Market tanlanmagan!",
        "Iltimos, davom etishdan oldin marketni tanlang"
      );
      return;
    }
    setMode({
      marketId: selectedMarket.id,
      marketName: selectedMarket.name,
      onAi: () => {
        localStorage.setItem(
          "aiMarket",
          JSON.stringify({ id: selectedMarket.id, name: selectedMarket.name })
        );
        navigate(buildAdminPath("orders/ai-create"));
      },
      onManual: () => {
        localStorage.setItem("market", JSON.stringify(selectedMarket));
        navigate(buildAdminPath("orders/customer-info"));
      },
      onClose: () => setMode(null),
    });
  };

  // Market/operator: admin market-tanlash grid'i kerak emas — faqat tanlov
  // modali (yoki market biriktirilmagan bo'lsa xabar / yuklanish).
  if (!isAdmin) {
    if (mode) return <OrderModeModal {...mode} />;
    if (
      (role === "operator" && !user.market_id) ||
      (role === "market" && !user.id)
    ) {
      return (
        <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4 text-center text-bp-muted">
          Sizga market biriktirilmagan. Administrator bilan bog'laning.
        </div>
      );
    }
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center">
        <Loader2 className="size-8 animate-spin text-bp-brand" />
      </div>
    );
  }

  return (
    <div className="px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6">
      {mode && <OrderModeModal {...mode} />}
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-4 md:gap-5">
        {/* Page Header */}
        <PageHeader
          icon={<ListChecks />}
          title={t("process")}
          subtitle="Buyurtma yaratish uchun qadamlarni bajaring"
        />

        <div className="flex flex-col gap-4 md:gap-5 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          {/* Steps Sidebar */}
          <div className="min-w-0 lg:sticky lg:top-6">
            <Card className="px-5 pt-5">
              {/* Step 1 - Current */}
              <div className="flex gap-3.5">
                <div className="flex w-10 shrink-0 flex-col items-center">
                  <div className="bp-primary flex size-10 items-center justify-center rounded-[10px] ring-4 ring-bp-brand-soft">
                    <Store className="size-5" />
                  </div>
                  <div className="my-2 w-0.5 flex-[1_0_28px] rounded-sm bg-bp-border"></div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-[22px] items-center rounded-full bg-bp-brand-soft px-2 text-xs font-semibold text-bp-brand-ink">
                      1-qadam
                    </span>
                    <span className="text-xs font-semibold text-bp-brand-ink">
                      Hozirgi
                    </span>
                  </div>
                  <h3 className="m-0 text-sm font-semibold text-bp-text">
                    {t("step.one.title")}
                  </h3>
                  <p className="m-0 text-xs text-bp-muted">
                    {t("step.one.description")}
                  </p>

                  {/* Selected Market Preview */}
                  {selectedMarket && (
                    <div className="mt-2 rounded-bp-in border border-bp-focus bg-bp-brand-soft px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="bp-primary flex size-8 shrink-0 items-center justify-center rounded-[10px]">
                          <Store className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="m-0 truncate text-[13px] font-semibold capitalize text-bp-text">
                            {selectedMarket.name}
                          </p>
                          <p className="m-0 text-xs text-bp-muted bp-num">
                            {selectedMarket.phone_number}
                          </p>
                        </div>
                        <CheckCircle2 className="size-[18px] shrink-0 text-bp-brand-ink" />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Step 2 - Pending */}
              <div className="flex gap-3.5">
                <div className="flex w-10 shrink-0 flex-col items-center">
                  <div className="flex size-10 items-center justify-center rounded-[10px] border border-bp-border bg-bp-sub text-bp-faint">
                    <User className="size-5" />
                  </div>
                  <div className="my-2 w-0.5 flex-[1_0_28px] rounded-sm bg-bp-border"></div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-[22px] items-center rounded-full bg-bp-sub px-2 text-xs font-semibold text-bp-faint">
                      2-qadam
                    </span>
                  </div>
                  <h3 className="m-0 text-sm font-medium text-bp-faint">
                    {t("step.two.title")}
                  </h3>
                  <p className="m-0 text-xs text-bp-muted">
                    {t("step.two.description")}
                  </p>
                </div>
              </div>

              {/* Step 3 - Pending */}
              <div className="flex gap-3.5">
                <div className="flex w-10 shrink-0 flex-col items-center">
                  <div className="flex size-10 items-center justify-center rounded-[10px] border border-bp-border bg-bp-sub text-bp-faint">
                    <ShoppingCart className="size-5" />
                  </div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-[22px] items-center rounded-full bg-bp-sub px-2 text-xs font-semibold text-bp-faint">
                      3-qadam
                    </span>
                  </div>
                  <h3 className="m-0 text-sm font-medium text-bp-faint">
                    {t("step.three.title")}
                  </h3>
                  <p className="m-0 text-xs text-bp-muted">
                    {t("step.three.description")}
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Main Content */}
          <div className="flex min-w-0 flex-col gap-4">
            {/* Market Selection Card */}
            <Card>
              {/* Header */}
              <div className="border-b border-bp-border px-4 py-4 md:px-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <IconTile icon={<Store />} />
                    <div className="min-w-0">
                      <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                        {t("chooseMarket")}
                      </h2>
                      <p className="m-0 text-xs text-bp-muted">
                        Jami: {total} ta market
                      </p>
                    </div>
                  </div>

                  {/* Search */}
                  <div className="relative w-full md:w-[280px]">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
                    <input
                      type="text"
                      onChange={(e) => debouncedSearch(e.target.value)}
                      placeholder="Market qidirish..."
                      className={cx(FIELD, "w-full pl-10 max-md:h-12 max-md:text-base")}
                    />
                  </div>
                </div>
              </div>

              {/* Markets Grid */}
              <div className="p-4 md:p-5">
                {isLoading ? (
                  <div
                    aria-busy="true"
                    aria-label="Yuklanmoqda"
                    className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 lg:grid-cols-3"
                  >
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 p-3.5"
                      >
                        <span className="size-[38px] shrink-0 animate-pulse rounded-[10px] bg-bp-skel" />
                        <span className="flex flex-1 flex-col gap-2">
                          <span className="h-3 w-[70%] animate-pulse rounded-md bg-bp-skel" />
                          <span className="h-2.5 w-1/2 animate-pulse rounded-md bg-bp-skel" />
                        </span>
                      </div>
                    ))}
                  </div>
                ) : markets.length === 0 ? (
                  <div className="flex flex-col items-center gap-2.5 py-10 text-bp-muted">
                    <span className="flex size-14 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
                      <Inbox className="size-6" />
                    </span>
                    <span>Market topilmadi</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 lg:grid-cols-3">
                    {markets.map((market: any) => {
                      const isSelected = selectedMarket?.id === market.id;
                      return (
                        <button
                          key={market.id}
                          onClick={() =>
                            isSelected
                              ? setSelectedMarket(null)
                              : setSelectedMarket(market)
                          }
                          className={`bp-focus relative flex cursor-pointer items-center gap-3 rounded-bp-in p-3.5 text-left text-bp-text transition-colors ${
                            isSelected
                              ? "border-[1.5px] border-bp-focus bg-bp-brand-soft shadow-bp-ring"
                              : "border border-bp-border bg-bp-card-2 hover:border-bp-line-hover"
                          }`}
                        >
                          <div
                            className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] ${
                              isSelected
                                ? "bp-primary"
                                : "bg-bp-sub text-bp-muted"
                            } transition-colors`}
                          >
                            <Store className="size-[18px]" />
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <h3
                              className={`m-0 truncate text-sm font-semibold capitalize ${
                                isSelected
                                  ? "text-bp-brand-ink"
                                  : "text-bp-text"
                              }`}
                            >
                              {market.name}
                            </h3>
                            <div className="flex items-center gap-1.5">
                              <Phone className="size-[13px] text-bp-faint" />
                              <span className="text-xs text-bp-muted bp-num">
                                {market.phone_number}
                              </span>
                            </div>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="size-5 shrink-0 text-bp-brand-ink" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Pagination */}
                {total > limit && (
                  <div className="mt-4 flex justify-center border-t border-bp-border pt-4">
                    <Pagination
                      showSizeChanger
                      current={page}
                      total={total}
                      pageSize={limit}
                      onChange={onChange}
                      className="bp-num [&_.ant-pagination-item-active]:bg-bp-primary! [&_.ant-pagination-item-active]:border-bp-primary! [&_.ant-pagination-item-active_a]:text-white!"
                    />
                  </div>
                )}
              </div>
            </Card>

            {/* Next Button */}
            <div className="flex justify-end">
              <Button
                variant="primary"
                onClick={onClick}
                disabled={!selectedMarket}
                className="max-md:h-12 max-md:w-full md:h-11 md:px-[22px]"
              >
                {t("next")}
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(ChooseMarket);
