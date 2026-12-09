import { memo, type FC } from "react";
import { useCashBox } from "../../../shared/api/hooks/useCashbox";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Calendar, CreditCard, X, ShoppingCart, Phone, User, Banknote, MapPin, MessageSquare, TrendingDown, ExternalLink, Wallet, BadgeCheck, Receipt, LineChart } from "../../../shared/ui/icons";
// Dizayndagi «trend» belgisi (chiziqli grafik) — icons.tsx da yo'q.
import { TONE_SOFT, cx } from "../../../shared/ui/bp";
import { useSelector } from "react-redux";
import type { RootState } from "../../../app/store";

/** Ichki ma'lumot kartasi (dizayn «%IN%»). */
const INFO_BOX = "rounded-bp-in border border-bp-border bg-bp-card-2";
/** Kichik sarlavha: 12px, katta harf. */
const INFO_LABEL = "text-xs font-semibold uppercase tracking-[0.04em] text-bp-faint";
/** Rangli kvadrat belgi (oq ikonka). */
const SOLID_TILE =
  "flex size-[38px] shrink-0 items-center justify-center rounded-[10px] text-white [&_svg]:size-[18px]";

interface IProps {
  id: string | null;
  onClose: () => void;
}

const HistoryPopup: FC<IProps> = ({ id, onClose }) => {
  const { t } = useTranslation("payment");
  const { t: ts } = useTranslation("status");
  const { getCashBoxHistoryById } = useCashBox();
  const { data, isLoading } = getCashBoxHistoryById(id);
  const navigate = useNavigate();
  const user = useSelector((state: RootState) => state.roleSlice);

  if (!id) return null;

  const info = data?.data;
  const isIncome = info?.operation_type === "income";

  // Market/kuryer (counterpart) nomi faqat admin va superadminga ko'rinadi
  const isAdmin = user?.role === "admin" || user?.role === "superadmin";
  const canSeeCounterpart = isAdmin && !!info?.sourceUser?.name;

  // Click orqali to'g'ridan-to'g'ri market/kuryer o'tkazmasi uchun aniq yorliq
  const isClickToMarket = info?.payment_method === "click_to_market";
  const counterpartRole = info?.sourceUser?.role;
  let directionLabel = isIncome ? "Qayerdan" : "Qayerga";
  if (canSeeCounterpart && isClickToMarket && counterpartRole === "market") {
    directionLabel = "Marketga o'tkazildi (Click)";
  } else if (
    canSeeCounterpart &&
    isClickToMarket &&
    counterpartRole === "courier"
  ) {
    directionLabel = "Kuryerdan tushdi (Click)";
  }

  const formatPhone = (phone: string) => {
    if (!phone) return "";
    // Remove any existing + sign first, then format
    const cleanPhone = phone.replace(/^\+/, "");
    return cleanPhone.replace(/(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})/, "+$1 $2 $3 $4 $5");
  };

  const formatDate = (timestamp: string | number) => {
    return new Date(Number(timestamp)).toLocaleString("uz-UZ");
  };

  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      superadmin: TONE_SOFT.red,
      admin: TONE_SOFT.violet,
      registrator: TONE_SOFT.blue,
      market: TONE_SOFT.emerald,
      courier: TONE_SOFT.amber,
    };
    return colors[role] || TONE_SOFT.neutral;
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-bp-scrim md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] w-full flex-col overflow-y-auto rounded-t-[20px] bg-bp-card text-bp-text shadow-bp-pop md:max-h-[calc(100dvh-48px)] md:max-w-[460px] md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — kirim yashil, chiqim qizil */}
        <div
          className={`relative flex shrink-0 flex-col gap-3.5 rounded-t-[20px] px-4 pb-[18px] pt-3.5 text-white md:gap-4 md:rounded-t-2xl md:px-5 md:pb-5 md:pt-[18px] ${
            isIncome
              ? "bg-gradient-to-br from-emerald-600 to-teal-600 dark:from-emerald-800 dark:to-teal-700"
              : "bg-gradient-to-br from-red-600 to-rose-600 dark:from-red-800 dark:to-rose-700"
          }`}
        >
          <span aria-hidden="true" className="mx-auto -mt-1.5 block h-1 w-9 rounded-full bg-white/50 md:hidden" />

          <div className="relative flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className={`flex size-11 shrink-0 items-center justify-center rounded-[14px] ${
                isIncome ? "bg-white/20" : "bg-white/20"
              }`}>
                {isIncome ? (
                  <LineChart aria-hidden="true" className="size-[22px] text-white" />
                ) : (
                  <TrendingDown className="size-[22px] text-white" />
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 className="m-0 text-lg font-bold tracking-[-0.01em] text-white">
                  {isIncome ? t("income") : t("expense")}
                </h2>
                <p className="m-0 flex items-center gap-1.5 text-[13px] text-white/85">
                  <Receipt className="size-3.5 shrink-0" />
                  {t("to'lovTarixi")}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-white/20 text-white transition-colors hover:bg-white/30"
            >
              <X size={18} />
            </button>
          </div>

          {/* Amount Display in Header */}
          <div className="relative border-t border-white/20 pt-4">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <p className="m-0 text-[13px] text-white/80">{t("amount")}</p>
                <p className="m-0 whitespace-nowrap text-[26px] font-bold leading-tight tracking-[-0.02em] text-white tabular-nums md:text-[28px]">
                  {isIncome ? "+" : "-"}
                  {info?.amount?.toLocaleString()}
                  <span className="ml-1 text-[15px] font-medium text-white/85">UZS</span>
                </p>
              </div>
              <div className="flex flex-col items-end gap-0.5 text-right tabular-nums">
                <p className="m-0 text-xs text-white/80">{t("afterBalance")}</p>
                {info?.balance_after_cash != null &&
                info?.balance_after_card != null ? (
                  <div className="flex flex-col items-end gap-0.5">
                    <p className="m-0 whitespace-nowrap text-xs font-bold text-white">
                      {t("afterBalanceCash")}:{" "}
                      {Number(info.balance_after_cash).toLocaleString()}
                    </p>
                    <p className="m-0 whitespace-nowrap text-xs font-bold text-white">
                      {t("afterBalanceCard")}:{" "}
                      {Number(info.balance_after_card).toLocaleString()}
                    </p>
                  </div>
                ) : (
                  <p className="m-0 whitespace-nowrap text-sm font-bold text-white">
                    {info?.balance_after?.toLocaleString()} UZS
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] md:pb-4">
          {isLoading ? (
            <div className="flex animate-pulse flex-col gap-3">
              {[...Array(3)].map((_, i) => (
                <div
                  key={i}
                  className={cx(INFO_BOX, "p-4")}
                >
                  <div className="mb-3 h-4 w-1/3 rounded-md bg-bp-skel"></div>
                  <div className="flex flex-col gap-2">
                    <div className="h-3 w-full rounded-md bg-bp-skel"></div>
                    <div className="h-3 w-4/5 rounded-md bg-bp-skel"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Comment Card - Most Prominent */}
              {info?.comment && (
                <div className="rounded-bp-in bg-bp-warn-soft p-3.5">
                  <div className="flex items-start gap-3">
                    <div className={cx(SOLID_TILE, "bg-amber-600 dark:bg-amber-500")}>
                      <MessageSquare />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="m-0 mb-1 text-xs font-bold uppercase tracking-[0.04em] text-bp-warn">
                        {t("comment")}
                      </p>
                      <p className="m-0 text-sm leading-normal text-bp-text break-words">
                        {info?.comment}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Source/Destination Card - Shows where money came from or went to */}
              <div className={`rounded-bp-in p-3.5 ${
                isIncome
                  ? "bg-sky-50 dark:bg-sky-500/10"
                  : "bg-orange-50 dark:bg-orange-500/10"
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`${SOLID_TILE} ${
                    isIncome
                      ? "bg-sky-600 dark:bg-sky-500"
                      : "bg-orange-600 dark:bg-orange-500"
                  }`}>
                    {isIncome ? (
                      <LineChart aria-hidden="true" />
                    ) : (
                      <TrendingDown />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`m-0 mb-0.5 text-xs font-bold uppercase tracking-[0.04em] ${
                      isIncome
                        ? "text-sky-700 dark:text-sky-300"
                        : "text-orange-700 dark:text-orange-300"
                    }`}>
                      {directionLabel}
                    </p>
                    <p className="m-0 truncate text-sm font-bold text-bp-text">
                      {/* Counterpart (kuryer/market) nomi — faqat admin/superadmin uchun */}
                      {canSeeCounterpart
                        ? info?.sourceUser?.name
                        : info?.cashbox?.user?.name || "Asosiy kassa"}
                    </p>
                    <p className="m-0 text-xs text-bp-muted">
                      {canSeeCounterpart && counterpartRole === "courier" && "Kuryer"}
                      {canSeeCounterpart && counterpartRole === "market" && "Do'kon"}
                      {!canSeeCounterpart && info?.cashbox?.cashbox_type === "main" && "Pochta kassasi"}
                      {!canSeeCounterpart && info?.cashbox?.cashbox_type === "for_courier" && "Kuryer kassasi"}
                      {!canSeeCounterpart && info?.cashbox?.cashbox_type === "for_market" && "Do'kon kassasi"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Info Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {/* Source Type */}
                <div className={cx(INFO_BOX, "min-w-0 p-3")}>
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <CreditCard className="size-3.5 shrink-0 text-bp-faint" />
                    <span className={INFO_LABEL}>
                      {t("sourceType")}
                    </span>
                  </div>
                  <p className="m-0 truncate text-sm font-semibold text-bp-text capitalize">
                    {t(`sourceTypes.${info?.source_type}`)}
                  </p>
                  {/* Qo'lda chiqim kategoriyasi (bo'lsa) */}
                  {info?.expense_category_name && (
                    <p
                      className="m-0 mt-0.5 truncate text-xs font-semibold text-bp-muted"
                      title={info.expense_category_name}
                    >
                      {info.expense_category_name}
                    </p>
                  )}
                </div>

                {/* Payment Method */}
                <div className={cx(INFO_BOX, "min-w-0 p-3")}>
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <Wallet className="size-3.5 shrink-0 text-bp-faint" />
                    <span className={INFO_LABEL}>
                      To'lov turi
                    </span>
                  </div>
                  <p className="m-0 text-sm font-semibold text-bp-text">
                    {info?.payment_method === "cash" && "Naqd"}
                    {info?.payment_method === "click" && "Click"}
                    {info?.payment_method === "click_to_market" && "Click (Market)"}
                    {!["cash", "click", "click_to_market"].includes(info?.payment_method) && (info?.payment_method || "—")}
                  </p>
                </div>

                {/* Date */}
                <div className={cx(INFO_BOX, "min-w-0 p-3")}>
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <Calendar className="size-3.5 shrink-0 text-bp-faint" />
                    <span className={INFO_LABEL}>
                      {t("paymentDate")}
                    </span>
                  </div>
                  <p className="m-0 text-sm font-semibold text-bp-text tabular-nums">
                    {formatDate(info?.created_at)}
                  </p>
                </div>

                {/* User Info */}
                <div className={cx(INFO_BOX, "min-w-0 p-3")}>
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <User className="size-3.5 shrink-0 text-bp-faint" />
                    <span className={INFO_LABEL}>
                      {t("foydalanuvchi")}
                    </span>
                  </div>
                  <p className="m-0 truncate text-sm font-semibold text-bp-text">
                    {info?.createdByUser?.name}
                  </p>
                  <span
                    className={`mt-1.5 inline-flex h-[22px] items-center rounded-md px-2 text-xs font-semibold capitalize ${getRoleBadgeColor(info?.createdByUser?.role)}`}
                  >
                    {info?.createdByUser?.role}
                  </span>
                </div>
              </div>

              {/* Phone Number */}
              {info?.createdByUser?.phone_number && (
                <div className={cx(INFO_BOX, "flex items-center gap-3 p-3")}>
                  <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.blue)}>
                    <Phone className="size-4" />
                  </div>
                  <div>
                    <p className={cx("m-0", INFO_LABEL)}>
                      {t("phone")}
                    </p>
                    <p className="m-0 text-sm font-semibold text-bp-text tabular-nums">
                      {formatPhone(info?.createdByUser?.phone_number)}
                    </p>
                  </div>
                </div>
              )}

              {/* Order Info */}
              {info?.order && (
                <div
                  onClick={() =>
                    navigate(`/orders/order-detail/${info?.order?.id}`)
                  }
                  className="group cursor-pointer rounded-bp-in border border-emerald-200 bg-emerald-50 p-3.5 text-bp-text transition hover:border-emerald-400 hover:shadow-bp-hover dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:hover:border-emerald-400/60"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-emerald-600 text-white dark:bg-emerald-500">
                        <ShoppingCart className="size-4" />
                      </div>
                      <div>
                        <p className="m-0 text-xs font-bold uppercase tracking-[0.04em] text-emerald-700 dark:text-emerald-300">
                          {t("buyurtma")}
                        </p>
                        <p className="m-0 text-xs text-bp-muted">
                          {info?.order?.market?.name}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="size-4 shrink-0 text-emerald-600 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 dark:text-emerald-300" />
                  </div>

                  <div className="flex flex-col gap-2 text-[13px]">
                    <div className="flex items-center justify-between gap-2.5">
                      <span className="flex items-center gap-1.5 text-bp-muted">
                        <MapPin className="size-3.5 shrink-0" />
                        {t("tuman")}
                      </span>
                      <span className="font-semibold text-bp-text">
                        {info?.order?.district?.name || info?.order?.customer?.district?.name}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2.5">
                      <span className="flex items-center gap-1.5 text-bp-muted">
                        <Phone className="size-3.5 shrink-0" />
                        {t("telefon_nomer")}
                      </span>
                      <span className="whitespace-nowrap font-semibold text-bp-text tabular-nums">
                        {formatPhone(info?.order?.customer?.phone_number)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2.5 border-t border-bp-border pt-2.5">
                      <span className="flex items-center gap-1.5 text-bp-muted">
                        <Banknote className="size-3.5 shrink-0" />
                        {t("umumiyNarx")}
                      </span>
                      <span className="whitespace-nowrap font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                        {info?.order?.total_price?.toLocaleString()} UZS
                      </span>
                    </div>

                    {user?.role !== "courier" && (
                      <>
                        <div className="flex items-center justify-between gap-2.5">
                          <span className="text-bp-muted">
                            {t("to'lanishiKerak")}
                          </span>
                          <span className="whitespace-nowrap font-medium text-bp-text tabular-nums">
                            {info?.order?.to_be_paid?.toLocaleString()} UZS
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2.5">
                          <span className="text-bp-muted">
                            {t("to'langan")}
                          </span>
                          <span className="whitespace-nowrap font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                            {info?.order?.paid_amount?.toLocaleString()} UZS
                          </span>
                        </div>
                      </>
                    )}

                    <div className="flex items-center justify-between gap-2.5 border-t border-bp-border pt-2.5">
                      <span className="flex items-center gap-1.5 text-bp-muted">
                        <BadgeCheck className="size-3.5 shrink-0" />
                        {t("status")}
                      </span>
                      <span
                        className={`inline-flex h-[22px] items-center rounded-md px-2 text-xs font-semibold ${
                          info?.order?.status === "sold"
                            ? "bg-bp-ok-soft text-bp-ok"
                            : "bg-bp-bad-soft text-bp-bad"
                        }`}
                      >
                        {ts(`${info?.order?.status}`)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default memo(HistoryPopup);
