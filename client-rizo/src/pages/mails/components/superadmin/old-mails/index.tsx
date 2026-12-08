import { memo, useCallback, useMemo, useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { usePost, post } from "../../../../../shared/api/hooks/usePost";
import { useTranslation } from "react-i18next";
import { DatePicker, Pagination, Select, type PaginationProps } from "antd";
import dayjs from "dayjs";
import { useParamsHook } from "../../../../../shared/hooks/useParams";
import {
  ChevronRight,
  Loader2,
  Clock,
  CheckCircle,
  XCircle,
  Calendar,
  Archive,
  User,
  MapPin,
  SlidersHorizontal,
  X,
  Printer,
  FileSpreadsheet,
} from "../../../../../shared/ui/icons";
import {
  Button,
  CountBadge,
  IconTile,
  TONE_SOFT,
  cx,
} from "../../../../../shared/ui/bp";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../../../../../shared/api";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import { generateCourierReceipt } from "../../../../../shared/helpers/generate-courier-receipt";
import { generateElchiBagLabel } from "../../../../../shared/helpers/generate-elchi-bag-label";
import { exportPostOrdersToExcel } from "../../../../../shared/helpers/export-post-orders-excel";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { ELCHI_PROVIDER } from "../../../../../shared/api/hooks/useElchiDispatch";

interface FilterRegion {
  id: string;
  name: string;
}
interface FilterCourier {
  id: string;
  name: string;
  serves_all: boolean;
  region_ids: string[];
}

const { RangePicker } = DatePicker;

const statusOptions = [
  { value: "sent", label: "Jo'natilgan" },
  { value: "received", label: "Qabul qilingan" },
  { value: "canceled", label: "Bekor qilingan" },
  { value: "canceled_received", label: "Qaytarilgan" },
];

// Holat yorlig'i ranglari — «Okean» holat jadvalidagi och fon + to'q yozuv.
const statusConfig: Record<
  string,
  { badge: string; icon: typeof CheckCircle; label: string }
> = {
  sent: { badge: TONE_SOFT.blue, icon: CheckCircle, label: "Jo'natilgan" },
  received: {
    badge: TONE_SOFT.emerald,
    icon: CheckCircle,
    label: "Qabul qilingan",
  },
  canceled: { badge: TONE_SOFT.red, icon: XCircle, label: "Bekor qilingan" },
  canceled_received: {
    badge: TONE_SOFT.orange,
    icon: XCircle,
    label: "Qaytarilgan",
  },
  new: { badge: TONE_SOFT.neutral, icon: Clock, label: "Yangi" },
};

/** Pochta kartalari: kompyuter/planshetda 230px dan, telefonda bitta ustun. */
const GRID =
  "grid grid-cols-1 gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] md:gap-4";

/** Okean sahifalash (Buyurtmalar ro'yxatidagi bilan bir xil). */
const PAGINATION_CLS =
  "cursor-pointer tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center";

/** Qiymati tanlangan filtr maydoni «faol»: chegara focus + halqa. */
const ACTIVE_SELECT =
  "[&_.ant-select-selector]:border-bp-focus! [&_.ant-select-selector]:shadow-bp-ring!";

const OldMails = () => {
  useTranslation("mails");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const role = useSelector((state: RootState) => state.roleSlice.role);
  const canSeePrice = role === "superadmin" || role === "admin";
  const { getAllPosts, getOldPostsFilterOptions } = usePost();
  const { getParam, setParam, removeParam } = useParamsHook();
  const { handleSuccess, handleApiError, handleWarning } = useApiNotification();

  // Excel yuklanayotgan pochta id'si (faqat shu karta tugmasi spinnerga o'tadi).
  const [excelLoadingId, setExcelLoadingId] = useState<string | null>(null);

  // Eski pochtadan Excel (hisobot) olish. Karta javobida buyurtmalar yo'q —
  // shuning uchun chek bosilganda buyurtmalar alohida yuklanadi (received yoki
  // rejected endpoint, status bo'yicha), keyin jo'natish paytidagi bilan bir
  // xil formatdagi Excel hosil qilinadi. stopPropagation — kartaga navigatsiya
  // bilan to'qnashmasligi uchun.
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
          courierName: post?.courier?.name,
          // Bekor pochtada saqlangan order_quantity (jo'natish paytidagi son)
          // yuklangan qatorlardan farq qilishi mumkin — sarlavha qatorlar bilan
          // mos bo'lishi uchun rejected yo'lda orders.length ishlatamiz.
          totalOrders: isRejected
            ? orders.length
            : (post?.order_quantity ?? orders.length),
          date: post?.created_at,
        });
        handleSuccess("Excel tayyor");
      } catch (err) {
        handleApiError(err, "Excel yuklashda xatolik yuz berdi");
      } finally {
        setExcelLoadingId(null);
      }
    },
    [excelLoadingId, handleSuccess, handleApiError, handleWarning],
  );

  // Eski pochtadan kuryer chekini (QR kodli) qayta chiqarish. Pochta
  // jo'natilganda generatsiya bo'lgan chekni istalgan vaqtda qayta hosil
  // qiladi — barcha ma'lumot ro'yxat javobida bor (qr_code_token, kuryer,
  // viloyat, buyurtma soni, sana). Karta bosilishi (navigatsiya) bilan
  // to'qnashmasligi uchun stopPropagation.
  const handleReprintReceipt = useCallback(
    async (e: MouseEvent<HTMLButtonElement>, post: any) => {
      e.stopPropagation();
      /**
       * ⚠️ VIRTUAL KURYERGA KURYER CHEKI CHIQARILMAYDI.
       *
       * Kuryer cheki — kuryer IMZOLAYDIGAN hujjat: "shu pochtani qabul
       * qildim". "Elchi" esa odam emas, tashqi provayder — imzolaydigan
       * hech kim yo'q. Uning o'rniga pastda ELCHI QOP YORLIG'I chiqadi.
       *
       * Jo'natish ekranidagi ikki yo'lda bu darvoza bor edi, LEKIN bu
       * uchinchi yo'l (eski pochtalar ro'yxatidagi "qayta chop etish")
       * darvozasiz qolgan edi — auditda topildi. Bu yerda `external_provider`
       * ro'yxat javobida keladi (`relations: ['region', 'courier']`).
       */
      if (!post?.qr_code_token) {
        handleApiError(null, "Bu pochtada QR kod topilmadi");
        return;
      }
      /**
       * Elchi pochtasi — kuryer cheki o'rniga ELCHI QOP YORLIG'I. Qop
       * ustiga yopishtiriladi, Elchi operatori uni bitta skan bilan qabul
       * qiladi (QR — prefikssiz token, Elchi'ga yuborilgani bilan bir xil).
       */
      if (post?.courier?.external_provider === ELCHI_PROVIDER) {
        try {
          const opened = await generateElchiBagLabel({
            qrCodeToken: post.qr_code_token,
            regionName: post?.region?.name || "",
            orderCount: post?.order_quantity,
            date: post?.created_at,
          });
          if (opened) {
            handleSuccess("Qop yorlig'i tayyor");
          } else {
            handleApiError(
              null,
              "Brauzer yangi oynani to'sdi — qop yorlig'i ochilmadi",
            );
          }
        } catch (err) {
          handleApiError(err, "Qop yorlig'ini yaratishda xatolik");
        }
        return;
      }
      try {
        await generateCourierReceipt({
          qrCodeToken: post.qr_code_token,
          courierName: post?.courier?.name || "",
          regionName: post?.region?.name || "",
          courierPhone: post?.courier?.phone_number || "",
          orderCount: post?.order_quantity,
          date: post?.created_at,
        });
        handleSuccess("Chek tayyor");
      } catch (err) {
        handleApiError(err, "Chek yaratishda xatolik yuz berdi");
      }
    },
    [handleSuccess, handleApiError],
  );

  const regionId = getParam("region_id") || undefined;
  const courierId = getParam("courier_id") || undefined;
  const status = getParam("status") || undefined;
  const from = getParam("from") || undefined;
  const to = getParam("to") || undefined;

  // Filtr ma'lumotlari (biriktirish bo'yicha). Dropdownlarni o'zaro cheklash:
  // tanlangan viloyatga xizmat qiluvchi kuryerlar / tanlangan kuryerga
  // biriktirilgan viloyatlar (super kuryer bo'lsa — barchasi).
  const { data: filterOptsData } = getOldPostsFilterOptions(role !== "courier");
  const allRegions: FilterRegion[] = filterOptsData?.data?.regions || [];
  const couriers: FilterCourier[] = filterOptsData?.data?.couriers || [];
  const postRegionIds: string[] = filterOptsData?.data?.postRegionIds || [];

  const selectedCourier = couriers.find((c) => c.id === courierId);

  // Kuryer biror viloyatga xizmat qiladimi (serves_all yoki ro'yxatda bormi).
  const courierServesRegion = (c: FilterCourier, rid: string) =>
    c.serves_all || c.region_ids.includes(rid);

  // Viloyatlar: kuryer tanlangan bo'lsa — unga biriktirilgan barcha viloyatlar
  // (serves_all → hammasi); aks holda eski pochtasi bor viloyatlar.
  const regionOptions = useMemo(() => {
    let list = allRegions;
    if (selectedCourier) {
      list = selectedCourier.serves_all
        ? allRegions
        : allRegions.filter((r) => selectedCourier.region_ids.includes(r.id));
    } else {
      list = allRegions.filter((r) => postRegionIds.includes(r.id));
    }
    return list.map((r) => ({ value: r.id, label: r.name }));
  }, [allRegions, postRegionIds, selectedCourier]);

  // Kuryerlar: viloyat tanlangan bo'lsa — shu viloyatga xizmat qiladiganlar.
  const courierOptions = useMemo(() => {
    const list = regionId
      ? couriers.filter((c) => courierServesRegion(c, regionId))
      : couriers;
    return list.map((c) => ({ value: c.id, label: c.name }));
  }, [couriers, regionId]);

  const hasFilter = !!(regionId || courierId || status || from || to);

  // Filtr o'zgarganda sahifani 1-ga qaytaramiz (eski sahifada bo'sh chiqmasin).
  const applyFilter = (key: string, value?: string) => {
    if (value) setParam(key, value);
    else removeParam(key);
    removeParam("page");
  };

  // Viloyat tanlanganda: tanlangan kuryer shu viloyatga xizmat qilmasa
  // tozalanadi (mos kelmaydigan kombinatsiya bo'sh natija bermasin).
  const onRegionChange = (value?: string) => {
    removeParam("page");
    if (!value) return removeParam("region_id");
    setParam("region_id", value);
    if (selectedCourier && !courierServesRegion(selectedCourier, value)) {
      removeParam("courier_id");
    }
  };

  // Kuryer tanlanganda: tanlangan viloyat shu kuryernikiga mos bo'lmasa
  // tozalanadi.
  const onCourierChange = (value?: string) => {
    removeParam("page");
    if (!value) return removeParam("courier_id");
    setParam("courier_id", value);
    const c = couriers.find((x) => x.id === value);
    if (regionId && c && !courierServesRegion(c, regionId)) {
      removeParam("region_id");
    }
  };

  const clearFilters = () => {
    ["region_id", "courier_id", "status", "from", "to", "page"].forEach(
      removeParam,
    );
  };

  // Prefetch post data on hover
  const prefetchPost = useCallback(
    (postId: string, status: string) => {
      const path = ["canceled", "canceled_received"].includes(status)
        ? "rejected/"
        : "";
      queryClient.prefetchQuery({
        queryKey: [post, postId, path, undefined],
        queryFn: () =>
          api.get(`post/orders/${path}${postId}`).then((res) => res.data),
        staleTime: 1000 * 60 * 3,
      });
    },
    [queryClient],
  );

  const page = Number(getParam("page") || 1);
  const limit = Number(getParam("limit") || 8);

  const { data, isLoading } = getAllPosts("", {
    page,
    limit,
    region_id: regionId,
    courier_id: courierId,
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

  const onChange: PaginationProps["onChange"] = (newPage) => {
    if (newPage === 1) removeParam("page");
    else setParam("page", newPage);
  };

  const onShowSizeChange: PaginationProps["onShowSizeChange"] = (
    _current,
    newLimit,
  ) => {
    if (newLimit === 8) removeParam("limit");
    else setParam("limit", newLimit);
    removeParam("page");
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

  const activeCount = [regionId, courierId, status, from || to].filter(
    Boolean,
  ).length;

  // Yorliq rangi maydon holatiga qarab (faol — brandText, aks holda muted).
  const labelCls =
    "flex items-center gap-1.5 text-xs font-semibold mb-1.5";

  /**
   * «Okean» filtr kartasi (dizayn «MailsOld»): sarlavha qatori (belgi,
   * «Filtrlar», faol son, o'ngda «Tozalash»), ostida maydonlar — kompyuterda
   * bir qatorda, planshetda 2 ustun, telefonda bitta ustun (44 px).
   */
  const filterBar = (
    <div className="relative z-[2] rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bp-border px-4 py-3.5 md:px-5 md:py-4">
        <div className="flex items-center gap-3">
          <IconTile icon={<SlidersHorizontal />} />
          <span className="text-base font-bold tracking-[-0.01em] text-bp-text">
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
            <X className="w-4 h-4" /> Tozalash
          </Button>
        )}
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 gap-3.5 px-4 py-4 md:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] md:gap-3 md:px-5 md:pb-[18px] max-md:[&_.ant-select]:min-h-11! max-md:[&_.ant-select-selector]:min-h-11!">
        <div className={regionId ? ACTIVE_SELECT : undefined}>
          <label className={cx(labelCls, regionId ? "text-bp-brand-ink" : "text-bp-muted")}>
            <MapPin className="w-3.5 h-3.5" /> Viloyat
          </label>
          <Select
            showSearch
            allowClear
            size="large"
            optionFilterProp="label"
            value={regionId}
            onChange={(v) => onRegionChange(v)}
            options={regionOptions}
            placeholder="Tanlang"
            className="w-full filter-select"
          />
        </div>
        <div className={courierId ? ACTIVE_SELECT : undefined}>
          <label className={cx(labelCls, courierId ? "text-bp-brand-ink" : "text-bp-muted")}>
            <User className="w-3.5 h-3.5" /> Kuryer
          </label>
          <Select
            showSearch
            allowClear
            size="large"
            optionFilterProp="label"
            value={courierId}
            onChange={(v) => onCourierChange(v)}
            options={courierOptions}
            placeholder="Tanlang"
            className="w-full filter-select"
          />
        </div>
        <div className={status ? ACTIVE_SELECT : undefined}>
          <label className={cx(labelCls, status ? "text-bp-brand-ink" : "text-bp-muted")}>
            <Archive className="w-3.5 h-3.5" /> Holati
          </label>
          <Select
            allowClear
            size="large"
            value={status}
            onChange={(v) => applyFilter("status", v)}
            options={statusOptions}
            placeholder="Barchasi"
            className="w-full filter-select"
          />
        </div>
        <div>
          <label className={cx(labelCls, from || to ? "text-bp-brand-ink" : "text-bp-muted")}>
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
    <div className="flex flex-col gap-4 md:gap-5">
      {filterBar}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="size-9 animate-spin text-bp-brand-ink" />
        </div>
      ) : !posts?.length ? (
        <div className="px-6 py-14">
          <div className="flex flex-col items-center gap-2.5 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
              <Clock className="size-7" />
            </span>
            <h3 className="m-0 text-base font-bold text-bp-text">
              {hasFilter
                ? "Filtr bo'yicha pochta topilmadi"
                : "Eski pochtalar yo'q"}
            </h3>
            <p className="m-0 max-w-md leading-normal text-bp-muted">
              {hasFilter
                ? "Boshqa viloyat, status yoki sanani tanlab ko'ring"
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
                    onMouseEnter={() => prefetchPost(post?.id, post?.status)}
                    onClick={() =>
                      navigate(`/mails/${post?.id}?status=${post?.status}`, {
                        state: {
                          regionName: post?.region?.name,
                          hideSend: true,
                        },
                      })
                    }
                    className="group flex cursor-pointer flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 text-bp-text shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover md:p-4"
                  >
                    <div className="flex items-center gap-2">
                      <IconTile icon={<Archive />} tone="zinc" />
                      <div className="contents">
                        <span
                          className={cx(
                            "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold md:h-[22px]",
                            config.badge,
                          )}
                        >
                          <StatusIcon className="size-3" />
                          {config.label}
                        </span>
                        <ChevronRight className="ml-auto size-[18px] shrink-0 text-bp-faint transition-transform group-hover:translate-x-0.5 md:size-4" />
                      </div>
                    </div>

                    <h3 className="m-0 truncate text-base font-bold tracking-[-0.01em] text-bp-text">
                      {post?.region?.name}
                    </h3>

                    {post?.courier?.name && (
                      <div className="flex items-center gap-2 rounded-bp-in bg-bp-sub px-2.5 py-1.5 text-[13px] font-medium text-bp-text">
                        <User className="size-3.5 shrink-0 text-bp-muted" />
                        <span className="truncate">
                          {post.courier.name}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-bp-muted">
                          Buyurtmalar:
                        </span>
                        <span className="font-bold text-bp-text tabular-nums">
                          {post?.order_quantity} ta
                        </span>
                      </div>
                      {canSeePrice && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-bp-muted">Summa:</span>
                          <span className="whitespace-nowrap font-bold text-bp-text tabular-nums">
                            {new Intl.NumberFormat("uz-UZ").format(
                              Number(post?.post_total_price) || 0,
                            )}{" "}
                            so'm
                          </span>
                        </div>
                      )}
                      {post?.created_at && (
                        <div className="mt-0.5 flex items-center gap-1.5 border-t border-bp-border pt-2 text-xs text-bp-muted tabular-nums">
                          <Calendar className="size-3 shrink-0" />
                          {formatDate(post.created_at)}
                        </div>
                      )}
                    </div>

                    <div className="mt-auto flex items-center gap-2">
                      <button
                        onClick={(e) => handleDownloadExcel(e, post)}
                        disabled={!!excelLoadingId}
                        className={cx(
                          "bp-focus flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-bp-ctl px-3 text-sm font-semibold transition-colors hover:bg-emerald-200 disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg md:h-9 dark:hover:bg-emerald-500/25",
                          TONE_SOFT.emerald,
                        )}
                      >
                        {excelLoadingId === post?.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <FileSpreadsheet className="w-4 h-4" />
                        )}
                        Excel
                      </button>
                      {["sent", "received"].includes(
                        post?.status?.toLowerCase(),
                      ) &&
                        post?.qr_code_token && (
                          <Button
                            variant="secondary"
                            onClick={(e) => handleReprintReceipt(e, post)}
                            className="h-11! flex-1 md:h-9!"
                          >
                            <Printer className="w-4 h-4" />
                            {post?.courier?.external_provider === ELCHI_PROVIDER
                              ? "Qop yorlig'i"
                              : "Chek"}
                          </Button>
                        )}
                    </div>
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
              onShowSizeChange={onShowSizeChange}
              pageSizeOptions={["8", "16", "32", "64"]}
              className={PAGINATION_CLS}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default memo(OldMails);
