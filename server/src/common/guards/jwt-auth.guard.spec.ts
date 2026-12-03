import { ExecutionContext } from '@nestjs/common';
import { Roles, Status } from 'src/common/enums';
import { JwtGuard, invalidateUserState } from './jwt-auth.guard';

/**
 * ⚠️ 2026-12-03 audit (security-9): guard faqat token imzosini tekshirardi —
 * bloklangan, o'chirilgan yoki roli pasaytirilgan xodim tokeni muddati
 * tugaguncha (~1 kun) ishlayverardi.
 */

const ctx = (token = 'tok') => {
  const req: Record<string, unknown> = {
    headers: { authorization: `Bearer ${token}` },
  };
  return {
    req,
    context: {
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext,
  };
};

function makeGuard(
  row: { id: string; role: Roles; status: Status } | null,
  payload = { id: 'u-1', role: Roles.ADMIN, status: Status.ACTIVE },
) {
  const findOne = jest.fn().mockResolvedValue(row);
  const guard = new JwtGuard(
    { verify: jest.fn().mockReturnValue(payload) } as never,
    { getRepository: () => ({ findOne }) } as never,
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
    );
    await expect(guard.canActivate(ctx().context)).rejects.toMatchObject({
      status: 401,
    });
    expect(findOne).not.toHaveBeenCalled();
  });
});
