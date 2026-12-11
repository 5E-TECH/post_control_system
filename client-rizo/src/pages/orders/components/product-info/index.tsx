import { memo, useEffect, useState, type ChangeEvent } from "react";
import { setProductInfo } from "../../../../shared/lib/features/customer_and_market-id";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { useTranslation } from "react-i18next";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import { ORDER_COMMENT_MAX } from "../../../../shared/const";
import { useProfile } from "../../../../shared/api/hooks/useProfile";
import {
  DollarSign,
  Truck,
  Home,
  MessageSquare,
  User,
  FileText,
  Phone,
} from "../../../../shared/ui/icons";
import {
  Card,
  FIELD,
  IconTile,
  TONE_SOFT,
  cx,
} from "../../../../shared/ui/bp";

// «Okean» forma bo'laklari: yorliq 12/600 muted; maydon 40 px,
// telefonda 48 px va 16 px shrift (iOS avtomatik kattalashtirmaydi).
const LABEL = "flex items-center gap-1.5 text-xs font-semibold text-bp-muted";
const INPUT = cx(FIELD, "w-full max-md:h-12 max-md:text-base");

const parsePriceToNumber = (value: string | number): number => {
  if (!value) return 0;
  const cleaned = String(value).replace(/[^0-9]/g, "");
  return Number(cleaned) || 0;
};

// Telefon raqamni "+998 XX XXX XX XX" formatida ko'rsatish.
// Yozish jarayonida foydalanuvchiga qulay ko'rinish uchun.
const formatPhoneForDisplay = (raw?: string | null): string => {
  let digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("998")) digits = digits.slice(3);
  digits = digits.slice(0, 9);

  const parts: string[] = [];
  if (digits.length >= 2) parts.push(digits.slice(0, 2));
  else if (digits.length > 0) parts.push(digits);

  if (digits.length > 2) {
    const rest = digits.slice(2);
    if (rest.length >= 3) {
      parts.push(rest.slice(0, 3));
      if (rest.length > 3) {
        const rest2 = rest.slice(3);
        if (rest2.length >= 2) {
          parts.push(rest2.slice(0, 2));
          if (rest2.length > 2) parts.push(rest2.slice(2, 4));
        } else {
          parts.push(rest2);
        }
      }
    } else {
      parts.push(rest);
    }
  }
  const grouped = parts.join(" ");
  return grouped ? `+998 ${grouped}` : "+998 ";
};

export interface IProductInfo {
  // null  → summa kiritilmagan (bo'sh)
  // 0     → atayin nol summali buyurtma
  // string → forma ichidagi vaqtinchalik kiritilayotgan qiymat
  total_price: number | string | null;
  where_deliver: string;
  comment?: string;
  operator?: string;
  operator_phone?: string;
  /**
   * Biriktiriladigan operator (IXTIYORIY). Market operator qo'shmagan
   * bo'lsa tanlov umuman ko'rinmaydi va bu maydon bo'sh qoladi.
   */
  operator_id?: string | null;
}

const ProductInfo = () => {
  const market = JSON.parse(localStorage.getItem("market") ?? "null");
  const default_tariff = useSelector(
    (state: RootState) => state.authSlice.default_tariff
  );
  const userRole = useSelector((state: RootState) => state.roleSlice.role);
  const OperatorName = useSelector((state: RootState) => state.roleSlice.name);
  const marketData = useSelector(
    (state: RootState) => state.authSlice.marketData
  );

  // Operator telefon toggle/default qiymatlari market profilida o'zgarishi mumkin —
  // localStorage yoki redux'dagi cache eski bo'lishi mumkin. Shuning uchun
  // har rol uchun fresh ma'lumotni boshqa endpoint'dan olamiz:
  //   • market role  → /user/profile (o'z ma'lumoti)
  //   • operator     → /user/profile (operator.market relation orqali)
  //   • admin/super  → /user/:id (tanlangan market'ni id orqali)
  const isMarketRole = userRole === "market";
  const isOperatorRole = userRole === "operator";
  const isAdminLike =
    userRole === "admin" || userRole === "superadmin";
  const marketId =
    localStorage.getItem("marketId") || market?.id || marketData?.id;
  const { getUserById } = useUser();
  const { getUser } = useProfile();
  const { data: profileRes } = getUser(isMarketRole || isOperatorRole);
  const { data: byIdRes } = getUserById(isAdminLike ? marketId : undefined);
  const freshMarket: any = isMarketRole
    ? profileRes?.data
    : isOperatorRole
      ? profileRes?.data?.market
      : isAdminLike
        ? byIdRes?.data
        : null;

  // Operator telefon raqami input mantiqi:
  //  • require=false                       — input chiqmaydi
  //  • require=true + default bor          — input ixtiyoriy (default 1-raqam, kiritilsa 2-raqam bo'ladi)
  //  • require=true + default yo'q         — input MAJBURIY (form qiymati 1-raqam bo'ladi)
  // Fresh ma'lumotni birinchi o'qiymiz, agar hali yuklanmagan bo'lsa cache'dan
  const requireOperatorPhone =
    freshMarket?.require_operator_phone ??
    market?.require_operator_phone ??
    marketData?.require_operator_phone ??
    false;
  const marketDefaultOperatorPhone =
    freshMarket?.default_operator_phone ||
    market?.default_operator_phone ||
    marketData?.default_operator_phone ||
    "";
  /**
   * BIRIKTIRISH UCHUN OPERATORLAR.
   *
   * Admin/registrator market tanlab ishlaydi, shuning uchun ularga
   * `marketId` uzatiladi; market va operator o'z marketini serverdan
   * oladi. Ro'yxat BO'SH bo'lsa (market operator qo'shmagan) — tanlov
   * ko'rsatilmaydi va forma avvalgidek erkin matn bilan ishlaydi.
   */
  const { getSelectableOperators } = useUser();
  const { data: operatorsRes } = getSelectableOperators(
    isAdminLike ? marketId : undefined,
  );
  const selectableOperators: Array<{ id: string; name: string }> =
    operatorsRes?.data ?? [];

  const showOperatorPhoneInput = requireOperatorPhone;
  const operatorPhoneInputRequired =
    requireOperatorPhone && !marketDefaultOperatorPhone;
  // Asosiy operator raqami chekda market profilidan avtomatik ketadi.
  // Formadagi `operator_phone` input — ixtiyoriy 2-raqam sifatida chop etiladi.
  const initialState: IProductInfo = {
    total_price: "",
    where_deliver: market?.default_tariff || default_tariff || "center",
    comment: "",
    operator: userRole === "operator" ? (OperatorName || "") : "",
    operator_phone: showOperatorPhoneInput ? "+998 " : "",
    operator_id: null,
  };

  const { t } = useTranslation("createOrder");
  const [formData, setFormData] = useState<IProductInfo>(initialState);

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Operator telefon raqami uchun alohida — har bosishda formatlanadi
  const handleOperatorPhoneChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({
      ...prev,
      operator_phone: formatPhoneForDisplay(e.target.value),
    }));
  };

  const handleSelectChange = (name: keyof IProductInfo, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const dispatch = useDispatch();
  const productInfo = useSelector(
    (state: RootState) => state.setCustomerData.productInfo
  );

  useEffect(() => {
    // Bo'sh input (summa kiritilmagan) bilan atayin "0" ni farqlaymiz:
    //  • ""  → null  (kiritilmagan; submit'da ogohlantirish chiqadi)
    //  • "0" → 0     (atayin nol summali buyurtma — ruxsat etiladi)
    const cleanedPrice =
      formData.total_price === "" || formData.total_price === null
        ? null
        : parsePriceToNumber(formData.total_price);
    const data = {
      ...formData,
      total_price: cleanedPrice,
    };
    dispatch(setProductInfo(data));
  }, [formData, dispatch]);

  useEffect(() => {
    if (productInfo === null) {
      setFormData(initialState);
    }
  }, [productInfo]);

  const formatPrice = (value: string | number | null) => {
    // Faqat bo'sh qiymat uchun "" qaytaramiz — "0" ni yashirmaymiz,
    // shunda foydalanuvchi atayin nol summani ko'rib kirita oladi.
    if (value === "" || value === null || value === undefined) return "";
    const num = parsePriceToNumber(value);
    return new Intl.NumberFormat("uz-UZ").format(num);
  };

  return (
    <Card className="overflow-hidden">
      {/* Header */}
      <div className="border-b border-bp-border px-4 py-4 md:px-5">
        <div className="flex items-center gap-3">
          <IconTile icon={<FileText />} tone="emerald" />
          <div className="min-w-0">
            <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
              {t("productInfo.title")}
            </h2>
            <p className="m-0 text-xs text-bp-muted">
              Buyurtma ma'lumotlari
            </p>
          </div>
        </div>
      </div>

      {/* Form Content */}
      <div className="flex flex-col gap-[18px] p-4 md:p-5">
        {/* Price and Delivery Type Row */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Total Price */}
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>
              <DollarSign className="size-3.5" />
              {t("productInfo.totalPrice")}
            </label>
            <div className="relative">
              <input
                name="total_price"
                value={formatPrice(formData.total_price)}
                onChange={(e) => {
                  const rawValue = e.target.value.replace(/\D/g, "");
                  // Bo'shatilsa "" bo'lib qoladi (kiritilmagan holat),
                  // "0" yozilsa "0" bo'lib ko'rinadi (nol summa).
                  const formatted =
                    rawValue === ""
                      ? ""
                      : new Intl.NumberFormat("uz-UZ").format(Number(rawValue));
                  handleChange({
                    ...e,
                    target: {
                      ...e.target,
                      name: "total_price",
                      value: formatted,
                    },
                  } as any);
                }}
                type="text"
                placeholder={t("productInfo.totalPricePlaceholder")}
                className="h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 pr-16 text-lg font-bold text-bp-text outline-none transition bp-num placeholder:text-base placeholder:font-normal placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-bp-muted">
                so'm
              </span>
            </div>
          </div>

          {/* Delivery Type */}
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>
              <Truck className="size-3.5" />
              {t("productInfo.whereDeliver")}
            </label>
            <div className="grid h-12 grid-cols-2 gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1">
              <button
                type="button"
                onClick={() => handleSelectChange("where_deliver", "center")}
                className={`bp-focus flex h-full cursor-pointer items-center justify-center gap-1.5 rounded-bp-seg px-3 text-sm font-semibold transition ${
                  formData.where_deliver === "center"
                    ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                    : "text-bp-muted hover:text-bp-text"
                }`}
              >
                <Truck className="size-4" />
                {t("productInfo.whereDeliverCenter")}
              </button>
              <button
                type="button"
                onClick={() => handleSelectChange("where_deliver", "address")}
                className={`bp-focus flex h-full cursor-pointer items-center justify-center gap-1.5 rounded-bp-seg px-3 text-sm font-semibold transition ${
                  formData.where_deliver === "address"
                    ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                    : "text-bp-muted hover:text-bp-text"
                }`}
              >
                <Home className="size-4" />
                {t("productInfo.whereDeliverAddress")}
              </button>
            </div>
          </div>
        </div>

        {/* Operator */}
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label className={LABEL}>
              <User className="size-3.5" />
              {t("Operator")}
            </label>
            {/*
              ⚠️ TANLOV FAQAT OPERATOR BO'LSA ko'rinadi. Market operator
              qo'shmagan bo'lsa (ro'yxat bo'sh) — eski erkin matn maydoni
              qoladi va forma avvalgidek ishlaydi.

              ⚠️ Tanlansa maydon `readOnly` bo'ladi: chekdagi ism bilan
              komissiya egasi bir xil bo'lishi kerak, aks holda ular
              bir-biriga zid bo'lardi.
            */}
            {selectableOperators.length > 0 ? (
              <>
                <select
                  name="operator_id"
                  value={formData.operator_id ?? ""}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    const picked = selectableOperators.find((o) => o.id === id);
                    setFormData((prev) => ({
                      ...prev,
                      operator_id: id,
                      operator: picked ? picked.name : "",
                    }));
                  }}
                  className={cx(INPUT, "cursor-pointer")}
                >
                  <option value="">{t("Tanlanmagan")}</option>
                  {selectableOperators.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                {!formData.operator_id && (
                  <input
                    name="operator"
                    value={formData.operator}
                    onChange={handleChange}
                    placeholder={t("Operator...")}
                    className={INPUT}
                  />
                )}
                {formData.operator_id && (
                  <p className="m-0 text-xs text-bp-muted">
                    Sotuvdan keyin komissiya shu operatorga yoziladi
                  </p>
                )}
              </>
            ) : (
              <input
                name="operator"
                value={formData.operator}
                onChange={handleChange}
                placeholder={t("Operator...")}
                className={INPUT}
              />
            )}
          </div>
          {showOperatorPhoneInput && (
            <div className="flex flex-col gap-2">
              <label className={LABEL}>
                <Phone className="size-3.5" />
                Operator telefon raqami{" "}
                {operatorPhoneInputRequired ? (
                  <span className="text-bp-danger">*</span>
                ) : (
                  <span className="font-medium text-bp-faint">(ixtiyoriy)</span>
                )}
              </label>
              <input
                name="operator_phone"
                type="tel"
                inputMode="tel"
                value={formData.operator_phone || "+998 "}
                onChange={handleOperatorPhoneChange}
                placeholder="+998 90 123 45 67"
                maxLength={20}
                required={operatorPhoneInputRequired}
                className={`${INPUT} ${
                  operatorPhoneInputRequired &&
                  (formData.operator_phone || "").replace(/\D/g, "").replace(/^998/, "").length !== 9
                    ? "border-bp-danger! focus:shadow-bp-ring-bad!"
                    : ""
                }`}
              />
              <p className="m-0 text-xs text-bp-muted">
                {operatorPhoneInputRequired
                  ? "Bu marketda default operator raqami yo'q — chek uchun raqamni shu yerda kiriting."
                  : "Chekdagi 1-raqam — market default'idan avtomatik. Shu yerda yozsangiz — chekda 2-raqam sifatida chop etiladi."}
              </p>
            </div>
          )}
        </div>

        {/* Comment */}
        <div className="flex flex-col gap-1.5">
          <label className={LABEL}>
            <MessageSquare className="size-3.5" />
            {t("productInfo.comment")}
          </label>
          <textarea
            name="comment"
            value={formData.comment}
            onChange={handleChange}
            rows={3}
            maxLength={ORDER_COMMENT_MAX}
            placeholder={t("productInfo.commentPlaceholder")}
            className="w-full resize-none rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 py-3 text-sm text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:text-base"
          />
        </div>

        {/* Summary Preview */}
        {formData.total_price !== "" && formData.total_price !== null && (
          <div className="flex flex-col gap-2 rounded-bp-in bg-bp-ok-soft px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-bp-muted">
                Jami narx:
              </span>
              <span className="text-xl font-bold text-bp-ok bp-num">
                {formatPrice(formData.total_price)} so'm
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${
                  formData.where_deliver === "center"
                    ? TONE_SOFT.blue
                    : TONE_SOFT.orange
                }`}
              >
                {formData.where_deliver === "center" ? (
                  <span className="flex items-center gap-1">
                    <Truck className="size-3" />
                    Markazga
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <Home className="size-3" />
                    Manzilga
                  </span>
                )}
              </span>
              {formData.operator && (
                <span className="inline-flex h-6 items-center rounded-full bg-bp-brand-soft px-2.5 text-xs font-semibold text-bp-brand-ink">
                  Operator: {formData.operator}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};

export default memo(ProductInfo);
