import { Cashbox_type, PaymentMethod, Roles } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { CashBoxService } from './cash-box.service';

/**
 * ASOSIY KASSA QATORI HAR BIR PUL AMALIDA QULFLANADI.
 *
 * ⚠️ 2026-12-03 audit (money-1 / data-1): asosiy kassa «o'qi → o'zgartir →
 * to'liq saqla» usulida yangilanardi, qator qulfsiz. Ikki xodim bir vaqtda
 * amal bajarsa (masalan kuryerdan 2 mln qabul + 500 ming chiqim), biri
 * kassa summasidan jimgina yo'qolardi; naqd yetmasa ham chiqim o'tardi.
 *
 * Bu test har bir amal asosiy kassani `pessimistic_write` bilan o'qishini
 * tekshiradi. Asosiy kassa o'qilgan zahoti amal to'xtatiladi — qolgan
 * mantiq bu yerda muhim emas.
 */

const USER = { id: 'u-1', role: Roles.SUPERADMIN } as JwtPayload;
const STOP = new Error('main-cashbox-read');

function makeSvc() {
  const mainReads: Array<Record<string, unknown>> = [];
  const qb: Record<string, jest.Mock> = {};
  for (const m of [
    'where',
    'andWhere',
    'select',
    'leftJoinAndSelect',
    'orderBy',
    'setLock',
  ]) {
    qb[m] = jest.fn(() => qb);
  }
  qb.getOne = jest.fn().mockResolvedValue(null);
  qb.getMany = jest.fn().mockResolvedValue([]);
  const manager = {
    findOne: jest.fn(
      async (
        entity: { name?: string },
        opts: { where?: { cashbox_type?: string; id?: string } },
      ) => {
        if (opts?.where?.cashbox_type === Cashbox_type.MAIN) {
          mainReads.push(opts as Record<string, unknown>);
          throw STOP;
        }
        // Marketplace'ga biriktirilmagan oddiy market.
        if (entity?.name === 'MarketplaceIntegrationEntity') return null;
        return {
          id: opts?.where?.id ?? 'row-1',
          balance: 10_000_000,
          balance_cash: 10_000_000,
          balance_card: 0,
          role: opts?.where?.id === 'i-1' ? Roles.INVESTOR : Roles.MARKET,
          status: 'active',
        };
      },
    ),
    find: jest.fn().mockResolvedValue([]),
    createQueryBuilder: jest.fn(() => qb),
    query: jest.fn().mockResolvedValue([]),
    save: jest.fn(async (x: unknown) => x),
    create: jest.fn((_e: unknown, x: unknown) => x),
  };
  const queryRunner = {
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    query: jest.fn().mockResolvedValue([]),
    manager,
  };
  const svc = Object.create(CashBoxService.prototype) as CashBoxService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    dataSource: { createQueryRunner: () => queryRunner, manager },
    activityLog: { log: jest.fn() },
    requireOpenShift: jest.fn().mockResolvedValue({ id: 'shift-1' }),
  });
  return { svc, mainReads };
}

const CASES: Array<[string, (svc: CashBoxService) => Promise<unknown>]> = [
  [
    'kuryerdan pul qabul qilish',
    (s) =>
      s.paymentsFromCourier(USER, {
        courier_id: 'c-1',
        amount: 1000,
        payment_method: PaymentMethod.CASH,
      } as never),
  ],
  [
    "marketga to'lov",
    (s) =>
      s.paymentsToMarket(USER, {
        market_id: 'm-1',
        amount: 1000,
        payment_method: PaymentMethod.CASH,
      } as never),
  ],
  [
    'chiqim',
    (s) =>
      s.spendMoney(USER, {
        amount: 1000,
        type: PaymentMethod.CASH,
        comment: 'x',
      } as never),
  ],
  [
    'kirim',
    (s) =>
      s.fillTheCashbox(USER, {
        amount: 1000,
        type: PaymentMethod.CASH,
        comment: 'x',
      } as never),
  ],
  [
    'oylik',
    (s) =>
      s.paySalary(USER, {
        user_id: 'w-1',
        amount: 1000,
        payment_method: PaymentMethod.CASH,
      } as never),
  ],
  [
    "investorga to'lov",
    (s) =>
      s.payInvestor(USER, {
        investor_id: 'i-1',
        amount: 1000,
        payment_method: PaymentMethod.CASH,
      } as never),
  ],
];

describe('asosiy kassa qulfi', () => {
  it.each(CASES)(
    "%s — asosiy kassa pessimistic_write bilan o'qiladi",
    async (_name, run) => {
      const { svc, mainReads } = makeSvc();
      await run(svc).catch(() => undefined);
      expect(mainReads.length).toBeGreaterThan(0);
      for (const read of mainReads) {
        expect(read).toMatchObject({ lock: { mode: 'pessimistic_write' } });
      }
    },
  );
});
