import { memo, useEffect, useState } from "react";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";
import { Pagination, type PaginationProps } from "antd";
import { usePost } from "../../../../../shared/api/hooks/usePost";
import EmptyPage from "../../../../../shared/components/empty-page";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { useParamsHook } from "../../../../../shared/hooks/useParams";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import ConfirmPopup from "../../../../../shared/components/confirmPopup";
import ReplacementBadge from "../../../../../shared/components/replacement-badge";
import {
  User,
  Phone,
  MapPin,
  Store,
  Calendar,
  Home,
  Truck,
  Send,
  Loader2,
  Check,
  Package,
} from "../../../../../shared/ui/icons";
import { Card, TABLE, TONE_SOFT, cx } from "../../../../../shared/ui/bp";

/** Kompyuter jadvali katakchalari (dizayn «CourierOrdersDesk»: 13 px, ixcham). */
const TH = "h-10 px-2 font-semibold whitespace-nowrap first:pl-4 last:pr-4";
const TD = "px-2 py-3 first:pl-4 last:pr-4";

/** Skelet bo'lagi (dizayn «CourierOrdersLoadingMob»). */
const SK = "block rounded-md bg-bp-skel";

/** antd sahifalash — «Okean»: 36 px tugmalar, joriy sahifa asosiy rangda. */
const PAGER =
  "tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center";

const CancelledOrders = () => {
  const { t } = useTranslation("orderList");
  const { t: st } = useTranslation("status");

  const [openPopup, setOpenPopup] = useState(false);

  // Pagination start
  const { getParam, setParam, removeParam } = useParamsHook();
  const page = Number(getParam("page") || 1);
  const limit = Number(getParam("limit") || 10);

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
  // Pagination end

  const { getCourierOrders } = useOrder();

  const { mutate: cancelPost, isPending } = usePost().canceledPost();
  const { mutate: cancelPostAll, isPending: isPendingAll } =
    usePost().canceledPostAll();
  const [openAllPopup, setOpenAllPopup] = useState(false);
  const search = useSelector((state: RootState) => state.setUserFilter.search);
  const districtId = useSelector(
    (state: RootState) => state.setUserFilter.district_id,
  );
  const marketId = useSelector(
    (state: RootState) => state.setUserFilter.marketId,
  );
  const whereDeliver = useSelector(
    (state: RootState) => state.setUserFilter.where_deliver,
  );
  const { from, to } = useSelector(
    (state: RootState) => state.dateFilterReducer,
  );

  const { data, refetch, isLoading } = getCourierOrders({
    status: "cancelled",
    search,
    page,
    limit,
    startDate: from,
    endDate: to,
    district_id: districtId,
    marketId,
    where_deliver: whereDeliver,
  });
  const total = data?.data?.total || 0;
  const orders = data?.data?.data || [];

  useEffect(() => {
    if (search || districtId || marketId || whereDeliver) {
      setParam("page", 1);
    }
  }, [search, districtId, marketId, whereDeliver]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const { handleSuccess, handleApiError } = useApiNotification();

  // Sahifa/filtr o'zgarganda tanlovni tozalaymiz. Avval butun sahifa avtomatik
  // tanlanardi — kuryer adashib hammasini yuborib yuborishi mumkin edi (footgun).
  // Endi kuryer yoki aniq tanlaydi, yoki "Barchasini yuborish" tugmasidan
  // foydalanadi (u sahifalashga qaramay hamma bekor qilinganlarni yuboradi).
  useEffect(() => {
    setSelectedIds([]);
  }, [data]);

  const handleClick = () => {
    const payload = {
      order_ids: selectedIds,
    };
    cancelPost(payload, {
      onSuccess: () => {
        handleSuccess("Buyurtmalar muvaffaqiyatli qaytarildi");
        refetch();
        setOpenPopup(false);
      },
      onError: (error: any) =>
        handleApiError(
          error,
          "Buyurtmalarni qaytarishda noma'lum xatolik yuz berdi",
        ),
    });
  };

  const handleSendAll = () => {
    cancelPostAll(undefined, {
      onSuccess: (res: any) => {
        handleSuccess(
          res?.message || "Barcha bekor qilingan buyurtmalar pochtaga yuborildi",
        );
        refetch();
        setOpenAllPopup(false);
      },
      onError: (error: any) => {
        handleApiError(
          error,
          "Buyurtmalarni qaytarishda noma'lum xatolik yuz berdi",
        );
        setOpenAllPopup(false);
      },
    });
  };

  const toggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((selectedId) => selectedId !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === orders.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(orders.map((item: any) => item.id));
    }
  };

  // Helper functions
  const formatPrice = (price: number) => {
    return new Intl.NumberFormat("uz-UZ").format(price);
  };

  const formatPhone = (phone: string) => {
    if (!phone) return "";
    return phone
      .replace(/\D/g, "")
      .replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, "+$1 $2 $3 $4 $5");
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

  // Loading state
  if (isLoading) {
    return (
      // Skelet — bekor qilingan karta shaklida (telefon/planshet), kompyuterda jadval qatorlari.
      <div className="animate-pulse" aria-hidden="true">
        <div className="grid gap-3 md:grid-cols-2 lg:hidden">
          {[0, 1, 2].map((k) => (
            <div key={k} className="flex items-start gap-3 rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card">
              <span className={cx(SK, "size-6 shrink-0 rounded-[7px]")} />
              <div className="flex flex-1 flex-col gap-2.5">
                <div className="flex items-center gap-2"><span className={cx(SK, "size-8 shrink-0 rounded-bp-seg")} /><div className="flex flex-1 flex-col gap-2"><span className={cx(SK, "h-3.5 w-3/5")} /><span className={cx(SK, "h-3 w-2/5")} /></div><span className={cx(SK, "h-3.5 w-16")} /></div>
                <span className={cx(SK, "h-3 w-4/5")} />
                <div className="flex justify-between"><span className={cx(SK, "h-[26px] w-28 rounded-bp-pill")} /><span className={cx(SK, "h-3 w-24")} /></div>
              </div>
            </div>
          ))}
        </div>
        <Card className="hidden flex-col gap-5 p-5 lg:flex">
          {[0, 1, 2, 3, 4].map((k) => (
            <div key={k} className="flex items-center gap-4"><span className={cx(SK, "size-[18px] rounded")} /><span className={cx(SK, "size-7 rounded-[10px]")} /><span className={cx(SK, "h-3.5 flex-1")} /><span className={cx(SK, "h-[22px] w-24 rounded-bp-pill")} /><span className={cx(SK, "h-3.5 w-20")} /></div>
          ))}
        </Card>
      </div>
    );
  }

  // Empty state — karta ichida, kichik logotip doirada (dizayn).
  if (!orders || orders.length === 0) {
    return (
      <Card className="px-6 py-14 [&_img]:mb-3 [&_img]:size-16 [&_img]:rounded-full [&_img]:bg-bp-brand-soft [&_img]:p-4 [&_p]:text-base [&_p]:font-bold [&_p]:text-bp-text">
        <EmptyPage />
      </Card>
    );
  }

  return (
    <div>
      {/* Ro'yxat — kompyuterda jadval + sahifalash bitta kartada (`overflow-clip`
          burchaklarni qirqadi, `sticky` sarlavha ishlashda davom etadi). */}
      <div className="lg:overflow-clip lg:rounded-bp-card lg:border lg:border-bp-border lg:bg-bp-card lg:shadow-bp-card">
        {/* Select All - Mobile */}
        <div className="mb-3 lg:hidden">
          <button
            onClick={toggleSelectAll}
            className="bp-focus flex min-h-11 cursor-pointer flex-wrap items-center gap-2.5 rounded-bp-seg px-1 text-sm text-bp-muted"
          >
            <div
              className={`flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border-2 transition-colors ${
                selectedIds.length === orders.length
                  ? "border-bp-danger bg-bp-danger text-white"
                  : "border-bp-faint"
              }`}
            >
              {selectedIds.length === orders.length && (
                <Check className="size-3.5" />
              )}
            </div>
            <span>Hammasini tanlash</span>
            {selectedIds.length > 0 && (
              <span className="font-semibold text-bp-danger tabular-nums">
                ({selectedIds.length} ta tanlangan)
              </span>
            )}
          </button>
        </div>

        {/* Mobile Cards — telefonda 1 ustun, planshetda 2 ustun */}
        <div className="grid gap-3 md:grid-cols-2 lg:hidden">
          {orders.map((item: any) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <div
                key={item.id}
                onClick={() => toggleSelect(item.id)}
                className={`cursor-pointer rounded-bp-card border border-bp-border bg-bp-card p-3.5 text-bp-text transition active:scale-[0.99] ${
                  isSelected
                    ? "ring-2 ring-bp-danger"
                    : "shadow-bp-card"
                }`}
              >
                {/* Top: Checkbox + Customer Info */}
                <div className="flex items-start gap-3">
                  <div
                    className={`flex size-6 shrink-0 items-center justify-center rounded-[7px] border-2 transition-colors ${
                      isSelected
                        ? "border-bp-danger bg-bp-danger text-white"
                        : "border-bp-faint"
                    }`}
                  >
                    {isSelected && <Check className="size-4" />}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                    {/* Customer Name & Price */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.red)}>
                          <User className="size-4" />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <h3 className="m-0 truncate text-sm font-semibold text-bp-text">
                              {item?.customer?.name || "Noma'lum"}
                            </h3>
                            <ReplacementBadge order={item} className="my-0.5" />
                          </div>
                          <a
                            href={`tel:${item?.customer?.phone_number}`}
                            onClick={(e) => e.stopPropagation()}
                            className="-mt-2.5 inline-flex min-h-9 items-end gap-1.5 self-start pb-0.5 text-xs text-bp-muted tabular-nums hover:text-bp-danger"
                          >
                            <Phone className="size-[13px] shrink-0 text-bp-ok" />
                            {formatPhone(item?.customer?.phone_number)}
                          </a>
                        </div>
                      </div>

                      {/* Price */}
                      <div className="shrink-0 text-right">
                        <p className="m-0 text-sm font-bold text-bp-text tabular-nums">
                          {formatPrice(Number(item?.total_price) || 0)}
                        </p>
                        <p className="m-0 text-xs text-bp-muted">so'm</p>
                      </div>
                    </div>

                    {/* Info Row */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-bp-muted">
                      {/* District */}
                      <div className="flex items-center gap-1">
                        <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                        <span>
                          {item?.district?.name ||
                            item?.customer?.district?.name ||
                            "-"}
                        </span>
                      </div>

                      {/* Market */}
                      <div className="flex min-w-0 items-center gap-1">
                        <Store className="size-3.5 shrink-0 text-bp-faint" />
                        <span className="truncate max-w-[130px]">
                          {item?.market?.name || "-"}
                        </span>
                      </div>

                      {/* Delivery Type */}
                      <div
                        className={`flex h-[22px] items-center gap-1 whitespace-nowrap rounded-bp-seg px-2 font-semibold ${
                          item?.where_deliver === "address"
                            ? TONE_SOFT.orange
                            : TONE_SOFT.blue
                        }`}
                      >
                        {item?.where_deliver === "address" ? (
                          <Home className="size-3 shrink-0" />
                        ) : (
                          <Truck className="size-3 shrink-0" />
                        )}
                        <span>
                          {item?.where_deliver === "address"
                            ? "Uyga"
                            : "Markazga"}
                        </span>
                      </div>
                    </div>

                    {/* Status & Date */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={cx("inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold", TONE_SOFT.red)}>
                        <Package className="size-[13px] shrink-0" />
                        {st(`${item.status}`)}
                      </span>

                      <div className="flex items-center gap-1.5 text-xs text-bp-muted tabular-nums">
                        <Calendar className="size-3.5 shrink-0" />
                        <span>{formatDate(item?.created_at)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden lg:block">
          <table className="w-full table-fixed border-collapse text-[13px] text-bp-text">
            <thead className="sticky top-0 z-20">
              <tr className={TABLE.headRow}>
                <th className={cx(TH, "text-left w-[4%]")}>
                  <input
                    type="checkbox"
                    className="size-[18px] cursor-pointer rounded align-middle accent-bp-danger"
                    checked={selectedIds.length === orders.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className={cx(TH, "text-left w-[3%]")}>#</th>
                <th className={cx(TH, "text-left w-[18%]")}>
                  {t("mijoz")}
                </th>
                <th className={cx(TH, "text-left w-[12%]")}>
                  {t("phone")}
                </th>
                <th className={cx(TH, "text-left w-[11%]")}>
                  {t("detail.address")}
                </th>
                <th className={cx(TH, "text-left w-[12%]")}>
                  {t("market")}
                </th>
                <th className={cx(TH, "text-left w-[11%]")}>
                  {t("status")}
                </th>
                <th className={cx(TH, "text-right w-[10%]")}>
                  {t("price")}
                </th>
                <th className={cx(TH, "text-left w-[9%]")}>
                  {t("delivery")}
                </th>
                <th className={cx(TH, "text-left w-[10%]")}>
                  {t("sana")}
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.map((item: any, inx: number) => {
                const isSelected = selectedIds.includes(item.id);
                return (
                  <tr
                    key={item.id}
                    onClick={() => toggleSelect(item.id)}
                    className={`border-t border-bp-border cursor-pointer transition-colors ${
                      isSelected ? "bg-bp-bad-soft" : "hover:bg-bp-row-hover"
                    }`}
                  >
                    <td className={TD}>
                      <input
                        type="checkbox"
                        className="size-[18px] cursor-pointer rounded align-middle accent-bp-danger"
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelect(item.id)}
                      />
                    </td>
                    <td className={cx(TD, "text-bp-faint tabular-nums")}>
                      {(page - 1) * limit + inx + 1}
                    </td>
                    <td className={TD}>
                      <div className="flex min-w-0 items-center gap-2">
                        <div className={cx("flex size-7 shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.red)}>
                          <User className="size-3.5" />
                        </div>
                        <span className="min-w-0 font-semibold leading-[1.3] text-bp-text">
                          {item?.customer?.name || "Noma'lum"}
                        </span>
                        <ReplacementBadge order={item} />
                      </div>
                    </td>
                    <td className={TD}>
                      <a
                        href={`tel:${item?.customer?.phone_number}`}
                        onClick={(e) => e.stopPropagation()}
                        className="block truncate text-xs text-bp-muted tabular-nums hover:text-bp-danger"
                      >
                        {formatPhone(item?.customer?.phone_number)}
                      </a>
                    </td>
                    <td className={cx(TD, "text-bp-text")}>
                      <span className="truncate block">
                        {item?.district?.name ||
                          item?.customer?.district?.name ||
                          "-"}
                      </span>
                    </td>
                    <td className={cx(TD, "text-xs text-bp-muted")}>
                      <span className="truncate block">
                        {item?.market?.name || "-"}
                      </span>
                    </td>
                    <td className={TD}>
                      <span className={cx("inline-block h-6 max-w-full truncate rounded-bp-pill px-2.5 align-middle text-xs font-semibold leading-6", TONE_SOFT.red)}>
                        {st(`${item.status}`)}
                      </span>
                    </td>
                    <td className={cx(TD, "text-right font-bold text-bp-text tabular-nums")}>
                      <span className="block whitespace-nowrap">
                        {formatPrice(Number(item?.total_price) || 0)} so'm
                      </span>
                    </td>
                    <td className={TD}>
                      <span
                        className={`inline-flex max-w-full items-center gap-1 text-bp-muted ${
                          item?.where_deliver === "address"
                            ? "[&_svg]:text-orange-600 dark:[&_svg]:text-orange-300"
                            : "[&_svg]:text-blue-600 dark:[&_svg]:text-blue-300"
                        }`}
                      >
                        {item?.where_deliver === "address" ? (
                          <Home className="size-3 shrink-0" />
                        ) : (
                          <Truck className="size-3 shrink-0" />
                        )}
                        {t(`${item?.where_deliver}`)}
                      </span>
                    </td>
                    <td className={cx(TD, "text-xs leading-[1.4] text-bp-muted tabular-nums")}>
                      <span className="block">
                        {formatDate(item?.created_at)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex justify-center pt-4 lg:border-t lg:border-bp-border lg:py-3.5">
          <Pagination
            showSizeChanger
            current={page}
            total={total}
            pageSize={limit}
            onChange={onChange}
            className={PAGER}
          />
        </div>
      </div>

      {/* Sticky "pochtaga yuborish" paneli — doim ko'rinib turadi (aylantirilsa ham).
          Telefonda ustun (info + to'liq kenglikdagi tugmalar), planshet/kompyuterda 1 qator. */}
      <div className="sticky bottom-3 z-20 mt-3">
        <div className="flex flex-col gap-2.5 rounded-bp-card border border-bp-border bg-bp-card px-3.5 py-3 text-bp-text shadow-bp-pop md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3 md:px-4">
          {/* Tanlangan soni + hammasini tanlash (telefon: yoyilgan, planshet/kompyuter: chapda guruh) */}
          <div className="flex items-center justify-between gap-3 md:justify-start md:gap-4">
            <span className="whitespace-nowrap text-sm text-bp-text">
              <span className="font-bold text-bp-danger tabular-nums">
                {selectedIds.length}
              </span>{" "}
              ta tanlangan
            </span>
            <button
              onClick={toggleSelectAll}
              className="bp-focus min-h-9 cursor-pointer whitespace-nowrap rounded-bp-seg px-2 text-[13px] font-semibold text-bp-muted transition-colors hover:text-bp-danger"
            >
              {selectedIds.length === orders.length
                ? "Tanlovni bekor qilish"
                : "Hammasini tanlash"}
            </button>
          </div>

          {/* Yuborish tugmalari — telefonda to'liq kenglik, planshet/kompyuterda o'ng tomonda */}
          <div className="flex flex-col gap-2 md:shrink-0 md:flex-row md:flex-wrap">
            {/* Tanlanganlarni yuborish — faqat tanlov bo'lganda faol */}
            <button
              onClick={() => setOpenPopup(true)}
              disabled={isPending || isPendingAll || selectedIds.length === 0}
              className={`bp-focus flex h-11 w-full items-center justify-center gap-2 rounded-bp-ctl border px-5 text-sm font-bold transition md:w-auto md:min-w-[190px] ${
                isPending || isPendingAll || selectedIds.length === 0
                  ? "cursor-not-allowed border-bp-border bg-bp-sub text-bp-faint"
                  : "cursor-pointer border-bp-danger bg-transparent text-bp-danger hover:bg-bp-danger-soft-hover active:scale-[0.98]"
              }`}
            >
              {isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Yuborilmoqda...
                </>
              ) : (
                <>
                  <Send className="size-4" />
                  Tanlanganlarni yuborish
                </>
              )}
            </button>

            {/* Barchasini yuborish — sahifalashga qaramay hamma bekor qilinganlar */}
            <button
              onClick={() => setOpenAllPopup(true)}
              disabled={isPending || isPendingAll}
              className={`bp-focus flex h-11 w-full items-center justify-center gap-2 rounded-bp-ctl px-5 text-sm font-bold transition md:w-auto md:min-w-[200px] ${
                isPending || isPendingAll
                  ? "cursor-not-allowed bg-bp-dis-bg text-bp-dis-fg"
                  : "bp-primary cursor-pointer shadow-bp-brand hover:bg-bp-primary-hover active:scale-[0.98]"
              }`}
            >
              {isPendingAll ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Yuborilmoqda...
                </>
              ) : (
                <>
                  <Send className="size-4" />
                  Barchasini yuborish
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Confirm Popup — tanlanganlarni yuborish */}
      {openPopup && (
        <ConfirmPopup
          isShow={openPopup}
          title={`${selectedIds.length} ta tanlangan buyurtmani pochtaga qo'shasizmi?`}
          description="Ushbu amalni ortga qaytarib bo'lmaydi."
          confirmText="Ha"
          cancelText="Bekor qilish"
          onConfirm={handleClick}
          onCancel={() => setOpenPopup(false)}
        />
      )}

      {/* Confirm Popup — barcha bekor qilinganlarni yuborish */}
      {openAllPopup && (
        <ConfirmPopup
          isShow={openAllPopup}
          title="Barcha bekor qilingan buyurtmalarni pochtaga yuborasizmi?"
          description="Sahifalashga qaramay, sizdagi BARCHA bekor qilingan buyurtmalar pochtaga yuboriladi. Ushbu amalni ortga qaytarib bo'lmaydi."
          confirmText="Ha, barchasini yuborish"
          cancelText="Bekor qilish"
          onConfirm={handleSendAll}
          onCancel={() => setOpenAllPopup(false)}
        />
      )}
    </div>
  );
};

export default memo(CancelledOrders);
