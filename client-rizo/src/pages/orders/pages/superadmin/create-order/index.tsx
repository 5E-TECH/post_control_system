import {
  Check,
  Store,
  User,
  ShoppingCart,
  ArrowLeft,
  Loader2,
  Phone,
  ListChecks,
} from "../../../../../shared/ui/icons";
import {
  Button,
  Card,
  PageHeader,
  TONE_SOFT,
  cx,
} from "../../../../../shared/ui/bp";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { memo, useCallback, useRef, useState } from "react";
import type { RootState } from "../../../../../app/store";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";
import OrderItems from "../../../components/order-items";
import ProductInfo from "../../../components/product-info";
import ReplacementPicker, {
  type ReplacementSelection,
} from "./ReplacementPicker";
import {
  resetOrderItems,
  setCustomerData,
  setProductInfo,
} from "../../../../../shared/lib/features/customer_and_market-id";
import { useTranslation } from "react-i18next";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { buildAdminPath } from "../../../../../shared/const";

const CreateOrder = () => {
  const { t } = useTranslation("createOrder");
  const market = JSON.parse(localStorage.getItem("market") ?? "null");
  const customer = JSON.parse(localStorage.getItem("customer") ?? "null");

  const customer_id = customer?.id;

  const orderItems = useSelector(
    (state: RootState) => state.setOrderItems.orderItems
  );
  const productInfo = useSelector(
    (state: RootState) => state.setProductInfo.productInfo
  );
  const { createOrder } = useOrder();

  const navigate = useNavigate();
  const dispatch = useDispatch();

  const user = useSelector((state: RootState) => state.roleSlice);

  // Operator va market uchun market_id reduxdan yoki localStorage dan olinadi
  const market_id = market?.id || user.market_id || (user.role === "market" ? user.id : null) || localStorage.getItem("marketId");

  const marketdata = useSelector(
    (state: RootState) => state.authSlice.marketData
  );

  const { handleApiError, handleWarning } = useApiNotification();

  // Almashtirish (kafolat-swap): bu yangi buyurtma qaysi eski buyurtma o'rniga
  // ketayotgani. Tanlansa, payloadʼda `replaced_order_id` sifatida boradi.
  const [replacement, setReplacement] = useState<ReplacementSelection | null>(
    null
  );

  /**
   * ⚠️ Yuborish jarayonida qayta yuborish yo'q.
   *
   * Tugma `isPending` da o'chadi, lekin Enter klaviaturadan keladi va
   * tugmani chetlab o'tadi. Enter tez ikki marta bosilsa (yoki ushlab
   * turilsa) `isPending` hali yangilanmagan bo'ladi va bir xil buyurtma
   * ikki-uch marta yaratilardi (audit client-5). `ref` darhol o'zgaradi —
   * keyingi render'ni kutmaydi.
   */
  const submittingRef = useRef(false);

  const handleClick = () => {
    if (submittingRef.current || createOrder.isPending) return;
    if (
      !orderItems ||
      orderItems.length === 0 ||
      orderItems.some((item: any) => !item.quantity || item.quantity === 0)
    ) {
      handleWarning(
        t("orderForm.incompleteOrderData"),
        t("orderForm.fillAllFields")
      );
      return;
    }
    // Summa MAJBURIY: bo'sh qoldirilsa (null/undefined) ogohlantiramiz.
    // Atayin nol summali buyurtma uchun foydalanuvchi 0 deb yozishi kerak —
    // bo'sh input jimgina 0 bo'lib ketmaydi.
    if (
      productInfo?.total_price === null ||
      productInfo?.total_price === undefined
    ) {
      handleWarning(
        "Summa kiritilmagan",
        "Iltimos buyurtma summasini kiriting. Bepul (nol summali) bo'lsa 0 deb yozing."
      );
      return;
    }
    if (!productInfo?.where_deliver) {
      handleWarning(
        t("productForm.incompleteProductData"),
        t("productForm.fillAllFields")
      );
      return;
    }

    // Market sozlamasida majburiy qilib qo'yilgan bo'lsa — chekda kamida bitta raqam
    // bo'lishi shart. Market'ning default raqami bor bo'lsa yetarli (u chekda avtomatik
    // chiqadi). Default yo'q bo'lsa, operator formaga raqam kiritishi kerak.
    const requireOperatorPhone =
      market?.require_operator_phone || marketdata?.require_operator_phone || false;
    const marketDefaultOperatorPhone =
      market?.default_operator_phone || marketdata?.default_operator_phone || "";

    // Formadagi raqamni normalize qilish: faqat raqamlardan +998XXXXXXXXX yasash
    const operatorPhoneRaw = String(productInfo?.operator_phone || "").replace(/\D/g, "");
    const operatorPhoneDigits = operatorPhoneRaw.startsWith("998")
      ? operatorPhoneRaw.slice(3)
      : operatorPhoneRaw;
    const normalizedOperatorPhone =
      operatorPhoneDigits.length === 9 ? `+998${operatorPhoneDigits}` : "";

    if (operatorPhoneDigits.length > 0 && operatorPhoneDigits.length !== 9) {
      handleWarning(
        "Operator telefon raqami noto'g'ri",
        "Telefon raqami to'liq emas. +998 dan keyin 9 ta raqam kiritilishi kerak.",
      );
      return;
    }

    if (
      requireOperatorPhone &&
      !marketDefaultOperatorPhone &&
      !normalizedOperatorPhone
    ) {
      handleWarning(
        "Operator telefon raqami majburiy",
        "Market sozlamasiga ko'ra chekda raqam bo'lishi shart. Market default raqami ham, formadagi raqam ham bo'sh.",
      );
      return;
    }

    const newOrder = {
      market_id,
      customer_id,
      order_item_info: orderItems,
      total_price: productInfo?.total_price,
      where_deliver: productInfo?.where_deliver,
      comment: productInfo?.comment,
      operator: productInfo?.operator,
      operator_phone: normalizedOperatorPhone || undefined,
      // Tanlanmagan bo'lsa YUBORILMAYDI — global ValidationPipe
      // `forbidNonWhitelisted` bo'lsa ham `undefined` maydon tashlanadi,
      // server esa eski xatti-harakatni saqlaydi.
      operator_id: productInfo?.operator_id || undefined,
      // Buyurtma uchun yetkazib berish manzili
      district_id: customer?.district_id,
      address: customer?.address,
      // Almashtirish (kafolat-swap): tanlangan eski buyurtma ID si
      replaced_order_id: replacement?.id,
    };
    submittingRef.current = true;
    createOrder.mutate(newOrder, {
      onSettled: () => {
        submittingRef.current = false;
      },
      onSuccess: () => {
        dispatch(setCustomerData(null));
        dispatch(resetOrderItems());
        dispatch(setProductInfo(null));
        setReplacement(null);
        navigate(buildAdminPath("orders/customer-info"));
      },
      onError: (err: any) =>
        handleApiError(err, "Buyurtma yaratishda xatolik yuz berdi"),
    });
  };

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !(e.target as HTMLElement).closest(".ant-select") && !(e.target as HTMLTextAreaElement).closest("textarea")) {
      e.preventDefault();
      handleClick();
    }
  }, [orderItems, productInfo, market_id, customer_id, replacement]);

  const handleBack = () => {
    navigate(buildAdminPath("orders/customer-info"));
  };

  const isMarketOrOperator = user.role === "market" || user.role === "operator";
  const marketName = isMarketOrOperator ? (marketdata?.name || user.name) : market?.name;
  const marketPhone =
    isMarketOrOperator ? (marketdata?.phone_number || "") : market?.phone_number;

  return (
    <div className="px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-4 md:gap-5">
        {/* Page Header */}
        <PageHeader
          icon={<ListChecks />}
          title={t("process")}
          subtitle="Buyurtma yaratish uchun qadamlarni bajaring"
        />

        <div className="flex flex-col gap-4 md:gap-5 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          {/* Steps Sidebar */}
          <div className="min-w-0 lg:sticky lg:top-6">
            <Card className="overflow-hidden px-5 pt-5">
              {/* Step 1 - Completed (faqat admin/registrator/superadmin uchun) */}
              {!isMarketOrOperator && (
              <div className="flex gap-3.5">
                <div className="flex w-10 shrink-0 flex-col items-center">
                  <div className={cx("flex size-10 items-center justify-center rounded-[10px]", TONE_SOFT.green)}>
                    <Check className="size-5" />
                  </div>
                  <div className="my-2 w-0.5 flex-[1_0_28px] rounded-sm bg-green-700 dark:bg-green-300"></div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 overflow-hidden pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-[22px] items-center rounded-full bg-bp-ok-soft px-2 text-xs font-semibold text-bp-ok">
                      1-qadam
                    </span>
                    <Check className="size-4 text-bp-ok" />
                  </div>
                  <h3 className="m-0 text-sm font-semibold text-bp-text">
                    Market tanlandi
                  </h3>
                  <div className="mt-2 overflow-hidden rounded-bp-in border border-transparent bg-bp-sub px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.green)}>
                        <Store className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <p className="m-0 truncate text-[13px] font-semibold capitalize text-bp-text" title={marketName}>
                          {marketName}
                        </p>
                        <p className="m-0 truncate text-xs text-bp-muted bp-num">
                          {marketPhone}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              )}

              {/* Step 2 - Completed (operator/market uchun 1-qadam) */}
              <div className="flex gap-3.5">
                <div className="flex w-10 shrink-0 flex-col items-center">
                  <div className={cx("flex size-10 items-center justify-center rounded-[10px]", TONE_SOFT.green)}>
                    <Check className="size-5" />
                  </div>
                  <div className="my-2 w-0.5 flex-[1_0_28px] rounded-sm bg-green-700 dark:bg-green-300"></div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 overflow-hidden pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-[22px] items-center rounded-full bg-bp-ok-soft px-2 text-xs font-semibold text-bp-ok">
                      {isMarketOrOperator ? "1-qadam" : "2-qadam"}
                    </span>
                    <Check className="size-4 text-bp-ok" />
                  </div>
                  <h3 className="m-0 text-sm font-semibold text-bp-text">
                    Mijoz tanlandi
                  </h3>
                  <div className="mt-2 overflow-hidden rounded-bp-in border border-transparent bg-bp-sub px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.green)}>
                        <User className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <p className="m-0 truncate text-[13px] font-semibold capitalize text-bp-text" title={customer?.name}>
                          {customer?.name}
                        </p>
                        <p className="m-0 flex items-center gap-1 text-xs text-bp-muted bp-num">
                          <Phone className="size-3 shrink-0" />
                          <span className="truncate">{customer?.phone_number}</span>
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 3 - Current */}
              <div className="flex gap-3.5">
                <div className="flex w-10 shrink-0 flex-col items-center">
                  <div className="bp-primary flex size-10 items-center justify-center rounded-[10px] ring-4 ring-bp-brand-soft">
                    <ShoppingCart className="size-5" />
                  </div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 overflow-hidden pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-[22px] items-center rounded-full bg-bp-brand-soft px-2 text-xs font-semibold text-bp-brand-ink">
                      {isMarketOrOperator ? "2-qadam" : "3-qadam"}
                    </span>
                    <span className="text-xs font-semibold text-bp-brand-ink">
                      Hozirgi
                    </span>
                  </div>
                  <h3 className="m-0 text-sm font-semibold text-bp-text">
                    {t("step.three.title")}
                  </h3>
                  <p className="m-0 text-xs text-bp-muted">
                    {t("step.three.description")}
                  </p>

                  {/* Order Summary Preview */}
                  {orderItems && orderItems.length > 0 && (
                    <div className="mt-2 flex flex-col gap-1.5 rounded-bp-in bg-bp-brand-soft px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-bp-muted">
                          Mahsulotlar:
                        </span>
                        <span className="text-xs font-semibold text-bp-brand-ink bp-num">
                          {orderItems.length} ta
                        </span>
                      </div>
                      {productInfo?.total_price != null && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-bp-muted">
                            Jami:
                          </span>
                          <span className="text-xs font-semibold text-bp-brand-ink bp-num">
                            {Number(productInfo.total_price).toLocaleString()} so'm
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </div>

          {/* Main Content */}
          <div className="flex min-w-0 flex-col gap-4 md:gap-5" onKeyDown={handleKeyDown}>
            {/* Order Items */}
            <OrderItems />

            {/* Product Info */}
            <ProductInfo />

            {/* Almashtirish (kafolat-swap) — eski buyurtmani tanlash */}
            <ReplacementPicker
              customerId={customer_id}
              marketId={market_id || undefined}
              value={replacement}
              onChange={setReplacement}
            />

            {/* Navigation Buttons */}
            <div className="flex justify-between gap-2.5 md:gap-3">
              <Button
                onClick={handleBack}
                className="max-md:h-12 max-md:px-3.5 md:h-11"
              >
                <ArrowLeft className="size-4" />
                Orqaga
              </Button>
              <Button
                variant="primary"
                onClick={handleClick}
                disabled={createOrder.isPending}
                className="max-md:h-12 max-md:flex-1 max-md:px-3 md:h-11 md:px-[22px]"
              >
                {createOrder.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Yuklanmoqda...
                  </>
                ) : (
                  <>
                    <ShoppingCart className="size-4" />
                    {t("createOrder")}
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(CreateOrder);
