import { memo, useEffect, useState, useMemo, useCallback } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { usePost } from "../../../../../shared/api/hooks/usePost";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { useTranslation } from "react-i18next";
import { useRefusedPostScanner } from "../../../../../shared/components/refused-post-scanner";
import { normalizeQrToken } from "../../../../../shared/helpers/normalizeQrToken";
import debounce from "lodash/debounce";
import ReplacementBadge from "../../../../../shared/components/replacement-badge";
import {
  ArrowLeft,
  Search,
  AlertTriangle,
  User,
  Phone,
  MapPin,
  Truck,
  Calendar,
  CheckCircle,
  Loader2,
  Package,
  Store,
  XCircle,
  RefreshCw,
} from "../../../../../shared/ui/icons";
import { EmptyState } from "../../../../../shared/ui/bp";

// Skeleton Loading Component — qator kartasi bilan bir xil o'lcham (sahifa sakramaydi)
const SkeletonCard = () => (
  <div className="animate-pulse rounded-bp-in border border-bp-border bg-bp-card-2 p-3 xl:px-3.5">
    <div className="flex items-center gap-3.5">
      <div className="size-5 shrink-0 rounded-md bg-bp-skel" />
      <div className="grid flex-1 grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <div className="h-3.5 w-24 rounded-md bg-bp-skel" />
        <div className="h-3.5 w-28 rounded-md bg-bp-skel" />
        <div className="h-3.5 w-20 rounded-md bg-bp-skel" />
        <div className="h-3.5 w-16 rounded-md bg-bp-skel" />
        <div className="h-3.5 w-20 rounded-md bg-bp-skel" />
        <div className="h-3.5 w-20 rounded-md bg-bp-skel" />
      </div>
    </div>
  </div>
);

const RefusedMailDetailSkeleton = () => (
  <div className="flex h-full flex-col overflow-hidden text-bp-text">
    <div className="mx-auto flex w-full max-w-screen-2xl flex-1 flex-col gap-4 overflow-hidden px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
      {/* Header Skeleton */}
      <div className="flex shrink-0 flex-col gap-4 md:gap-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="size-10 animate-pulse rounded-bp-ctl bg-bp-skel" />
            <div className="size-11 animate-pulse rounded-[10px] bg-bp-skel" />
            <div>
              <div className="h-6 w-56 animate-pulse rounded-md bg-bp-skel" />
              <div className="mt-2 h-3.5 w-32 animate-pulse rounded-md bg-bp-skel" />
            </div>
          </div>
          <div className="h-12 w-full animate-pulse rounded-bp-ctl bg-bp-skel md:h-10 sm:w-[300px]" />
        </div>

        {/* Stats Card Skeleton */}
        <div className="flex">
          <div className="rounded-bp-card border border-bp-border bg-bp-card px-[18px] py-4 shadow-bp-card max-md:flex-1 md:min-w-[260px]">
            <div className="flex items-center gap-3.5">
              <div className="size-11 animate-pulse rounded-[10px] bg-bp-skel" />
              <div>
                <div className="h-3 w-16 animate-pulse rounded-md bg-bp-skel" />
                <div className="mt-1.5 h-5 w-14 animate-pulse rounded-md bg-bp-skel" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content Skeleton */}
      <div className="flex flex-1 flex-col overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
        <div className="flex shrink-0 items-center gap-3 border-b border-bp-border px-4 py-3.5 md:px-5 md:py-4">
          <div className="size-5 animate-pulse rounded-md bg-bp-skel" />
          <div className="h-3.5 w-32 animate-pulse rounded-md bg-bp-skel" />
        </div>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3 md:px-4 md:py-3.5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </div>
    </div>
  </div>
);

const RefusedMailDetail = () => {
  const { t } = useTranslation("mails");

  const { id } = useParams();
  const { state } = useLocation();
  const regionName = state?.regionName;
  const navigate = useNavigate();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const debouncedSetSearch = useMemo(
    () => debounce((value: string) => setDebouncedSearch(value), 400),
    []
  );

  useEffect(() => {
    return () => {
      debouncedSetSearch.cancel();
    };
  }, [debouncedSetSearch]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);
    debouncedSetSearch(value);
  };

  const { data, isLoading, refetch } = usePost().getRejectedPostsByPostId(
    id as string,
  );
  const postData = data?.data?.allOrdersByPostId || data?.data || [];

  // ── Skaner manifesti (client-side tekshirish) ──────────────────────────
  // Backend `checkCancelPost` predikatini AYNAN takrorlaymiz: faqat
  // status==='cancelled (sent)' va shu bekor-pochtaga (canceled_post_id===id)
  // tegishli buyurtmalar. Shu Map orqali har skan ~0ms da tekshiriladi.
  const scanManifest = useMemo(() => {
    const m = new Map<string, string>();
    if (Array.isArray(postData)) {
      for (const o of postData) {
        if (
          o?.status === "cancelled (sent)" &&
          o?.canceled_post_id === id &&
          o?.qr_code_token
        ) {
          m.set(normalizeQrToken(o.qr_code_token), o.id);
        }
      }
    }
    return m;
  }, [postData, id]);

  // Skaner: manifestda yo'q token uchun serverga bir martalik fallback +
  // topilsa refetch (yangi qo'shilgan buyurtma ko'rinishi uchun).
  const { visualFeedback } = useRefusedPostScanner(refetch, setSelectedIds, {
    manifest: scanManifest,
    postId: id,
  });

  useEffect(() => {
    setSelectedIds([]);
  }, [id]);

  // Filter locally by name or phone
  const filteredPostData = useMemo(() => {
    if (!postData || !Array.isArray(postData)) return postData;
    if (!debouncedSearch) return postData;
    const searchLower = debouncedSearch.toLowerCase();
    return postData.filter((order: any) => {
      const name = order?.customer?.name?.toLowerCase() || "";
      const phone = order?.customer?.phone_number || "";
      return name.includes(searchLower) || phone.includes(debouncedSearch);
    });
  }, [postData, debouncedSearch]);

  const { handleSuccess, handleApiError } = useApiNotification();
  const { mutate: receiveCancelPost, isPending } =
    usePost().receiveCanceledPost();

  const handleClick = () => {
    const payload = {
      order_ids: selectedIds,
    };
    receiveCancelPost(
      { id: id as string, data: payload },
      {
        onSuccess: () => {
          handleSuccess("Buyurtmalar muvaffaqiyatli qabul qilindi");
          navigate(-1);
        },
        onError: (err: any) =>
          handleApiError(err, "Buyurtmalarni bekor qilishda xatolik yuz berdi"),
      }
    );
  };

  const toggleSelect = useCallback((orderId: string) => {
    setSelectedIds((prev) =>
      prev.includes(orderId)
        ? prev.filter((item) => item !== orderId)
        : [...prev, orderId]
    );
  }, []);

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      if (checked && filteredPostData) {
        setSelectedIds(filteredPostData.map((item: any) => item.id));
      } else {
        setSelectedIds([]);
      }
    },
    [filteredPostData]
  );

  const hideSend = state?.hideSend;

  const formatDate = (timestamp: string | number) => {
    if (!timestamp) return "-";
    return new Date(Number(timestamp)).toLocaleString("uz-UZ", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (isLoading) {
    return <RefusedMailDetailSkeleton />;
  }

  return (
    <div className="flex h-full flex-col overflow-hidden text-bp-text">
      <div className="mx-auto flex w-full max-w-screen-2xl flex-1 flex-col gap-4 overflow-hidden px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
        {/* Header */}
        <div className="flex shrink-0 flex-col gap-4 md:gap-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() => navigate(-1)}
                className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:bg-bp-strip hover:text-bp-text md:size-10"
              >
                <ArrowLeft className="size-[18px]" />
              </button>
              <div className="bp-primary flex size-11 shrink-0 items-center justify-center rounded-[10px]">
                <AlertTriangle className="size-[22px]" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h1 className="m-0 truncate text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
                  <span className="truncate">{regionName || "Rad etilgan pochta"}</span>
                </h1>
                <p className="m-0 text-[13px] text-bp-muted">
                  {filteredPostData?.length || 0} ta rad etilgan buyurtma
                </p>
              </div>
            </div>

            {/* Search */}
            <div className="relative w-full sm:w-[300px] sm:shrink-0">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
              <input
                type="text"
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Ism yoki telefon raqam..."
                className="h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-10 md:text-sm"
              />
            </div>
          </div>

          {/* Selection Status Card */}
          {!hideSend && (
            <div className="flex">
              <div className={`rounded-bp-card border bg-bp-card px-[18px] py-4 shadow-bp-card max-md:flex-1 md:min-w-[260px] ${
                selectedIds.length === postData?.length && postData?.length > 0
                  ? "border-green-600 dark:border-green-300"
                  : "border-red-600 dark:border-red-300"
              }`}>
                <div className="flex items-center gap-3.5">
                  <div className={`flex size-11 shrink-0 items-center justify-center rounded-[10px] ${
                    selectedIds.length === postData?.length && postData?.length > 0
                      ? "bg-green-100 dark:bg-green-500/15"
                      : "bg-red-100 dark:bg-red-500/15"
                  }`}>
                    <CheckCircle className={`size-5 ${
                      selectedIds.length === postData?.length && postData?.length > 0
                        ? "text-green-600 dark:text-green-300"
                        : "text-red-600 dark:text-red-300"
                    }`} />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <p className="m-0 text-[13px] text-bp-muted">Tanlangan</p>
                    <p className={`m-0 text-[22px] font-bold leading-tight tracking-[-0.01em] tabular-nums ${
                      selectedIds.length === postData?.length && postData?.length > 0
                        ? "text-green-600 dark:text-green-300"
                        : "text-red-600 dark:text-red-300"
                    }`}>
                      {selectedIds.length} / {postData?.length || 0}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
          {/* Select All Header */}
          <div className="flex min-h-[52px] shrink-0 items-center gap-3 border-b border-bp-border px-4 py-3.5 md:px-5 md:py-4">
            <input
              type="checkbox"
              className="size-5 shrink-0 cursor-pointer accent-bp-danger"
              checked={!!filteredPostData?.length && selectedIds.length === filteredPostData.length}
              onChange={(e) => handleSelectAll(e.target.checked)}
            />
            <span className="text-sm font-semibold text-bp-text">
              Barchasini tanlash
            </span>
          </div>

          {/* Orders List */}
          <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3 md:px-4 md:py-3.5">
            {!filteredPostData?.length ? (
              <EmptyState
                icon={<AlertTriangle />}
                title="Buyurtmalar topilmadi"
                description={
                  debouncedSearch
                    ? "Qidiruv natijasi topilmadi"
                    : "Rad etilgan buyurtmalar mavjud emas"
                }
              />
            ) : (
              filteredPostData.map((order: any) => {
                const isSelected = selectedIds.includes(order.id);
                return (
                  <div
                    key={order?.id}
                    onClick={() => toggleSelect(order.id)}
                    className={`cursor-pointer rounded-bp-in border border-bp-border bg-bp-card-2 p-3 transition-colors hover:border-bp-line-hover xl:px-3.5 ${
                      isSelected ? "ring-2 ring-bp-danger" : ""
                    }`}
                  >
                    {/* Mobile / planshet Layout (< 1280: 6 ustunli qator sig'maydi) */}
                    <div className="flex items-start gap-3 xl:hidden">
                      <input
                        type="checkbox"
                        className="mt-px size-5 shrink-0 cursor-pointer accent-bp-danger"
                        onClick={(e) => e.stopPropagation()}
                        checked={isSelected}
                        onChange={() => toggleSelect(order.id)}
                      />
                      <div className="flex min-w-0 flex-1 flex-col gap-2 text-[13px]">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="m-0 truncate text-[15px] font-semibold text-bp-text">
                              {order?.customer?.name || "-"}
                            </p>
                            <ReplacementBadge order={order} />
                          </div>
                          <span
                            className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold ${
                              isSelected
                                ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                                : "bg-zinc-100 text-zinc-700 dark:bg-zinc-500/25 dark:text-zinc-300"
                            }`}
                          >
                            {isSelected ? "Tanlangan" : "Tanlanmagan"}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-bp-muted">
                          <p className="m-0 inline-flex items-center gap-1.5 tabular-nums">
                            <Phone className="size-3.5 shrink-0 text-bp-faint" />
                            {order?.customer?.phone_number || "-"}
                          </p>
                          <div className="inline-flex min-w-0 items-center gap-1.5">
                            <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                            <span className="truncate">{order?.district?.name || order?.customer?.district?.name || "-"}</span>
                          </div>
                          <div className="inline-flex min-w-0 items-center gap-1.5">
                            <Store className="size-3.5 shrink-0 text-bp-faint" />
                            <span className="truncate font-semibold text-bp-text">{order?.market?.name || "-"}</span>
                          </div>
                          <div className="inline-flex min-w-0 items-center gap-1.5">
                            <Truck className="size-3.5 shrink-0 text-bp-faint" />
                            <span className="truncate">{t(`${order?.where_deliver}`) || "-"}</span>
                          </div>
                        </div>
                        <div className="flex items-baseline justify-between gap-2 border-t border-bp-border pt-2">
                          <div className="whitespace-nowrap text-[15px] font-bold tabular-nums text-bp-bad">
                            {new Intl.NumberFormat("uz-UZ").format(Number(order?.total_price) || 0)} so'm
                          </div>
                          <div className="inline-flex items-center gap-1.5 tabular-nums text-bp-muted">
                            <Calendar className="size-3.5 shrink-0 text-bp-faint" />
                            {formatDate(order?.created_at)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Desktop Layout */}
                    <div className="hidden items-center gap-3.5 xl:flex">
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <input
                          type="checkbox"
                          className="size-5 shrink-0 cursor-pointer accent-bp-danger"
                          onClick={(e) => e.stopPropagation()}
                          checked={isSelected}
                          onChange={() => toggleSelect(order.id)}
                        />

                        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_112px_128px_136px] items-center gap-3 text-[13px]">
                          {/* Customer Name + Phone (dizayn: telefon ism ostida) */}
                          <div className="flex min-w-0 flex-col gap-1">
                            <div className="flex min-w-0 items-center gap-2">
                              <User className="size-4 shrink-0 text-bp-faint" />
                              <span className="truncate font-semibold text-bp-text">
                                {order?.customer?.name || "-"}
                              </span>
                              <ReplacementBadge order={order} />
                            </div>

                            {/* Phone */}
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              <Phone className="mx-px size-3.5 shrink-0 text-bp-faint" />
                              <span className="tabular-nums text-bp-muted">
                                {order?.customer?.phone_number || "-"}
                              </span>
                            </div>
                          </div>

                          {/* District */}
                          <div className="flex min-w-0 items-center gap-2">
                            <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                            <span className="truncate text-bp-muted">
                              {order?.district?.name || order?.customer?.district?.name || "-"}
                            </span>
                          </div>

                          {/* Market Name */}
                          <div className="flex min-w-0 items-center gap-2">
                            <Store className="size-3.5 shrink-0 text-bp-faint" />
                            <span className="truncate font-semibold text-bp-text">
                              {order?.market?.name || "-"}
                            </span>
                          </div>

                          {/* Price */}
                          <div>
                            <span className="whitespace-nowrap font-semibold tabular-nums text-bp-bad">
                              {new Intl.NumberFormat("uz-UZ").format(Number(order?.total_price) || 0)} so'm
                            </span>
                          </div>

                          {/* Delivery */}
                          <div className="flex min-w-0 items-center gap-2">
                            <Truck className="size-3.5 shrink-0 text-bp-faint" />
                            <span className="truncate text-bp-muted">
                              {t(`${order?.where_deliver}`) || "-"}
                            </span>
                          </div>

                          {/* Date */}
                          <div className="flex items-center gap-2">
                            <Calendar className="size-3.5 shrink-0 text-bp-faint" />
                            <span className="whitespace-nowrap tabular-nums text-bp-muted">
                              {formatDate(order?.created_at)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Status Badge */}
                      <span
                        className={`inline-flex h-[26px] min-w-[104px] shrink-0 items-center justify-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold ${
                          isSelected
                            ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                            : "bg-zinc-100 text-zinc-700 dark:bg-zinc-500/25 dark:text-zinc-300"
                        }`}
                      >
                        {isSelected ? "Tanlangan" : "Tanlanmagan"}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Accept Button */}
          {!hideSend && (
            <div className="shrink-0 border-t border-bp-border p-4">
              <button
                disabled={isPending || selectedIds.length === 0}
                onClick={handleClick}
                className="bp-primary bp-focus flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-bp-ctl px-5 text-[15px] font-semibold shadow-bp-brand transition-colors hover:bg-bp-primary-hover active:bg-bp-primary-press active:shadow-none disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg disabled:shadow-none"
              >
                {isPending ? (
                  <Loader2 className="size-[18px] animate-spin" />
                ) : (
                  <Package className="size-[18px]" />
                )}
                {t("accept")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Fixed Action Button */}
      {!hideSend && selectedIds.length > 0 && (
        /*
          ⚠️ `bottom-4` EMAS. Mobil navigatsiya `fixed bottom-0 z-50` va
          ~60px baland, DOM'da bu tugmadan KEYIN render bo'ladi — ya'ni
          bir xil z-50 da nav USTIDA chiziladi va tugma telefonda
          BOSILMASDI. Loyihadagi to'g'ri naqsh: `bottom-20` + yuqori
          z-index (courier-bulk, AiFinanceChat).
        */
        <div className="sm:hidden fixed bottom-20 left-4 right-4 z-[60]">
          <button
            disabled={isPending}
            onClick={handleClick}
            className="bp-primary bp-focus flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-bp-ctl px-5 text-[15px] font-semibold shadow-bp-fab transition-colors hover:bg-bp-primary-hover active:bg-bp-primary-press disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg"
          >
            {isPending ? (
              <Loader2 className="size-[18px] animate-spin" />
            ) : (
              <>
                <Package className="size-[18px]" />
                {selectedIds.length} ta buyurtmani qabul qilish
              </>
            )}
          </button>
        </div>
      )}
      {/* ============ VISUAL FEEDBACK OVERLAY ============ */}
      {visualFeedback.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none">
          <div
            className={`absolute inset-0 transition-opacity duration-200 ${
              visualFeedback.type === 'success'
                ? 'bg-green-500/20'
                : visualFeedback.type === 'warning'
                ? 'bg-amber-500/20'
                : 'bg-red-500/20'
            }`}
          />
          <div className="relative flex flex-col items-center justify-center scan-feedback-anim">
            <div
              className={`w-40 h-40 sm:w-52 sm:h-52 rounded-full flex items-center justify-center shadow-2xl ${
                visualFeedback.type === 'success'
                  ? 'bg-green-500 shadow-green-500/50'
                  : visualFeedback.type === 'warning'
                  ? 'bg-amber-500 shadow-amber-500/50'
                  : 'bg-red-500 shadow-red-500/50'
              }`}
            >
              {visualFeedback.type === 'success' ? (
                <CheckCircle className="w-24 h-24 sm:w-32 sm:h-32 text-white" strokeWidth={2.5} />
              ) : visualFeedback.type === 'warning' ? (
                <RefreshCw className="w-24 h-24 sm:w-32 sm:h-32 text-white" strokeWidth={2.5} />
              ) : (
                <XCircle className="w-24 h-24 sm:w-32 sm:h-32 text-white" strokeWidth={2.5} />
              )}
            </div>
            {visualFeedback.message && (
              <p
                className={`mt-6 text-2xl sm:text-3xl font-bold ${
                  visualFeedback.type === 'success'
                    ? 'text-green-600'
                    : visualFeedback.type === 'warning'
                    ? 'text-amber-600'
                    : 'text-red-600'
                }`}
              >
                {visualFeedback.message}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default memo(RefusedMailDetail);
