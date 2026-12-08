import { memo, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";
import EmptyPage from "../../../../../shared/components/empty-page";
import {
  Form,
  Input,
  Pagination,
  type FormProps,
  type PaginationProps,
} from "antd";
import { useNavigate } from "react-router-dom";
import { useParamsHook } from "../../../../../shared/hooks/useParams";
import Popup from "../../../../../shared/ui/Popup";
import {
  AlertCircle,
  Minus,
  Plus,
  X,
  User,
  Phone,
  MapPin,
  Store,
  Truck,
  Home,
  Calendar,
  Loader2,
  CheckCircle2,
  XCircle,
  Package,
  MessageSquare,
} from "../../../../../shared/ui/icons";
import { Card, TABLE, TONE_SOFT, cx } from "../../../../../shared/ui/bp";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import { useProfile } from "../../../../../shared/api/hooks/useProfile";
import ReplacementBadge from "../../../../../shared/components/replacement-badge";
import ExtraCostProofField, {
  type ProofFieldValue,
} from "../../../../../shared/components/ExtraCostProofField";
import ExtraCostDecisionBanner from "../../../../../shared/components/ExtraCostDecisionBanner";
import DeadlineBadge from "../../../../../shared/components/DeadlineBadge";
import { useCourierPenalty } from "../../../../../shared/api/hooks/useCourierPenalty";

export type FieldType = {
  comment?: string;
  extraCost?: number;
};

/* «Okean» jadval katagi (zich: 11 ustun) va sahifalash (namuna: order-view). */
const TH = "h-10 px-2.5 font-semibold";
const TD = "px-2.5 py-3";
const PAGINATION_CLS =
  "tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center";
/* Yuklanish skeleti bo'laklari. */
const SK = "block rounded-md bg-bp-skel";

const WaitingOrders = () => {
  const { t } = useTranslation("orderList");
  const { t: st } = useTranslation("status");

  const navigate = useNavigate();
  const order = useRef<any | null>(null);
  const urlType = useRef<string | null>(null);

  const { getParam, setParam, removeParam } = useParamsHook();
  const page = Number(getParam("page") || 1);
  const limit = Number(getParam("limit") || 10);
  const { getCourierOrders, sellOrder, cancelOrder, partlySellOrder } =
    useOrder();

  /**
   * MUDDAT SANOG'I — buyurtma bo'yicha xarita.
   *
   * ⚠️ NEGA ALOHIDA SO'ROV. Sanoqni buyurtma ro'yxatining o'ziga qo'shish
   * mumkin edi, lekin u ro'yxat SQL'i har sahifada JOIN va hisob olib
   * yurishini talab qilardi. Muddat esa sahifaga bog'liq emas — kuryerning
   * BARCHA hal qilinmagan buyurtmalari uchun bitta yengil so'rov yetarli,
   * va ayni javob yuqoridagi bannerni ham to'ldiradi.
   */
  const { getMyDeadlines } = useCourierPenalty();
  const { data: deadlineReport } = getMyDeadlines();
  const deadlineById = useMemo(() => {
    const map = new Map<string, NonNullable<typeof deadlineReport>["orders"][number]>();
    for (const row of deadlineReport?.orders ?? []) map.set(row.id, row);
    return map;
  }, [deadlineReport]);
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
  const { data, isLoading } = getCourierOrders({
    status: "waiting",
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

  const [form] = Form.useForm<FieldType>();
  const { handleSuccess, handleApiError, handleWarning } = useApiNotification();
  const { getUser: getProfile } = useProfile();
  const { data: profileData } = getProfile();

  const [isShow, setIsShow] = useState<boolean>(false);
  const [partleSoldShow, setPartlySoldShow] = useState<boolean>(false);
  const [orderItemInfo, setOrderItemInfo] = useState<any[]>([]);
  const [totalPrice, setTotalPrice] = useState<number | string>("");
  const [extraCostValue, setExtraCostValue] = useState<string>("");
  const [proofValue, setProofValue] = useState<ProofFieldValue>({});
  // Almashtirish (kafolat-swap): kuryer eski mahsulotni olganini tasdiqlaydi.
  // Almashtirish buyurtmasini sotish uchun MAJBURIY (server ham tekshiradi).
  const [oldItemCollected, setOldItemCollected] = useState<boolean>(false);

  const closePopup = () => {
    setIsShow(false);
    setPartlySoldShow(false);
    form.resetFields();
    setTotalPrice("");
    setExtraCostValue("");
    setOrderItemInfo([]);
    setOldItemCollected(false);
  };

  useEffect(() => {
    if (search || districtId || marketId || whereDeliver) {
      setParam("page", 1);
    }
  }, [search, districtId, marketId, whereDeliver]);

  const onFinish: FormProps<FieldType>["onFinish"] = (values) => {
    const item = order.current;
    const type = urlType.current;

    // extraCostValue dan raqam olish (formatlangan stringdan)
    const parsedExtraCost = extraCostValue
      ? Number(String(extraCostValue).replace(/[^\d]/g, ""))
      : undefined;

    if (type === "sell") {
      if (partleSoldShow) {
        const order_item_info = orderItemInfo.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        }));
        if (!totalPrice || Number(totalPrice) < 0) {
          handleWarning("Buyurtma summasini minimal 0 bo'lishi kerak");
          return;
        }
        const data = {
          order_item_info,
          totalPrice: Number(String(totalPrice).replace(/[^\d]/g, "")),
          extraCost: parsedExtraCost,
          ...proofValue,
          comment: values?.comment,
        };
        partlySellOrder.mutate(
          { id: order.current.id, data },
          {
            onSuccess: () => {
              handleSuccess("Buyurtma muvaffaqiyatli qisman sotildi");
              closePopup();
            },
            onError: (err: any) => {
              handleApiError(err, "Buyurtma qisman sotilishda xatolik");
            },
          },
        );
      } else {
        // Almashtirish (kafolat-swap) gate: eski mahsulot olinmagan bo'lsa
        // sotishga yo'l qo'ymaymiz (server ham rad etadi).
        if (item?.replacement_of_order_id && !oldItemCollected) {
          handleWarning(
            "Eski mahsulotni olishni tasdiqlang",
            "Bu almashtirish buyurtmasi. Avval eski mahsulotni mijozdan olib, marketga qaytarish uchun olganingizni belgilang.",
          );
          return;
        }
        // extraCost ni qo'lda qo'shish (Form.Item ichida emas)
        const data = {
          comment: values?.comment,
          extraCost: parsedExtraCost,
          ...proofValue,
          // Almashtirish buyurtmasi bo'lsa — eski mahsulot olingani tasdig'i
          ...(item?.replacement_of_order_id
            ? { old_item_collected: oldItemCollected }
            : {}),
        };
        sellOrder.mutate(
          { id: item?.id as string, data },
          {
            onSuccess: () => {
              handleSuccess("Buyurtma muvaffaqiyatli sotildi");
              closePopup();
            },
            onError: (err: any) =>
              handleApiError(err, "Buyurtmani sotishda xatolik"),
          },
        );
      }
    } else {
      if (partleSoldShow) {
        const order_item_info = orderItemInfo.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        }));
        if (!totalPrice || Number(totalPrice) < 0) {
          handleWarning("Buyurtma summasini minimal 0 bo'lishi kerak");
          return;
        }
        const data = {
          order_item_info,
          totalPrice: Number(String(totalPrice).replace(/[^\d]/g, "")),
          extraCost: parsedExtraCost,
          ...proofValue,
          comment: values?.comment,
        };
        partlySellOrder.mutate(
          { id: order.current.id, data },
          {
            onSuccess: () => {
              handleSuccess("Buyurtma muvaffaqiyatli qisman bekor qilindi");
              closePopup();
            },
            onError: (err: any) =>
              handleApiError(err, "Buyurtmani qisman bekor qilishda xatolik"),
          },
        );
      } else {
        // extraCost ni qo'lda qo'shish (Form.Item ichida emas)
        const data = {
          comment: values?.comment,
          extraCost: parsedExtraCost,
          ...proofValue,
        };
        cancelOrder.mutate(
          { id: item?.id as string, data },
          {
            onSuccess: () => {
              handleSuccess("Buyurtma muvaffaqiyatli bekor qilindi");
              closePopup();
            },
            onError: (err: any) =>
              handleApiError(err, "Buyurtmani bekor qilishda xatolik"),
          },
        );
      }
    }
  };

  const handleSellOrder = (
    e: MouseEvent<HTMLButtonElement | HTMLElement>,
    item: any,
  ) => {
    e.stopPropagation();
    order.current = item;
    urlType.current = "sell";
    setIsShow(true);
    form.resetFields();
    setPartlySoldShow(false);
    setTotalPrice("");
    setOldItemCollected(false);
  };

  const handleCancelOrder = (
    e: MouseEvent<HTMLButtonElement | HTMLElement>,
    item: any,
  ) => {
    e.stopPropagation();
    order.current = item;
    urlType.current = "cancel";
    setIsShow(true);
    form.resetFields();
    setPartlySoldShow(false);
    setTotalPrice("");
  };

  const onChange: PaginationProps["onChange"] = (newPage, limit) => {
    if (newPage === 1) removeParam("page");
    else setParam("page", newPage);

    if (limit === 10) removeParam("limit");
    else setParam("limit", limit);
  };

  useEffect(() => {
    if (isShow && order.current) {
      const initialItems = order.current?.items?.map((item: any) => ({
        product_id: item.product.id,
        name: item.product.name,
        quantity: item.quantity,
        maxQuantity: item.quantity,
      }));
      setOrderItemInfo(initialItems || []);
    }
  }, [isShow]);

  const getIsPending = () => {
    if (urlType.current === "sell") {
      return partleSoldShow ? partlySellOrder.isPending : sellOrder.isPending;
    } else {
      return partleSoldShow ? partlySellOrder.isPending : cancelOrder.isPending;
    }
  };

  const handleMinus = (index: number) => {
    setOrderItemInfo((prev) => {
      const totalQuantity = prev.reduce((sum, item) => sum + item.quantity, 0);
      if (totalQuantity > 1) {
        return prev.map((item, i) => {
          if (i === index && item.quantity > 0) {
            const newTotal = totalQuantity - 1;
            if (newTotal >= 1) {
              return { ...item, quantity: item.quantity - 1 };
            }
          }
          return item;
        });
      }
      return prev;
    });
  };

  const handlePlus = (index: number) => {
    setOrderItemInfo((prev) =>
      prev.map((item, i) => {
        const currentData = order.current?.items?.[i];
        const max = currentData?.quantity ?? item.maxQuantity ?? Infinity;
        if (i === index && item.quantity < max) {
          return { ...item, quantity: item.quantity + 1 };
        }
        return item;
      }),
    );
  };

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

  if (isLoading) {
    // Skelet — kartalar shaklida (dizayn: «yuklanish · telefon»), kompyuterda jadval qatorlari.
    return (
      <div className="animate-pulse" aria-hidden="true">
        <div className="grid gap-3 md:grid-cols-2 lg:hidden">
          {[0, 1, 2].map((k) => (
            <div key={k} className="flex flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card">
              <div className="flex justify-between"><span className={cx(SK, "h-[26px] w-24 rounded-bp-pill")} /><span className={cx(SK, "h-3 w-7")} /></div>
              <div className="flex items-center gap-3"><span className={cx(SK, "size-10 rounded-[10px]")} /><div className="flex flex-1 flex-col gap-2"><span className={cx(SK, "h-3.5 w-3/5")} /><span className={cx(SK, "h-3 w-2/5")} /></div></div>
              <span className={cx(SK, "h-3 w-4/5")} />
              <div className="flex justify-between border-b border-bp-border pb-3"><span className={cx(SK, "h-3 w-28")} /><span className={cx(SK, "h-3.5 w-24")} /></div>
              <div className="grid grid-cols-2 gap-2"><span className={cx(SK, "h-11 rounded-bp-ctl")} /><span className={cx(SK, "h-11 rounded-bp-ctl")} /></div>
            </div>
          ))}
        </div>
        <Card className="hidden flex-col gap-5 p-5 lg:flex">
          {[0, 1, 2, 3, 4].map((k) => (
            <div key={k} className="flex items-center gap-4"><span className={cx(SK, "size-7 rounded-[10px]")} /><span className={cx(SK, "h-3.5 flex-1")} /><span className={cx(SK, "h-3.5 w-24")} /><span className={cx(SK, "h-8 w-32 rounded-bp-seg")} /></div>
          ))}
        </Card>
      </div>
    );
  }

  if (orders.length === 0) {
    // Bo'sh ro'yxat — karta ichida, kichik logotip doirada (dizayn).
    return (
      <Card className="px-6 py-14 [&_img]:mb-3 [&_img]:size-16 [&_img]:rounded-full [&_img]:bg-bp-brand-soft [&_img]:p-4 [&_p]:text-base [&_p]:font-bold [&_p]:text-bp-text">
        <EmptyPage />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Qaror banneri — kuryerga Telegram yo'q, bu YAGONA kanal */}
      <ExtraCostDecisionBanner />

      {/* Ro'yxat: telefon/planshetda kartalar, kompyuterda karta ichida jadval + sahifalash */}
      {/* `overflow-clip` — burchaklar kesiladi, lekin jadval sarlavhasining `sticky` holati buzilmaydi. */}
      <div className="lg:overflow-clip lg:rounded-bp-card lg:border lg:border-bp-border lg:bg-bp-card lg:shadow-bp-card">
      {/* Mobile Card View */}
      <div className="grid gap-3 md:grid-cols-2 lg:hidden">
        {orders.map((item: any, index: number) => (
          <div
            key={item?.id}
            onClick={() => navigate(`/orders/order-detail/${item.id}`)}
            className="flex cursor-pointer flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-3.5 text-bp-text shadow-bp-card transition-colors hover:border-bp-line-hover active:bg-bp-row-hover"
          >
            {/* Header: Status + Index */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={cx("inline-flex h-[26px] items-center gap-1.5 rounded-bp-pill px-2.5 text-xs font-semibold", TONE_SOFT.orange)}>
                  <Package className="size-[13px]" />
                  {st("waiting")}
                </span>
                {item?.return_requested && (
                  <span className={cx("inline-flex h-[26px] items-center rounded-bp-pill px-2.5 text-xs font-semibold", TONE_SOFT.orange)}>
                    Qaytarish kutilmoqda
                  </span>
                )}
                <DeadlineBadge row={deadlineById.get(item?.id)} className="min-h-[26px] rounded-bp-pill! px-2.5!" />
              </div>
              <span className="text-xs text-bp-faint tabular-nums">
                #{(page - 1) * limit + index + 1}
              </span>
            </div>

            {/* Customer Info */}
            <div className="flex items-center gap-3">
              <div className={cx("flex size-10 flex-shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.amber)}>
                <User className="size-5" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <div className="flex min-w-0 items-center gap-1.5">
                <h3 className="m-0 min-w-0 truncate text-[15px] font-bold text-bp-text">
                  {item?.customer?.name || "Noma'lum"}
                </h3>
                <ReplacementBadge order={item} className="my-0.5" />
                </div>
                <a
                  href={`tel:${item?.customer?.phone_number}`}
                  onClick={(e) => e.stopPropagation()}
                  className="-mt-3 inline-flex min-h-9 items-end gap-1.5 self-start pb-[3px] text-[13px] text-bp-muted tabular-nums"
                >
                  <Phone className="size-[13px] flex-shrink-0 text-bp-ok" />
                  <span>{formatPhone(item?.customer?.phone_number)}</span>
                </a>
              </div>
            </div>

            {/* Info Row */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-bp-muted">
              <div className="flex min-w-0 items-center gap-1">
                <MapPin className="size-3.5 flex-shrink-0 text-bp-faint" />
                <span className="max-w-[140px] truncate">
                  {item?.district?.name ||
                    item?.customer?.district?.name ||
                    "-"}
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-1">
                <Store className="size-3.5 flex-shrink-0 text-bp-faint" />
                <span className="max-w-[130px] truncate">
                  {item?.market?.name || "-"}
                </span>
              </div>
              <div
                className={`flex h-[22px] items-center gap-1 rounded-bp-seg px-2 font-semibold ${
                  item?.where_deliver === "address"
                    ? TONE_SOFT.orange
                    : TONE_SOFT.blue
                }`}
              >
                {item?.where_deliver === "address" ? (
                  <Home className="size-3" />
                ) : (
                  <Truck className="size-3" />
                )}
                <span>{t(`${item?.where_deliver}`)}</span>
              </div>
            </div>

            {/* Price & Date */}
            <div className="flex items-center justify-between gap-2 border-b border-bp-border pb-3">
              <div className="flex items-center gap-1 text-xs text-bp-muted tabular-nums">
                <Calendar className="size-3.5" />
                <span>{formatDate(item?.created_at)}</span>
              </div>
              <div className="text-right">
                <p className="m-0 text-[15px] font-bold tabular-nums text-amber-800 dark:text-amber-300">
                  {formatPrice(item?.total_price)} so'm
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={(e) => handleSellOrder(e, item)}
                className="bp-focus flex h-11 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl bg-bp-ok-soft font-bold text-bp-ok transition active:scale-[0.98]"
              >
                <CheckCircle2 className="size-[18px]" />
                Sotish
              </button>
              <button
                onClick={(e) => handleCancelOrder(e, item)}
                className="bp-focus flex h-11 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl border border-bp-danger-line bg-transparent font-bold text-bp-danger transition hover:bg-bp-danger-soft-hover active:scale-[0.98]"
              >
                <XCircle className="size-[18px]" />
                Bekor
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table View */}
      <div className="hidden lg:block">
        <table className={cx(TABLE.table, "table-fixed")}>
          <thead className="sticky top-0 z-20">
            <tr className={TABLE.headRow}>
              <th className={cx(TH, "text-left w-[50px]")}>
                #
              </th>
              <th className={cx(TH, "text-left w-[15%]")}>
                {t("mijoz")}
              </th>
              <th className={cx(TH, "text-left w-[12%]")}>
                {t("phone")}
              </th>
              <th className={cx(TH, "text-left w-[10%]")}>
                {t("detail.address")}
              </th>
              <th className={cx(TH, "text-left w-[10%]")}>
                {t("market")}
              </th>
              <th className={cx(TH, "text-left w-[10%]")}>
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
              {/*
                ⚠️ Muddat ustuni KENG. Nishon ichida ikki ma'lumot bor
                («6 kun kechikdi · 12 000 so'm») va u bo'linmaydi —
                tor ustunda matn uch qatorga tushib, jadval o'qilmas
                bo'lib qolgandi.
              */}
              <th className={cx(TH, "text-left w-[15%]")}>
                {t("deadline.columnDeadline")}
              </th>
              <th className={cx(TH, "text-center w-[140px]")}>
                {t("harakat")}
              </th>
            </tr>
          </thead>
          <tbody>
            {orders.map((item: any, index: number) => (
              <tr
                key={item?.id}
                onClick={() => navigate(`/orders/order-detail/${item.id}`)}
                className={cx(TABLE.row, "cursor-pointer")}
              >
                <td className={cx(TD, "text-bp-faint tabular-nums")}>
                  {(page - 1) * limit + index + 1}
                </td>
                <td className={TD}>
                  <div className="flex min-w-0 items-center gap-2">
                    <div className={cx("flex size-7 flex-shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.amber)}>
                      <User className="size-3.5" />
                    </div>
                    <span className="min-w-0 truncate font-semibold text-bp-text">
                      {item?.customer?.name}
                    </span>
                    <ReplacementBadge order={item} />
                  </div>
                </td>
                <td className={cx(TD, "text-xs text-bp-muted tabular-nums")}>
                  <span className="truncate block">
                    {formatPhone(item?.customer?.phone_number)}
                  </span>
                </td>
                <td className={cx(TD, "text-bp-text")}>
                  <span className="truncate block">
                    {item?.district?.name ||
                      item?.customer?.district?.name ||
                      "-"}
                  </span>
                </td>
                <td className={cx(TD, "text-xs text-bp-muted")}>
                  <span className="truncate block">{item?.market?.name}</span>
                </td>
                <td className={TD}>
                  <span className={cx("inline-flex h-6 max-w-full items-center truncate rounded-bp-pill px-2.5 text-xs font-semibold", TONE_SOFT.orange)}>
                    {st("waiting")}
                  </span>
                </td>
                <td className={cx(TD, TABLE.num)}>
                  <span className="font-bold text-bp-text">
                    {formatPrice(item?.total_price)}
                  </span>
                </td>
                <td className={cx(TD, "truncate text-bp-muted")}>
                  {t(`${item?.where_deliver}`)}
                </td>
                <td className={cx(TD, "text-xs leading-[1.4] text-bp-muted tabular-nums")}>
                  {formatDate(item?.created_at)}
                </td>
                <td className={TD}>
                  {/*
                    Muddat nishoni — `safe` holatda KO'RINMAYDI, shuning
                    uchun kataklar ko'pincha bo'sh turadi. Bu ataylab:
                    har qatorga belgi qo'yilsa ogohlantirish shovqinga
                    ko'milib ketardi.
                  */}
                  <DeadlineBadge row={deadlineById.get(item?.id)} />
                </td>
                <td className={TD}>
                  <div className="flex items-center justify-center gap-1.5">
                    <button
                      onClick={(e) => handleSellOrder(e, item)}
                      className="bp-focus h-8 cursor-pointer whitespace-nowrap rounded-bp-seg bg-bp-ok-soft px-2.5 text-xs font-bold text-bp-ok transition-opacity hover:opacity-85"
                    >
                      {t("sotish")}
                    </button>
                    <button
                      onClick={(e) => handleCancelOrder(e, item)}
                      className="bp-focus h-8 cursor-pointer whitespace-nowrap rounded-bp-seg border border-bp-danger-line bg-transparent px-2.5 text-xs font-bold text-bp-danger transition-colors hover:bg-bp-danger-soft-hover"
                    >
                      Bekor
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex justify-center pt-3 lg:border-t lg:border-bp-border lg:px-3.5 lg:pb-3.5">
        <Pagination
          showSizeChanger
          current={page}
          total={total}
          pageSize={limit}
          onChange={onChange}
          className={PAGINATION_CLS}
        />
      </div>
      </div>

      {/* Popup Modal */}
      <Popup isShow={isShow} onClose={closePopup} sheetOnPhone>
        <div className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[20px] bg-bp-card text-bp-text shadow-bp-pop md:max-h-[90vh] md:w-[420px] md:max-w-[calc(100vw-48px)] md:rounded-2xl md:border md:border-bp-border">
          {/* Header — och yashil (sotish) / och qizil (bekor qilish) */}
          <div
            className={`flex shrink-0 flex-col gap-3 px-4 pb-3.5 pt-2 md:pt-4 ${
              urlType.current === "sell"
                ? TONE_SOFT.green
                : TONE_SOFT.red
            }`}
          >
            <span aria-hidden="true" className="mx-auto block h-1 w-9 rounded-full bg-current opacity-30 md:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-lg font-bold">
                {partleSoldShow
                  ? `Qisman ${urlType.current === "sell" ? "sotish" : "bekor qilish"}`
                  : urlType.current === "sell"
                    ? "Sotish"
                    : "Bekor qilish"}
              </h2>
              <button
                onClick={closePopup}
                className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-card transition-opacity hover:opacity-80"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Customer Info Card */}
            <div className="rounded-bp-in border border-bp-border bg-bp-card p-3">
              <div className="flex items-center gap-3">
                <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-[10px] bg-current/10">
                  <User className="size-6" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <h3 className="m-0 truncate text-[15px] font-bold text-bp-text">
                    {order.current?.customer?.name || "—"}
                  </h3>
                  <div className="flex items-center gap-1.5 text-[13px] text-bp-muted tabular-nums">
                    <Phone className="size-[13px]" />
                    <span>
                      {formatPhone(order.current?.customer?.phone_number) ||
                        "—"}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-end justify-between gap-2 border-t border-bp-border pt-3">
                <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-bp-muted">
                  <MapPin className="size-3.5 shrink-0" />
                  <span>
                    {order.current?.district?.name ||
                      order.current?.customer?.district?.name ||
                      "—"}
                  </span>
                </div>
                <div className="shrink-0 text-right">
                  <p className="m-0 text-xs text-bp-muted">Jami summa</p>
                  <p className="m-0 text-lg font-bold text-bp-text tabular-nums">
                    {order.current?.total_price
                      ? formatPrice(order.current.total_price)
                      : "0"}{" "}
                    <span className="text-[13px] font-medium">so'm</span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {/* ALMASHTIRISH (kafolat-swap) — majburiy tasdiq */}
            {urlType.current === "sell" &&
              order.current?.replacement_of_order_id && (
                <div className="mb-4 overflow-hidden rounded-bp-in border-2 border-amber-600 bg-amber-100 dark:border-amber-300 dark:bg-amber-500/15">
                  <div className="flex items-start gap-2 bg-amber-200 p-3 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    <AlertCircle className="mt-px size-5 flex-shrink-0" />
                    <p className="m-0 text-sm font-bold leading-[1.4]">
                      ALMASHTIRISH: eski buyurtma
                      {order.current?.replacementOf?.order_number
                        ? ` #${order.current.replacementOf.order_number}`
                        : ""}{" "}
                      mahsulotini mijozdan olib, marketga qaytaring!
                    </p>
                  </div>
                  <label className="flex min-h-[52px] cursor-pointer select-none items-center gap-3 p-3">
                    <input
                      type="checkbox"
                      checked={oldItemCollected}
                      onChange={(e) => setOldItemCollected(e.target.checked)}
                      className="size-[22px] flex-shrink-0 cursor-pointer accent-amber-600"
                    />
                    <span className="text-sm font-medium leading-[1.4] text-bp-text">
                      Eski mahsulotni mijozdan oldim (marketga qaytarish uchun)
                    </span>
                  </label>
                </div>
              )}

            {/* Partial Toggle Button - ONLY FOR SELL (almashtirishda yashiriladi) */}
            {urlType.current === "sell" &&
              !order.current?.replacement_of_order_id && (
              <button
                type="button"
                onClick={() => setPartlySoldShow((p) => !p)}
                className={`bp-focus mb-4 flex w-full cursor-pointer items-center gap-3 rounded-bp-in border-2 border-dashed p-3 text-left transition-colors ${
                  partleSoldShow
                    ? "border-amber-600 bg-amber-100 dark:border-amber-300 dark:bg-amber-500/15"
                    : "border-bp-border bg-transparent hover:border-bp-line-hover"
                }`}
              >
                <div
                  className={`flex size-10 flex-shrink-0 items-center justify-center rounded-[10px] ${
                    partleSoldShow
                      ? "bg-amber-600 text-white dark:bg-amber-300 dark:text-bp-card"
                      : "bg-bp-sub text-bp-muted"
                  }`}
                >
                  <AlertCircle className="size-5" />
                </div>
                <div className="flex flex-1 flex-col gap-0.5 text-left">
                  <p
                    className={`m-0 text-sm font-semibold ${
                      partleSoldShow
                        ? "text-amber-800 dark:text-amber-300"
                        : "text-bp-text"
                    }`}
                  >
                    Qisman sotish
                  </p>
                  <p className="m-0 text-xs text-bp-muted">
                    Mahsulotlarni alohida tanlash
                  </p>
                </div>
                <div
                  className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    partleSoldShow
                      ? "border-amber-600 bg-amber-600 dark:border-amber-300 dark:bg-amber-300"
                      : "border-bp-faint"
                  }`}
                >
                  {partleSoldShow && (
                    <div className="size-2 rounded-full bg-bp-card" />
                  )}
                </div>
              </button>
            )}

            {/* Partial Sell Items - ONLY FOR SELL */}
            {partleSoldShow && urlType.current === "sell" && (
              <div className="mb-4 rounded-bp-in bg-bp-sub p-3.5">
                <p className="m-0 mb-2.5 flex items-center gap-2 text-sm font-semibold text-bp-text">
                  <Package className="size-4" />
                  Mahsulotlar
                </p>
                <div className="space-y-2 max-h-36 overflow-y-auto">
                  {orderItemInfo.map((item, index) => (
                    <div
                      key={item.product_id}
                      className="flex items-center gap-2.5 rounded-bp-seg bg-bp-card p-2.5"
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <p className="m-0 truncate text-sm font-medium text-bp-text">
                          {item.name}
                        </p>
                        <p className="m-0 text-xs text-bp-muted">
                          Max: {item.maxQuantity} ta
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMinus(index)}
                          disabled={
                            item.quantity <= 0 ||
                            orderItemInfo.reduce(
                              (sum, i) => sum + i.quantity,
                              0,
                            ) <= 1
                          }
                          className="bp-focus flex size-10 cursor-pointer items-center justify-center rounded-bp-seg bg-bp-sub text-bp-muted transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <Minus className="size-4" />
                        </button>
                        <span className="w-9 text-center text-lg font-bold text-bp-text tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePlus(index)}
                          disabled={
                            item.quantity >= (item.maxQuantity ?? Infinity)
                          }
                          className="bp-focus flex size-10 cursor-pointer items-center justify-center rounded-bp-seg bg-bp-ok-soft text-bp-ok transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <Plus className="size-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4">
                  <label className="mb-2 block text-sm font-medium text-bp-text">
                    To'lov summasi <span className="text-bp-bad">*</span>
                  </label>
                  <div className="relative">
                    <Input
                      className="h-12 rounded-bp-ctl! pr-16! text-[17px]! font-semibold tabular-nums"
                      placeholder="0"
                      value={totalPrice}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, "");
                        const formatted = new Intl.NumberFormat("uz-UZ").format(
                          Number(raw || 0),
                        );
                        setTotalPrice(formatted);
                      }}
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-medium text-bp-faint">
                      so'm
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Form */}
            <Form form={form} onFinish={onFinish} layout="vertical">
              {/* Qo'shimcha to'lov — faqat markazga yetkazishda yoki bekor qilishda ko'rsatiladi */}
              {(() => {
                const profile = profileData?.data;
                const currentOrder = order.current;
                const isCenter = currentOrder?.where_deliver === "center";
                const isSell = urlType.current === "sell";

                // Uyga yetkazish + sotish = ortiqcha xarajat yozish mumkin emas
                if (!isCenter && isSell) return null;

                const courierCenterTariff =
                  currentOrder?.courier_tariff != null && isCenter
                    ? currentOrder.courier_tariff
                    : (profile?.tariff_center ?? 0);
                const courierHomeTariff = profile?.tariff_home ?? 0;
                const courierTariff = isCenter
                  ? courierCenterTariff
                  : courierHomeTariff;

                // ⚠️ SERVER QOIDASI BILAN BIR XIL (`extra-cost-limit.util.ts`).
                // Tariflar teng bo'lganda server markaz tarifining YARMINI
                // ruxsat beradi — avval bu yerda TO'LIQ tarif ko'rsatilib,
                // kuryerga 2 barobar katta maksimum ko'rinardi.
                const sellMax =
                  courierHomeTariff - courierCenterTariff > 0
                    ? courierHomeTariff - courierCenterTariff
                    : Math.floor(Math.max(0, courierCenterTariff) / 2);
                const maxExtraCost = isSell
                  ? isCenter
                    ? sellMax
                    : 0 // uyga yetkazishda qo'shimcha xarajat MUMKIN EMAS
                  : courierTariff;

                const parsedExtra = extraCostValue
                  ? Number(extraCostValue.replace(/[^\d]/g, ""))
                  : 0;
                const isOverLimit =
                  parsedExtra > maxExtraCost && maxExtraCost > 0;

                return (
                  <div className="mb-4 flex flex-col gap-2.5">
                    <label className="flex items-center gap-2 text-sm font-medium text-bp-text">
                      <div className={cx("flex size-7 shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.blue)}>
                        <Plus className="size-4" />
                      </div>
                      Qo'shimcha to'lov
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={extraCostValue}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, "");
                          const formatted = raw
                            ? new Intl.NumberFormat("uz-UZ").format(Number(raw))
                            : "";
                          setExtraCostValue(formatted);
                          form.setFieldValue(
                            "extraCost",
                            raw ? Number(raw) : undefined,
                          );
                        }}
                        className={`h-14 w-full rounded-bp-ctl border bg-bp-card px-4 pr-16 text-lg font-semibold text-bp-text tabular-nums outline-none transition placeholder:text-bp-faint ${
                          isOverLimit
                            ? "border-bp-danger shadow-bp-ring-bad"
                            : "border-bp-line hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring"
                        }`}
                      />
                      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-base font-medium text-bp-faint">
                        so'm
                      </span>
                    </div>
                    {maxExtraCost > 0 && (
                      <div
                        className={`flex items-start gap-2 rounded-bp-seg px-3 py-2 text-xs leading-[1.4] ${
                          isOverLimit
                            ? "bg-bp-bad-soft text-bp-bad"
                            : "bg-bp-warn-soft text-bp-warn"
                        }`}
                      >
                        <AlertCircle className="size-4 shrink-0" />
                        <span>
                          {isOverLimit
                            ? `Limit oshib ketdi! Maks ortiqcha xarajat: ${maxExtraCost.toLocaleString("uz-UZ")} so'm`
                            : `Maks ortiqcha xarajat: ${maxExtraCost.toLocaleString("uz-UZ")} so'm (xizmat haqqingiz)`}
                        </span>
                      </div>
                    )}
                    {isSell && !isCenter && parsedExtra > 0 && (
                      <div className="flex items-start gap-2 rounded-bp-seg bg-bp-bad-soft px-3 py-2 text-xs leading-[1.4] text-bp-bad">
                        <AlertCircle className="size-4 shrink-0" />
                        <span>
                          Uyga yetkaziladigan buyurtmada qo'shimcha xarajat
                          yozib bo'lmaydi — uy tarifi allaqachon yuqori.
                        </span>
                      </div>
                    )}

                    {/* Foto isbot — market bayrog'i yoqilgan bo'lsa MAJBURIY */}
                    <ExtraCostProofField
                      required={
                        order.current?.market?.extra_cost_proof_required === true
                      }
                      amount={parsedExtra}
                      onChange={setProofValue}
                      resetKey={order.current?.id}
                    />
                  </div>
                );
              })()}

              {/* Izoh */}
              <div className="mb-1">
                <label className="mb-2.5 flex items-center gap-2 text-sm font-medium text-bp-text">
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-bp-seg bg-bp-brand-soft text-bp-brand-ink">
                    <MessageSquare className="size-4" />
                  </div>
                  Izoh
                  <span className="text-xs font-normal text-bp-faint">
                    (ixtiyoriy)
                  </span>
                </label>
                <Form.Item name="comment" className="mb-0">
                  <Input.TextArea
                    className="min-h-[100px]! rounded-bp-ctl! border-bp-line! bg-bp-card! px-4! py-3.5! text-[15px]! text-bp-text! placeholder:text-bp-faint! hover:border-bp-line-hover! focus:border-bp-focus! focus:shadow-bp-ring!"
                    placeholder="Izoh yozing..."
                    rows={3}
                    style={{ resize: "none" }}
                  />
                </Form.Item>
              </div>
            </Form>
          </div>

          {/* Fixed Bottom Button - Single Full Width */}
          <div className="shrink-0 border-t border-bp-border bg-bp-strip px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 md:pb-4">
            {(() => {
              const blockReplacement =
                urlType.current === "sell" &&
                !!order.current?.replacement_of_order_id &&
                !oldItemCollected;
              const disabled = getIsPending() || blockReplacement;
              return (
            <button
              type="button"
              onClick={() => form.submit()}
              disabled={disabled}
              className={`bp-focus flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-bp-ctl text-base font-semibold transition-colors active:scale-[0.98] ${
                urlType.current === "sell"
                  ? "bp-primary shadow-bp-brand hover:bg-bp-primary-hover"
                  : "bg-bp-danger-fill text-white hover:bg-bp-danger-hover"
              } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
            >
              {getIsPending() ? (
                <Loader2 className="size-5 animate-spin" />
              ) : urlType.current === "sell" ? (
                <>
                  <CheckCircle2 className="size-5" />
                  Sotish
                </>
              ) : (
                <>
                  <XCircle className="size-5" />
                  Bekor qilish
                </>
              )}
            </button>
              );
            })()}
          </div>
        </div>
      </Popup>
    </div>
  );
};

export default memo(WaitingOrders);
