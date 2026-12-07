// deploy: bigint migration + invariant baseline/compare (2026-04-21)
import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../shared/api";
import { ROLE_LABEL } from "../../shared/const/role-labels";
import { DatePicker, Pagination, Drawer, Tooltip } from "antd";
import dayjs from "dayjs";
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
  Unlink,
  AlertTriangle,
  Search,
  X,
  FileText,
  LogIn,
  Smartphone,
  Monitor,
  Tablet,
  Wallet,
  TrendingUp,
  TrendingDown,
  Truck,
  Send,
  Receipt,
  Coins,
  Briefcase,
  LockKeyhole,
  LockOpen,
  Globe,
  ShoppingCart,
  ChevronRight,
  Activity,
  Code2,
  Hash,
  Settings,
  ShieldAlert,
  KeyRound,
  Power,
  Plug,
  MapPin,
  Box,
  GitMerge,
} from "../../shared/ui/icons";
import { Button, TONE_SOFT } from "../../shared/ui/bp";

const { RangePicker } = DatePicker;

/** Okean sahifalash (Foydalanuvchilar / To'lovlar ro'yxatidagi bilan bir xil). */
const PAGINATION_CLS =
  "cursor-pointer tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center";

/**
 * Tarix paneli (dizayn «BLogsDlgTimeline»): kompyuter/planshetda o'ngdan
 * 520 px; telefonda pastki varaqa — to'liq kenglik, 92% balandlik, tepada
 * 24 px burchak (dizayn «BLogsDlgTimelineMob»).
 */
const DRAWER_CLS =
  "[&_.ant-drawer-header]:border-bp-border! [&_.ant-drawer-header]:px-5! [&_.ant-drawer-body]:p-5! max-md:[&_.ant-drawer-content-wrapper]:inset-x-0! max-md:[&_.ant-drawer-content-wrapper]:top-auto! max-md:[&_.ant-drawer-content-wrapper]:bottom-0! max-md:[&_.ant-drawer-content-wrapper]:h-[92dvh]! max-md:[&_.ant-drawer-content-wrapper]:w-full! max-md:[&_.ant-drawer-content]:rounded-t-3xl max-md:[&_.ant-drawer-header]:px-4! max-md:[&_.ant-drawer-body]:px-4!";

/** Log kartasidagi kichik yorliq (qurilma, IP, summa, mijoz, market...). */
const CHIP =
  "inline-flex min-h-[22px] max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-xs";

// ============================================================================
// CATEGORIES & TABS
// ============================================================================
type TabKey = "all" | "logins" | "orders" | "cashbox" | "users";

const TABS: { key: TabKey; label: string; icon: any; color: string }[] = [
  { key: "all", label: "Hammasi", icon: Activity, color: "text-bp-brand-ink" },
  { key: "logins", label: "Kirishlar", icon: LogIn, color: "text-sky-600" },
  { key: "orders", label: "Buyurtmalar", icon: ShoppingCart, color: "text-bp-brand-ink" },
  { key: "cashbox", label: "Kassa", icon: Wallet, color: "text-emerald-500" },
  { key: "users", label: "Foydalanuvchilar", icon: User, color: "text-amber-500" },
];

// ============================================================================
// ACTION CONFIG — rich metadata per action
// ============================================================================
type ActionCfg = {
  icon: any;
  tone: "green" | "red" | "blue" | "purple" | "amber" | "cyan" | "emerald" | "rose" | "indigo" | "gray" | "orange";
  label: string;
  category: "login" | "order" | "cashbox" | "shift" | "user" | "other";
};

const ACTION_CONFIG: Record<string, ActionCfg> = {
  // Auth
  login: { icon: LogIn, tone: "cyan", label: "Tizimga kirdi", category: "login" },
  // Order
  created: { icon: Package, tone: "blue", label: "Yaratildi", category: "order" },
  updated: { icon: FileText, tone: "indigo", label: "Yangilandi", category: "order" },
  sold: { icon: CheckCircle, tone: "green", label: "Sotildi", category: "order" },
  partly_sold: { icon: CheckCircle, tone: "emerald", label: "Qisman sotildi", category: "order" },
  cancelled: { icon: XCircle, tone: "red", label: "Bekor qilindi", category: "order" },
  rollback: { icon: RotateCcw, tone: "amber", label: "Orqaga qaytarildi", category: "order" },
  courier_changed: { icon: Truck, tone: "indigo", label: "Kuryer o'zgartirildi", category: "order" },
  status_change: { icon: ArrowRight, tone: "purple", label: "Holat o'zgardi", category: "order" },
  // Bekor qaytarish zanjiri — bu amallar STATUSNI o'zgartirmaydi, shuning
  // uchun tarixda bo'lmasa "kuryerdan qachon olingani" ko'rinmasdi.
  center_received: { icon: ArrowRight, tone: "blue", label: "Viloyatdan markazga qabul qilindi", category: "order" },
  market_handover: { icon: ArrowRight, tone: "gray", label: "Marketga topshirildi", category: "order" },
  handover_escalated: { icon: ArrowRight, tone: "red", label: "Market olib ketmadi — eskalatsiya", category: "order" },
  handover_authorized: { icon: ArrowRight, tone: "green", label: "Market ruxsati ochildi", category: "order" },
  handover_consent_flag: { icon: ArrowRight, tone: "purple", label: "Market ruxsati majburiyligi o'zgardi", category: "user" },
  return_requested: { icon: AlertTriangle, tone: "orange", label: "Qaytarish so'rovi", category: "order" },
  return_approved: { icon: CheckCircle, tone: "green", label: "Qaytarish tasdiqlandi", category: "order" },
  return_rejected: { icon: XCircle, tone: "red", label: "Qaytarish rad etildi", category: "order" },
  reassigned: { icon: Send, tone: "purple", label: "Qayta biriktirildi", category: "order" },
  ldg_mismatch: { icon: AlertTriangle, tone: "red", label: "LDG nomuvofiqligi", category: "order" },
  deleted: { icon: Trash2, tone: "rose", label: "O'chirildi", category: "order" },
  // Cashbox
  courier_payment: { icon: TrendingUp, tone: "emerald", label: "Kuryerdan to'lov", category: "cashbox" },
  market_payment: { icon: TrendingDown, tone: "purple", label: "Marketga to'lov", category: "cashbox" },
  manual_income: { icon: TrendingUp, tone: "green", label: "Qo'lda kirim", category: "cashbox" },
  manual_expense: { icon: TrendingDown, tone: "rose", label: "Qo'lda chiqim", category: "cashbox" },
  salary: { icon: Coins, tone: "amber", label: "Maosh to'landi", category: "cashbox" },
  // Shift
  opened: { icon: LockOpen, tone: "green", label: "Smena ochildi", category: "shift" },
  closed: { icon: LockKeyhole, tone: "gray", label: "Smena yopildi", category: "shift" },
  // User xavfsizlik
  login_failed: { icon: ShieldAlert, tone: "red", label: "Kirish urinishi (xato)", category: "login" },
  blocked: { icon: LockKeyhole, tone: "rose", label: "Bloklandi", category: "user" },
  unblocked: { icon: LockOpen, tone: "green", label: "Blokdan chiqarildi", category: "user" },
  role_changed: { icon: User, tone: "amber", label: "Rol o'zgardi", category: "user" },
  password_changed: { icon: KeyRound, tone: "amber", label: "Parol o'zgardi", category: "user" },
  salary_paid: { icon: Coins, tone: "amber", label: "Maosh to'landi", category: "cashbox" },
  commission_changed: { icon: FileText, tone: "indigo", label: "Komissiya o'zgardi", category: "user" },
  // LDG
  dispatched: { icon: Truck, tone: "blue", label: "LDG'ga yuborildi", category: "order" },
  redispatch: { icon: RotateCcw, tone: "amber", label: "LDG qayta yuborildi", category: "order" },
  redispatch_bulk: { icon: RotateCcw, tone: "amber", label: "LDG ommaviy qayta yuborish", category: "order" },
  mismatch_resolved: { icon: CheckCircle, tone: "green", label: "Nomuvofiqlik hal qilindi", category: "order" },
  automation_changed: { icon: Power, tone: "indigo", label: "Avtomatika o'zgardi", category: "other" },
  config_changed: { icon: Settings, tone: "indigo", label: "Sozlama o'zgardi", category: "other" },
  courier_bound: { icon: Truck, tone: "purple", label: "Kuryer biriktirildi", category: "other" },
  webhook_deleted: { icon: Trash2, tone: "rose", label: "Webhook log o'chirildi", category: "other" },
  webhook_reprocessed: { icon: RotateCcw, tone: "amber", label: "Webhook qayta ishlandi", category: "other" },
  // Sozlamalar / katalog
  merged: { icon: GitMerge, tone: "orange", label: "Birlashtirildi", category: "other" },
  assigned: { icon: Send, tone: "purple", label: "Tayinlandi", category: "other" },
  sync_retry: { icon: RotateCcw, tone: "amber", label: "Sinxron qayta urinish", category: "other" },
  sync_deleted: { icon: Trash2, tone: "rose", label: "Sinxron o'chirildi", category: "other" },
  /**
   * ⚠️ `deleted` DAN ATAYLAB AJRATILGAN. Bu yerda market TIRIK qoladi —
   * faqat Telegram guruh bog'lanishi uziladi. `deleted` ishlatilsa
   * loglarda tirik market "O'chirildi" nishoni bilan chiqardi.
   */
  telegram_disconnected: { icon: Unlink, tone: "amber", label: "Telegram guruh uzildi", category: "other" },
};

const DEFAULT_ACTION: ActionCfg = { icon: Clock, tone: "gray", label: "Harakat", category: "other" };

// «Okean» ohanglari (`TONE_SOFT`: och fon + to'q yozuv). Okean'da binafsha
// yo'q: purple/indigo → violet (indigo), cyan → sky, gray → zinc.
const TONE_CLASSES: Record<ActionCfg["tone"], string> = {
  green: TONE_SOFT.green,
  red: TONE_SOFT.red,
  rose: TONE_SOFT.rose,
  blue: TONE_SOFT.blue,
  cyan: TONE_SOFT.sky,
  purple: TONE_SOFT.violet,
  amber: TONE_SOFT.amber,
  orange: TONE_SOFT.orange,
  emerald: TONE_SOFT.emerald,
  indigo: TONE_SOFT.violet,
  gray: TONE_SOFT.zinc,
};

// ============================================================================
// STATUS & ENTITY LABELS
// ============================================================================
// MUHIM: kalitlar bazada saqlanadigan ANIQ enum qiymatlari bo'lishi shart
// (server/src/common/enums/index.ts -> Order_status). Ba'zilarida probel/qavs bor:
// 'on the road', 'cancelled (sent)'. Aks holda xom inglizcha kod ko'rinadi.
const STATUS_LABEL: Record<string, string> = {
  created: "Yaratildi",
  new: "Yangi",
  received: "Qabul qilindi",
  "on the road": "Yo'lda",
  waiting: "Kutilmoqda",
  sold: "Sotildi",
  cancelled: "Bekor qilingan",
  paid: "To'langan",
  partly_paid: "Qisman to'langan",
  "cancelled (sent)": "Bekor (qaytish yo'lida)",
  closed: "Yopilgan",
  // Eski/normalizatsiyalangan loglar uchun ehtiyot variantlar:
  on_the_road: "Yo'lda",
  cancelled_sent: "Bekor (qaytish yo'lida)",
};

// Pochta statuslari (server/src/common/enums/index.ts -> Post_status)
const POST_STATUS_LABEL: Record<string, string> = {
  new: "Yangi",
  sent: "Jo'natildi",
  received: "Qabul qilindi",
  canceled: "Bekor qilingan",
  canceled_received: "Bekor qabul qilindi",
};

// Kassa turlari (Cashbox_type)
const CASHBOX_TYPE_LABEL: Record<string, string> = {
  main: "Asosiy kassa",
  couriers: "Kuryerlar kassasi",
  markets: "Marketlar kassasi",
};

const ENTITY_LABEL: Record<string, string> = {
  order: "Buyurtma",
  post: "Pochta",
  user: "Foydalanuvchi",
  cashbox: "Kassa",
  shift: "Smena",
  region: "Region",
  district: "Tuman",
  product: "Mahsulot",
  integration: "Integratsiya",
  ldg_config: "LDG sozlamasi",
};

const ROLE_BADGE: Record<string, string> = {
  superadmin: TONE_SOFT.red,
  admin: TONE_SOFT.violet,
  registrator: TONE_SOFT.blue,
  courier: TONE_SOFT.amber,
  market: TONE_SOFT.green,
  operator: TONE_SOFT.sky,
  logist: TONE_SOFT.teal,
};

// To'lov usullari — PaymentMethod (cash/click/click_to_market) + Manual_payment_methods (cash/card)
const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "Naqd",
  card: "Karta",
  click: "Karta (Click)",
  click_to_market: "Karta (Marketga)",
};

// ============================================================================
// HELPERS
// ============================================================================
const parseUserAgent = (ua?: string) => {
  if (!ua) return { device: "Noma'lum", os: "", browser: "", icon: Monitor };
  const lower = ua.toLowerCase();
  let device: "mobile" | "tablet" | "desktop" = "desktop";
  let icon: any = Monitor;
  if (/ipad|tablet/.test(lower)) {
    device = "tablet";
    icon = Tablet;
  } else if (/mobile|android|iphone|ipod/.test(lower)) {
    device = "mobile";
    icon = Smartphone;
  }
  let os = "";
  if (/windows/.test(lower)) os = "Windows";
  else if (/mac os/.test(lower)) os = "macOS";
  else if (/android/.test(lower)) os = "Android";
  else if (/iphone|ipad|ipod|ios/.test(lower)) os = "iOS";
  else if (/linux/.test(lower)) os = "Linux";
  let browser = "";
  if (/edg/i.test(ua)) browser = "Edge";
  else if (/chrome/i.test(ua) && !/edg/i.test(ua)) browser = "Chrome";
  else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser = "Safari";
  else if (/firefox/i.test(ua)) browser = "Firefox";
  else if (/opr|opera/i.test(ua)) browser = "Opera";
  const deviceLabel = device === "mobile" ? "Mobil" : device === "tablet" ? "Planshet" : "Kompyuter";
  return { device: deviceLabel, os, browser, icon };
};

const formatDate = (ts: number | string) => {
  const d = new Date(Number(ts));
  return d.toLocaleString("uz-UZ", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatTime = (ts: number | string) => {
  const d = new Date(Number(ts));
  return d.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" });
};

const formatRelative = (ts: number | string) => {
  const diff = Date.now() - Number(ts);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return "hozir";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} daqiqa oldin`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} soat oldin`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} kun oldin`;
  return formatDate(ts);
};

const formatPrice = (n?: number | string | null) => {
  if (n == null) return "0";
  return new Intl.NumberFormat("uz-UZ").format(Number(n));
};

const shortId = (id?: string) => (id ? id.slice(0, 8) : "");

const statusPill = (s?: string) => STATUS_LABEL[String(s)] || s || "—";
const postStatusPill = (s?: string) => POST_STATUS_LABEL[String(s)] || s || "—";

// Buyurtma logi uchun inson o'qiy oladigan identifikator: #100042 (order_number).
// order_number bo'lmasa (eski log / boshqa entity) UUID fragmentiga qaytadi.
const orderRef = (log: LogRow) => {
  const num = log.entity_summary?.order_number;
  return num != null ? `#${num}` : shortId(log.entity_id);
};

// Pochtada raqam yo'q — region + kuryer + sana asosida o'qiladigan yorliq.
const postRef = (s?: any) => {
  if (!s) return null;
  const parts: string[] = [];
  if (s.region_name) parts.push(s.region_name);
  if (s.courier_name) parts.push(s.courier_name);
  if (s.post_date) parts.push(formatDate(s.post_date));
  return parts.length ? parts.join(" · ") : null;
};

// ============================================================================
// LOG CARD RENDERER
// ============================================================================
type LogRow = {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  old_value?: any;
  new_value?: any;
  description?: string;
  user_id?: string;
  user_name?: string;
  user_role?: string;
  metadata?: any;
  created_at: number | string;
  // Server enrichment — bog'liq entity xulosasi (customer_name, market_name, ...)
  entity_summary?: any;
};

// Xom field nomini Uzbek labelga moslashtiradi
const FIELD_LABEL: Record<string, string> = {
  status: "Holat",
  total_price: "Jami narx",
  paid_amount: "To'langan",
  to_be_paid: "To'lashi kerak",
  customer_id: "Mijoz ID",
  market_id: "Market ID",
  courier_id: "Kuryer ID",
  operator_id: "Operator ID",
  post_id: "Pochta ID",
  region_id: "Region ID",
  region_name: "Region",
  courier_name: "Kuryer",
  market_name: "Market",
  customer_name: "Mijoz",
  customer_phone: "Mijoz telefoni",
  operator_name: "Operator",
  operator: "Operator",
  operator_phone: "Operator telefoni",
  name: "Ism",
  role: "Rol",
  phone_number: "Telefon",
  address: "Manzil",
  district_id: "Tuman ID",
  comment: "Izoh",
  amount: "Miqdor",
  payment_method: "To'lov turi",
  staff_name: "Xodim",
  counterparty_name: "Kontragent",
  order_number: "Buyurtma raqami",
  district_name: "Tuman",
  ldg_tracking: "LDG kuzatuv",
  extra_cost: "Qo'shimcha xarajat",
  // Qo'shimcha xarajat tasdiqlash oqimi maydonlari — bularsiz jurnalda
  // xom kalit nomlari (`review_note`, `decision_mode`) chiqadi.
  extra_cost_request_id: "Xarajat so'rovi",
  proof_count: "Isbot soni",
  category: "Xarajat sababi",
  review_note: "Qaror izohi",
  decision_mode: "Qaror turi",
  dup_proof_count: "Takroriy isbot",
  hidden_price_cut: "Narx pasaytirildi",
  extra_cost_proof_required: "Isbot majburiy",
  extra_cost_auto_approve_under: "Avtomatik tasdiq chegarasi",
  type: "Tur",
  source: "Manba",
  opening_balance_cash: "Ochilish naqd",
  opening_balance_card: "Ochilish karta",
  closing_balance_cash: "Yopilish naqd",
  closing_balance_card: "Yopilish karta",
  total_income_cash: "Kirim (naqd)",
  total_expense_cash: "Chiqim (naqd)",
  total_income: "Jami kirim",
  total_expense: "Jami chiqim",
  return_requested: "Qaytarish so'ralgan",
  market_tariff: "Market tarifi",
  courier_tariff: "Kuryer tarifi",
  where_deliver: "Yetkazib berish",
  product_quantity: "Mahsulot soni",
  user_agent: "Qurilma",
  ip: "IP manzil",
  device_id: "Qurilma ID",
  device_name: "Qurilma nomi",
  post_token: "Pochta kodi",
  external_id: "Tashqi ID",
  integration: "Integratsiya",
  ldg_action: "LDG amali",
  terminal_action: "LDG amali",
  password_changed: "Parol o'zgartirildi",
  phone_masked: "Telefon (maskirovka)",
  reason: "Sabab",
  salary: "Maosh",
  commission_type: "Komissiya turi",
  commission_value: "Komissiya qiymati",
  show_earnings: "Daromad ko'rinadi",
  ldg_order_id: "LDG buyurtma ID",
  masked_fields: "O'zgargan maxfiy maydonlar",
  delivery_id: "Webhook ID",
  mismatch_reason: "Nomuvofiqlik sababi",
  webhook_enabled: "Webhook",
  reconcile_enabled: "Reconcile",
  auto_retry_enabled: "Avto qayta urinish",
};

// Login xatosi sababini o'qiladigan qiladi.
const LOGIN_FAIL_REASON: Record<string, string> = {
  unknown_phone: "Noma'lum telefon",
  blocked: "Bloklangan akkaunt",
  wrong_password: "Noto'g'ri parol",
};

// Buyurtma harakatining manbasi (metadata.source) — qisqa o'zbekcha yorliq.
const SOURCE_LABEL: Record<string, string> = {
  scanner: "QR skaner",
  ldg: "LDG",
  bulk_receive: "Ommaviy qabul",
  external_integration: "Tashqi integratsiya",
  telegram_bot: "Telegram bot",
};

const WHERE_DELIVER_LABEL: Record<string, string> = {
  center: "Markazga",
  address: "Uygacha",
};

// Server *_id yoniga *_name qo'shadi. Ism bo'lsa, xom UUID qatorini yashiramiz.
const ID_NAME_SIBLING: Record<string, string> = {
  customer_id: "customer_name",
  courier_id: "courier_name",
  market_id: "market_name",
  operator_id: "operator_name",
  staff_id: "staff_name",
  district_id: "district_name",
  region_id: "region_name",
};

// Berilgan field xom *_id bo'lib, yonida ism bo'lsa — true (ya'ni yashiriladi).
const isRedundantIdField = (key: string, data: Record<string, any>) => {
  const sib = ID_NAME_SIBLING[key];
  return !!(sib && data[sib]);
};

// Field qiymatini insonga moslab chiqaradi
const formatFieldValue = (key: string, value: any): React.ReactNode => {
  if (value === null || value === undefined || value === "") return <span className="text-bp-faint">—</span>;

  // Status — pill ko'rinishida
  if (key === "status" || key === "old_status" || key === "new_status") {
    return (
      <span className="inline-flex min-h-[22px] items-center rounded-md bg-bp-brand-soft px-2 text-xs font-semibold text-bp-brand-ink">
        {STATUS_LABEL[String(value)] || String(value)}
      </span>
    );
  }

  // Pul maydonlari
  if (
    /price|amount|balance|tarif|paid|income|expense/i.test(key) &&
    !isNaN(Number(value))
  ) {
    return (
      <span className="font-semibold tabular-nums text-bp-text">
        {formatPrice(value)} <span className="text-xs font-medium text-bp-muted">so'm</span>
      </span>
    );
  }

  // Telefon raqam
  if (/phone/i.test(key) && typeof value === "string") {
    return <span className="font-mono text-bp-text">{value}</span>;
  }

  // Rol
  if (key === "role") {
    return <RoleBadge role={String(value)} />;
  }

  // To'lov turi
  if (key === "payment_method") {
    return <span>{PAYMENT_METHOD_LABEL[String(value)] || String(value)}</span>;
  }

  // Login xatosi sababi
  if (key === "reason") {
    return <span>{LOGIN_FAIL_REASON[String(value)] || String(value)}</span>;
  }

  // Yetkazib berish
  if (key === "where_deliver") {
    return <span>{WHERE_DELIVER_LABEL[String(value)] || String(value)}</span>;
  }

  // Boolean
  if (typeof value === "boolean") {
    return <span>{value ? "Ha" : "Yo'q"}</span>;
  }

  // UUID — qisqartiramiz
  if (typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    return (
      <Tooltip title={value}>
        <span className="font-mono text-xs text-bp-muted">{value.slice(0, 8)}…</span>
      </Tooltip>
    );
  }

  // Obyekt yoki massiv — kichik formatted JSON
  if (typeof value === "object") {
    return (
      <pre className="m-0 whitespace-pre-wrap break-all text-xs text-bp-muted">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  }

  return <span className="break-words text-bp-text">{String(value)}</span>;
};

// Bitta obyektdagi field'larni jadval qator sifatida chiqaradi
const RenderFields: React.FC<{ data: Record<string, any> }> = ({ data }) => {
  const entries = Object.entries(data).filter(
    ([k, v]) =>
      v !== null && v !== undefined && v !== "" && !isRedundantIdField(k, data),
  );
  if (entries.length === 0) return <span className="text-xs text-bp-faint">Bo'sh</span>;
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {entries.map(([key, value]) => (
        <div key={key} className="grid grid-cols-[110px_minmax(0,1fr)] items-start gap-2 text-xs md:grid-cols-[140px_minmax(0,1fr)]">
          <span className="text-bp-muted">
            {FIELD_LABEL[key] || key}:
          </span>
          <div className="min-w-0 font-medium">{formatFieldValue(key, value)}</div>
        </div>
      ))}
    </div>
  );
};

// Before/After farqini vizual ko'rsatadi
const DiffFields: React.FC<{ oldData: Record<string, any>; newData: Record<string, any> }> = ({
  oldData,
  newData,
}) => {
  const allKeys = Array.from(new Set([...Object.keys(oldData), ...Object.keys(newData)])).filter(
    (k) =>
      ((oldData[k] !== null && oldData[k] !== undefined) ||
        (newData[k] !== null && newData[k] !== undefined)) &&
      !isRedundantIdField(k, oldData) &&
      !isRedundantIdField(k, newData),
  );
  if (allKeys.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {allKeys.map((key) => {
        const oldV = oldData[key];
        const newV = newData[key];
        const changed = JSON.stringify(oldV) !== JSON.stringify(newV);
        return (
          <div key={key} className="grid grid-cols-[110px_minmax(0,1fr)] items-start gap-2 text-xs md:grid-cols-[140px_minmax(0,1fr)]">
            <span className="text-bp-muted">
              {FIELD_LABEL[key] || key}:
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-2 font-medium">
              {oldV !== undefined && oldV !== null && (
                <span className={changed ? "line-through decoration-rose-400/60 opacity-70" : ""}>
                  {formatFieldValue(key, oldV)}
                </span>
              )}
              {changed && oldV !== undefined && newV !== undefined && (
                <ArrowRight className="w-3 h-3 flex-shrink-0 text-bp-faint" />
              )}
              {newV !== undefined && newV !== null && (
                <span className={changed ? "font-medium" : ""}>{formatFieldValue(key, newV)}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// Server'dan kelgan entity_summary'ni ko'rsatadi
const EntitySummary: React.FC<{ log: LogRow }> = ({ log }) => {
  const s = log.entity_summary;
  if (!s) return null;

  if (log.entity_type === "order") {
    return (
      <div className="space-y-1.5 rounded-bp-in bg-bp-sub px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-[0.05em] text-bp-muted">
            Buyurtma ma'lumoti
          </div>
          {s.order_number != null && (
            <span className="font-mono text-xs font-bold text-bp-brand-ink">
              #{s.order_number}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-1 text-xs">
          {s.customer_name && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Mijoz:</span>
              <span className="font-medium text-bp-text">
                {s.customer_name}
                {s.customer_phone && <span className="ml-2 font-mono text-bp-muted">{s.customer_phone}</span>}
              </span>
            </div>
          )}
          {s.market_name && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Market:</span>
              <span className="font-medium text-bp-text">{s.market_name}</span>
            </div>
          )}
          {s.total_price != null && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Jami narx:</span>
              <span className="font-semibold tabular-nums text-bp-text">
                {formatPrice(s.total_price)} <span className="font-medium text-bp-muted">so'm</span>
              </span>
            </div>
          )}
          {(s.district_name || s.region_name) && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Manzil:</span>
              <span className="font-medium text-bp-text">
                {[s.region_name, s.district_name].filter(Boolean).join(", ")}
              </span>
            </div>
          )}
          {s.ldg_tracking && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">LDG kuzatuv:</span>
              <span className="font-mono text-bp-text">
                {s.ldg_tracking}
                {s.ldg_status && (
                  <span className="ml-2 text-bp-muted">({s.ldg_status})</span>
                )}
              </span>
            </div>
          )}
          {s.status && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Hozirgi holat:</span>
              <span>{formatFieldValue("status", s.status)}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (log.entity_type === "post") {
    return (
      <div className="space-y-1.5 rounded-bp-in bg-bp-sub px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-[0.05em] text-bp-muted">
            Pochta ma'lumoti
          </div>
          {postRef(s) && (
            <span className="max-w-[60%] truncate text-xs font-semibold text-bp-brand-ink">
              {postRef(s)}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-1 text-xs">
          {s.region_name && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Region:</span>
              <span className="font-medium text-bp-text">{s.region_name}</span>
            </div>
          )}
          {s.courier_name && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Kuryer:</span>
              <span className="font-medium text-bp-text">{s.courier_name}</span>
            </div>
          )}
          {s.order_quantity != null && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Buyurtmalar:</span>
              <span className="font-semibold">{s.order_quantity} ta</span>
            </div>
          )}
          {s.post_total_price != null && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Jami narx:</span>
              <span className="font-semibold">{formatPrice(s.post_total_price)} so'm</span>
            </div>
          )}
          {s.status && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Holat:</span>
              <span className="inline-flex min-h-[22px] items-center rounded-md bg-bp-brand-soft px-2 text-xs font-semibold text-bp-brand-ink">
                {postStatusPill(s.status)}
              </span>
            </div>
          )}
          {s.qr_code_token && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">QR kod:</span>
              <span className="font-mono text-xs text-bp-muted">{s.qr_code_token.slice(0, 16)}…</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (log.entity_type === "user") {
    return (
      <div className="space-y-1.5 rounded-bp-in bg-bp-sub px-3 py-2.5">
        <div className="text-xs font-bold uppercase tracking-[0.05em] text-bp-muted">
          Foydalanuvchi
        </div>
        <div className="grid grid-cols-1 gap-1 text-xs">
          {s.name && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Ism:</span>
              <span className="font-medium">{s.name}</span>
            </div>
          )}
          {s.phone_number && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Telefon:</span>
              <span className="font-mono">{s.phone_number}</span>
            </div>
          )}
          {s.role && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Rol:</span>
              <RoleBadge role={s.role} />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (log.entity_type === "cashbox") {
    return (
      <div className="space-y-1.5 rounded-bp-in bg-bp-sub px-3 py-2.5">
        <div className="text-xs font-bold uppercase tracking-[0.05em] text-bp-muted">
          Kassa
        </div>
        <div className="grid grid-cols-1 gap-1 text-xs">
          {s.owner_name && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Egasi:</span>
              <span className="font-medium">{s.owner_name}</span>
              {s.owner_role && <RoleBadge role={s.owner_role} />}
            </div>
          )}
          {s.cashbox_type && (
            <div className="flex gap-2">
              <span className="w-[110px] shrink-0 text-bp-muted md:w-[140px]">Turi:</span>
              <span className="text-bp-text">
                {CASHBOX_TYPE_LABEL[String(s.cashbox_type)] || s.cashbox_type}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Nomli config/katalog entity'lari (region/district/product/integration)
  if (
    ["region", "district", "product", "integration"].includes(log.entity_type) &&
    s.name
  ) {
    const iconMap: Record<string, any> = {
      region: MapPin,
      district: MapPin,
      product: Box,
      integration: Plug,
    };
    const Icon = iconMap[log.entity_type] || FileText;
    return (
      <div className="space-y-1.5 rounded-bp-in bg-bp-sub px-3 py-2.5">
        <div className="text-xs font-bold uppercase tracking-[0.05em] text-bp-muted">
          {ENTITY_LABEL[log.entity_type] || log.entity_type}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <Icon className="w-3.5 h-3.5 text-bp-faint" />
          <span className="font-medium text-bp-text">{s.name}</span>
        </div>
      </div>
    );
  }

  return null;
};

const RoleBadge: React.FC<{ role?: string }> = ({ role }) => {
  if (!role) return null;
  return (
    <span className={`inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-[5px] px-1.5 text-xs font-semibold ${ROLE_BADGE[role] || TONE_SOFT.neutral}`}>
      {ROLE_LABEL[role] || role}
    </span>
  );
};

const UserChip: React.FC<{ name?: string; role?: string; compact?: boolean }> = ({ name, role, compact }) => {
  if (!name && !role) return <span className="text-xs text-bp-faint">Tizim</span>;
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${compact ? "text-xs" : "text-sm"} text-bp-text`}>
      <User className="size-[13px] flex-shrink-0 text-bp-muted" />
      <span className="truncate">{name || "—"}</span>
      <RoleBadge role={role} />
    </span>
  );
};

const StatusTransition: React.FC<{ from?: string; to?: string }> = ({ from, to }) => {
  if (!from && !to) return null;
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 text-xs">
      {from && (
        <span className="inline-flex min-h-[22px] items-center rounded-md bg-bp-sub px-2 text-bp-muted">
          {statusPill(from)}
        </span>
      )}
      {from && to && <ArrowRight className="w-3 h-3 text-bp-faint" />}
      {to && (
        <span className="inline-flex min-h-[22px] items-center rounded-md bg-bp-brand-soft px-2 font-semibold text-bp-brand-ink">
          {statusPill(to)}
        </span>
      )}
    </div>
  );
};

const AmountPill: React.FC<{ amount?: number | string; positive?: boolean }> = ({ amount, positive }) => {
  if (amount == null) return null;
  const cls = positive === undefined
    ? TONE_SOFT.blue
    : positive
      ? TONE_SOFT.green
      : TONE_SOFT.rose;
  return (
    <span className={`${CHIP} whitespace-nowrap font-semibold tabular-nums ${cls}`}>
      {positive === true ? "+" : positive === false ? "−" : ""}
      {formatPrice(amount)} so'm
    </span>
  );
};

// Render the "title line" and "meta line" based on action type
// Qurilma + IP + qurilma-ID chiplari — HAR BIR log qatorida ko'rsatiladi
// (avval faqat login'da edi). Backend endi har bir amalga metadata.ip/user_agent/
// device_id yozadi, shuning uchun bu chiplar sotuv/bekor/kassa loglarida ham chiqadi.
const DeviceIpChips: React.FC<{ meta?: any }> = ({ meta }) => {
  if (!meta) return null;
  const hasUa = !!meta.user_agent;
  const hasIp = !!meta.ip;
  const hasDev = !!meta.device_id;
  if (!hasUa && !hasIp && !hasDev) return null;
  const { device, os, browser, icon: DeviceIcon } = parseUserAgent(meta.user_agent);
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      {hasUa && (
        <span className={`${CHIP} ${TONE_SOFT.sky} font-semibold`}>
          <DeviceIcon className="w-3 h-3" />
          {device}
          {os && ` · ${os}`}
          {browser && ` · ${browser}`}
        </span>
      )}
      {hasIp && (
        <span className={`${CHIP} ${TONE_SOFT.zinc} font-mono font-medium`}>
          <Globe className="w-3 h-3" />
          {meta.ip}
        </span>
      )}
      {hasDev && (
        <Tooltip title={`Qurilma ID: ${meta.device_id}`}>
          <span className={`${CHIP} ${TONE_SOFT.violet} cursor-help font-mono font-medium`}>
            #{String(meta.device_id).slice(0, 6)}
          </span>
        </Tooltip>
      )}
    </div>
  );
};

const describeLog = (log: LogRow): { title: string; extras: React.ReactNode } => {
  const nv = log.new_value || {};
  const ov = log.old_value || {};
  const desc = log.description || ACTION_CONFIG[log.action]?.label || "Harakat";

  if (log.action === "login") {
    // Qurilma + IP chiplari endi global DeviceIpChips orqali har bir qatorda
    // ko'rsatiladi — bu yerda faqat manba (web'dan farqli: telegram va h.k.).
    const meta = log.metadata || {};
    return {
      title: desc,
      extras:
        meta.source && meta.source !== "web" ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className={`${CHIP} bg-bp-brand-soft font-semibold text-bp-brand-ink`}>
              {meta.source}
            </span>
          </div>
        ) : null,
    };
  }

  if (log.entity_type === "order") {
    const amount = nv.total_price ?? nv.paid_amount;
    const fromStatus = ov.status;
    const toStatus = nv.status;
    const s = log.entity_summary;
    return {
      title: desc,
      extras: (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusTransition from={fromStatus} to={toStatus} />
          {amount != null && <AmountPill amount={amount} />}
          {log.metadata?.source && SOURCE_LABEL[log.metadata.source] && (
            <span className={`${CHIP} ${TONE_SOFT.zinc} font-semibold`}>
              <Globe className="w-3 h-3" />
              {SOURCE_LABEL[log.metadata.source]}
            </span>
          )}
          {/* Bog'liq entity — mijoz va market nomi kartochkada ham ko'rinadi */}
          {s?.customer_name && (
            <span className={`${CHIP} ${TONE_SOFT.blue} font-semibold`}>
              <User className="w-3 h-3" />
              {s.customer_name}
              {s.customer_phone && <span className="font-mono font-medium">· {s.customer_phone}</span>}
            </span>
          )}
          {s?.market_name && (
            <span className={`${CHIP} ${TONE_SOFT.emerald} font-semibold`}>
              <Briefcase className="w-3 h-3" />
              {s.market_name}
            </span>
          )}
          {nv.courier_name && (
            <span className={`${CHIP} ${TONE_SOFT.amber} font-semibold`}>
              <Truck className="w-3 h-3" />
              {nv.courier_name}
            </span>
          )}
          {ov.courier_name && nv.courier_name && ov.courier_name !== nv.courier_name && (
            <span className="text-xs text-bp-faint">({ov.courier_name} → {nv.courier_name})</span>
          )}
        </div>
      ),
    };
  }

  if (log.entity_type === "post") {
    const s = log.entity_summary;
    return {
      title: desc,
      extras: s ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {s.region_name && (
            <span className={`${CHIP} ${TONE_SOFT.violet} font-semibold`}>
              {s.region_name}
            </span>
          )}
          {s.courier_name && (
            <span className={`${CHIP} ${TONE_SOFT.amber} font-semibold`}>
              <Truck className="w-3 h-3" />
              {s.courier_name}
            </span>
          )}
          {s.order_quantity != null && (
            <span className={`${CHIP} ${TONE_SOFT.zinc} font-semibold`}>
              {s.order_quantity} ta buyurtma
            </span>
          )}
        </div>
      ) : null,
    };
  }

  if (log.entity_type === "cashbox") {
    const amount = nv.amount;
    const positive = log.action === "courier_payment" || log.action === "manual_income";
    return {
      title: desc,
      extras: (
        <div className="flex flex-wrap items-center gap-1.5">
          {amount != null && <AmountPill amount={amount} positive={positive} />}
          {nv.payment_method && (
            <span className={`${CHIP} ${TONE_SOFT.violet} font-semibold`}>
              <Receipt className="w-3 h-3" />
              {PAYMENT_METHOD_LABEL[nv.payment_method] || nv.payment_method}
            </span>
          )}
          {(nv.counterparty_name || nv.staff_name) && (
            <span className={`${CHIP} ${TONE_SOFT.amber} font-semibold`}>
              {log.action === "salary" ? <Briefcase className="w-3 h-3" /> : <User className="w-3 h-3" />}
              {nv.counterparty_name || nv.staff_name}
            </span>
          )}
          {nv.comment && (
            <span className="text-xs italic text-bp-muted">
              "{nv.comment}"
            </span>
          )}
        </div>
      ),
    };
  }

  if (log.entity_type === "shift") {
    return {
      title: desc,
      extras: (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(nv.opening_balance_cash != null || nv.closing_balance_cash != null) && (
            <span className={`${CHIP} ${TONE_SOFT.green} font-semibold`}>
              Naqd: {formatPrice(nv.opening_balance_cash ?? nv.closing_balance_cash)}
            </span>
          )}
          {(nv.opening_balance_card != null || nv.closing_balance_card != null) && (
            <span className={`${CHIP} ${TONE_SOFT.blue} font-semibold`}>
              Karta: {formatPrice(nv.opening_balance_card ?? nv.closing_balance_card)}
            </span>
          )}
        </div>
      ),
    };
  }

  if (log.entity_type === "user") {
    const target = nv.name || ov.name;
    const targetRole = nv.role || ov.role;
    return {
      title: desc,
      extras: (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {target && (
            <span className={`${CHIP} ${TONE_SOFT.zinc} font-semibold`}>
              <User className="w-3 h-3" />
              {target}
            </span>
          )}
          <RoleBadge role={targetRole} />
        </div>
      ),
    };
  }

  return { title: desc, extras: null };
};

// ============================================================================
// LOG CARD COMPONENT
// ============================================================================
const LogCard: React.FC<{
  log: LogRow;
  onOpenTimeline?: (entityType: string, entityId: string) => void;
  showDetailsBtn?: boolean;
}> = ({ log, onOpenTimeline, showDetailsBtn = true }) => {
  const [showDebug, setShowDebug] = useState(false);
  const cfg = ACTION_CONFIG[log.action] || DEFAULT_ACTION;
  const tone = TONE_CLASSES[cfg.tone];
  const Icon = cfg.icon;
  const { title, extras } = describeLog(log);

  const canOpenTimeline = showDetailsBtn && (log.entity_type === "order" || log.entity_type === "post") && !!onOpenTimeline;

  return (
    <div className="px-3 py-3.5 transition-colors hover:bg-bp-card md:px-4">
      <div className="flex items-start gap-2.5 md:gap-3">
        <div className={`flex size-9 shrink-0 items-center justify-center rounded-bp-in md:size-10 ${tone}`}>
          <Icon className="size-[18px]" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex flex-col-reverse gap-1.5 md:flex-row md:items-start md:justify-between md:gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex h-5 items-center rounded-md px-1.5 text-xs font-semibold ${tone}`}>
                  {cfg.label}
                </span>
                <span className="inline-flex h-5 items-center rounded-md bg-bp-sub px-1.5 text-xs font-bold uppercase tracking-[0.04em] text-bp-muted">
                  {ENTITY_LABEL[log.entity_type] || log.entity_type}
                </span>
              </div>
              <p className="m-0 break-words text-sm font-semibold leading-snug text-bp-text">
                {title}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <UserChip name={log.user_name} role={log.user_role} compact />
              </div>
              <DeviceIpChips meta={log.metadata} />
              {extras}
            </div>

            <div className="flex shrink-0 items-center gap-2 md:flex-col md:items-end md:gap-0.5">
              <Tooltip title={formatDate(log.created_at)}>
                <span className="whitespace-nowrap text-xs text-bp-faint">
                  {formatRelative(log.created_at)}
                </span>
              </Tooltip>
              <span className="font-mono text-xs text-bp-faint">
                {formatTime(log.created_at)}
              </span>
            </div>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {log.entity_id && (
              <span className="inline-flex items-center gap-1 font-mono text-xs text-bp-faint">
                <Hash className="w-3 h-3" />
                {log.entity_type === "order"
                  ? orderRef(log)
                  : log.entity_type === "post"
                    ? postRef(log.entity_summary) || shortId(log.entity_id)
                    : shortId(log.entity_id)}
              </span>
            )}
            {canOpenTimeline && (
              <button
                onClick={() => onOpenTimeline!(log.entity_type, log.entity_id)}
                className="bp-focus inline-flex cursor-pointer items-center gap-0.5 rounded-md text-xs font-semibold text-bp-brand-ink hover:text-bp-link-hover max-md:min-h-10 max-md:px-1.5"
              >
                Tarix
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={() => setShowDebug((p) => !p)}
              className="bp-focus inline-flex cursor-pointer items-center gap-1 rounded-md text-xs text-bp-faint hover:text-bp-text max-md:min-h-10 max-md:px-1.5"
              title="Raw JSON"
            >
              <Code2 className="w-3 h-3" />
              {showDebug ? "Yashirish" : "Tafsilot"}
            </button>
          </div>

          {showDebug && (
            <div className="mt-2 flex flex-col gap-2">
              {/* Bog'liq entity xulosasi — customer, market, courier ismlari */}
              <EntitySummary log={log} />

              {/* Oldingi va Yangi qiymatlar — farq ko'rinishida */}
              {log.old_value && log.new_value ? (
                <div className="rounded-bp-in bg-bp-sub px-3 py-2.5">
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-[0.05em] text-bp-muted">
                    O'zgarishlar
                  </div>
                  <DiffFields oldData={log.old_value} newData={log.new_value} />
                </div>
              ) : log.new_value ? (
                <div className="rounded-bp-in bg-bp-sub px-3 py-2.5">
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-[0.05em] text-bp-muted">
                    Yangi qiymatlar
                  </div>
                  <RenderFields data={log.new_value} />
                </div>
              ) : log.old_value ? (
                <div className="rounded-bp-in bg-bp-sub px-3 py-2.5">
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-[0.05em] text-bp-muted">
                    Oldingi qiymatlar
                  </div>
                  <RenderFields data={log.old_value} />
                </div>
              ) : null}

              {/* Metadata — qurilma, IP, manba */}
              {log.metadata && Object.keys(log.metadata).length > 0 && (
                <div className="rounded-bp-in bg-bp-sub px-3 py-2.5">
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-[0.05em] text-bp-muted">
                    Qo'shimcha ma'lumot
                  </div>
                  <RenderFields data={log.metadata} />
                </div>
              )}

              {/* Entity ID — har ehtimolga qarshi ko'rinadi */}
              <div className="flex gap-1.5 text-xs text-bp-faint">
                <Hash className="w-3 h-3 flex-shrink-0 mt-0.5" />
                <span className="font-mono break-all">{log.entity_id}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// TIMELINE DRAWER — shows full history for one order
// ============================================================================
const TimelineDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  entityType: string | null;
  entityId: string | null;
}> = ({ open, onClose, entityType, entityId }) => {
  const { data, isLoading } = useQuery({
    queryKey: ["activity-log-entity", entityType, entityId],
    queryFn: () =>
      api
        .get(`activity-log/${entityType}/${entityId}`, { params: { page: 1, limit: 200 } })
        .then((r) => r.data),
    enabled: !!(open && entityType && entityId),
  });

  const logs: LogRow[] = (data?.data?.logs || []).slice().reverse(); // oldest first for timeline

  // Sarlavhada xom UUID o'rniga o'qiladigan identifikator (#100042 / region·kuryer).
  const summary = logs[0]?.entity_summary;
  const headerRef =
    entityType === "order" && summary?.order_number != null
      ? `#${summary.order_number}`
      : entityType === "post"
        ? postRef(summary) || entityId
        : entityId;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={520}
      rootClassName={DRAWER_CLS}
      title={
        <div className="flex items-center gap-3">
          <span className="flex size-[38px] shrink-0 items-center justify-center rounded-bp-in bg-bp-brand-soft text-bp-brand-ink">
            <Activity className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <div className="text-base font-bold text-bp-text">
              {ENTITY_LABEL[entityType || ""] || entityType} tarixi
            </div>
            <div className="truncate font-mono text-xs font-normal text-bp-faint">{headerRef}</div>
          </div>
        </div>
      }
      destroyOnClose
    >
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-bp-brand-ink" />
        </div>
      ) : logs.length === 0 ? (
        <div className="text-center py-20">
          <Clock className="w-12 h-12 mx-auto text-bp-faint mb-3" />
          <p className="text-sm text-bp-muted">Loglar topilmadi</p>
        </div>
      ) : (
        <div className="relative">
          <div className="absolute bottom-6 left-5 top-2.5 w-0.5 bg-bp-border" />
          <div className="space-y-1">
            {logs.map((log) => {
              const cfg = ACTION_CONFIG[log.action] || DEFAULT_ACTION;
              const tone = TONE_CLASSES[cfg.tone];
              const Icon = cfg.icon;
              const { title, extras } = describeLog(log);
              return (
                <div key={log.id} className="relative pl-12 pb-4">
                  <div className={`absolute left-2 top-2 flex size-[26px] items-center justify-center rounded-full ring-4 ring-bp-card dark:ring-bp-card-2 ${tone}`}>
                    <Icon className="size-3.5" />
                  </div>
                  <div className="flex flex-col gap-1.5 rounded-bp-in border border-bp-border bg-bp-card-2 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex h-[22px] items-center rounded-md px-[7px] text-xs font-semibold ${tone}`}>
                        {cfg.label}
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-xs text-bp-faint">
                        {formatDate(log.created_at)}
                      </span>
                    </div>
                    <p className="m-0 break-words text-sm font-semibold leading-snug text-bp-text">
                      {title}
                    </p>
                    <div>
                      <UserChip name={log.user_name} role={log.user_role} compact />
                    </div>
                    <DeviceIpChips meta={log.metadata} />
                    {extras}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Drawer>
  );
};

// ============================================================================
// MAIN PAGE
// ============================================================================
const LogsPage: React.FC = () => {
  const [tab, setTab] = useState<TabKey>("all");
  const [filters, setFilters] = useState({
    search: "",
    action: "",
    fromDate: "",
    toDate: "",
    page: 1,
    limit: 30,
  });
  const [searchInput, setSearchInput] = useState("");
  const [drawerState, setDrawerState] = useState<{ type: string | null; id: string | null; open: boolean }>({
    type: null,
    id: null,
    open: false,
  });

  // Build query params based on tab
  const params: any = useMemo(() => {
    const p: any = { page: filters.page, limit: filters.limit };
    if (filters.search) p.search = filters.search;
    if (filters.action) p.action = filters.action;
    if (filters.fromDate) p.fromDate = filters.fromDate;
    if (filters.toDate) p.toDate = filters.toDate;

    if (tab === "logins") {
      p.entity_type = "user";
      p.action = "login";
    } else if (tab === "orders") {
      p.entity_type = "order";
    } else if (tab === "cashbox") {
      p.entity_type = "cashbox";
    } else if (tab === "users") {
      p.entity_type = "user";
      p.excludeAction = "login";
    }
    return p;
  }, [tab, filters]);

  const { data, isLoading } = useQuery({
    queryKey: ["activity-logs", params],
    queryFn: () => api.get("activity-log", { params }).then((r) => r.data),
  });

  const logs: LogRow[] = data?.data?.logs || [];
  const rawTotal = data?.data?.total || 0;
  const total = rawTotal;

  // Quick stats for current page
  const stats = useMemo(() => {
    const s = {
      orderActions: 0,
      cashboxAmount: 0,
      logins: 0,
      users: new Set<string>(),
    };
    for (const l of logs) {
      if (l.entity_type === "order") s.orderActions++;
      if (l.entity_type === "cashbox") s.cashboxAmount += Number(l.new_value?.amount || 0);
      if (l.action === "login") s.logins++;
      if (l.user_id) s.users.add(l.user_id);
    }
    return s;
  }, [logs]);

  const clearFilters = () => {
    setFilters({ search: "", action: "", fromDate: "", toDate: "", page: 1, limit: 30 });
    setSearchInput("");
  };

  const hasFilters = !!(filters.search || filters.action || filters.fromDate || filters.toDate);

  const applySearch = () => {
    if (searchInput !== filters.search) {
      setFilters((p) => ({ ...p, search: searchInput, page: 1 }));
    }
  };

  const openTimeline = (type: string, id: string) =>
    setDrawerState({ type, id, open: true });

  const closeTimeline = () => setDrawerState((p) => ({ ...p, open: false }));

  return (
    <div className="flex flex-col text-bp-text">
      <div className="flex w-full flex-col gap-4 md:gap-[18px]">
        {/* Header */}
        <div className="flex flex-col gap-4 md:gap-[18px]">
          <div className="flex min-w-0 items-center gap-3">
            <div className="bp-primary flex size-9 shrink-0 items-center justify-center rounded-bp-in md:size-10">
              <FileText className="size-[18px] md:size-5" />
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="m-0 text-[17px] font-bold tracking-[-0.02em] text-bp-text md:text-lg">
                Tizim loglari
              </h2>
              <p className="m-0 text-[13px] leading-snug text-bp-muted">
                Barcha o'zgarishlar, kirishlar va kassa harakatlari
              </p>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => {
                    setTab(t.key);
                    setFilters((p) => ({ ...p, page: 1, action: "" }));
                  }}
                  className={`bp-focus flex h-10 flex-auto cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-seg px-2.5 text-[13px] font-semibold transition-colors md:h-9 md:flex-none md:gap-2 md:px-3.5 md:text-sm ${
                    active
                      ? "bp-primary shadow-bp-brand"
                      : "text-bp-muted hover:text-bp-text"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Stats strip */}
          <div className="grid grid-cols-2 gap-2 md:gap-2.5 lg:grid-cols-4">
            <StatCard icon={Activity} color="indigo" label="Bu sahifada" value={String(logs.length)} />
            <StatCard icon={User} color="cyan" label="Faol foydalanuvchilar" value={String(stats.users.size)} />
            <StatCard icon={ShoppingCart} color="purple" label="Buyurtma harakati" value={String(stats.orderActions)} />
            <StatCard
              icon={Wallet}
              color="emerald"
              label="Kassa harakati"
              value={`${formatPrice(stats.cashboxAmount)} so'm`}
            />
          </div>

          {/* Filters */}
          <div className="flex flex-col gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 p-2.5 md:flex-row md:flex-wrap md:items-center">
            {/* Search */}
            <div className="relative md:min-w-[220px] md:max-w-[320px] md:flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applySearch()}
                onBlur={applySearch}
                placeholder="Ism, tavsif, ID bo'yicha qidirish..."
                className="h-10 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-sm text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-12 max-md:text-base"
              />
            </div>

            <RangePicker
              value={[
                filters.fromDate ? dayjs(filters.fromDate) : null,
                filters.toDate ? dayjs(filters.toDate) : null,
              ]}
              onChange={(dates) =>
                setFilters((p) => ({
                  ...p,
                  fromDate: dates?.[0] ? dates[0].format("YYYY-MM-DD") : "",
                  toDate: dates?.[1] ? dates[1].format("YYYY-MM-DD") : "",
                  page: 1,
                }))
              }
              placeholder={["Boshlanish", "Tugash"]}
              format="YYYY-MM-DD"
              size="large"
              className="rounded-bp-ctl! max-md:h-12! max-md:w-full [&.ant-picker-focused]:border-bp-focus! [&.ant-picker-focused]:shadow-bp-ring! [&_.ant-picker-separator]:text-bp-faint! [&_.ant-picker-suffix]:text-bp-faint!"
            />

            {hasFilters && (
              <Button
                variant="danger"
                onClick={clearFilters}
                className="max-md:h-12 max-md:w-full"
              >
                <X className="w-4 h-4" />
                Tozalash
              </Button>
            )}

            <span className="self-end pr-1.5 text-[13px] font-semibold tabular-nums text-bp-muted md:ml-auto md:self-auto">
              {total} ta yozuv
            </span>
          </div>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-10 h-10 animate-spin text-bp-brand-ink" />
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-6 py-12 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
              <Clock className="size-7" />
            </span>
            <h3 className="m-0 text-base font-bold text-bp-text">
              Loglar topilmadi
            </h3>
            <p className="m-0 text-sm text-bp-muted">
              {hasFilters ? "Filtrlarni o'zgartiring" : "Hozircha loglar yo'q"}
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-bp-in border border-bp-border bg-bp-card-2">
            <div className="divide-y divide-bp-border">
              {logs.map((log) => (
                <LogCard key={log.id} log={log} onOpenTimeline={openTimeline} />
              ))}
            </div>

            <div className="flex justify-center border-t border-bp-border p-3 md:p-3.5">
              <Pagination
                className={PAGINATION_CLS}
                current={filters.page}
                total={rawTotal}
                pageSize={filters.limit}
                showSizeChanger
                onChange={(page, limit) => setFilters((p) => ({ ...p, page, limit }))}
              />
            </div>
          </div>
        )}
      </div>

      <TimelineDrawer
        open={drawerState.open}
        onClose={closeTimeline}
        entityType={drawerState.type}
        entityId={drawerState.id}
      />
    </div>
  );
};

// ============================================================================
// STAT CARD
// ============================================================================
const StatCard: React.FC<{ icon: any; color: string; label: string; value: string }> = ({
  icon: Icon,
  color,
  label,
  value,
}) => {
  // Okean ohanglari (dizayn: violet / sky / violet / emerald).
  const map: Record<string, string> = {
    indigo: TONE_SOFT.violet,
    cyan: TONE_SOFT.sky,
    purple: TONE_SOFT.violet,
    emerald: TONE_SOFT.emerald,
  };
  return (
    <div className="flex min-w-0 flex-col items-start gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 p-3 md:flex-row md:items-center md:gap-2.5">
      <div className={`flex size-8 shrink-0 items-center justify-center rounded-bp-in md:size-10 ${map[color]}`}>
        <Icon className="size-4 md:size-[19px]" />
      </div>
      <div className="min-w-0">
        <p className="m-0 text-xs uppercase leading-tight tracking-[0.05em] text-bp-muted">{label}</p>
        <p className="m-0 truncate text-[15px] font-bold tabular-nums text-bp-text">{value}</p>
      </div>
    </div>
  );
};

export default React.memo(LogsPage);
