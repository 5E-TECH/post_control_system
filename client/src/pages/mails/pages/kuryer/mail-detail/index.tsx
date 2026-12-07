import { memo, useEffect, useState, useMemo, useCallback } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { usePost, post } from "../../../../../shared/api/hooks/usePost";
import { normalizeQrToken } from "../../../../../shared/helpers/normalizeQrToken";
import ReplacementBadge from "../../../../../shared/components/replacement-badge";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import { useTranslation } from "react-i18next";
import { buildAdminPath } from "../../../../../shared/const";
import { useCourierOrderScanner } from "../../../../../shared/components/courier-order-scanner";
import { CourierCameraScanner } from "../../../../../shared/components/courier-camera-scanner";
import {
  ArrowLeft,
  Phone,
  MapPin,
  Truck,
  Home,
  Calendar,
  Package,
  CheckCircle2,
  Loader2,
  User,
  Search,
  Check,
  ScanLine,
  XCircle,
  CheckCircle,
  RefreshCw,
  Camera,
} from "../../../../../shared/ui/icons";
import { Button, TONE_SOFT, cx } from "../../../../../shared/ui/bp";

/** Oq karta (dizayn «%CARD%»). */
const CARD =
  "rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card";

const CourierMailDetail = () => {
  const { t } = useTranslation("mails");
  const regionName = useSelector((state: RootState) => state.region);
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { getPostById, receivePost, requestOrderReturnByCourier } = usePost();
  const { mutate: receivePostsByPostId, isPending } = receivePost();
  const { mutate: requestReturn, isPending: isReturning } =
    requestOrderReturnByCourier;
  const { handleSuccess, handleApiError } = useApiNotification();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  // Telefon-kamera skaneri modali (hardware skaner esa doim fonda ishlaydi)
  const [cameraOpen, setCameraOpen] = useState(false);

  // Dynamic fetching based on status
  const [params] = useSearchParams();
  const status = params.get("status");

  let endpoint = "";
  let condition = false;

  if (status === "received") {
    endpoint = "";
    condition = true;
  } else if (["canceled", "canceled_received"].includes(status as string)) {
    endpoint = "rejected/";
    condition = true;
  } else {
    endpoint = "";
    condition = true;
  }

  const { data, isLoading, refetch } = getPostById(
    id as string,
    endpoint,
    condition,
  );
  const postData = data?.data?.allOrdersByPostId || [];
  const postInfo = data?.data?.post;
  const postStatus: string | undefined = postInfo?.status;

  // Skaner va return-request tugmasi faqat SENT (yo'lda) post uchun aktiv bo'ladi.
  // Qabul qilingan/eski pochtada esa kuryer faqat ko'rish rejimida —
  // buyurtmalarni faqat o'qiy oladi.
  const isSentPost = postStatus === "sent";

  // ON_THE_ROAD buyurtmalar manifesti — skanerni client-side optimistik
  // tekshirish uchun (token -> {id, mijoz ismi}). normalizeQrToken server bilan
  // bir xil. getPostsOrders SENT+kuryer uchun faqat ON_THE_ROAD qaytaradi.
  const scanManifest = useMemo(() => {
    const m = new Map<string, { id: string; name: string | null }>();
    if (Array.isArray(postData)) {
      for (const o of postData) {
        if (o?.status === "on the road" && o?.qr_code_token) {
          m.set(normalizeQrToken(o.qr_code_token), {
            id: o.id,
            name: o?.customer?.name ?? null,
          });
        }
      }
    }
    return m;
  }, [postData]);

  // Optimistik: skanerlangan buyurtmani DARROV cache'dan (ro'yxatdan) olib
  // tashlaymiz — qator ko'zga ko'rinib yo'qoladi, refetch kutilmaydi. Xato
  // bo'lsa scanner refetch chaqiradi va buyurtma qaytadi (retract).
  const removeOrderFromCache = useCallback(
    (orderId: string) => {
      queryClient.setQueriesData<any>({ queryKey: [post, id] }, (old: any) => {
        if (!old?.data?.allOrdersByPostId) return old;
        return {
          ...old,
          data: {
            ...old.data,
            allOrdersByPostId: old.data.allOrdersByPostId.filter(
              (o: any) => o.id !== orderId,
            ),
          },
        };
      });
    },
    [queryClient, id],
  );

  const { feedback, successCount, errorCount, lastReceived, receiveByToken } =
    useCourierOrderScanner({
      enabled: isSentPost,
      manifest: scanManifest,
      onOptimisticReceive: removeOrderFromCache,
      refetch,
      onPostReceived: () => {
        // Pochta to'liq qabul qilindi (SERVER tasdig'i) — qisqa muddatdan keyin orqaga
        setTimeout(() => {
          navigate(buildAdminPath("courier-mails"));
        }, 1500);
      },
    });

  useEffect(() => {
    if (postData?.length > 0) {
      setSelectedIds(postData.map((item: any) => item.id));
    }
  }, [postData]);

  const hideSend = regionName.hideSend;

  const toggleSelect = (orderId: string) => {
    setSelectedIds((prev) =>
      prev.includes(orderId)
        ? prev.filter((item) => item !== orderId)
        : [...prev, orderId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === postData.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(postData.map((item: any) => item.id));
    }
  };

  const handleReceive = () => {
    if (selectedIds.length === 0) {
      handleApiError(null, "Kamida bitta buyurtma tanlang");
      return;
    }

    receivePostsByPostId(
      { id: id as string, data: { order_ids: selectedIds } },
      {
        onSuccess: () => {
          handleSuccess("Pochtalar muvaffaqiyatli qabul qilindi");
          navigate(buildAdminPath("courier-mails"));
        },
        onError: (err: any) =>
          handleApiError(err, "Pochtalarni qabul qilishda xatolik yuz berdi"),
      }
    );
  };

  const handleBack = () => {
    navigate(-1);
  };

  // Yangi (SENT) pochtada hali skanerlanmagan buyurtmani "kelmagan" deb belgilash —
  // serverga qaytarish so'rovi yuboriladi, buyurtma WAITING ga o'tadi.
  // Agar oxirgisi bo'lsa, post ham RECEIVED bo'ladi va orqaga qaytamiz.
  const handleRequestReturn = (orderId: string) => {
    requestReturn(orderId, {
      onSuccess: (res: any) => {
        handleSuccess("Qaytarish so'rovi yuborildi");
        if (res?.data?.postReceived) {
          setTimeout(() => {
            navigate(buildAdminPath("courier-mails"));
          }, 800);
        } else {
          refetch();
        }
      },
      onError: (err: any) =>
        handleApiError(err, "Qaytarish so'rovini yuborishda xatolik"),
    });
  };

  // Filter orders by search
  const filteredOrders = postData.filter((order: any) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      order?.customer?.name?.toLowerCase().includes(query) ||
      order?.customer?.phone_number?.includes(query) ||
      (order?.district?.name || order?.customer?.district?.name)?.toLowerCase().includes(query)
    );
  });

  // Calculate totals
  const totalPrice = postData.reduce(
    (sum: number, order: any) => sum + (Number(order?.total_price) || 0),
    0
  );
  const selectedPrice = postData
    .filter((order: any) => selectedIds.includes(order.id))
    .reduce(
      (sum: number, order: any) => sum + (Number(order?.total_price) || 0),
      0
    );

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat("uz-UZ").format(price);
  };

  const formatDate = (timestamp: string | number) => {
    if (!timestamp) return "-";
    const date = new Date(Number(timestamp));
    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear();
    const hours = date.getHours().toString().padStart(2, "0");
    const minutes = date.getMinutes().toString().padStart(2, "0");
    return `${day}.${month}.${year} ${hours}:${minutes}`;
  };

  const formatPhone = (phone: string) => {
    if (!phone) return "";
    return phone
      .replace(/\D/g, "")
      .replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, "+$1 $2 $3 $4 $5");
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[560px] items-center justify-center">
        <Loader2 className="size-10 animate-spin text-bp-brand-ink" />
      </div>
    );
  }

  return (
    <div className="w-full text-bp-text">
      <div className="mx-auto flex max-w-screen-xl flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleBack}
            className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h1 className="m-0 truncate text-xl font-bold leading-tight tracking-[-0.02em] text-bp-text">
              {regionName.regionName} {t("buyurtmalari")}
            </h1>
            <p className="bp-num m-0 text-[13px] text-bp-muted">
              {postData.length} ta buyurtma
            </p>
          </div>
        </div>

        {/* Skaner + jami — kompyuterda bir qatorda (dizayn «CourierMailDetailDesk») */}
        <div
          className={cx(
            "flex flex-col gap-4",
            isSentPost &&
              "xl:grid xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:items-stretch",
          )}
        >
        {/* Scanner Banner — faqat SENT pochta uchun */}
        {isSentPost && (
          <div className="flex flex-col overflow-hidden rounded-bp-card border border-bp-border shadow-bp-card">
            <div className={cx("flex flex-1 items-start gap-3 px-3.5 py-3", TONE_SOFT.emerald)}>
              <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-bp-card">
                <ScanLine className="size-5" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <p className="m-0 text-[13px] font-bold leading-[1.3]">
                  Skaner aktiv — buyurtmani QR kod orqali qabul qiling
                </p>
                <p className="m-0 text-xs leading-[1.35]">
                  Har skanerlashda 1 ta buyurtma qabul qilinadi.
                  Oxirgisida pochta avtomatik yopiladi.
                </p>
                <div className="mt-1 inline-flex h-6 max-w-full items-center gap-1.5 self-start whitespace-nowrap rounded-bp-pill bg-bp-card px-2.5 text-xs">
                  <span className="font-bold tabular-nums">
                    ✓ {successCount}
                    {errorCount > 0 ? `  ✗ ${errorCount}` : ""}
                  </span>
                  {lastReceived?.customer_name && (
                    <span className="truncate max-w-[160px]">
                      {lastReceived.customer_name}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {/* Telefon kamerasi bilan skanerlash — hardware skaner ham fonda ishlaydi */}
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="bp-focus flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 border-t border-bp-border bg-bp-card px-4 text-sm font-bold text-emerald-700 transition-colors hover:bg-bp-strip active:bg-bp-sub dark:text-emerald-300"
            >
              <Camera className="size-5" />
              Telefon kamerasi bilan skanerlash
            </button>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className={cx(CARD, "flex flex-col gap-1.5 px-3.5 py-3")}>
            <div className="flex items-center gap-1.5">
              <Package className="size-4 shrink-0 text-blue-600 dark:text-blue-300" />
              <span className="text-xs text-bp-muted">
                Jami summa
              </span>
            </div>
            <p className="m-0 text-[17px] font-bold tabular-nums text-bp-text">
              {formatPrice(totalPrice)}{" "}
              <span className="text-xs font-normal text-bp-muted">so'm</span>
            </p>
          </div>

          <div className={cx(CARD, "flex flex-col gap-1.5 px-3.5 py-3")}>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="size-4 shrink-0 text-bp-ok" />
              <span className="text-xs text-bp-muted">
                {isSentPost ? "Tanlangan" : "Qabul qilingan"}
              </span>
            </div>
            <p className="m-0 text-[17px] font-bold tabular-nums text-bp-ok">
              {isSentPost ? selectedIds.length : postData.length}{" "}
              <span className="text-xs font-normal text-bp-muted">
                / {postData.length} ta
              </span>
            </p>
          </div>
        </div>
        </div>

        {/* ============ FULL-SCREEN VISUAL FEEDBACK OVERLAY ============
            Bugungi buyurtmalar va pochta tekshirish skanerlari kabi —
            butun ekranni qoplaydigan katta vizual feedback. */}
        {isSentPost && feedback.show && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none">
            <div
              className={`absolute inset-0 bg-bp-page/85 transition-opacity duration-200 ${
                feedback.type === "success"
                  ? "bg-linear-to-b from-green-500/25 to-green-500/25"
                  : feedback.type === "warning"
                    ? "bg-linear-to-b from-amber-500/30 to-amber-500/30"
                    : "bg-linear-to-b from-red-700/30 to-red-700/30"
              }`}
            />
            <div className="relative flex flex-col items-center justify-center scan-feedback-anim px-6">
              <div
                className={`flex size-40 items-center justify-center rounded-full shadow-2xl md:size-52 ${
                  feedback.type === "success"
                    ? "bg-green-600 shadow-green-500/30"
                    : feedback.type === "warning"
                      ? "bg-amber-500 shadow-amber-500/30"
                      : "bg-red-700 shadow-red-700/30"
                }`}
              >
                {feedback.type === "success" ? (
                  <CheckCircle
                    className="size-24 text-white md:size-32"
                    strokeWidth={2.5}
                  />
                ) : feedback.type === "warning" ? (
                  <RefreshCw
                    className="size-24 text-white md:size-32"
                    strokeWidth={2.5}
                  />
                ) : (
                  <XCircle
                    className="size-24 text-white md:size-32"
                    strokeWidth={2.5}
                  />
                )}
              </div>
              {feedback.message && (
                <p
                  className={`m-0 mt-6 max-w-md text-center text-2xl font-bold leading-[1.3] md:text-3xl ${
                    feedback.type === "success"
                      ? "text-green-700 dark:text-green-300"
                      : feedback.type === "warning"
                        ? "text-amber-800 dark:text-amber-300"
                        : "text-red-700 dark:text-red-300"
                  }`}
                >
                  {feedback.message}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Qidiruv + «Hammasini tanlash» — kompyuterda bir qatorda */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
        {/* Search */}
        <div className="min-w-0 lg:flex-1">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-bp-faint" />
            <input
              type="text"
              placeholder="Mijoz ismi, telefon yoki tuman..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-11 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:text-[15px]"
            />
          </div>
        </div>

        {/* Select All */}
        {isSentPost && !hideSend && postData.length > 0 && (
          <div className="flex items-center justify-between gap-2.5 lg:flex-none">
            <button
              onClick={toggleSelectAll}
              className="bp-focus flex min-h-11 cursor-pointer items-center gap-2.5 rounded-bp-seg px-1 text-sm text-bp-muted"
            >
              <div
                className={`flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border-2 transition-colors ${
                  selectedIds.length === postData.length
                    ? "border-bp-primary bg-bp-primary"
                    : "border-bp-faint"
                }`}
              >
                {selectedIds.length === postData.length && (
                  <Check className="size-3.5 text-white" />
                )}
              </div>
              <span>Hammasini tanlash</span>
            </button>
            {selectedIds.length > 0 && (
              <span className="whitespace-nowrap text-sm font-bold tabular-nums text-bp-brand-ink">
                {formatPrice(selectedPrice)} so'm
              </span>
            )}
          </div>
        )}
        </div>

        {/* Orders List */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredOrders.length === 0 ? (
            <div className={cx(CARD, "flex flex-col items-center gap-2 px-6 py-10 text-center lg:col-span-2")}>
              <span className="mb-1 flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
                <Package className="size-7" />
              </span>
              <p className="m-0 text-base font-bold text-bp-text">
                {searchQuery
                  ? "Buyurtma topilmadi"
                  : "Buyurtmalar mavjud emas"}
              </p>
            </div>
          ) : (
            filteredOrders.map((order: any) => {
              const isSelected = selectedIds.includes(order.id);
              // SENT pochta uchun: checkbox + tanlash imkoni
              // RECEIVED pochta uchun: checkbox yo'q, return-request tugma
              const showCheckbox = isSentPost && !hideSend;
              const allowSelectClick = showCheckbox;
              const orderReturnRequested = Boolean(order?.return_requested);

              return (
                <div
                  key={order.id}
                  onClick={() => allowSelectClick && toggleSelect(order.id)}
                  className={`${CARD} flex flex-col overflow-hidden transition-[box-shadow,transform] ${
                    allowSelectClick ? "cursor-pointer active:scale-[0.99]" : ""
                  } ${
                    isSelected && allowSelectClick
                      ? "ring-2 ring-bp-focus"
                      : ""
                  } ${
                    orderReturnRequested
                      ? "ring-2 ring-amber-600! bg-amber-100! dark:ring-amber-300! dark:bg-amber-500/15!"
                      : ""
                  }`}
                >
                  {/* Top: Checkbox + Customer Info */}
                  <div className="flex items-start gap-3 p-3.5">
                    {showCheckbox && (
                      <div
                        className={`flex size-6 shrink-0 items-center justify-center rounded-[7px] border-2 transition-colors ${
                          isSelected
                            ? "border-bp-primary bg-bp-primary"
                            : "border-bp-faint"
                        }`}
                      >
                        {isSelected && <Check className="size-4 text-white" />}
                      </div>
                    )}

                    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                      {/* Customer Name & Phone */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.blue)}>
                            <User className="size-4" />
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <h3 className="m-0 truncate text-sm font-semibold text-bp-text">
                                {order?.customer?.name || "Noma'lum"}
                              </h3>
                              <ReplacementBadge order={order} />
                            </div>
                            {/* Bosish maydoni 36px (yuqoriga kengaygan) — dizayndagidek */}
                            <a
                              href={`tel:${order?.customer?.phone_number}`}
                              onClick={(e) => e.stopPropagation()}
                              className="-mt-3 inline-flex min-h-9 items-end gap-1.5 self-start pb-[3px] text-xs text-bp-muted tabular-nums no-underline hover:text-bp-link-hover"
                            >
                              <Phone className="size-[13px] shrink-0 text-bp-ok" />
                              {formatPhone(order?.customer?.phone_number)}
                            </a>
                          </div>
                        </div>

                        {/* Price */}
                        <div className="flex shrink-0 flex-col items-end">
                          <p className="m-0 text-sm font-bold tabular-nums text-bp-text">
                            {formatPrice(Number(order?.total_price) || 0)}
                          </p>
                          <p className="m-0 text-xs text-bp-muted">so'm</p>
                        </div>
                      </div>

                      {/* Info Row */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-bp-muted">
                        {/* District */}
                        <div className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                          <span>{order?.district?.name || order?.customer?.district?.name || "-"}</span>
                        </div>

                        {/* Delivery Type */}
                        <div
                          className={`inline-flex h-[22px] items-center gap-1 rounded-bp-seg px-2 font-semibold ${
                            order?.where_deliver === "address"
                              ? TONE_SOFT.orange
                              : TONE_SOFT.blue
                          }`}
                        >
                          {order?.where_deliver === "address" ? (
                            <Home className="size-3" />
                          ) : (
                            <Truck className="size-3" />
                          )}
                          <span>
                            {order?.where_deliver === "address"
                              ? "Uyga"
                              : "Markazga"}
                          </span>
                        </div>

                        {/* Date */}
                        <div className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="size-3.5 shrink-0" />
                          <span>{formatDate(order?.created_at)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Return-request action — yangi (SENT) pochta uchun
                      skanerlanmagan ON_THE_ROAD buyurtma ustida ishlaydi */}
                  {isSentPost && order?.status === "on the road" && (
                    <div className="mt-auto border-t border-bp-danger-line">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRequestReturn(order.id);
                        }}
                        disabled={isReturning}
                        className="bp-focus flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 bg-transparent px-3 text-xs font-semibold text-bp-danger transition-colors hover:bg-bp-danger-soft-hover disabled:cursor-not-allowed disabled:text-bp-dis-fg disabled:hover:bg-transparent"
                      >
                        <XCircle className="size-3.5 shrink-0" />
                        Bu buyurtma kelmagan — qaytarish so'rovi
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Button — qo'lda qabul (faqat SENT pochta uchun) */}
        {isSentPost && !hideSend && postData.length > 0 && (
          <div className="flex w-full flex-col gap-2 lg:mx-auto lg:max-w-[520px]">
            <Button
              variant="primary"
              size="lg"
              onClick={handleReceive}
              disabled={isPending || selectedIds.length === 0}
              className="h-14! w-full gap-2! whitespace-normal! text-center [&_svg]:size-5!"
            >
              {isPending ? (
                <>
                  <Loader2 className="size-5 animate-spin" />
                  Qabul qilinmoqda...
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-5" />
                  Tanlangan {selectedIds.length} tasini qo'lda qabul qilish
                </>
              )}
            </Button>
            <p className="m-0 text-center text-xs leading-[1.45] text-bp-muted">
              Yoki har bitta buyurtmani QR skaner orqali qabul qiling — yuqorida "Skaner aktiv" yozuvi
            </p>
          </div>
        )}

        {/* Telefon-kamera skaneri (doimiy) — har QR avtomatik qabul qilinadi */}
        <CourierCameraScanner
          open={cameraOpen}
          onClose={() => setCameraOpen(false)}
          onToken={receiveByToken}
          successCount={successCount}
        />
      </div>
    </div>
  );
};

export default memo(CourierMailDetail);
