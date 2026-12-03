import { Roles } from 'src/common/enums';
import { UserService } from './users.service';
import { JwtPayload } from 'src/common/utils/types/user.type';

/**
 * FOYDALANUVCHILAR SAHIFASI — «Barchasi» / «Xodimlar» bir xil rollarni
 * ko'rishi kerak.
 *
 * ⚠️ 2026-12-03 (redizayn auditi): «Xodimlar» soni `allUsers` dan (market
 * va mijozdan boshqa hamma) sanalardi, jadvali esa `allUsersExceptMarket`
 * dan faqat SUPERADMIN/ADMIN/COURIER ni olardi — registrator, logist,
 * investor va operator jadvalda HECH QACHON ko'rinmasdi. «Barchasi» esa
 * SUPERADMIN ni chiqarib tashlardi, shuning uchun rol filtri «superadmin»
 * bo'sh natija berardi.
 */

function makeQb() {
  const qb: Record<string, jest.Mock> = {};
  for (const m of [
    'leftJoinAndSelect',
    'where',
    'andWhere',
    'orderBy',
    'skip',
    'take',
  ]) {
    qb[m] = jest.fn(() => qb);
  }
  qb.getManyAndCount = jest.fn().mockResolvedValue([[], 0]);
  return qb;
}

function makeSvc() {
  const qb = makeQb();
  const userRepo = { createQueryBuilder: jest.fn(() => qb) };
  const svc = Object.create(UserService.prototype) as UserService;
  Object.assign(svc as unknown as Record<string, unknown>, { userRepo });
  return { svc, qb };
}

/** `where(...)` ga berilgan parametr obyekti. */
const whereParams = (qb: Record<string, jest.Mock>) =>
  qb.where.mock.calls[0]?.[1] as Record<string, Roles[]>;

const roleFilter = (qb: Record<string, jest.Mock>) =>
  qb.andWhere.mock.calls.find((c) => String(c[0]).includes('user.role ='));

const STAFF = Object.values(Roles).filter(
  (r) => r !== Roles.MARKET && r !== Roles.CUSTOMER,
);

describe('allUsersExceptMarket() — «Xodimlar» jadvali', () => {
  it("market va mijozdan boshqa BARCHA rollarni qaytaradi", async () => {
    const { svc, qb } = makeSvc();
    await svc.allUsersExceptMarket({});
    const { allowedRoles } = whereParams(qb);
    expect([...allowedRoles].sort()).toEqual([...STAFF].sort());
    for (const r of [
      Roles.REGISTRATOR,
      Roles.LOGIST,
      Roles.INVESTOR,
      Roles.OPERATOR,
    ]) {
      expect(allowedRoles).toContain(r);
    }
    expect(allowedRoles).not.toContain(Roles.MARKET);
    expect(allowedRoles).not.toContain(Roles.CUSTOMER);
  });

  it.each([Roles.LOGIST, Roles.REGISTRATOR, Roles.OPERATOR])(
    'rol filtri «%s» qo\'llanadi (avval e\'tiborsiz qolardi)',
    async (role) => {
      const { svc, qb } = makeSvc();
      await svc.allUsersExceptMarket({ role });
      expect(roleFilter(qb)?.[1]).toEqual({ role });
    },
  );
});

describe('allUsers() — «Barchasi» jadvali', () => {
  it('superadmin ham ko\'rinadi, faqat mijoz chiqariladi', async () => {
    const { svc, qb } = makeSvc();
    await svc.allUsers({});
    expect(whereParams(qb).excludedRoles).toEqual([Roles.CUSTOMER]);
  });

  it('rol filtri «superadmin» qo\'llanadi', async () => {
    const { svc, qb } = makeSvc();
    await svc.allUsers({ role: Roles.SUPERADMIN });
    expect(roleFilter(qb)?.[1]).toEqual({ role: Roles.SUPERADMIN });
  });
});

/**
 * OPERATOR DAROMADI — sana tanlanmaganda server butun davr yig'indisini
 * qaytaradi; sahifadagi «Jami ishlab topildi» esa filtrga bog'liq
 * bo'lmasligi kerak — shuning uchun `all_earned`/`all_paid` alohida beriladi.
 */
describe('getMyEarnings() — butun davr yig\'indisi alohida', () => {
  const OPERATOR = { id: 'op-1', role: Roles.OPERATOR } as JwtPayload;

  function makeEarningsSvc() {
    const listQb: Record<string, jest.Mock> = {};
    for (const m of ['where', 'andWhere', 'orderBy']) {
      listQb[m] = jest.fn(() => listQb);
    }
    // Filtrlangan davr: 1 ta daromad (100), 1 ta to'lov (30).
    const filtered = {
      earnings: [{ id: 'e1', order_id: 'o1', amount: '100' }],
      payments: [{ id: 'p1', amount: '30' }],
    };
    let call = 0;
    listQb.getMany = jest.fn(async () =>
      call++ === 0 ? filtered.earnings : filtered.payments,
    );
    const earningRepo = {
      createQueryBuilder: jest.fn(() => listQb),
      // Butun davr: 100 + 400 = 500.
      find: jest.fn().mockResolvedValue([{ amount: '100' }, { amount: '400' }]),
    };
    const paymentRepo = {
      createQueryBuilder: jest.fn(() => listQb),
      // Butun davr: 30 + 70 = 100.
      find: jest.fn().mockResolvedValue([{ amount: '30' }, { amount: '70' }]),
    };
    const orderRepo = { findOne: jest.fn().mockResolvedValue(null) };
    const repos = [earningRepo, paymentRepo, orderRepo];
    let repoCall = 0;
    const svc = Object.create(UserService.prototype) as UserService;
    Object.assign(svc as unknown as Record<string, unknown>, {
      userRepo: {
        findOne: jest.fn().mockResolvedValue({
          id: OPERATOR.id,
          name: 'Op',
          commission_type: 'percent',
          commission_value: 5,
          show_earnings: true,
        }),
      },
      dataSource: { getRepository: jest.fn(() => repos[repoCall++]) },
    });
    return svc;
  }

  it('total_* filtr bo\'yicha, all_* va balance butun davr bo\'yicha', async () => {
    const svc = makeEarningsSvc();
    const res = (await svc.getMyEarnings(
      OPERATOR,
      '2026-12-01',
      '2026-12-01',
    )) as { data: Record<string, number> };
    expect(res.data.total_earned).toBe(100);
    expect(res.data.total_paid).toBe(30);
    expect(res.data.all_earned).toBe(500);
    expect(res.data.all_paid).toBe(100);
    expect(res.data.balance).toBe(400);
  });
});
