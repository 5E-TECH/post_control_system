import {
  Form,
  Input,
  Pagination,
  type FormProps,
  type PaginationProps,
} from "antd";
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
  RotateCcw,
  Warehouse,
  MessageSquare,
} from "../../../../../shared/ui/icons";
import {
  Card,
  TABLE,
  TONE_SOFT,
  cx,
  type Tone,
} from "../../../../../shared/ui/bp";
import { memo, useEffect, useRef, useState, type MouseEvent } from "react";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";
import EmptyPage from "../../../../../shared/components/empty-page";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { useNavigate } from "react-router-dom";
import ConfirmPopup from "../../../../../shared/components/confirmPopup";
import Popup from "../../../../../shared/ui/Popup";
import type { FieldType } from "../waiting-orders";
import { useParamsHook } from "../../../../../shared/hooks/useParams";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import { useProfile } from "../../../../../shared/api/hooks/useProfile";
import ReplacementBadge from "../../../../../shared/components/replacement-badge";
import ExtraCostProofField, {
  type ProofFieldValue,
} from "../../../../../shared/components/ExtraCostProofField";
import {
  formatMoment,
  returnStageDisplay,
} from "../../../../../shared/lib/returnStage";

// Holat ranglari — «Okean» dizayn tizimidagi yagona holat jadvali (order-view
// bilan bir xil): «Sotilgan» indigo (violet), «Yo'lda» amber.
const statusConfig: Record<string, Tone> = {
  new: "sky",
  received: "green",
  // ⚠️ Server statusi BO'SHLIQ bilan: "on the road" (Order_status.ON_THE_ROAD).
  // Ilgari faqat `on_the_road` kaliti bor edi — «Yo'lda» rangsiz (closed
  // rangida) chiqardi. Eski kalit zarar qilmagani uchun qoldirildi.
  "on the road": "amber",
  on_the_road: "amber",
  waiting: "orange",
  sold: "violet",
  cancelled: "red",
  paid: "emerald",
  partly_paid: "teal",
  // Server qiymati — "cancelled (sent)" (Order_status.CANCELLED_SENT).
  "cancelled (sent)": "rose",
  cancelled_sent: "rose",
  closed: "zinc",
};

/** Kompyuter jadvali katakchalari (dizayn «CourierOrdersDesk»: 13 px, ixcham). */
const TH = "h-10 px-2 font-semibold whitespace-nowrap first:pl-4 last:pr-4";
const TD = "px-2 py-3 first:pl-4 last:pr-4";

/** Skelet bo'lagi (dizayn «CourierOrdersLoadingMob»). */
const SK = "block rounded-md bg-bp-skel";

/** antd sahifalash — «Okean»: 36 px tugmalar, joriy sahifa asosiy rangda. */
const PAGER =
  "tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center";

const AllOrders = () => {
  const { t } = useTranslation("orderList");
  const { t: st } = useTranslation("status");
  const navigate = useNavigate();

  const {
    getCourierOrders,
    sellOrder,
    cancelOrder,
    rollbackOrder,
    partlySellOrder,
  } = useOrder();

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

  const [isShow, setIsShow] = useState<boolean>(false);
  const [isShowModal, setIsShowModal] = useState<boolean>(false);
  const [extraCostValue, setExtraCostValue] = useState<string>("");
  // Qo'shimcha xarajat isboti (foto id'lari + kategoriya). Sotuv so'rovi
  // JSON bo'lib qoladi — bu yerda faqat id'lar to'planadi.
  const [proofValue, setProofValue] = useState<ProofFieldValue>({});
  const orderId = useRef<string | null>(null);
  const { handleSuccess, handleApiError, handleWarning } = useApiNotification();
  const { getUser: getProfile } = useProfile();
  const { data: profileData } = getProfile();

  const order = useRef<any | null>(null);
  const urlType = useRef<string | null>(null);

  const handleSellOrder = (
    e: MouseEvent<HTMLButtonElement | HTMLElement>,
    item: any,
  ) => {
    e.stopPropagation();
    order.current = item;
    urlType.current = "sell";
    setIsShow(true);
  };

  const handleCancelOrder = (
    e: MouseEvent<HTMLButtonElement | HTMLElement>,
    item: any,
  ) => {
    e.stopPropagation();
    order.current = item;
    urlType.current = "cancel";
    setIsShow(true);
  };

  const handleRollback = (
    e: MouseEvent<HTMLButtonElement | HTMLElement>,
    id: string,
  ) => {
    e.stopPropagation();
    orderId.current = id;
    setIsShowModal(true);
  };

  const handleConfirm = () => {
    const id = orderId.current;
    rollbackOrder.mutate(
      { id: id as string, target_status: "waiting" },
      {
        onSuccess: () => {
          handleSuccess("Buyurtma muvaffaqiyatli ortga qaytarildi");
          setIsShowModal(false);
        },
        onError: (err: any) =>
          handleApiError(err, "Buyurtma qaytarilishda xatolik"),
      },
    );
  };

  const resetPopupState = () => {
    form.resetFields();
    setPartlySoldShow(false);
    setOrderItemInfo([]);
    setTotalPrice("");
    setExtraCostValue("");
    order.current = null;
    urlType.current = null;
  };

  const closePopup = () => {
    resetPopupState();
    setIsShow(false);
  };

  const [form] = Form.useForm<FieldType>();
  const onFinish: FormProps<FieldType>["onFinish"] = (values) => {
    const item = order.current;
    const type = urlType.current;

    // Parse extraCost from formatted state string
    const parsedExtraCost = extraCostValue
      ? Number(String(extraCostValue).replace(/[^\d]/g, ""))
      : undefined;

    if (type === "sell") {
      if (partleSoldShow) {
        const order_item_info = orderItemInfo.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        }));

        if (
          totalPrice === undefined ||
          totalPrice === null ||
          totalPrice === "" ||
          Number(totalPrice) < 0
        ) {
          handleWarning("Buyurtma summasini minimal 0 bolishi kerak");
          return;
        }
        const data = {
          order_item_info,
          totalPrice: Number(String(totalPrice).split(",").join("")),
          extraCost: parsedExtraCost,
          comment: values?.comment,
          // Isbot maydonlari — faqat xarajat kiritilgan bo'lsa to'ladi.
          ...proofValue,
        };
        partlySellOrder.mutate(
          { id: order.current.id, data },
          {
            onSuccess: () => {
              closePopup();
              handleSuccess("Buyurtma muvaffaqiyatli qisman sotildi");
            },
            onError: (err: any) => {
              handleApiError(err, "Buyurtma qisman sotilishda xatolik");
            },
          },
        );
      } else {
        const data = {
          comment: values?.comment,
          extraCost: parsedExtraCost,
          ...proofValue,
        };
        sellOrder.mutate(
          { id: item?.id as string, data },
          {
            onSuccess: () => {
              closePopup();
              handleSuccess("Buyurtma muvaffaqiyatli sotildi");
            },
            onError: (err: any) => {
              handleApiError(err, "Buyurtmani sotishda xatolik");
            },
          },
        );
      }
    } else {
      if (partleSoldShow) {
        const order_item_info = orderItemInfo.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        }));
        if (
          totalPrice === undefined ||
          totalPrice === null ||
          totalPrice === "" ||
          Number(totalPrice) < 0
        ) {
          handleWarning("Buyurtma summasini minimal 0 bolishi kerak");
          return;
        }
        const data = {
          order_item_info,
          totalPrice: Number(String(totalPrice).split(",").join("")),
          extraCost: parsedExtraCost,
          comment: values?.comment,
          ...proofValue,
        };
        partlySellOrder.mutate(
          { id: order.current.id, data },
          {
            onSuccess: () => {
              closePopup();
              handleSuccess("Buyurtma muvaffaqiyatli qisman bekor qilindi");
            },
            onError: (err: any) => {
              handleApiError(err, "Buyurtmani qisman bekor qilishda xatolik");
            },
          },
        );
      } else {
        const data = {
          comment: values?.comment,
          extraCost: parsedExtraCost,
          ...proofValue,
        };
        cancelOrder.mutate(
          { id: item?.id as string, data },
          {
            onSuccess: () => {
              closePopup();
              handleSuccess("Buyurtma muvaffaqiyatli bekor qilindi");
            },
            onError: (err: any) => {
              handleApiError(err, "Buyurtmani bekor qilishda xatolik");
            },
          },
        );
      }
    }
  };

  const [partleSoldShow, setPartlySoldShow] = useState<boolean>(false);
  const [orderItemInfo, setOrderItemInfo] = useState<any[]>([]);
  const [totalPrice, setTotalPrice] = useState<number | string>("");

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

  useEffect(() => {
    if (search || districtId || marketId || whereDeliver) {
      setParam("page", 1);
    }
  }, [search, districtId, marketId, whereDeliver]);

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

  const getStatusStyle = (status: string) => {
    const config = statusConfig[status] || statusConfig.closed;
    return TONE_SOFT[config];
  };

  /**
   * Bekor-qaytarish zanjirida XOM status yarim haqiqat: `cancelled (sent)`
   * "yo'lda" degan ma'noni beradi, holbuki posilka markazda bo'lishi mumkin.
   * Kuryer o'z posilkasining markazga yetib kelganini SHU yorliqdan ko'radi.
   */
  const stageOf = (order: unknown) => returnStageDisplay(order as never);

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
            <div key={k} className="flex items-center gap-4"><span className={cx(SK, "size-7 rounded-[10px]")} /><span className={cx(SK, "h-3.5 flex-1")} /><span className={cx(SK, "h-[22px] w-24 rounded-bp-pill")} /><span className={cx(SK, "h-3.5 w-20")} /><span className={cx(SK, "h-8 w-28 rounded-bp-seg")} /></div>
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
    // Kompyuterda jadval + sahifalash bitta kartada (`overflow-clip` —
    // burchaklar qirqiladi, `sticky` sarlavha ishlashda davom etadi).
    <div className="lg:overflow-clip lg:rounded-bp-card lg:border lg:border-bp-border lg:bg-bp-card lg:shadow-bp-card">
      {/* Mobile Card View — telefonda 1 ustun, planshetda 2 ustun */}
      <div className="grid gap-3 md:grid-cols-2 lg:hidden">
        {orders.map((item: any, index: number) => (
          <div
            key={item?.id}
            onClick={() => navigate(`/orders/order-detail/${item.id}`)}
            className="flex cursor-pointer flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-3.5 text-bp-text shadow-bp-card transition active:scale-[0.99]"
          >
            {/* Header: Status + Index */}
            <div className="flex items-start justify-between gap-2">
              <span
                title={(() => { const sg = stageOf(item); return sg ? st(sg.titleKey) : undefined; })()}
                className={`inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold ${
                  stageOf(item)?.tone ?? getStatusStyle(item.status)
                }`}
              >
                <Package className="size-[13px] shrink-0" />
                {(() => { const sg = stageOf(item); return sg ? st(sg.labelKey) : st(`${item.status}`); })()}
              </span>
              <span className="text-xs text-bp-faint tabular-nums">
                #{(page - 1) * limit + index + 1}
              </span>
            </div>

            {/* Customer Info */}
            <div className="flex items-center gap-3">
              <div className={cx("flex size-10 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.blue)}>
                <User className="size-5" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <h3 className="m-0 truncate text-[15px] font-bold text-bp-text">
                    {item?.customer?.name || "Noma'lum"}
                  </h3>
                  <ReplacementBadge order={item} className="my-0.5" />
                </div>
                <a
                  href={`tel:${item?.customer?.phone_number}`}
                  onClick={(e) => e.stopPropagation()}
                  className="-mt-2.5 inline-flex min-h-9 items-end gap-1.5 self-start pb-0.5 text-[13px] text-bp-muted tabular-nums hover:text-bp-brand-ink"
                >
                  <Phone className="size-[13px] shrink-0 text-bp-ok" />
                  <span>{formatPhone(item?.customer?.phone_number)}</span>
                </a>
              </div>
            </div>

            {/*
              MARKAZ QABUL QILGANI — KURYER UCHUN JAVOB.
              ⚠️ Bekor qilingan posilkaning statusi markazga topshirilgandan
              keyin ham `cancelled (sent)` da qoladi. Kuryerda "men bergandim,
              nega hali ham bekor-jo'natilgan?" degan savol tug'ilmasligi uchun
              yorliq «Markazda» deydi, bu qator esa QACHON qabul qilinganini
              aniq ko'rsatadi — ya'ni kuryerning javobgarligi yopilgan.
            */}
            {item?.center_received_at && (
              <div className="inline-flex items-center gap-1.5 self-start rounded-bp-seg bg-sky-100 px-2.5 py-[5px] text-xs font-semibold text-sky-700 tabular-nums dark:bg-sky-500/15 dark:text-sky-300">
                <Warehouse className="size-3.5 shrink-0" />
                Markaz qabul qildi: {formatMoment(item.center_received_at)}
              </div>
            )}

            {/* Info Row */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-bp-muted">
              <div className="flex min-w-0 items-center gap-1">
                <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                <span className="truncate max-w-[130px]">
                  {item?.district?.name ||
                    item?.customer?.district?.name ||
                    "-"}
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-1">
                <Store className="size-3.5 shrink-0 text-bp-faint" />
                <span className="truncate max-w-[130px]">
                  {item?.market?.name || "-"}
                </span>
              </div>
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
                <span>{t(`${item?.where_deliver}`)}</span>
              </div>
            </div>

            {/* Price & Date */}
            <div className="flex items-center justify-between gap-2 border-b border-bp-border pb-3 last:border-b-0 last:pb-0">
              <div className="flex items-center gap-1.5 text-xs text-bp-muted tabular-nums">
                <Calendar className="size-3.5 shrink-0" />
                <span>{formatDate(item?.created_at)}</span>
              </div>
              <div className="text-right">
                <p className="m-0 whitespace-nowrap text-[15px] font-bold text-blue-700 tabular-nums dark:text-blue-300">
                  {formatPrice(item?.total_price)} so'm
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            {item?.status === "waiting" ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={(e) => handleSellOrder(e, item)}
                  className="bp-focus flex h-11 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl bg-bp-ok-soft font-bold text-bp-ok transition active:scale-[0.98]"
                >
                  <CheckCircle2 className="size-[18px] shrink-0" />
                  Sotish
                </button>
                <button
                  onClick={(e) => handleCancelOrder(e, item)}
                  className="bp-focus flex h-11 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl border border-bp-danger-line bg-transparent font-bold text-bp-danger transition hover:bg-bp-danger-soft-hover active:scale-[0.98]"
                >
                  <XCircle className="size-[18px] shrink-0" />
                  Bekor
                </button>
              </div>
            ) : item?.status === "sold" || item?.status === "cancelled" ? (
              <button
                onClick={(e) => handleRollback(e, item?.id)}
                className="bp-focus flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-bp-ctl border border-bp-line bg-bp-card font-semibold text-bp-text transition hover:border-bp-line-hover hover:bg-bp-strip active:scale-[0.98]"
              >
                <RotateCcw className="size-4 shrink-0" />
                Ortga qaytarish
              </button>
            ) : null}
          </div>
        ))}
      </div>

      {/* Desktop Table View */}
      <div className="hidden lg:block">
        <table className="w-full table-fixed border-collapse text-[13px] text-bp-text">
          <thead className="sticky top-0 z-20">
            <tr className={TABLE.headRow}>
              <th className={cx(TH, "text-left w-[3%]")}>
                #
              </th>
              <th className={cx(TH, "text-left w-[16%]")}>
                {t("mijoz")}
              </th>
              <th className={cx(TH, "text-left w-[11%]")}>
                {t("phone")}
              </th>
              <th className={cx(TH, "text-left w-[10%]")}>
                {t("detail.address")}
              </th>
              <th className={cx(TH, "text-left w-[10%]")}>
                {t("market")}
              </th>
              <th className={cx(TH, "text-left w-[11%]")}>
                {t("status")}
              </th>
              <th className={cx(TH, "text-right w-[9%]")}>
                {t("price")}
              </th>
              <th className={cx(TH, "text-left w-[10%]")}>
                {t("delivery")}
              </th>
              <th className={cx(TH, "text-left w-[8%]")}>
                {t("sana")}
              </th>
              <th className={cx(TH, "text-center w-[12%]")}>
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
                    <div className={cx("flex size-7 shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.blue)}>
                      <User className="size-3.5" />
                    </div>
                    <span className="min-w-0 font-semibold leading-[1.3] text-bp-text">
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
                  <span
                    title={(() => { const sg = stageOf(item); return sg ? st(sg.titleKey) : undefined; })()}
                    className={`inline-block h-6 max-w-full truncate rounded-bp-pill px-2.5 align-middle text-xs font-semibold leading-6 ${
                      stageOf(item)?.tone ?? getStatusStyle(item.status)
                    }`}
                  >
                    {(() => { const sg = stageOf(item); return sg ? st(sg.labelKey) : st(`${item.status}`); })()}
                  </span>
                </td>
                <td className={cx(TD, "text-right")}>
                  <span className="whitespace-nowrap font-bold text-bp-text tabular-nums">
                    {formatPrice(item?.total_price)}
                  </span>
                </td>
                <td className={cx(TD, "text-bp-muted")}>
                  <span className="truncate block">
                    {t(`${item?.where_deliver}`)}
                  </span>
                </td>
                <td className={cx(TD, "text-xs leading-[1.4] text-bp-muted tabular-nums")}>
                  <span className="block">
                    {formatDate(item?.created_at)}
                  </span>
                </td>
                <td className={TD}>
                  {item?.status === "waiting" ? (
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        onClick={(e) => handleSellOrder(e, item)}
                        className="bp-focus h-8 cursor-pointer whitespace-nowrap rounded-bp-seg bg-bp-ok-soft px-2 text-xs font-bold text-bp-ok transition-colors"
                      >
                        {t("sotish")}
                      </button>
                      <button
                        onClick={(e) => handleCancelOrder(e, item)}
                        className="bp-focus h-8 cursor-pointer whitespace-nowrap rounded-bp-seg border border-bp-danger-line bg-transparent px-2 text-xs font-bold text-bp-danger transition-colors hover:bg-bp-danger-soft-hover"
                      >
                        Bekor
                      </button>
                    </div>
                  ) : item?.status === "sold" ||
                    item?.status === "cancelled" ? (
                    <div className="flex justify-center">
                      <button
                        onClick={(e) => handleRollback(e, item?.id)}
                        className="bp-focus flex size-8 cursor-pointer items-center justify-center rounded-bp-seg border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text"
                      >
                        <RotateCcw className="size-4" />
                      </button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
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

      {/* Rollback Confirm Popup */}
      <ConfirmPopup
        isShow={isShowModal}
        onCancel={() => setIsShowModal(false)}
        onConfirm={handleConfirm}
        description={t("popupTitle")}
        confirmClassName="bp-primary shadow-bp-brand hover:bg-bp-primary-hover active:bg-bp-primary-press"
      />

      {/* Sell/Cancel Popup — telefonda pastki varaqa */}
      <Popup isShow={isShow} onClose={closePopup} sheetOnPhone>
        <div className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[20px] bg-bp-card text-bp-text shadow-bp-pop md:max-h-[90vh] md:w-[420px] md:max-w-[calc(100vw-48px)] md:rounded-2xl md:border md:border-bp-border">
          {/* Header — sotishda yashil, bekor qilishda qizil och fon */}
          <div
            className={`flex shrink-0 flex-col gap-3 px-4 pb-3.5 pt-2 md:pt-4 ${
              urlType.current === "sell"
                ? TONE_SOFT.green
                : TONE_SOFT.red
            }`}
          >
            <span aria-hidden="true" className="mx-auto block h-1 w-9 rounded-full bg-current opacity-30 md:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-lg font-bold tracking-[-0.01em] text-current">
                {partleSoldShow
                  ? `Qisman ${urlType.current === "sell" ? "sotish" : "bekor qilish"}`
                  : urlType.current === "sell"
                    ? "Sotish"
                    : "Bekor qilish"}
              </h2>
              <button
                onClick={closePopup}
                className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-card text-current transition-colors hover:bg-bp-strip"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Customer Info Card */}
            <div className="flex flex-col gap-3 rounded-bp-in bg-bp-card p-3 text-bp-text">
              <div className="flex items-center gap-3">
                <div
                  className={`flex size-12 shrink-0 items-center justify-center rounded-[10px] ${
                    urlType.current === "sell" ? TONE_SOFT.green : TONE_SOFT.red
                  }`}
                >
                  <User className="size-6" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <h3 className="m-0 truncate text-[15px] font-bold text-bp-text">
                    {order.current?.customer?.name || "—"}
                  </h3>
                  <div className="flex items-center gap-1.5 text-[13px] text-bp-muted tabular-nums">
                    <Phone className="size-[13px] shrink-0" />
                    <span>
                      {formatPhone(order.current?.customer?.phone_number) ||
                        "—"}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-end justify-between gap-2 border-t border-bp-border pt-3">
                <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-bp-muted">
                  <MapPin className="size-3.5 shrink-0" />
                  <span className="truncate">
                    {order.current?.district?.name ||
                      order.current?.customer?.district?.name ||
                      "—"}
                  </span>
                </div>
                <div className="text-right">
                  <p className="m-0 text-xs text-bp-muted">Jami summa</p>
                  <p className="m-0 whitespace-nowrap text-lg font-bold text-bp-text tabular-nums">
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
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
            {/* Partial Toggle Button - ONLY FOR SELL */}
            {urlType.current === "sell" && (
              <button
                type="button"
                onClick={() => setPartlySoldShow((p) => !p)}
                className={`bp-focus flex w-full cursor-pointer items-center gap-3 rounded-bp-in border-2 border-dashed p-3 text-left transition-colors ${
                  partleSoldShow
                    ? "border-amber-500 bg-amber-100 dark:border-amber-400 dark:bg-amber-500/15"
                    : "border-bp-border bg-transparent hover:border-amber-300 dark:hover:border-amber-700"
                }`}
              >
                <div
                  className={`flex size-10 shrink-0 items-center justify-center rounded-[10px] ${
                    partleSoldShow
                      ? "bg-amber-500 text-white dark:bg-amber-400 dark:text-bp-card"
                      : "bg-bp-sub text-bp-muted"
                  }`}
                >
                  <AlertCircle className="size-5" />
                </div>
                <div className="flex flex-1 flex-col gap-0.5 text-left">
                  <p
                    className={`m-0 text-sm font-semibold ${
                      partleSoldShow
                        ? "text-amber-700 dark:text-amber-300"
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
                      ? "border-amber-500 bg-amber-500 dark:border-amber-400 dark:bg-amber-400"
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
              <div className="flex flex-col gap-2.5 rounded-bp-in bg-bp-sub p-3.5">
                <p className="m-0 flex items-center gap-2 text-sm font-semibold text-bp-text">
                  <Package className="size-4 shrink-0" />
                  Mahsulotlar
                </p>
                <div className="flex max-h-36 flex-col gap-2 overflow-y-auto">
                  {orderItemInfo.map((item, index) => (
                    <div
                      key={item.product_id}
                      className="flex items-center gap-2.5 rounded-bp-seg bg-bp-card p-2.5"
                    >
                      <div className="flex-1 min-w-0">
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

                <div className="mt-1">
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

                // ⚠️ SERVER QOIDASI BILAN BIR XIL bo'lishi SHART
                // (`extra-cost-limit.util.ts`). Avval bu yerda tariflar teng
                // bo'lganda TO'LIQ tarif ko'rsatilardi, server esa yarmini
                // ruxsat berardi — ya'ni kuryerga 2 BAROBAR katta maksimum
                // ko'rinib, u ko'rsatilgan summani yozib 400 olardi.
                //
                // Sotish (faqat markazga): uy va markaz tarifi FARQI;
                //   farq 0 bo'lsa markaz tarifining YARMI.
                // Bekor qilish: o'z xizmat haqqi (uyga/markazga ajratilmaydi).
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
                            : `Maks ortiqcha xarajat: ${maxExtraCost.toLocaleString("uz-UZ")} so'm`}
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
              <div className="flex flex-col gap-2.5">
                <label className="flex items-center gap-2 text-sm font-medium text-bp-text">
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
                    className="min-h-[100px]! rounded-bp-ctl! border-bp-line! bg-bp-card! px-4! py-3.5! text-base! text-bp-text! placeholder:text-bp-faint! hover:border-bp-line-hover! focus:border-bp-focus! focus:shadow-bp-ring!"
                    placeholder="Izoh yozing..."
                    rows={3}
                    style={{ resize: "none" }}
                  />
                </Form.Item>
              </div>
            </Form>
          </div>

          {/* Fixed Bottom Button - Single Full Width */}
          <div className="shrink-0 border-t border-bp-border bg-bp-strip px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3.5 md:pb-4">
            <button
              type="button"
              onClick={() => form.submit()}
              disabled={getIsPending()}
              className={`bp-focus flex h-14 w-full items-center justify-center gap-2 rounded-bp-ctl text-base font-semibold transition-colors active:scale-[0.98] disabled:bg-bp-dis-bg disabled:text-bp-dis-fg disabled:shadow-none ${
                urlType.current === "sell"
                  ? "bp-primary shadow-bp-brand hover:bg-bp-primary-hover"
                  : "bg-bp-danger-fill text-white hover:bg-bp-danger-hover"
              } ${getIsPending() ? "cursor-not-allowed" : "cursor-pointer"}`}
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
          </div>
        </div>
      </Popup>
    </div>
  );
};

export default memo(AllOrders);
