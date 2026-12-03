/**
 * TELEGRAM BOTLAR — sof yordamchilar (Nest/DB'siz, testlanadi).
 *
 * Elchi pochtadagi bot diagnostikasi (`bot-runtime.service.ts`,
 * `bot-transport.service.ts`) naqshi: getMe xatosi turga ajratiladi,
 * placeholder token ishlatilmaydi, xato matnidan token har doim
 * yashiriladi. Farqi: Elchi'da token faqat env'dan o'qiladi, BeePost'da
 * superadmin uni platformadan almashtiradi (`telegram_bot_settings`).
 */

/** Platformadagi botlar: guruh xabarnoma boti va buyurtma boti. */
export const TELEGRAM_BOT_KINDS = ['notify', 'order'] as const;
export type TelegramBotKind = (typeof TELEGRAM_BOT_KINDS)[number];

export function isTelegramBotKind(value: unknown): value is TelegramBotKind {
  return (
    typeof value === 'string' &&
    (TELEGRAM_BOT_KINDS as readonly string[]).includes(value)
  );
}

export const TELEGRAM_BOT_LABELS: Record<TelegramBotKind, string> = {
  notify: 'Guruh xabarnoma boti',
  order: 'Buyurtma boti',
};

/**
 * BotFather tokeni: `<bot_id>:<secret>`. Secret qismi amalda 35 belgi;
 * chegara kengroq qoldirildi (Telegram formatni o'zgartirsa ham sig'sin).
 */
export const BOT_TOKEN_RE = /^(\d{5,20}):([A-Za-z0-9_-]{30,64})$/;

/** Matndagi har qanday token ko'rinishidagi qism (xato matnlari uchun). */
const TOKEN_IN_TEXT_RE = /\d{5,20}:[A-Za-z0-9_-]{30,64}/g;

const text = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';

/** Platformadan YANGI kiritilayotgan token formati to'g'rimi (qat'iy tekshiruv). */
export function isValidBotTokenFormat(token: unknown): boolean {
  return BOT_TOKEN_RE.test(text(token));
}

/**
 * Ishlatsa bo'ladigan tokenmi (env va bazadagi qiymat uchun). `config` dagi
 * `String(undefined)` → `'undefined'` va `.env.example` dagi placeholderlar
 * (`replace_me`, `your_token` ...) rad etiladi — aks holda bot har startda
 * Telegram'dan 401 olib yotardi.
 *
 * ⚠️ Ataylab YUMSHOQ (qat'iy `BOT_TOKEN_RE` emas): prodda ishlab turgan env
 * tokeni format tekshiruvidan o'tmay qolsa, bot deploydan keyin jimgina
 * o'chib qolardi.
 */
export function isUsableBotToken(token: unknown): boolean {
  const value = text(token);
  if (!value || value === 'undefined' || value === 'null') return false;
  if (!value.includes(':')) return false;
  return !/replace|change|placeholder|your[_-]?token|example|xxx/i.test(value);
}

/** Token egasi bot id'si (`123456:ABC…` → `'123456'`), bo'lmasa `null`. */
export function botIdOfToken(token: unknown): string | null {
  const id = text(token).split(':')[0];
  return /^\d{5,20}$/.test(id) ? id : null;
}

/** Brauzerga faqat oxirgi 4 belgi chiqadi — qaysi token turganini tanish uchun. */
export function tokenLast4(token: unknown): string | null {
  const value = text(token);
  return value.length >= 8 ? value.slice(-4) : null;
}

/**
 * Matndan tokenni olib tashlaydi. Telegraf/fetch xatolari URL'ni
 * (`https://api.telegram.org/bot<token>/getMe`) o'z ichiga olishi mumkin —
 * bu matn logga, activity-log'ga va superadmin brauzeriga boradi.
 */
export function redactBotToken(
  input: unknown,
  tokens: Array<string | null | undefined> = [],
): string {
  let out = String(input ?? '').replace(TOKEN_IN_TEXT_RE, '<token>');
  for (const token of tokens) {
    const value = text(token);
    if (value.length >= 8) out = out.split(value).join('<token>');
  }
  return out;
}

/** Matnni `max` belgigacha qisqartiradi. */
export function clipText(input: string, max = 200): string {
  return input.length > max ? `${input.slice(0, max - 1)}…` : input;
}

/**
 * Nosozlik turi (UI shu bo'yicha o'zbekcha tushuntiradi):
 *  - token_rejected — Telegram tokenni rad etdi (401/404): BotFather'dan
 *    yangi token olib kiritish kerak;
 *  - conflict — shu bot boshqa joyda ham ishlayapti (409: ikkinchi server,
 *    lokal nusxa yoki webhook);
 *  - timeout / network — server Telegram'ga ulana olmadi;
 *  - telegram_error — Telegram boshqa xato qaytardi (429, 5xx ...);
 *  - unknown — kutilmagan xato.
 */
export const BOT_ERROR_KINDS = [
  'token_rejected',
  'conflict',
  'timeout',
  'network',
  'telegram_error',
  'unknown',
] as const;
export type BotErrorKind = (typeof BOT_ERROR_KINDS)[number];

const TIMEOUT_RE =
  /aborted due to timeout|timed? ?out|ETIMEDOUT|UND_ERR_(CONNECT|HEADERS|BODY)_TIMEOUT/i;
const NETWORK_RE =
  /fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|EPIPE|socket|network/i;

/** Telegram Bot API javobidagi xato (getMe probe va Telegraf `TelegramError`). */
export class BotApiError extends Error {
  constructor(
    readonly code: number,
    readonly description: string,
  ) {
    super(`${code}: ${description}`);
    this.name = 'BotApiError';
  }
}

export function classifyBotError(error: unknown): {
  kind: BotErrorKind;
  status: number | null;
} {
  const e = (error && typeof error === 'object' ? error : {}) as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
    response?: { error_code?: unknown };
  };
  // Telegraf `TelegramError`: `code` = HTTP status, `response.error_code`.
  const status =
    typeof e.code === 'number'
      ? e.code
      : typeof e.response?.error_code === 'number'
        ? e.response.error_code
        : null;
  if (status !== null) {
    if (status === 401 || status === 404) {
      return { kind: 'token_rejected', status };
    }
    if (status === 409) return { kind: 'conflict', status };
    return { kind: 'telegram_error', status };
  }
  if (e.name === 'TimeoutError' || e.name === 'AbortError') {
    return { kind: 'timeout', status: null };
  }
  const message = `${typeof e.message === 'string' ? e.message : String(error)} ${
    typeof e.code === 'string' ? e.code : ''
  }`;
  if (TIMEOUT_RE.test(message)) return { kind: 'timeout', status: null };
  if (NETWORK_RE.test(message) || e.name === 'FetchError') {
    return { kind: 'network', status: null };
  }
  return { kind: 'unknown', status: null };
}

/** Vaqtinchalik xato — o'zi tiklanishi mumkin, avtomatik qayta urinish ma'noli. */
export function isTransientBotError(kind: BotErrorKind): boolean {
  return kind === 'timeout' || kind === 'network' || kind === 'telegram_error';
}

export interface TelegramBotInfo {
  id: number;
  username: string | null;
  first_name: string | null;
}

/**
 * Token bilan `getMe` — bot nusxasiga TEGMAYDI (polling ham, jimlatilgan
 * `callApi` ham ishlatilmaydi). Yangi tokenni saqlashdan oldin tekshirish
 * va «Holatni tekshirish» tugmasi uchun.
 *
 * Telegram javob bersa `BotApiError(code, description)` otadi; javob
 * kelmasa — fetch xatosi (timeout/network) o'zi otiladi.
 */
export async function fetchTelegramBotInfo(
  token: string,
  timeoutMs = 8_000,
): Promise<TelegramBotInfo> {
  const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
    method: 'GET',
    signal: AbortSignal.timeout(timeoutMs),
  });
  let body: {
    ok?: boolean;
    result?: { id?: unknown; username?: unknown; first_name?: unknown };
    description?: unknown;
    error_code?: unknown;
  } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    body = {};
  }
  if (!res.ok || !body.ok || !body.result) {
    throw new BotApiError(
      typeof body.error_code === 'number' ? body.error_code : res.status,
      typeof body.description === 'string'
        ? body.description
        : `HTTP ${res.status}`,
    );
  }
  const id = Number(body.result.id);
  return {
    id,
    username:
      typeof body.result.username === 'string' ? body.result.username : null,
    first_name:
      typeof body.result.first_name === 'string'
        ? body.result.first_name
        : null,
  };
}

/** Guruhga qo'shish havolasi (`/start beepost` — guruhda salomlashish). */
export function addToGroupUrl(username: string | null): string | null {
  return username ? `https://t.me/${username}?startgroup=beepost` : null;
}

export function botUrl(username: string | null): string | null {
  return username ? `https://t.me/${username}` : null;
}
