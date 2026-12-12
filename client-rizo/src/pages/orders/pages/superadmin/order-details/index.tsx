import { memo, useState } from "react";
import Details from "../../../components/orderDetails";
import ShippingAddress from "../../../components/shipping address";
import CustomerDetail from "../../../components/customer detail";
import { useNavigate, useParams } from "react-router-dom";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";
import QRCode from "react-qr-code";
import { useTranslation } from "react-i18next";
import { useGlobalScanner } from "../../../../../shared/components/global-scanner";
import { InputNumber, Modal } from "antd";
import {
  formatMoment,
  resolveReturnStage,
  returnStageBadge,
} from "../../../../../shared/lib/returnStage";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import {
  ArrowLeft,
  Store,
  RotateCcw,
  Loader2,
  QrCode,
  Truck,
  Trash2,
  X,
  AlertCircle,
  Home,
  Repeat,
  Package,
  Calendar,
  User,
  ArrowRight,
  Clock,
  XCircle,
} from "../../../../../shared/ui/icons";
import OrderTracking from "../../../components/order-tracking";
import OrderMeta from "../../../components/order-meta";
import { formatPhone } from "../../../../../shared/helpers/formatPhone";
import { buildAdminPath } from "../../../../../shared/const";
import { Button, TONE_SOFT, cx, type Tone } from "../../../../../shared/ui/bp";

/** Holat yorlig'i ranglari — «Okean» holat jadvali (dizayn tizimi → «Yorliqlar»). */
const statusConfig: Record<string, { tone: Tone; icon: string }> = {
  new: { tone: "sky", icon: "🆕" },
  received: { tone: "green", icon: "📦" },
  "on the road": { tone: "amber", icon: "🚚" },
  waiting: { tone: "orange", icon: "⏳" },
  sold: { tone: "violet", icon: "✅" },
  cancelled: { tone: "red", icon: "❌" },
  paid: { tone: "emerald", icon: "💰" },
  partly_paid: { tone: "teal", icon: "💵" },
  "cancelled (sent)": { tone: "neutral", icon: "🚫" },
  closed: { tone: "zinc", icon: "🔒" },
};

const OrderDetails = () => {
  // DIQQAT: bu sahifada global-scanner O'CHIRILGAN. Sababi: u marketId'ni URL
  // oxirgi segmentidan oladi, bu yerda esa u ORDER id — shuning uchun tasodifiy
  // skan `order/receive`'ni noto'g'ri marketId bilan yuborardi. Skaner bu
  // sahifada kerak emas (faqat ko'rish sahifasi).
  useGlobalScanner(undefined, { enabled: false });
  const { t } = useTranslation("orderList");
  const { t: st } = useTranslation("status");
  const { id } = useParams();
  const navigate = useNavigate();

  const { getOrderById, rollbackOrder, deleteOrders, updateOrders } = useOrder();
  const { handleSuccess, handleApiError } = useApiNotification();
  const { data, isLoading, refetch } = getOrderById(id);
  const token = data?.data?.qr_code_token;
  const status = data?.data?.status;
  const statusStyle = statusConfig[status] || statusConfig.new;
  /** Bekor qaytarish bosqichi — kuryerda / markazda / marketga topshirildi. */
  const returnStage = returnStageBadge(resolveReturnStage(data?.data));
  const stageKind = resolveReturnStage(data?.data);

  const { role, id: userId } = useSelector((state: RootState) => state.roleSlice);
  const currentRole = role || localStorage.getItem("role");
  const canRollback =
    currentRole === "superadmin" && (status === "paid" || status === "partly_paid");
  const canDelete = currentRole === "market" && status === "new";
  const canEditTariff =
    (currentRole === "admin" || currentRole === "superadmin") &&
    (status === "new" || status === "received" || status === "on the road");

  // Operator faqat o'z buyurtmalarini va faqat new/created statusda tahrirlashi mumkin
  const isOperatorOwnEditableOrder =
    currentRole === "operator" &&
    (status === "new" || status === "created") &&
    data?.data?.operator_id === userId;

  /**
   * Buyurtma Elchi'ga topshirilgan (B7): mijoz ma'lumoti, manzil, narx,
   * mahsulotlar va yetkazish turi Elchi'da saqlangan — bu yerdagi
   * o'zgarish Elchi'ga bormaydi. Tahrir yopiq, sababi ko'rsatiladi
   * (server ham rad etadi).
   */
  const elchiLocked = data?.data?.control_owner === "elchi";

  // Umumiy edit ruxsati: operator uchun maxsus, boshqalar uchun eski logika
  const canEditDetails =
    !elchiLocked &&
    (currentRole === "operator"
      ? isOperatorOwnEditableOrder
      : currentRole !== "market" && currentRole !== "courier");

  // Rollback state
  const [rollbackModalOpen, setRollbackModalOpen] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<"waiting" | "cancelled" | "cancelled_sent">("waiting");
  const [addToCancelledPost, setAddToCancelledPost] = useState(true);

  // Tariff editing state
  const [tariffModalOpen, setTariffModalOpen] = useState(false);
  const [tariffMarket, setTariffMarket] = useState<number | null>(null);
  const [tariffCourier, setTariffCourier] = useState<number | null>(null);
  const [editWhereDeliver, setEditWhereDeliver] = useState<string>("center");

  const openTariffEdit = () => {
    setTariffMarket(data?.data?.market_tariff ?? null);
    setTariffCourier(data?.data?.courier_tariff ?? null);
    setEditWhereDeliver(data?.data?.where_deliver || "center");
    setTariffModalOpen(true);
  };

  const closeTariffEdit = () => {
    setTariffModalOpen(false);
    setTariffMarket(null);
    setTariffCourier(null);
  };

  // Standart tarif hisoblash (modal ichidagi tanlangan where_deliver ga qarab)
  const marketTariffHome = data?.data?.market?.tariff_home ?? 0;
  const marketTariffCenter = data?.data?.market?.tariff_center ?? 0;
  const standardTariff = editWhereDeliver === "address" ? marketTariffHome : marketTariffCenter;

  // Kurier tarifi minimumlari
  const maxCourierTariffHome = data?.data?.max_courier_tariff_home ?? 0;
  const maxCourierTariffCenter = data?.data?.max_courier_tariff_center ?? 0;
  const assignedCourierTariffHome = data?.data?.assigned_courier_tariff_home ?? 0;
  const assignedCourierTariffCenter = data?.data?.assigned_courier_tariff_center ?? 0;
  // Yo'lda bo'lsa — aniq kurier tarifi, boshqa holatlarda — viloyat max tarifi
  const isOnTheRoad = status === "on the road";
  const courierMinTariff = isOnTheRoad
    ? (editWhereDeliver === "address" ? assignedCourierTariffHome : assignedCourierTariffCenter)
    : (editWhereDeliver === "address" ? maxCourierTariffHome : maxCourierTariffCenter);

  const isTariffInvalid = tariffMarket != null && tariffCourier != null && tariffMarket < tariffCourier;
  const isMarketBelowStandard = tariffMarket != null && tariffMarket < standardTariff;
  const isCourierBelowStandard = tariffCourier != null && tariffCourier < courierMinTariff;
  const hasValidationError = isTariffInvalid || isMarketBelowStandard || isCourierBelowStandard;

  const handleWhereDeliverChange = (value: string) => {
    setEditWhereDeliver(value);
    // Yetkazib berish joyi o'zgarganda custom tariflarni tozalash
    setTariffMarket(null);
    setTariffCourier(null);
  };

  const handleTariffSave = () => {
    if (hasValidationError) return;
    const payload: any = {};
    if (tariffMarket != null) payload.market_tariff = tariffMarket;
    if (tariffCourier != null) payload.courier_tariff = tariffCourier;
    // where_deliver o'zgargan bo'lsa yuborish
    if (editWhereDeliver !== data?.data?.where_deliver) {
      payload.where_deliver = editWhereDeliver;
    }
    if (Object.keys(payload).length === 0) {
      closeTariffEdit();
      return;
    }

    updateOrders.mutate(
      { id, data: payload },
      {
        onSuccess: () => {
          handleSuccess("Tarif muvaffaqiyatli yangilandi");
          closeTariffEdit();
          refetch();
        },
        onError: (err: any) => {
          handleApiError(err, "Tarifni yangilashda xatolik");
        },
      }
    );
  };

  const confirmRollback = () => {
    const actualTarget = rollbackTarget === "waiting"
      ? "waiting"
      : addToCancelledPost
        ? "cancelled_sent"
        : "cancelled";
    rollbackOrder.mutate(
      { id: id as string, target_status: actualTarget },
      {
        onSuccess: () => {
          const messages: Record<string, string> = {
            waiting: "Buyurtma kutilmoqda holatiga qaytarildi",
            cancelled: "Buyurtma bekor qilindi",
            cancelled_sent: "Buyurtma bekor qilinib pochtaga qo'shildi",
          };
          handleSuccess(messages[actualTarget] || "Rollback bajarildi");
          setRollbackModalOpen(false);
          setRollbackTarget("waiting");
          setAddToCancelledPost(true);
        },
        onError: (err: any) => {
          handleApiError(err, "Rollback bajarilmadi");
        },
      }
    );
  };

  const confirmDelete = () => {
    deleteOrders.mutate(id as string, {
      onSuccess: () => {
        handleSuccess("Buyurtma o'chirildi");
        navigate(-1);
      },
      onError: (err: any) => {
        handleApiError(err, "Buyurtmani o'chirishda xatolik");
      },
    });
  };

  if (isLoading || !data) {
    return (
      <div className="flex min-h-full items-center justify-center">
        <Loader2 className="size-8 animate-spin text-bp-brand" />
      </div>
    );
  }

  return (
    <div className="w-full text-bp-text">
      <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
        {/* Header */}
        <div className="flex flex-col gap-3.5">
          <button
            onClick={() => navigate(-1)}
            className="bp-focus flex h-10 cursor-pointer items-center gap-1.5 self-start rounded-bp-seg text-[13px] text-bp-muted transition-colors hover:text-bp-brand-ink md:h-7"
          >
            <ArrowLeft className="size-4" />
            Orqaga qaytish
          </button>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="bp-primary flex size-12 shrink-0 items-center justify-center rounded-bp-card">
                <Store className="size-6" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="m-0 text-[22px] font-bold capitalize leading-tight tracking-[-0.02em] text-bp-text">
                    {data?.data?.market?.name}
                  </h1>
                  {data?.data?.order_number != null && (
                    <span className="bp-num inline-flex h-7 items-center rounded-bp-pill bg-bp-brand-soft px-2.5 text-sm font-bold text-bp-brand-ink">
                      #{data.data.order_number}
                    </span>
                  )}
                </div>
                <p className="m-0 text-[13px] text-bp-muted">
                  {t("detail.title")}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Status Badge */}
              {/* ⚠️ Bekor-qaytarish zanjirida XOM status yarim haqiqat
                  (`cancelled (sent)` = "yo'lda"), shuning uchun bosqich
                  yorlig'i ko'rsatiladi. Dalili pastdagi kartada. */}
              {returnStage ? (
                <span
                  title={st(returnStage.titleKey)}
                  className={`inline-flex h-10 items-center gap-2 rounded-bp-ctl px-3.5 text-sm font-semibold ${returnStage.tone}`}
                >
                  {st(returnStage.labelKey)}
                </span>
              ) : (
                <span
                  className={cx(
                    "inline-flex h-10 items-center gap-2 rounded-bp-ctl px-3.5 text-sm font-semibold",
                    TONE_SOFT[statusStyle.tone],
                  )}
                >
                  <span>{statusStyle.icon}</span>
                  {st(`${status}`)}
                </span>
              )}

              {/* Rollback Button */}
              {canRollback && (
                <Button
                  variant="danger"
                  onClick={() => {
                    setRollbackTarget("waiting");
                    setAddToCancelledPost(true);
                    setRollbackModalOpen(true);
                  }}
                >
                  <RotateCcw />
                  Rollback
                </Button>
              )}

              {/* Delete Button - Market uchun yangi buyurtmalarni o'chirish */}
              {canDelete && (
                <Button
                  variant="danger"
                  onClick={() =>
                    Modal.confirm({
                      title: "Buyurtmani o'chirishni tasdiqlaysizmi?",
                      content:
                        "Bu buyurtma butunlay o'chiriladi. Bu amalni ortga qaytarib bo'lmaydi.",
                      okText: "Ha, o'chirish",
                      cancelText: "Yo'q",
                      okButtonProps: { danger: true },
                      onOk: confirmDelete,
                    })
                  }
                >
                  <Trash2 />
                  O'chirish
                </Button>
              )}

              {/* Tariff Edit Button - Admin/Superadmin uchun */}
              {canEditTariff && (
                <button
                  onClick={openTariffEdit}
                  className={`bp-focus inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-bp-ctl px-4 text-sm font-semibold transition-[filter] hover:brightness-95 dark:hover:brightness-110 ${
                    data?.data?.market_tariff != null || data?.data?.courier_tariff != null
                      ? TONE_SOFT.amber
                      : TONE_SOFT.orange
                  }`}
                >
                  <Truck className="size-4" />
                  Tarif
                </button>
              )}
            </div>
          </div>
        </div>

        {elchiLocked && (
          <div className="flex items-start gap-3 rounded-bp-card border border-bp-border bg-violet-100 px-5 py-4 text-sm shadow-bp-card max-md:px-4 dark:bg-violet-500/15">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-violet-700 dark:text-violet-300" />
            <div className="flex flex-col gap-1">
              <p className="m-0 font-bold text-violet-700 dark:text-violet-300">
                Buyurtma Elchi'ga topshirilgan — tahrirlash yopiq
              </p>
              <p className="m-0 text-bp-text">
                Mijoz ismi va telefoni, manzil, narx, mahsulotlar va yetkazish
                turi Elchi'da saqlangan: bu yerdagi o'zgarish Elchi'ga
                bormaydi. O'zgartirish kerak bo'lsa Elchi operatori bilan
                bog'laning yoki Elchi sozlamalari → Jo'natmalar'da buyurtmani
                Elchi'da bekor qiling.
              </p>
            </div>
          </div>
        )}

        {/*
          BEKOR QAYTARISH DALILI — «kuryerdan olganimizni qayerdan bilamiz?»
          degan savolning javobi aynan shu karta. Status o'zgarmagani uchun
          (`cancelled (sent)` qoladi) qabul va topshirish faktlari ALOHIDA
          ustunlarda saqlanadi — kim, qachon, qanday ruxsat bilan.
        */}
        {stageKind && (
          <div className="flex flex-col gap-3 rounded-bp-card border border-bp-border bg-sky-100 px-5 py-4 shadow-bp-card max-md:px-4 dark:bg-sky-500/15">
            <p className="m-0 text-sm font-bold text-sky-700 dark:text-sky-300">
              Bekor qaytarish zanjiri
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="flex flex-col gap-0.5">
                <p className="m-0 text-xs uppercase tracking-[0.06em] text-bp-muted">
                  1. Kuryer bekor qildi
                </p>
                <p className="bp-num m-0 text-[13px] font-bold text-bp-text">
                  {formatMoment(data?.data?.cancelled_at)}
                </p>
              </div>
              <div className="flex flex-col gap-0.5">
                <p className="m-0 text-xs uppercase tracking-[0.06em] text-bp-muted">
                  2. Viloyatdan markazga qabul qilindi
                </p>
                <p className="bp-num m-0 text-[13px] font-bold text-bp-text">
                  {data?.data?.center_received_at
                    ? formatMoment(data.data.center_received_at)
                    : "Hali qabul qilinmadi"}
                </p>
              </div>
              <div className="flex flex-col gap-0.5">
                <p className="m-0 text-xs uppercase tracking-[0.06em] text-bp-muted">
                  3. Marketga topshirildi
                </p>
                <p className="bp-num m-0 text-[13px] font-bold text-bp-text">
                  {data?.data?.market_handover_at
                    ? formatMoment(data.data.market_handover_at)
                    : "Market ruxsati kutilmoqda"}
                </p>
                {data?.data?.market_handover_mode && (
                  <p className="m-0 text-xs text-bp-muted">
                    {data.data.market_handover_mode === "market_web"
                      ? "Market QR/PIN ruxsati bilan"
                      : data.data.market_handover_mode === "offline_signed"
                        ? "Offline akt bilan (vakil imzosi)"
                        : data.data.market_handover_mode === "admin_override"
                          ? "Admin qarori bilan"
                          : data.data.market_handover_mode}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Almashtirish (kafolat-swap) ma'lumoti + eski/yangi buyurtmaga havola */}
        {(data?.data?.replacement_of_order_id ||
          data?.data?.is_replacement_return) &&
          (() => {
            const d: any = data.data;
            const isNew = !!d.replacement_of_order_id;
            const linked = isNew ? d.replacementOf : d.replaced_by_order;
            const fmt = (ts: any) => {
              if (!ts) return "—";
              try {
                return new Date(Number(ts)).toLocaleString("uz-UZ");
              } catch {
                return "—";
              }
            };
            return (
              <div className="overflow-hidden rounded-bp-card border-[1.5px] border-amber-600 bg-bp-card shadow-bp-card dark:border-amber-300">
                <div className="flex items-center gap-2 bg-bp-warn-soft px-5 py-3 text-bp-warn max-md:px-4">
                  <Repeat className="size-[18px] shrink-0" />
                  <h3 className="m-0 text-[15px] font-bold">
                    {isNew
                      ? "Almashtirish buyurtmasi"
                      : "Almashtirish qaytarishi"}
                  </h3>
                  {!isNew && (
                    <span className="ml-auto inline-flex h-6 items-center whitespace-nowrap rounded-bp-pill bg-bp-card px-2.5 text-xs font-semibold text-bp-warn">
                      {d.replacement_state === "old_returned"
                        ? "Marketga qaytarildi"
                        : d.replacement_state === "old_collected"
                          ? "Olindi — marketga ketmoqda"
                          : "Kutilmoqda"}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-3 px-5 py-4 max-md:px-4">
                  <p className="m-0 text-[13px] leading-normal text-bp-muted">
                    {isNew
                      ? "Bu buyurtma avval yetkazilgan buyurtma o'rniga yuborilmoqda. Kuryer yangisini topshirib, eski mahsulotni mijozdan olib marketga qaytaradi."
                      : "Bu buyurtma mahsuloti almashtirilmoqda — mijozdan olinib marketga qaytariladi (puli o'zgarmaydi)."}
                  </p>
                  {linked ? (
                    <button
                      onClick={() =>
                        navigate(
                          buildAdminPath("orders/order-detail/" + linked.id)
                        )
                      }
                      className="bp-focus group flex w-full cursor-pointer flex-col gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 px-4 py-3.5 text-left text-bp-text transition-[border-color,box-shadow] hover:border-bp-focus hover:shadow-bp-hover"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-bp-muted">
                            {isNew
                              ? "Almashtirilayotgan eski buyurtma:"
                              : "Almashtirish buyurtmasi:"}
                          </span>
                          <span className="bp-num text-base font-bold text-bp-text">
                            #{linked.order_number}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-bp-warn transition-all group-hover:gap-2">
                          Ochish <ArrowRight className="size-3.5" />
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-bp-muted">
                        <span className="bp-num flex items-center gap-1">
                          <Calendar className="size-3" /> {fmt(linked.created_at)}
                        </span>
                        {linked.customer?.name && (
                          <span className="flex items-center gap-1">
                            <User className="size-3" /> {linked.customer.name}
                          </span>
                        )}
                        {linked.items?.length ? (
                          <span className="flex min-w-0 items-center gap-1">
                            <Package className="size-3 shrink-0" />
                            <span className="truncate">
                              {linked.items
                                .map(
                                  (i: any) =>
                                    `${i.product?.name ?? "—"} x${i.quantity}`
                                )
                                .join(", ")}
                            </span>
                          </span>
                        ) : null}
                        <span className="bp-num font-bold text-bp-text">
                          {Number(linked.total_price || 0).toLocaleString()} so'm
                        </span>
                      </div>
                    </button>
                  ) : (
                    <div className="text-xs italic text-bp-muted">
                      {isNew
                        ? "Eski buyurtma ma'lumoti topilmadi."
                        : "Almashtirish buyurtmasi hali bog'lanmagan."}
                    </div>
                  )}
                  {!isNew && d.old_product_returned_at && (
                    <p className="m-0 text-xs text-bp-ok">
                      Marketga qaytarildi: {fmt(d.old_product_returned_at)}
                    </p>
                  )}
                </div>
              </div>
            );
          })()}

        {/* Main Content */}
        <div className="grid grid-cols-1 items-start gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* Left Column - Order Details */}
          <div className="flex min-w-0 flex-col gap-4 md:gap-5">
            {/* Order Items */}
            <Details
              items={data?.data?.items}
              to_be_paid={data?.data?.to_be_paid}
              extra_cost_net={data?.data?.extra_cost_net}
              paid_amount={data?.data?.paid_amount}
              total_price={data?.data?.total_price}
              marketId={data?.data?.market?.id}
              comment={data?.data?.comment}
              deleveryStatus={data?.data?.where_deliver}
              status={data?.data?.status}
              elchiLocked={elchiLocked}
            />

            {/* QR Code */}
            {token && (
              <div className="rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
                <div className="flex items-center gap-3 border-b border-bp-border px-5 py-4 max-md:px-4">
                  <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px]">
                    <QrCode className="size-[18px]" />
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                      QR Kod
                    </h3>
                    <p className="m-0 text-xs text-bp-muted">
                      Buyurtmani tasdiqlash uchun skanerlang
                    </p>
                  </div>
                </div>
                <div className="flex justify-center p-6">
                  <div className="inline-flex rounded-bp-in border border-bp-border bg-white p-4">
                    <QRCode
                      size={160}
                      value={token}
                      bgColor="#ffffff"
                      fgColor="#000000"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column - Customer & Shipping Info */}
          <div className="flex min-w-0 flex-col gap-4 md:gap-5">
            {/* Order Meta — sanalar, operator, ID, logistika */}
            <OrderMeta order={data?.data} role={currentRole} />

            {/* Customer Details */}
            <CustomerDetail customer={data?.data?.customer} canEdit={canEditDetails} />

            {/* Shipping Address - Order dan manzil olish */}
            <ShippingAddress
              address={data?.data?.address || data?.data?.customer?.address}
              districtId={data?.data?.district_id || data?.data?.customer?.district_id}
              id={data?.data?.id}
              isOrderAddress={true}
              canEdit={canEditDetails}
            />

            {/* Courier Info */}
            {data?.data?.post?.courier && (
              <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
                <div className="border-b border-bp-border px-5 py-4 max-md:px-4">
                  <div className="flex items-center gap-3">
                    <div className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] ${TONE_SOFT.orange}`}>
                      <Truck className="size-[18px]" />
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                        {t("detail.courier")}
                      </h3>
                      <p className="m-0 text-xs text-bp-muted">
                        Yetkazib beruvchi ma'lumotlari
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-2.5 px-5 pb-[18px] pt-3.5 max-md:px-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-bp-muted">
                      {t("detail.courierName")}
                    </span>
                    <span className="text-right text-sm font-semibold text-bp-text">
                      {data?.data?.post?.courier?.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-bp-muted">
                      {t("detail.courierPhone")}
                    </span>
                    <a
                      href={`tel:${data?.data?.post?.courier?.phone_number}`}
                      className="bp-num bp-focus text-sm font-semibold text-bp-brand-ink hover:text-bp-link-hover hover:underline"
                    >
                      {formatPhone(data?.data?.post?.courier?.phone_number)}
                    </a>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Order Tracking History — gorizontal timeline, faqat admin/superadmin uchun */}
        {id && (currentRole === "superadmin" || currentRole === "admin") && (
          <div className="min-w-0">
            <OrderTracking orderId={id} />
          </div>
        )}
      </div>

      {/* Rollback Modal */}
      {rollbackModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-bp-scrim p-6 max-md:items-end max-md:p-0" onClick={() => setRollbackModalOpen(false)}>
          <div
            className="flex max-h-[calc(100dvh-48px)] w-full max-w-[460px] flex-col overflow-y-auto rounded-2xl border border-bp-border bg-bp-card text-bp-text shadow-bp-pop max-md:max-h-[88dvh] max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-3xl max-md:border-0 max-md:bg-bp-main"
            onClick={(e) => e.stopPropagation()}
          >
            <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden" />
            {/* Header */}
            <div className="border-b border-bp-border pb-4 pl-6 pr-5 pt-5 max-md:border-0 max-md:px-4 max-md:pb-3 max-md:pt-2.5">
              <div className="flex items-start justify-between gap-3 max-md:items-center">
                <div className="flex min-w-0 items-start gap-3 max-md:items-center">
                  <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-bad-soft text-bp-danger">
                    <RotateCcw className="size-[18px]" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1 max-md:gap-0.5">
                    <h3 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">Rollback</h3>
                    <p className="m-0 text-[13px] text-bp-muted">
                      Buyurtmani qaysi holatga qaytarish?
                    </p>
                  </div>
                </div>
                <button onClick={() => setRollbackModalOpen(false)} className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-muted transition-colors hover:bg-bp-sub hover:text-bp-text max-md:size-10 max-md:border max-md:border-bp-line max-md:bg-bp-card max-md:text-bp-text">
                  <X className="size-[18px]" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex flex-col gap-4 px-6 py-5 max-md:gap-3.5 max-md:px-4 max-md:pb-4 max-md:pt-1">
              {/* Step 1: Asosiy tanlov */}
              <div className="flex flex-col gap-2.5">
                <p className="m-0 text-[13px] font-semibold text-bp-text">Qaytarish holati</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => setRollbackTarget("waiting")}
                    className={`bp-focus flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1 rounded-bp-in text-bp-text transition-colors max-md:min-h-24 ${
                      rollbackTarget === "waiting"
                        ? "border-2 border-bp-focus bg-bp-brand-soft p-[11px] [&>svg]:text-bp-brand-ink"
                        : "border border-bp-line bg-bp-card p-3 hover:border-bp-line-hover [&>svg]:text-bp-muted"
                    }`}
                  >
                    <Clock className="size-5" />
                    <span className="text-sm font-semibold">Kutilmoqda</span>
                    <span className="text-center text-xs text-bp-muted">Qayta sotish uchun</span>
                  </button>
                  <button
                    onClick={() => setRollbackTarget("cancelled")}
                    className={`bp-focus flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1 rounded-bp-in text-bp-text transition-colors max-md:min-h-24 ${
                      rollbackTarget === "cancelled"
                        ? "border-2 border-bp-danger bg-bp-bad-soft p-[11px] [&>svg]:text-bp-danger"
                        : "border border-bp-line bg-bp-card p-3 hover:border-bp-line-hover [&>svg]:text-bp-muted"
                    }`}
                  >
                    <XCircle className="size-5" />
                    <span className="text-sm font-semibold">Bekor qilish</span>
                    <span className="text-center text-xs text-bp-muted">Buyurtma qaytgan</span>
                  </button>
                </div>
              </div>

              {/* Bekor qilingan pochtaga qo'shish checkbox (faqat bekor qilish tanlansa) */}
              {rollbackTarget !== "waiting" && (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-bp-in border px-3.5 py-3 transition-colors ${
                    addToCancelledPost
                      ? "border-bp-focus bg-bp-brand-soft"
                      : "border-bp-line bg-bp-card hover:border-bp-line-hover"
                  }`}
                  onClick={() => setAddToCancelledPost(!addToCancelledPost)}
                >
                  <div className={`mt-px flex size-5 shrink-0 items-center justify-center rounded-[5px] border-2 transition-colors ${
                    addToCancelledPost
                      ? "border-bp-primary bg-bp-primary"
                      : "border-bp-line bg-bp-card"
                  }`}>
                    {addToCancelledPost && (
                      <svg className="size-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <p className="m-0 text-sm font-semibold text-bp-text">Bekor qilingan pochtaga qo'shish</p>
                    <p className="m-0 text-xs text-bp-muted">Kurier pochtasiga biriktiriladi va qaytariladi</p>
                  </div>
                </label>
              )}

              {/* Ogohlantirish */}
              <div className="flex items-start gap-2.5 rounded-bp-in bg-bp-warn-soft px-3.5 py-3 text-bp-warn">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <p className="m-0 text-[13px] leading-normal">
                  {rollbackTarget === "waiting"
                    ? "Kassa hisoblar orqaga qaytariladi va buyurtma qayta sotish uchun kutilmoqda holatiga o'tadi."
                    : addToCancelledPost
                    ? "Kassa hisoblar qaytariladi va buyurtma kurierning qaytarilgan pochtasiga qo'shiladi."
                    : "Kassa hisoblar qaytariladi va buyurtma bekor qilingan holatga o'tadi."}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-auto flex items-center justify-end gap-2.5 border-t border-bp-border bg-bp-strip px-6 py-4 max-md:sticky max-md:bottom-0 max-md:grid max-md:grid-cols-2 max-md:bg-bp-main max-md:px-4 max-md:pb-[calc(16px+env(safe-area-inset-bottom,0px))] max-md:pt-3">
              <Button
                variant="secondary"
                onClick={() => setRollbackModalOpen(false)}
                className="max-md:h-12 max-md:w-full"
              >
                Bekor qilish
              </Button>
              <Button
                variant={rollbackTarget === "waiting" ? "primary" : "danger-solid"}
                onClick={confirmRollback}
                disabled={rollbackOrder.isPending}
                className="min-w-[112px] max-md:h-12 max-md:w-full"
              >
                {rollbackOrder.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  "Tasdiqlash"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Tariff Edit Modal */}
      {tariffModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-bp-scrim p-6 max-md:items-end max-md:p-0" onClick={closeTariffEdit}>
          <div
            className="flex max-h-[calc(100dvh-48px)] w-full max-w-[560px] flex-col overflow-y-auto rounded-2xl border border-bp-border bg-bp-card text-bp-text shadow-bp-pop max-md:max-h-[88dvh] max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-3xl max-md:border-0 max-md:bg-bp-main"
            onClick={(e) => e.stopPropagation()}
          >
            <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden" />
            {/* Header */}
            <div className="border-b border-bp-border px-[22px] py-[18px] max-md:border-0 max-md:px-4 max-md:pb-3 max-md:pt-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px]">
                    <Truck className="size-[18px]" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h3 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">Yetkazib berish sozlamalari</h3>
                    <p className="m-0 text-[13px] text-bp-muted">
                      {data?.data?.customer?.name} — <span className="bp-num font-bold text-bp-text">{Number(data?.data?.total_price || 0).toLocaleString("uz-UZ")} so'm</span>
                    </p>
                  </div>
                </div>
                <button onClick={closeTariffEdit} className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-muted transition-colors hover:bg-bp-sub hover:text-bp-text max-md:size-10 max-md:border max-md:border-bp-line max-md:bg-bp-card max-md:text-bp-text">
                  <X className="size-[18px]" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex flex-col gap-[18px] px-[22px] py-5 max-md:gap-3.5 max-md:px-4 max-md:pb-4 max-md:pt-1">
              {/* Yetkazib berish joyi tanlash */}
              <div className="flex flex-col gap-2">
                <label className="block text-[13px] font-semibold text-bp-text">
                  Qayerga yetkaziladi?
                </label>
                {elchiLocked && (
                  <p className="m-0 text-xs text-bp-muted">
                    Buyurtma Elchi'ga topshirilgan — yetkazish turi Elchi'da,
                    bu yerda o'zgarmaydi. Tariflarni o'zgartirish mumkin.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3 max-md:gap-2.5">
                  <button
                    type="button"
                    disabled={elchiLocked}
                    onClick={() => handleWhereDeliverChange("center")}
                    className={`bp-focus flex cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 items-center justify-center gap-2.5 rounded-bp-in p-3.5 transition-colors max-md:min-h-16 max-md:flex-col max-md:gap-1 max-md:p-2.5 ${
                      editWhereDeliver === "center"
                        ? "border-[1.5px] border-blue-600 bg-blue-100 dark:border-blue-300 dark:bg-blue-500/15"
                        : "border border-bp-line bg-bp-card hover:border-bp-line-hover"
                    }`}
                  >
                    <Store className={`size-5 shrink-0 ${editWhereDeliver === "center" ? "text-blue-600 dark:text-blue-300" : "text-bp-faint"}`} />
                    <div className="text-left max-md:text-center">
                      <p className={`m-0 text-sm font-bold ${editWhereDeliver === "center" ? "text-blue-700 dark:text-blue-300" : "text-bp-text"}`}>
                        Markazga
                      </p>
                      <p className="bp-num m-0 text-xs text-bp-faint">{marketTariffCenter.toLocaleString()} so'm</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={elchiLocked}
                    onClick={() => handleWhereDeliverChange("address")}
                    className={`bp-focus flex cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 items-center justify-center gap-2.5 rounded-bp-in p-3.5 transition-colors max-md:min-h-16 max-md:flex-col max-md:gap-1 max-md:p-2.5 ${
                      editWhereDeliver === "address"
                        ? "border-[1.5px] border-orange-600 bg-orange-100 dark:border-orange-300 dark:bg-orange-500/15"
                        : "border border-bp-line bg-bp-card hover:border-bp-line-hover"
                    }`}
                  >
                    <Home className={`size-5 shrink-0 ${editWhereDeliver === "address" ? "text-orange-600 dark:text-orange-300" : "text-bp-faint"}`} />
                    <div className="text-left max-md:text-center">
                      <p className={`m-0 text-sm font-bold ${editWhereDeliver === "address" ? "text-orange-700 dark:text-orange-300" : "text-bp-text"}`}>
                        Uyga
                      </p>
                      <p className="bp-num m-0 text-xs text-bp-faint">{marketTariffHome.toLocaleString()} so'm</p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Tarif ma'lumotlari */}
              <div className="bp-num grid grid-cols-2 gap-3 max-md:gap-2.5">
                <div className="flex items-center justify-between gap-2 rounded-bp-in bg-blue-100 px-3 py-2.5 dark:bg-blue-500/15 max-md:flex-col max-md:items-start max-md:gap-0.5">
                  <span className="text-xs text-bp-muted">Pochta min</span>
                  <span className="text-sm font-bold text-bp-text">{standardTariff.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-bp-in bg-orange-100 px-3 py-2.5 dark:bg-orange-500/15 max-md:flex-col max-md:items-start max-md:gap-0.5">
                  <span className="text-xs text-bp-muted">{isOnTheRoad ? "Kurier tarifi" : "Kurier min"}</span>
                  <span className="text-sm font-bold text-bp-text">{courierMinTariff.toLocaleString()}</span>
                </div>
              </div>

              {/* Tariflar */}
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label className="block text-[13px] font-semibold text-bp-text">
                    Pochta tarifi
                  </label>
                  <InputNumber
                    min={standardTariff}
                    value={tariffMarket}
                    onChange={(v) => setTariffMarket(v)}
                    className="!w-full [&_input]:tabular-nums"
                    placeholder={standardTariff.toLocaleString()}
                    formatter={(value) => value ? `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, " ") : ""}
                    parser={(value) => Number(value!.replace(/\s/g, ""))}
                    size="large"
                    status={isTariffInvalid || isMarketBelowStandard ? "error" : undefined}
                    style={{ width: "100%", height: 48 }}
                  />
                  <p className="bp-num m-0 text-xs text-bp-faint">Minimum: {standardTariff.toLocaleString()} so'm</p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="block text-[13px] font-semibold text-bp-text">
                    Kurier tarifi
                  </label>
                  <InputNumber
                    min={courierMinTariff}
                    value={tariffCourier}
                    onChange={(v) => setTariffCourier(v)}
                    className="!w-full [&_input]:tabular-nums"
                    placeholder={courierMinTariff.toLocaleString()}
                    formatter={(value) => value ? `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, " ") : ""}
                    parser={(value) => Number(value!.replace(/\s/g, ""))}
                    size="large"
                    status={isCourierBelowStandard ? "error" : undefined}
                    style={{ width: "100%", height: 48 }}
                  />
                  <p className="bp-num m-0 text-xs text-bp-faint">Minimum: {courierMinTariff.toLocaleString()} so'm</p>
                </div>
              </div>

              {/* Validatsiya ogohlantirishlari */}
              {(isMarketBelowStandard || isCourierBelowStandard || isTariffInvalid) && (
                <div className="flex flex-col gap-2">
                  {isMarketBelowStandard && (
                    <div className="flex items-start gap-2 rounded-bp-in bg-bp-bad-soft px-3 py-2.5 text-bp-bad">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <p className="m-0 text-[13px] leading-normal">
                        Pochta tarifi <span className="bp-num font-semibold">{standardTariff.toLocaleString()}</span> so'mdan kam bo'lishi mumkin emas
                      </p>
                    </div>
                  )}
                  {isCourierBelowStandard && (
                    <div className="flex items-start gap-2 rounded-bp-in bg-bp-bad-soft px-3 py-2.5 text-bp-bad">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <p className="m-0 text-[13px] leading-normal">
                        Kurier tarifi {isOnTheRoad ? "tayinlangan kurier" : "viloyatdagi kurierlar"} tarifidan (<span className="bp-num font-semibold">{courierMinTariff.toLocaleString()}</span> so'm) kam bo'lishi mumkin emas
                      </p>
                    </div>
                  )}
                  {isTariffInvalid && (
                    <div className="flex items-start gap-2 rounded-bp-in bg-bp-bad-soft px-3 py-2.5 text-bp-bad">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <p className="m-0 text-[13px] leading-normal">
                        Pochta tarifi kurier tarifidan kam bo'lishi mumkin emas
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-start gap-2 rounded-bp-in bg-bp-warn-soft px-3 py-2.5 text-bp-warn">
                <AlertCircle className="mt-px size-4 shrink-0" />
                <p className="m-0 text-xs leading-normal">
                  Bo'sh qoldirilsa pochta uchun {standardTariff.toLocaleString()} so'm, kurier uchun o'z tarifi ishlatiladi
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-auto flex items-center justify-end gap-2.5 border-t border-bp-border bg-bp-strip px-[22px] py-4 max-md:sticky max-md:bottom-0 max-md:grid max-md:grid-cols-2 max-md:bg-bp-main max-md:px-4 max-md:pb-[calc(16px+env(safe-area-inset-bottom,0px))] max-md:pt-3">
              <Button
                variant="secondary"
                onClick={closeTariffEdit}
                className="max-md:h-12 max-md:w-full"
              >
                Bekor qilish
              </Button>
              <Button
                variant="primary"
                onClick={handleTariffSave}
                disabled={updateOrders.isPending || hasValidationError}
                className="min-w-[104px] max-md:h-12 max-md:w-full"
              >
                {updateOrders.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  "Saqlash"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default memo(OrderDetails);
