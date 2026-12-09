import { ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Roles, Status } from 'src/common/enums';
import config from 'src/config';
import { UserEntity } from 'src/core/entity/users.entity';
import {
  JwtGuard,
  invalidateUserState,
} from 'src/common/guards/jwt-auth.guard';
import {
  ALLOW_PENDING_PASSWORD_CHANGE_KEY,
  AllowPendingPasswordChange,
  PASSWORD_CHANGE_REQUIRED,
} from 'src/common/utils/password-change.util';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { UserService } from './users.service';
import { UsersController } from './users.controller';
import { OrderController } from '../order/order.controller';

/**
 * BIRINCHI KIRISHDA PAROLNI MAJBURIY ALMASHTIRISH
 * (`FEATURE_FORCE_PASSWORD_CHANGE`, ega 2026-12-09 — faqat Rizo).
 *
 * Servis va `JwtGuard` BITTA xotiradagi `users` jadvali ustida ishlaydi —
 * ya'ni oqim boshidan oxirigacha tekshiriladi:
 *   admin yaratadi → foydalanuvchi kiradi (bayroq) → boshqa API 403 →
 *   o'z parolini qo'yadi → cheklov ochiladi → admin parolni reset qiladi →
 *   talab qayta yoqiladi.
 */

type Row = Partial<UserEntity> & { id: string };

const ADMIN: JwtPayload = {
  id: 'admin-1',
  role: Roles.ADMIN,
  status: Status.ACTIVE,
};
const SUPERADMIN: JwtPayload = {
  id: 'super-1',
  role: Roles.SUPERADMIN,
  status: Status.ACTIVE,
};

const hash = (p: string) => `hash:${p}`;

function makeWorld() {
  const db = new Map<string, Row>();
  let seq = 0;

  const byWhere = (where: Record<string, unknown> = {}) =>
    [...db.values()].find((r) =>
      Object.entries(where).every(([k, v]) =>
        typeof v === 'object' && v !== null ? true : (r as any)[k] === v,
      ),
    ) ?? null;

  // Bazadagi sukut qiymatlar (users.entity.ts).
  const DEFAULTS = {
    status: Status.ACTIVE,
    is_deleted: false,
    must_change_password: false,
  };
  const store = (entity: Row) => {
    if (!entity.id) entity.id = `u-${++seq}`;
    const prev = db.get(entity.id) ?? DEFAULTS;
    db.set(entity.id, { ...prev, ...entity });
    return entity;
  };

  const qb = () => {
    const params: Record<string, unknown> = {};
    const chain: any = {
      where: (_sql: string, p: Record<string, unknown>) => {
        Object.assign(params, p);
        return chain;
      },
      andWhere: () => chain,
      addSelect: () => chain,
      select: () => chain,
      getRawOne: async () => ({ market_tg_token: null }),
      getOne: async () => {
        const row =
          'phone_number' in params
            ? byWhere({ phone_number: params.phone_number })
            : (db.get(params.id as string) ?? null);
        return row ? { ...row } : null;
      },
    };
    return chain;
  };

  const userRepo = {
    findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const row = byWhere(where);
      if (!row) return null;
      // `password` — `select: false`: oddiy `find` uni bermaydi.
      const { password: _pw, ...rest } = row;
      return { ...rest };
    }),
    findOneOrFail: jest.fn(async ({ where }: any) => ({ ...byWhere(where) })),
    save: jest.fn(async (e: Row) => store(e)),
    create: jest.fn((e: Row) => ({ ...e })),
    createQueryBuilder: jest.fn(qb),
  };

  const manager = {
    findOne: jest.fn(async (Entity: unknown, { where }: any) =>
      Entity === UserEntity ? byWhere(where) : { id: where?.id ?? 'x' },
    ),
    create: jest.fn((_E: unknown, e: Row) => ({ ...e })),
    save: jest.fn(async (e: Row) => ('role' in e ? store(e) : e)),
  };

  const dataSource = {
    manager,
    createQueryRunner: () => ({
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager,
    }),
    getRepository: () => userRepo,
  };

  const issued: Record<string, unknown>[] = [];
  const svc = Object.create(UserService.prototype) as UserService;
  Object.assign(svc as any, {
    userRepo,
    dataSource,
    activityLog: { log: jest.fn() },
    bcrypt: {
      encrypt: jest.fn(async (p: string) => hash(p)),
      compare: jest.fn(async (p: string, h: string) => h === hash(p)),
    },
    token: {
      generateAccessToken: jest.fn(async (p: Record<string, unknown>) => {
        issued.push(p);
        return `access-${issued.length}`;
      }),
      generateRefreshToken: jest.fn(async () => 'refresh'),
    },
    jwtService: { verify: jest.fn() },
    logger: { error: jest.fn(), warn: jest.fn(), log: jest.fn() },
  });

  const guard = new JwtGuard(
    {
      verify: jest.fn((token: string) => {
        const p = issued[Number(token.replace('access-', '')) - 1];
        if (!p) throw new Error('bad token');
        return p;
      }),
    } as never,
    dataSource as never,
    new Reflector(),
  );

  class Endpoints {
    ordersList() {}

    @AllowPendingPasswordChange()
    selfUpdate() {}
  }

  /** Haqiqiy guard orqali «API chaqiruvi». */
  const call = async (
    token: string,
    handler: 'ordersList' | 'selfUpdate' = 'ordersList',
  ): Promise<
    | { ok: true; user: JwtPayload }
    | { ok: false; status: number; code?: string }
  > => {
    const req: Record<string, any> = {
      headers: { authorization: `Bearer ${token}` },
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => Endpoints.prototype[handler],
      getClass: () => Endpoints,
    } as unknown as ExecutionContext;
    try {
      await guard.canActivate(context);
      return { ok: true, user: req.user };
    } catch (e) {
      const err = e as HttpException;
      const body = err.getResponse() as { code?: string };
      return { ok: false, status: err.getStatus(), code: body?.code };
    }
  };

  const signIn = async (phone_number: string, password: string) => {
    const res = { cookie: jest.fn() };
    const out = (await svc.signInUser(
      { phone_number, password } as never,
      res as never,
    )) as { data: { access_token: string; must_change_password: boolean } };
    return out.data;
  };

  /** Haqiqiy controller metodi orqali guard chaqiruvi (metadata o'zinikidan). */
  const callHandler = async (
    token: string,
    cls: { prototype: object },
    method: string,
  ) => {
    const req: Record<string, any> = {
      headers: { authorization: `Bearer ${token}` },
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => (cls.prototype as Record<string, unknown>)[method],
      getClass: () => cls,
    } as unknown as ExecutionContext;
    try {
      await guard.canActivate(context);
      return { ok: true as const };
    } catch (e) {
      const err = e as HttpException;
      const body = err.getResponse() as { code?: string };
      return { ok: false as const, status: err.getStatus(), code: body?.code };
    }
  };

  return { db, svc, userRepo, manager, call, callHandler, signIn, issued };
}

const originalFlag = config.FEATURE_FORCE_PASSWORD_CHANGE;
const originalRefresh = config.REFRESH_TOKEN_TIME;

beforeAll(() => {
  config.REFRESH_TOKEN_TIME = '7d';
});
afterAll(() => {
  config.FEATURE_FORCE_PASSWORD_CHANGE = originalFlag;
  config.REFRESH_TOKEN_TIME = originalRefresh;
});
beforeEach(() => {
  invalidateUserState();
  config.FEATURE_FORCE_PASSWORD_CHANGE = true;
});

async function createCourier(
  w: ReturnType<typeof makeWorld>,
  phone = '+998900000001',
  password = 'admin-bergan',
) {
  await w.svc.createCourier(
    {
      name: 'Kuryer',
      phone_number: phone,
      password,
      region_id: 'region-1',
    } as never,
    ADMIN,
  );
  return [...w.db.values()].find((r) => r.phone_number === phone)!;
}

describe('Majburiy parol almashtirish — flag yoqiq (Rizo)', () => {
  it('yangi foydalanuvchi birinchi kirishda bloklanadi', async () => {
    const w = makeWorld();
    const courier = await createCourier(w);
    expect(courier.must_change_password).toBe(true);

    const login = await w.signIn('+998900000001', 'admin-bergan');
    expect(login.must_change_password).toBe(true);

    // Boshqa API — 403 PASSWORD_CHANGE_REQUIRED (server tomonida).
    const blocked = await w.call(login.access_token);
    expect(blocked).toEqual({
      ok: false,
      status: 403,
      code: PASSWORD_CHANGE_REQUIRED,
    });
    // Parolni almashtirish endpointi esa ochiq.
    expect((await w.call(login.access_token, 'selfUpdate')).ok).toBe(true);
  });

  it.each([
    ['createAdmin', { salary: 0 }],
    ['createRegistrator', { salary: 0 }],
    ['createLogist', { salary: 0 }],
    ['createInvestor', {}],
    ['createMarket', { tariff_center: 0, tariff_home: 0 }],
  ])("%s — yangi foydalanuvchiga talab qo'yiladi", async (method, extra) => {
    const w = makeWorld();
    await (w.svc as any)[method](
      {
        name: 'X',
        phone_number: '+998900000009',
        password: 'p123456',
        ...extra,
      },
      SUPERADMIN,
    );
    const row = [...w.db.values()].find(
      (r) => r.phone_number === '+998900000009',
    )!;
    expect(row.must_change_password).toBe(true);
  });

  it("market o'z operatorini ochsa ham talab qo'yiladi", async () => {
    const w = makeWorld();
    w.db.set('m-1', {
      id: 'm-1',
      role: Roles.MARKET,
      status: Status.ACTIVE,
      is_deleted: false,
    });
    await w.svc.createOperator(
      {
        name: 'Op',
        phone_number: '+998900000010',
        password: 'p123456',
      } as never,
      { id: 'm-1', role: Roles.MARKET, status: Status.ACTIVE },
    );
    const op = [...w.db.values()].find((r) => r.role === Roles.OPERATOR)!;
    expect(op.must_change_password).toBe(true);
  });

  it('foydalanuvchi parolni almashtirgach, cheklov ochiladi', async () => {
    const w = makeWorld();
    await createCourier(w);
    const login = await w.signIn('+998900000001', 'admin-bergan');
    // Guard keshi «bloklangan» holat bilan to'ladi.
    expect((await w.call(login.access_token)).ok).toBe(false);

    const me = {
      id: [...w.db.keys()][0],
      role: Roles.COURIER,
      status: Status.ACTIVE,
    };
    await w.svc.selfUpdate(me as JwtPayload, {
      current_password: 'admin-bergan',
      password: 'o-zimniki',
    });

    const row = w.db.get(me.id)!;
    expect(row.must_change_password).toBe(false);
    expect(row.password).toBe(hash('o-zimniki'));
    // Keshni kutmasdan (30 s) darhol ochiladi — o'sha token bilan ham.
    expect((await w.call(login.access_token)).ok).toBe(true);

    // Yangi parol bilan qayta kirish — bayroqsiz.
    const again = await w.signIn('+998900000001', 'o-zimniki');
    expect(again.must_change_password).toBe(false);
    expect((await w.call(again.access_token)).ok).toBe(true);
  });

  it('admin parolni reset qilsa, talab qayta yoqiladi (ochiq sessiya ham cheklanadi)', async () => {
    const w = makeWorld();
    const courier = await createCourier(w);
    // Foydalanuvchi o'z parolini qo'ygan, erkin ishlayapti.
    w.db.set(courier.id, {
      ...w.db.get(courier.id)!,
      password: hash('o-zimniki'),
      must_change_password: false,
    });
    const login = await w.signIn('+998900000001', 'o-zimniki');
    expect((await w.call(login.access_token)).ok).toBe(true);

    await w.svc.updateCourier(
      courier.id,
      { password: 'yangi-admin' } as never,
      ADMIN,
    );

    expect(w.db.get(courier.id)!.must_change_password).toBe(true);
    expect(await w.call(login.access_token)).toMatchObject({
      ok: false,
      code: PASSWORD_CHANGE_REQUIRED,
    });
    const relogin = await w.signIn('+998900000001', 'yangi-admin');
    expect(relogin.must_change_password).toBe(true);
  });

  it.each([
    ['updateAdmin', Roles.ADMIN],
    ['updateRegistrator', Roles.REGISTRATOR],
    ['updateMarket', Roles.MARKET],
    ['updateLogist', Roles.LOGIST],
    ['updateInvestor', Roles.INVESTOR],
  ])('%s — admin parolni almashtirsa talab yoqiladi', async (method, role) => {
    const w = makeWorld();
    w.db.set('t-1', {
      id: 't-1',
      name: 'T',
      role,
      status: Status.ACTIVE,
      is_deleted: false,
      must_change_password: false,
    });
    await (w.svc as any)[method]('t-1', { password: 'reset-123' }, SUPERADMIN);
    expect(w.db.get('t-1')!.must_change_password).toBe(true);
    expect(w.db.get('t-1')!.password).toBe(hash('reset-123'));
  });

  it("admin parolsiz maydonni o'zgartirsa talab yoqilmaydi", async () => {
    const w = makeWorld();
    w.db.set('t-1', {
      id: 't-1',
      name: 'T',
      role: Roles.COURIER,
      status: Status.ACTIVE,
      must_change_password: false,
    });
    await w.svc.updateCourier('t-1', { name: 'Yangi ism' } as never, ADMIN);
    expect(w.db.get('t-1')!.must_change_password).toBe(false);
  });

  it("admin O'Z parolini admin formasi orqali almashtirsa talab yoqilmaydi", async () => {
    const w = makeWorld();
    w.db.set(ADMIN.id, {
      id: ADMIN.id,
      name: 'Admin',
      role: Roles.ADMIN,
      status: Status.ACTIVE,
      must_change_password: false,
    });
    await w.svc.updateAdmin(
      ADMIN.id,
      { password: 'meniki-123' } as never,
      ADMIN,
    );
    expect(w.db.get(ADMIN.id)!.must_change_password).toBe(false);
  });

  it('kutilayotgan holatda parolsiz selfUpdate (telefon/ism) rad etiladi', async () => {
    const w = makeWorld();
    const courier = await createCourier(w);
    const me = { id: courier.id, role: Roles.COURIER, status: Status.ACTIVE };
    await expect(
      w.svc.selfUpdate(me as JwtPayload, { name: 'Boshqa' }),
    ).rejects.toMatchObject({ status: 400 });
    expect(w.db.get(courier.id)!.must_change_password).toBe(true);
  });

  it("admin bergan parolni qayta qo'yish rad etiladi", async () => {
    const w = makeWorld();
    const courier = await createCourier(w);
    const me = { id: courier.id, role: Roles.COURIER, status: Status.ACTIVE };
    await expect(
      w.svc.selfUpdate(me as JwtPayload, {
        current_password: 'admin-bergan',
        password: 'admin-bergan',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(w.db.get(courier.id)!.must_change_password).toBe(true);
  });

  it("joriy parol noto'g'ri bo'lsa bayroq tushmaydi", async () => {
    const w = makeWorld();
    const courier = await createCourier(w);
    const me = { id: courier.id, role: Roles.COURIER, status: Status.ACTIVE };
    await expect(
      w.svc.selfUpdate(me as JwtPayload, {
        current_password: 'xato',
        password: 'o-zimniki',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(w.db.get(courier.id)!.must_change_password).toBe(true);
  });

  it('Telegram orqali kirish (parolsiz) bloklanmaydi', async () => {
    const w = makeWorld();
    w.db.set('m-1', {
      id: 'm-1',
      name: 'Market',
      role: Roles.MARKET,
      status: Status.ACTIVE,
      is_deleted: false,
      telegram_id: 777,
      must_change_password: true,
    });
    (w.svc as any).verifiedTelegramUser = () => ({ id: 777 });

    const out = (await w.svc.loginTelegram({ data: 'x' } as never)) as {
      data: { access_token: string };
    };
    expect(w.issued.at(-1)).toMatchObject({ id: 'm-1', via: 'telegram' });
    expect((await w.call(out.data.access_token)).ok).toBe(true);

    // Profil Telegram sessiyasiga «almashtir» demaydi.
    const prof = (await w.svc.profile({
      id: 'm-1',
      role: Roles.MARKET,
      status: Status.ACTIVE,
      via: 'telegram',
    })) as { data: { must_change_password: boolean } };
    expect(prof.data.must_change_password).toBe(false);
  });

  /**
   * ⚠️ WebApp orqali buyurtma berish TO'XTAMASLIGI shart: Telegram WebApp
   * bergan JWT (`via: 'telegram'`) haqiqiy `POST /order/telegram/bot/create`
   * handleri orqali ham guard'dan o'tadi — xuddi shu foydalanuvchining
   * parol sessiyasi esa 403 oladi.
   */
  it('Telegram WebApp tokeni bilan buyurtma yaratish (order/telegram/bot/create) ishlaydi', async () => {
    const w = makeWorld();
    w.db.set('op-1', {
      id: 'op-1',
      name: 'Operator',
      role: Roles.OPERATOR,
      status: Status.ACTIVE,
      is_deleted: false,
      telegram_id: 888,
      phone_number: '+998900000077',
      password: hash('bot-vaqtinchalik'),
      market_id: 'm-1',
      must_change_password: true,
    });
    w.db.set('m-1', {
      id: 'm-1',
      role: Roles.MARKET,
      status: Status.ACTIVE,
      is_deleted: false,
    });
    (w.svc as any).verifiedTelegramUser = () => ({ id: 888 });

    const tg = (await w.svc.loginTelegram({ data: 'x' } as never)) as {
      data: { access_token: string };
    };
    expect(
      await w.callHandler(
        tg.data.access_token,
        OrderController,
        'botOrderCreate',
      ),
    ).toEqual({ ok: true });

    // Xuddi shu operator parol bilan kirsa — buyurtma yopiq.
    const pw = await w.signIn('+998900000077', 'bot-vaqtinchalik');
    expect(pw.must_change_password).toBe(true);
    expect(
      await w.callHandler(pw.access_token, OrderController, 'botOrderCreate'),
    ).toEqual({ ok: false, status: 403, code: PASSWORD_CHANGE_REQUIRED });
  });

  it('profil parol sessiyasiga bayroqni qaytaradi (sahifa yangilanganda)', async () => {
    const w = makeWorld();
    const courier = await createCourier(w);
    const prof = (await w.svc.profile({
      id: courier.id,
      role: Roles.COURIER,
      status: Status.ACTIVE,
    })) as { data: { must_change_password: boolean } };
    expect(prof.data.must_change_password).toBe(true);
  });

  it('.env dan yaratiladigan superadmin majburlanmaydi', async () => {
    const w = makeWorld();
    (w.svc as any).catchUpMissedSalaries = jest.fn();
    await w.svc.onModuleInit();
    const sa = [...w.db.values()].find((r) => r.role === Roles.SUPERADMIN)!;
    expect(sa).toBeDefined();
    expect(sa.must_change_password).not.toBe(true);
  });
});

describe("Majburiy parol almashtirish — flag o'chiq (Beepost, o'zgarishsiz)", () => {
  beforeEach(() => {
    config.FEATURE_FORCE_PASSWORD_CHANGE = false;
  });

  it('yaratishda ustunga tegilmaydi, kirish va API avvalgidek', async () => {
    const w = makeWorld();
    const courier = await createCourier(w);
    // Servis ustunni YOZMAYDI — qiymat bazaning sukuti (`false`).
    const written = w.manager.create.mock.calls.find(
      ([E]) => E === UserEntity,
    )![1];
    expect(written).not.toHaveProperty('must_change_password');
    expect(courier.must_change_password).toBe(false);

    const login = await w.signIn('+998900000001', 'admin-bergan');
    expect(login.must_change_password).toBe(false);
    expect((await w.call(login.access_token)).ok).toBe(true);
  });

  it('admin reset ham ustunga tegmaydi', async () => {
    const w = makeWorld();
    w.db.set('t-1', {
      id: 't-1',
      name: 'T',
      role: Roles.COURIER,
      status: Status.ACTIVE,
      must_change_password: false,
    });
    await w.svc.updateCourier('t-1', { password: 'reset-123' } as never, ADMIN);
    expect(w.db.get('t-1')!.must_change_password).toBe(false);
    const saved = w.userRepo.save.mock.calls.at(-1)![0];
    expect(saved.password).toBe(hash('reset-123'));
  });

  it('selfUpdate parolsiz (ism) avvalgidek ishlaydi', async () => {
    const w = makeWorld();
    w.db.set('t-1', {
      id: 't-1',
      name: 'T',
      role: Roles.COURIER,
      status: Status.ACTIVE,
      // Flag o'chirilishidan oldin qolgan bayroq ham to'smaydi.
      must_change_password: true,
    });
    await w.svc.selfUpdate(
      { id: 't-1', role: Roles.COURIER, status: Status.ACTIVE },
      { name: 'Yangi' },
    );
    expect(w.db.get('t-1')!.name).toBe('Yangi');
  });
});

describe('Parol almashtirilishi kutilayotgan sessiyaga ochiq endpointlar', () => {
  /**
   * ⚠️ Ro'yxat ATAYLAB tor. Ayniqsa `POST /user/telegram/link` bu yerda
   * bo'lmasligi SHART: aks holda admin bergan parolni bilgan odam o'z
   * Telegram'ini bog'lab, keyin Telegram orqali (istisno yo'li) to'liq
   * kirib olardi.
   */
  it('faqat profil, PATCH /user/self va chiqish', () => {
    const proto = UsersController.prototype as unknown as Record<
      string,
      unknown
    >;
    const allowed = Object.getOwnPropertyNames(proto).filter(
      (name) =>
        typeof proto[name] === 'function' &&
        Reflect.getMetadata(
          ALLOW_PENDING_PASSWORD_CHANGE_KEY,
          proto[name] as object,
        ) === true,
    );
    expect(allowed.sort()).toEqual(['profile', 'selfUpdate', 'signOut']);
    expect(allowed).not.toContain('linkTelegram');
  });
});
