import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Telegram WebApp `initData` imzosini tekshirish.
 *
 * ⚠️ NEGA KERAK: avval `/user/telegram/signin` `initData` ichidagi `user.id`
 * ga KO'R-KO'RONA ishonardi. Do'kon egasining Telegram ID raqamini bilgan
 * har kim `{"data":"user={\"id\":<id>}"}` yuborib, uning akkauntiga parolsiz
 * kira olardi (2026-12-03 audit, security-1).
 *
 * ALGORITM (Telegram rasmiy hujjati, "Validating data received via the Mini App"):
 *
 *   secret_key       = HMAC_SHA256(key = "WebAppData", msg = bot_token)
 *   data_check_string = hash'dan boshqa barcha `key=value` lar, kalit bo'yicha
 *                       alifbo tartibida, "\n" bilan ulangan
 *   hash             = HEX(HMAC_SHA256(key = secret_key, msg = data_check_string))
 *
 * Bir nechta token qabul qilinadi: WebApp tugmasi order-bot'dan ochiladi,
 * lekin BotFather'dagi menyu tugmasi boshqa botimizda ham bo'lishi mumkin.
 * Ikkalasi ham bizniki — qaysi biri bilan imzo to'g'ri chiqsa, o'sha yetarli.
 *
 * `auth_date` eskirgan bo'lsa ham rad etiladi: aks holda bir marta tutib
 * olingan `initData` abadiy kirish kaliti bo'lib qolardi.
 */

/** `initData` qancha vaqt amal qiladi (WebApp ochilganidan boshlab). */
export const TELEGRAM_INIT_DATA_MAX_AGE_SEC = 24 * 60 * 60;

export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  [key: string]: unknown;
}

export type TelegramInitDataResult =
  | { valid: true; user: TelegramWebAppUser; authDate: number }
  | { valid: false; reason: string };

/** `config` dagi `String(undefined)` → `'undefined'` kabi bo'sh qiymatlarni tashlaydi. */
export function usableBotTokens(tokens: Array<string | null | undefined>) {
  return tokens
    .map((t) => String(t ?? '').trim())
    .filter((t) => t && t !== 'undefined' && t !== 'null');
}

function computeHash(botToken: string, dataCheckString: string): Buffer {
  const secretKey = createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();
  return createHmac('sha256', secretKey).update(dataCheckString).digest();
}

export function verifyTelegramInitData(
  initData: string,
  botTokens: Array<string | null | undefined>,
  options: { maxAgeSec?: number; nowSec?: number } = {},
): TelegramInitDataResult {
  const tokens = usableBotTokens(botTokens);
  if (!tokens.length) {
    return { valid: false, reason: 'bot token is not configured' };
  }

  const params = new URLSearchParams(String(initData ?? ''));
  const providedHex = params.get('hash') ?? '';
  if (!/^[0-9a-f]{64}$/i.test(providedHex)) {
    return { valid: false, reason: 'hash missing or malformed' };
  }
  const provided = Buffer.from(providedHex, 'hex');

  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') pairs.push(`${key}=${value}`);
  });
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const signed = tokens.some((token) => {
    const expected = computeHash(token, dataCheckString);
    return (
      expected.length === provided.length && timingSafeEqual(expected, provided)
    );
  });
  if (!signed) {
    return { valid: false, reason: 'signature mismatch' };
  }

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { valid: false, reason: 'auth_date missing' };
  }
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const maxAgeSec = options.maxAgeSec ?? TELEGRAM_INIT_DATA_MAX_AGE_SEC;
  if (nowSec - authDate > maxAgeSec) {
    return { valid: false, reason: 'init data expired' };
  }

  let user: TelegramWebAppUser;
  try {
    user = JSON.parse(params.get('user') ?? '');
  } catch {
    return { valid: false, reason: 'user field is not valid JSON' };
  }
  const id = Number(user?.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return { valid: false, reason: 'user id missing' };
  }
  return { valid: true, user: { ...user, id }, authDate };
}
