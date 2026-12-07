import { memo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import {
  ArrowLeft,
  BarChart2,
  ShoppingBag,
  CheckCircle,
  XCircle,
  Clock,
  TrendingUp,
  User,
  Phone,
  Loader2,
  CalendarDays,
  Wallet,
  CreditCard,
  History,
  Plus,
  X,
} from "../../../../shared/ui/icons";
import { returnStageDisplay } from "../../../../shared/lib/returnStage";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  EmptyState,
  FIELD,
  IconTile,
  TONE_SOFT,
  cx,
} from "../../../../shared/ui/bp";

/**
 * «Okean» (dizayn «MkOperatorStats»): balans kartalari kompyuter/planshetda
 * 3 ustun (belgi tepada, markazda), telefonda bitta qator — belgi, nom, summa.
 */
const BAL_CARD =
  "grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-bp-card px-3.5 py-3 md:flex md:flex-col md:items-center md:gap-1 md:p-4 md:text-center";
/** Kartalar sarlavhasi (To'lov tarixi, So'nggi buyurtmalar). */
const LIST_HEAD = "border-b border-bp-border px-5 py-3.5 max-md:px-3.5";

// Okean'da binafsha yo'q: «Qabul qilindi» ko'k, «Yo'lda» brend rangida.
const statusColors: Record<string, string> = {
  sold: "bg-green-500",
  paid: "bg-green-500",
  partly_paid: "bg-emerald-400",
  closed: "bg-teal-500",
  cancelled: "bg-red-500",
  "cancelled (sent)": "bg-red-400",
  new: "bg-blue-500",
  received: "bg-blue-500",
  "on the road": "bg-bp-brand",
  waiting: "bg-amber-500",
  created: "bg-gray-400",
};

const statusLabels: Record<string, string> = {
  sold: "Sotildi",
  paid: "To'landi",
  partly_paid: "Qisman to'landi",
  closed: "Yopildi",
  cancelled: "Bekor qilindi",
  "cancelled (sent)": "Bekor (yuborilgan)",
  new: "Yangi",
  received: "Qabul qilindi",
  "on the road": "Yo'lda",
  waiting: "Kutilmoqda",
  created: "Yaratildi",
};

const fmt = (val: number) =>
  Number(val || 0)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " so'm";

const fmtDate = (ts: string | number) => {
  if (!ts) return "—";
  return new Date(Number(ts)).toLocaleDateString("uz-UZ", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const StatCard = ({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  color: string;
}) => (
  <div className={`flex flex-col gap-1.5 rounded-bp-card p-4 ${color}`}>
    <div className="opacity-85 [&_svg]:size-[18px]">{icon}</div>
    <p className="m-0 text-2xl font-bold tracking-[-0.02em] bp-num">{value}</p>
    <p className="m-0 text-xs opacity-80">{label}</p>
  </div>
);

const OperatorStats = () => {
  const { t: st } = useTranslation("status");
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getOperatorStats, getOperatorBalance, payOperator } = useUser();
  const { handleApiError, handleSuccess } = useApiNotification();

  const { data, isLoading, isError } = getOperatorStats(id ?? null);
  const { data: balData, isLoading: balLoading } = getOperatorBalance(id ?? null);

  const stats = data?.data;
  const bal = balData?.data;

  const [showPayForm, setShowPayForm] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");

  const handlePay = () => {
    if (!id || !payAmount || Number(payAmount) <= 0) return;
    payOperator.mutate(
      { id, data: { amount: Number(payAmount), note: payNote || undefined } },
      {
        onSuccess: () => {
          handleSuccess("To'lov amalga oshirildi");
          setShowPayForm(false);
          setPayAmount("");
          setPayNote("");
        },
        onError: (err: any) => handleApiError(err, "To'lovda xatolik"),
      }
    );
  };

  return (
    /*
     * Sahifa — panjara: hamma bo'lak to'liq enli; kompyuterda (≥ 1024)
     * «To'lov tarixi» (2/5) va «So'nggi buyurtmalar» (3/5) yonma-yon.
     * To'lov tarixi bo'lmasa, so'nggi buyurtmalar to'liq enli qoladi.
     */
    <div className="grid grid-cols-1 gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6 lg:*:col-span-2">
      {/* Back + Header */}
      <div className="flex items-center gap-3.5 max-md:gap-3">
        <button
          onClick={() => navigate("/market-operators")}
          aria-label="Orqaga"
          className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:bg-bp-strip hover:text-bp-text"
        >
          <ArrowLeft className="size-[18px]" />
        </button>
        <div className="flex min-w-0 items-center gap-3.5 max-md:gap-3">
          <IconTile icon={<BarChart2 />} tone="gradient" size="lg" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text max-md:text-xl">
              Operator statistikasi
            </h1>
            {stats?.operator && (
              <p className="m-0 truncate text-[13px] text-bp-muted">
                {stats.operator.name}
              </p>
            )}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex h-60 items-center justify-center">
          <Loader2 className="size-7 animate-spin text-bp-brand" />
        </div>
      ) : isError || !stats ? (
        <EmptyState icon={<BarChart2 />} title="Ma'lumot topilmadi" />
      ) : (
        <>
          {/* Operator Info */}
          <Card className="px-5 py-[18px] max-md:px-4 max-md:py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-4 max-md:gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className={cx("flex size-12 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.blue)}>
                  <User className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="m-0 truncate text-base font-bold text-bp-text">
                    {stats.operator.name}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <Phone className="size-3 text-bp-faint" />
                    <p className="m-0 text-xs text-bp-muted bp-num">
                      {stats.operator.phone_number}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={cx(
                    "inline-flex h-[26px] items-center rounded-bp-pill px-3 text-xs font-semibold",
                    stats.operator.status === "active"
                      ? "bg-bp-ok-soft text-bp-ok"
                      : "bg-bp-bad-soft text-bp-bad",
                  )}
                >
                  {stats.operator.status === "active" ? "Faol" : "Nofaol"}
                </span>
                <div className="flex items-center gap-1.5 text-xs text-bp-faint bp-num">
                  <CalendarDays className="size-3.5" />
                  <span>{fmtDate(stats.operator.created_at)}</span>
                </div>
              </div>
            </div>
          </Card>

          {/* Order Stats */}
          <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">
            <StatCard
              icon={<ShoppingBag className="size-[18px]" />}
              label="Jami buyurtma"
              value={stats.stats.total}
              color={TONE_SOFT.blue}
            />
            <StatCard
              icon={<CheckCircle className="size-[18px]" />}
              label="Sotilgan"
              value={stats.stats.sold}
              color={TONE_SOFT.green}
            />
            <StatCard
              icon={<XCircle className="size-[18px]" />}
              label="Bekor"
              value={stats.stats.cancelled}
              color={TONE_SOFT.red}
            />
            <StatCard
              icon={<Clock className="size-[18px]" />}
              label="Jarayonda"
              value={stats.stats.pending}
              color={TONE_SOFT.amber}
            />
          </div>

          {/* Success Rate + Revenue */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
            <Card className="flex flex-col gap-3 px-5 py-[18px] max-md:px-4 max-md:py-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-bp-text">
                  Muvaffaqiyat darajasi
                </span>
                <span className="text-2xl font-bold text-bp-ok bp-num">
                  {stats.stats.success_rate}%
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-bp-sub">
                <div
                  className="h-full rounded-full bg-bp-ok transition-all duration-700"
                  style={{ width: `${stats.stats.success_rate}%` }}
                />
              </div>
            </Card>
            <Card className="flex flex-col justify-between gap-2.5 px-5 py-[18px] max-md:px-4 max-md:py-3.5">
              <div className="flex items-center gap-2">
                <TrendingUp className="size-4 text-bp-brand-ink" />
                <span className="text-sm font-semibold text-bp-text">
                  Sotilgan buyurtmalar summasi
                </span>
              </div>
              <p className="m-0 text-[22px] font-bold text-bp-brand-ink bp-num">
                {fmt(stats.stats.total_revenue)}
              </p>
            </Card>
          </div>

          {/* ─── BALANCE & PAYMENTS SECTION ─── */}
          {balLoading ? (
            <div className="flex h-20 items-center justify-center">
              <Loader2 className="size-5 animate-spin text-bp-brand" />
            </div>
          ) : bal && bal.operator?.commission_type ? (
            <>
              {/* Balance Cards */}
              <div className="grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-3">
                <div className={cx(BAL_CARD, TONE_SOFT.violet)}>
                  <Wallet className="size-[18px] md:mx-auto" />
                  <p className="m-0 text-[13px] md:text-xs">
                    Ishlab topdi
                  </p>
                  <p className="m-0 text-[17px] font-bold bp-num">
                    {fmt(bal.total_earned)}
                  </p>
                </div>
                <div className={cx(BAL_CARD, TONE_SOFT.green)}>
                  <CreditCard className="size-[18px] md:mx-auto" />
                  <p className="m-0 text-[13px] md:text-xs">
                    To'langan
                  </p>
                  <p className="m-0 text-[17px] font-bold bp-num">
                    {fmt(bal.total_paid)}
                  </p>
                </div>
                <div
                  className={cx(
                    BAL_CARD,
                    bal.balance > 0 ? TONE_SOFT.amber : TONE_SOFT.neutral,
                  )}
                >
                  <TrendingUp className="size-[18px] md:mx-auto" />
                  <p className="m-0 text-[13px] md:text-xs">
                    Qoldiq
                  </p>
                  <p className="m-0 text-[17px] font-bold bp-num">
                    {fmt(bal.balance)}
                  </p>
                </div>
              </div>

              {/* Commission info */}
              <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 max-md:flex-col max-md:items-stretch max-md:p-3.5">
                <div className="text-sm text-bp-muted">
                  Har bir sotuvdan komissiya:
                  <span className="ml-2 font-bold text-bp-brand-ink bp-num">
                    {bal.operator.commission_type === "percent"
                      ? `${bal.operator.commission_value}%`
                      : `${Number(bal.operator.commission_value).toLocaleString()} so'm`}
                  </span>
                </div>
                {bal.balance > 0 && (
                  <Button
                    variant="primary"
                    onClick={() => setShowPayForm(true)}
                    className="h-9! px-3.5! max-md:h-12! max-md:w-full max-md:text-[15px] max-md:[&_svg]:size-[18px]"
                  >
                    <Plus />
                    To'lov qilish
                  </Button>
                )}
              </Card>

              {/* Pay Form */}
              {showPayForm && (
                <div className="flex flex-col gap-2.5 rounded-bp-card border border-bp-focus bg-bp-brand-soft px-5 py-4 max-md:p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="m-0 text-sm font-bold text-bp-brand-ink">
                      Operatorga to'lov
                    </p>
                    <button
                      onClick={() => {
                        setShowPayForm(false);
                        setPayAmount("");
                        setPayNote("");
                      }}
                      aria-label="Yopish"
                      className="bp-focus flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-bp-seg text-bp-faint transition-colors hover:bg-bp-card hover:text-bp-text max-md:size-10"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <input
                      type="number"
                      min="1"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder={`Maksimum: ${fmt(bal.balance)}`}
                      className={cx(FIELD, "w-full bp-num max-md:h-12 max-md:text-base")}
                    />
                    <input
                      type="text"
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="Izoh (ixtiyoriy)"
                      className={cx(FIELD, "w-full max-md:h-12 max-md:text-base")}
                    />
                    <Button
                      variant="primary"
                      onClick={handlePay}
                      disabled={payOperator.isPending || !payAmount || Number(payAmount) <= 0}
                      className="w-full max-md:h-12 max-md:text-[15px]"
                    >
                      {payOperator.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        "To'lovni tasdiqlash"
                      )}
                    </Button>
                  </div>
                </div>
              )}

              {/* Payment History — kompyuterda so'nggi buyurtmalar yonida (2/5) */}
              <Card className="op-pay-history overflow-hidden lg:col-span-1! lg:self-start">
                <div className={cx(LIST_HEAD, "flex items-center gap-2")}>
                  <History className="size-4 text-bp-muted" />
                  <h2 className="m-0 text-sm font-bold text-bp-text">
                    To'lov tarixi
                  </h2>
                </div>
                {!bal.payments?.length ? (
                  <div className="flex h-24 flex-col items-center justify-center text-bp-faint">
                    <p className="m-0 text-sm">Hech qanday to'lov yo'q</p>
                  </div>
                ) : (
                  <div className="divide-y divide-bp-border">
                    {bal.payments.map((p: any) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 px-5 py-3 max-md:px-3.5"
                      >
                        <div className="min-w-0">
                          <p className="m-0 text-sm font-bold text-bp-ok bp-num">
                            + {fmt(p.amount)}
                          </p>
                          {p.note && (
                            <p className="m-0 mt-0.5 text-xs text-bp-faint">
                              {p.note}
                            </p>
                          )}
                        </div>
                        <p className="m-0 shrink-0 text-xs text-bp-faint bp-num">
                          {fmtDate(p.created_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </>
          ) : null}

          {/* Recent Orders Table — to'lov tarixi bo'lsa, uning yonida (3/5) */}
          <Card className="overflow-hidden lg:self-start lg:[.op-pay-history+&]:col-span-1">
            <div className={cx(LIST_HEAD, "flex flex-col gap-0.5")}>
              <h2 className="m-0 text-sm font-bold text-bp-text">
                So'nggi buyurtmalar
              </h2>
              <p className="m-0 text-xs text-bp-faint">
                Oxirgi {stats.recent_orders?.length || 0} ta buyurtma
              </p>
            </div>
            {!stats.recent_orders?.length ? (
              <EmptyState
                icon={<ShoppingBag />}
                title="Hech qanday buyurtma yo'q"
                className="py-8!"
              />
            ) : (
              <div className="divide-y divide-bp-border">
                {stats.recent_orders.map((order: any, idx: number) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between gap-3 px-5 py-[11px] transition-colors hover:bg-bp-row-hover max-md:px-3.5 max-md:py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-5 shrink-0 text-right text-xs text-bp-faint bp-num">
                        {idx + 1}
                      </span>
                      <span
                        className={`size-2 shrink-0 rounded-full ${
                          statusColors[order.status] ?? "bg-gray-400"
                        }`}
                      />
                      <span className="min-w-0 truncate text-sm font-medium text-bp-text">
                        {/* Bekor-qaytarish zanjirida XOM yorliq yarim
                            haqiqat — bosqich yorlig'i ustun turadi. */}
                        {(() => {
                          const sg = returnStageDisplay(order);
                          return sg
                            ? st(sg.labelKey)
                            : (statusLabels[order.status] ?? order.status);
                        })()}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-[18px] max-md:flex-col max-md:items-end max-md:gap-0.5">
                      <span className="text-sm font-bold text-bp-text bp-num">
                        {fmt(order.total_price)}
                      </span>
                      <span className="text-xs text-bp-faint bp-num">
                        {fmtDate(order.created_at)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
};

export default memo(OperatorStats);
