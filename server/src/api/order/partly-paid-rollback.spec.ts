import {
  Cashbox_type,
  Order_status,
  Roles,
  Where_deliver,
} from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { OrderService } from './order.service';

/**
 * QISMAN TO'LANGAN BUYURTMANI ORQAGA QAYTARISH — MARKET KASSASI.
 *
 * ⚠️ 2026-12-03 audit (money-2): sotuvda marketga `total_price − tarif`
 * yoziladi, rollback esa FAQAT `paid_amount` ni ayirardi. Misol:
 * 200 000 lik buyurtma, tarif 30 000 → marketga 170 000; 100 000 to'langan.
 * Rollback −100 000 qilardi → to'lanmagan 70 000 marketda qolib ketardi,
 * qayta sotuvda yana 170 000 yozilardi.
 *
 * To'g'ri: PAID shoxi bilan bir xil — sotuv krediti to'liq (−170 000)
 * qaytariladi, market AYNAN o'ziga to'langan 100 000 ga qarzdor qoladi.
 */

const SUPERADMIN = { id: 'sa-1', role: Roles.SUPERADMIN } as JwtPayload;
const STOP = new Error('stop-after-cashbox');

function makeSvc(status: Order_status) {
  const order = {
    id: 'o-1',
    user_id: 'm-1',
    status,
    total_price: 200_000,
    paid_amount: 100_000,
    market_tariff: 30_000,
    courier_tariff: 20_000,
    where_deliver: Where_deliver.ADDRESS,
    post: { courier_id: 'c-1' },
    comment: '',
  };
  const marketCashbox = { id: 'cb-market', balance: 70_000 };
  const courierCashbox = { id: 'cb-courier', balance: 0 };
  const deltas: Record<string, number[]> = {};

  const manager = {
    findOne: jest.fn(
      async (
        entity: { name: string },
        opts: { where: { id?: string; cashbox_type?: string } },
      ) => {
        if (entity.name === 'OrderEntity') return order;
        if (entity.name === 'UserEntity') {
          return { id: opts.where.id, tariff_home: 999, tariff_center: 999 };
        }
        if (entity.name === 'CashEntity') {
          return opts.where.cashbox_type === Cashbox_type.FOR_MARKET
            ? marketCashbox
            : courierCashbox;
        }
        return null;
      },
    ),
    query: jest.fn(async (sql: string, params: unknown[]) => {
      if (sql.includes('UPDATE "cash_box"')) {
        const [delta, , id] = params as [number, number, string];
        (deltas[id] ??= []).push(delta);
        return [{ balance: '0' }];
      }
      return [];
    }),
    create: jest.fn((_e: unknown, x: unknown) => x),
    save: jest.fn(async (_e: unknown, x: Record<string, unknown>) => ({
      ...x,
      id: 'h-1',
    })),
  };
  const queryRunner = {
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager,
  };
  const svc = Object.create(OrderService.prototype) as OrderService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    dataSource: { createQueryRunner: () => queryRunner },
    assertControlAllowed: jest.fn(),
    reverseExtraCostForCashbox: jest.fn().mockResolvedValue({ net: 0 }),
    extraCostRequests: {
      voidOpenRequests: jest.fn(),
      // Kassa bloklaridan keyingi birinchi qadam — test shu yerda to'xtaydi.
      markReversed: jest.fn().mockRejectedValue(STOP),
    },
  });
  return { svc, deltas };
}

describe('rollbackOrderToWaiting() — market kassasidan ayiriladigan summa', () => {
  it("PARTLY_PAID: sotuvda yozilgan to'liq summa (total − tarif) qaytariladi", async () => {
    const { svc, deltas } = makeSvc(Order_status.PARTLY_PAID);
    await svc.rollbackOrderToWaiting(SUPERADMIN, 'o-1').catch(() => undefined);
    expect(deltas['cb-market']).toEqual([-170_000]);
  });

  it('PARTLY_PAID va PAID market uchun bir xil summani qaytaradi', async () => {
    const partly = makeSvc(Order_status.PARTLY_PAID);
    const paid = makeSvc(Order_status.PAID);
    await partly.svc
      .rollbackOrderToWaiting(SUPERADMIN, 'o-1')
      .catch(() => undefined);
    await paid.svc
      .rollbackOrderToWaiting(SUPERADMIN, 'o-1')
      .catch(() => undefined);
    expect(partly.deltas['cb-market']).toEqual(paid.deltas['cb-market']);
  });

  it("kuryer kassasi o'zgarmagan: total − kuryer tarifi", async () => {
    const { svc, deltas } = makeSvc(Order_status.PARTLY_PAID);
    await svc.rollbackOrderToWaiting(SUPERADMIN, 'o-1').catch(() => undefined);
    expect(deltas['cb-courier']).toEqual([-180_000]);
  });
});
