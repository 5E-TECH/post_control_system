import { memo, useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useCashBox } from "../../../../shared/api/hooks/useCashbox";
import { Select, DatePicker, message } from "antd";
import TextArea from "antd/es/input/TextArea";
import {
  blobErrorMessage,
  downloadFile,
} from "../../../../shared/helpers/download-file";
import { CashboxCard } from "../../components/CashCard";
import { CashboxHistory } from "../../components/paymentHistory";
import { useMarket } from "../../../../shared/api/hooks/useMarket/useMarket";
import dayjs from "dayjs";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { useTranslation } from "react-i18next";
import { debounce } from "../../../../shared/helpers/DebounceFunc";
import type { AxiosError } from "axios";
import CustomCalendar from "../../../../shared/components/customDate";
import { SELECT_POPUP_CLS } from "../../../../shared/ui/select-styles";
import { Button, TONE_SOFT } from "../../../../shared/ui/bp";
import {
  ChevronLeft,
  Loader2,
  Wallet,
  Clock,
  X,
  BanknoteArrowUp,
  BanknoteArrowDown,
  Send,
  ArrowLeftRight,
  List,
  Magnet,
  LockOpen,
  AlertCircle,
  Download,
} from "../../../../shared/ui/icons";
import Popup from "../../../../shared/ui/Popup";
import LoadErrorBanner from "../../../../shared/components/load-error-banner";

const { RangePicker } = DatePicker;

// Yozuvning birinchi harfini katta qiladi (tarjima kichik harfli bo'lsa ham).
// i18n kesh/yuklanishiga bog'liq emas — har doim katta harf bilan boshlanadi.
const cap = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

const CashDetail = () => {
  const { t } = useTranslation("payment");
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    from: "",
    to: "",
    order: "",
    payment: "",
    summa: "",
    market: "",
    comment: "",
    card_id: "",
  });
  const [historyTab, setHistoryTab] = useState<"all" | "payments">("all");

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const [search, setSearch] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  const params: any = {
    fromDate: form.from,
    toDate: form.to,
  };
  if (historyTab === "payments") {
    params.sourceTypes = "courier_payment,market_payment";
  }

  // Excel export — joriy sana oralig'i va tab (Barcha tarix / Oldi-berdi)ni hurmat qiladi.
  // Sana tanlanmasa — butun tarix eksport qilinadi.
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);

      const params: Record<string, unknown> = {};
      if (form.from) params.fromDate = form.from;
      if (form.to) params.toDate = form.to;
      if (historyTab === "payments") {
        params.sourceTypes = "courier_payment,market_payment";
      }

      const userName = data?.data?.cashbox?.user?.name || "kassa";
      const periodPart =
        form.from && form.to
          ? form.from === form.to
            ? form.from
            : `${form.from}-${form.to}`
          : "umumiy";

      // ⚠️ Xom `fetch` emas — axios. 401 da avtomatik refresh ishlaydi.
      await downloadFile(
        `cashbox/user/${id}/export`,
        Object.keys(params).length ? params : undefined,
        `kassa-${userName}-${periodPart}.xlsx`,
      );

      message.success(t("messages.exportSuccess") || "Excel fayl yuklandi!");
    } catch (error) {
      // ⚠️ Blob javobida server xabari faqat matnga o'girgandan keyin o'qiladi.
      message.error(
        await blobErrorMessage(
          error,
          t("messages.exportError") || "Excel yuklab olishda xatolik!",
        ),
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;

    if (name === "summa") {
      const numericValue = value.replace(/\D/g, "");
      setForm((prev) => ({ ...prev, summa: numericValue }));
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
    }
  };

  useEffect(() => {
    if (form.payment != "click_to_market") {
      setForm((prev) => ({ ...prev, market: "" }));
    }
  }, [form.payment]);

  const [show, setShow] = useState(true);

  const user = useSelector((state: RootState) => state.roleSlice);
  const role = user.role;
  const { getCashBoxById, createPaymentMarket, createPaymentCourier, getCurrentShift, openShift, getCards } =
    useCashBox();
  const { getMarkets } = useMarket();

  // Asosiy kassa virtual kartalari (kartali to'lovda tanlash uchun)
  const { data: cardsData } = getCards();
  const activeCards: any[] = (cardsData?.data?.cards || []).filter(
    (c: any) => c.is_active !== false,
  );
  const defaultCardId =
    (activeCards.find((c: any) => c.is_default) || activeCards[0])?.id ||
    undefined;

  const { data: shiftData, refetch: refetchShift } = getCurrentShift();
  const hasOpenShift = !!shiftData?.data?.shift;
  const [showShiftModal, setShowShiftModal] = useState(false);

  const { data, refetch, isError: cashBoxError } = getCashBoxById(
    id,
    role === "superadmin" || role === "admin",
    params
  );
  const { data: marketData } = getMarkets(form.payment == "click_to_market", {
    search,
    limit: 0,
  });

  const debouncedSearch = debounce((value: string) => {
    setSearch(value);
  }, 500);

  const { handleApiError, handleSuccess } = useApiNotification();

  const performPayment = () => {
    // Summani jo'natishdan oldin tekshiramiz: NaN/bo'sh/0/manfiy bo'lsa
    // serverga noto'g'ri qiymat ketmasin (server ham @Min(1) bilan rad etadi).
    const amount = Number(form.summa);
    if (!Number.isFinite(amount) || amount <= 0) {
      message.error("To'lov summasi noto'g'ri kiritildi");
      return;
    }
    const cardId =
      form.payment === "click" ? form.card_id || defaultCardId : undefined;
    const dataCourier = {
      courier_id: id,
      amount,
      payment_method: form.payment,
      payment_date: new Date().toISOString(),
      comment: form.comment,
      market_id: form.market || null,
      card_id: cardId,
    };
    const dataMarket = {
      market_id: id,
      amount,
      payment_method: form.payment,
      payment_date: new Date().toISOString(),
      comment: form.comment,
      card_id: cardId,
    };
    if (data?.data?.cashbox?.user?.role === "market") {
      createPaymentMarket.mutate(dataMarket, {
        onSuccess: () => {
          setForm({
            from: "",
            to: "",
            order: "",
            payment: "",
            summa: "",
            market: "",
            comment: "",
            card_id: "",
          });
          refetch();
        },
        onError: (error) => {
          const err = error as AxiosError<{ message?: string; error?: string }>;
          const msg =
            err.response?.data?.message || "Xatolik yuz berdi!";
          if (/smena/i.test(msg)) {
            setShowShiftModal(true);
            return;
          }
          handleApiError(err, `${msg}`);
        },
      });
    } else {
      createPaymentCourier.mutate(dataCourier, {
        onSuccess: () => {
          setForm({
            from: "",
            to: "",
            order: "",
            payment: "",
            summa: "",
            market: "",
            comment: "",
            card_id: "",
          });
          refetch();
        },
        onError: (error) => {
          const err = error as AxiosError<{ message?: string; error?: string }>;
          const msg =
            err.response?.data?.message || "Xatolik yuz berdi!";
          if (/smena/i.test(msg)) {
            setShowShiftModal(true);
            return;
          }
          handleApiError(err, `${msg}`);
        },
      });
    }
  };

  const handleSubmit = () => {
    if (!hasOpenShift) {
      setShowShiftModal(true);
      return;
    }
    performPayment();
  };

  const handleOpenShiftAndContinue = () => {
    openShift.mutate(undefined, {
      onSuccess: () => {
        handleSuccess("Smena muvaffaqiyatli ochildi");
        setShowShiftModal(false);
        refetchShift();
        performPayment();
      },
      onError: (error) => {
        const err = error as AxiosError<{ message?: string; error?: string }>;
        const msg = err.response?.data?.message || "Smenani ochib bo'lmadi";
        handleApiError(err, msg);
      },
    });
  };

  useEffect(() => {
    if (role === "superadmin" || role === "admin") {
      refetch();
    }
  }, [id]);

  const raw = Number(data?.data?.cashbox?.balance || 0);
  const isMarket = data?.data?.cashbox?.user?.role === "market";

  return (
    <div className="flex w-full flex-col gap-4 px-4 pb-6 pt-[18px] text-bp-text sm:px-7 sm:pb-8 sm:pt-6 md:gap-5 [&>[role=alert]]:m-0">
      <LoadErrorBanner show={cashBoxError} onRetry={() => refetch()} />
      {/* Header with back button */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text"
        >
          <ChevronLeft size={20} className="size-[18px]" />
        </button>
        <div className="bp-primary flex size-11 shrink-0 items-center justify-center rounded-[10px] max-md:size-[38px]">
          <Wallet className="size-[22px] max-md:size-5" />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="m-0 truncate text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text max-md:text-xl">
            {data?.data?.cashbox?.user?.name || t("cashbox")}
          </h1>
          <p className="m-0 text-[13px] text-bp-muted">
            {isMarket ? "Market kassasi" : "Kuryer kassasi"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-4 md:gap-5 lg:gap-6">
        {/* Left Section - Card & Payment Form */}
        <div className="flex w-full min-w-0 flex-col gap-4 md:gap-5 lg:w-auto lg:flex-[0_1_420px]">
          <CashboxCard
            role={isMarket ? "market" : "courier"}
            name={data?.data?.cashbox?.user?.name}
            raw={raw}
            show={show}
            setShow={setShow}
          />

          {/* Payment Form - Modern Design */}
          {user?.role === "courier" || user?.role === "market" ? null : (
            <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
              {/* Form Header */}
              <div className="border-b border-bp-border px-5 py-4 max-md:p-3.5">
                <div className="flex items-center gap-3">
                  <div className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] ${isMarket ? TONE_SOFT.blue : TONE_SOFT.emerald}`}>
                    {isMarket ? (
                      <BanknoteArrowUp size={20} className="size-[18px]" />
                    ) : (
                      <BanknoteArrowDown size={20} className="size-[18px]" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                      {cap(isMarket ? t("to'lash") : t("qabulQilish"))}
                    </h3>
                    <p className="m-0 text-xs text-bp-muted">
                      {isMarket ? "Marketga to'lov" : "Kuryerdan qabul qilish"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Form Body */}
              <div className="flex flex-col gap-4 px-5 pb-5 pt-[18px] max-md:px-3.5 max-md:py-4">
                {/* Amount Input */}
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                    {cap(t("summa"))} <span className={isMarket ? "text-blue-600 dark:text-blue-400" : "text-emerald-600 dark:text-emerald-400"}>*</span>
                  </label>
                  <div className="flex h-[50px] items-center gap-2 rounded-bp-ctl border border-bp-line bg-bp-card pl-3.5 pr-1.5 transition hover:border-bp-line-hover focus-within:border-bp-focus focus-within:shadow-bp-ring">
                    <input
                      name="summa"
                      value={
                        form.summa
                          ? new Intl.NumberFormat("uz-UZ").format(Number(form.summa))
                          : ""
                      }
                      onChange={handleChange}
                      type="text"
                      placeholder="0"
                      className="bp-num h-full min-w-0 flex-1 border-0 bg-transparent text-lg font-bold text-bp-text outline-none placeholder:text-bp-faint"
                    />
                    {(role === "superadmin" || role === "admin") && Math.abs(Math.round(raw)) > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, summa: String(Math.abs(Math.round(raw))) }))
                        }
                        className={`bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-seg transition hover:brightness-95 active:scale-95 dark:hover:brightness-110 ${
                          isMarket
                            ? TONE_SOFT.blue
                            : TONE_SOFT.emerald
                        }`}
                        title={`To'liq summani to'ldirish: ${new Intl.NumberFormat("uz-UZ").format(Math.abs(Math.round(raw)))} so'm`}
                      >
                        <Magnet className="size-4" />
                      </button>
                    )}
                    <span className="shrink-0 pl-0.5 pr-2 text-[13px] font-semibold text-bp-faint">
                      UZS
                    </span>
                  </div>
                </div>

                {/* Payment Type — bitta bosishli tugmalar (qulay) */}
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                    {cap(t("paymentType"))}{" "}
                    <span className={isMarket ? "text-blue-600 dark:text-blue-400" : "text-emerald-600 dark:text-emerald-400"}>
                      *
                    </span>
                  </label>
                  <div className={`grid ${isMarket ? "grid-cols-2" : "grid-cols-3"} gap-2 max-md:grid-cols-1`}>
                    {[
                      { value: "cash", icon: "💵", label: t("cash") },
                      { value: "click", icon: "💳", label: t("click") },
                      ...(!isMarket
                        ? [
                            {
                              value: "click_to_market",
                              icon: "🏪",
                              label: t("click_to_market"),
                            },
                          ]
                        : []),
                    ].map((opt) => {
                      const active = form.payment === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              payment: opt.value,
                              card_id:
                                opt.value === "click"
                                  ? prev.card_id || defaultCardId || ""
                                  : "",
                              market:
                                opt.value === "click_to_market"
                                  ? prev.market
                                  : "",
                            }))
                          }
                          className={`bp-focus flex min-h-[74px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-bp-in px-1 py-2.5 transition-colors max-md:min-h-[52px] max-md:flex-row max-md:justify-start max-md:gap-3 max-md:py-0 ${
                            active
                              ? isMarket
                                ? "border-2 border-blue-600 bg-blue-100 text-blue-700 max-md:px-[13px] dark:border-blue-400 dark:bg-blue-500/15 dark:text-blue-300"
                                : "border-2 border-emerald-600 bg-emerald-100 text-emerald-700 max-md:px-[13px] dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-300"
                              : "border border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover max-md:px-3.5"
                          }`}
                        >
                          <span className="text-[22px] leading-none max-md:text-xl">{opt.icon}</span>
                          <span className="text-center text-xs font-semibold leading-tight max-md:text-left max-md:text-sm">
                            {cap(opt.label)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Market Select (do'konga o'tkazma uchun) */}
                {form.payment === "click_to_market" && (
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                      {cap(t("marketniTanlang"))}{" "}
                      <span className="text-emerald-600 dark:text-emerald-400">*</span>
                    </label>
                    <Select
                      showSearch
                      filterOption={false}
                      onSearch={debouncedSearch}
                      value={form.market || undefined}
                      onChange={(value) =>
                        setForm((prev) => ({ ...prev, market: value }))
                      }
                      placeholder={cap(t("marketniTanlang"))}
                      className="w-full max-md:h-12! max-md:[&_.ant-select-selection-search-input]:h-full!"
                      popupClassName={SELECT_POPUP_CLS}
                      size="large"
                      options={
                        marketData?.data?.data?.map((item: any) => ({
                          value: item.id,
                          label: item.name,
                        })) || []
                      }
                    />
                  </div>
                )}

                {/* Karta tanlash (faqat O'tkazma usulida) */}
                {form.payment === "click" && (
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                      {cap(t("karta") || "Karta")}{" "}
                      <span className={isMarket ? "text-blue-600 dark:text-blue-400" : "text-emerald-600 dark:text-emerald-400"}>
                        *
                      </span>
                    </label>
                    <Select
                      value={form.card_id || defaultCardId}
                      onChange={(value) =>
                        setForm((prev) => ({ ...prev, card_id: value }))
                      }
                      placeholder={cap(t("karta") || "Kartani tanlang")}
                      className="w-full max-md:h-12! max-md:[&_.ant-select-selection-search-input]:h-full!"
                      popupClassName={SELECT_POPUP_CLS}
                      size="large"
                      options={activeCards.map((c: any) => ({
                        value: c.id,
                        label: `${c.is_default ? "★ " : ""}${c.name} — ${Number(
                          c.balance || 0,
                        ).toLocaleString("uz-UZ")} UZS`,
                      }))}
                    />
                  </div>
                )}

                {/* Comment */}
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                    {cap(t("comment"))}
                  </label>
                  <TextArea
                    name="comment"
                    value={form.comment}
                    onChange={handleChange}
                    placeholder={`${t("comment")}...`}
                    autoSize={{ minRows: 2, maxRows: 4 }}
                    className="rounded-bp-ctl! px-3.5! py-2.5! max-md:text-base!"
                  />
                </div>

                {/* Submit Button */}
                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleSubmit}
                  disabled={
                    createPaymentMarket.isPending ||
                    createPaymentCourier.isPending ||
                    !form.payment ||
                    (form.payment === "click_to_market" && !form.market) ||
                    !form.summa ||
                    Number(form.summa.replace(/\s/g, "")) <= 0
                  }
                  className="w-full"
                >
                  {createPaymentMarket.isPending || createPaymentCourier.isPending ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      <span>Yuklanmoqda...</span>
                    </>
                  ) : (
                    <>
                      <Send size={18} />
                      <span>{cap(isMarket ? t("to'lash") : t("qabulQilish"))}</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Right Section - Filters & History */}
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-4">
          {/* Modern Filter Card */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-bp-card border border-bp-border bg-bp-card px-5 py-4 shadow-bp-card max-md:p-3.5">
            {/* Header with date info */}
            <div className="flex min-w-0 items-center justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink max-md:size-8">
                  <Clock size={18} className="max-md:size-4" />
                </div>
                <div className="flex min-w-0 flex-col">
                  {form.from === "" ? (
                    <>
                      <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text max-md:text-[15px]">{t("today")}</h3>
                      <p className="m-0 text-xs text-bp-muted">Bugungi operatsiyalar</p>
                    </>
                  ) : form.from === form.to ? (
                    <>
                      <h3 className="bp-num m-0 text-base font-bold tracking-[-0.02em] text-bp-text max-md:text-[15px]">{form.from}</h3>
                      <p className="m-0 text-xs text-bp-muted">{t("day")} operatsiyalari</p>
                    </>
                  ) : (
                    <>
                      <h3 className="bp-num m-0 text-base font-bold tracking-[-0.02em] text-bp-text max-md:text-[15px]">
                        {form.from} - {form.to}
                      </h3>
                      <p className="m-0 text-xs text-bp-muted">{t("o'tkazmalar")}</p>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Date Range Filter */}
            <div className="flex min-w-0 flex-[1_1_320px] items-center gap-2 md:max-w-[420px]">
              <div className="min-w-0 flex-1">
                {isMobile ? (
                  <CustomCalendar
                    from={form.from ? dayjs(form.from) : null}
                    to={form.to ? dayjs(form.to) : null}
                    setFrom={(date: any) =>
                      setForm((prev) => ({
                        ...prev,
                        from: date.format("YYYY-MM-DD"),
                      }))
                    }
                    setTo={(date: any) =>
                      setForm((prev) => ({
                        ...prev,
                        to: date.format("YYYY-MM-DD"),
                      }))
                    }
                  />
                ) : (
                  <RangePicker
                    value={[
                      form.from ? dayjs(form.from) : null,
                      form.to ? dayjs(form.to) : null,
                    ]}
                    onChange={(dates) => {
                      setForm((prev) => ({
                        ...prev,
                        from: dates?.[0] ? dates[0].format("YYYY-MM-DD") : "",
                        to: dates?.[1] ? dates[1].format("YYYY-MM-DD") : "",
                      }));
                    }}
                    placeholder={[`${t("start")}`, `${t("end")}`]}
                    format="YYYY-MM-DD"
                    size="large"
                    className="w-full"
                  />
                )}
              </div>
              {(form.from || form.to) && (
                <button
                  onClick={() => setForm((prev) => ({ ...prev, from: "", to: "" }))}
                  className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-danger-line bg-bp-card text-bp-danger transition-colors hover:border-bp-danger hover:bg-bp-danger-soft-hover max-md:size-11"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>

          {/* History Tabs + Excel export */}
          <div className="flex items-center justify-between gap-2 md:flex-wrap md:gap-2.5">
            <div className="inline-flex gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 max-md:grid max-md:min-w-0 max-md:flex-1 max-md:grid-cols-2">
              <button
                onClick={() => setHistoryTab("all")}
                className={`bp-focus flex h-[34px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-3.5 text-sm font-semibold transition max-md:h-9 max-md:gap-1.5 max-md:px-2 ${
                  historyTab === "all"
                    ? "bp-primary shadow-bp-brand"
                    : "text-bp-muted hover:text-bp-text"
                }`}
              >
                <List size={16} />
                Barcha tarix
              </button>
              <button
                onClick={() => setHistoryTab("payments")}
                className={`bp-focus flex h-[34px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-3.5 text-sm font-semibold transition max-md:h-9 max-md:gap-1.5 max-md:px-2 ${
                  historyTab === "payments"
                    ? "bp-primary shadow-bp-brand"
                    : "text-bp-muted hover:text-bp-text"
                }`}
              >
                <ArrowLeftRight size={16} />
                Oldi-berdi
              </button>
            </div>

            {/* Excel export — joriy tab va sana oralig'ini eksport qiladi */}
            <Button
              variant="secondary"
              onClick={handleExportExcel}
              disabled={isExporting}
              title={
                form.from
                  ? `${historyTab === "payments" ? "Oldi-berdi" : "Barcha tarix"} — ${form.from}${form.to && form.to !== form.from ? ` — ${form.to}` : ""}`
                  : `${historyTab === "payments" ? "Oldi-berdi" : "Barcha tarix"} — butun tarix`
              }
              className="shrink-0 max-md:size-11 max-md:px-0"
            >
              {isExporting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Download size={16} className="text-bp-ok" />
              )}
              <span className="max-md:sr-only">Excel</span>
            </Button>
          </div>

          {/* History Section */}
          <CashboxHistory
            form={form}
            income={data?.data?.income}
            outcome={data?.data?.outcome}
            cashboxHistory={data?.data?.cashboxHistory}
          />
        </div>
      </div>

      {/* Shift required modal */}
      <Popup isShow={showShiftModal} onClose={() => setShowShiftModal(false)} sheetOnPhone>
        <div className="flex max-h-[88dvh] w-full flex-col overflow-y-auto rounded-t-[24px] bg-bp-card text-bp-text shadow-bp-pop md:max-h-[90vh] md:w-[460px] md:rounded-2xl md:border md:border-bp-border">
          <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-9 shrink-0 rounded-full bg-bp-border md:hidden" />
          <div className="shrink-0 border-b border-bp-border px-4 py-3 md:px-6 md:pb-4 md:pt-5">
            <div className="flex items-start gap-3">
              <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-warn-soft text-bp-warn max-md:size-9">
                <AlertCircle size={24} className="size-[18px]" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h3 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">Smena ochilmagan</h3>
                <p className="m-0 text-[13px] text-bp-muted">Kassa operatsiyasi uchun smena ochish kerak</p>
              </div>
            </div>
          </div>
          <div className="flex flex-col">
            <p className="m-0 px-4 py-4 text-sm leading-relaxed text-bp-text md:px-6 md:py-5">
              Kuryerdan to'lov qabul qilish yoki marketga to'lash — asosiy kassaga ta'sir ko'rsatadi.
              Avval ish smenasini oching, so'ngra amaliyotni davom ettiring.
            </p>
            <div className="grid grid-cols-2 gap-2.5 border-t border-bp-border px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 md:flex md:justify-end md:bg-bp-strip md:px-6 md:py-4">
              <Button
                variant="secondary"
                onClick={() => setShowShiftModal(false)}
                className="max-md:h-12"
              >
                Bekor qilish
              </Button>
              <Button
                variant="primary"
                onClick={handleOpenShiftAndContinue}
                disabled={openShift.isPending}
                className="max-md:h-12"
              >
                {openShift.isPending ? (
                  <>
                    <Loader2 size={16} className="animate-spin flex-shrink-0" />
                    <span>Ochilmoqda...</span>
                  </>
                ) : (
                  <>
                    <LockOpen size={16} className="flex-shrink-0" />
                    <span>Smenani ochish</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </Popup>
    </div>
  );
};

export default memo(CashDetail);
