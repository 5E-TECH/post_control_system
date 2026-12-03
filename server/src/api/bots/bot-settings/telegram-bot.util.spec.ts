import {
  addToGroupUrl,
  BotApiError,
  botIdOfToken,
  classifyBotError,
  isUsableBotToken,
  isValidBotTokenFormat,
  redactBotToken,
  tokenLast4,
} from './telegram-bot.util';

// Soxta tokenlar — haqiqiy botga tegishli emas.
const TOKEN = '7000000001:AAFakeTokenForUnitTests_abcdefghijk1';

describe('telegram-bot.util', () => {
  it('yangi token formatini qat’iy tekshiradi', () => {
    expect(isValidBotTokenFormat(TOKEN)).toBe(true);
    expect(isValidBotTokenFormat(` ${TOKEN} `)).toBe(true);
    expect(isValidBotTokenFormat('7000000001:short')).toBe(false);
    expect(isValidBotTokenFormat('abc:AAFakeTokenForUnitTests_abcdefghijk1')).toBe(false);
    expect(isValidBotTokenFormat('')).toBe(false);
  });

  it('env qiymati uchun yumshoq tekshiruv: undefined va placeholder rad', () => {
    expect(isUsableBotToken(TOKEN)).toBe(true);
    // Prodda ishlab turgan, lekin qat'iy formatga sig'maydigan token ham
    // ishlatilaveradi — aks holda deploydan keyin bot jimgina o'chardi.
    expect(isUsableBotToken('123:legacy')).toBe(true);
    expect(isUsableBotToken('undefined')).toBe(false);
    expect(isUsableBotToken(String(undefined))).toBe(false);
    expect(isUsableBotToken('replace_me')).toBe(false);
    expect(isUsableBotToken('123456:your_token_here')).toBe(false);
    expect(isUsableBotToken('')).toBe(false);
  });

  it('bot id va oxirgi 4 belgi', () => {
    expect(botIdOfToken(TOKEN)).toBe('7000000001');
    expect(botIdOfToken('nope')).toBeNull();
    expect(tokenLast4(TOKEN)).toBe('ijk1');
    expect(tokenLast4(null)).toBeNull();
  });

  it('xato matnidan tokenni yashiradi (URL ichida ham)', () => {
    const msg = `request to https://api.telegram.org/bot${TOKEN}/getMe failed`;
    const out = redactBotToken(msg);
    expect(out).not.toContain(TOKEN);
    expect(out).not.toContain('AAFakeTokenForUnitTests');
    expect(out).toContain('<token>');
    // Formatga sig'maydigan, lekin ma'lum token ham yashiriladi.
    expect(redactBotToken('x 123:legacy-secret y', ['123:legacy-secret'])).toBe(
      'x <token> y',
    );
  });

  it('xato turlarini ajratadi', () => {
    expect(classifyBotError(new BotApiError(401, 'Unauthorized')).kind).toBe(
      'token_rejected',
    );
    expect(classifyBotError(new BotApiError(404, 'Not Found')).kind).toBe(
      'token_rejected',
    );
    expect(classifyBotError(new BotApiError(409, 'Conflict')).kind).toBe(
      'conflict',
    );
    expect(classifyBotError(new BotApiError(429, 'Too Many')).kind).toBe(
      'telegram_error',
    );
    // Telegraf TelegramError: `code` getter + `response.error_code`.
    expect(
      classifyBotError({ response: { error_code: 401 }, message: '401' }).kind,
    ).toBe('token_rejected');
    expect(
      classifyBotError(Object.assign(new Error('x'), { name: 'TimeoutError' }))
        .kind,
    ).toBe('timeout');
    expect(
      classifyBotError(
        Object.assign(new Error('getaddrinfo ENOTFOUND api.telegram.org'), {
          code: 'ENOTFOUND',
        }),
      ).kind,
    ).toBe('network');
    expect(classifyBotError(new Error('boom')).kind).toBe('unknown');
  });

  it('guruhga qo‘shish havolasi', () => {
    expect(addToGroupUrl('beepost_bot')).toBe(
      'https://t.me/beepost_bot?startgroup=beepost',
    );
    expect(addToGroupUrl(null)).toBeNull();
  });
});
