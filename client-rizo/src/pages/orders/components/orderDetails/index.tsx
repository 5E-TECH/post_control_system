import { memo, useState, type FC } from "react";
import Popup from "../../../../shared/ui/Popup";
import { useProduct } from "../../../../shared/api/hooks/useProduct";
import { InputNumber, Select } from "antd";
import TextArea from "antd/es/input/TextArea";
import { useOrder } from "../../../../shared/api/hooks/useOrder";
import { useParams } from "react-router-dom";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import type { RootState } from "../../../../app/store";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_PRODUCT_IMAGE,
  ORDER_COMMENT_MAX,
} from "../../../../shared/const";
import {
  Edit3,
  Trash2,
  Plus,
  X,
  ShoppingBag,
  Wallet,
  CreditCard,
  Banknote,
  MessageSquare,
  Truck,
  Home,
  MinusCircle,
  Check,
} from "../../../../shared/ui/icons";
import { Button } from "../../../../shared/ui/bp";
import { canEditOrderContents } from "../../../../shared/lib/orderEdit";

interface IProps {
  items: any[];
  to_be_paid: any;
  /**
   * Shu buyurtma bo'yicha SOF qo'shimcha xarajat (qo'shilgan − qaytarilgan).
   *
   * ⚠️ NEGA ALOHIDA QATOR KERAK. Xarajat market kassasidan ushlanadi,
   * ya'ni «To'langan» summasi «To'lanishi kerak» dan aynan shu qadar
   * KAM chiqadi. Avval bu faqat buyurtma IZOHIDA erkin matn bo'lib
   * yozilardi («!!! Bu buyurtmadan qo'shimcha 10000 ... ushlab qolingan»)
   * — market raqamlar nega mos kelmasligini tushunmasdi va «kam
   * to'lashdi» degan savol tug'ilardi.
   */
  extra_cost_net?: any;
  paid_amount: any;
  total_price: any;
  marketId: string;
  comment: string;
  deleveryStatus: string;
  status?: string;
  /** Buyurtma Elchi boshqaruvida — tahrir yopiq (server ham rad etadi). */
  elchiLocked?: boolean;
}

const Details: FC<IProps> = ({
  items = [],
  total_price,
  to_be_paid,
  extra_cost_net,
  paid_amount,
  marketId,
  comment,
  deleveryStatus,
  status,
  elchiLocked = false,
}) => {
  const { t } = useTranslation("orderList");
  const { id } = useParams();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [editItem, setEditItem] = useState("");
  const [addItem, setAddItem] = useState(false);
  const [newQty, setNewQty] = useState(1);
  const [totalPrice, setTotalPrice] = useState(total_price);
  const [updatedComment, setComment] = useState(comment);
  const [delevery, setDelivery] = useState(deleveryStatus);
  const [isProductsOpen, setIsProductsOpen] = useState(false);

  const { getProductsByMarket } = useProduct();
  const { data } = getProductsByMarket(marketId, isProductsOpen);

  const selectedProduct = data?.data?.products?.find(
    (p: any) => p.id === selectedId
  );

  const [orderItems, setOrderItems] = useState(
    items.map((item) => ({
      id: item.id,
      product_id: item.product.id,
      quantity: item.quantity,
      image_url: item.product.image_url,
      name: item.product.name,
    }))
  );

  const { role } = useSelector((state: RootState) => state.roleSlice);

  const { updateOrders } = useOrder();
  const { handleSuccess, handleApiError } = useApiNotification();

  const handlesubmit = () => {
    const payload: any = {};

    if (delevery !== deleveryStatus) payload.where_deliver = delevery;
    if (totalPrice !== total_price) payload.total_price = totalPrice;
    if (updatedComment !== comment) payload.comment = updatedComment;

    const initialItems = items.map((i) => ({
      product_id: i.product.id,
      quantity: i.quantity,
    }));

    const currentItems = orderItems.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
    }));

    const isSame =
      JSON.stringify(initialItems) === JSON.stringify(currentItems);

    if (!isSame) payload.order_item_info = currentItems;

    if (Object.keys(payload).length === 0) {
      return;
    }

    updateOrders.mutate(
      { id, data: payload },
      {
        onSuccess: () => {
          setIsModalOpen(false);
          handleSuccess("Order muvaffaqiyatli yangilandi");
        },
        onError: (err: any) => {
          handleApiError(err, "Order yangilashda muammo yuzaga berdi");
        },
      }
    );
  };

  const { Option } = Select;

  const marketOptions = data?.data?.products?.map((item: any) => (
    <Option key={item.id} value={item.id}>
      {item.name}
    </Option>
  ));

  return (
    <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card">
      {/* Header */}
      <div className="border-b border-bp-border px-5 py-4 max-md:px-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px]">
              <ShoppingBag className="size-[18px]" />
            </div>
            <div className="flex min-w-0 flex-col">
              <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                {t("detail.orderDetails")}
              </h3>
              <p className="m-0 text-xs text-bp-muted">
                {items.length} ta mahsulot
              </p>
            </div>
          </div>
          {canEditOrderContents({ status, role, elchiLocked }) && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="bp-focus flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-bp-ctl bg-bp-brand-soft px-3.5 text-sm font-semibold text-bp-brand-ink transition-colors hover:bg-bp-brand-press max-md:h-10"
            >
              <Edit3 className="size-4" />
              {t("detail.edit")}
            </button>
          )}
        </div>
      </div>

      {/* Items Table Header */}
      <div className="grid grid-cols-[minmax(0,1fr)_64px] gap-4 bg-bp-head px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-bp-head-ink md:grid-cols-[minmax(0,1fr)_120px] md:px-5">
        <div>{t("detail.product")}</div>
        <div className="text-right">{t("detail.qty")}</div>
      </div>

      {/* Items List */}
      <div className="divide-y divide-bp-border border-t border-bp-border">
        {items.map((item) => (
          <div
            key={item.id}
            className="grid grid-cols-[minmax(0,1fr)_64px] items-center gap-4 px-4 py-3 transition-colors hover:bg-bp-row-hover md:grid-cols-[minmax(0,1fr)_120px] md:px-5 md:py-3.5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-bp-in bg-bp-sub">
                <img
                  src={item.product.image_url ? `/uploads/${item.product.image_url}` : DEFAULT_PRODUCT_IMAGE}
                  alt={item.product.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = DEFAULT_PRODUCT_IMAGE;
                  }}
                />
              </div>
              <div className="min-w-0">
                <h4 className="m-0 truncate text-sm font-semibold text-bp-text">
                  {item.product.name}
                </h4>
              </div>
            </div>
            <div className="text-right">
              <span className="bp-num inline-flex h-[30px] min-w-10 items-center justify-center rounded-bp-pill bg-bp-brand-soft px-2.5 text-sm font-semibold text-bp-brand-ink">
                {item.quantity}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Comment Section */}
      {comment && (
        <div className="border-t border-bp-border bg-bp-warn-soft px-4 py-3.5 md:px-5">
          <div className="flex items-start gap-2.5">
            <MessageSquare className="mt-0.5 size-4 shrink-0 text-bp-warn" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="m-0 text-xs font-semibold text-bp-warn">
                Izoh
              </p>
              <p className="m-0 break-words text-[13px] text-bp-text">
                {comment}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Delivery Status */}
      <div className="border-t border-bp-border px-4 py-3.5 md:px-5">
        <div className="flex items-center gap-2">
          {deleveryStatus === "center" ? (
            <Truck className="size-4 shrink-0 text-blue-600 dark:text-blue-300" />
          ) : (
            <Home className="size-4 shrink-0 text-orange-600 dark:text-orange-300" />
          )}
          <span className="text-sm text-bp-muted">
            Yetkazish:
          </span>
          <span
            className={`inline-flex h-6 items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold ${
              deleveryStatus === "center"
                ? "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                : "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300"
            }`}
          >
            {deleveryStatus === "center" ? "Markazga" : "Manzilga"}
          </span>
        </div>
      </div>

      {/* Totals */}
      <div className="bp-num border-t border-bp-border bg-bp-strip px-4 py-4 md:px-5">
        <div className="flex flex-col gap-3">
          {/* Total Price */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Wallet className="size-4 shrink-0 text-bp-muted" />
              <span className="text-sm text-bp-muted">
                {t("detail.total")}
              </span>
            </div>
            <span className="text-right text-lg font-bold text-bp-text">
              {Number(total_price).toLocaleString("uz-UZ")} so'm
            </span>
          </div>

          {role !== "courier" && (
            <>
              {/* To Be Paid */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="size-4 shrink-0 text-orange-600 dark:text-orange-300" />
                  <span className="text-sm text-bp-muted">
                    {t("detail.to_be_paid")}
                  </span>
                </div>
                <span className="text-right text-sm font-bold text-orange-700 dark:text-orange-300">
                  {Number(to_be_paid).toLocaleString("uz-UZ")} so'm
                </span>
              </div>

              {/*
                Qo'shimcha xarajat — FAQAT mavjud bo'lsa ko'rsatiladi.
                «To'lanishi kerak» va «To'langan» orasida turadi, shuning
                uchun ayirma o'z-o'zidan tushunarli bo'ladi:
                    150 000 − 10 000 = 140 000
              */}
              {Number(extra_cost_net) > 0 && (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <MinusCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-300" />
                    <span className="text-sm text-bp-muted">
                      {t("detail.extra_cost")}
                    </span>
                  </div>
                  <span className="text-right text-sm font-bold text-rose-700 dark:text-rose-300">
                    − {Number(extra_cost_net).toLocaleString("uz-UZ")} so'm
                  </span>
                </div>
              )}

              {/* Paid Amount */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Banknote className="size-4 shrink-0 text-green-600 dark:text-green-300" />
                  <span className="text-sm text-bp-muted">
                    {t("detail.paid_amount")}
                  </span>
                </div>
                <span className="text-right text-sm font-bold text-bp-ok">
                  {Number(paid_amount).toLocaleString("uz-UZ")} so'm
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Edit Modal */}
      <Popup isShow={isModalOpen} onClose={() => setIsModalOpen(false)} sheetOnPhone>
        <div className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-bp-main text-bp-text shadow-bp-pop md:max-h-[calc(100dvh-48px)] md:w-[600px] md:max-w-[calc(100vw-48px)] md:rounded-2xl md:border md:border-bp-border md:bg-bp-card">
          <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden" />
          {/* Modal Header */}
          <div className="flex items-center justify-between gap-3 border-b border-bp-border pb-4 pl-6 pr-5 pt-5 max-md:border-0 max-md:px-4 max-md:pb-3 max-md:pt-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px]">
                <Edit3 className="size-[18px]" />
              </div>
              <h2 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">
                {t("detail.editOrder")}
              </h2>
            </div>
            <button
              onClick={() => setIsModalOpen(false)}
              className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-muted transition-colors hover:bg-bp-sub hover:text-bp-text max-md:size-10 max-md:border max-md:border-bp-line max-md:text-bp-text"
            >
              <X className="size-[18px]" />
            </button>
          </div>

          {/* Modal Content */}
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5 max-md:gap-3.5 max-md:px-4 max-md:py-4">
            {/* Order Items */}
            <div className="flex flex-col gap-2">
              {orderItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-3 rounded-bp-in border bg-bp-card-2 px-3 py-2.5 max-md:gap-2.5 ${editItem === item.id ? "border-bp-focus" : "border-bp-border"}`}
                >
                  <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-bp-in bg-bp-sub max-md:size-10">
                    <img
                      src={item.image_url ? `/uploads/${item.image_url}` : DEFAULT_PRODUCT_IMAGE}
                      alt={item.name}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = DEFAULT_PRODUCT_IMAGE;
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="m-0 truncate text-sm font-semibold text-bp-text">
                      {item.name}
                    </h4>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {editItem === item.id ? (
                      <div className="flex items-center gap-2">
                        <InputNumber
                          min={1}
                          value={item.quantity}
                          onChange={(value) => {
                            setOrderItems((prev) =>
                              prev.map((el) =>
                                el.id === item.id
                                  ? { ...el, quantity: value }
                                  : el
                              )
                            );
                          }}
                          className="w-16 [&_input]:text-center [&_input]:font-bold [&_input]:tabular-nums max-md:w-14"
                        />
                        <button
                          className="bp-focus flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-ok-soft text-bp-ok transition-[filter] hover:brightness-95 max-md:size-11"
                          onClick={() => setEditItem("")}
                        >
                          <Check className="size-4" />
                        </button>
                      </div>
                    ) : (
                      <span className="bp-num inline-flex h-8 min-w-10 items-center justify-center rounded-bp-pill bg-bp-brand-soft px-2.5 text-sm font-bold text-bp-brand-ink max-md:h-11">
                        {item.quantity}
                      </span>
                    )}
                    <button
                      className="bp-focus flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-sub text-bp-muted transition-colors hover:bg-bp-brand-soft hover:text-bp-brand-ink max-md:size-11"
                      onClick={() => setEditItem(item.id)}
                    >
                      <Edit3 className="size-4" />
                    </button>
                    <button
                      className="bp-focus flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-bad-soft text-bp-danger transition-[filter] hover:brightness-95 max-md:size-11"
                      onClick={() =>
                        setOrderItems((prev) =>
                          prev.filter((el) => el.id !== item.id)
                        )
                      }
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Item */}
            {addItem && (
              <div className="flex flex-col gap-2.5 rounded-bp-in border-[1.5px] border-dashed border-bp-focus bg-bp-brand-soft p-3.5">
                <h4 className="m-0 text-[13px] font-bold text-bp-brand-ink">
                  Yangi mahsulot qo'shish
                </h4>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={selectedId}
                    onChange={(value) => setSelectedId(value)}
                    placeholder="Mahsulot tanlang"
                    size="large"
                    className="min-w-0 flex-[1_1_200px] max-md:basis-full"
                  >
                    {marketOptions}
                  </Select>
                  <InputNumber
                    min={1}
                    value={newQty}
                    onChange={(value) => setNewQty(value ?? 1)}
                    size="large"
                    className="w-[72px] shrink-0 [&_input]:text-center [&_input]:font-bold [&_input]:tabular-nums"
                  />
                  <button
                    className="bp-primary bp-focus flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-bp-ctl px-4 text-sm font-semibold shadow-bp-brand transition-colors hover:bg-bp-primary-hover max-md:flex-1"
                    onClick={() => {
                      if (!selectedProduct) return;
                      setOrderItems((prev) => [
                        ...prev,
                        {
                          id: crypto.randomUUID(),
                          product_id: selectedProduct.id,
                          quantity: newQty,
                          image_url: selectedProduct.image_url,
                          name: selectedProduct.name,
                        },
                      ]);
                      setSelectedId("");
                      setNewQty(1);
                      setAddItem(false);
                    }}
                  >
                    {t("detail.add1")}
                  </button>
                </div>
              </div>
            )}

            {/* Delivery & Price Settings */}
            <div className="flex flex-col gap-4 max-md:gap-3.5">
              <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2.5 md:grid-cols-2 md:gap-3.5">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <label className="block text-[13px] font-semibold text-bp-muted">
                    Yetkazish turi
                  </label>
                  <Select
                    value={delevery}
                    onChange={(value) => setDelivery(value)}
                    size="large"
                    className="w-full"
                  >
                    <Select.Option value="center">Markazga</Select.Option>
                    <Select.Option value="address">Manzilga</Select.Option>
                  </Select>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <label className="block text-[13px] font-semibold text-bp-muted">
                    {t("detail.totalPrice")}
                  </label>
                  <InputNumber
                    min={1}
                    value={totalPrice}
                    onChange={(value) => setTotalPrice(value)}
                    size="large"
                    className="w-full [&_input]:tabular-nums"
                    formatter={(value) =>
                      `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, " ")
                    }
                    parser={(value) => value!.replace(/\s/g, "")}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="block text-[13px] font-semibold text-bp-muted">
                  Izoh
                </label>
                <TextArea
                  rows={3}
                  value={updatedComment}
                  maxLength={ORDER_COMMENT_MAX}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Izoh kiriting..."
                  className="w-full resize-none rounded-bp-ctl! dark:border-bp-line! dark:bg-bp-card! dark:text-bp-text! dark:placeholder:text-bp-faint!"
                />
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-between gap-2.5 border-t border-bp-border bg-bp-strip px-6 py-4 max-md:flex-col max-md:items-stretch max-md:bg-bp-main max-md:px-4 max-md:pb-[calc(16px+env(safe-area-inset-bottom,0px))] max-md:pt-3">
            <button
              onClick={() => {
                setAddItem((p) => !p);
                setIsProductsOpen(true);
              }}
              className="bp-focus flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-bp-ctl border-[1.5px] border-bp-focus bg-transparent px-3.5 text-sm font-semibold text-bp-brand-ink transition-colors hover:bg-bp-brand-soft max-md:h-11"
            >
              <Plus className="size-4" />
              {t("detail.add")}
            </button>
            <div className="flex items-center gap-2.5 max-md:grid max-md:grid-cols-2">
              <Button
                variant="secondary"
                onClick={() => setIsModalOpen(false)}
                className="max-md:h-12 max-md:w-full"
              >
                Bekor qilish
              </Button>
              <Button
                variant="primary"
                onClick={() => handlesubmit()}
                className="max-md:h-12 max-md:w-full"
              >
                {t("detail.save")}
              </Button>
            </div>
          </div>
        </div>
      </Popup>
    </div>
  );
};

export default memo(Details);
