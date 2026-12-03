import { Order_status, Roles } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { OrderService } from './order.service';
import { OrderEntity } from 'src/core/entity/order.entity';

/**
 * TASHQI SAYT BUYURTMALARINI QABUL QILISH — DUBLIKATLAR.
 *
 * ⚠️ 2026-12-03 audit (integrations-4 / orders-8 / data-2): import yangi
 * buyurtmani RECEIVED holatida yaratadi, dublikat tekshiruvi esa faqat
 * WAITING/ON_THE_ROAD ni ko'rardi. Omborda turgan posilka qayta
 * skanerlansa — ikkinchi buyurtma; bitta yuborishda ikki marta kelgan
 * posilka — ham ikkita; ikki operator bir vaqtda skanerlasa — ham ikkita.
 */

const USER = { id: 'op-1', role: Roles.REGISTRATOR } as JwtPayload;
const FIELD_MAPPING = {
  id_field: 'id',
  qr_code_field: 'qr',
  customer_name_field: 'name',
  phone_field: 'phone',
  extra_phone_field: 'phone2',
  district_code_field: 'district',
  address_field: 'address',
  comment_field: 'comment',
  total_price_field: 'price',
  delivery_price_field: 'delivery',
  total_count_field: 'count',
};

function makeSvc(existingRows: Array<Partial<OrderEntity>> = []) {
  const qbCalls: Array<{ where: unknown[] }> = [];
  const makeQb = () => {
    const rec = { where: [] as unknown[] };
    qbCalls.push(rec);
    const qb: Record<string, jest.Mock> = {};
    for (const m of ['select', 'where', 'andWhere']) {
      qb[m] = jest.fn((...args: unknown[]) => {
        rec.where.push(args);
        return qb;
      });
    }
    qb.getMany = jest.fn().mockResolvedValue(existingRows);
    return qb;
  };
  const saved: Array<Record<string, unknown>> = [];
  const manager = {
    findOne: jest.fn(async (entity: { name: string }) => {
      if (entity.name === 'UserEntity')
        return { id: 'm-1', role: Roles.MARKET };
      return null; // post yo'q → yangisi yaratiladi; mijoz yo'q → yangisi
    }),
    find: jest
      .fn()
      .mockResolvedValue([
        {
          id: 'd-1',
          sato_code: '1726',
          region_id: 'r-1',
          assigned_region: 'r-1',
        },
      ]),
    createQueryBuilder: jest.fn(() => makeQb()),
    create: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
      ...data,
    })),
    save: jest.fn(async (obj: Record<string, unknown>) => {
      if ('external_id' in obj) saved.push(obj);
      return obj;
    }),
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
  const svc = Object.create(OrderService.prototype) as OrderService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    dataSource: { createQueryRunner: () => queryRunner },
    externalIntegrationService: {
      getIntegrationEntity: jest.fn().mockResolvedValue({
        id: 'int-1',
        name: 'Adosh',
        slug: 'adosh',
        market_id: 'm-1',
        is_active: true,
        field_mapping: FIELD_MAPPING,
      }),
      updateLastSync: jest.fn(),
    },
    activityLog: { log: jest.fn() },
    logger: { warn: jest.fn(), log: jest.fn(), error: jest.fn() },
  });
  return { svc, queryRunner, qbCalls, saved };
}

const extOrder = (id: string, qr: string) => ({
  id,
  qr,
  name: 'Ali',
  phone: '901234567',
  district: '1726',
  price: 100000,
  delivery: 0,
  count: 1,
});

const statusesOf = (qbCalls: Array<{ where: unknown[] }>) =>
  qbCalls
    .flatMap((c) => c.where)
    .map((args) => (args as [string, { activeStatuses?: string[] }])[1])
    .find((p) => p?.activeStatuses)?.activeStatuses ?? [];

describe('receiveExternalOrders() — dublikatlar', () => {
  it('omborda turgan (RECEIVED) buyurtma ham dublikat hisoblanadi', async () => {
    const { svc, qbCalls } = makeSvc();
    await svc.receiveExternalOrders(
      { integration_id: 'int-1', orders: [extOrder('A-1', 'QR-A1')] },
      USER,
    );
    const statuses = statusesOf(qbCalls);
    expect(statuses).toEqual(
      expect.arrayContaining([
        Order_status.NEW,
        Order_status.RECEIVED,
        Order_status.WAITING,
        Order_status.ON_THE_ROAD,
      ]),
    );
    // Bekor qilingan/sotilgan qayta yaratilishi mumkin — dizayn bo'yicha.
    expect(statuses).not.toContain(Order_status.CANCELLED);
    expect(statuses).not.toContain(Order_status.SOLD);
  });

  it("bazada borini o'tkazib yuboradi", async () => {
    const { svc, saved } = makeSvc([
      { external_id: 'A-1', qr_code_token: 'qr-a1' },
    ]);
    const res = (await svc.receiveExternalOrders(
      { integration_id: 'int-1', orders: [extOrder('A-1', 'QR-A1')] },
      USER,
    )) as { data: { created_orders: number; skipped_orders: number } };
    expect(res.data).toMatchObject({ created_orders: 0, skipped_orders: 1 });
    expect(saved).toHaveLength(0);
  });

  it('bitta yuborishda ikki marta kelgan posilkadan bitta buyurtma yaratiladi', async () => {
    const { svc, saved } = makeSvc();
    const res = (await svc.receiveExternalOrders(
      {
        integration_id: 'int-1',
        orders: [extOrder('A-1', 'QR-A1'), extOrder('A-1', 'QR-A1')],
      },
      USER,
    )) as { data: { created_orders: number; skipped_orders: number } };
    expect(res.data).toMatchObject({ created_orders: 1, skipped_orders: 1 });
    expect(saved).toHaveLength(1);
  });

  it('bir market importlari qulf bilan ketma-ket bajariladi', async () => {
    const { svc, queryRunner } = makeSvc();
    await svc.receiveExternalOrders(
      { integration_id: 'int-1', orders: [extOrder('A-1', 'QR-A1')] },
      USER,
    );
    expect(queryRunner.query).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      ['external_import:m-1'],
    );
    // Qulf dublikat so'rovlaridan OLDIN olinishi shart.
    const lockOrder = queryRunner.query.mock.invocationCallOrder[0];
    const firstDedupQuery =
      queryRunner.manager.createQueryBuilder.mock.invocationCallOrder[0];
    expect(lockOrder).toBeLessThan(firstDedupQuery);
  });
});
