import { memo, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Phone,
  MapPin,
  Package,
  Calendar,
  DollarSign,
  ShoppingBag,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
  Truck,
  Store,
  Eye,
  Loader2,
  Building2,
  Home,
  Edit3,
  X,
  Save,
  User,
  Plus,
  AlertCircle,
} from "../../../../../shared/ui/icons";
import { useUser } from "../../../../../shared/api/hooks/useRegister";
import { useDistrict } from "../../../../../shared/api/hooks/useDistrict";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { Empty, Pagination, Input, type PaginationProps } from "antd";
import { buildAdminPath } from "../../../../../shared/const";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import Popup from "../../../../../shared/ui/Popup";
import dayjs from "dayjs";
import { returnStageDisplay } from "../../../../../shared/lib/returnStage";
import { useTranslation } from "react-i18next";
import { Button, EmptyState, TONE_SOFT, type Tone } from "../../../../../shared/ui/bp";

// Status configuration — ranglar «Okean» holat jadvalidan (dizayn tizimi → «Yorliqlar»)
const statusConfig: Record<string, { tone: Tone; icon: any }> = {
  created: { tone: "neutral", icon: Clock },
  new: { tone: "sky", icon: Clock },
  received: { tone: "green", icon: Clock },
  "on the road": { tone: "amber", icon: Truck },
  waiting: { tone: "orange", icon: Clock },
  sold: { tone: "violet", icon: CheckCircle2 },
  paid: { tone: "emerald", icon: CheckCircle2 },
  partly_paid: { tone: "teal", icon: Clock },
  cancelled: { tone: "red", icon: XCircle },
  "cancelled (sent)": { tone: "amber", icon: XCircle },
  closed: { tone: "zinc", icon: CheckCircle2 },
};

const statusLabels: Record<string, string> = {
  created: "Yaratildi",
  new: "Yangi",
  received: "Qabul qilindi",
  "on the road": "Yo'lda",
  waiting: "Kutilmoqda",
  sold: "Sotildi",
  paid: "To'landi",
  partly_paid: "Qisman to'landi",
  cancelled: "Bekor qilindi",
  "cancelled (sent)": "Bekor (jo'natildi)",
  closed: "Yopildi",
};

interface OrderHistoryItem {
  id: string;
  status: string;
  total_price: number;
  created_at: string | Date | number;
  where_deliver: string;
  market_name: string;
  items: {
    product_name: string;
    quantity: number;
  }[];
}

const CustomerDetail = () => {
  const { t: st } = useTranslation("status");
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const roleState = useSelector((state: RootState) => state.roleSlice);
  const { role } = roleState;

  const page = Number(searchParams.get("page") || 1);
  const limit = Number(searchParams.get("limit") || 10);

  // ⚠️ Do'kon ROLDAN olinadi, `localStorage.market` dan EMAS. U kalitni
  // faqat xodim buyurtma yaratish oqimida (choose-market) yozadi: market
  // rolida u yo'q edi (blok hech chiqmasdi), xodimda esa eskirgan qiymat
  // qolib, mijoz tarixini boshqa do'kon bilan filtrlab qo'yardi.
  const market_id =
    role === "market"
      ? roleState.id ?? undefined
      : role === "operator"
        ? roleState.market_id ?? undefined
        : undefined;
  const isMarketRole = role === "market";
  const isCourierRole = role === "courier";
  const needsHistoryForCustomer = isMarketRole || isCourierRole;

  const { getUserById, getCustomerOrderHistory } = useUser();

  // For market/courier role, we skip getUserById (they don't have permission)
  // and get customer data from history endpoint instead
  const { data: customerData, isLoading: customerLoading, refetch: refetchCustomer } = getUserById(
    needsHistoryForCustomer ? undefined : id
  );

  const { data: historyData, isLoading: historyLoading } =
    getCustomerOrderHistory(id || "", market_id, !!id);

  // For market/courier role, get customer from history response; for others, from getUserById
  const customer = needsHistoryForCustomer
    ? historyData?.data?.customer
    : customerData?.data;

  const orderHistory: OrderHistoryItem[] = historyData?.data?.orders || [];
  const totalOrders = historyData?.data?.total_orders || 0;

  // Get statistics from server response
  const serverStats = historyData?.data?.stats;
  const totalSpent = serverStats?.total_spent || 0;
  const deliveredOrders = serverStats?.delivered || 0;
  const cancelledOrders = serverStats?.cancelled || 0;
  const pendingOrders = serverStats?.pending || 0;

  // Marketning yangi buyurtmalari — faqat market/operator uchun. Market
  // `order/market/:id` ga kira olmaydi (server uni faqat xodim/operatorga
  // ochgan), shuning uchun ikkalasi ham `order/market/my-new-orders` dan
  // oladi: do'kon server tomonda TOKENDAN aniqlanadi.
  const showMarketNewOrders = isMarketRole || role === "operator";
  const { getMarketsByMyNewOrders } = useOrder();
  const { data: newOrdersData, isLoading: newOrdersLoading } =
    getMarketsByMyNewOrders({ limit: 0 }, showMarketNewOrders);
  const marketNewOrders = newOrdersData?.data?.data || [];

  // Get district info
  const { getDistrictById } = useDistrict();
  const { data: districtData } = getDistrictById(customer?.district_id);

  // Edit customer state
  const [isEditPopupOpen, setIsEditPopupOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const { updateOrdersUserPhoneAndName } = useOrder();
  const { handleApiError, handleSuccess } = useApiNotification();
  const canEdit = role !== "market" && role !== "courier";

  const handleOpenEditPopup = () => {
    setEditName(customer?.name || "");
    setEditPhone(customer?.phone_number || "");
    setIsEditPopupOpen(true);
  };

  const handleSaveCustomer = () => {
    updateOrdersUserPhoneAndName.mutate(
      {
        id: customer?.id,
        data: { name: editName, phone_number: editPhone },
      },
      {
        onSuccess: () => {
          setIsEditPopupOpen(false);
          refetchCustomer();
          handleSuccess("Mijoz ma'lumotlari muvaffaqiyatli yangilandi");
        },
        onError: (err: any) => {
          handleApiError(err, "Ma'lumotlarni yangilashda xatolik yuz berdi");
        },
      }
    );
  };

  // Format date helper
  const formatDate = (date: string | Date | number) => {
    if (!date) return "-";

    // Backend bigint timestamp'ni string sifatida qaytaradi
    // Uni raqamga aylantirib, Date() bilan parse qilamiz
    const timestamp = typeof date === "string" ? Number(date) : date;

    // Agar raqamga aylanmasa, ISO string sifatida parse qilish
    if (isNaN(timestamp as number)) {
      const d = dayjs(date);
      return d.isValid() ? d.format("DD.MM.YYYY HH:mm") : "-";
    }

    // Timestamp millisekundlarda keladi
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

  // Pagination
  const paginatedOrders = orderHistory.slice((page - 1) * limit, page * limit);

  const onPageChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    const params = new URLSearchParams(searchParams);
    if (newPage === 1) {
      params.delete("page");
    } else {
      params.set("page", String(newPage));
    }
    if (newLimit === 10) {
      params.delete("limit");
    } else {
      params.set("limit", String(newLimit));
    }
    setSearchParams(params);
  };

  const handleBack = () => {
    navigate(-1);
  };

  const handleViewOrder = (orderId: string) => {
    navigate(buildAdminPath(`orders/order-detail/${orderId}`));
  };

  // For market/courier role, use historyLoading; for others, use customerLoading
  const isLoading = needsHistoryForCustomer ? historyLoading : customerLoading;

  if (isLoading) {
    return (
      <div className="flex min-h-full items-center justify-center">
        <Loader2 className="size-10 animate-spin text-bp-brand" />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="flex min-h-full items-center justify-center px-4 py-10">
        <EmptyState icon={<User />} title="Mijoz topilmadi" />
      </div>
    );
  }

  return (
    <div className="w-full text-bp-text">
      <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
        {/* Header */}
        <div className="flex min-w-0 items-center gap-3.5">
          <button
            onClick={handleBack}
            className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip"
          >
            <ArrowLeft className="size-[18px]" />
          </button>
          <div className="bp-primary flex size-11 shrink-0 items-center justify-center rounded-bp-card">
            <User className="size-[22px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
              Mijoz ma'lumotlari
            </h1>
            <p className="m-0 text-[13px] text-bp-muted">
              Mijoz profili va buyurtmalar tarixi
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 md:gap-5 lg:grid-cols-[minmax(300px,1fr)_minmax(0,2fr)]">
          {/* Left Column - Customer Info */}
          <div className="flex min-w-0 flex-col gap-4 md:gap-5">
            {/* Customer Profile Card */}
            <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
              {/* Profile Header */}
              <div className="bp-hero relative p-6">
                {canEdit && (
                  <button
                    onClick={handleOpenEditPopup}
                    className="bp-focus absolute right-3.5 top-3.5 flex size-10 cursor-pointer items-center justify-center rounded-bp-ctl bg-white/20 text-white transition-colors hover:bg-white/30 md:size-9"
                    title="Tahrirlash"
                  >
                    <Edit3 className="size-4" />
                  </button>
                )}
                <div className="flex items-center gap-4 pr-10">
                  <div className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-white/20">
                    <span className="text-[28px] font-bold text-white">
                      {customer.name?.charAt(0)?.toUpperCase() || "M"}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h2 className="m-0 break-words text-xl font-bold capitalize text-white">
                      {customer.name}
                    </h2>
                    <p className="m-0 text-[13px] text-white/80">Mijoz</p>
                  </div>
                </div>
              </div>

              {/* Contact Info */}
              <div className="flex flex-col gap-2.5 p-4">
                <a
                  href={`tel:${customer.phone_number}`}
                  className="bp-focus group flex items-center gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 text-bp-text transition-[border-color,box-shadow] hover:border-bp-focus hover:shadow-bp-hover"
                >
                  <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-green-100 text-green-600 dark:bg-green-500/15 dark:text-green-300">
                    <Phone className="size-[18px]" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="m-0 text-xs text-bp-muted md:text-[11px]">
                      Telefon raqam
                    </p>
                    <p className="bp-num m-0 truncate text-sm font-semibold text-bp-text">
                      {customer.phone_number}
                    </p>
                  </div>
                </a>

                {customer.extra_number && (
                  <a
                    href={`tel:${customer.extra_number}`}
                    className="bp-focus group flex items-center gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 text-bp-text transition-[border-color,box-shadow] hover:border-bp-focus hover:shadow-bp-hover"
                  >
                    <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                      <Phone className="size-[18px]" />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <p className="m-0 text-xs text-bp-muted md:text-[11px]">
                        Qo'shimcha raqam
                      </p>
                      <p className="bp-num m-0 truncate text-sm font-semibold text-bp-text">
                        {customer.extra_number}
                      </p>
                    </div>
                  </a>
                )}
              </div>
            </div>

            {/* Address Card */}
            <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
              <div className="border-b border-bp-border px-5 py-4 max-md:px-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <MapPin className="size-[18px]" />
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                      Manzil
                    </h3>
                    <p className="m-0 text-xs text-bp-muted">
                      Yetkazib berish manzili
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 p-4">
                <div className="flex items-center gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5">
                  <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                    <Building2 className="size-[18px]" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="m-0 text-xs text-bp-muted md:text-[11px]">
                      Viloyat
                    </p>
                    <p className="m-0 text-sm font-semibold text-bp-text">
                      {districtData?.data?.region?.name || "—"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5">
                  <div className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] ${TONE_SOFT.violet}`}>
                    <MapPin className="size-[18px]" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="m-0 text-xs text-bp-muted md:text-[11px]">
                      Tuman
                    </p>
                    <p className="m-0 text-sm font-semibold text-bp-text">
                      {districtData?.data?.name || "—"}
                    </p>
                  </div>
                </div>

                {customer.address && (
                  <div className="flex items-center gap-3 rounded-bp-in border border-bp-border bg-emerald-100 px-3 py-2.5 dark:bg-emerald-500/15">
                    <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-card text-emerald-600 dark:text-emerald-300">
                      <Home className="size-[18px]" />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <p className="m-0 text-xs text-bp-muted md:text-[11px]">
                        To'liq manzil
                      </p>
                      <p className="m-0 break-words text-sm font-semibold text-bp-text">
                        {customer.address}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Statistics Card */}
            <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
              <div className="border-b border-bp-border px-5 py-4 max-md:px-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                    <TrendingUp className="size-[18px]" />
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                      Statistika
                    </h3>
                    <p className="m-0 text-xs text-bp-muted">
                      Buyurtmalar bo'yicha
                    </p>
                  </div>
                </div>
              </div>

              <div className="bp-num grid grid-cols-2 gap-2.5 p-4">
                <div className={`flex flex-col gap-1 rounded-bp-in p-3 ${TONE_SOFT.violet}`}>
                  <div className="flex items-center gap-1.5">
                    <Package className="size-3.5 shrink-0" />
                    <span className="text-xs text-bp-muted">
                      Jami
                    </span>
                  </div>
                  <p className="m-0 text-[22px] font-bold leading-tight">
                    {totalOrders}
                  </p>
                </div>

                <div className="flex flex-col gap-1 rounded-bp-in bg-emerald-100 p-3 dark:bg-emerald-500/15">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                    <span className="text-xs text-bp-muted">
                      Yetkazildi
                    </span>
                  </div>
                  <p className="m-0 text-[22px] font-bold leading-tight text-emerald-700 dark:text-emerald-300">
                    {deliveredOrders}
                  </p>
                </div>

                <div className="flex flex-col gap-1 rounded-bp-in bg-amber-100 p-3 dark:bg-amber-500/15">
                  <div className="flex items-center gap-1.5">
                    <Clock className="size-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                    <span className="text-xs text-bp-muted">
                      Jarayonda
                    </span>
                  </div>
                  <p className="m-0 text-[22px] font-bold leading-tight text-amber-800 dark:text-amber-300">
                    {pendingOrders}
                  </p>
                </div>

                <div className="flex flex-col gap-1 rounded-bp-in bg-red-100 p-3 dark:bg-red-500/15">
                  <div className="flex items-center gap-1.5">
                    <XCircle className="size-3.5 shrink-0 text-red-600 dark:text-red-300" />
                    <span className="text-xs text-bp-muted">
                      Bekor
                    </span>
                  </div>
                  <p className="m-0 text-[22px] font-bold leading-tight text-red-700 dark:text-red-300">
                    {cancelledOrders}
                  </p>
                </div>

                <div className="col-span-2 flex flex-col gap-1 rounded-bp-in bg-bp-ok-soft p-3">
                  <div className="flex items-center gap-1.5">
                    <DollarSign className="size-3.5 shrink-0 text-bp-ok" />
                    <span className="text-xs text-bp-muted">
                      Umumiy xarid
                    </span>
                  </div>
                  <p className="m-0 text-[22px] font-bold leading-tight text-bp-ok">
                    {totalSpent?.toLocaleString()} so'm
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column - Order History */}
          <div className="flex min-w-0 flex-col gap-4 md:gap-5">
            {/* Marketning yangi buyurtmalari (faqat market/operator uchun) */}
            {showMarketNewOrders && (
              <div className="overflow-hidden rounded-bp-card border-[1.5px] border-emerald-600 bg-bp-card shadow-bp-card dark:border-emerald-300">
                {/* Header */}
                <div className="border-b border-bp-border bg-emerald-100 px-5 py-4 max-md:px-4 dark:bg-emerald-500/15">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-card text-emerald-600 dark:text-emerald-300">
                        <Plus className="size-[18px]" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                          Yangi qo'shilgan buyurtmalar
                        </h2>
                        <p className="m-0 text-xs text-bp-muted">
                          Hali jo'natilmagan buyurtmalar: {marketNewOrders.length} ta
                        </p>
                      </div>
                    </div>
                    {marketNewOrders.length > 0 && (
                      <div className="inline-flex h-[30px] items-center gap-1 whitespace-nowrap rounded-bp-pill bg-bp-card px-3 text-emerald-700 dark:text-emerald-300">
                        <AlertCircle className="size-3.5 shrink-0" />
                        <span className="text-xs font-semibold">
                          {marketNewOrders.length} ta yangi
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* New Orders List */}
                <div className="p-4">
                  {newOrdersLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="size-6 animate-spin text-bp-brand" />
                    </div>
                  ) : marketNewOrders.length === 0 ? (
                    <div className="flex flex-col items-center gap-1.5 p-6 text-center text-bp-muted">
                      <Package className="size-10 opacity-35" />
                      <p className="m-0 text-sm">Yangi buyurtmalar yo'q</p>
                    </div>
                  ) : (
                    <div className="flex max-h-[350px] flex-col gap-2.5 overflow-y-auto">
                      {marketNewOrders.map((newOrder: any) => (
                        <div
                          key={newOrder.id}
                          className="flex flex-col gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 px-3.5 py-3 transition-colors hover:border-bp-line-hover"
                        >
                          {/* Top row: badges and date */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill bg-sky-100 px-2.5 text-xs font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                                <Clock className="size-3" />
                                Yangi
                              </span>
                              {newOrder.where_deliver === "address" ? (
                                <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill bg-orange-100 px-2.5 text-xs font-semibold text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                                  <Home className="size-3" />
                                  Uyga
                                </span>
                              ) : (
                                <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill bg-blue-100 px-2.5 text-xs font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                                  <Building2 className="size-3" />
                                  Markazga
                                </span>
                              )}
                            </div>
                            <span className="bp-num text-xs text-bp-faint">
                              {formatDate(newOrder.created_at)}
                            </span>
                          </div>

                          {/* Main row: customer info (horizontal) + price */}
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 md:flex-nowrap">
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                              {/* Name */}
                              <span className="whitespace-nowrap text-sm font-semibold text-bp-text">
                                {newOrder.customer?.name || "Noma'lum mijoz"}
                              </span>
                              {/* Phone */}
                              <span className="bp-num flex items-center gap-1 whitespace-nowrap text-[13px] text-bp-muted">
                                <Phone className="size-[13px]" />
                                {formatPhone(newOrder.customer?.phone_number)}
                              </span>
                              {/* Location */}
                              <span className="flex items-center gap-1 whitespace-nowrap text-[13px] text-bp-faint">
                                <MapPin className="size-[13px]" />
                                {newOrder.district?.region?.name || newOrder.customer?.district?.region?.name || "-"},{" "}
                                {newOrder.district?.name || newOrder.customer?.district?.name || "-"}
                              </span>
                            </div>
                            {/* Price and view */}
                            <div className="flex shrink-0 items-center gap-3.5">
                              <p className="bp-num m-0 whitespace-nowrap text-sm font-bold text-bp-text">
                                {newOrder.total_price?.toLocaleString()} so'm
                              </p>
                              <button
                                onClick={() => handleViewOrder(newOrder.id)}
                                className="bp-focus inline-flex h-10 cursor-pointer items-center gap-1 whitespace-nowrap rounded-bp-ctl px-2.5 text-[13px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-500/15 md:h-[30px]"
                              >
                                <Eye className="size-3.5" />
                                Ko'rish
                              </button>
                            </div>
                          </div>

                          {/* Products row */}
                          <div className="flex flex-wrap gap-1">
                            {newOrder.items?.slice(0, 3).map((item: any, idx: number) => (
                              <span
                                key={idx}
                                className="inline-flex h-[22px] items-center gap-1 rounded-md bg-bp-sub px-2 text-xs text-bp-muted"
                              >
                                {item.product?.name || item.product_name} x{item.quantity}
                              </span>
                            ))}
                            {newOrder.items?.length > 3 && (
                              <span className="self-center text-xs text-bp-faint">+{newOrder.items.length - 3}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Order History */}
            <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
              {/* Header */}
              <div className="border-b border-bp-border px-5 py-4 max-md:px-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px]">
                      <ShoppingBag className="size-[18px]" />
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                        Buyurtmalar tarixi
                      </h2>
                      <p className="m-0 text-xs text-bp-muted">
                        Jami: {totalOrders} ta buyurtma
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Orders List */}
              <div className="p-4">
                {historyLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="size-8 animate-spin text-bp-brand" />
                  </div>
                ) : paginatedOrders.length === 0 ? (
                  <Empty
                    description={
                      <span className="text-bp-muted">
                        Buyurtmalar topilmadi
                      </span>
                    }
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3">
                    {paginatedOrders.map((order) => {
                      const status = statusConfig[order.status] || statusConfig.new;
                      const StatusIcon = status.icon;
                      return (
                        <div
                          key={order.id}
                          className="flex min-w-0 flex-col rounded-bp-in border border-bp-border bg-bp-card-2 p-3.5 transition-colors hover:border-bp-line-hover"
                        >
                          <div className="flex h-full flex-col gap-2.5">
                            <div className="flex min-w-0 flex-1 flex-col">
                              {/* Order Header */}
                              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                                <span
                                  className={`inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold ${TONE_SOFT[status.tone]}`}
                                >
                                  <StatusIcon className="size-[13px]" />
                                  {(() => {
                                    const sg = returnStageDisplay(order);
                                    return sg
                                      ? st(sg.labelKey)
                                      : (statusLabels[order.status] ??
                                        order.status);
                                  })()}
                                </span>
                                <span className="bp-num ml-auto flex items-center gap-1 whitespace-nowrap text-xs text-bp-faint">
                                  <Calendar className="size-3" />
                                  {formatDate(order.created_at)}
                                </span>
                              </div>

                              {/* Market & Products */}
                              <div className="flex flex-col gap-2.5">
                                <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-bp-text">
                                  <Store className="size-3.5 shrink-0 text-bp-brand-ink" />
                                  <span className="truncate font-semibold capitalize">
                                    {order.market_name}
                                  </span>
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  {order.items?.slice(0, 3).map((item, idx) => (
                                    <span
                                      key={idx}
                                      className="inline-flex h-6 items-center gap-1 rounded-bp-seg border border-bp-border bg-bp-card px-2 text-xs text-bp-muted"
                                    >
                                      <Package className="size-3 shrink-0" />
                                      {item.product_name} x{item.quantity}
                                    </span>
                                  ))}
                                  {order.items?.length > 3 && (
                                    <span className="inline-flex h-6 items-center rounded-bp-seg bg-bp-brand-soft px-2 text-xs text-bp-brand-ink">
                                      +{order.items.length - 3} ta
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Price & Action */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-bp-border pt-2.5">
                              <p className="bp-num m-0 text-base font-bold text-bp-text">
                                {order.total_price?.toLocaleString()}{" "}
                                <span className="text-xs font-medium text-bp-muted">
                                  so'm
                                </span>
                              </p>
                              <button
                                onClick={() => handleViewOrder(order.id)}
                                className="bp-focus flex h-10 cursor-pointer items-center gap-1.5 rounded-bp-ctl bg-bp-brand-soft px-3.5 text-xs font-semibold text-bp-brand-ink transition-colors hover:bg-bp-brand-press md:h-8 md:px-3"
                              >
                                <Eye className="size-3.5" />
                                Ko'rish
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pagination */}
                {totalOrders > limit && (
                  <div className="mt-4 flex justify-center border-t border-bp-border pt-4">
                    <Pagination
                      showSizeChanger
                      current={page}
                      total={totalOrders}
                      pageSize={limit}
                      onChange={onPageChange}
                      className="flex-wrap justify-center gap-y-2 [&_.ant-pagination-item-active]:border-bp-primary! [&_.ant-pagination-item-active]:bg-bp-primary! [&_.ant-pagination-item-active_a]:text-white!"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Customer Popup */}
      <Popup isShow={isEditPopupOpen} onClose={() => setIsEditPopupOpen(false)} sheetOnPhone>
        <div className="flex max-h-[88dvh] w-full flex-col overflow-y-auto rounded-t-3xl bg-bp-main text-bp-text shadow-bp-pop md:max-h-[calc(100dvh-48px)] md:w-[480px] md:max-w-[calc(100vw-48px)] md:rounded-2xl md:border md:border-bp-border md:bg-bp-card">
          <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden" />
          {/* Modal Header */}
          <div className="border-b border-bp-border pb-4 pl-6 pr-5 pt-5 max-md:border-0 max-md:px-4 max-md:pb-3 max-md:pt-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px]">
                  <Edit3 className="size-[18px]" />
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">
                    Mijozni tahrirlash
                  </h2>
                  <p className="m-0 text-[13px] text-bp-muted">
                    Mijoz ma'lumotlarini o'zgartirish
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsEditPopupOpen(false)}
                className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-muted transition-colors hover:bg-bp-sub hover:text-bp-text max-md:size-10 max-md:border max-md:border-bp-line max-md:text-bp-text"
              >
                <X className="size-[18px]" />
              </button>
            </div>
          </div>

          {/* Modal Body */}
          <div className="flex flex-col gap-4 px-6 py-5 max-md:gap-3.5 max-md:px-4 max-md:pb-4 max-md:pt-1">
            {/* Name Input */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-bp-muted">
                Ism
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2">
                  <User className="size-4 text-bp-faint" />
                </div>
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Ismni kiriting"
                  className="h-10 rounded-bp-ctl pl-10 max-md:h-12 max-md:text-base"
                />
              </div>
            </div>

            {/* Phone Input */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-bp-muted">
                Telefon raqam
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2">
                  <Phone className="size-4 text-bp-faint" />
                </div>
                <Input
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="Telefon raqamni kiriting"
                  className="h-10 rounded-bp-ctl pl-10 tabular-nums max-md:h-12 max-md:text-base"
                />
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="mt-auto flex justify-end gap-2.5 border-t border-bp-border bg-bp-strip px-6 py-4 max-md:sticky max-md:bottom-0 max-md:grid max-md:grid-cols-2 max-md:bg-bp-main max-md:px-4 max-md:pb-[calc(16px+env(safe-area-inset-bottom,0px))] max-md:pt-3">
            <Button
              variant="secondary"
              onClick={() => setIsEditPopupOpen(false)}
              className="max-md:h-12 max-md:w-full"
            >
              <X />
              Bekor qilish
            </Button>
            <Button
              variant="primary"
              onClick={handleSaveCustomer}
              disabled={updateOrdersUserPhoneAndName.isPending}
              className="max-md:h-12 max-md:w-full"
            >
              {updateOrdersUserPhoneAndName.isPending ? (
                <>
                  <Loader2 className="animate-spin" />
                  Saqlanmoqda...
                </>
              ) : (
                <>
                  <Save />
                  Saqlash
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>
    </div>
  );
};

export default memo(CustomerDetail);
