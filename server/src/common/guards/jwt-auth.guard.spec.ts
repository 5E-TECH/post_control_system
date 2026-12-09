import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Roles, Status } from 'src/common/enums';
import config from 'src/config';
import {
  AllowPendingPasswordChange,
  PASSWORD_CHANGE_REQUIRED,
} from 'src/common/utils/password-change.util';
import { JwtGuard, invalidateUserState } from './jwt-auth.guard';

/**
 * ⚠️ 2026-12-03 audit (security-9): guard faqat token imzosini tekshirardi —
 * bloklangan, o'chirilgan yoki roli pasaytirilgan xodim tokeni muddati
 * tugaguncha (~1 kun) ishlayverardi.
 */

/** Haqiqiy dekoratorlar bilan soxta controller — Reflector metadata o'qiydi. */
class FakeController {
  ordinary() {}

  @AllowPendingPasswordChange()
  allowed() {}
}

const ctx = (
  token = 'tok',
  handler: keyof FakeController = 'ordinary',
) => {
  const req: Record<string, unknown> = {
    headers: { authorization: `Bearer ${token}` },
  };
  return {
    req,
    context: {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => FakeController.prototype[handler],
      getClass: () => FakeController,
    } as unknown as ExecutionContext,
  };
};

type Row = {
  id: string;
  role: Roles;
  status: Status;
  must_change_password?: boolean;
};

function makeGuard(
  row: Row | null,
  payload: Record<string, unknown> = {
    id: 'u-1',
    role: Roles.ADMIN,
    status: Status.ACTIVE,
  },
) {
  const findOne = jest.fn().mockResolvedValue(row);
  const guard = new JwtGuard(
    { verify: jest.fn().mockReturnValue(payload) } as never,
    { getRepository: () => ({ findOne }) } as never,
    new Reflector(),
  );
  return { guard, findOne };
}

describe('JwtGuard — foydalanuvchi holati', () => {
  beforeEach(() => invalidateUserState());

  it("faol foydalanuvchi o'tadi va req.user qo'yiladi", async () => {
    const { guard } = makeGuard({
      id: 'u-1',
      role: Roles.ADMIN,
      status: Status.ACTIVE,
    });
    const { req, context } = ctx();
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(req.user).toMatchObject({ id: 'u-1' });
  });

  it('bloklangan foydalanuvchi rad etiladi', async () => {
    const { guard } = makeGuard({
      id: 'u-1',
      role: Roles.ADMIN,
      status: Status.INACTIVE,
    });
    await expect(guard.canActivate(ctx().context)).rejects.toMatchObject({
      status: 401,
    });
  });

  it("o'chirilgan foydalanuvchi rad etiladi", async () => {
    const { guard } = makeGuard(null);
    await expect(guard.canActivate(ctx().context)).rejects.toMatchObject({
      status: 401,
    });
  });

  it("roli o'zgargan (admin → kuryer) eski token rad etiladi", async () => {
    const { guard } = makeGuard({
      id: 'u-1',
      role: Roles.COURIER,
      status: Status.ACTIVE,
    });
    await expect(guard.canActivate(ctx().context)).rejects.toMatchObject({
      status: 401,
    });
  });

  it("holat keshlanadi — har so'rovda bazaga borilmaydi", async () => {
    const { guard, findOne } = makeGuard({
      id: 'u-1',
      role: Roles.ADMIN,
      status: Status.ACTIVE,
    });
    await guard.canActivate(ctx().context);
    await guard.canActivate(ctx().context);
    await guard.canActivate(ctx().context);
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it("imzosi noto'g'ri token bazaga bormasdan rad etiladi", async () => {
    const findOne = jest.fn();
    const guard = new JwtGuard(
      {
        verify: jest.fn(() => {
          throw new Error('bad');
        }),
      } as never,
      { getRepository: () => ({ findOne }) } as never,
      new Reflector(),
    );
    await expect(guard.canActivate(ctx().context)).rejects.toMatchObject({
      status: 401,
    });
    expect(findOne).not.toHaveBeenCalled();
  });
});

/**
 * PAROLNI MAJBURIY ALMASHTIRISH (`FEATURE_FORCE_PASSWORD_CHANGE`, Rizo).
 *
 * Parolni admin qo'ygan foydalanuvchining parol sessiyasi o'z parolini
 * qo'ymaguncha faqat `@AllowPendingPasswordChange()` endpointlariga kiradi.
 */
describe('JwtGuard — parol almashtirilishi kutilmoqda', () => {
  const PENDING: Row = {
    id: 'u-1',
    role: Roles.COURIER,
    status: Status.ACTIVE,
    must_change_password: true,
  };
  const PAYLOAD = { id: 'u-1', role: Roles.COURIER, status: Status.ACTIVE };
  const original = config.FEATURE_FORCE_PASSWORD_CHANGE;

  beforeEach(() => {
    invalidateUserState();
    config.FEATURE_FORCE_PASSWORD_CHANGE = true;
  });
  afterAll(() => {
    config.FEATURE_FORCE_PASSWORD_CHANGE = original;
  });

  it('yangi foydalanuvchi (admin bergan parol) oddiy API ga 403 PASSWORD_CHANGE_REQUIRED oladi', async () => {
    const { guard } = makeGuard(PENDING, PAYLOAD);
    const err = await guard.canActivate(ctx().context).catch((e) => e);
    expect(err.getStatus()).toBe(403);
    expect(err.getResponse()).toMatchObject({ code: PASSWORD_CHANGE_REQUIRED });
  });

  it("oq ro'yxatdagi endpoint (profil, PATCH /user/self, chiqish) ochiq", async () => {
    const { guard } = makeGuard(PENDING, PAYLOAD);
    const { req, context } = ctx('tok', 'allowed');
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(req.user).toMatchObject({ id: 'u-1' });
  });

  it('parol almashtirilgach (keshi tozalangan) cheklov ochiladi', async () => {
    const findOne = jest
      .fn()
      .mockResolvedValueOnce(PENDING)
      .mockResolvedValueOnce({ ...PENDING, must_change_password: false });
    const guard = new JwtGuard(
      { verify: jest.fn().mockReturnValue(PAYLOAD) } as never,
      { getRepository: () => ({ findOne }) } as never,
      new Reflector(),
    );
    await expect(guard.canActivate(ctx().context)).rejects.toMatchObject({
      status: 403,
    });
    // `selfUpdate` parolni saqlagach shuni chaqiradi.
    invalidateUserState('u-1');
    await expect(guard.canActivate(ctx().context)).resolves.toBe(true);
  });

  it('Telegram sessiyasi (parolsiz kirish) cheklanmaydi', async () => {
    const { guard } = makeGuard(PENDING, { ...PAYLOAD, via: 'telegram' });
    await expect(guard.canActivate(ctx().context)).resolves.toBe(true);
  });

  it("flag o'chiq (Beepost) — bayroq bo'lsa ham hech narsa o'zgarmaydi", async () => {
    config.FEATURE_FORCE_PASSWORD_CHANGE = false;
    const { guard } = makeGuard(PENDING, PAYLOAD);
    await expect(guard.canActivate(ctx().context)).resolves.toBe(true);
  });

  it('bayrog\'i yo\'q foydalanuvchi flag yoqiq bo\'lsa ham erkin', async () => {
    const { guard } = makeGuard(
      { ...PENDING, must_change_password: false },
      PAYLOAD,
    );
    await expect(guard.canActivate(ctx().context)).resolves.toBe(true);
  });

  it("guard bayroqni bazadan so'raydi", async () => {
    const { guard, findOne } = makeGuard(PENDING, PAYLOAD);
    await guard.canActivate(ctx('tok', 'allowed').context);
    expect(findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.arrayContaining(['must_change_password']),
      }),
    );
  });
});
