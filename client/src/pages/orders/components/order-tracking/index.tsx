import { memo, useRef, useState, useCallback, useEffect } from "react";
import { useOrder } from "../../../../shared/api/hooks/useOrder";
import { formatPhone } from "../../../../shared/helpers/formatPhone";
import {
  Clock,
  Loader2,
  ArrowRight,
  User,
  Package,
  XCircle,
  CheckCircle,
  RotateCcw,
  Trash2,
  AlertTriangle,
  Edit3,
  DollarSign,
  ShieldCheck,
  Warehouse,
  PackageCheck,
} from "../../../../shared/ui/icons";
import { TONE_SOFT } from "../../../../shared/ui/bp";

const actionConfig: Record<string, { icon: any; color: string; ringColor: string; label: string }> = {
  created: {
    icon: Package,
    color: "text-blue-600 bg-blue-100 dark:bg-blue-500/15 dark:text-blue-300",
    ringColor: "ring-blue-100 dark:ring-blue-500/20",
    label: "Yaratildi",
  },
  status_change: {
    icon: ArrowRight,
    color: TONE_SOFT.violet,
    ringColor: "ring-bp-border",
    label: "Holat o'zgardi",
  },
  /*
    BEKOR QAYTARISH ZANJIRI.
    ⚠️ Bu uch amal STATUSNI o'zgartirmaydi (yoki faqat oxirgisi yopadi),
    shuning uchun tarixda ular bo'lmasa "kuryerdan qachon olingani" HECH
    QAYERDA ko'rinmasdi — foydalanuvchi aynan shuni so'radi.
  */
  center_received: {
    icon: Warehouse,
    color: "text-sky-600 bg-sky-100 dark:bg-sky-500/15 dark:text-sky-300",
    ringColor: "ring-sky-100 dark:ring-sky-500/20",
    label: "Viloyatdan markazga qabul qilindi",
  },
  market_handover: {
    icon: PackageCheck,
    color: "text-zinc-600 bg-zinc-100 dark:bg-zinc-500/25 dark:text-zinc-300",
    ringColor: "ring-zinc-100 dark:ring-zinc-500/20",
    label: "Marketga topshirildi",
  },
  handover_escalated: {
    icon: AlertTriangle,
    color: "text-red-600 bg-red-100 dark:bg-red-500/15 dark:text-red-300",
    ringColor: "ring-red-100 dark:ring-red-500/20",
    label: "Market olib ketmadi — eskalatsiya",
  },
  sold: {
    icon: CheckCircle,
    color: "text-green-600 bg-green-100 dark:bg-green-500/15 dark:text-green-300",
    ringColor: "ring-green-100 dark:ring-green-500/20",
    label: "Sotildi",
  },
  partly_sold: {
    icon: DollarSign,
    color: "text-teal-600 bg-teal-100 dark:bg-teal-500/15 dark:text-teal-300",
    ringColor: "ring-teal-100 dark:ring-teal-500/20",
    label: "Qisman sotildi",
  },
  payment: {
    icon: DollarSign,
    color: "text-emerald-600 bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300",
    ringColor: "ring-emerald-100 dark:ring-emerald-500/20",
    label: "To'lov",
  },
  cancelled: {
    icon: XCircle,
    color: "text-red-600 bg-red-100 dark:bg-red-500/15 dark:text-red-300",
    ringColor: "ring-red-100 dark:ring-red-500/20",
    label: "Bekor qilindi",
  },
  rollback: {
    icon: RotateCcw,
    color: "text-amber-600 bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300",
    ringColor: "ring-amber-100 dark:ring-amber-500/20",
    label: "Qaytarildi",
  },
  deleted: {
    icon: Trash2,
    color: "text-red-600 bg-red-100 dark:bg-red-500/15 dark:text-red-300",
    ringColor: "ring-red-100 dark:ring-red-500/20",
    label: "O'chirildi",
  },
  return_requested: {
    icon: AlertTriangle,
    color: "text-orange-600 bg-orange-100 dark:bg-orange-500/15 dark:text-orange-300",
    ringColor: "ring-orange-100 dark:ring-orange-500/20",
    label: "Qaytarish so'rovi",
  },
  updated: {
    icon: Edit3,
    color: TONE_SOFT.violet,
    ringColor: "ring-bp-border",
    label: "Yangilandi",
  },
  dispatched: {
    icon: Package,
    color: "text-blue-600 bg-blue-100 dark:bg-blue-500/15 dark:text-blue-300",
    ringColor: "ring-blue-100 dark:ring-blue-500/20",
    label: "LDG'ga yuborildi",
  },
  ldg_mismatch: {
    icon: AlertTriangle,
    color: "text-red-600 bg-red-100 dark:bg-red-500/15 dark:text-red-300",
    ringColor: "ring-red-100 dark:ring-red-500/20",
    label: "LDG nomuvofiqligi",
  },
  mismatch_resolved: {
    icon: CheckCircle,
    color: "text-green-600 bg-green-100 dark:bg-green-500/15 dark:text-green-300",
    ringColor: "ring-green-100 dark:ring-green-500/20",
    label: "Nomuvofiqlik hal qilindi",
  },
  courier_changed: {
    icon: RotateCcw,
    color: TONE_SOFT.violet,
    ringColor: "ring-bp-border",
    label: "Kuryer o'zgartirildi",
  },
  reassigned: {
    icon: RotateCcw,
    color: TONE_SOFT.violet,
    ringColor: "ring-bp-border",
    label: "Qayta biriktirildi",
  },
  return_approved: {
    icon: CheckCircle,
    color: "text-green-600 bg-green-100 dark:bg-green-500/15 dark:text-green-300",
    ringColor: "ring-green-100 dark:ring-green-500/20",
    label: "Qaytarish tasdiqlandi",
  },
  return_rejected: {
    icon: XCircle,
    color: "text-red-600 bg-red-100 dark:bg-red-500/15 dark:text-red-300",
    ringColor: "ring-red-100 dark:ring-red-500/20",
    label: "Qaytarish rad etildi",
  },
};

const defaultConfig = {
  icon: Clock,
  color: "bg-bp-sub text-bp-muted",
  ringColor: "ring-bp-border",
  label: "Harakat",
};

const fieldLabels: Record<string, string> = {
  status: "Holat",
  total_price: "Umumiy narx",
  paid_amount: "To'langan",
  market_tariff: "Pochta tarifi",
  courier_tariff: "Kurier tarifi",
  comment: "Izoh",
  where_deliver: "Yetkazib berish",
  payment_type: "To'lov turi",
  payment_method: "To'lov turi",
  address: "Manzil",
  district_id: "Tuman",
  customer_id: "Mijoz",
  operator_id: "Operator",
  post_id: "Pochta",
  // Server qo'shadigan nom maydonlari (xom UUID o'rniga ko'rsatiladi)
  district_name: "Tuman",
  region_name: "Region",
  customer_name: "Mijoz",
  market_name: "Market",
  courier_name: "Kurier",
  operator_name: "Operator",
  counterparty_name: "Kontragent",
  order_number: "Buyurtma raqami",
  items_changed: "Mahsulotlar",
  extra_cost: "Qo'shimcha xarajat",
  ldg_tracking: "LDG kuzatuv",
  source: "Manba",
};

const WHERE_DELIVER_LABELS: Record<string, string> = {
  center: "Markazga",
  address: "Uygacha",
};

// Buyurtma yaratilish manbasi — tracking'da ko'rsatish uchun o'zbekcha yorliq
// + rang. 'telegram_bot' eski loglar uchun (yangi loglar 'bot').
const SOURCE_LABELS: Record<string, string> = {
  manual: "Qo'lda kiritildi",
  ai: "AI orqali",
  bot: "Bot orqali",
  telegram_bot: "Bot orqali",
};
const SOURCE_BADGE: Record<string, string> = {
  manual: "border-transparent bg-bp-sub text-bp-text",
  ai: `border-transparent ${TONE_SOFT.violet}`,
  bot: "border-transparent bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  telegram_bot:
    "border-transparent bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
};

// *_id yoniga *_name kelganda, xom UUID qatorini yashiramiz.
const ID_NAME_SIBLING: Record<string, string> = {
  district_id: "district_name",
  customer_id: "customer_name",
  market_id: "market_name",
  courier_id: "courier_name",
  operator_id: "operator_name",
  region_id: "region_name",
};

const isUuid = (v: any) =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const statusLabels: Record<string, string> = {
  created: "Yaratildi",
  new: "Yangi",
  received: "Qabul qilindi",
  on_the_road: "Yo'lda",
  "on the road": "Yo'lda",
  waiting: "Kutilmoqda",
  sold: "Sotildi",
  cancelled: "Bekor qilindi",
  paid: "To'langan",
  partly_paid: "Qisman to'langan",
  cancelled_sent: "Bekor qilingan (qaytish yo'lida)",
  "cancelled (sent)": "Bekor qilingan (qaytish yo'lida)",
  // ⚠️ `closed` ning ma'nosi TORAYDI: endi u "marketga topshirildi" degani.
  closed: "Marketga topshirildi",
};

const formatValue = (key: string, value: any): string => {
  if (value === null || value === undefined || value === "") return "—";
  if (key === "status" && typeof value === "string") {
    return statusLabels[value] || value;
  }
  if (key === "where_deliver" && typeof value === "string") {
    return WHERE_DELIVER_LABELS[value] || value;
  }
  if (key === "source" && typeof value === "string") {
    return SOURCE_LABELS[value] || value;
  }
  if (key === "items_changed") {
    return value ? "O'zgartirildi" : "—";
  }
  if (typeof value === "boolean") {
    return value ? "Ha" : "Yo'q";
  }
  if (
    typeof value === "number" &&
    (key.includes("price") || key.includes("amount") || key.includes("tariff"))
  ) {
    return `${value.toLocaleString("uz-UZ")} so'm`;
  }
  // Xom UUID — qisqartiramiz (to'liq UUID o'rniga)
  if (isUuid(value)) {
    return `${value.slice(0, 8)}…`;
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

const getValueDiffs = (
  oldValue: Record<string, any> | null | undefined,
  newValue: Record<string, any> | null | undefined,
): Array<{ key: string; old: any; new: any }> => {
  const diffs: Array<{ key: string; old: any; new: any }> = [];
  const seen = new Set<string>();

  const allKeys = [
    ...Object.keys(oldValue || {}),
    ...Object.keys(newValue || {}),
  ];

  for (const key of allKeys) {
    if (seen.has(key)) continue;
    seen.add(key);
    // order_number identifikator — diffда ko'rsatmaymiz (sarlavhada bor)
    if (key === "order_number") continue;
    // Xom *_id yoniga *_name kelgan bo'lsa — UUID qatorini yashiramiz, nomni ko'rsatamiz
    const sibling = ID_NAME_SIBLING[key];
    if (
      sibling &&
      ((newValue && newValue[sibling]) || (oldValue && oldValue[sibling]))
    ) {
      continue;
    }
    const oldV = oldValue?.[key];
    const newV = newValue?.[key];
    if (JSON.stringify(oldV) === JSON.stringify(newV)) continue;
    diffs.push({ key, old: oldV, new: newV });
  }

  return diffs;
};

const OrderTracking = ({ orderId }: { orderId: string }) => {
  const { getOrderActivityLog } = useOrder();
  const { data, isLoading } = getOrderActivityLog(orderId, !!orderId);

  const rawLogs = data?.data?.logs || [];
  // Backend DESC tartibida qaytaradi (yangidan eskigacha).
  // Gorizontal timeline uchun chap → o'ng — eski → yangi qilamiz.
  const logs = [...rawLogs].reverse();

  // Drag-to-scroll uchun ref va state
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hasMoved, setHasMoved] = useState(false);
  const dragState = useRef({ startX: 0, scrollLeft: 0 });

  const onMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    // Faqat asosiy tugma (left click) bilan ishlatamiz, va a/button ustida bo'lmasa
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("a, button")) return;

    const el = scrollRef.current;
    if (!el) return;
    setIsDragging(true);
    setHasMoved(false);
    dragState.current.startX = e.pageX - el.offsetLeft;
    dragState.current.scrollLeft = el.scrollLeft;
  }, []);

  const onMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!isDragging) return;
      const el = scrollRef.current;
      if (!el) return;
      e.preventDefault();
      const x = e.pageX - el.offsetLeft;
      const walk = x - dragState.current.startX;
      if (Math.abs(walk) > 4) setHasMoved(true);
      el.scrollLeft = dragState.current.scrollLeft - walk;
    },
    [isDragging],
  );

  const stopDragging = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Drag tugashidan keyin click eventini yutib yuboramiz (drag = click bo'lmasin)
  const onClickCapture = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (hasMoved) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    [hasMoved],
  );

  // Sichqoncha hududdan tashqariga ham releaseda to'xtashi uchun global listener
  useEffect(() => {
    if (!isDragging) return;
    const onUp = () => setIsDragging(false);
    window.addEventListener("mouseup", onUp);
    return () => window.removeEventListener("mouseup", onUp);
  }, [isDragging]);

  const formatDate = (timestamp: number | string) => {
    const date = new Date(Number(timestamp));
    return date.toLocaleString("uz-UZ", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  const getRoleBadge = (role: string) => {
    const styles: Record<string, string> = {
      superadmin: TONE_SOFT.red,
      admin: TONE_SOFT.violet,
      registrator: TONE_SOFT.blue,
      courier: TONE_SOFT.amber,
      market: TONE_SOFT.green,
      operator: TONE_SOFT.teal,
      logist: TONE_SOFT.rose,
    };
    return styles[role] || TONE_SOFT.neutral;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center rounded-bp-card border border-bp-border bg-bp-card p-8 shadow-bp-card">
        <Loader2 className="size-6 animate-spin text-bp-brand" />
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-bp-card border border-bp-border bg-bp-card p-6 text-center shadow-bp-card">
        <Clock className="mx-auto mb-2 size-10 text-bp-faint opacity-60" />
        <p className="m-0 text-sm text-bp-muted">Tracking tarix topilmadi</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bp-border px-5 py-4 max-md:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px]">
            <ShieldCheck className="size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">Tracking tarix</h3>
              <span className="inline-flex h-5 items-center rounded-bp-pill bg-bp-bad-soft px-1.5 text-[10px] font-semibold text-bp-bad max-md:h-6 max-md:px-2 max-md:text-xs">
                Faqat admin
              </span>
            </div>
            <p className="m-0 text-xs text-bp-muted">
              {logs.length} ta yozuv — eskidan yangiga <span className="hidden lg:inline">(chapdan o'ngga)</span><span className="lg:hidden">(yuqoridan pastga)</span>
            </p>
          </div>
        </div>
        <div className="hidden items-center gap-1 text-[11px] italic text-bp-faint lg:flex">
          <span>🖱️ Sichqoncha bilan ushlab tortib scroll qiling</span>
        </div>
      </div>

      {/* Horizontal scrollable timeline — sichqoncha bilan ushlab tortib scroll qilish */}
      <div
        ref={scrollRef}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={stopDragging}
        onMouseLeave={stopDragging}
        onClickCapture={onClickCapture}
        className={`order-tracking-scroll lg:select-none lg:overflow-x-auto lg:overflow-y-hidden ${
          isDragging ? "lg:cursor-grabbing" : "lg:cursor-grab"
        }`}
        style={{ scrollBehavior: isDragging ? "auto" : "smooth" }}
      >
        <div className="relative px-4 pt-4 md:px-5 lg:min-w-max lg:px-6 lg:pb-6 lg:pt-5">
          {/* Horizontal timeline line — kartochkalar tepasidagi ikon markazi orqali */}
          <div className="absolute left-6 right-6 top-[59px] hidden h-0.5 bg-bp-border lg:block" />

          {/* Planshet va telefonda — tik lenta (yuqoridan pastga), kompyuterda — gorizontal */}
          <div className="relative flex flex-col lg:flex-row lg:items-start lg:gap-4">
            {logs.map((log: any, idx: number) => {
              const config = actionConfig[log.action] || defaultConfig;
              const Icon = config.icon;
              const diffs = getValueDiffs(log.old_value, log.new_value);
              const metadata = log.metadata || {};
              // Yaratilish manbasi (AI/qo'lda/bot) — 'created' yozuvida alohida
              // badge. metadata.source (yangi) yoki new_value.source (eski bot loglari).
              const createdSource: string | undefined =
                log.action === "created"
                  ? metadata.source || log.new_value?.source
                  : undefined;
              // Manbani metadata chiplaridan chiqarib tashlaymiz (badge'da bor).
              const metadataKeys = Object.keys(metadata).filter(
                (k) => !(log.action === "created" && k === "source"),
              );

              return (
                <div
                  key={log.id || idx}
                  className="group grid grid-cols-[40px_minmax(0,1fr)] grid-rows-[auto_auto_1fr] gap-x-3 lg:flex lg:w-[244px] lg:shrink-0 lg:flex-col lg:items-center"
                >
                  {/* Step number */}
                  <span className="col-start-1 row-start-2 mt-1 text-center text-xs font-bold text-bp-faint lg:mb-1 lg:mt-0 lg:text-[10px]">
                    #{idx + 1}
                  </span>

                  {/* Icon — timeline line ustida */}
                  <div
                    className={`relative z-10 col-start-1 row-start-1 flex size-10 shrink-0 items-center justify-center rounded-[10px] lg:ring-4 lg:ring-bp-card ${config.color}`}
                  >
                    <Icon className="size-5" />
                  </div>

                  {/* Tik lentadagi bog'lovchi chiziq (faqat planshet/telefon) */}
                  <span
                    aria-hidden="true"
                    className="col-start-1 row-start-3 my-1 w-0.5 justify-self-center rounded-full bg-bp-border group-last:hidden lg:hidden"
                  />

                  {/* Card */}
                  <div
                    className={`col-start-2 row-span-3 row-start-1 mb-4 flex min-w-0 flex-col gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 p-3 ring-1 lg:mb-0 lg:mt-3 lg:w-full ${config.ringColor}`}
                  >
                    {/* Action label + manba badge */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="inline-flex h-[22px] items-center rounded-bp-pill border border-bp-border bg-bp-card px-2 text-[11px] font-semibold text-bp-text max-md:h-6 max-md:text-xs">
                        {config.label}
                      </span>
                      {createdSource && (
                        <span
                          className={`inline-flex h-5 items-center rounded-bp-pill border px-2 text-[10px] font-bold max-md:h-6 max-md:text-xs ${
                            SOURCE_BADGE[createdSource] || SOURCE_BADGE.manual
                          }`}
                          title="Buyurtma qanday yaratilgani"
                        >
                          {SOURCE_LABELS[createdSource] || createdSource}
                        </span>
                      )}
                    </div>

                    <p className="m-0 font-mono text-[10px] text-bp-faint max-md:text-xs">
                      {formatDate(log.created_at)}
                    </p>

                    {/* JAVOBGAR — kim bajargan (yorqin, ko'zga tashlanadigan) */}
                    <div
                      className={`rounded-bp-ctl border-l-[3px] p-2 ${
                        log.user_name || log.user_id
                          ? "border-bp-focus bg-bp-brand-soft"
                          : "border-bp-line bg-bp-sub"
                      }`}
                    >
                      <p className="m-0 mb-1 flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.06em] text-bp-brand-ink max-md:text-xs">
                        <User className="size-3 shrink-0" />
                        Javobgar foydalanuvchi
                      </p>
                      {log.user_name ? (
                        <>
                          <p className="m-0 truncate text-xs font-bold text-bp-text" title={log.user_name}>
                            {log.user_name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {log.user_role && (
                              <span
                                className={`inline-flex h-[18px] items-center rounded-bp-pill px-1.5 text-[10px] font-semibold uppercase max-md:h-5 max-md:text-xs ${getRoleBadge(
                                  log.user_role,
                                )}`}
                              >
                                {log.user_role}
                              </span>
                            )}
                            {log.user_phone && (
                              <a
                                href={`tel:${log.user_phone}`}
                                className="bp-num text-[10px] font-semibold text-bp-brand-ink hover:underline max-md:text-xs"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {formatPhone(log.user_phone)}
                              </a>
                            )}
                          </div>
                        </>
                      ) : log.user_id ? (
                        <>
                          <p className="m-0 text-xs font-medium text-bp-text">
                            ID: <span className="font-mono">{String(log.user_id).slice(0, 8)}…</span>
                          </p>
                          {log.user_role && (
                            <span
                              className={`mt-1 inline-flex h-[18px] items-center rounded-bp-pill px-1.5 text-[10px] font-semibold uppercase max-md:h-5 max-md:text-xs ${getRoleBadge(
                                log.user_role,
                              )}`}
                            >
                              {log.user_role}
                            </span>
                          )}
                        </>
                      ) : (
                        <p className="m-0 text-xs italic text-bp-muted">
                          Tizim tomonidan (avtomatik)
                        </p>
                      )}
                    </div>

                    {/* Field diffs */}
                    {diffs.length > 0 && (
                      <div className="flex flex-col gap-1">
                        {diffs.slice(0, 4).map((diff) => {
                          const label = fieldLabels[diff.key] || diff.key;
                          const hasOld =
                            diff.old !== undefined && diff.old !== null && diff.old !== "";
                          const hasNew =
                            diff.new !== undefined && diff.new !== null && diff.new !== "";

                          return (
                            <div
                              key={diff.key}
                              className="flex flex-col gap-0.5 text-[11px] max-md:text-xs"
                            >
                              <span className="font-semibold text-bp-muted">
                                {label}
                              </span>
                              <div className="flex flex-wrap items-center gap-1">
                                {hasOld && (
                                  <>
                                    <span className="max-w-[110px] truncate rounded bg-bp-sub px-1.5 py-px text-bp-muted line-through decoration-1">
                                      {formatValue(diff.key, diff.old)}
                                    </span>
                                    <ArrowRight className="size-2.5 shrink-0 text-bp-faint" />
                                  </>
                                )}
                                {hasNew ? (
                                  <span
                                    className={`max-w-[140px] truncate rounded px-1.5 py-px font-semibold ${
                                      diff.key === "status"
                                        ? "bg-bp-brand-soft text-bp-brand-ink"
                                        : "bg-bp-ok-soft text-bp-ok"
                                    }`}
                                  >
                                    {formatValue(diff.key, diff.new)}
                                  </span>
                                ) : (
                                  <span className="rounded bg-bp-bad-soft px-1.5 py-px italic text-bp-bad">
                                    o'chirildi
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {diffs.length > 4 && (
                          <p className="m-0 text-[10px] italic text-bp-faint max-md:text-xs">
                            +{diffs.length - 4} ta ko'proq...
                          </p>
                        )}
                      </div>
                    )}

                    {/* Metadata */}
                    {metadataKeys.length > 0 && (
                      <div className="rounded-md bg-sky-100 px-2 py-1.5 dark:bg-sky-500/15">
                        <p className="m-0 mb-1 text-[9px] font-bold uppercase tracking-[0.06em] text-sky-700 dark:text-sky-300 max-md:text-xs">
                          Qo'shimcha
                        </p>
                        <div className="flex flex-col gap-0.5">
                          {metadataKeys.slice(0, 3).map((key) => (
                            <div
                              key={key}
                              className="flex items-start gap-1 text-[10px] max-md:text-xs"
                            >
                              <span className="truncate text-bp-muted">
                                {fieldLabels[key] || key}:
                              </span>
                              <span className="truncate font-semibold text-bp-text">
                                {formatValue(key, metadata[key])}
                              </span>
                            </div>
                          ))}
                          {metadataKeys.length > 3 && (
                            <p className="m-0 text-[9px] italic text-bp-faint max-md:text-xs">
                              +{metadataKeys.length - 3} ta...
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(OrderTracking);
