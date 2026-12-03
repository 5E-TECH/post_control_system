import { createHmac } from 'crypto';
import {
  TELEGRAM_INIT_DATA_MAX_AGE_SEC,
  usableBotTokens,
  verifyTelegramInitData,
} from './telegram-init-data.util';

const ORDER_BOT = '111111:order-bot-test-token';
const NOTIFY_BOT = '222222:notify-bot-test-token';
const NOW = 1_800_000_000;

/** Telegram'ning o'zi qanday imzolasa, xuddi shunday imzolaydi. */
function signInitData(fields: Record<string, string>, botToken: string) {
  const dataCheckString = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = createHmac('sha256', secret)
    .update(dataCheckString)
    .digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

const fields = (over: Record<string, string> = {}) => ({
  query_id: 'AAH-test',
  user: JSON.stringify({ id: 987654321, first_name: 'Ali' }),
  auth_date: String(NOW - 60),
  ...over,
});

describe('verifyTelegramInitData', () => {
  it("to'g'ri imzolangan initData'dan foydalanuvchini qaytaradi", () => {
    const res = verifyTelegramInitData(
      signInitData(fields(), ORDER_BOT),
      [ORDER_BOT],
      { nowSec: NOW },
    );
    expect(res).toEqual({
      valid: true,
      user: { id: 987654321, first_name: 'Ali' },
      authDate: NOW - 60,
    });
  });

  it('ikkinchi botimiz imzosini ham qabul qiladi', () => {
    const res = verifyTelegramInitData(
      signInitData(fields(), NOTIFY_BOT),
      [ORDER_BOT, NOTIFY_BOT],
      { nowSec: NOW },
    );
    expect(res.valid).toBe(true);
  });

  /** ⚠️ Asosiy hujum: imzosiz, faqat begona `user.id` bilan kirish. */
  it('imzosiz initData rad etiladi', () => {
    const forged = new URLSearchParams({
      user: JSON.stringify({ id: 987654321 }),
    }).toString();
    const res = verifyTelegramInitData(forged, [ORDER_BOT], { nowSec: NOW });
    expect(res).toEqual({ valid: false, reason: 'hash missing or malformed' });
  });

  it('imzodan keyin user.id almashtirilsa rad etiladi', () => {
    const signed = new URLSearchParams(signInitData(fields(), ORDER_BOT));
    signed.set('user', JSON.stringify({ id: 111, first_name: 'Ali' }));
    const res = verifyTelegramInitData(signed.toString(), [ORDER_BOT], {
      nowSec: NOW,
    });
    expect(res).toEqual({ valid: false, reason: 'signature mismatch' });
  });

  it('begona bot tokeni bilan imzolangan initData rad etiladi', () => {
    const res = verifyTelegramInitData(
      signInitData(fields(), '999:attacker-bot'),
      [ORDER_BOT, NOTIFY_BOT],
      { nowSec: NOW },
    );
    expect(res).toEqual({ valid: false, reason: 'signature mismatch' });
  });

  it('eskirgan initData rad etiladi', () => {
    const old = fields({
      auth_date: String(NOW - TELEGRAM_INIT_DATA_MAX_AGE_SEC - 1),
    });
    const res = verifyTelegramInitData(
      signInitData(old, ORDER_BOT),
      [ORDER_BOT],
      { nowSec: NOW },
    );
    expect(res).toEqual({ valid: false, reason: 'init data expired' });
  });

  it("token sozlanmagan bo'lsa hech narsa qabul qilinmaydi", () => {
    const res = verifyTelegramInitData(
      signInitData(fields(), 'undefined'),
      ['undefined', '', null],
      { nowSec: NOW },
    );
    expect(res).toEqual({
      valid: false,
      reason: 'bot token is not configured',
    });
  });

  it("user maydoni bo'lmasa rad etiladi", () => {
    const noUser = fields();
    delete (noUser as Record<string, string>).user;
    const res = verifyTelegramInitData(
      signInitData(noUser, ORDER_BOT),
      [ORDER_BOT],
      { nowSec: NOW },
    );
    expect(res.valid).toBe(false);
  });
});

describe('usableBotTokens', () => {
  it("config'dagi 'undefined' va bo'sh qiymatlarni tashlaydi", () => {
    expect(
      usableBotTokens(['undefined', ' ', null, undefined, 'null', ORDER_BOT]),
    ).toEqual([ORDER_BOT]);
  });
});
