import { createHmac } from 'crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BotApiError, TelegramBotInfo } from './telegram-bot.util';
import { TelegramBotsService } from './telegram-bots.service';
import { UserService } from 'src/api/users/users.service';
import { verifyTelegramInitData } from 'src/common/utils/telegram-init-data.util';

/**
 * TELEGRAM BOTLARNI PLATFORMADAN BOSHQARISH.
 *
 * Asosiy kafolatlar:
 *   · bazada token yo'q → env tokeni (hozirgi prod hech narsa sozlamasdan
 *     ishlayveradi);
 *   · token brauzerga HECH QACHON qaytmaydi, activity-log'ga ham yozilmaydi;
 *   · token almashtirilsa bot redeploysiz yangi token bilan qayta yoqiladi;
 *   · WebApp kirishi amaldagi token bilan tekshiriladi, env'dagi eski
 *     (sizib chiqqan) token endi qabul qilinmaydi;
 *   · `BOTS_ENABLED=false` (lokal) — polling hech qachon boshlanmaydi.
 */

// Soxta tokenlar — haqiqiy botlarga tegishli emas.
const ENV_NOTIFY = '7000000001:AAFakeEnvNotifyToken_abcdefghij0001';
const ENV_ORDER = '7000000002:AAFakeEnvOrderToken__abcdefghij0002';
const NEW_ORDER = '7000000002:AAFakeNewOrderToken__abcdefghij0003';
const OTHER_ORDER_BOT = '7000000009:AAFakeAnotherOrderBot_abcdefghi0009';
const BAD_TOKEN = '7000000002:AAFakeRevokedToken___abcdefghij0004';
const DB_ORDER = '7000000002:AAFakeDbOrderToken___abcdefghij0005';

const infoOf = (token: string): TelegramBotInfo => ({
  id: Number(token.split(':')[0]),
  username: `bot${token.split(':')[0].slice(-1)}_${token.slice(-4)}`,
  first_name: 'Test bot',
});

/** nestjs-telegraf yaratgan `Telegraf` nusxasining kerakli qismi. */
class FakeBot {
  telegram: {
    token: string;
    callApi: jest.Mock;
    sendMessage: (chatId: number, text: string) => Promise<unknown>;
  };
  botInfo?: TelegramBotInfo;
  launchTokens: string[] = [];
  stopCalls = 0;
  getMe: (token: string) => Promise<TelegramBotInfo> = async (t) => infoOf(t);
  private endPolling?: () => void;
  private failPolling?: (e: unknown) => void;

  constructor(token: string) {
    const telegram = {
      token,
      callApi: jest.fn(async (method: string) => ({ ok: true, method })),
      sendMessage(this: { callApi: jest.Mock }, chatId: number, text: string) {
        return this.callApi('sendMessage', { chat_id: chatId, text });
      },
    };
    this.telegram = telegram;
  }

  launch(_cfg: unknown, onLaunch?: () => void): Promise<void> {
    this.launchTokens.push(this.telegram.token);
    return (async () => {
      this.botInfo = await this.getMe(this.telegram.token);
      onLaunch?.();
      await new Promise<void>((resolve, reject) => {
        this.endPolling = resolve;
        this.failPolling = reject;
      });
    })();
  }

  stop(): void {
    this.stopCalls += 1;
    if (!this.endPolling) throw new Error('Bot is not running!');
    const end = this.endPolling;
    this.endPolling = undefined;
    end();
  }

  crash(error: unknown): void {
    const fail = this.failPolling;
    this.endPolling = undefined;
    this.failPolling = undefined;
    fail?.(error);
  }
}

type Row = {
  id?: string;
  kind: string;
  token: string | null;
  is_enabled: boolean;
  created_at?: number;
  updated_at?: number;
};

function makeRepo(initial: Row[] = []) {
  const store: Row[] = initial.map((r, i) => ({
    id: `00000000-0000-4000-8000-00000000000${i + 1}`,
    created_at: 1,
    updated_at: 1,
    ...r,
  }));
  let seq = store.length;
  return {
    store,
    find: jest.fn(async () => store.map((r) => ({ ...r }))),
    create: jest.fn((v: Row) => ({ ...v })),
    save: jest.fn(async (v: Row) => {
      if (!v.id) {
        seq += 1;
        const row = {
          ...v,
          id: `00000000-0000-4000-8000-0000000000${String(seq).padStart(2, '0')}`,
          created_at: 2,
          updated_at: 2,
        };
        store.push(row);
        return { ...row };
      }
      const i = store.findIndex((r) => r.id === v.id);
      store[i] = { ...v, updated_at: 3 };
      return { ...store[i] };
    }),
  };
}

class TestService extends TelegramBotsService {
  envValue = {
    botsEnabled: true,
    tokens: { notify: ENV_NOTIFY, order: ENV_ORDER },
    webAppUrl: 'https://beepost.uz/admin/bot',
  };
  probe = jest.fn(async (token: string) => infoOf(token));
  protected env() {
    return this.envValue;
  }
  protected probeToken(token: string) {
    return this.probe(token);
  }
}

async function setup(
  opts: { rows?: Row[]; botsEnabled?: boolean; boot?: boolean } = {},
) {
  const repo = makeRepo(opts.rows);
  const activityLog = { log: jest.fn(async () => undefined) };
  const notifyBot = new FakeBot(ENV_NOTIFY);
  const orderBot = new FakeBot(ENV_ORDER);
  const svc = new TestService(
    repo as never,
    activityLog as never,
    notifyBot as never,
    orderBot as never,
  );
  if (opts.botsEnabled === false) svc.envValue.botsEnabled = false;
  await svc.onModuleInit();
  if (opts.boot !== false) {
    svc.onApplicationBootstrap();
    await settle(svc);
  }
  return { svc, repo, activityLog, notifyBot, orderBot };
}

/** Navbatdagi (start/stop) amallar tugashini kutadi. */
async function settle(svc: TelegramBotsService) {
  const slots = (svc as unknown as {
    slots: Record<string, { queue: Promise<unknown> }>;
  }).slots;
  await flush();
  await Promise.all(Object.values(slots).map((s) => s.queue));
  await flush();
}

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  await new Promise((r) => setImmediate(r));
};

const ADMIN = { id: 'admin-1', role: 'superadmin' } as never;

afterEach(() => jest.restoreAllMocks());

describe('TelegramBotsService — orqaga moslik (env)', () => {
  it('bazada sozlama yo‘q → env tokenlari bilan ikkala bot ishga tushadi', async () => {
    const { svc, notifyBot, orderBot } = await setup();
    expect(notifyBot.launchTokens).toEqual([ENV_NOTIFY]);
    expect(orderBot.launchTokens).toEqual([ENV_ORDER]);

    const [notify, order] = await svc.list();
    expect(notify).toMatchObject({
      kind: 'notify',
      status: 'running',
      is_enabled: true,
      token_set: true,
      token_source: 'env',
      token_last4: '0001',
      bots_enabled_env: true,
      add_to_group_url: `https://t.me/${infoOf(ENV_NOTIFY).username}?startgroup=beepost`,
    });
    expect(order).toMatchObject({
      status: 'running',
      token_source: 'env',
      web_app_url: 'https://beepost.uz/admin/bot',
      add_to_group_url: null,
    });
    expect(svc.getWebAppVerificationTokens()).toEqual([ENV_ORDER, ENV_NOTIFY]);
  });

  it('BOTS_ENABLED=false → polling hech qachon boshlanmaydi', async () => {
    const { svc, notifyBot, orderBot } = await setup({ botsEnabled: false });
    expect(notifyBot.launchTokens).toEqual([]);
    expect(orderBot.launchTokens).toEqual([]);
    expect((await svc.get('notify')).status).toBe('env_disabled');

    // Qayta ishga tushirish ham, token almashtirish ham pollingni ochmaydi.
    await svc.restart('order', ADMIN);
    const res = await svc.update('order', { token: NEW_ORDER }, ADMIN);
    expect(res.status).toBe('env_disabled');
    expect(res.token_source).toBe('db');
    expect(orderBot.launchTokens).toEqual([]);
  });
});

describe('TelegramBotsService — token hech qachon tashqariga chiqmaydi', () => {
  it('ommaviy ko‘rinish va activity-log’da token qiymati yo‘q', async () => {
    const { svc, activityLog } = await setup({
      rows: [{ kind: 'order', token: DB_ORDER, is_enabled: true }],
    });
    await svc.update('order', { token: NEW_ORDER }, ADMIN);
    await svc.restart('notify', ADMIN);

    const views = JSON.stringify(await svc.list());
    for (const t of [ENV_NOTIFY, ENV_ORDER, NEW_ORDER, DB_ORDER]) {
      expect(views).not.toContain(t);
      expect(views).not.toContain(t.split(':')[1]);
    }
    const logs = JSON.stringify(activityLog.log.mock.calls);
    for (const t of [ENV_NOTIFY, ENV_ORDER, NEW_ORDER, DB_ORDER]) {
      expect(logs).not.toContain(t.split(':')[1]);
    }
    expect(activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({
        entity_type: 'telegram_bot',
        action: 'telegram_bot_updated',
        new_value: expect.objectContaining({
          masked_fields: ['token'],
          token_last4: '0003',
        }),
        user: ADMIN,
      }),
    );
  });

  it('ishga tushish xatosi matnidan token yashiriladi', async () => {
    const { svc, orderBot } = await setup();
    orderBot.crash(
      new Error(`request to https://api.telegram.org/bot${ENV_ORDER}/getUpdates failed, reason: socket hang up`),
    );
    await flush();
    const view = await svc.get('order');
    expect(view.status).toBe('error');
    expect(view.error_kind).toBe('network');
    expect(view.last_error).not.toContain(ENV_ORDER.split(':')[1]);
    expect(view.last_error).toContain('<token>');
    // Tarmoq xatosi — avtomatik qayta urinish rejalashtirilgan.
    expect(view.retry_at).not.toBeNull();
    await svc.update('order', { is_enabled: false }, ADMIN); // taymerni tozalaydi
  });
});

describe('TelegramBotsService — token almashtirish (redeploysiz)', () => {
  it('yangi token: getMe tekshiruvi → bazaga → polling yangi token bilan', async () => {
    const { svc, repo, orderBot, notifyBot } = await setup();
    const res = await svc.update('order', { token: `  ${NEW_ORDER}  ` }, ADMIN);

    expect(svc.probe).toHaveBeenCalledWith(NEW_ORDER);
    expect(repo.store).toEqual([
      expect.objectContaining({ kind: 'order', token: NEW_ORDER, is_enabled: true }),
    ]);
    expect(orderBot.stopCalls).toBe(1);
    expect(orderBot.launchTokens).toEqual([ENV_ORDER, NEW_ORDER]);
    expect(orderBot.telegram.token).toBe(NEW_ORDER);
    // Ikkinchi botga tegilmadi.
    expect(notifyBot.launchTokens).toEqual([ENV_NOTIFY]);
    expect(res).toMatchObject({
      status: 'running',
      token_source: 'db',
      token_last4: '0003',
      bot_changed: false, // o'sha bot, yangi token (BotFather revoke)
    });
  });

  it('bo‘sh token — eski token saqlanadi', async () => {
    const { svc, repo, orderBot } = await setup({
      rows: [{ kind: 'order', token: NEW_ORDER, is_enabled: true }],
    });
    await svc.update('order', { token: '   ', is_enabled: true }, ADMIN);
    expect(svc.probe).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
    expect(repo.store[0].token).toBe(NEW_ORDER);
    expect(orderBot.launchTokens).toEqual([NEW_ORDER]);
  });

  it('boshqa botga o‘tilsa `bot_changed` qaytadi va logga yoziladi', async () => {
    const { svc, activityLog } = await setup();
    const res = await svc.update('order', { token: OTHER_ORDER_BOT }, ADMIN);
    expect(res.bot_changed).toBe(true);
    expect(activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({
        new_value: expect.objectContaining({ bot_changed: true }),
      }),
    );
  });

  it('Telegram rad etgan token saqlanmaydi, bot eski token bilan ishlayveradi', async () => {
    const { svc, repo, orderBot } = await setup();
    svc.probe.mockRejectedValueOnce(new BotApiError(401, 'Unauthorized'));
    await expect(
      svc.update('order', { token: BAD_TOKEN }, ADMIN),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
    expect(orderBot.launchTokens).toEqual([ENV_ORDER]);
    expect((await svc.get('order')).status).toBe('running');
  });

  it('noto‘g‘ri format — Telegram’ga so‘rov ham ketmaydi', async () => {
    const { svc } = await setup();
    await expect(
      svc.update('order', { token: 'not-a-token' }, ADMIN),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(svc.probe).not.toHaveBeenCalled();
  });

  it('ikkinchi botning tokeni qabul qilinmaydi (ikkalasi bir botda 409 beradi)', async () => {
    const { svc } = await setup();
    await expect(
      svc.update('order', { token: ENV_NOTIFY }, ADMIN),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(svc.probe).not.toHaveBeenCalled();
  });

  it('noma’lum bot turi — 404', async () => {
    const { svc } = await setup();
    await expect(svc.update('admin', { is_enabled: false })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('TelegramBotsService — yoqish / o‘chirish / qayta ishga tushirish', () => {
  it('o‘chirilganda polling to‘xtaydi va chiquvchi xabar ham ketmaydi', async () => {
    const { svc, notifyBot, activityLog } = await setup();
    const res = await svc.update('notify', { is_enabled: false }, ADMIN);
    expect(res.status).toBe('disabled');
    expect(res.is_enabled).toBe(false);
    expect(notifyBot.stopCalls).toBe(1);

    await expect(notifyBot.telegram.sendMessage(-100, 'salom')).rejects.toThrow(
      /o'chirilgan/,
    );
    expect(activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({
        old_value: expect.objectContaining({ is_enabled: true }),
        new_value: expect.not.objectContaining({ masked_fields: expect.anything() }),
      }),
    );

    // Qayta yoqish — env tokeni bilan yana ishga tushadi, xabar ketadi.
    const on = await svc.update('notify', { is_enabled: true }, ADMIN);
    expect(on.status).toBe('running');
    expect(notifyBot.launchTokens).toEqual([ENV_NOTIFY, ENV_NOTIFY]);
    await expect(notifyBot.telegram.sendMessage(-100, 'salom')).resolves.toBeTruthy();
  });

  it('o‘chirilgan bot startda ishga tushmaydi', async () => {
    const { svc, orderBot } = await setup({
      rows: [{ kind: 'order', token: null, is_enabled: false }],
    });
    expect(orderBot.launchTokens).toEqual([]);
    const view = await svc.get('order');
    expect(view).toMatchObject({ status: 'disabled', token_source: 'env' });
  });

  it('qayta ishga tushirish: to‘xtatib qayta yoqadi va logga yozadi', async () => {
    const { svc, orderBot, repo, activityLog } = await setup();
    const res = await svc.restart('order', ADMIN);
    expect(res.status).toBe('running');
    expect(orderBot.stopCalls).toBe(1);
    expect(orderBot.launchTokens).toEqual([ENV_ORDER, ENV_ORDER]);
    // activity_log.entity_id — uuid: env tokenida ham qator yaratiladi
    // (token null → env, yoqilgan — xatti-harakat o'zgarmaydi).
    expect(repo.store).toEqual([
      expect.objectContaining({ kind: 'order', token: null, is_enabled: true }),
    ]);
    expect(activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'telegram_bot_restarted',
        entity_id: repo.store[0].id,
      }),
    );
    expect(svc.getWebAppVerificationTokens()).toEqual([ENV_ORDER, ENV_NOTIFY]);
  });

  it('token rad etilsa (401) — xato ko‘rsatiladi, qayta urinilmaydi', async () => {
    const repo = makeRepo();
    const notifyBot = new FakeBot(ENV_NOTIFY);
    const orderBot = new FakeBot(ENV_ORDER);
    orderBot.getMe = async () => {
      throw new BotApiError(401, 'Unauthorized');
    };
    const svc = new TestService(
      repo as never,
      { log: jest.fn() } as never,
      notifyBot as never,
      orderBot as never,
    );
    await svc.onModuleInit();
    svc.onApplicationBootstrap();
    await settle(svc);
    const view = await svc.get('order');
    expect(view).toMatchObject({
      status: 'error',
      error_kind: 'token_rejected',
      error_status: 401,
      retry_at: null,
    });
    expect((await svc.get('notify')).status).toBe('running');
  });

  it('holatni tekshirish: getMe natijasi `last_check` da', async () => {
    const { svc } = await setup();
    svc.probe.mockRejectedValueOnce(new BotApiError(401, 'Unauthorized'));
    const bad = await svc.check('notify');
    expect(bad.last_check).toMatchObject({ ok: false, error_kind: 'token_rejected' });
    const ok = await svc.check('notify');
    expect(ok.last_check).toMatchObject({ ok: true, error_kind: null });
    expect(ok.username).toBe(infoOf(ENV_NOTIFY).username);
  });
});

describe('Telegram WebApp kirishi amaldagi token bilan tekshiriladi', () => {
  const NOW = Math.floor(Date.now() / 1000);
  function signInitData(botToken: string) {
    const fields: Record<string, string> = {
      query_id: 'AAH-test',
      user: JSON.stringify({ id: 987654321, first_name: 'Ali' }),
      auth_date: String(NOW - 60),
    };
    const dataCheckString = Object.keys(fields)
      .sort()
      .map((k) => `${k}=${fields[k]}`)
      .join('\n');
    const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
    const hash = createHmac('sha256', secret).update(dataCheckString).digest('hex');
    return new URLSearchParams({ ...fields, hash }).toString();
  }

  it('token almashtirilgach yangi token bilan kirish ishlaydi, eski env tokeni rad etiladi', async () => {
    const { svc } = await setup();
    await svc.update('order', { token: NEW_ORDER }, ADMIN);
    const tokens = svc.getWebAppVerificationTokens();
    expect(tokens).toEqual([NEW_ORDER, ENV_NOTIFY]);
    expect(verifyTelegramInitData(signInitData(NEW_ORDER), tokens).valid).toBe(true);
    // Sizib chiqqan eski token bilan yasalgan initData — rad.
    expect(verifyTelegramInitData(signInitData(ENV_ORDER), tokens).valid).toBe(false);
  });

  it('UserService.verifiedTelegramUser TelegramBotsService tokenlarini ishlatadi', async () => {
    const { svc } = await setup();
    await svc.update('order', { token: NEW_ORDER }, ADMIN);
    const users = Object.create(UserService.prototype) as UserService;
    const internals = users as unknown as {
      telegramBots: TelegramBotsService;
      logger: { warn: jest.Mock };
      verifiedTelegramUser: (d: { data: string }) => { id: number };
    };
    internals.telegramBots = svc;
    internals.logger = { warn: jest.fn() };

    expect(internals.verifiedTelegramUser({ data: signInitData(NEW_ORDER) }).id).toBe(
      987654321,
    );
    expect(() =>
      internals.verifiedTelegramUser({ data: signInitData(ENV_ORDER) }),
    ).toThrow(/tasdiqlanmadi/);
  });
});
