import { Roles } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { UserService } from './users.service';
import { findUserHistory } from './utils/user-history-guard.util';

/**
 * TARIXI BOR FOYDALANUVCHI QATTIQ O'CHIRILMAYDI.
 *
 * ⚠️ 2026-12-03 audit (data-3): `DELETE /user/:id` qatorni bazadan
 * o'chirardi, `ON DELETE CASCADE` esa uning buyurtmalari, kassa tarixi va
 * investor hisoblarini ham o'zi bilan olib ketardi.
 */

const SUPERADMIN = { id: 'sa-1', role: Roles.SUPERADMIN } as JwtPayload;

const FKS = [
  { table_name: 'order', column_name: 'user_id' },
  { table_name: 'order', column_name: 'customer_id' },
  { table_name: 'post', column_name: 'courier_id' },
  { table_name: 'cash_box', column_name: 'user_id' },
  { table_name: 'customer_market', column_name: 'market_id' },
  { table_name: 'investor_distribution', column_name: 'investor_id' },
];

/** `tables` — qaysi jadvallarda shu foydalanuvchi qatori bor. */
function makeManager(tables: string[], cashHasHistory = false) {
  return {
    query: jest.fn(async (sql: string) => {
      if (sql.includes('pg_constraint')) return FKS;
      if (sql.includes('FROM "cash_box" c')) return cashHasHistory ? [{}] : [];
      const m = sql.match(/FROM "([^"]+)"/);
      return m && tables.includes(m[1]) ? [{ '?column?': 1 }] : [];
    }),
  };
}

describe('findUserHistory', () => {
  it("tarixsiz foydalanuvchi uchun bo'sh ro'yxat", async () => {
    await expect(
      findUserHistory(makeManager([]) as never, 'u-1'),
    ).resolves.toEqual([]);
  });

  it('buyurtmasi bor market — tarix bor', async () => {
    await expect(
      findUserHistory(makeManager(['order']) as never, 'u-1'),
    ).resolves.toEqual(['order']);
  });

  it("faqat bog'lanish jadvali (customer_market) tarix hisoblanmaydi", async () => {
    await expect(
      findUserHistory(
        makeManager(['customer_market', 'cash_box']) as never,
        'u-1',
      ),
    ).resolves.toEqual([]);
  });

  it('kassasida harakat yoki qoldiq bor — tarix bor', async () => {
    await expect(
      findUserHistory(makeManager([], true) as never, 'u-1'),
    ).resolves.toEqual(['cashbox_history']);
  });
});

describe('UserService.remove()', () => {
  function makeSvc(tables: string[]) {
    const userRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'm-1',
        name: 'Test market',
        role: Roles.MARKET,
      }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const svc = Object.create(UserService.prototype) as UserService;
    Object.assign(svc as unknown as Record<string, unknown>, {
      userRepo,
      dataSource: { manager: makeManager(tables) },
      activityLog: { log: jest.fn() },
    });
    return { svc, userRepo };
  }

  it("tarixi bor foydalanuvchi o'chirilmaydi va sababi aytiladi", async () => {
    const { svc, userRepo } = makeSvc(['order', 'investor_distribution']);
    await expect(svc.remove('m-1', SUPERADMIN)).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('buyurtmalar'),
    });
    expect(userRepo.delete).not.toHaveBeenCalled();
  });

  it("tarixsiz (xato yaratilgan) foydalanuvchi avvalgidek o'chiriladi", async () => {
    const { svc, userRepo } = makeSvc([]);
    await expect(svc.remove('m-1', SUPERADMIN)).resolves.toMatchObject({
      statusCode: 200,
    });
    expect(userRepo.delete).toHaveBeenCalledWith({ id: 'm-1' });
  });
});
