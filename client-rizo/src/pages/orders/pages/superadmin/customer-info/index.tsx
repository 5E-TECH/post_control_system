import {
  ArrowRight,
  ArrowLeft,
  Check,
  Store,
  User,
  ShoppingCart,
  Loader2,
  Phone,
  Package,
  Clock,
  Eye,
  AlertCircle,
  MapPin,
  Home,
  Building2,
  ListChecks,
} from "../../../../../shared/ui/icons";
import {
  Button,
  Card,
  PageHeader,
  Pill,
  TONE_SOFT,
  cx,
} from "../../../../../shared/ui/bp";
import { memo, useCallback } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import { useUser } from "../../../../../shared/api/hooks/useRegister";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";
import CustomerInfo from "../../../components/customer-info";
import { useTranslation } from "react-i18next";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { buildAdminPath } from "../../../../../shared/const";
import dayjs from "dayjs";

const CustomerInfoOrder = () => {
  const { t } = useTranslation("createOrder");
  const { pathname } = useLocation();

  if (
    pathname.startsWith(buildAdminPath("orders/confirm", { absolute: true }))
  ) {
    return <Outlet />;
  }

  const customerData = useSelector(
    (state: RootState) => state.setCustomerData.customerData
  );
  const user = useSelector((state: RootState) => state.roleSlice);

  const marketdata = useSelector(
    (state: RootState) => state.authSlice.marketData
  );

  const market = JSON.parse(localStorage.getItem("market") ?? "null");
  // Operator va market uchun market_id reduxdan yoki marketId localStorage dan olinadi
  const market_id = market?.id || user.market_id || (user.role === "market" ? user.id : null) || localStorage.getItem("marketId");
  const { createUser } = useUser("customer");
  const navigate = useNavigate();

  // Marketning yangi buyurtmalarini olish
  const { getMarketNewOrders } = useOrder();
  const { data: newOrdersData, isLoading: newOrdersLoading } = getMarketNewOrders(market_id, !!market_id);
  const marketNewOrders = newOrdersData?.data?.data || [];

  // Format date helper
  const formatDate = (date: string | Date | number) => {
    if (!date) return "-";
    const timestamp = typeof date === "string" ? Number(date) : date;
    if (isNaN(timestamp as number)) {
      const d = dayjs(date);
      return d.isValid() ? d.format("DD.MM.YYYY HH:mm") : "-";
    }
    const d = dayjs(timestamp);
    return d.isValid() ? d.format("DD.MM.YYYY HH:mm") : "-";
  };

  // Format phone number helper (998901234567 -> +998 90 123 45 67)
  const formatPhone = (phone: string | undefined) => {
    if (!phone) return "-";
    const cleaned = phone.replace(/\D/g, "");
    if (cleaned.length === 12 && cleaned.startsWith("998")) {
      return `+${cleaned.slice(0, 3)} ${cleaned.slice(3, 5)} ${cleaned.slice(5, 8)} ${cleaned.slice(8, 10)} ${cleaned.slice(10, 12)}`;
    }
    if (cleaned.length === 9) {
      return `+998 ${cleaned.slice(0, 2)} ${cleaned.slice(2, 5)} ${cleaned.slice(5, 7)} ${cleaned.slice(7, 9)}`;
    }
    return phone;
  };

  const handleViewOrder = (orderId: string) => {
    navigate(buildAdminPath(`orders/order-detail/${orderId}`));
  };

  const { handleApiError, handleWarning } = useApiNotification();

  const handleClick = () => {
    if (
      !customerData?.phone_number ||
      !customerData?.district_id
    ) {
      handleWarning(
        "Foydalanuvchi malumotlari to'liq emas",
        "Iltimos telefon raqam va tumanni to'ldiring"
      );
      return;
    }

    const customer = {
      phone_number: customerData?.phone_number.replace(/\D/g, "").replace(/^(\d)/, "+$1"),
      district_id: customerData?.district_id,
      name: customerData?.name?.trim() || "Mijoz",
      address: customerData.address,
      market_id,
      extra_number: customerData.extra_number ? customerData.extra_number.replace(/\D/g, "").replace(/^(\d)/, "+$1") : "",
    };
    createUser.mutate(customer, {
      onSuccess: (res) => {
        localStorage.setItem("customer", JSON.stringify(res?.data?.data));
        navigate(buildAdminPath("orders/confirm"));
      },
      onError: (err: any) =>
        handleApiError(err, "Foydalanuvchi yaratishda xatolik yuz berdi"),
    });
  };

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !(e.target as HTMLElement).closest(".ant-select")) {
      e.preventDefault();
      handleClick();
    }
  }, [customerData, market_id]);

  const handleBack = () => {
    // Operator va market uchun buyurtmalar ro'yxatiga qaytish (market tanlash bosqichi yo'q)
    if (user.role === "operator" || user.role === "market") {
      navigate(buildAdminPath("orders"));
    } else {
      navigate(buildAdminPath("orders/choose-market"));
    }
  };

  const marketName = (user.role === "market" || user.role === "operator") ? (marketdata?.name || user.name) : market?.name;
  const marketPhone =
    (user.role === "market" || user.role === "operator") ? (marketdata?.phone_number || "") : market?.phone_number;

  return (
    <div className="px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6">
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
              {/* Step 1 - Completed (faqat admin/registrator/superadmin uchun) */}
              {user.role !== "market" && user.role !== "operator" && (
              <div className="flex gap-3.5">
                <div className="flex w-10 shrink-0 flex-col items-center">
                  <div className={cx("flex size-10 items-center justify-center rounded-[10px]", TONE_SOFT.green)}>
                    <Check className="size-5" />
                  </div>
                  <div className="my-2 w-0.5 flex-[1_0_28px] rounded-sm bg-green-700 dark:bg-green-300"></div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-[22px] items-center rounded-full bg-bp-ok-soft px-2 text-xs font-semibold text-bp-ok">
                      1-qadam
                    </span>
                    <Check className="size-4 text-bp-ok" />
                  </div>
                  <h3 className="m-0 text-sm font-semibold text-bp-text">
                    Market tanlandi
                  </h3>
                  <div className="mt-2 rounded-bp-in border border-transparent bg-bp-sub px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.green)}>
                        <Store className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="m-0 truncate text-[13px] font-semibold capitalize text-bp-text">
                          {marketName}
                        </p>
                        <p className="m-0 text-xs text-bp-muted bp-num">
                          {marketPhone}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              )}

              {/* Step 2 - Current (operator/market uchun 1-qadam) */}
              <div className="flex gap-3.5">
                <div className="flex w-10 shrink-0 flex-col items-center">
                  <div className="bp-primary flex size-10 items-center justify-center rounded-[10px] ring-4 ring-bp-brand-soft">
                    <User className="size-5" />
                  </div>
                  <div className="my-2 w-0.5 flex-[1_0_28px] rounded-sm bg-bp-border"></div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-[22px] items-center rounded-full bg-bp-brand-soft px-2 text-xs font-semibold text-bp-brand-ink">
                      {(user.role === "market" || user.role === "operator") ? "1-qadam" : "2-qadam"}
                    </span>
                    <span className="text-xs font-semibold text-bp-brand-ink">
                      Hozirgi
                    </span>
                  </div>
                  <h3 className="m-0 text-sm font-semibold text-bp-text">
                    {t("step.two.title")}
                  </h3>
                  <p className="m-0 text-xs text-bp-muted">
                    {t("step.two.description")}
                  </p>

                  {/* Customer Preview */}
                  {customerData?.name && customerData?.phone_number && (
                    <div className="mt-2 rounded-bp-in border border-bp-focus bg-bp-brand-soft px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="bp-primary flex size-8 shrink-0 items-center justify-center rounded-[10px]">
                          <User className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="m-0 truncate text-[13px] font-semibold text-bp-text">
                            {customerData.name}
                          </p>
                          <p className="m-0 flex items-center gap-1 text-xs text-bp-muted bp-num">
                            <Phone className="size-3" />
                            {customerData.phone_number}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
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
                      {(user.role === "market" || user.role === "operator") ? "2-qadam" : "3-qadam"}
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
          <div className="flex min-w-0 flex-col gap-4 md:gap-5" onKeyDown={handleKeyDown}>
            {/* Customer Info Form */}
            <CustomerInfo />

            {/* Navigation Buttons */}
            <div className="flex justify-between gap-2.5 md:gap-3">
              {user.role !== "market" && user.role !== "operator" && (
                <Button
                  onClick={handleBack}
                  className="max-md:h-12 max-md:flex-1 md:h-11"
                >
                  <ArrowLeft className="size-4" />
                  Orqaga
                </Button>
              )}
              <Button
                variant="primary"
                disabled={createUser.isPending}
                onClick={handleClick}
                className="ml-auto max-md:h-12 max-md:flex-1 max-md:px-3 md:h-11 md:px-[22px]"
              >
                {createUser.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Yuklanmoqda...
                  </>
                ) : (
                  <>
                    {t("next")}
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </div>

            {/* Marketning yangi buyurtmalari ro'yxati */}
            {market_id && (
              <Card className="overflow-hidden border-[1.5px]! border-emerald-600/70! dark:border-emerald-400/50!">
                {/* Header */}
                <div className="border-b border-bp-border bg-emerald-100 px-4 py-4 md:px-5 dark:bg-emerald-500/15">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-card text-emerald-600 dark:text-emerald-300">
                        <Package className="size-[18px]" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                          Yangi qo'shilgan buyurtmalar
                        </h2>
                        <p className="m-0 text-xs text-bp-muted">
                          Hali jo'natilmagan buyurtmalar ro'yxati
                        </p>
                      </div>
                    </div>
                    {marketNewOrders.length > 0 && (
                      <div className="inline-flex h-[30px] shrink-0 items-center gap-1 rounded-full bg-bp-card px-3 text-emerald-700 dark:text-emerald-300">
                        <AlertCircle className="size-3.5" />
                        <span className="text-xs font-semibold bp-num">
                          {marketNewOrders.length} ta
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Orders List */}
                <div className="p-3 md:p-4">
                  {newOrdersLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="size-6 animate-spin text-emerald-600 dark:text-emerald-300" />
                    </div>
                  ) : marketNewOrders.length === 0 ? (
                    <div className="flex flex-col items-center gap-1 p-5 text-center text-bp-muted">
                      <Package className="size-9 opacity-35" />
                      <p className="m-0 text-sm">Yangi buyurtmalar yo'q</p>
                      <p className="m-0 text-xs text-bp-faint">Qo'shilgan buyurtmalar shu yerda ko'rinadi</p>
                    </div>
                  ) : (
                    <div className="flex max-h-[400px] flex-col gap-2.5 overflow-y-auto">
                      {marketNewOrders.map((order: any) => (
                        <div
                          key={order.id}
                          className="flex flex-col gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 px-3.5 py-3"
                        >
                          {/* Top row: badges and date */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Pill tone="sky">
                                <Clock />
                                Yangi
                              </Pill>
                              {order.where_deliver === "address" ? (
                                <Pill tone="orange">
                                  <Home />
                                  Uyga
                                </Pill>
                              ) : (
                                <Pill tone="blue">
                                  <Building2 />
                                  Markazga
                                </Pill>
                              )}
                            </div>
                            <span className="text-xs text-bp-faint bp-num">
                              {formatDate(order.created_at)}
                            </span>
                          </div>

                          {/* Main row: customer info (horizontal) + price */}
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                              {/* Name */}
                              <span className="whitespace-nowrap text-sm font-semibold text-bp-text">
                                {order.customer?.name || "Noma'lum mijoz"}
                              </span>
                              {/* Phone */}
                              <span className="flex items-center gap-1 whitespace-nowrap text-[13px] text-bp-muted bp-num">
                                <Phone className="size-[13px]" />
                                {formatPhone(order.customer?.phone_number)}
                              </span>
                              {/* Location */}
                              <span className="flex items-center gap-1 whitespace-nowrap text-[13px] text-bp-faint">
                                <MapPin className="size-[13px]" />
                                {order.district?.region?.name || order.customer?.district?.region?.name || "-"},{" "}
                                {order.district?.name || order.customer?.district?.name || "-"}
                              </span>
                            </div>
                            {/* Price and view */}
                            <div className="ml-auto flex shrink-0 items-center gap-3.5">
                              <p className="m-0 whitespace-nowrap text-sm font-bold text-bp-text bp-num">
                                {order.total_price?.toLocaleString()} so'm
                              </p>
                              <button
                                onClick={() => handleViewOrder(order.id)}
                                className="bp-focus inline-flex h-[30px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-bp-ctl px-2.5 text-[13px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 max-md:h-10 max-md:px-3 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                              >
                                <Eye className="size-3.5" />
                                Ko'rish
                              </button>
                            </div>
                          </div>

                          {/* Products row */}
                          <div className="flex flex-wrap gap-1">
                            {order.items?.slice(0, 4).map((item: any, idx: number) => (
                              <span
                                key={idx}
                                className="inline-flex h-[22px] items-center gap-1 rounded-md bg-bp-sub px-2 text-xs text-bp-muted"
                              >
                                {item.product?.name || item.product_name} x{item.quantity}
                              </span>
                            ))}
                            {order.items?.length > 4 && (
                              <span className="self-center text-xs text-bp-faint">+{order.items.length - 4}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(CustomerInfoOrder);
