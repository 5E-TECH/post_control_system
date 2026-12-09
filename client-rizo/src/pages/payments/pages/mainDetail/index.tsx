import { memo, useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { CashboxCard } from "../../components/CashCard";
import { CashboxHistory } from "../../components/paymentHistory";
import { SalaryHistory } from "../../components/SalaryHistory";
import { useCashBox } from "../../../../shared/api/hooks/useCashbox";
import { useExpenseCategories } from "../../../../shared/api/hooks/useExpenseCategories";
import {
  BanknoteArrowDown,
  BanknoteArrowUp,
  CircleMinus,
  CirclePlus,
  Download,
  Loader2,
  Search,
  Wallet,
  X,
  Clock,
  Play,
  Square,
  Magnet,
  ChevronLeft,
  HandCoins,
} from "../../../../shared/ui/icons";
import {
  blobErrorMessage,
  downloadFile,
} from "../../../../shared/helpers/download-file";
import { message, Modal } from "antd";
import { useMarket } from "../../../../shared/api/hooks/useMarket/useMarket";
import { useCourier } from "../../../../shared/api/hooks/useCourier";
import TextArea from "antd/es/input/TextArea";
import { Select, DatePicker } from "antd";
import dayjs from "dayjs";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import { debounce } from "../../../../shared/helpers/DebounceFunc";
import { useTranslation } from "react-i18next";
import type { AxiosError } from "axios";
import CustomCalendar from "../../../../shared/components/customDate";
import Popup from "../../../../shared/ui/Popup";
import CardsManager from "../../components/CardsManager";
import { SELECT_POPUP_CLS } from "../../../../shared/ui/select-styles";
import LoadErrorBanner from "../../../../shared/components/load-error-banner";
import { Button, Card, PageHeader, TONE_SOFT, cx } from "../../../../shared/ui/bp";

const { RangePicker } = DatePicker;

/*
 * «Okean» oyna bo'laklari (faqat klasslar): telefonda (< 768) pastki
 * varaqa — tutqich, sarlavha + ✕, pastda to'liq kenglikdagi tugmalar;
 * kompyuterda markazdagi oyna, tugmalar o'ngda («Bekor qilish» chapda).
 */
const DLG = {
  panel:
    "flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-bp-card text-bp-text shadow-bp-pop md:max-h-[90vh] md:max-w-[calc(100vw-48px)] md:rounded-2xl md:border md:border-bp-border",
  grip: "mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden",
  head: "shrink-0 border-b border-bp-border px-4 py-3 md:px-6 md:pb-4 md:pt-5",
  headRow: "flex items-start justify-between gap-3",
  headMain: "flex min-w-0 items-center gap-3",
  tile: "flex size-9 shrink-0 items-center justify-center rounded-[10px] md:size-[38px]",
  title: "m-0 text-[17px] font-bold leading-snug tracking-[-0.01em] text-bp-text md:text-lg",
  sub: "m-0 text-[13px] text-bp-muted",
  icon: "bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text md:size-9",
  body: "flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4 md:gap-4 md:px-6 md:py-5",
  foot: "grid shrink-0 grid-cols-2 gap-2.5 border-t border-bp-border bg-bp-card px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 md:flex md:justify-end md:bg-bp-strip md:px-6 md:py-4",
  btn: "md:h-10 md:px-4 md:text-sm md:[&_svg]:size-4",
  label: "mb-1.5 block text-[13px] font-semibold text-bp-text",
  search:
    "h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-10 md:text-sm",
  money:
    "bp-num h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-3.5 pr-16 text-right text-lg font-bold text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-[50px]",
  unit: "pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-bp-faint",
  area: "rounded-bp-ctl! border-bp-line! bg-bp-card! px-3.5! py-2.5! text-base! text-bp-text! hover:border-bp-line-hover! focus:border-bp-focus! focus:shadow-bp-ring! md:text-sm!",
};

/* antd Select — «Okean» maydoni: 44 px, telefonda 48 px / 16 px shrift. */
const FIELD_SELECT =
  "w-full [&_.ant-select-selector]:flex! [&_.ant-select-selector]:h-11! [&_.ant-select-selector]:items-center! [&_.ant-select-selector]:rounded-bp-ctl! max-md:[&_.ant-select-selector]:h-12! max-md:[&_.ant-select-selection-item]:text-base! max-md:[&_.ant-select-selection-placeholder]:text-base!";

/* Sahifadagi dumaloq amal tugmalari: yozuv 12 px, telefonda bosish maydoni ≥ 88. */
const ACT = {
  btn: "bp-focus group flex min-h-[88px] cursor-pointer flex-col items-center gap-2 rounded-bp-in md:min-h-0",
  circle:
    "flex size-[52px] items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-105 group-active:scale-95",
  label: "text-center text-xs font-semibold leading-tight text-bp-muted",
};

interface IForm {
  from: string;
  to: string;
  order: string;
  payment: string;
  summa: string;
  market: string;
  comment: string;
  search: string;
  card_id: string;
  /** Qo'lda chiqim kategoriyasi (faqat server flagi yoqiq bo'lsa). */
  expense_category_id: string;
}

const initialForm: IForm = {
  from: "",
  to: "",
  order: "",
  payment: "",
  summa: "",
  market: "",
  comment: "",
  search: "",
  card_id: "",
  expense_category_id: "",
};

const MainDetail = () => {
  const { t } = useTranslation("payment");
  const role =
    useSelector((s: RootState) => s.roleSlice.role) ||
    localStorage.getItem("role") ||
    "";
  // Xarajat kategoriyalari: server flagi o'chiq bo'lsa `enabled` false —
  // chiqim oynasida kategoriya maydoni umuman ko'rinmaydi (avvalgidek).
  const {
    enabled: expenseCategoriesOn,
    categories: expenseCategories,
    isLoading: expenseCategoriesLoading,
  } = useExpenseCategories();
  const [form, setForm] = useState(initialForm);
  const [showMarket, setShowMarket] = useState(false);
  const [showCurier, setShowCurier] = useState(false);
  const [spand, setSpand] = useState(false);
  const [select, setSelect] = useState<null | string>(null);
  const [kassa, setMaosh] = useState(false);
  const [showAdminAndRegistrator, setshowAdminAndRegistrator] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isClosingShift, setIsClosingShift] = useState(false);
  const [showShiftConfirm, setShowShiftConfirm] = useState(false);
  const [shiftComment, setShiftComment] = useState("");
  const [showShiftWarning, setShowShiftWarning] = useState(false);
  const [pendingAction, setPendingAction] = useState<"spend" | "fill" | null>(null);
  // Salary payment states
  const [salaryUser, setSalaryUser] = useState<any>(null);
  const [salaryAmount, setSalaryAmount] = useState("");
  const [salaryPayMethod, setSalaryPayMethod] = useState<"cash" | "click">("cash");
  const [salaryComment, setSalaryComment] = useState("");
  const [salaryCardId, setSalaryCardId] = useState<string | undefined>();
  const [showCards, setShowCards] = useState(false);
  const { handleApiError } = useApiNotification();

  const navigate = useNavigate();

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const params = {
    fromDate: form.from,
    toDate: form.to,
  };

  const [show, setShow] = useState(true);
  const { getMarkets } = useMarket();
  const { getCourier } = useCourier();
  const { getCashBoxMain, cashboxSpand, cashboxFill, paySalary, getCurrentShift, openShift, closeShift } = useCashBox();
  const { getAdminAndRegister } = useUser();

  // Get current shift status
  const { data: shiftData, refetch: refetchShift } = getCurrentShift();

  const searchParam = form.search
    ? { search: form.search } // ✅ faqat search bo‘lsa qo‘shiladi
    : {};

  const { data: adminAndRegisterData } = getAdminAndRegister(
    showAdminAndRegistrator,
    { ...searchParam }
  );

  const debouncedSearch = useCallback(
    debounce((value: string) => {
      setForm((prev) => ({
        ...prev,
        search: value,
      }));
    }, 500),
    []
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    debouncedSearch(e.target.value);
  };

  const { data, refetch, isError: cashBoxError } = getCashBoxMain(params);
  const { data: marketData } = getMarkets(showMarket, { ...searchParam });
  const { data: courierData } = getCourier(showCurier, { ...searchParam });

  useEffect(() => {
    refetch();
  }, []);

  const handleNavigate = () => {
    navigate(`/payments/cash-detail/${select}`, {
      state: {
        market: data?.data || [],
        selectedMarketId: select,
      },
    });
    setSelect(null);
    setShowMarket(false);
    setShowCurier(false);
  };
  const handleSubmit = () => {
    const data = {
      amount: Number(form.summa.replace(/\D/g, "")),
      type: form.payment,
      comment: form.comment,
      card_id: form.payment === "click" ? form.card_id || undefined : undefined,
      expense_category_id: expenseCategoriesOn
        ? form.expense_category_id || undefined
        : undefined,
    };
    cashboxSpand.mutate(
      { data },
      {
        onSuccess: () => {
          refetch();
          setSpand(false);
          setForm(initialForm);
        },
        onError: (error) => {
          const err = error as AxiosError<{ message?: string; error?: string }>;
          const msg =
            err.response?.data?.message || "Xatolik yuz berdi!";
          handleApiError(err, `${msg}`);
        },
      }
    );
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);

      const qs: Record<string, unknown> = {};
      if (form.from) qs.fromDate = form.from;
      if (form.to) qs.toDate = form.to;

      const periodPart =
        form.from && form.to
          ? `${form.from}-${form.to}`
          : form.from || "umumiy";

      // ⚠️ Xom `fetch` emas — axios. 401 da avtomatik refresh ishlaydi.
      await downloadFile(
        "cashbox/main/export",
        Object.keys(qs).length ? qs : undefined,
        `cashbox-${periodPart}.xlsx`,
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

  const handleSalarySubmit = () => {
    const data = {
      amount: Number(form.summa.replace(/\D/g, "")),
      type: form.payment,
      comment: form.comment,
      card_id: form.payment === "click" ? form.card_id || undefined : undefined,
    };

    cashboxFill.mutate(
      { data },
      {
        onSuccess: () => {
          refetch();
          setMaosh(false);
          setForm(initialForm);
        },
        onError: (error) => {
          const err = error as AxiosError<{ message?: string; error?: string }>;
          const msg =
            err.response?.data?.message || "Xatolik yuz berdi!";
          handleApiError(err, `${msg}`);
        },
      }
    );
  };

  const raw = Number(data?.data?.cashbox?.balance || 0);
  const balanceCash = Number(data?.data?.cashbox?.balance_cash || 0);
  const balanceCard = Number(data?.data?.cashbox?.balance_card || 0);
  const cards = data?.data?.cards || [];
  const activeCards = cards.filter((c: any) => c.is_active !== false);
  // Default karta — formalarda oldindan tanlangan turadi
  const defaultCardId =
    (cards.find((c: any) => c.is_default) || activeCards[0])?.id || undefined;

  const handleClose = () => {
    setShowMarket(false);
    setShowCurier(false);
    setshowAdminAndRegistrator(false);
    setSelect(null);
  };

  const hendleCloce = () => {
    setForm(initialForm);
    setSpand(false);
    setMaosh(false);
  };

  // Smena ochish
  const handleOpenShift = () => {
    openShift.mutate(undefined, {
      onSuccess: () => {
        message.success(t("messages.shiftOpened") || "Smena ochildi!");
        refetchShift();
      },
      onError: (error) => {
        const err = error as AxiosError<{ message?: string; error?: string }>;
        const msg = err.response?.data?.message || "Xatolik yuz berdi!";
        handleApiError(err, msg);
      },
    });
  };

  /**
   * Smena hisobotini yuklab olish.
   *
   * ⚠️ `cashbox/main/export` DAN FARQLI: u asosiy kassa tarixini beradi,
   * bu esa smenaning ochilish/yopilish balanslari va rekonsiliatsiyasini.
   * shiftId yuborilmaydi — server oxirgi YOPILGAN smenani qaytaradi.
   */
  const downloadShiftReport = () =>
    downloadFile(
      "cashbox/shift/export",
      undefined,
      `smena-hisobot-${new Date().toISOString().split("T")[0]}.xlsx`,
    );

  // Smena yopish va avtomatik Excel yuklash
  const handleCloseShift = async () => {
    setIsClosingShift(true);

    /**
     * ⚠️ IKKI AMAL, IKKI ALOHIDA `try`.
     *
     * Avval ikkalasi bitta `try` ichida edi. `closeShift` SERVER HOLATINI
     * O'ZGARTIRADI — smena yopiladi. Agar keyingi Excel yuklash yiqilsa
     * (401, 5xx, tarmoq), `catch` ga sakrab o'tilardi va quyidagilar
     * BAJARILMASDI: modalni yopish, `refetchShift()`, `refetch()`.
     *
     * Natijada kassir xato xabarini ko'rar, tasdiq oynasi ochiq qolar va
     * u qayta bosardi — ikkinchi urinish esa serverdan «smena ochiq emas»
     * xatosini olardi. Smena aslida yopilgan, hisobot esa yo'q.
     *
     * Endi: yopish muvaffaqiyatli bo'lsa UI DARHOL yangilanadi; hisobot
     * alohida ishlanadi va yiqilsa ALOHIDA ogohlantirish beradi.
     */

    // ── 1-qadam: smenani yopish (yon ta'sirli amal) ──────────────────
    try {
      await closeShift.mutateAsync(shiftComment);
    } catch (error) {
      const err = error as AxiosError<{ message?: string; error?: string }>;
      handleApiError(err, err.response?.data?.message || "Xatolik yuz berdi!");
      setIsClosingShift(false);
      return;
    }

    // Yopish o'tdi — UI holatini DARHOL yangilaymiz.
    message.success(t("messages.shiftClosed") || "Smena yopildi!");
    setShowShiftConfirm(false);
    setShiftComment("");
    refetchShift();
    refetch();

    // ── 2-qadam: hisobot (ixtiyoriy — yiqilsa smena baribir yopiq) ───
    try {
      await downloadShiftReport();
    } catch (error) {
      /**
       * ⚠️ Bu yerda `handleApiError` EMAS — smena muvaffaqiyatli yopilgan,
       * qizil «xatolik» chalg'itardi.
       *
       * ⚠️ «Excel» tugmasiga YO'NALTIRMAYMIZ: sahifadagi o'sha tugma
       * `cashbox/main/export` ni chaqiradi — bu asosiy kassa TARIXI,
       * smena hisoboti EMAS. Uning o'rniga shu yerda haqiqiy qayta
       * urinish beriladi.
       *
       * Qayta urinish ishlaydi, chunki `cashbox/shift/export` shiftId'siz
       * oxirgi YOPILGAN smenani qaytaradi — ya'ni hozirgina yopilganini.
       * ⚠️ Lekin YANGI smena yopilgandan keyin bu yo'l eskisiga emas,
       * yangisiga tegadi. Shuning uchun qayta urinish HOZIR taklif etiladi.
       */
      const reason = await blobErrorMessage(error, "noma'lum xato");
      Modal.warning({
        title: "Smena yopildi, lekin hisobot yuklanmadi",
        content: `Sabab: ${reason}. Smena muvaffaqiyatli yopilgan — hisobotni hoziroq qayta yuklab olishingiz mumkin.`,
        okText: "Qayta urinish",
        onOk: async () => {
          try {
            await downloadShiftReport();
            message.success("Hisobot yuklandi");
          } catch (e) {
            message.error(
              await blobErrorMessage(e, "Hisobotni yuklab bo'lmadi"),
            );
          }
        },
      });
    } finally {
      setIsClosingShift(false);
    }
  };

  const isShiftOpen = shiftData?.data?.shift?.status === "open";

  return (
    <div className="min-h-full w-full px-4 pb-6 pt-[18px] text-bp-text sm:px-7 sm:pb-8 sm:pt-6">
      <LoadErrorBanner show={cashBoxError} onRetry={() => refetch()} />
      {/* Header */}
      <PageHeader
        icon={<Wallet />}
        title={t("title")}
        subtitle="Asosiy kassa boshqaruvi"
        className="mx-auto mb-4 max-w-screen-2xl md:mb-5"
      />
      <div className="mx-auto flex max-w-screen-2xl gap-4 max-lg:flex-col md:gap-5 lg:items-start lg:gap-6">
        <div className="flex w-full min-w-0 flex-col gap-4 md:gap-5 lg:max-w-[460px]">
          <CashboxCard
            role={"superadmin"}
            name={data?.data?.cashbox?.user?.name}
            raw={raw}
            balanceCash={balanceCash}
            balanceCard={balanceCard}
            show={show}
            setShow={setShow}
            isMainCashbox={true}
            onCardsClick={() => setShowCards(true)}
          />

          {/* === ACTION BUTTONS - Modern Circular Design === */}
          <Card className="flex flex-col gap-4 px-3 py-4 md:gap-[18px] md:px-4 md:py-5">
            <div className="grid grid-cols-2 gap-x-2 gap-y-4 md:grid-cols-3">
              {/* Kuryerdan olish */}
              <button
                onClick={() => setShowCurier(true)}
                className={ACT.btn}
              >
                <div className="relative">
                  <div className={cx(ACT.circle, TONE_SOFT.emerald)}>
                    <BanknoteArrowDown size={22} className="shrink-0" />
                  </div>
                </div>
                <span className={ACT.label}>
                  {t("kuriyerdanOlish") || "Kuryerdan"}
                </span>
              </button>

              {/* Marketga to'lash */}
              <button
                onClick={() => setShowMarket(true)}
                className={ACT.btn}
              >
                <div className="relative">
                  <div className={cx(ACT.circle, TONE_SOFT.blue)}>
                    <BanknoteArrowUp size={22} className="shrink-0" />
                  </div>
                </div>
                <span className={ACT.label}>
                  {t("marketgaTo'lash") || "Marketga"}
                </span>
              </button>

              {/* Kassadan sarflash */}
              <button
                onClick={() => {
                  if (!isShiftOpen) {
                    setPendingAction("spend");
                    setShowShiftWarning(true);
                  } else {
                    setSpand(true);
                    setMaosh(false);
                  }
                }}
                className={ACT.btn}
              >
                <div className="relative">
                  <div className={cx(ACT.circle, TONE_SOFT.red)}>
                    <CircleMinus size={22} className="shrink-0" />
                  </div>
                </div>
                <span className={ACT.label}>
                  {t("kassadanSarflash") || "Chiqim"}
                </span>
              </button>

              {/* Kassani to'ldirish */}
              <button
                onClick={() => {
                  if (!isShiftOpen) {
                    setPendingAction("fill");
                    setShowShiftWarning(true);
                  } else {
                    setMaosh(true);
                    setSpand(false);
                  }
                }}
                className={ACT.btn}
              >
                <div className="relative">
                  <div className={cx(ACT.circle, TONE_SOFT.green)}>
                    <CirclePlus size={22} className="shrink-0" />
                  </div>
                </div>
                <span className={ACT.label}>
                  {t("kassaniTo'ldirish") || "Kirim"}
                </span>
              </button>

              {/* Maosh to'lash */}
              <button
                onClick={() => setshowAdminAndRegistrator(true)}
                className={ACT.btn}
              >
                <div className="relative">
                  <div className={cx(ACT.circle, TONE_SOFT.amber)}>
                    <Wallet size={22} className="shrink-0" />
                  </div>
                </div>
                <span className={ACT.label}>
                  {t("maoshTo'lash") || "Maosh"}
                </span>
              </button>

              {/* Investorga to'lash */}
              <button
                onClick={() => navigate("/cashbox/pay-investor")}
                className={ACT.btn}
              >
                <div className="relative">
                  <div className={cx(ACT.circle, TONE_SOFT.teal)}>
                    <HandCoins size={22} className="shrink-0" />
                  </div>
                </div>
                <span className={ACT.label}>
                  {t("investorgaTolash")}
                </span>
              </button>

            </div>

            {/* Secondary Actions - Pills */}
            <div className="flex flex-col gap-2 border-t border-bp-border pt-3.5 md:flex-row md:flex-wrap md:justify-center md:gap-2.5 md:pt-4">
              {/* Excel export */}
              <button
                onClick={handleExportExcel}
                disabled={isExporting}
                className="bp-focus inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-bp-pill border border-bp-line bg-bp-card px-4 font-semibold text-bp-brand-ink transition-colors hover:border-bp-line-hover hover:bg-bp-strip disabled:cursor-not-allowed disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg md:h-9"
              >
                {isExporting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Download size={16} />
                )}
                <span className="text-[13px] md:text-sm">{t("button.export") || "Excel"}</span>
              </button>

              {/* Smena tugmasi */}
              {isShiftOpen ? (
                <button
                  onClick={() => setShowShiftConfirm(true)}
                  className="bp-focus inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-bp-pill border border-orange-600 bg-orange-100 px-3.5 font-semibold text-orange-700 transition-colors hover:bg-orange-200 dark:border-orange-400 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:bg-orange-500/25 md:h-9"
                >
                  <Square size={16} />
                  <span className="text-[13px] md:text-sm">{t("button.closeShift") || "Smenani yopish"}</span>
                </button>
              ) : (
                <button
                  onClick={handleOpenShift}
                  disabled={openShift.isPending}
                  className="bp-focus inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-bp-pill border border-teal-600 bg-teal-100 px-3.5 font-semibold text-teal-700 transition-colors hover:bg-teal-200 disabled:cursor-not-allowed disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg dark:border-teal-400 dark:bg-teal-500/15 dark:text-teal-300 dark:hover:bg-teal-500/25 md:h-9"
                >
                  {openShift.isPending ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Play size={16} />
                  )}
                  <span className="text-[13px] md:text-sm">{t("button.openShift") || "Smena ochish"}</span>
                </button>
              )}
            </div>
          </Card>

          {/* Smena status ko'rsatgich */}
          {isShiftOpen && shiftData?.data?.shift && (
            <div className="flex items-center gap-3 rounded-bp-in bg-bp-ok-soft px-3.5 py-3 md:px-4 md:py-3.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-bp-ok text-bp-card md:size-[38px] md:rounded-[10px]">
                <Clock size={18} className="size-4 md:size-[18px]" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="m-0 text-sm font-bold text-bp-ok">
                  {t("shiftStatus.open") || "Smena ochiq"}
                </p>
                <p className="m-0 truncate text-xs text-bp-ok">
                  {shiftData.data.shift.openedByUser?.name || ""}
                </p>
              </div>
            </div>
          )}

      </div>

      {/* === FILTERS & HISTORY === */}
      <div className="flex w-full min-w-0 flex-col gap-4 lg:flex-1">
        {/* Modern Filter Card */}
        <Card className="flex flex-col gap-3 p-3.5 md:flex-row md:flex-wrap md:items-center md:justify-between md:px-5 md:py-4">
          {/* Header with date info */}
          <div className="flex min-w-0 items-center">
            <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-bp-brand-soft text-bp-brand-ink md:size-[38px] md:rounded-[10px]">
                <Clock size={18} className="size-4 md:size-[18px]" />
              </div>
              <div className="flex min-w-0 flex-col">
                {form.from === "" ? (
                  <>
                    <h3 className="m-0 text-[15px] font-bold text-bp-text md:text-base">{t("today")}</h3>
                    <p className="m-0 text-xs text-bp-muted">Bugungi operatsiyalar</p>
                  </>
                ) : form.from === form.to ? (
                  <>
                    <h3 className="m-0 text-[15px] font-bold text-bp-text md:text-base">{form.from}</h3>
                    <p className="m-0 text-xs text-bp-muted">{t("day")} operatsiyalari</p>
                  </>
                ) : (
                  <>
                    <h3 className="m-0 text-[15px] font-bold text-bp-text md:text-base">
                      {form.from} - {form.to}
                    </h3>
                    <p className="m-0 text-xs text-bp-muted">{t("o'tkazmalar")}</p>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Date Range Filter */}
          <div className="flex items-center gap-2 md:min-w-0 md:max-w-[420px] md:flex-[1_1_320px]">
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
                  className="w-full rounded-bp-ctl! [&.ant-picker-focused]:border-bp-focus! [&.ant-picker-focused]:shadow-bp-ring! [&_.ant-picker-separator]:text-bp-faint! [&_.ant-picker-suffix]:text-bp-faint!"
                />
              )}
            </div>
            {(form.from || form.to) && (
              <button
                onClick={() => setForm((prev) => ({ ...prev, from: "", to: "" }))}
                className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-danger-line bg-bp-card text-bp-danger transition-colors hover:border-bp-danger hover:bg-bp-danger-soft-hover md:size-10"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </Card>

        {/* History Section */}
        <CashboxHistory
          form={form}
          income={data?.data?.income}
          outcome={data?.data?.outcome}
          cashboxHistory={data?.data?.cashboxHistory}
          movements={data?.data?.movements}
          cards={cards}
        />
      </div>

      {/* === POPUP MARKET === */}
      <Popup isShow={showMarket} onClose={() => handleClose()} sheetOnPhone>
        <div className={cx(DLG.panel, "md:w-[600px]")}>
          <span aria-hidden="true" className={DLG.grip} />
          {/* Header */}
          <div className={DLG.head}>
            <div className={DLG.headRow}>
              <div className={DLG.headMain}>
                <div className={cx(DLG.tile, TONE_SOFT.blue)}>
                  <BanknoteArrowUp size={20} className="size-[18px] md:size-5" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className={cx(DLG.title, "truncate")}>
                    {t("berilishiKerak") || "Marketga to'lash"}
                  </h2>
                  <p className={DLG.sub}>Marketni tanlang</p>
                </div>
              </div>
              <button
                onClick={() => handleClose()}
                className={DLG.icon}
              >
                <X size={18} className="size-[18px] md:size-4" />
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="shrink-0 border-b border-bp-border px-4 py-3 md:px-6 md:py-3.5">
            <div className="relative">
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
              <input
                defaultValue={form.search}
                onChange={handleSearchChange}
                type="text"
                placeholder={`${t("search") || "Qidirish"}...`}
                className={DLG.search}
              />
            </div>
          </div>

          {/* List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="flex flex-col gap-2">
              {[...(marketData?.data?.data || [])].sort((a: any, b: any) => Math.abs(b?.cashbox?.balance || 0) - Math.abs(a?.cashbox?.balance || 0)).map((item: any, inx: number) => (
                <div
                  key={item?.id}
                  onClick={() => setSelect(item?.id)}
                  className={`cursor-pointer rounded-bp-in border-2 px-3 py-2.5 text-bp-text transition-colors md:px-3.5 md:py-3 ${
                    item.id === select
                      ? "border-blue-600 bg-blue-50 shadow-bp-ring dark:border-blue-400 dark:bg-blue-500/15"
                      : "border-transparent bg-bp-card-2 hover:border-bp-line-hover"
                  }`}
                >
                  <div className="flex items-center gap-3 md:gap-3.5">
                    <div className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] font-bold md:size-10 ${
                      item.id === select ? "bg-blue-600 text-white dark:bg-blue-400 dark:text-bp-card" : TONE_SOFT.blue
                    }`}>
                      {inx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="m-0 truncate font-semibold">{item?.name}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`bp-num m-0 text-[15px] font-bold md:text-[17px] ${
                        item.id === select ? "text-blue-800 dark:text-blue-200" : "text-blue-700 dark:text-blue-300"
                      }`}>
                        {(item?.cashbox?.balance ?? 0).toLocaleString("uz-UZ")}
                      </p>
                      <p className={`m-0 text-xs ${item.id === select ? "text-bp-muted" : "text-bp-faint"}`}>
                        UZS
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className={DLG.foot}>
            <Button
              onClick={() => handleClose()}
              variant="secondary" size="lg" className={DLG.btn}
            >
              {t("bekorQilish") || "Bekor qilish"}
            </Button>
            <Button
              disabled={!select}
              onClick={() => handleNavigate()}
              variant="primary" size="lg" className={DLG.btn}
            >
              {t("tanlash") || "Tanlash"}
            </Button>
          </div>
        </div>
      </Popup>

      {/* === ADMIN/REGISTRATOR POPUP === */}
      <Popup isShow={showAdminAndRegistrator} onClose={() => { handleClose(); setSalaryUser(null); setSalaryAmount(""); setSalaryComment(""); setSalaryPayMethod("cash"); }} sheetOnPhone>
        <div className={cx(DLG.panel, "md:w-[560px]")}>
          <span aria-hidden="true" className={DLG.grip} />
          {/* Header */}
          <div className={DLG.head}>
            <div className={DLG.headRow}>
              <div className={DLG.headMain}>
                {salaryUser && (
                  <button
                    onClick={() => setSalaryUser(null)}
                    className={DLG.icon}
                  >
                    <ChevronLeft size={20} className="size-[18px] md:size-4" />
                  </button>
                )}
                <div className={cx(DLG.tile, "bg-bp-warn-soft text-bp-warn")}>
                  <Wallet size={24} className="size-[18px] md:size-5" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className={cx(DLG.title, "truncate")}>
                    {salaryUser ? salaryUser.name : (t("hodimniTanlang") || "Hodimni tanlang")}
                  </h2>
                  <p className={DLG.sub}>
                    {salaryUser ? "Maosh to'lash" : "Maosh to'lash uchun"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => { handleClose(); setSalaryUser(null); setSalaryAmount(""); setSalaryComment(""); }}
                className={DLG.icon}
              >
                <X size={20} className="size-[18px] md:size-4" />
              </button>
            </div>
          </div>

          {!salaryUser ? (
            <>
              {/* Search */}
              <div className="shrink-0 border-b border-bp-border px-4 py-3 md:px-6 md:py-3.5">
                <div className="relative">
                  <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
                  <input
                    defaultValue={form.search}
                    onChange={handleSearchChange}
                    type="text"
                    placeholder={`${t("search") || "Qidirish"}...`}
                    className={DLG.search}
                  />
                </div>
              </div>

              {/* User List */}
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <div className="flex flex-col gap-2">
                  {adminAndRegisterData?.data?.data?.map((item: any, inx: number) => {
                    const roleColors: Record<string, { bg: string; text: string }> = {
                      admin: { bg: "bg-bp-brand-soft", text: "text-bp-brand-ink" },
                      registrator: { bg: "bg-blue-100 dark:bg-blue-500/15", text: "text-blue-700 dark:text-blue-300" },
                      logist: { bg: "bg-teal-100 dark:bg-teal-500/15", text: "text-teal-700 dark:text-teal-300" },
                    };
                    const colors = roleColors[item?.role] || { bg: "bg-bp-sub", text: "text-bp-muted" };
                    const haveToPay = item?.salary?.have_to_pay || 0;

                    return (
                      <div
                        key={item?.id}
                        onClick={() => {
                          setSalaryUser(item);
                          setSalaryAmount("");
                          setSalaryComment("");
                          setSalaryPayMethod("cash");
                        }}
                        className="cursor-pointer rounded-bp-in border-2 border-transparent bg-bp-card-2 px-3 py-2.5 text-bp-text transition-colors hover:border-bp-line-hover md:px-3.5 md:py-3"
                      >
                        <div className="flex items-center gap-3 md:gap-3.5">
                          <div className={cx("flex size-9 shrink-0 items-center justify-center rounded-[10px] font-bold md:size-10", TONE_SOFT.amber)}>
                            {inx + 1}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="m-0 truncate font-semibold text-bp-text">{item?.name}</p>
                            <span className={`mt-1 inline-flex h-[22px] items-center rounded-bp-pill px-2 text-xs font-semibold md:h-5 ${colors.bg} ${colors.text}`}>
                              {item?.role}
                            </span>
                          </div>
                          <div className="shrink-0 text-right">
                            {haveToPay > 0 ? (
                              <p className="bp-num m-0 text-sm font-bold text-bp-warn">
                                {haveToPay.toLocaleString("uz-UZ")} so'm
                              </p>
                            ) : (
                              <p className="bp-num m-0 text-sm font-semibold text-bp-faint">0</p>
                            )}
                            <p className="m-0 text-xs text-bp-faint">to'lanmagan</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            /* === SALARY PAYMENT FORM === */
            <div className={DLG.body}>
              {/* Salary info */}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex min-w-0 flex-col gap-1 rounded-bp-in bg-bp-warn-soft px-3.5 py-3">
                  <p className="m-0 text-xs text-bp-warn">To'lanmagan qoldiq</p>
                  <p className="bp-num m-0 text-base font-bold text-bp-warn md:text-[17px]">
                    {(salaryUser?.salary?.have_to_pay || 0).toLocaleString("uz-UZ")} so'm
                  </p>
                </div>
                <div className="flex min-w-0 flex-col gap-1 rounded-bp-in border border-bp-border bg-bp-card-2 px-3.5 py-3">
                  <p className="m-0 text-xs text-bp-muted">Oylik maosh</p>
                  <p className="bp-num m-0 text-base font-bold text-bp-text md:text-[17px]">
                    {(salaryUser?.salary?.salary_amount || 0).toLocaleString("uz-UZ")} so'm
                  </p>
                </div>
              </div>

              {/* Summa */}
              <div>
                <label className={DLG.label}>Summa</label>
                <div className="relative">
                  <input
                    type="text"
                    value={salaryAmount}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, "");
                      setSalaryAmount(v ? Number(v).toLocaleString("uz-UZ") : "");
                    }}
                    placeholder="0"
                    className="bp-num h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-3.5 pr-14 text-right text-lg font-bold text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-[50px]"
                  />
                  {(salaryUser?.salary?.have_to_pay || 0) > 0 && (
                    <button
                      onClick={() => setSalaryAmount(Number(salaryUser.salary.have_to_pay).toLocaleString("uz-UZ"))}
                      className="bp-focus absolute right-1.5 top-1/2 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-bp-seg bg-bp-warn-soft text-bp-warn transition-colors hover:bg-amber-200 dark:hover:bg-amber-500/25"
                      title="To'liq summani to'ldirish"
                    >
                      <Magnet className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* To'lov usuli */}
              <div>
                <label className={DLG.label}>To'lov usuli</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setSalaryPayMethod("cash")}
                    className={`bp-focus h-12 cursor-pointer rounded-bp-ctl text-[15px] font-semibold transition-colors md:h-11 md:text-sm ${
                      salaryPayMethod === "cash"
                        ? "border-2 border-bp-ok bg-bp-ok-soft text-bp-ok"
                        : "border border-bp-line bg-bp-card text-bp-muted hover:border-bp-line-hover"
                    }`}
                  >
                    Naqd
                  </button>
                  <button
                    onClick={() => setSalaryPayMethod("click")}
                    className={`bp-focus h-12 cursor-pointer rounded-bp-ctl text-[15px] font-semibold transition-colors md:h-11 md:text-sm ${
                      salaryPayMethod === "click"
                        ? "border-2 border-bp-info bg-bp-info-soft text-bp-info"
                        : "border border-bp-line bg-bp-card text-bp-muted hover:border-bp-line-hover"
                    }`}
                  >
                    Karta
                  </button>
                </div>
              </div>

              {/* Karta tanlash (faqat Karta usulida) */}
              {salaryPayMethod === "click" && (
                <div>
                  <label className={DLG.label}>
                    {t("karta") || "Karta"}{" "}
                    <span className="text-bp-danger">*</span>
                  </label>
                  <Select
                    value={salaryCardId || defaultCardId}
                    onChange={(value) => setSalaryCardId(value)}
                    placeholder={t("karta") || "Kartani tanlang"}
                    className={FIELD_SELECT}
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

              {/* Izoh */}
              <div>
                <label className={DLG.label}>Izoh</label>
                <input
                  type="text"
                  value={salaryComment}
                  onChange={(e) => setSalaryComment(e.target.value)}
                  placeholder="Ixtiyoriy"
                  className="h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-11 md:text-sm"
                />
              </div>

              {/* Qarz ogohlantiruvi */}
              {(() => {
                const amount = Number(salaryAmount.replace(/\D/g, "") || 0);
                const currentBalance = salaryUser?.salary?.have_to_pay || 0;
                const afterBalance = currentBalance - amount;
                if (amount > 0 && afterBalance < 0 && currentBalance >= 0) {
                  return (
                    <div className="rounded-bp-in bg-bp-bad-soft px-3.5 py-3">
                      <p className="m-0 text-xs font-semibold text-bp-bad">Diqqat! Bu to'lovdan keyin ishchi qarzga tushadi</p>
                      <p className="bp-num m-0 mt-0.5 text-sm font-bold text-bp-bad">Qoldiq: {afterBalance.toLocaleString()} so'm</p>
                    </div>
                  );
                }
                if (amount > 0 && currentBalance < 0) {
                  return (
                    <div className="rounded-bp-in bg-bp-warn-soft px-3.5 py-3">
                      <p className="bp-num m-0 text-xs font-semibold text-bp-warn">Ishchi hozir qarzda: {currentBalance.toLocaleString()} so'm</p>
                      <p className="bp-num m-0 mt-0.5 text-sm font-bold text-bp-warn">To'lovdan keyin: {afterBalance.toLocaleString()} so'm</p>
                    </div>
                  );
                }
                if (amount > 0 && afterBalance >= 0) {
                  return (
                    <div className="rounded-bp-in bg-bp-ok-soft px-3.5 py-3">
                      <p className="m-0 text-[13px] text-bp-ok">To'lovdan keyin qoldiq: <span className="bp-num font-bold">{afterBalance.toLocaleString()} so'm</span></p>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Submit */}
              <Button
                onClick={() => {
                  const amount = Number(salaryAmount.replace(/\D/g, ""));
                  if (!amount || !salaryUser?.id) return;

                  const doPayment = () => {
                    paySalary.mutate(
                      {
                        user_id: salaryUser.id,
                        amount,
                        type: salaryPayMethod,
                        comment: salaryComment || "Oylik maosh",
                        card_id:
                          salaryPayMethod === "click"
                            ? salaryCardId || defaultCardId
                            : undefined,
                      },
                      {
                        onSuccess: () => {
                          message.success(`${salaryUser.name} ga ${amount.toLocaleString()} so'm maosh to'landi`);
                          setSalaryUser(null);
                          setSalaryAmount("");
                          setSalaryComment("");
                          setshowAdminAndRegistrator(false);
                          refetch();
                        },
                        onError: (err: any) => handleApiError(err, "Maosh to'lashda xatolik"),
                      },
                    );
                  };

                  const currentBalance = salaryUser?.salary?.have_to_pay || 0;
                  const afterBalance = currentBalance - amount;
                  if (afterBalance < 0) {
                    Modal.confirm({
                      title: <span className="text-bp-text">Diqqat!</span>,
                      content: <span className="text-bp-muted">{`Bu to'lovdan keyin ${salaryUser.name} ${afterBalance.toLocaleString()} so'm qarzga tushadi. Davom etasizmi?`}</span>,
                      okText: "Ha, to'lash",
                      cancelText: "Bekor qilish",
                      okButtonProps: { danger: true },
                      onOk: doPayment,
                      className: "dark:[&_.ant-modal-content]:bg-bp-card dark:[&_.ant-modal-confirm-title]:text-bp-text dark:[&_.ant-modal-confirm-content]:text-bp-muted dark:[&_.ant-btn-default]:border-bp-line dark:[&_.ant-btn-default]:bg-bp-sub dark:[&_.ant-btn-default]:text-bp-text",
                    });
                  } else {
                    doPayment();
                  }
                }}
                disabled={!salaryAmount || paySalary.isPending}
                variant="primary" size="lg" className="w-full"
              >
                {paySalary.isPending ? (
                  <Loader2 className="size-[18px] animate-spin" />
                ) : (
                  <><Wallet className="size-[18px]" /> Maosh to'lash</>
                )}
              </Button>

              {/* Oldingi maosh to'lovlari tarixi */}
              <SalaryHistory userId={salaryUser?.id} enabled={!!salaryUser?.id} />
            </div>
          )}
        </div>
      </Popup>

      {/* === POPUP CURIER === */}
      <Popup isShow={showCurier} onClose={() => handleClose()} sheetOnPhone>
        <div className={cx(DLG.panel, "md:w-[650px]")}>
          <span aria-hidden="true" className={DLG.grip} />
          {/* Header */}
          <div className={DLG.head}>
            <div className={DLG.headRow}>
              <div className={DLG.headMain}>
                <div className={cx(DLG.tile, TONE_SOFT.emerald)}>
                  <BanknoteArrowDown size={20} className="size-[18px] md:size-5" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className={cx(DLG.title, "truncate")}>
                    {t("olinishiKerak") || "Kuryerdan olish"}
                  </h2>
                  <p className={DLG.sub}>Kuryerni tanlang</p>
                </div>
              </div>
              <button
                onClick={() => handleClose()}
                className={DLG.icon}
              >
                <X size={18} className="size-[18px] md:size-4" />
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="shrink-0 border-b border-bp-border px-4 py-3 md:px-6 md:py-3.5">
            <div className="relative">
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
              <input
                defaultValue={form.search}
                onChange={handleSearchChange}
                type="text"
                placeholder={`${t("search") || "Qidirish"}...`}
                className={DLG.search}
              />
            </div>
          </div>

          {/* List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="flex flex-col gap-2">
              {[...(courierData?.data || [])].sort((a: any, b: any) => Math.abs(b?.cashbox?.balance || 0) - Math.abs(a?.cashbox?.balance || 0)).map((item: any, inx: number) => (
                <div
                  key={item?.id || inx}
                  onClick={() => setSelect(item?.id)}
                  className={`cursor-pointer rounded-bp-in border-2 px-3 py-2.5 text-bp-text transition-colors md:px-3.5 md:py-3 ${
                    item.id === select
                      ? "border-emerald-600 bg-emerald-50 shadow-bp-ring dark:border-emerald-400 dark:bg-emerald-500/15"
                      : "border-transparent bg-bp-card-2 hover:border-bp-line-hover"
                  }`}
                >
                  <div className="flex items-center gap-3 md:gap-3.5">
                    <div className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] font-bold md:size-10 ${
                      item.id === select ? "bg-emerald-600 text-white dark:bg-emerald-400 dark:text-bp-card" : TONE_SOFT.emerald
                    }`}>
                      {inx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="m-0 truncate font-semibold">{item?.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex h-[22px] items-center rounded-bp-pill px-2 text-xs font-semibold md:h-5 ${
                          item.id === select ? "bg-bp-card text-blue-700 dark:text-blue-300" : TONE_SOFT.blue
                        }`}>
                          {item?.serves_all_regions
                            ? "Barcha viloyatlar"
                            : item?.region?.name ||
                              (item?.is_super_courier ? "Super kuryer" : "—")}
                        </span>
                        {item?.is_super_courier && !item?.serves_all_regions && (
                          <span className={`inline-flex h-[22px] items-center rounded-bp-pill px-2 text-xs font-semibold md:h-5 ${
                            item.id === select ? "bg-bp-card text-amber-700 dark:text-amber-300" : TONE_SOFT.amber
                          }`}>
                            Super
                          </span>
                        )}
                      </div>
                    </div>
                    <div className={`shrink-0 text-right ${item.id === select ? "" : ""}`}>
                      <p className={`bp-num m-0 text-[15px] font-bold md:text-[17px] ${
                        item.id === select ? "text-emerald-800 dark:text-emerald-200" : "text-emerald-700 dark:text-emerald-300"
                      }`}>
                        {(item?.cashbox?.balance ?? 0).toLocaleString("uz-UZ")}
                      </p>
                      <p className={`m-0 text-xs ${item.id === select ? "text-bp-muted" : "text-bp-faint"}`}>
                        UZS
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className={DLG.foot}>
            <Button
              onClick={() => handleClose()}
              variant="secondary" size="lg" className={DLG.btn}
            >
              {t("bekorQilish") || "Bekor qilish"}
            </Button>
            <Button
              disabled={!select}
              onClick={() => handleNavigate()}
              variant="primary" size="lg" className={DLG.btn}
            >
              {t("tanlash") || "Tanlash"}
            </Button>
          </div>
        </div>
      </Popup>

      {/* === SMENA BOSHLANMAGAN OGOHLANTIRISH POPUP === */}
      <Popup isShow={showShiftWarning} onClose={() => setShowShiftWarning(false)} sheetOnPhone>
        <div className={cx(DLG.panel, "md:w-[460px]")}>
          <span aria-hidden="true" className={DLG.grip} />
          {/* Header */}
          <div className={DLG.head}>
            <div className={DLG.headRow}>
              <div className={DLG.headMain}>
                <div className={cx(DLG.tile, "bg-bp-warn-soft text-bp-warn")}>
                  <Clock size={24} className="size-[18px] md:size-5" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className={DLG.title}>
                    {t("shift.notStartedTitle") || "Smena boshlanmagan!"}
                  </h2>
                  <p className={DLG.sub}>Ogohlantirish</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowShiftWarning(false);
                  setPendingAction(null);
                }}
                className={DLG.icon}
              >
                <X size={20} className="size-[18px] md:size-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className={DLG.body}>
            <div className="rounded-bp-in bg-bp-warn-soft px-3.5 py-3">
              <p className="m-0 text-[13px] leading-normal text-bp-warn">
                {t("shift.notStartedWarning") || "Kassadan pul yechish yoki kiritish uchun avval smenani boshlashingiz kerak. Smena boshlangandan so'ng barcha operatsiyalar qayd etiladi."}
              </p>
            </div>
          </div>

          {/* Footer */}
          <div className={cx(DLG.foot, "max-md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]")}>
            <Button
              onClick={() => {
                setShowShiftWarning(false);
                setPendingAction(null);
              }}
              variant="secondary" size="lg" className={DLG.btn}
            >
              {t("bekorQilish") || "Bekor qilish"}
            </Button>
            <Button
              onClick={() => {
                setShowShiftWarning(false);
                openShift.mutate(undefined, {
                  onSuccess: () => {
                    message.success(t("messages.shiftOpened") || "Smena ochildi!");
                    refetchShift();
                    if (pendingAction === "spend") {
                      setSpand(true);
                      setMaosh(false);
                    } else if (pendingAction === "fill") {
                      setMaosh(true);
                      setSpand(false);
                    }
                    setPendingAction(null);
                  },
                  onError: (error) => {
                    const err = error as AxiosError<{ message?: string; error?: string }>;
                    const msg = err.response?.data?.message || "Xatolik yuz berdi!";
                    handleApiError(err, msg);
                    setPendingAction(null);
                  },
                });
              }}
              disabled={openShift.isPending}
              variant="primary" size="lg" className={DLG.btn}
            >
              {openShift.isPending ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>{t("shift.opening") || "Ochilmoqda..."}</span>
                </>
              ) : (
                <>
                  <Play size={18} />
                  <span>{t("shift.startAndContinue") || "Smenani boshlash"}</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>

      {/* === SMENA YOPISH POPUP === */}
      <Popup isShow={showShiftConfirm} onClose={() => setShowShiftConfirm(false)} sheetOnPhone>
        <div className={cx(DLG.panel, "md:w-[460px]")}>
          <span aria-hidden="true" className={DLG.grip} />
          {/* Header */}
          <div className={DLG.head}>
            <div className={DLG.headRow}>
              <div className={DLG.headMain}>
                <div className={cx(DLG.tile, "bg-bp-warn-soft text-bp-warn")}>
                  <Square size={24} className="size-[18px] md:size-5" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className={DLG.title}>
                    {t("shift.closeTitle") || "Smenani yopish"}
                  </h2>
                  <p className={DLG.sub}>Smena yakunlash</p>
                </div>
              </div>
              <button
                onClick={() => setShowShiftConfirm(false)}
                className={DLG.icon}
              >
                <X size={20} className="size-[18px] md:size-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className={DLG.body}>
            <div className="rounded-bp-in bg-bp-brand-soft px-3.5 py-3">
              <p className="m-0 text-[13px] leading-normal text-bp-brand-ink">
                {t("shift.closeWarning") || "Smenani yopganingizda avtomatik ravishda Excel hisobot yuklab olinadi."}
              </p>
            </div>

            <div>
              <label className={DLG.label}>
                {t("shift.comment") || "Izoh (ixtiyoriy)"}
              </label>
              <TextArea
                value={shiftComment}
                onChange={(e) => setShiftComment(e.target.value)}
                placeholder={t("shift.commentPlaceholder") || "Smena haqida izoh..."}
                autoSize={{ minRows: 2, maxRows: 4 }}
                className={DLG.area}
              />
            </div>
          </div>

          {/* Footer */}
          <div className={DLG.foot}>
            <Button
              onClick={() => setShowShiftConfirm(false)}
              variant="secondary" size="lg" className={DLG.btn}
            >
              {t("bekorQilish") || "Bekor qilish"}
            </Button>
            <Button
              onClick={handleCloseShift}
              disabled={isClosingShift}
              variant="primary" size="lg" className={DLG.btn}
            >
              {isClosingShift ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>{t("shift.closing") || "Yopilmoqda..."}</span>
                </>
              ) : (
                <>
                  <Square size={18} />
                  <span>{t("shift.close") || "Smenani yopish"}</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>

      {/* === KASSADAN SARFLASH POPUP === */}
      <Popup isShow={spand} onClose={() => hendleCloce()} sheetOnPhone>
        <div className={cx(DLG.panel, "md:w-[480px]")}>
          <span aria-hidden="true" className={DLG.grip} />
          {/* Header */}
          <div className={DLG.head}>
            <div className={DLG.headRow}>
              <div className={DLG.headMain}>
                <div className={cx(DLG.tile, "bg-bp-bad-soft text-bp-bad")}>
                  <CircleMinus size={24} className="size-[18px] md:size-5" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className={DLG.title}>
                    {t("kassadanSarflash") || "Kassadan sarflash"}
                  </h2>
                  <p className={DLG.sub}>Chiqim operatsiyasi</p>
                </div>
              </div>
              <button
                onClick={() => hendleCloce()}
                className={DLG.icon}
              >
                <X size={20} className="size-[18px] md:size-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className={DLG.body}>
            {/* Summa Input */}
            <div>
              <label className={DLG.label}>
                {t("summa") || "Summa"} <span className="text-bp-danger">*</span>
              </label>
              <div className="relative">
                <input
                  value={form.summa}
                  onChange={(e) => {
                    const rawValue = e.target.value.replace(/\D/g, "");
                    const formatted = new Intl.NumberFormat("uz-UZ").format(Number(rawValue || 0));
                    handleChange({
                      ...e,
                      target: { ...e.target, name: "summa", value: formatted },
                    } as any);
                  }}
                  type="text"
                  placeholder="0"
                  className={DLG.money}
                />
                <span className={DLG.unit}>
                  UZS
                </span>
              </div>
            </div>

            {/* Payment Type */}
            <div>
              <label className={DLG.label}>
                {t("paymentType") || "To'lov turi"} <span className="text-bp-danger">*</span>
              </label>
              <Select
                value={form.payment || undefined}
                onChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    payment: value,
                    card_id:
                      value === "click" ? prev.card_id || defaultCardId || "" : "",
                  }))
                }
                placeholder={t("paymentType") || "To'lov turini tanlang"}
                className={FIELD_SELECT} popupClassName={SELECT_POPUP_CLS}
                size="large"
                options={[
                  { value: "cash", label: `💵 ${t("cash") || "Naqd"}` },
                  { value: "click", label: `💳 ${t("click") || "Click/Karta"}` },
                ]}
              />
              {form.payment === "click" && (
                <div className="mt-3">
                  <label className={DLG.label}>
                    {t("karta") || "Karta"}{" "}
                    <span className="text-bp-danger">*</span>
                  </label>
                  <Select
                    value={form.card_id || defaultCardId}
                    onChange={(value) =>
                      setForm((prev) => ({ ...prev, card_id: value }))
                    }
                    placeholder={t("karta") || "Kartani tanlang"}
                    className={FIELD_SELECT} popupClassName={SELECT_POPUP_CLS}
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
            </div>

            {/* Xarajat kategoriyasi (FEATURE_EXPENSE_CATEGORIES) */}
            {expenseCategoriesOn && (
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label className={DLG.label}>
                    Xarajat kategoriyasi <span className="text-bp-danger">*</span>
                  </label>
                  {role === "superadmin" && (
                    <Link
                      to="/settings/expense-categories"
                      className="bp-focus mb-1.5 text-xs font-semibold text-bp-brand-ink hover:underline"
                    >
                      Boshqarish
                    </Link>
                  )}
                </div>
                <Select
                  value={form.expense_category_id || undefined}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, expense_category_id: value }))
                  }
                  placeholder="Nimaga sarflandi?"
                  className={FIELD_SELECT}
                  popupClassName={SELECT_POPUP_CLS}
                  size="large"
                  showSearch
                  optionFilterProp="label"
                  loading={expenseCategoriesLoading}
                  notFoundContent="Kategoriya topilmadi"
                  options={expenseCategories.map((c) => ({
                    value: c.id,
                    label: c.name,
                    description: c.description,
                  }))}
                  optionRender={(option) => (
                    <div className="flex min-w-0 flex-col py-0.5">
                      <span className="truncate text-sm font-semibold text-bp-text">
                        {option.data.label}
                      </span>
                      {option.data.description && (
                        <span className="truncate text-xs text-bp-muted">
                          {option.data.description}
                        </span>
                      )}
                    </div>
                  )}
                />
              </div>
            )}

            {/* Comment */}
            <div>
              <label className={DLG.label}>
                {t("comment") || "Izoh"}
              </label>
              <TextArea
                value={form.comment}
                onChange={(e) => setForm((prev) => ({ ...prev, comment: e.target.value }))}
                placeholder={`${t("comment") || "Izoh"}...`}
                autoSize={{ minRows: 2, maxRows: 4 }}
                className={DLG.area}
              />
            </div>
          </div>

          {/* Footer */}
          <div className={DLG.foot}>
            <Button
              onClick={() => hendleCloce()}
              variant="secondary" size="lg" className={DLG.btn}
            >
              {t("bekorQilish") || "Bekor qilish"}
            </Button>
            <Button
              onClick={() => handleSubmit()}
              disabled={
                cashboxSpand.isPending ||
                !form.payment ||
                (expenseCategoriesOn && !form.expense_category_id) ||
                !form.summa ||
                Number(form.summa.replace(/\s/g, "")) <= 0
              }
              variant="primary" size="lg" className={DLG.btn}
            >
              {cashboxSpand.isPending ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Yuklanmoqda...</span>
                </>
              ) : (
                <>
                  <CircleMinus size={18} />
                  <span>{t("qabulQilish") || "Tasdiqlash"}</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>

      {/* === KASSAGA QO'SHISH POPUP === */}
      <Popup isShow={kassa} onClose={() => hendleCloce()} sheetOnPhone>
        <div className={cx(DLG.panel, "md:w-[480px]")}>
          <span aria-hidden="true" className={DLG.grip} />
          {/* Header */}
          <div className={DLG.head}>
            <div className={DLG.headRow}>
              <div className={DLG.headMain}>
                <div className={cx(DLG.tile, "bg-bp-ok-soft text-bp-ok")}>
                  <CirclePlus size={24} className="size-[18px] md:size-5" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className={DLG.title}>
                    {t("kassagaQo'shish") || "Kassaga qo'shish"}
                  </h2>
                  <p className={DLG.sub}>Kirim operatsiyasi</p>
                </div>
              </div>
              <button
                onClick={() => hendleCloce()}
                className={DLG.icon}
              >
                <X size={20} className="size-[18px] md:size-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className={DLG.body}>
            {/* Summa Input */}
            <div>
              <label className={DLG.label}>
                {t("summa") || "Summa"} <span className="text-bp-danger">*</span>
              </label>
              <div className="relative">
                <input
                  value={form.summa}
                  onChange={(e) => {
                    const rawValue = e.target.value.replace(/\D/g, "");
                    const formatted = new Intl.NumberFormat("uz-UZ").format(Number(rawValue || 0));
                    handleChange({
                      ...e,
                      target: { ...e.target, name: "summa", value: formatted },
                    } as any);
                  }}
                  type="text"
                  placeholder="0"
                  className={DLG.money}
                />
                <span className={DLG.unit}>
                  UZS
                </span>
              </div>
            </div>

            {/* Payment Type */}
            <div>
              <label className={DLG.label}>
                {t("paymentType") || "To'lov turi"} <span className="text-bp-danger">*</span>
              </label>
              <Select
                value={form.payment || undefined}
                onChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    payment: value,
                    card_id:
                      value === "click" ? prev.card_id || defaultCardId || "" : "",
                  }))
                }
                placeholder={t("paymentType") || "To'lov turini tanlang"}
                className={FIELD_SELECT} popupClassName={SELECT_POPUP_CLS}
                size="large"
                options={[
                  { value: "cash", label: `💵 ${t("cash") || "Naqd"}` },
                  { value: "click", label: `💳 ${t("click") || "Click/Karta"}` },
                ]}
              />
              {form.payment === "click" && (
                <div className="mt-3">
                  <label className={DLG.label}>
                    {t("karta") || "Karta"}{" "}
                    <span className="text-bp-danger">*</span>
                  </label>
                  <Select
                    value={form.card_id || defaultCardId}
                    onChange={(value) =>
                      setForm((prev) => ({ ...prev, card_id: value }))
                    }
                    placeholder={t("karta") || "Kartani tanlang"}
                    className={FIELD_SELECT} popupClassName={SELECT_POPUP_CLS}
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
            </div>

            {/* Comment */}
            <div>
              <label className={DLG.label}>
                {t("comment") || "Izoh"}
              </label>
              <TextArea
                value={form.comment}
                onChange={(e) => setForm((prev) => ({ ...prev, comment: e.target.value }))}
                placeholder={`${t("comment") || "Izoh"}...`}
                autoSize={{ minRows: 2, maxRows: 4 }}
                className={DLG.area}
              />
            </div>
          </div>

          {/* Footer */}
          <div className={DLG.foot}>
            <Button
              onClick={() => hendleCloce()}
              variant="secondary" size="lg" className={DLG.btn}
            >
              {t("bekorQilish") || "Bekor qilish"}
            </Button>
            <Button
              onClick={() => handleSalarySubmit()}
              disabled={
                cashboxFill.isPending ||
                !form.payment ||
                !form.summa ||
                Number(form.summa.replace(/\s/g, "")) <= 0
              }
              variant="primary" size="lg" className={DLG.btn}
            >
              {cashboxFill.isPending ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Yuklanmoqda...</span>
                </>
              ) : (
                <>
                  <CirclePlus size={18} />
                  <span>{t("qabulQilish") || "Tasdiqlash"}</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>

      {/* Virtual kartalar boshqaruvi */}
      <CardsManager
        open={showCards}
        onClose={() => setShowCards(false)}
        onChanged={() => refetch()}
      />

      </div>
    </div>
  );
};

export default memo(MainDetail);
