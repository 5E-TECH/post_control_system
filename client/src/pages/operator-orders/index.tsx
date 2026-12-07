import { memo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "../../shared/api/hooks/useRegister";
import { useOrder } from "../../shared/api/hooks/useOrder";
import { useApiNotification } from "../../shared/hooks/useApiNotification";
import ConfirmPopup from "../../shared/components/confirmPopup";
import { Pagination, type PaginationProps } from "antd";
import { useParamsHook } from "../../shared/hooks/useParams";
import { buildAdminPath } from "../../shared/const";
import ReplacementBadge from "../../shared/components/replacement-badge";
import {
  ShoppingBag,
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  Phone,
  MapPin,
  User,
  Calendar,
  ChevronRight,
  Truck,
  Home,
  Edit,
  Trash2,
  Filter,
  Wallet,
  TrendingDown,
  UserCheck,
  Check,
  X,
  Inbox,
} from "../../shared/ui/icons";
import {
  returnStageDisplay,
  type ReturnStageSource,
} from "../../shared/lib/returnStage";
import { useTranslation } from "react-i18next";
import {
  EmptyState,
  IconTile,
  PageHeader,
  StatCard,
  TABLE,
  TONE_SOFT,
  cx,
  type Tone,
} from "../../shared/ui/bp";

const fmt = (val: number) =>
  new Intl.NumberFormat("uz-UZ").format(val || 0);

const fmtDate = (ts: string | number) => {
  if (!ts) return "—";
  const date = new Date(Number(ts));
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}.${month} ${hours}:${minutes}`;
};

const formatPhone = (phone: string) => {
  if (!phone) return "";
  return phone
    .replace(/\D/g, "")
    .replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, "+$1 $2 $3 $4 $5");
};

// Holat ranglari — dizayn tizimidagi yagona holat jadvali (Okean):
// «Sotilgan» indigo (violet), «Bekor (yuborilgan)» rose.
const statusConfig: Record<string, { tone: Tone; label: string }> = {
  created: { tone: "blue", label: "Yaratilgan" },
  new: { tone: "sky", label: "Yangi" },
  received: { tone: "green", label: "Qabul qilingan" },
  "on the road": { tone: "amber", label: "Yo'lda" },
  waiting: { tone: "orange", label: "Kutilmoqda" },
  sold: { tone: "violet", label: "Sotilgan" },
  cancelled: { tone: "red", label: "Bekor qilingan" },
  paid: { tone: "emerald", label: "To'langan" },
  partly_paid: { tone: "teal", label: "Qisman to'langan" },
  "cancelled (sent)": { tone: "rose", label: "Bekor (yuborilgan)" },
  closed: { tone: "zinc", label: "Yopilgan" },
};

/** Holat yorlig'i (jadvalda va kartada bir xil, 24 px). */
const STATUS_PILL =
  "inline-flex h-6 items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold";

/**
 * Kompyuter jadvali (dizayn «OperatorMyOrders»): 9 ustun 960 px ga
 * sig'ishi uchun gorizontal oraliq 9 px. Qator 56 px — amallar ustunidagi
 * 4 ta tugma bitta qatorda turadi, hamma qatorlar bir xil balandlikda.
 */
const TH = "h-10 px-[9px] font-semibold whitespace-nowrap";
const TD = "h-14 px-[9px] py-3";

/** Jadvaldagi 32 px ikonka tugmalari (nomi `title` dan). */
const ICON_BTN =
  "bp-focus flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-bp-seg transition-colors disabled:cursor-not-allowed";

/** Statistika kartasi: telefon/planshetda ixchamroq (14 px oraliq, 22 px raqam). */
const STAT_CARD = "max-lg:gap-2 max-lg:p-3.5 max-lg:[&>span:last-child]:text-[22px]";

/** «Qabul qilish» — yashil (dizayndagi okBtn); o'chiqda kulrang. */
const ACCEPT_BG =
  "bg-gradient-to-br from-emerald-500 to-green-600 text-white hover:shadow-bp-hover disabled:bg-none disabled:bg-bp-dis-bg disabled:text-bp-dis-fg disabled:shadow-none";

const StatusBadge = ({
  status,
  order,
}: {
  status: string;
  order?: ReturnStageSource;
}) => {
  const { t: st } = useTranslation("status");
  // Bekor-qaytarish zanjirida XOM status yarim haqiqat («Bekor (yuborilgan)»
  // = yo'lda), shuning uchun bosqich yorlig'i ko'rsatiladi.
  const stage = returnStageDisplay(order ?? { status });
  if (stage) {
    return (
      <span
        title={st(stage.titleKey)}
        className={cx(STATUS_PILL, stage.tone)}
      >
        {st(stage.labelKey)}
      </span>
    );
  }
  const config = statusConfig[status] || statusConfig.new;
  return (
    <span className={cx(STATUS_PILL, TONE_SOFT[config.tone])}>
      {config.label}
    </span>
  );
};

const statusFilters = [
  { value: "", label: "Barchasi" },
  { value: "created", label: "Yaratilgan" },
  { value: "new", label: "Yangi" },
  { value: "received", label: "Qabul qilingan" },
  { value: "on the road", label: "Yo'lda" },
  { value: "waiting", label: "Kutilmoqda" },
  { value: "sold", label: "Sotildi" },
  { value: "paid", label: "To'langan" },
  { value: "cancelled", label: "Bekor qilingan" },
];

const canEditOrder = (status: string) => status === "created" || status === "new";

// Mobile Order Card
/**
 * BIRIKTIRISH BELGISI VA TUGMALARI.
 *
 * ⚠️ Matn ataylab «Biriktirishni qabul qilish» — guruh-tasdiqlash
 * (✅/❌ CREATED→NEW) bilan chalkashmasligi uchun. Bu tugma buyurtma
 * STATUSINI o'zgartirmaydi.
 *
 * ⚠️ `stopPropagation` SHART — qator/karta bosilganda detal sahifasiga
 * o'tadi, tugma esa unga tushib ketmasligi kerak.
 */
interface IAssignment {
  assigned_by_name: string | null;
  assigned_at: number | null;
  accepted_at: number | null;
  is_self_created: boolean;
  needs_acceptance: boolean;
  can_reject: boolean;
}

const AssignmentActions = ({
  assignment,
  onAccept,
  onReject,
  busy,
}: {
  assignment?: IAssignment | null;
  onAccept: () => void;
  onReject: () => void;
  busy: boolean;
}) => {
  if (!assignment?.needs_acceptance) return null;
  return (
    <div className={cx("flex flex-col gap-2.5 rounded-bp-in border border-current p-3", TONE_SOFT.violet)}>
      <p className="m-0 text-[13px]">
        {assignment.assigned_by_name
          ? `Sizga biriktirildi — ${assignment.assigned_by_name}`
          : "Sizga biriktirildi"}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            onAccept();
          }}
          className={cx(
            "bp-focus flex h-11 flex-[1_1_120px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-ctl px-4 text-sm font-semibold transition disabled:cursor-not-allowed",
            ACCEPT_BG,
          )}
        >
          <Check className="size-4 shrink-0" />
          Qabul qilish
        </button>
        {assignment.can_reject && (
          <button
            disabled={busy}
            onClick={(e) => {
              e.stopPropagation();
              onReject();
            }}
            className="bp-focus flex h-11 flex-[1_1_120px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-ctl border border-bp-line bg-bp-card px-4 text-sm font-semibold text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip disabled:cursor-not-allowed disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg"
          >
            <X className="size-4 shrink-0" />
            Rad etish
          </button>
        )}
      </div>
    </div>
  );
};

const OrderCard = ({
  item,
  index,
  onClick,
  onEdit,
  onDelete,
  showEarnings,
  onAccept,
  onReject,
  busy,
}: {
  item: any;
  index: number;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
  showEarnings: boolean;
  onAccept: () => void;
  onReject: () => void;
  busy: boolean;
}) => (
  <div
    onClick={onClick}
    className="flex min-w-0 cursor-pointer flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-3.5 text-bp-text shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover active:scale-[0.99]"
  >
    {/* Header: Status + Index + Actions */}
    <div className="flex min-h-11 items-center justify-between gap-2 md:min-h-10">
      <div className="flex min-w-0 items-center gap-2">
        <StatusBadge status={item?.status} order={item} />
        <span className="text-xs text-bp-faint tabular-nums">#{index + 1}</span>
      </div>
      {canEditOrder(item?.status) && (
        <div className="flex items-center gap-1.5">
          <button
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            title="Tahrirlash"
            aria-label="Tahrirlash"
            className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-brand-soft text-bp-brand-ink transition-colors hover:bg-bp-brand-press md:size-10"
          >
            <Edit className="size-[17px]" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            title="O'chirish"
            aria-label="O'chirish"
            className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-bad-soft text-bp-bad transition-colors hover:bg-bp-danger-soft-hover md:size-10"
          >
            <Trash2 className="size-[17px]" />
          </button>
        </div>
      )}
    </div>

    {/* Customer info */}
    <div className="flex min-w-0 items-center gap-3">
      <IconTile icon={<User />} />
      <div className="flex-1 min-w-0">
        <h3 className="m-0 truncate text-[15px] font-bold text-bp-text">
          {item?.customer?.name || "Noma'lum"}
        </h3>
        <ReplacementBadge order={item} className="my-0.5" />
        <span className="inline-flex items-center gap-1.5 text-[13px] text-bp-muted tabular-nums">
          <Phone className="size-3.5 shrink-0 text-bp-ok" />
          {formatPhone(item?.customer?.phone_number)}
        </span>
      </div>
    </div>

    {/* Info Row */}
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-bp-muted">
      <div className="flex items-center gap-1.5">
        <MapPin className="size-3.5 shrink-0 text-bp-faint" />
        <span>
          {item?.district?.name || item?.customer?.district?.name || "-"}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <Calendar className="size-3.5 shrink-0 text-bp-faint" />
        <span className="tabular-nums">
          {fmtDate(item?.created_at)}
        </span>
      </div>
    </div>

    {/* Footer: Price + Earning + Delivery + Arrow */}
    <div className="flex items-center justify-between gap-2.5 border-t border-bp-border pt-3">
      <div className="flex min-w-0 flex-wrap items-end gap-x-4 gap-y-2">
        <div className="flex flex-col gap-0.5">
          <p className="m-0 text-xs text-bp-muted">Narxi</p>
          <p className="m-0 whitespace-nowrap text-[15px] font-bold text-bp-text tabular-nums">
            {fmt(item?.total_price)}{" "}
            <span className="text-xs font-medium text-bp-muted">so'm</span>
          </p>
        </div>

        {/* Earning */}
        {showEarnings && item?.earning && (
          <div className="flex flex-col gap-0.5">
            <p className="m-0 text-xs text-bp-muted">Daromad</p>
            {item.is_cancelled ? (
              <p className="m-0 inline-flex items-center gap-1 text-sm font-semibold text-bp-bad tabular-nums">
                <TrendingDown className="size-3.5 shrink-0" />
                <span className="line-through">{fmt(item.earning.amount)}</span>
              </p>
            ) : (
              <p className="m-0 inline-flex items-center gap-1 text-sm font-semibold text-bp-ok tabular-nums">
                <Wallet className="size-3.5 shrink-0" />+{fmt(item.earning.amount)}
              </p>
            )}
          </div>
        )}

        {/* Delivery type */}
        <div className="flex h-7 items-center gap-1.5 rounded-bp-seg bg-bp-sub px-2.5">
          {item?.where_deliver === "address" ? (
            <Home className="size-3.5 shrink-0 text-orange-600 dark:text-orange-300" />
          ) : (
            <Truck className="size-3.5 shrink-0 text-blue-600 dark:text-blue-300" />
          )}
          <span className="whitespace-nowrap text-xs font-medium text-bp-muted">
            {item?.where_deliver === "address" ? "Uyga" : "Markaz"}
          </span>
        </div>
      </div>

      <ChevronRight className="size-5 shrink-0 text-bp-faint" />
    </div>

    <AssignmentActions
      assignment={item?.assignment}
      onAccept={onAccept}
      onReject={onReject}
      busy={busy}
    />
  </div>
);

// Loading Skeletons
const MobileCardSkeleton = () => (
  <div className="flex animate-pulse flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card">
    <div className="flex items-center justify-between">
      <div className="h-[26px] w-[72px] rounded-bp-pill bg-bp-skel" />
      <div className="h-3.5 w-7 rounded-md bg-bp-skel" />
    </div>
    <div className="flex items-center gap-3">
      <div className="size-10 shrink-0 rounded-[10px] bg-bp-skel" />
      <div className="flex flex-1 flex-col gap-2">
        <div className="h-4 w-[55%] rounded-md bg-bp-skel" />
        <div className="h-[13px] w-[70%] rounded-md bg-bp-skel" />
      </div>
    </div>
    <div className="flex items-center justify-between border-t border-bp-border pt-3">
      <div className="h-8 w-24 rounded-bp-seg bg-bp-skel" />
      <div className="size-5 rounded-md bg-bp-skel" />
    </div>
  </div>
);

const TableRowSkeleton = () => (
  <tr className="animate-pulse border-t border-bp-border">
    {[...Array(8)].map((_, i) => (
      <td key={i} className={TD}>
        <div className="h-3.5 w-full rounded-md bg-bp-skel" />
      </td>
    ))}
  </tr>
);

const OperatorOrders = () => {
  const navigate = useNavigate();
  const { getMyOrders, acceptMyOrder, rejectMyOrder } = useUser();
  const { deleteOrders } = useOrder();
  const { handleApiError, handleSuccess } = useApiNotification();

  const { getParam, setParam, removeParam } = useParamsHook();
  const limit = Number(getParam("limit") || 20);
  const [page, setPage] = useState<number>(Number(getParam("page") || 1));
  const [statusFilter, setStatusFilter] = useState("");
  /**
   * «Qabul kutilmoqda» filtri — boshqa odam biriktirgan, operator hali
   * tan olmagan buyurtmalar. Status filtridan ALOHIDA: bu buyurtma
   * holati emas, biriktirish holati.
   */
  const [assignmentFilter, setAssignmentFilter] = useState<
    "pending" | undefined
  >(undefined);
  const [deleteId, setDeleteId] = useState("");
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const { data, isLoading } = getMyOrders(
    {
      page,
      limit,
      status: statusFilter || undefined,
      assignment: assignmentFilter,
    },
    true,
  );

  const result = data?.data;
  const orders = result?.orders || [];
  const stats = result?.stats;
  const pagination = result?.pagination;
  const showEarnings = result?.show_earnings;
  const total = pagination?.total || 0;

  /**
   * ⚠️ Xato xabari SERVERDAN olinadi — u sababni aniq aytadi
   * («allaqachon qabul qilgansiz», «sizga biriktirilmagan» ...).
   * Umumiy «xatolik» matni operatorni chalg'itardi.
   */
  const handleAccept = (id: string) => {
    acceptMyOrder.mutate(id, {
      onSuccess: (res: { message?: string }) =>
        handleSuccess(res?.message || "Buyurtma qabul qilindi"),
      onError: (e: unknown) => handleApiError(e, "Qabul qilib bo'lmadi"),
    });
  };

  const handleReject = (id: string) => {
    rejectMyOrder.mutate(id, {
      onSuccess: (res: { message?: string }) =>
        handleSuccess(res?.message || "Biriktirish rad etildi"),
      onError: (e: unknown) => handleApiError(e, "Rad etib bo'lmadi"),
    });
  };

  const assignmentBusy = acceptMyOrder.isPending || rejectMyOrder.isPending;

  const onChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    setPage(newPage);
    newPage === 1 ? removeParam("page") : setParam("page", newPage);
    if (newLimit !== limit) setParam("limit", newLimit);
  };

  const handleDelete = (id: string) => {
    deleteOrders.mutate(id, {
      onSuccess: () => handleSuccess("Buyurtma muvaffaqiyatli o'chirildi"),
      onError: (err: any) => handleApiError(err, "Buyurtmani o'chirishda xatolik"),
    });
  };

  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* Header */}
      <PageHeader
        icon={<ShoppingBag />}
        title="Mening buyurtmalarim"
        subtitle="Siz yaratgan va sizga biriktirilgan buyurtmalar"
      />

      {/* Stats Cards — telefonda 2 ustun, planshet/kompyuterda bir qatorda */}
      {stats && (
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] lg:grid-cols-[repeat(auto-fit,minmax(180px,1fr))] lg:gap-4">
          <StatCard icon={<Package />} tone="blue" label="Jami" value={stats.total} className={STAT_CARD} />
          <StatCard icon={<CheckCircle2 />} tone="green" label="Sotilgan" value={stats.sold} className={STAT_CARD} />
          <StatCard icon={<XCircle />} tone="red" label="Bekor" value={stats.cancelled} className={STAT_CARD} />
          <StatCard icon={<Clock />} tone="amber" label="Kutilmoqda" value={stats.pending} className={STAT_CARD} />
          {/*
            Biriktirilgan, lekin hali tan olinmagan buyurtmalar. Karta
            FAQAT ular bo'lganda ko'rinadi — aks holda ekranda doim nol
            turgan ortiqcha karta bo'lardi.
          */}
          {stats.pending_acceptance > 0 && (
            <button
              onClick={() => {
                setAssignmentFilter(
                  assignmentFilter === "pending" ? undefined : "pending",
                );
                setPage(1);
              }}
              aria-pressed={assignmentFilter === "pending"}
              className={cx(
                "bp-focus flex cursor-pointer flex-col gap-3 rounded-bp-card border bg-bp-card p-[18px] text-left text-bp-text transition-[border-color,box-shadow] max-lg:gap-2 max-lg:p-3.5 max-md:col-span-full",
                assignmentFilter === "pending"
                  ? "border-bp-focus shadow-bp-ring"
                  : "border-bp-border shadow-bp-card hover:border-bp-line-hover hover:shadow-bp-hover",
              )}
            >
              <IconTile icon={<UserCheck />} tone="violet" />
              <span className="text-[13px] text-bp-muted">
                Sizga biriktirilgan
              </span>
              <span className="text-2xl font-bold tracking-[-0.02em] text-bp-text tabular-nums max-lg:text-[22px]">
                {stats.pending_acceptance}
              </span>
            </button>
          )}
        </div>
      )}

      {assignmentFilter === "pending" && (
        <div className={cx("flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-bp-in border border-current px-3.5 py-3 lg:p-3", TONE_SOFT.violet)}>
          <p className="m-0 flex-[1_1_220px] text-sm">
            Faqat sizga biriktirilgan va hali qabul qilinmagan buyurtmalar
          </p>
          <button
            onClick={() => {
              setAssignmentFilter(undefined);
              setPage(1);
            }}
            className="bp-focus h-11 cursor-pointer text-[13px] font-semibold text-current underline lg:h-auto"
          >
            Filtrni olib tashlash
          </button>
        </div>
      )}

      {/*
        Kompyuterda (≥ 1024) filtrlar, jadval va sahifalash bitta kartada;
        planshet/telefonda filtrlar va kartalar alohida turadi.
      */}
      <div className="flex flex-col gap-3 lg:gap-0 lg:overflow-hidden lg:rounded-bp-card lg:border lg:border-bp-border lg:bg-bp-card lg:shadow-bp-card">
      {/* Status Filter */}
      <div
        role="group"
        aria-label="Holat bo'yicha saralash"
        className="flex flex-wrap items-center gap-2 lg:gap-1.5 lg:border-b lg:border-bp-border lg:px-5 lg:py-4"
      >
        <Filter className="size-4 shrink-0 text-bp-faint lg:mr-1" />
        {statusFilters.map((f) => (
          <button
            key={f.value}
            onClick={() => {
              setStatusFilter(f.value);
              setPage(1);
            }}
            aria-pressed={statusFilter === f.value}
            className={cx(
              "bp-focus h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-bp-pill border px-3.5 text-[13px] font-semibold transition-colors lg:h-8 lg:px-3",
              statusFilter === f.value
                ? "border-bp-focus bg-bp-brand-soft text-bp-brand-ink"
                : "border-transparent bg-bp-sub text-bp-muted hover:text-bp-text",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Mobile View - Card Layout (planshetda 2 ustun) */}
      <div className="block lg:hidden">
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
          {isLoading ? (
            [...Array(5)].map((_, i) => <MobileCardSkeleton key={i} />)
          ) : orders.length === 0 ? (
            <div className="rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card md:col-span-2">
              <EmptyState icon={<Inbox />} title="Buyurtmalar topilmadi" className="px-5! py-10!" />
            </div>
          ) : (
            orders.map((item: any, index: number) => (
              <OrderCard
                key={item.id}
                item={item}
                index={(page - 1) * limit + index}
                onClick={() => navigate(buildAdminPath(`orders/order-detail/${item.id}`))}
                onEdit={() => navigate(buildAdminPath(`orders/order-detail/${item.id}`))}
                onDelete={() => {
                  setDeleteId(item.id);
                  setIsConfirmOpen(true);
                }}
                showEarnings={showEarnings}
                onAccept={() => handleAccept(item.id)}
                onReject={() => handleReject(item.id)}
                busy={assignmentBusy}
              />
            ))
          )}
        </div>
      </div>

      {/* Desktop View - Table Layout */}
      <div className="hidden lg:block">
        <div className={TABLE.wrap}>
          <table className={cx(TABLE.table, "min-w-[960px]")}>
            <thead>
              <tr className={TABLE.headRow}>
                <th className={cx(TH, "w-10")}>#</th>
                <th className={cx(TH, "min-w-[180px]")}>Mijoz</th>
                <th className={TH}>Telefon</th>
                <th className={cx(TH, "min-w-[100px]")}>Tuman</th>
                <th className={TH}>Holat</th>
                <th className={cx(TH, "text-right")}>Narxi</th>
                {showEarnings && (
                  <th className={cx(TH, "text-right")}>Daromad</th>
                )}
                <th className={TH}>Sana</th>
                <th className={cx(TH, "w-[146px] text-right")}>Amallar</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                [...Array(10)].map((_, i) => <TableRowSkeleton key={i} />)
              ) : orders.length === 0 ? (
                <tr className="border-t border-bp-border">
                  <td colSpan={showEarnings ? 9 : 8} className="p-0">
                    <EmptyState icon={<Inbox />} title="Buyurtmalar topilmadi" className="py-12!" />
                  </td>
                </tr>
              ) : (
                orders.map((item: any, index: number) => (
                  <tr
                    key={item.id}
                    onClick={() => navigate(buildAdminPath(`orders/order-detail/${item.id}`))}
                    className={cx(TABLE.row, "cursor-pointer group")}
                  >
                    <td className={cx(TD, "text-bp-faint tabular-nums")}>
                      {(page - 1) * limit + index + 1}
                    </td>
                    <td className={cx(TD, "max-w-[250px]")}>
                      <div className="flex items-center gap-2.5">
                        <IconTile icon={<User />} size="sm" />
                        <span className="truncate font-semibold text-bp-text" title={item?.customer?.name}>
                          {item?.customer?.name || "Noma'lum"}
                        </span>
                      </div>
                    </td>
                    <td className={cx(TD, "whitespace-nowrap text-bp-muted tabular-nums")}>
                      {formatPhone(item?.customer?.phone_number)}
                    </td>
                    <td className={cx(TD, "text-bp-text")}>
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                        <span className="truncate">
                          {item?.district?.name || item?.customer?.district?.name || "-"}
                        </span>
                      </div>
                    </td>
                    <td className={TD}>
                      <StatusBadge status={item?.status} order={item} />
                    </td>
                    <td className={cx(TD, TABLE.num)}>
                      <span className="font-semibold text-bp-text">
                        {fmt(item?.total_price)}
                      </span>
                      <span className="ml-1 text-xs font-medium text-bp-muted">so'm</span>
                    </td>
                    {showEarnings && (
                      <td className={cx(TD, TABLE.num)}>
                        {item?.earning ? (
                          item.is_cancelled ? (
                            <span className="inline-flex items-center justify-end gap-1 text-[13px] font-semibold text-bp-bad">
                              <TrendingDown className="size-3.5 shrink-0" />
                              <span className="line-through">{fmt(item.earning.amount)}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-end gap-1 text-[13px] font-semibold text-bp-ok">
                              <Wallet className="size-3.5 shrink-0" />+{fmt(item.earning.amount)}
                            </span>
                          )
                        ) : (
                          <span className="text-bp-faint">—</span>
                        )}
                      </td>
                    )}
                    <td className={cx(TD, "whitespace-nowrap text-bp-muted tabular-nums")}>
                      {fmtDate(item?.created_at)}
                    </td>
                    <td className={cx(TD, "w-[146px] whitespace-nowrap py-2 text-right")}>
                      {/*
                        Biriktirish tugmalari tahrirlash/o'chirishdan OLDIN —
                        operator uchun birinchi navbatdagi amal shu.
                        Jadvalda joy kam, shuning uchun ixcham ikonkalar
                        (`title` bilan); mobil kartada to'liq matnli
                        tugmalar ko'rinadi.

                        Okean: 4 ta tugma (✓ ✕ ✎ 🗑) BITTA qatorda, o'ngga
                        tekis, 32 px, 6 px oraliq. Har guruh 70 px (2 tugma)
                        joy oladi — tugmasi yo'q qatorda ham ustunlar bir
                        chiziqda, hamma qatorlar bir xil balandlikda.
                      */}
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {item?.assignment?.needs_acceptance && (
                        <div className="flex w-[70px] shrink-0 items-center gap-1.5">
                          <button
                            disabled={assignmentBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAccept(item.id);
                            }}
                            className={cx(ICON_BTN, ACCEPT_BG)}
                            title={
                              item.assignment.assigned_by_name
                                ? `Biriktirishni qabul qilish — ${item.assignment.assigned_by_name}`
                                : 'Biriktirishni qabul qilish'
                            }
                          >
                            <Check className="size-4" />
                          </button>
                          {item.assignment.can_reject && (
                            <button
                              disabled={assignmentBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleReject(item.id);
                              }}
                              className={cx(
                                ICON_BTN,
                                "border border-bp-line bg-bp-card text-bp-faint hover:border-bp-danger-line hover:text-bp-danger disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg",
                              )}
                              title="Biriktirishni rad etish"
                            >
                              <X className="size-4" />
                            </button>
                          )}
                        </div>
                      )}
                      {canEditOrder(item?.status) ? (
                        <div className="flex w-[70px] shrink-0 items-center gap-1.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(buildAdminPath(`orders/order-detail/${item.id}`));
                            }}
                            className={cx(ICON_BTN, "bg-bp-brand-soft text-bp-brand-ink hover:bg-bp-brand-press")}
                            title="Tahrirlash"
                          >
                            <Edit className="size-[15px]" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteId(item.id);
                              setIsConfirmOpen(true);
                            }}
                            className={cx(ICON_BTN, "bg-bp-bad-soft text-bp-bad hover:bg-bp-danger-soft-hover")}
                            title="O'chirish"
                          >
                            <Trash2 className="size-[15px]" />
                          </button>
                        </div>
                      ) : (
                        <span className="w-[70px] shrink-0 text-center text-xs text-bp-faint">—</span>
                      )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {total > 0 && (
        <div className="flex justify-center pt-2 lg:border-t lg:border-bp-border lg:py-3.5">
          <Pagination
            showSizeChanger
            current={page}
            total={total}
            pageSize={limit}
            onChange={onChange}
            className="tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center"
          />
        </div>
      )}
      </div>

      <ConfirmPopup
        isShow={isConfirmOpen}
        title="Buyurtmani o'chirishni tasdiqlaysizmi?"
        description="O'chirilgandan so'ng uni qaytarib bo'lmaydi."
        confirmText="Ha, o'chirish"
        cancelText="Bekor qilish"
        onConfirm={() => {
          if (deleteId) handleDelete(deleteId);
          setIsConfirmOpen(false);
          setDeleteId("");
        }}
        onCancel={() => {
          setIsConfirmOpen(false);
          setDeleteId("");
        }}
      />
    </div>
  );
};

export default memo(OperatorOrders);
