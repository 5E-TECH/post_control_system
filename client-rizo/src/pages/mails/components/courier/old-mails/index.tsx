import { memo, useCallback, useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { usePost } from "../../../../../shared/api/hooks/usePost";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import {
  setHideSend,
  setRegionName,
} from "../../../../../shared/lib/features/regionSlice";
import { useTranslation } from "react-i18next";
import { DatePicker, Pagination, Select, type PaginationProps } from "antd";
import dayjs from "dayjs";
import { useParamsHook } from "../../../../../shared/hooks/useParams";
import { ChevronRight, Loader2, Clock, Calendar, CheckCircle, XCircle, Archive, Filter, X, FileSpreadsheet } from "../../../../../shared/ui/icons";
import { api } from "../../../../../shared/api";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { exportPostOrdersToExcel } from "../../../../../shared/helpers/export-post-orders-excel";
import { Button, CountBadge, TONE_SOFT, cx } from "../../../../../shared/ui/bp";

const { RangePicker } = DatePicker;

// Kuryer eski pochtalari faqat shu statuslarda bo'ladi (qabul qilingan /
// bekor qilib jo'natilgan / qaytarilgan).
const courierStatusOptions = [
  { value: "received", label: "Qabul qilingan" },
  { value: "canceled", label: "Bekor qilingan" },
  { value: "canceled_received", label: "Qaytarilgan" },
];

// Holat yorlig'i ranglari — «Okean» holat jadvalidagi och fon + to'q yozuv.
const statusConfig: Record<string, { badge: string; icon: typeof CheckCircle; label: string }> = {
  sent: { badge: TONE_SOFT.blue, icon: CheckCircle, label: "Jo'natilgan" },
  received: { badge: TONE_SOFT.emerald, icon: CheckCircle, label: "Qabul qilingan" },
  canceled: { badge: TONE_SOFT.red, icon: XCircle, label: "Bekor qilingan" },
  canceled_received: { badge: TONE_SOFT.orange, icon: XCircle, label: "Qaytarilgan" },
  new: { badge: TONE_SOFT.neutral, icon: Clock, label: "Yangi" },
};

/** Pochta kartalari: telefonda bitta ustun, planshetda 2, kompyuterda 3–4. */
const GRID =
  "grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4";

/** Okean sahifalash (superadmin «Eski pochtalar» bilan bir xil). */
const PAGINATION_CLS =
  "cursor-pointer tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center";

/** Qiymati tanlangan filtr maydoni «faol»: chegara focus + halqa. */
const ACTIVE_SELECT =
  "[&_.ant-select-selector]:border-bp-focus! [&_.ant-select-selector]:shadow-bp-ring!";

const CourierOldMails = () => {
  useTranslation("mails");
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const { getOldPostsCourier } = usePost();
  const { handleSuccess, handleApiError, handleWarning } = useApiNotification();
  // Kuryerning o'z ismi (Excel sarlavhasi uchun) — kartada courier obyekti yo'q,
  // chunki bular kuryerning o'z pochtalari.
  const courierName = useSelector((state: RootState) => state.roleSlice.name);

  // Excel yuklanayotgan pochta id'si (faqat shu karta tugmasi spinnerga o'tadi).
  const [excelLoadingId, setExcelLoadingId] = useState<string | null>(null);

  // Eski pochtadan Excel (hisobot) olish. Kartada buyurtmalar yo'q — status
  // bo'yicha mos endpoint (received yoki rejected) orqali yuklanadi, keyin
  // jo'natish paytidagi bilan bir xil formatdagi Excel hosil qilinadi.
  // stopPropagation — kartaga navigatsiya bilan to'qnashmasligi uchun.
  const handleDownloadExcel = useCallback(
    async (e: MouseEvent<HTMLButtonElement>, post: any) => {
      e.stopPropagation();
      if (!post?.id || excelLoadingId) return;
      try {
        setExcelLoadingId(post.id);
        // Bekor qilingan pochtalar buyurtmalari rejected endpointdan keladi
        // (massiv); qolganlari received endpointdan ({ allOrdersByPostId }).
        const isRejected = ["canceled", "canceled_received"].includes(
          post?.status?.toLowerCase(),
        );
        const path = isRejected ? "rejected/" : "";
        const res = await api.get(`post/orders/${path}${post.id}`);
        const payload = res?.data?.data;
        const orders: any[] = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.allOrdersByPostId)
          ? payload.allOrdersByPostId
          : [];
        if (!orders.length) {
          handleWarning(
            "Bu pochtada buyurtmalar topilmadi",
            "Eksport qilish uchun buyurtma yo'q.",
          );
          return;
        }
        await exportPostOrdersToExcel(orders, {
          qrCodeToken: post?.qr_code_token,
          regionName: post?.region?.name,
          courierName: courierName || undefined,
          // Bekor pochtada saqlangan order_quantity yuklangan qatorlardan farq
          // qilishi mumkin — sarlavha qatorlar bilan mos bo'lishi uchun rejected
          // yo'lda orders.length ishlatamiz.
          totalOrders: isRejected
            ? orders.length
            : post?.order_quantity ?? orders.length,
          date: post?.created_at,
        });
        handleSuccess("Excel tayyor");
      } catch (err) {
        handleApiError(err, "Excel yuklashda xatolik yuz berdi");
      } finally {
        setExcelLoadingId(null);
      }
    },
    [excelLoadingId, courierName, handleSuccess, handleApiError, handleWarning],
  );

  const { getParam, setParam, removeParam } = useParamsHook();
  const page = Number(getParam("page") || 1);
  const limit = Number(getParam("limit") || 12);

  const status = getParam("status") || undefined;
  const from = getParam("from") || undefined;
  const to = getParam("to") || undefined;
  const hasFilter = !!(status || from || to);

  const onChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    if (newPage === 1) removeParam("page");
    else setParam("page", newPage);

    if (newLimit === 8) removeParam("limit");
    else setParam("limit", newLimit);
  };

  // Filtr o'zgarganda sahifani 1-ga qaytaramiz.
  const applyFilter = (key: string, value?: string) => {
    if (value) setParam(key, value);
    else removeParam(key);
    removeParam("page");
  };

  const clearFilters = () => {
    ["status", "from", "to", "page"].forEach(removeParam);
  };

  const { data, isLoading } = getOldPostsCourier({
    page,
    limit,
    status,
    startDate: from,
    endDate: to,
  });
  const posts = Array.isArray(data?.data?.data)
    ? data?.data?.data
    : Array.isArray(data?.data)
    ? data?.data
    : [];
  const total = data?.data?.total || posts.length;

  const handleNavigate = (post: any) => {
    navigate(`/courier-mails/${post?.id}`);
    dispatch(setRegionName(post?.region?.name));
    dispatch(setHideSend(true));
  };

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

  const getStatusConfig = (status: string) => {
    return statusConfig[status?.toLowerCase()] || statusConfig.new;
  };

  const activeCount = [status, from || to].filter(Boolean).length;
  const labelCls =
    "flex items-center gap-1.5 text-xs font-semibold text-bp-muted mb-1.5";

  /**
   * «Okean» filtr kartasi (dizayn «CourierMails» → eski pochtalar): sarlavha
   * qatori (belgi, «Filtrlar», faol son, o'ngda «Tozalash»), ostida maydonlar —
   * telefonda bitta ustun (44 px), planshet va kompyuterda 2 ustun.
   */
  const filterBar = (
    <div className="relative z-[2] flex flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-3.5 text-bp-text shadow-bp-card md:p-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.blue)}>
            <Filter className="size-4" />
          </div>
          <span className="text-sm font-bold tracking-[-0.01em] text-bp-text">
            Filtrlar
          </span>
          {activeCount > 0 && (
            <CountBadge>
              {activeCount}
            </CountBadge>
          )}
        </div>
        {hasFilter && (
          <Button
            variant="danger"
            onClick={clearFilters}
            className="h-11! md:h-9!"
          >
            <X className="size-3.5" /> Tozalash
          </Button>
        )}
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-md:[&_.ant-select]:min-h-11! max-md:[&_.ant-select-selector]:min-h-11!">
        <div className={status ? ACTIVE_SELECT : undefined}>
          <label className={labelCls}>
            <Archive className="w-3.5 h-3.5" /> Pochta turi
          </label>
          <Select
            allowClear
            size="large"
            value={status}
            onChange={(v) => applyFilter("status", v)}
            options={courierStatusOptions}
            placeholder="Barchasi"
            className="w-full"
          />
        </div>
        <div>
          <label className={labelCls}>
            <Calendar className="w-3.5 h-3.5" /> Sana oralig'i
          </label>
          <RangePicker
            size="large"
            value={[from ? dayjs(from) : null, to ? dayjs(to) : null]}
            onChange={(dates: any) => {
              applyFilter(
                "from",
                dates?.[0] ? dates[0].format("YYYY-MM-DD") : undefined,
              );
              if (dates?.[1]) setParam("to", dates[1].format("YYYY-MM-DD"));
              else removeParam("to");
            }}
            placeholder={["Boshlanish", "Tugash"]}
            format="YYYY-MM-DD"
            className={cx(
              "w-full rounded-bp-ctl! max-md:h-11 [&.ant-picker-focused]:border-bp-focus! [&.ant-picker-focused]:shadow-bp-ring! [&_.ant-picker-suffix]:text-bp-faint! [&_.ant-picker-separator]:text-bp-faint!",
              (from || to) && "border-bp-focus! shadow-bp-ring!",
            )}
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-3.5 md:gap-4">
      {filterBar}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="size-9 animate-spin text-bp-brand-ink" />
        </div>
      ) : !posts?.length ? (
        <div className="px-4 py-12">
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="mb-1 flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
              <Clock className="size-7" />
            </span>
            <h3 className="m-0 text-base font-bold text-bp-text">
              {hasFilter ? "Filtr bo'yicha pochta topilmadi" : "Eski pochtalar yo'q"}
            </h3>
            <p className="m-0 max-w-md text-[13px] leading-normal text-bp-muted">
              {hasFilter
                ? "Boshqa pochta turi yoki sanani tanlab ko'ring"
                : "Hozircha arxivlangan pochtalar mavjud emas"}
            </p>
          </div>
        </div>
      ) : (
        <>
      {/* Posts Grid */}
      <div>
        <div className={GRID}>
          {posts.map((post: any) => {
            const config = getStatusConfig(post?.status);
            const StatusIcon = config.icon;

            return (
              <div
                key={post?.id}
                onClick={() => handleNavigate(post)}
                className="group flex cursor-pointer flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-4 text-bp-text shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className={cx("flex size-12 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.zinc)}>
                    <Archive className="size-6" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={cx("inline-flex h-[26px] items-center gap-1 whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold", config.badge)}>
                      <StatusIcon className="size-3" />
                      {config.label}
                    </span>
                    <ChevronRight className="size-[18px] shrink-0 text-bp-faint transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[13px] text-bp-muted tabular-nums">
                  <Calendar className="size-4 shrink-0" />
                  {formatDate(post?.created_at)}
                </div>

                <div className="flex flex-col gap-1.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-bp-muted">Buyurtmalar:</span>
                    <span className="font-bold text-bp-text tabular-nums">{post?.order_quantity} ta</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-bp-muted">Summa:</span>
                    <span className="whitespace-nowrap font-bold text-bp-text tabular-nums">
                      {new Intl.NumberFormat("uz-UZ").format(Number(post?.post_total_price) || 0)} so'm
                    </span>
                  </div>
                </div>

                <button
                  onClick={(e) => handleDownloadExcel(e, post)}
                  disabled={!!excelLoadingId}
                  className="bp-focus mt-auto flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-bp-ctl bg-bp-ok-soft px-3 text-sm font-semibold text-bp-ok transition-[filter] hover:brightness-95 disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg disabled:hover:brightness-100 dark:hover:brightness-125"
                >
                  {excelLoadingId === post?.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4" />
                  )}
                  Excel
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pagination */}
      <div className="flex justify-center border-t border-bp-border pt-4">
        <Pagination
          showSizeChanger
          current={page}
          total={total}
          pageSize={limit}
          onChange={onChange}
          pageSizeOptions={["8", "12", "24", "48"]}
          className={PAGINATION_CLS}
        />
      </div>
        </>
      )}
    </div>
  );
};

export default memo(CourierOldMails);
