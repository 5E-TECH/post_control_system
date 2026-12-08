/**
 * «Sozlamalar → Telegram botlar» sahifasi uchun sof yordamchilar
 * (sahifa matn va rangni shu yerdan oladi; testlanadi).
 *
 * Backend: `GET /telegram-bots` (server/src/api/bots/bot-settings). Token
 * HECH QACHON kelmaydi — faqat `token_set`, `token_source`, `token_last4`.
 */

export type TelegramBotKind = "notify" | "order";

export type TelegramBotStatus =
  | "running"
  | "starting"
  | "stopping"
  | "stopped"
  | "disabled"
  | "no_token"
  | "error"
  | "env_disabled";

export type TelegramBotErrorKind =
  | "token_rejected"
  | "conflict"
  | "timeout"
  | "network"
  | "telegram_error"
  | "unknown";

export type TelegramBotTokenSource = "db" | "env" | "none";

export interface TelegramBotCheck {
  ok: boolean;
  at: number;
  error_kind: TelegramBotErrorKind | null;
  error: string | null;
}

export interface TelegramBotView {
  kind: TelegramBotKind;
  label: string;
  is_enabled: boolean;
  token_set: boolean;
  token_source: TelegramBotTokenSource;
  token_last4: string | null;
  env_token_set: boolean;
  bots_enabled_env: boolean;
  status: TelegramBotStatus;
  username: string | null;
  bot_id: number | null;
  first_name: string | null;
  started_at: number | null;
  error_kind: TelegramBotErrorKind | null;
  error_status: number | null;
  last_error: string | null;
  error_at: number | null;
  last_check: TelegramBotCheck | null;
  retry_at: number | null;
  bot_url: string | null;
  add_to_group_url: string | null;
  web_app_url: string | null;
  updated_at: number | null;
}

export interface UpdateTelegramBotPayload {
  token?: string;
  is_enabled?: boolean;
}

export type StatusTone = "success" | "processing" | "default" | "warning" | "error";

export const STATUS_LOOK: Record<TelegramBotStatus, { label: string; tone: StatusTone }> = {
  running: { label: "Ishlayapti", tone: "success" },
  starting: { label: "Ishga tushmoqda", tone: "processing" },
  stopping: { label: "To'xtatilmoqda", tone: "processing" },
  stopped: { label: "To'xtatilgan", tone: "default" },
  disabled: { label: "O'chirilgan", tone: "default" },
  no_token: { label: "Token yo'q", tone: "warning" },
  error: { label: "Xato", tone: "error" },
  env_disabled: { label: "Serverda o'chirilgan", tone: "default" },
};

export const statusLook = (status: string) =>
  STATUS_LOOK[status as TelegramBotStatus] ?? { label: status, tone: "default" as StatusTone };

/** Nosozlik turi → oddiy tilda sabab va keyingi qadam. */
export const ERROR_TEXT: Record<TelegramBotErrorKind, string> = {
  token_rejected:
    "Telegram tokenni rad etdi. BotFather'da token yangilangan bo'lsa, yangisini shu yerga kiriting va saqlang.",
  conflict:
    "Shu bot boshqa joyda ham ishga tushirilgan (ikkinchi server yoki lokal nusxa). Ortiqchasini to'xtatib, «Qayta ishga tushirish»ni bosing.",
  timeout: "Telegram vaqtida javob bermadi. Server o'zi qayta urinadi.",
  network: "Server Telegram'ga ulana olmadi. Aloqa tiklansa bot o'zi qayta ishga tushadi.",
  telegram_error: "Telegram xato qaytardi. Server o'zi qayta urinadi.",
  unknown: "Kutilmagan xato. «Qayta ishga tushirish»ni bosib ko'ring.",
};

export const errorText = (kind: string | null | undefined): string | null =>
  kind ? (ERROR_TEXT[kind as TelegramBotErrorKind] ?? ERROR_TEXT.unknown) : null;

export const TOKEN_SOURCE_TEXT: Record<TelegramBotTokenSource, string> = {
  db: "platformada kiritilgan",
  env: "server sozlamasidan (.env)",
  none: "kiritilmagan",
};

/**
 * Saqlash so'rovi. Bo'sh token YUBORILMAYDI — eski token saqlanadi (forma
 * tokenni ko'rsatmaydi, bo'sh maydon «o'zgartirmayman» degani). Faqat
 * haqiqatan o'zgargan maydonlar yuboriladi.
 */
export const buildUpdatePayload = (
  current: Pick<TelegramBotView, "is_enabled">,
  form: { token?: string | null; is_enabled?: boolean },
): UpdateTelegramBotPayload | null => {
  const payload: UpdateTelegramBotPayload = {};
  const token = (form.token ?? "").trim();
  if (token) payload.token = token;
  if (typeof form.is_enabled === "boolean" && form.is_enabled !== current.is_enabled) {
    payload.is_enabled = form.is_enabled;
  }
  return Object.keys(payload).length ? payload : null;
};

/** Holat o'zgarib turgan payt — sahifa tez-tez yangilanadi. */
export const isTransitional = (bot: Pick<TelegramBotView, "status" | "retry_at">) =>
  bot.status === "starting" || bot.status === "stopping" || bot.retry_at !== null;

/** «Qayta ishga tushirish» ma'noli bo'lgan holatlar. */
export const canRestart = (bot: Pick<TelegramBotView, "status" | "is_enabled" | "token_set" | "bots_enabled_env">) =>
  bot.bots_enabled_env && bot.is_enabled && bot.token_set && bot.status !== "starting" && bot.status !== "stopping";
