import { memo, useEffect, useState } from "react";
import { useUser } from "../../shared/api/hooks/useRegister";
import {
  Wallet,
  CreditCard,
  TrendingUp,
  History,
  Loader2,
  EyeOff,
  Eye,
  ShoppingBag,
  XCircle,
  CheckCircle2,
  Clock,
  ChevronRight,
  Sparkles,
  Calendar,
  Percent,
  Coins,
  X,
  ArrowDownLeft,
  ArrowUpRight,
} from "../../shared/ui/icons";
import { DatePicker } from "antd";
import dayjs from "dayjs";
import CountUp from "react-countup";
import CustomCalendar from "../../shared/components/customDate";
import logo from "../../shared/assets/logo.svg";
import { Card, PageHeader, TONE_SOFT, cx } from "../../shared/ui/bp";

const { RangePicker } = DatePicker;

const fmt = (val: number) =>
  Number(val || 0)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");

const fmtDate = (ts: string | number) => {
  if (!ts) return { primary: "—", secondary: "" };
  const date = new Date(Number(ts));
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const time = date.toLocaleTimeString("uz-UZ", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (date.toDateString() === today.toDateString()) {
    return { primary: time, secondary: "Bugun" };
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return { primary: time, secondary: "Kecha" };
  }
  return {
    primary: date.toLocaleDateString("uz-UZ", {
      day: "2-digit",
      month: "short",
    }),
    secondary: time,
  };
};

type Tab = "earnings" | "payments";

/** Bo'lim tugmasi (Okean segment): telefonda ikonka matn ustida, 56 px. */
const TAB_BTN =
  "bp-focus flex h-[38px] min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-3.5 text-sm font-semibold transition max-md:h-14 max-md:flex-col max-md:gap-0.5 max-md:px-1.5 max-md:text-[13px] max-md:leading-tight";
const TAB_ON = "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg";
const TAB_OFF = "text-bp-muted hover:text-bp-text";

/** Ro'yxat sarlavhasi (bo'lim kartasi tepasi, `strip` fonda). */
const LIST_HEAD = "border-b border-bp-border bg-bp-strip p-3.5 md:px-5 md:py-4";
const LIST_TILE =
  "flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-bp-brand-soft text-bp-brand-ink md:size-[38px] md:rounded-[10px]";
const COUNT_PILL =
  "flex h-7 shrink-0 items-center gap-1 rounded-bp-pill bg-bp-brand-soft px-2.5 text-xs font-semibold text-bp-brand-ink md:gap-1.5 md:px-3";

/** Ro'yxat qatori va uning belgisi. */
const ROW =
  "flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-bp-row-hover md:gap-4 md:px-5 md:py-3.5 group";
const ROW_TILE =
  "flex size-10 shrink-0 items-center justify-center rounded-[10px] md:size-11 [&_svg]:size-5";
const CHIP = "rounded-bp-pill px-2 py-px text-xs";

/** Bo'sh ro'yxat (dizayn tizimi → «Holatlar»). */
const EMPTY_WRAP =
  "flex flex-col items-center justify-center gap-2 px-5 py-11 text-center md:px-6 md:py-16";
const EMPTY_ICON =
  "flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint md:size-[72px] [&_svg]:size-7 md:[&_svg]:size-[30px]";
const EMPTY_TITLE =
  "m-0 text-base font-bold text-bp-text md:text-sm md:font-medium md:text-bp-muted";
const EMPTY_SUB = "m-0 text-sm text-bp-muted md:text-xs md:text-bp-faint";

const OperatorEarnings = () => {
  const { getMyEarnings } = useUser();
  const [activeTab, setActiveTab] = useState<Tab>("earnings");
  const [showBalance, setShowBalance] = useState(true);
  const [fromDate, setFromDate] = useState<string | undefined>(undefined);
  const [toDate, setToDate] = useState<string | undefined>(undefined);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const { data, isLoading } = getMyEarnings({ fromDate, toDate });
  const earnings = data?.data;

  if (isLoading) {
    return (
      <div aria-busy="true" className="flex h-60 items-center justify-center">
        <Loader2 className="size-7 animate-spin text-bp-brand-ink" />
      </div>
    );
  }

  if (!earnings || earnings.visible === false) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-2.5 px-4 py-10 text-center">
        <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
          <EyeOff className="size-7" />
        </span>
        <p className="m-0 text-base font-bold text-bp-text">Daromad ma'lumotlari yashirin</p>
        <p className="m-0 text-sm text-bp-muted">
          Market ushbu bo'limni hali yoqmagan
        </p>
      </div>
    );
  }

  const balance = earnings.balance || 0;
  // Sana filtri bo'yicha (sana tanlanmasa — butun davr, «Bugun» EMAS).
  const totalEarned = earnings.total_earned || 0;
  const totalPaid = earnings.total_paid || 0;
  // Butun davr — balans kartasi ostidagi «Jami ishlab topildi» / «To'langan».
  // Eski server `all_*` bermaydi: unda filtrsiz `total_*` butun davrga teng.
  const allEarned = earnings.all_earned ?? totalEarned;
  const allPaid = earnings.all_paid ?? totalPaid;
  const commission = earnings.operator;

  return (
    <div className="px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="mx-auto flex max-w-screen-2xl gap-4 max-lg:flex-col md:gap-5 lg:items-start lg:gap-7">
        {/* Left Section - Balance Card */}
        <div className="flex w-full min-w-0 flex-col gap-3.5 lg:max-w-[480px]">
          {/* Header */}
          <PageHeader
            icon={<Wallet />}
            title="Mening daromadlarim"
            subtitle="Operator kassasi"
          />

          {/* Qahramon karta (sahifada bitta) — To'lanmagan qoldiq */}
          <div className="w-full">
            <div className="bp-hero relative h-[180px] overflow-hidden rounded-bp-card shadow-bp-brand md:h-[200px]">
              {/* Background pattern */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <div className="absolute -right-[70px] -top-[90px] size-[220px] rounded-full bg-white/8" />
                <div className="absolute -bottom-[80px] -left-[60px] size-[170px] rounded-full bg-white/6" />
              </div>

              <div className="relative flex h-full flex-col justify-between p-[18px] md:p-[22px]">
                {/* Header */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-white/15">
                      <img src={logo} alt="logo" className="size-6" />
                    </div>
                    <div className="flex flex-col">
                      <h1 className="m-0 text-base font-bold leading-tight tracking-[0.08em] text-white md:text-[17px]">
                        BEEPOST
                      </h1>
                      <p className="m-0 text-xs text-white/75">Operator</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowBalance((prev) => !prev)}
                    aria-label={showBalance ? "Balansni yashirish" : "Balansni ko'rsatish"}
                    className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-white/15 text-white transition-colors hover:bg-white/25 md:size-10"
                  >
                    {showBalance ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>

                {/* Main Balance - To'lanmagan qoldiq */}
                <div className="flex flex-col gap-1">
                  <p className="m-0 flex items-center gap-1.5 text-[13px] text-white/75">
                    <Wallet size={16} />
                    To'lanmagan qoldiq
                  </p>
                  <p className="m-0 text-[28px] font-bold leading-tight tracking-[-0.02em] tabular-nums md:text-[34px]">
                    {showBalance ? (
                      <CountUp
                        end={balance}
                        duration={0.5}
                        separator=" "
                        suffix=" UZS"
                      />
                    ) : (
                      "●●●●●●● UZS"
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Jami / To'langan — compact row */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5 rounded-bp-card border border-bp-border bg-bp-card px-3 py-2.5 shadow-bp-card">
              <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.emerald)}>
                <TrendingUp size={15} />
              </div>
              <div className="min-w-0">
                <p className="m-0 text-xs text-bp-muted">Jami ishlab topildi</p>
                <p className="m-0 truncate text-[13px] font-bold text-bp-text tabular-nums">
                  {showBalance ? `${fmt(allEarned)} so'm` : "●●●●"}
                </p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-2.5 rounded-bp-card border border-bp-border bg-bp-card px-3 py-2.5 shadow-bp-card">
              <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-bp-seg", TONE_SOFT.blue)}>
                <CreditCard size={15} />
              </div>
              <div className="min-w-0">
                <p className="m-0 text-xs text-bp-muted">To'langan</p>
                <p className="m-0 truncate text-[13px] font-bold text-bp-text tabular-nums">
                  {showBalance ? `${fmt(allPaid)} so'm` : "●●●●"}
                </p>
              </div>
            </div>
          </div>

          {/* Komissiya Badge */}
          {commission && (
            <div className="flex items-center gap-3 rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card md:p-4">
              <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.amber)}>
                {commission.commission_type === "percent" ? (
                  <Percent className="size-[18px]" />
                ) : (
                  <Coins className="size-[18px]" />
                )}
              </div>
              <div className="flex flex-col gap-0.5">
                <p className="m-0 text-sm font-semibold text-bp-text">
                  Komissiya stavkasi
                </p>
                <p className="m-0 text-[13px] text-bp-muted">
                  {commission.commission_type === "percent"
                    ? `Har bir sotuvdan ${commission.commission_value}%`
                    : `Har bir sotuvdan ${Number(commission.commission_value || 0).toLocaleString()} so'm`}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Section */}
        <div className="flex w-full min-w-0 flex-col gap-4 lg:flex-1">
          {/* Date Filter */}
          <Card className="p-3.5 md:px-5 md:py-4">
            <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink">
                  <Clock size={18} />
                </div>
                <div className="flex min-w-0 flex-col">
                  {/* Sana tanlanmaganda server BUTUN DAVRni qaytaradi —
                      avval bu yerda «Bugun / Bugungi operatsiyalar» deyilardi. */}
                  {!fromDate ? (
                    <>
                      <h3 className="m-0 text-base font-bold text-bp-text">Barcha vaqt</h3>
                      <p className="m-0 text-xs text-bp-muted">Barcha operatsiyalar</p>
                    </>
                  ) : fromDate === toDate ? (
                    <>
                      <h3 className="m-0 text-base font-bold text-bp-text tabular-nums">{fromDate}</h3>
                      <p className="m-0 text-xs text-bp-muted">Kunlik operatsiyalar</p>
                    </>
                  ) : (
                    <>
                      <h3 className="m-0 text-base font-bold text-bp-text tabular-nums">{fromDate} — {toDate}</h3>
                      <p className="m-0 text-xs text-bp-muted">Tanlangan davr</p>
                    </>
                  )}
                </div>
              </div>
              <div className="flex w-full items-center gap-2 md:w-auto">
                {!isMobile ? (
                  <RangePicker
                    value={[
                      fromDate ? dayjs(fromDate) : null,
                      toDate ? dayjs(toDate) : null,
                    ]}
                    onChange={(dates) => {
                      setFromDate(dates?.[0] ? dates[0].format("YYYY-MM-DD") : undefined);
                      setToDate(dates?.[1] ? dates[1].format("YYYY-MM-DD") : undefined);
                    }}
                    size="large"
                    className="w-full rounded-bp-ctl! md:w-64 [&.ant-picker-focused]:border-bp-focus! [&.ant-picker-focused]:shadow-bp-ring! [&_.ant-picker-separator]:text-bp-faint! [&_.ant-picker-suffix]:text-bp-faint!"
                  />
                ) : (
                  <CustomCalendar
                    from={fromDate ? dayjs(fromDate) : null}
                    to={toDate ? dayjs(toDate) : null}
                    setFrom={(date: any) => setFromDate(date ? date.format("YYYY-MM-DD") : undefined)}
                    setTo={(date: any) => setToDate(date ? date.format("YYYY-MM-DD") : undefined)}
                  />
                )}
                {(fromDate || toDate) && (
                  <button
                    onClick={() => { setFromDate(undefined); setToDate(undefined); }}
                    className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-danger-line bg-bp-card text-bp-danger transition-colors hover:border-bp-danger hover:bg-bp-danger-soft-hover md:size-10"
                  >
                    <X className="size-[18px]" />
                  </button>
                )}
              </div>
            </div>
          </Card>

          {/* Period Summary Cards — tepasida 3 px rangli chiziq */}
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-[repeat(auto-fit,minmax(220px,1fr))] md:gap-4">
            {/* Earned in period */}
            <div className="min-w-0 rounded-bp-card border border-t-[3px] border-bp-border border-t-emerald-600 bg-bp-card p-3.5 shadow-bp-card md:p-[18px] dark:border-t-emerald-300">
              <div className="flex flex-col gap-2 md:gap-2.5">
                <div className="flex items-start justify-between gap-1.5 md:items-center">
                  <div className="flex min-w-0 flex-col items-start gap-2 md:flex-row md:items-center md:gap-2.5">
                    <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-bp-seg md:size-[38px] md:rounded-[10px]", TONE_SOFT.emerald)}>
                      <ArrowDownLeft className="size-4 md:size-[18px]" />
                    </div>
                    <span className="text-xs font-semibold text-bp-muted md:text-[13px]">
                      {fromDate ? "Davrdagi daromad" : "Jami daromad"}
                    </span>
                  </div>
                  <TrendingUp className="size-4 shrink-0 text-emerald-600 md:size-[18px] dark:text-emerald-300" />
                </div>
                <p className="m-0 text-xl font-bold tracking-[-0.02em] text-emerald-700 tabular-nums [overflow-wrap:anywhere] md:text-[28px] md:leading-tight dark:text-emerald-300">
                  +{(totalEarned).toLocaleString("uz-UZ")}
                </p>
                <p className="m-0 text-xs text-bp-muted">UZS</p>
              </div>
            </div>

            {/* Paid in period */}
            <div className="min-w-0 rounded-bp-card border border-t-[3px] border-bp-border border-t-blue-600 bg-bp-card p-3.5 shadow-bp-card md:p-[18px] dark:border-t-blue-300">
              <div className="flex flex-col gap-2 md:gap-2.5">
                <div className="flex items-start justify-between gap-1.5 md:items-center">
                  <div className="flex min-w-0 flex-col items-start gap-2 md:flex-row md:items-center md:gap-2.5">
                    <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-bp-seg md:size-[38px] md:rounded-[10px]", TONE_SOFT.blue)}>
                      <ArrowUpRight className="size-4 md:size-[18px]" />
                    </div>
                    <span className="text-xs font-semibold text-bp-muted md:text-[13px]">
                      {fromDate ? "Davrdagi to'lov" : "Jami to'lov"}
                    </span>
                  </div>
                  <CreditCard className="size-4 shrink-0 text-blue-600 md:size-[18px] dark:text-blue-300" />
                </div>
                <p className="m-0 text-xl font-bold tracking-[-0.02em] text-blue-700 tabular-nums [overflow-wrap:anywhere] md:text-[28px] md:leading-tight dark:text-blue-300">
                  {(totalPaid).toLocaleString("uz-UZ")}
                </p>
                <p className="m-0 text-xs text-bp-muted">UZS</p>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Daromad bo'limlari"
            className="flex gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1"
          >
            <button
              onClick={() => setActiveTab("earnings")}
              role="tab"
              aria-selected={activeTab === "earnings"}
              className={cx(
                TAB_BTN,
                activeTab === "earnings" ? TAB_ON : TAB_OFF,
              )}
            >
              <ShoppingBag className="size-4 shrink-0" />
              Buyurtma daromadlari
            </button>
            <button
              onClick={() => setActiveTab("payments")}
              role="tab"
              aria-selected={activeTab === "payments"}
              className={cx(
                TAB_BTN,
                activeTab === "payments" ? TAB_ON : TAB_OFF,
              )}
            >
              <History className="size-4 shrink-0" />
              To'lov tarixi
            </button>
          </div>

          {/* Earnings History */}
          {activeTab === "earnings" && (
            <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
              {/* Header */}
              <div className={LIST_HEAD}>
                <div className="flex w-full items-center justify-between gap-2.5 md:gap-3">
                  <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
                    <div className={LIST_TILE}>
                      <ShoppingBag size={18} className="size-4 md:size-[18px]" />
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <h3 className="m-0 text-[15px] font-bold text-bp-text md:text-base">
                        Har bir buyurtmadan daromad
                      </h3>
                      <p className="m-0 text-xs text-bp-muted">
                        So'nggi operatsiyalar
                      </p>
                    </div>
                  </div>
                  <div className={COUNT_PILL}>
                    <Sparkles size={14} className="shrink-0" />
                    <span className="tabular-nums">
                      {earnings.earnings?.length || 0} ta
                    </span>
                  </div>
                </div>
              </div>

              {/* Items */}
              <div className="max-h-[520px] overflow-y-auto">
                {!earnings.earnings?.length ? (
                  <div className={EMPTY_WRAP}>
                    <div aria-hidden="true" className={EMPTY_ICON}>
                      <ShoppingBag size={32} />
                    </div>
                    <p className={EMPTY_TITLE}>Hali daromad yo'q</p>
                    <p className={EMPTY_SUB}>
                      Buyurtmalar sotilganda daromad ko'rinadi
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-bp-border">
                    {earnings.earnings.map((e: any) => {
                      const isCancelled = e.order?.is_cancelled;
                      const dateInfo = fmtDate(e.created_at);

                      return (
                        <div
                          key={e.id}
                          className={ROW}
                        >
                          {/* Left Side */}
                          <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-3.5">
                            {/* Icon */}
                            <div className="shrink-0">
                              <div
                                className={cx(
                                  ROW_TILE,
                                  isCancelled ? TONE_SOFT.red : TONE_SOFT.emerald,
                                )}
                              >
                                {isCancelled ? (
                                  <XCircle
                                    size={22}
                                  />
                                ) : (
                                  <CheckCircle2
                                    size={22}
                                  />
                                )}
                              </div>
                            </div>

                            {/* Info */}
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                              <p className="m-0 truncate text-sm font-semibold text-bp-text">
                                {e.order?.customer_name || "Buyurtma"}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                {e.order && (
                                  <span className={cx(CHIP, "whitespace-nowrap bg-bp-sub font-medium text-bp-muted tabular-nums")}>
                                    {fmt(e.order.total_price)} so'm
                                  </span>
                                )}
                                {e.order?.items?.length > 0 && (
                                  <span className="text-xs leading-snug text-bp-faint max-md:order-last max-md:basis-full md:max-w-[220px] md:truncate">
                                    {e.order.items
                                      .map(
                                        (item: any) =>
                                          `${item.name} (${item.quantity})`
                                      )
                                      .join(", ")}
                                  </span>
                                )}
                                {isCancelled && (
                                  <span className={cx(CHIP, "bg-bp-bad-soft font-semibold text-bp-bad")}>
                                    Bekor qilindi
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right Side */}
                          <div className="flex shrink-0 items-center gap-2 md:gap-3">
                            <div className="flex flex-col items-end gap-0.5">
                              <p
                                className={cx(
                                  "m-0 whitespace-nowrap text-sm font-bold tabular-nums md:text-[15px]",
                                  isCancelled
                                    ? "text-bp-bad line-through"
                                    : "text-bp-ok",
                                )}
                              >
                                {isCancelled ? "−" : "+"}
                                {fmt(e.amount)}
                                <span className="ml-0.5 text-xs font-medium">
                                  so'm
                                </span>
                              </p>
                              <div className="flex items-center justify-end gap-1.5 text-xs tabular-nums">
                                <Calendar
                                  size={10}
                                  className="size-[11px] shrink-0 text-bp-faint max-md:hidden"
                                />
                                <span className="text-bp-muted">
                                  {dateInfo.primary}
                                </span>
                                <span className="text-bp-faint">
                                  {dateInfo.secondary}
                                </span>
                              </div>
                            </div>
                            <ChevronRight
                              size={18}
                              className="shrink-0 text-bp-faint transition-transform group-hover:translate-x-0.5"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Payment History */}
          {activeTab === "payments" && (
            <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
              {/* Header */}
              <div className={LIST_HEAD}>
                <div className="flex w-full items-center justify-between gap-2.5 md:gap-3">
                  <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
                    <div className={LIST_TILE}>
                      <Clock size={18} className="size-4 md:size-[18px]" />
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <h3 className="m-0 text-[15px] font-bold text-bp-text md:text-base">
                        To'lov tarixi
                      </h3>
                      <p className="m-0 text-xs text-bp-muted">
                        Market tomonidan to'langan
                      </p>
                    </div>
                  </div>
                  <div className={COUNT_PILL}>
                    <Sparkles size={14} className="shrink-0" />
                    <span className="tabular-nums">
                      {earnings.payments?.length || 0} ta
                    </span>
                  </div>
                </div>
              </div>

              {/* Items */}
              <div className="max-h-[520px] overflow-y-auto">
                {!earnings.payments?.length ? (
                  <div className={EMPTY_WRAP}>
                    <div aria-hidden="true" className={EMPTY_ICON}>
                      <Clock size={32} />
                    </div>
                    <p className={EMPTY_TITLE}>
                      Hali to'lov amalga oshirilmagan
                    </p>
                    <p className={EMPTY_SUB}>
                      Hozircha operatsiyalar yo'q
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-bp-border">
                    {earnings.payments.map((p: any) => {
                      const dateInfo = fmtDate(p.created_at);

                      return (
                        <div
                          key={p.id}
                          className={ROW}
                        >
                          {/* Left Side */}
                          <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-3.5">
                            <div className={cx(ROW_TILE, TONE_SOFT.emerald)}>
                              <CreditCard
                                size={22}
                              />
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                              <p className="m-0 truncate text-sm font-semibold text-bp-text">
                                To'lov qabul qilindi
                              </p>
                              {p.note && (
                                <span className={cx(CHIP, "inline-block bg-bp-sub font-medium text-bp-muted")}>
                                  {p.note}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Right Side */}
                          <div className="flex shrink-0 items-center gap-2 md:gap-3">
                            <div className="flex flex-col items-end gap-0.5">
                              <p className="m-0 whitespace-nowrap text-sm font-bold text-bp-ok tabular-nums md:text-[15px]">
                                +{fmt(p.amount)}
                                <span className="ml-0.5 text-xs font-medium">
                                  so'm
                                </span>
                              </p>
                              <div className="flex items-center justify-end gap-1.5 text-xs tabular-nums">
                                <Calendar
                                  size={10}
                                  className="size-[11px] shrink-0 text-bp-faint max-md:hidden"
                                />
                                <span className="text-bp-muted">
                                  {dateInfo.primary}
                                </span>
                                <span className="text-bp-faint">
                                  {dateInfo.secondary}
                                </span>
                              </div>
                            </div>
                            <ChevronRight
                              size={18}
                              className="shrink-0 text-bp-faint transition-transform group-hover:translate-x-0.5"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default memo(OperatorEarnings);
