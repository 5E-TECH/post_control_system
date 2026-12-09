import React, { useState, useRef, useEffect } from "react";
import {
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownLeft,
  BarChart3,
  History,
  ChevronDown,
  Scale,
  Zap,
  Building2,
  Store,
  Truck,
  MapPin,
  CheckCircle2,
  AlertCircle,
  X,
  Tag,
  User,
  FileText,
  Clock,
  Sparkles,
  Cpu,
  Receipt,
} from "../../../../shared/ui/icons";
import { useTranslation } from "react-i18next";
import { useCashBox } from "../../../../shared/api/hooks/useCashbox";
import { useHistory } from "../../../../shared/api/hooks/useHistory";
import {
  EXPENSE_CATEGORY_NONE,
  UNCATEGORIZED_EXPENSE_LABEL,
  useExpenseCategories,
} from "../../../../shared/api/hooks/useExpenseCategories";
import { Pagination } from "antd";
import CountUp from "react-countup";
import dayjs from "dayjs";
import CustomCalendar from "../../../../shared/components/customDate";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import AiExpenseReport from "./AiExpenseReport";
import AiFinanceChat from "./AiFinanceChat";
import AiDashboard from "../../../ai-dashboard";
import { Button, EmptyState, IconTile, TONE_SOFT, cx } from "../../../../shared/ui/bp";

/** Okean karta: chegara, yengil soya; `CARD` — oq fonli, `CARD_BASE` — rangli fon o'zi beriladi. */
const CARD_BASE = "rounded-bp-card border border-bp-border text-bp-text shadow-bp-card";
const CARD = `${CARD_BASE} bg-bp-card`;
/** Karta ichki chekkasi: telefonda 14, kattaroqda 18 × 20 (dizayn). */
const CARD_PAD = "p-3.5 md:px-5 md:py-[18px]";
/** Karta sarlavhasi (pastida ajratgich). */
const CARD_HEAD =
  "flex flex-wrap items-center justify-between gap-3 border-b border-bp-border px-3.5 py-4 md:px-5";
/** Segment (davr / bo'lim tanlash) qutisi. */
const SEG = "flex flex-wrap gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1";
/** Grafik tooltipi: karta foni, chegara, burchak 10, soya — tungi rejimda o'zi almashadi. */
const CHART_TIP = {
  backgroundColor: "var(--bp-card)",
  border: "1px solid var(--bp-border)",
  borderRadius: "10px",
  color: "var(--bp-text)",
  boxShadow: "var(--bp-shadow-pop)",
};
/** Okean sahifalash (Buyurtmalar / Pochta ro'yxatidagi bilan bir xil). */
const PAGINATION_CLS =
  "cursor-pointer tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white!";
/**
 * Tarix: kompyuterda (≥ 1024) 6 ustunli jadval; planshet va telefonda
 * (dizayn «BrFinancialHistoryTab/Mob») kartalar — belgi | manba, izoh,
 * sana | summa, oldin, keyin. Bitta DOM, faqat joylashuv almashadi.
 */
const HIST_COLS = "lg:grid-cols-[1.3fr_1fr_1fr_1fr_1fr_1.2fr]";

const financialSourceLabels: Record<string, string> = {
  sell_profit: "Pochta foydasi",
  manual_expense: "Qo'lda chiqim",
  manual_income: "Qo'lda kirim",
  salary: "Maosh",
  correction: "Tuzatish (rollback)",
  bills: "Hisob-fakturalar",
  /**
   * ⚠️ `financial_balance_history_source_type_enum` da 7 qiymat bor,
   * bu lug'atda esa 6 ta edi — shu sabab shtraf qatori «courier_penalty»
   * deb chiqardi VA «Manba turi» filtri shu lug'atdan yasalgani uchun
   * ro'yxatda umuman yo'q edi, ya'ni shtrafni ajratib ko'rib bo'lmasdi.
   */
  courier_penalty: "Kuryer shtrafi",
};

// Okean ohanglari (dizayn: sell_profit green, manual_expense red,
// manual_income blue, salary violet, correction orange, bills sky,
// courier_penalty amber).
const financialSourceColors: Record<string, string> = {
  sell_profit: TONE_SOFT.green,
  manual_expense: TONE_SOFT.red,
  manual_income: TONE_SOFT.blue,
  salary: TONE_SOFT.violet,
  correction: TONE_SOFT.orange,
  bills: TONE_SOFT.sky,
  courier_penalty: TONE_SOFT.amber,
};

const SkeletonBox = ({ className }: { className?: string }) => (
  <div className={`animate-pulse bg-bp-skel rounded-bp-in ${className}`} />
);

type Tab = "overview" | "history" | "analytics" | "aiReport" | "aiUsage";

/**
 * Qo'lda chiqim kategoriyasi yozuvi (server flagi yoqiq bo'lsagina qatorda
 * `expense_category` maydoni keladi): nom, yoki eski chiqimlar uchun
 * «Kategoriyasiz». Boshqa manbalar va flag o'chiq — `null` (hech narsa
 * ko'rsatilmaydi).
 */
type ExpenseCategoryRef = { id: string; name: string } | null;
type ExpenseCategoryRowLike = { source_type?: string; expense_category?: ExpenseCategoryRef };
/** Tahlildagi kategoriya kesimi qatori (`analytics.expenseByCategory`). */
type ExpenseByCategory = {
  category_id: string | null;
  name: string;
  total_amount: number;
  transaction_count: number;
  percentage: number;
};

const expenseCategoryText = (item: ExpenseCategoryRowLike | null | undefined): string | null => {
  if (item?.source_type !== "manual_expense" || !("expense_category" in (item ?? {}))) return null;
  return item?.expense_category?.name || UNCATEGORIZED_EXPENSE_LABEL;
};

// ==================== DETAIL POPUP ====================
const DetailPopup = ({ item, onClose }: { item: any; onClose: () => void }) => {
  const amt = Number(item.amount);
  const isPositive = amt >= 0;

  const formatNum = (n: any) => {
    const v = Number(n);
    return isNaN(v) ? "0" : v.toLocaleString("uz-UZ");
  };
  const formatDt = (ts: any) => {
    const v = Number(ts);
    if (!v || isNaN(v)) return "—";
    const d = new Date(v);
    return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center md:items-center md:p-6" onClick={onClose}>
      <div className="absolute inset-0 bg-bp-scrim backdrop-blur-[3px]" />
      {/* Kompyuterda markazdagi oyna (440), telefonda pastki varaqa */}
      <div
        className="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[20px] bg-bp-card text-bp-text shadow-bp-pop md:max-w-[440px] md:rounded-2xl md:border md:border-bp-border"
        onClick={(e) => e.stopPropagation()}
      >
        <span aria-hidden="true" className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-bp-border md:hidden" />
        {/* Header */}
        <div className="flex shrink-0 items-start gap-3 border-b border-bp-border px-4 py-3 md:px-6 md:pt-5 md:pb-4">
          <IconTile icon={<Scale />} tone="brand" className="max-md:size-9" />
          <span className="min-w-0 flex-1 self-center truncate text-[17px] font-bold leading-tight tracking-[-0.02em] md:text-lg">
            {financialSourceLabels[item.source_type] || item.source_type}
          </span>
          <button onClick={onClose} className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text md:size-9">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] md:px-6 md:py-5">
          <div className="flex items-center gap-3">
            <div className={cx("flex size-12 shrink-0 items-center justify-center rounded-[10px]", isPositive ? "bg-bp-ok-soft text-bp-ok" : "bg-bp-bad-soft text-bp-bad")}>
              {isPositive ? <ArrowUpRight size={24} /> : <ArrowDownLeft size={24} />}
            </div>
            <div className="flex flex-col gap-0.5">
              <p className={cx("m-0 text-2xl font-extrabold leading-tight tracking-[-0.02em] tabular-nums", isPositive ? "text-bp-ok" : "text-bp-bad")}>
                {isPositive ? "+" : ""}{formatNum(item.amount)} so'm
              </p>
              <p className="m-0 text-[13px] text-bp-muted">Moliyaviy taroziga ta'sir</p>
            </div>
          </div>

          {/* Balans o'zgarishi */}
          <div className="flex flex-col gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3.5 py-3">
            <p className="m-0 text-xs font-semibold uppercase tracking-[.04em] text-bp-muted">Balans o'zgarishi</p>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 tabular-nums">
              <div className="flex flex-col gap-0.5">
                <p className="m-0 text-xs text-bp-faint">Oldin</p>
                <p className="m-0 text-[15px] font-bold text-bp-text">{formatNum(item.balance_before)}</p>
              </div>
              <div className={cx("inline-flex h-[26px] items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-bold", isPositive ? "bg-bp-ok-soft text-bp-ok" : "bg-bp-bad-soft text-bp-bad")}>
                {isPositive ? "+" : ""}{formatNum(item.amount)}
              </div>
              <div className="flex flex-col items-end gap-0.5">
                <p className="m-0 text-xs text-bp-faint">Keyin</p>
                <p className="m-0 text-[15px] font-bold text-bp-text">{formatNum(item.balance_after)}</p>
              </div>
            </div>
          </div>

          {/* Tafsilotlar */}
          <div className="flex flex-col [&>div]:border-t [&>div]:border-bp-border [&>div]:py-2.5">
            <div className="flex items-start gap-3">
              <Clock size={16} className="mt-0.5 shrink-0 text-bp-faint" />
              <div className="flex flex-col gap-0.5">
                <p className="m-0 text-xs text-bp-muted">Sana</p>
                <p className="m-0 text-sm font-semibold tabular-nums">{formatDt(item.created_at)}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Tag size={16} className="mt-0.5 shrink-0 text-bp-faint" />
              <div className="flex flex-col gap-0.5">
                <p className="m-0 text-xs text-bp-muted">Manba turi</p>
                <p className="m-0 text-sm font-semibold">
                  {financialSourceLabels[item.source_type] || item.source_type}
                </p>
              </div>
            </div>

            {expenseCategoryText(item) && (
              <div className="flex items-start gap-3">
                <Receipt size={16} className="mt-0.5 shrink-0 text-bp-faint" />
                <div className="flex flex-col gap-0.5">
                  <p className="m-0 text-xs text-bp-muted">Xarajat kategoriyasi</p>
                  <p className={cx("m-0 text-sm font-semibold", !item.expense_category && "text-bp-muted")}>
                    {expenseCategoryText(item)}
                  </p>
                </div>
              </div>
            )}

            {item.related_user && (
              <div className="flex items-start gap-3">
                <User size={16} className="mt-0.5 shrink-0 text-bp-faint" />
                <div className="flex flex-col gap-0.5">
                  <p className="m-0 text-xs text-bp-muted">Bog'liq foydalanuvchi</p>
                  <p className="m-0 text-sm font-semibold">
                    {item.related_user.name}
                    {item.related_user.role && (
                      <span className="ml-1.5 font-normal text-bp-muted">({item.related_user.role})</span>
                    )}
                  </p>
                </div>
              </div>
            )}

            {item.created_by && (
              <div className="flex items-start gap-3">
                <User size={16} className="mt-0.5 shrink-0 text-bp-faint" />
                <div className="flex flex-col gap-0.5">
                  <p className="m-0 text-xs text-bp-muted">Kim tomonidan</p>
                  <p className="m-0 text-sm font-semibold">{item.created_by.name}</p>
                </div>
              </div>
            )}

            {item.order && (
              <div className="flex items-start gap-3">
                <FileText size={16} className="mt-0.5 shrink-0 text-bp-faint" />
                <div className="flex flex-col gap-0.5">
                  <p className="m-0 text-xs text-bp-muted">Buyurtma</p>
                  <p className="m-0 text-sm font-semibold tabular-nums">
                    #{item.order.id?.slice(0, 8)} — {formatNum(item.order.total_price)} so'm
                  </p>
                </div>
              </div>
            )}

            {item.comment && (
              <div className="flex items-start gap-3">
                <FileText size={16} className="mt-0.5 shrink-0 text-bp-faint" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="m-0 text-xs text-bp-muted">Izoh</p>
                  <p className="m-0 text-sm font-semibold break-words">{item.comment}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== MAIN COMPONENT ====================
const FinancialHistory: React.FC = () => {
  const { t: th } = useTranslation("history");
  const { getFinancialBalanceHistory, getFinancialBalanceAnalytics, getFinancialBalanceTopImpacts } = useCashBox();
  const { data: balanceData, isLoading: balanceLoading } = useHistory().getHistory();

  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [page, setPage] = useState(1);
  const [topImpactPage, setTopImpactPage] = useState(1);
  const today = dayjs().format("YYYY-MM-DD");
  const [filters, setFilters] = useState<{ fromDate?: string; toDate?: string; sourceType?: string; expenseCategoryId?: string }>({ fromDate: today, toDate: today });
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [sourceDropdownOpen, setSourceDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  // Qo'lda chiqim kategoriyalari — server flagi o'chiq bo'lsa `enabled` false
  // va sahifa avvalgidek (filtr ham, tahlil kartasi ham yo'q).
  const { enabled: expenseCategoriesOn, categories: expenseCategories } = useExpenseCategories();
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);
  const categoryFilterLabel =
    filters.expenseCategoryId === EXPENSE_CATEGORY_NONE
      ? UNCATEGORIZED_EXPENSE_LABEL
      : expenseCategories.find((c) => c.id === filters.expenseCategoryId)?.name;
  /** Kategoriya filtri: faqat qo'lda chiqimlar (manba ham shunga o'tadi). */
  const pickExpenseCategory = (id?: string) => {
    setFilters((p) => {
      const n = { ...p };
      if (id) {
        n.expenseCategoryId = id;
        n.sourceType = "manual_expense";
      } else {
        delete n.expenseCategoryId;
      }
      return n;
    });
    setPage(1);
    setCategoryDropdownOpen(false);
  };

  // Dropdown tashqariga bosganda yopilishi
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setSourceDropdownOpen(false);
      }
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(e.target as Node)) {
        setCategoryDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    setTopImpactPage(1);
  }, [filters.fromDate, filters.toDate]);

  const { data: historyData, isLoading: historyLoading } = getFinancialBalanceHistory({ ...filters, page, limit: 20 });
  const { data: analyticsData, isLoading: analyticsLoading } = getFinancialBalanceAnalytics({ fromDate: filters.fromDate, toDate: filters.toDate });
  const { data: topImpactsData, isLoading: topImpactsLoading } = getFinancialBalanceTopImpacts({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
    page: topImpactPage,
    limit: 20,
  });

  const history = historyData?.data;
  const analytics = analyticsData?.data;
  const topImpacts = topImpactsData?.data;

  const bd = balanceData?.data;
  const markets = bd?.markets?.allMarketCashboxes?.map((o: any) => ({ name: o?.user?.name, amount: o?.balance }));
  const couriers = bd?.couriers?.allCourierCashboxes?.map((c: any) => ({ name: c?.user?.name, amount: c?.balance, region: c?.user?.region?.name }));
  const totalMarket = bd?.markets?.marketsTotalBalans || 0;
  const totalCourier = bd?.couriers?.couriersTotalBalanse || 0;
  const kassa = bd?.main?.balance || 0;
  const currentSituation = bd?.currentSituation || 0;
  const isPositive = currentSituation >= 0;

  const barChartData = [
    { name: "Kassa", value: kassa, color: "#0E7490" },
    { name: "Kuryerlar", value: totalCourier, color: totalCourier >= 0 ? "#10B981" : "#EF4444" },
    { name: "Marketlar", value: totalMarket, color: totalMarket >= 0 ? "#10B981" : "#EF4444" },
  ];
  const pieChartData = [
    { name: "Kassa", value: Math.abs(kassa), color: "#0E7490" },
    { name: "Kuryerlar", value: Math.abs(totalCourier), color: totalCourier >= 0 ? "#10B981" : "#EF4444" },
    { name: "Marketlar", value: Math.abs(totalMarket), color: totalMarket >= 0 ? "#10B981" : "#EF4444" },
  ].filter((i) => i.value > 0);

  const formatNumber = (num: number | string) => {
    const n = Number(num);
    return isNaN(n) ? "0" : n.toLocaleString("uz-UZ");
  };
  const formatDate = (timestamp: any) => {
    const ts = Number(timestamp);
    if (!ts || isNaN(ts)) return "—";
    const d = new Date(ts);
    return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "overview", label: "Umumiy ko'rinish", icon: <Scale size={16} /> },
    { key: "history", label: "Tarix", icon: <History size={16} /> },
    { key: "analytics", label: "Tahlil", icon: <BarChart3 size={16} /> },
    { key: "aiReport", label: "AI hisobot", icon: <Sparkles size={16} /> },
    { key: "aiUsage", label: "AI xarajat", icon: <Cpu size={16} /> },
  ];

  return (
    <div className="flex min-h-full flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* Detail Popup */}
      {selectedItem && <DetailPopup item={selectedItem} onClose={() => setSelectedItem(null)} />}

      {/* ========== HERO ========== */}
      {/* Qahramon karta (sahifada bitta): holatga qarab yashil / qizil gradient — dizayn «BrMBalance» */}
      <div className={cx("rounded-bp-card bg-gradient-to-br text-white", isPositive ? "from-emerald-700 to-emerald-800" : "from-red-700 to-red-800")}>
        <div className="p-[18px] md:px-7 md:py-[26px]">
          <div className="flex flex-col gap-3.5 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-5">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 text-[13px] text-white/90">
                <Scale className="size-4" />
                <span>Moliyaviy balans</span>
              </div>
              <h1 className="m-0 text-2xl font-bold leading-tight tracking-[-0.02em] text-white md:text-[30px]">Moliyaviy tarozi</h1>
              <div className="flex items-center gap-2">
                {isPositive ? <CheckCircle2 className="size-[18px] text-white" /> : <AlertCircle className="size-[18px] text-white" />}
                <span className="text-[13px] text-white/90">{isPositive ? "Ijobiy holat — balans musbat" : "Salbiy holat — balans manfiy"}</span>
              </div>
            </div>
            <div className="flex flex-col gap-1 border-t border-white/20 pt-3 md:items-end md:border-t-0 md:pt-0 md:text-right">
              {balanceLoading ? <SkeletonBox className="w-48 h-14 md:ml-auto" /> : (
                <>
                  <p className="m-0 text-[32px] font-extrabold leading-tight tracking-[-0.02em] tabular-nums md:text-[42px]">{isPositive ? "+" : ""}<CountUp end={currentSituation} duration={1} separator=" " /></p>
                  <p className="m-0 text-[13px] text-white/90">main + kuryerlar - marketlar = tarozi</p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ========== 3 KARTA ========== */}
      {/* Kompyuter 3 ustun, planshet 2 (Kassa to'liq qatorda), telefon 1 */}
      <div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          <div className={cx(CARD, CARD_PAD, "flex flex-col gap-3 md:col-span-2 lg:col-span-1")}>
            <div className="flex items-center gap-3">
              <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.violet)}><Building2 className="size-[18px]" /></div>
              <div className="flex flex-col"><span className="text-sm font-semibold text-bp-text">{th("kassa")}</span><p className="m-0 text-xs text-bp-brand-ink">Mavjud mablag'</p></div>
            </div>
            {balanceLoading ? <SkeletonBox className="w-32 h-8" /> : <p className="m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums text-bp-brand-ink"><CountUp end={kassa} duration={1} separator=" " /> <span className="text-sm font-medium tracking-normal text-bp-faint">UZS</span></p>}
          </div>
          <div className={cx(CARD_BASE, CARD_PAD, "flex flex-col gap-3 bg-red-100 dark:bg-red-500/15")}>
            <div className="flex items-center gap-3">
              <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.red)}><Store className="size-[18px]" /></div>
              <div className="flex flex-col"><span className="text-sm font-semibold text-bp-text">{th("markets")}</span><p className="m-0 text-xs text-red-800 dark:text-red-300">{totalMarket < 0 ? "(-) Biz qarzmiz" : "(+) Bizdan qarz"}</p></div>
            </div>
            {balanceLoading ? <SkeletonBox className="w-32 h-8" /> : <p className={`m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums ${totalMarket < 0 ? "text-bp-bad" : "text-bp-ok"}`}><CountUp end={totalMarket} duration={1} separator=" " /> <span className="text-sm font-medium tracking-normal text-bp-faint">UZS</span></p>}
          </div>
          <div className={cx(CARD_BASE, CARD_PAD, "flex flex-col gap-3 bg-amber-100 dark:bg-amber-500/15")}>
            <div className="flex items-center gap-3">
              <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.amber)}><Truck className="size-[18px]" /></div>
              <div className="flex flex-col"><span className="text-sm font-semibold text-bp-text">{th("couriers")}</span><p className="m-0 text-xs text-amber-800 dark:text-amber-300">{totalCourier > 0 ? "(+) Bizning pul" : "(-) Biz qarz"}</p></div>
            </div>
            {balanceLoading ? <SkeletonBox className="w-32 h-8" /> : <p className={`m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums ${totalCourier > 0 ? "text-bp-ok" : "text-bp-bad"}`}><CountUp end={totalCourier} duration={1} separator=" " /> <span className="text-sm font-medium tracking-normal text-bp-faint">UZS</span></p>}
          </div>
        </div>
      </div>

      {/* ========== TABS ========== */}
      {/* Kompyuterda 5 teng ustun; planshet/telefonda tugmalar qatorga sig'ganicha cho'ziladi */}
      <div>
        <div className="flex flex-wrap gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-[5px] lg:grid lg:grid-cols-5">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`bp-focus flex h-[42px] flex-auto cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-3 text-sm font-semibold transition [&_svg]:shrink-0 ${
                activeTab === tab.key
                  ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                  : "text-bp-muted hover:text-bp-text"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ========== OVERVIEW TAB ========== */}
      {activeTab === "overview" && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className={cx(CARD, CARD_PAD, "flex flex-col gap-4")}>
              <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text">Moliyaviy ko'rsatkichlar</h3>
              {balanceLoading ? <SkeletonBox className="w-full h-[200px]" /> : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={barChartData} layout="vertical" margin={{ left: 20, right: 30 }}>
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--bp-muted)" }} width={100} />
                    <Tooltip formatter={(v: number) => [`${v.toLocaleString()} UZS`, ""]} contentStyle={CHART_TIP} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={24}>{barChartData.map((e, i) => <Cell key={i} fill={e.color} />)}</Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className={cx(CARD, CARD_PAD, "flex flex-col gap-3")}>
              <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text">Taqsimot</h3>
              {balanceLoading ? <SkeletonBox className="w-full h-[200px]" /> : (
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart><Pie data={pieChartData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2} dataKey="value">{pieChartData.map((e, i) => <Cell key={i} fill={e.color} />)}</Pie><Tooltip formatter={(v: number) => [`${v.toLocaleString()} UZS`, ""]} contentStyle={CHART_TIP} /></PieChart>
                </ResponsiveContainer>
              )}
              <div className="flex flex-col gap-2 border-t border-bp-border pt-3">
                {pieChartData.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2"><div className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} /><span className="text-[13px] text-bp-muted">{item.name}</span></div>
                    <span className="text-[13px] font-semibold tabular-nums text-bp-text">{item.value.toLocaleString()} UZS</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Planshet va telefonda bitta ustun (dizayn) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className={cx(CARD, "flex flex-col overflow-hidden")}>
              <div className={CARD_HEAD}>
                <div className="flex min-w-0 items-center gap-3"><div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.violet)}><Store className="size-[18px]" /></div><div className="flex min-w-0 flex-col"><h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text">{th("markets")}</h3><p className="m-0 text-xs text-bp-muted">Marketlar bilan hisob-kitob</p></div></div>
                <span className="text-[13px] font-semibold text-bp-muted">{markets?.length || 0} ta</span>
              </div>
              <div className="max-h-[300px] overflow-y-auto divide-y divide-bp-border">
                {balanceLoading ? <div className="flex flex-col gap-3 p-4">{[...Array(4)].map((_, i) => <SkeletonBox key={i} className="w-full h-12" />)}</div> : markets?.length ? markets.map((m: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-bp-row-hover md:px-5">
                    <div className="flex min-w-0 items-center gap-3"><div className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-bp-sub text-xs font-bold text-bp-muted tabular-nums">{idx + 1}</div><span className="truncate text-sm font-semibold text-bp-text">{m.name}</span></div>
                    <span className={`whitespace-nowrap text-sm font-semibold tabular-nums ${Number(m.amount) >= 0 ? "text-bp-ok" : "text-bp-bad"}`}>{Number(m.amount).toLocaleString()}</span>
                  </div>
                )) : <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-bp-faint"><Store className="size-10 opacity-50" /><p className="m-0">Marketlar yo'q</p></div>}
              </div>
              <div className="mt-auto flex items-center justify-between gap-3 border-t border-bp-border bg-bp-strip px-3.5 py-3 md:px-5">
                <span className="text-sm font-semibold text-bp-muted">Jami</span>
                <span className={`text-[17px] font-bold tabular-nums ${totalMarket >= 0 ? "text-bp-ok" : "text-bp-bad"}`}>{Number(totalMarket).toLocaleString()} UZS</span>
              </div>
            </div>
            <div className={cx(CARD, "flex flex-col overflow-hidden")}>
              <div className={CARD_HEAD}>
                <div className="flex min-w-0 items-center gap-3"><div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.blue)}><Truck className="size-[18px]" /></div><div className="flex min-w-0 flex-col"><h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text">{th("couriers")}</h3><p className="m-0 text-xs text-bp-muted">Kuryerlar bilan hisob-kitob</p></div></div>
                <span className="text-[13px] font-semibold text-bp-muted">{couriers?.length || 0} ta</span>
              </div>
              <div className="max-h-[300px] overflow-y-auto divide-y divide-bp-border">
                {balanceLoading ? <div className="flex flex-col gap-3 p-4">{[...Array(4)].map((_, i) => <SkeletonBox key={i} className="w-full h-12" />)}</div> : couriers?.length ? couriers.map((c: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-bp-row-hover md:px-5">
                    <div className="flex min-w-0 items-center gap-3"><div className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-bp-sub text-xs font-bold text-bp-muted tabular-nums">{idx + 1}</div><div className="flex min-w-0 flex-col"><p className="m-0 truncate text-sm font-semibold text-bp-text">{c.name}</p>{c.region && <p className="m-0 flex items-center gap-1 text-xs text-bp-faint"><MapPin className="size-3 shrink-0" />{c.region}</p>}</div></div>
                    <span className={`whitespace-nowrap text-sm font-semibold tabular-nums ${Number(c.amount) > 0 ? "text-bp-ok" : "text-bp-bad"}`}>{Number(c.amount).toLocaleString()}</span>
                  </div>
                )) : <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-bp-faint"><Truck className="size-10 opacity-50" /><p className="m-0">Kuryerlar yo'q</p></div>}
              </div>
              <div className="mt-auto flex items-center justify-between gap-3 border-t border-bp-border bg-bp-strip px-3.5 py-3 md:px-5">
                <span className="text-sm font-semibold text-bp-muted">Jami</span>
                <span className={`text-[17px] font-bold tabular-nums ${totalCourier > 0 ? "text-bp-ok" : "text-bp-bad"}`}>{Number(totalCourier).toLocaleString()} UZS</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== HISTORY TAB ========== */}
      {activeTab === "history" && (
        <div className="flex flex-col gap-4">
          {/* Filters */}
          <div className="relative z-[3] flex flex-wrap items-center gap-2.5">
            <div className="min-w-[280px] max-w-[400px] flex-1 max-md:min-w-0 max-md:max-w-none max-md:basis-full">
              <CustomCalendar
                from={filters.fromDate ? dayjs(filters.fromDate) : null}
                to={filters.toDate ? dayjs(filters.toDate) : null}
                setFrom={(date: any) => setFilters((p) => ({ ...p, fromDate: date?.format("YYYY-MM-DD") || undefined }))}
                setTo={(date: any) => setFilters((p) => ({ ...p, toDate: date?.format("YYYY-MM-DD") || undefined }))}
              />
            </div>

            {/* Bugun tugmasi */}
            {(filters.fromDate !== today || filters.toDate !== today) && (
              <Button
                variant="secondary"
                onClick={() => setFilters((p) => ({ ...p, fromDate: today, toDate: today }))}
                className="max-md:h-11"
              >
                Bugun
              </Button>
            )}

            {/* Source dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setSourceDropdownOpen(!sourceDropdownOpen)}
                className={`bp-focus flex h-10 cursor-pointer items-center gap-1.5 rounded-bp-ctl border px-3 text-[13px] font-semibold transition-colors max-md:h-11 ${
                  filters.sourceType
                    ? "border-bp-focus bg-bp-brand-soft text-bp-brand-ink shadow-bp-ring"
                    : "border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover"
                }`}
              >
                <Tag size={14} />
                {filters.sourceType ? financialSourceLabels[filters.sourceType] : "Manba turi"}
                <ChevronDown size={14} className={`transition-transform ${sourceDropdownOpen ? "rotate-180" : ""}`} />
              </button>
              {sourceDropdownOpen && (
                <div className="absolute top-full left-0 z-50 mt-1.5 flex min-w-[230px] flex-col gap-0.5 overflow-hidden rounded-bp-in border border-bp-line bg-bp-card p-1.5 shadow-bp-pop">
                  <button
                    onClick={() => { setFilters((p) => { const n = { ...p }; delete n.sourceType; delete n.expenseCategoryId; return n; }); setSourceDropdownOpen(false); }}
                    className={`flex min-h-9 w-full cursor-pointer items-center rounded-bp-seg px-3 text-left text-sm transition-colors ${!filters.sourceType ? "bg-bp-brand-soft font-semibold text-bp-brand-ink" : "font-medium text-bp-text hover:bg-bp-sub"}`}
                  >
                    Barchasi
                  </button>
                  {Object.entries(financialSourceLabels).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => { setFilters((p) => { const n = { ...p, sourceType: key }; if (key !== "manual_expense") delete n.expenseCategoryId; return n; }); setSourceDropdownOpen(false); }}
                      className={`flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-bp-seg px-3 text-left text-sm transition-colors ${filters.sourceType === key ? "bg-bp-brand-soft font-semibold text-bp-brand-ink" : "font-medium text-bp-text hover:bg-bp-sub"}`}
                    >
                      <span className={`size-2 shrink-0 rounded-full ${financialSourceColors[key]?.split(" ")[0] || "bg-bp-sub"}`} />
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Xarajat kategoriyasi (faqat qo'lda chiqimlar; server flagi yoqiq bo'lsa) */}
            {expenseCategoriesOn && (!filters.sourceType || filters.sourceType === "manual_expense") && (
              <div className="relative" ref={categoryDropdownRef}>
                <button
                  onClick={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
                  className={`bp-focus flex h-10 max-w-[260px] cursor-pointer items-center gap-1.5 rounded-bp-ctl border px-3 text-[13px] font-semibold transition-colors max-md:h-11 ${
                    filters.expenseCategoryId
                      ? "border-bp-focus bg-bp-brand-soft text-bp-brand-ink shadow-bp-ring"
                      : "border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover"
                  }`}
                >
                  <Receipt size={14} className="shrink-0" />
                  <span className="truncate">{categoryFilterLabel || "Xarajat kategoriyasi"}</span>
                  <ChevronDown size={14} className={`shrink-0 transition-transform ${categoryDropdownOpen ? "rotate-180" : ""}`} />
                </button>
                {categoryDropdownOpen && (
                  <div className="absolute top-full left-0 z-50 mt-1.5 flex max-h-[min(60vh,420px)] min-w-[240px] flex-col gap-0.5 overflow-y-auto rounded-bp-in border border-bp-line bg-bp-card p-1.5 shadow-bp-pop">
                    {[
                      { id: undefined as string | undefined, name: "Barchasi" },
                      ...expenseCategories.map((c) => ({ id: c.id as string | undefined, name: c.name })),
                      { id: EXPENSE_CATEGORY_NONE as string | undefined, name: UNCATEGORIZED_EXPENSE_LABEL },
                    ].map((opt) => (
                      <button
                        key={opt.id ?? "all"}
                        onClick={() => pickExpenseCategory(opt.id)}
                        className={`flex min-h-9 w-full cursor-pointer items-center rounded-bp-seg px-3 text-left text-sm transition-colors ${filters.expenseCategoryId === opt.id ? "bg-bp-brand-soft font-semibold text-bp-brand-ink" : "font-medium text-bp-text hover:bg-bp-sub"} ${opt.id === EXPENSE_CATEGORY_NONE ? "italic" : ""}`}
                      >
                        {opt.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(filters.sourceType || filters.expenseCategoryId) && (
              <Button variant="danger" onClick={() => setFilters((p) => { const n = { ...p }; delete n.sourceType; delete n.expenseCategoryId; return n; })} className="max-md:h-11">
                <X size={14} />
                Tozalash
              </Button>
            )}
          </div>

          {/* History Table */}
          {historyLoading ? (
            <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-b-2 border-bp-primary" /></div>
          ) : !history?.history?.length ? (
            <div className={CARD}>
              <EmptyState
                icon={<History />}
                title="Ma'lumot topilmadi"
                description="Hozircha moliyaviy taroziga ta'sir qilgan hodisalar yo'q"
                className="text-[13px]"
              />
            </div>
          ) : (
            <>
              <div className={cx(CARD, "overflow-hidden")}>
                <div className={cx("hidden gap-4 bg-bp-head px-5 py-3 text-xs font-semibold uppercase tracking-[.02em] text-bp-head-ink lg:grid", HIST_COLS)}>
                  <span>Sana</span><span>Manba</span><span>O'zgarish</span><span>Oldingi balans</span><span>Keyingi balans</span><span>Izoh</span>
                </div>
                {history.history.map((item: any) => {
                  const amt = Number(item.amount);
                  const pos = amt >= 0;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedItem(item)}
                      className={cx(
                        "grid cursor-pointer grid-cols-[36px_minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-t border-bp-border px-3.5 py-3 transition-colors hover:bg-bp-row-hover max-lg:[&:nth-child(2)]:border-t-0 md:px-5 lg:items-center lg:gap-4",
                        HIST_COLS,
                      )}
                    >
                      <div className="max-lg:contents lg:flex lg:items-center lg:gap-2.5">
                        <div className={`flex size-9 shrink-0 items-center justify-center rounded-full max-lg:col-start-1 max-lg:row-span-3 max-lg:row-start-1 max-lg:self-start lg:size-[30px] ${pos ? "bg-bp-ok-soft text-bp-ok" : "bg-bp-bad-soft text-bp-bad"}`}>
                          {pos ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                        </div>
                        <span className="text-xs tabular-nums text-bp-faint max-lg:col-start-2 max-lg:row-start-3 lg:text-bp-muted">{formatDate(item.created_at)}</span>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 max-lg:col-start-2 max-lg:row-start-1">
                        <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold ${financialSourceColors[item.source_type] || "bg-bp-sub text-bp-muted"}`}>
                          {financialSourceLabels[item.source_type] || item.source_type}
                        </span>
                        {expenseCategoryText(item) && (
                          <span className={cx("min-w-0 truncate text-xs font-semibold", item.expense_category ? "text-bp-text" : "text-bp-faint")}>
                            {expenseCategoryText(item)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center max-lg:col-start-3 max-lg:row-start-1 max-lg:justify-end">
                        <span className={`whitespace-nowrap text-sm font-bold tabular-nums ${pos ? "text-bp-ok" : "text-bp-bad"}`}>
                          {pos ? "+" : ""}{formatNumber(item.amount)} so'm
                        </span>
                      </div>
                      <div className="flex items-center max-lg:col-start-3 max-lg:row-start-2 max-lg:justify-end"><span className="whitespace-nowrap text-xs tabular-nums text-bp-muted lg:text-[13px]"><span className="lg:hidden">Oldin: </span>{formatNumber(item.balance_before)}</span></div>
                      <div className="flex items-center max-lg:col-start-3 max-lg:row-start-3 max-lg:justify-end"><span className="whitespace-nowrap text-xs font-semibold tabular-nums text-bp-text lg:text-[13px]"><span className="lg:hidden">Keyin: </span>{formatNumber(item.balance_after)}</span></div>
                      <div className="flex min-w-0 items-center overflow-hidden max-lg:col-start-2 max-lg:row-start-2">
                        <span className="text-[13px] leading-snug text-bp-text [overflow-wrap:anywhere] lg:truncate lg:text-xs lg:text-bp-faint">
                          {item.related_user?.name ? `${item.related_user.name}` : item.comment ? item.comment.slice(0, 30) : "—"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              {history.pagination && (
                <div className="flex justify-center">
                  <Pagination className={PAGINATION_CLS} current={history.pagination.page} total={history.pagination.total} pageSize={history.pagination.limit} onChange={(p) => setPage(p)} showSizeChanger={false} />
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ========== ANALYTICS TAB ========== */}
      {activeTab === "analytics" && (
        <div className="flex flex-col gap-4">
          <div className="relative z-[3] flex flex-wrap items-center gap-2.5">
            <div className="min-w-[280px] max-w-[400px] flex-1 max-md:min-w-0 max-md:max-w-none max-md:basis-full">
              <CustomCalendar
                from={filters.fromDate ? dayjs(filters.fromDate) : null}
                to={filters.toDate ? dayjs(filters.toDate) : null}
                setFrom={(date: any) => setFilters((p) => ({ ...p, fromDate: date?.format("YYYY-MM-DD") || undefined }))}
                setTo={(date: any) => setFilters((p) => ({ ...p, toDate: date?.format("YYYY-MM-DD") || undefined }))}
              />
            </div>
            <div className={SEG}>
              {[
                { label: "Bugun", from: dayjs(), to: dayjs() },
                { label: "Hafta", from: dayjs().subtract(7, "day"), to: dayjs() },
                { label: "Oy", from: dayjs().subtract(1, "month"), to: dayjs() },
                { label: "Yillik", from: dayjs().subtract(1, "year"), to: dayjs() },
              ].map((preset) => {
                const isActive = filters.fromDate === preset.from.format("YYYY-MM-DD") && filters.toDate === preset.to.format("YYYY-MM-DD");
                return (
                  <button
                    key={preset.label}
                    onClick={() => setFilters((p) => ({ ...p, fromDate: preset.from.format("YYYY-MM-DD"), toDate: preset.to.format("YYYY-MM-DD") }))}
                    className={`bp-focus h-8 cursor-pointer rounded-bp-seg px-3.5 text-sm font-semibold transition max-md:h-9 ${
                      isActive
                        ? "bp-primary shadow-bp-brand"
                        : "text-bp-muted hover:text-bp-text"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {analyticsLoading ? (
            <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-b-2 border-bp-primary" /></div>
          ) : !analytics ? (
            <div className={CARD}>
              <EmptyState icon={<BarChart3 />} title="Tahlil uchun ma'lumot yo'q" />
            </div>
          ) : (
            <>
              {/* Kompyuterda 3 ustun, planshet va telefonda bitta (dizayn) */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className={cx(CARD, CARD_PAD, "flex flex-col gap-2.5")}>
                  <div className="flex items-center gap-2.5"><div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.green)}><TrendingUp size={18} /></div><span className="text-[13px] text-bp-muted">Musbat ta'sir (+)</span></div>
                  <div className="text-[22px] font-bold tracking-[-0.02em] tabular-nums text-bp-ok">+<CountUp end={analytics.summary?.totalPositive || 0} separator="," duration={1} /> <span className="text-[13px] font-medium tracking-normal">so'm</span></div>
                </div>
                <div className={cx(CARD, CARD_PAD, "flex flex-col gap-2.5")}>
                  <div className="flex items-center gap-2.5"><div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.red)}><TrendingDown size={18} /></div><span className="text-[13px] text-bp-muted">Manfiy ta'sir (-)</span></div>
                  <div className="text-[22px] font-bold tracking-[-0.02em] tabular-nums text-bp-bad">-<CountUp end={analytics.summary?.totalNegative || 0} separator="," duration={1} /> <span className="text-[13px] font-medium tracking-normal">so'm</span></div>
                </div>
                <div className={cx(CARD, CARD_PAD, "flex flex-col gap-2.5")}>
                  <div className="flex items-center gap-2.5"><div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.blue)}><Zap size={18} /></div><span className="text-[13px] text-bp-muted">Sof o'zgarish</span></div>
                  <div className={`text-[22px] font-bold tracking-[-0.02em] tabular-nums ${(analytics.summary?.netChange || 0) >= 0 ? "text-bp-ok" : "text-bp-bad"}`}>{(analytics.summary?.netChange || 0) >= 0 ? "+" : ""}<CountUp end={analytics.summary?.netChange || 0} separator="," duration={1} /> <span className="text-[13px] font-medium tracking-normal">so'm</span></div>
                  <div className="text-xs text-bp-faint">{analytics.summary?.totalCount || 0} ta tranzaksiya</div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className={cx(CARD, CARD_PAD, "flex flex-col gap-3.5")}>
                  <h3 className="m-0 flex items-center gap-2 text-sm font-bold tracking-[-0.02em] text-bp-text"><TrendingUp size={16} className="text-bp-ok" />Musbatga tortuvchi manbalar</h3>
                  {analytics.positiveImpact?.length ? analytics.positiveImpact.map((item: any, idx: number) => (
                    <div key={idx} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-3 text-[13px]"><span className="text-bp-muted">{financialSourceLabels[item.source_type] || item.source_type}</span><div className="flex items-center gap-2.5"><span className="whitespace-nowrap font-bold tabular-nums text-bp-ok">+{formatNumber(item.total_amount)} so'm</span><span className="w-12 text-right text-xs tabular-nums text-bp-faint">{item.percentage}%</span></div></div>
                      <div className="h-2 w-full rounded-full bg-bp-sub"><div className="h-2 rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${item.percentage}%` }} /></div>
                    </div>
                  )) : <p className="m-0 text-sm text-bp-faint">Ma'lumot yo'q</p>}
                </div>
                <div className={cx(CARD, CARD_PAD, "flex flex-col gap-3.5")}>
                  <h3 className="m-0 flex items-center gap-2 text-sm font-bold tracking-[-0.02em] text-bp-text"><TrendingDown size={16} className="text-bp-bad" />Manfiyga tortuvchi manbalar</h3>
                  {analytics.negativeImpact?.length ? analytics.negativeImpact.map((item: any, idx: number) => (
                    <div key={idx} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-3 text-[13px]"><span className="text-bp-muted">{financialSourceLabels[item.source_type] || item.source_type}</span><div className="flex items-center gap-2.5"><span className="whitespace-nowrap font-bold tabular-nums text-bp-bad">-{formatNumber(item.total_amount)} so'm</span><span className="w-12 text-right text-xs tabular-nums text-bp-faint">{item.percentage}%</span></div></div>
                      <div className="h-2 w-full rounded-full bg-bp-sub"><div className="h-2 rounded-full bg-red-500 transition-all duration-500" style={{ width: `${item.percentage}%` }} /></div>
                    </div>
                  )) : <p className="m-0 text-sm text-bp-faint">Ma'lumot yo'q</p>}
                </div>
              </div>

              {/* Qo'lda chiqimlar kategoriya bo'yicha (server flagi yoqiq bo'lsa keladi) */}
              {Array.isArray(analytics.expenseByCategory) && (
                <div className={cx(CARD, "overflow-hidden")}>
                  <div className={CARD_HEAD}>
                    <h3 className="m-0 flex items-center gap-2 text-sm font-bold tracking-[-0.02em] text-bp-text">
                      <Receipt size={16} className="shrink-0 text-bp-bad" />
                      Qo'lda chiqimlar kategoriya bo'yicha
                    </h3>
                    {analytics.expenseByCategory.length > 0 && (
                      <span className="text-xs tabular-nums text-bp-faint">
                        Jami -{formatNumber((analytics.expenseByCategory as ExpenseByCategory[]).reduce((sum, c) => sum + Number(c.total_amount || 0), 0))} so'm
                      </span>
                    )}
                  </div>
                  {analytics.expenseByCategory.length === 0 ? (
                    <div className="py-10 text-center text-sm text-bp-faint">Bu davrda qo'lda chiqim yo'q</div>
                  ) : (
                    <div className="flex flex-col">
                      {(analytics.expenseByCategory as ExpenseByCategory[]).map((c) => (
                        <button
                          key={c.category_id ?? EXPENSE_CATEGORY_NONE}
                          onClick={() => {
                            pickExpenseCategory(c.category_id ?? EXPENSE_CATEGORY_NONE);
                            setActiveTab("history");
                          }}
                          title="Shu kategoriyadagi chiqimlarni Tarixda ko'rish"
                          className="flex w-full cursor-pointer flex-col gap-1.5 border-t border-bp-border px-3.5 py-3 text-left transition-colors first:border-t-0 hover:bg-bp-row-hover md:px-5"
                        >
                          <div className="flex items-center justify-between gap-3 text-[13px]">
                            <span className={cx("min-w-0 truncate font-semibold", c.category_id ? "text-bp-text" : "italic text-bp-muted")}>
                              {c.name}
                              <span className="ml-1.5 font-normal text-bp-faint tabular-nums">· {c.transaction_count} ta</span>
                            </span>
                            <div className="flex shrink-0 items-center gap-2.5">
                              <span className="whitespace-nowrap font-bold tabular-nums text-bp-bad">-{formatNumber(c.total_amount)} so'm</span>
                              <span className="w-12 text-right text-xs tabular-nums text-bp-faint">{c.percentage}%</span>
                            </div>
                          </div>
                          <div className="h-2 w-full rounded-full bg-bp-sub">
                            <div className={cx("h-2 rounded-full transition-all duration-500", c.category_id ? "bg-red-500" : "bg-bp-faint")} style={{ width: `${c.percentage}%` }} />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className={cx(CARD, "overflow-hidden")}>
                <div className={CARD_HEAD}>
                  <h3 className="m-0 flex items-center gap-2 text-sm font-bold tracking-[-0.02em] text-bp-text">
                    <Zap size={16} className="shrink-0 text-bp-warn" />
                    Eng katta ta'sir ko'rsatgan tranzaksiyalar
                  </h3>
                  {topImpacts?.pagination?.total > 0 && (
                    <span className="text-xs tabular-nums text-bp-faint">
                      {topImpacts.pagination.total} ta jami
                    </span>
                  )}
                </div>
                {topImpactsLoading ? (
                  <div className="flex flex-col gap-3 p-3.5 md:p-5">
                    {[...Array(5)].map((_, i) => (
                      <SkeletonBox key={i} className="h-12 w-full" />
                    ))}
                  </div>
                ) : !topImpacts?.items?.length ? (
                  <div className="py-10 text-center text-sm text-bp-faint">
                    Ma'lumot topilmadi
                  </div>
                ) : (
                  <>
                    {topImpacts.items.map((item: any, idx: number) => {
                      const amt = Number(item.amount);
                      const pos = amt >= 0;
                      const rank =
                        (topImpacts.pagination.page - 1) * topImpacts.pagination.limit + idx + 1;
                      return (
                        <button
                          key={item.id}
                          onClick={() => setSelectedItem(item)}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 border-t border-bp-border px-3.5 py-3 text-left text-bp-text transition-colors first-of-type:border-t-0 hover:bg-bp-row-hover md:px-5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="w-8 shrink-0 text-xs font-bold tabular-nums text-bp-faint">
                              #{rank}
                            </span>
                            <div
                              className={`flex size-[30px] shrink-0 items-center justify-center rounded-full ${
                                pos ? "bg-bp-ok-soft text-bp-ok" : "bg-bp-bad-soft text-bp-bad"
                              }`}
                            >
                              {pos ? (
                                <ArrowUpRight size={14} />
                              ) : (
                                <ArrowDownLeft size={14} />
                              )}
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex h-[22px] items-center whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold ${
                                    financialSourceColors[item.source_type] || "bg-bp-sub text-bp-muted"
                                  }`}
                                >
                                  {financialSourceLabels[item.source_type] || item.source_type}
                                </span>
                                {item.related_user && (
                                  <span className="truncate text-xs text-bp-faint">
                                    {item.related_user.name}
                                  </span>
                                )}
                                {expenseCategoryText(item) && (
                                  <span className="truncate text-xs font-semibold text-bp-muted">
                                    {expenseCategoryText(item)}
                                  </span>
                                )}
                              </div>
                              <span className="block text-xs tabular-nums text-bp-faint">
                                {formatDate(item.created_at)}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`ml-2 shrink-0 whitespace-nowrap text-sm font-bold tabular-nums ${
                              pos ? "text-bp-ok" : "text-bp-bad"
                            }`}
                          >
                            {pos ? "+" : ""}
                            {formatNumber(item.amount)} so'm
                          </span>
                        </button>
                      );
                    })}
                    {topImpacts.pagination.totalPages > 1 && (
                      <div className="flex justify-center border-t border-bp-border px-3.5 py-3 md:px-5">
                        <Pagination
                          className={PAGINATION_CLS}
                          current={topImpacts.pagination.page}
                          total={topImpacts.pagination.total}
                          pageSize={topImpacts.pagination.limit}
                          onChange={(p) => setTopImpactPage(p)}
                          showSizeChanger={false}
                          size="small"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ========== AI HISOBOT TAB ========== */}
      {activeTab === "aiReport" && (
        <div>
          <AiExpenseReport />
        </div>
      )}

      {/* ========== AI XARAJAT (dashboard) TAB ========== */}
      {activeTab === "aiUsage" && (
        <div>
          <AiDashboard />
        </div>
      )}

      {/* Pastki-chap suzuvchi AI yordamchi (butun moliyaviy balans sahifasida) */}
      <AiFinanceChat />
    </div>
  );
};

export default FinancialHistory;
