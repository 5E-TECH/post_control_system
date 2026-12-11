/// <reference types="jest" />
import { ConflictException } from '@nestjs/common';
import { Order_status, Roles, Where_deliver } from 'src/common/enums';
import { OrderService } from './order.service';
import { UserService } from '../users/users.service';

/**
 * ELCHI'GA JO'NATILGAN BUYURTMANI TAHRIRLASH (staging E2E, 2026-12-11).
 *
 * B7: Elchi'ga topshirilgan buyurtmani tahrirlash bloklanmasdi va o'zgarish
 * Elchi'ga bormasdi — Elchi kuryeri eski telefonga qo'ng'iroq qilib, eski
 * narxni yig'ardi. Endi rad etiladi va sababi aytiladi.
 *
 * 1-topilma: Elchi posilkani rad etgan (yaratilmagan) buyurtma «Yo'lda»
 * bo'lgani uchun mijoz ma'lumotini tuzatib bo'lmasdi — oyna «sababi
 * tuzatilgach qayta jo'nating» desa ham. Endi shu holatda tuzatish mumkin.
 */

const admin = { id: 'admin-1', role: Roles.ADMIN } as any;

function onTheRoadOrder(over: Record<string, unknown> = {}) {
  return {
    id: 'o-1',
    order_number: 100003,
    status: Order_status.ON_THE_ROAD,
    control_owner: null as string | null,
    post_id: 'p-elchi',
    customer_id: 'cu-1',
    district_id: 'd-1',
    address: 'Chilonzor 12',
    where_deliver: Where_deliver.ADDRESS,
    total_price: 250000,
    comment: null,
    market_tariff: null,
    courier_tariff: null,
    user_id: 'm-1',
    ...over,
  };
}

function buildOrderSvc(opts: {
  order: Record<string, unknown>;
  shipment?: Record<string, unknown> | null;
  customer?: Record<string, unknown>;
}) {
  const saved: any[] = [];
  const customer = opts.customer ?? {
    id: 'cu-1',
    name: 'Aliyev Vali',
    phone_number: '+998901234567',
  };
  const manager = {
    findOne: jest.fn(async (entity: { name: string }) => {
      switch (entity.name) {
        case 'OrderEntity':
          return opts.order;
        case 'ElchiShipmentEntity':
          return opts.shipment ?? null;
        case 'UserEntity':
          // updateOrder tarif yo'li — market; updateOrderAddress — mijoz.
          return { ...customer, tariff_center: 0, tariff_home: 0 };
        case 'DistrictEntity':
          return { id: 'd-2', assigned_region: 'r-1' };
        default:
          return null;
      }
    }),
    save: jest.fn(async (x: unknown) => {
      saved.push(JSON.parse(JSON.stringify(x)));
      return x;
    }),
  };
  const qr = {
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager,
  };
  const svc: any = Object.create(OrderService.prototype);
  svc.dataSource = { createQueryRunner: () => qr };
  svc.activityLog = { log: jest.fn() };
  svc.marketplaceSync = { applyFeeBasisChange: jest.fn() };
  return { svc, qr, manager, saved };
}

describe("B7 — Elchi boshqaruvidagi buyurtmani tahrirlash rad etiladi", () => {
  it("narx o'zgartirilsa — 409, sababi aytiladi (Elchi'ga bormaydi)", async () => {
    const { svc, qr } = buildOrderSvc({
      order: onTheRoadOrder({ control_owner: 'elchi' }),
    });
    const err = await svc
      .updateOrder('o-1', { total_price: 300000 }, admin)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(String(err.message)).toMatch(/#100003 Elchi'ga topshirilgan/);
    expect(String(err.message)).toMatch(/narx/);
    expect(String(err.message)).toMatch(/Elchi'ga bormaydi/);
    expect(qr.commitTransaction).not.toHaveBeenCalled();
  });

  it('yetkazish turi tarif bilan birga — tarif ham saqlanmaydi (avval jim o‘tardi)', async () => {
    const { svc, qr, manager } = buildOrderSvc({
      order: onTheRoadOrder({ control_owner: 'elchi' }),
    });
    const err = await svc
      .updateOrder(
        'o-1',
        { where_deliver: Where_deliver.CENTER, market_tariff: 30000 },
        admin,
      )
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(String(err.message)).toMatch(/yetkazish turi/);
    expect(manager.save).not.toHaveBeenCalled();
    expect(qr.commitTransaction).not.toHaveBeenCalled();
  });

  it("faqat tarif (Rizo'ning ichki hisobi) — ruxsat", async () => {
    const { svc, qr } = buildOrderSvc({
      order: onTheRoadOrder({ control_owner: 'elchi' }),
    });
    const res = await svc.updateOrder('o-1', { market_tariff: 30000 }, admin);
    expect(res).toMatchObject({ statusCode: 200 });
    expect(qr.commitTransaction).toHaveBeenCalled();
  });

  it("manzil/telefon (order/:id/address) — 409, sababi aytiladi", async () => {
    const { svc, manager } = buildOrderSvc({
      order: onTheRoadOrder({ control_owner: 'elchi' }),
    });
    const err = await svc
      .updateOrderAddress(
        'o-1',
        { client_phone_number: '+998935554433', district_id: 'd-1' },
        admin,
      )
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(String(err.message)).toMatch(/mijoz telefoni/);
    expect(manager.save).not.toHaveBeenCalled();
  });
});

describe("1-topilma — Elchi'ga yetmagan buyurtmani tuzatish", () => {
  const failedShipment = {
    order_id: 'o-1',
    post_id: 'p-elchi',
    elchi_shipment_id: null,
    last_error:
      "Elchi posilka yaratolmaydi — Bu telefon raqam boshqa rolda allaqachon mavjud",
  };

  it("Elchi rad etgan (yaratilmagan) — telefon, ism va manzil tuzatiladi", async () => {
    const { svc, saved, qr } = buildOrderSvc({
      order: onTheRoadOrder(),
      shipment: failedShipment,
    });
    const res = await svc.updateOrderAddress(
      'o-1',
      {
        client_name: 'Aliyev Vali',
        client_phone_number: '+998935554433',
        address: 'Chilonzor 14',
        // UI formani to'liq yuboradi — tuman o'zgarmagan.
        district_id: 'd-1',
      },
      admin,
    );
    expect(res).toMatchObject({ statusCode: 200 });
    expect(qr.commitTransaction).toHaveBeenCalled();
    expect(saved).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ phone_number: '+998935554433' }),
        expect.objectContaining({ id: 'o-1', address: 'Chilonzor 14' }),
      ]),
    );
    // Pochtaga tegilmaydi — u Elchi kuryerida.
    expect(saved.find((x) => x.id === 'o-1').post_id).toBe('p-elchi');
  });

  it("tumanni o'zgartirib bo'lmaydi — pochta Elchi kuryerida", async () => {
    const { svc, manager } = buildOrderSvc({
      order: onTheRoadOrder(),
      shipment: failedShipment,
    });
    const err = await svc
      .updateOrderAddress('o-1', { district_id: 'd-2' }, admin)
      .catch((e: unknown) => e);
    expect(String(err.message)).toMatch(/tumanini o'zgartirib bo'lmaydi/);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it("hali navbatda (xato yo'q) — tahrir yo'q (yuborilayotgan ma'lumot bilan poyga)", async () => {
    const { svc, manager } = buildOrderSvc({
      order: onTheRoadOrder(),
      shipment: { ...failedShipment, last_error: null },
    });
    const err = await svc
      .updateOrderAddress('o-1', { client_phone_number: '+998935554433' }, admin)
      .catch((e: unknown) => e);
    expect(String(err.message)).toMatch(/manzilini o'zgartirish mumkin emas/);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('xato boshqa (eski) pochtaga tegishli — tahrir yo‘q', async () => {
    const { svc } = buildOrderSvc({
      order: onTheRoadOrder(),
      shipment: { ...failedShipment, post_id: 'p-old' },
    });
    await expect(
      svc.updateOrderAddress('o-1', { address: 'x' }, admin),
    ).rejects.toThrow(/manzilini o'zgartirish mumkin emas/);
  });

  it("Elchi posilkasi yaratilgan — tahrir yo'q (B7 bilan zid emas)", async () => {
    const { svc } = buildOrderSvc({
      order: onTheRoadOrder(),
      shipment: { ...failedShipment, elchi_shipment_id: '541' },
    });
    await expect(
      svc.updateOrderAddress('o-1', { address: 'x' }, admin),
    ).rejects.toThrow(/manzilini o'zgartirish mumkin emas/);
  });
});

describe("B7 — mijoz kartasidan ism/telefon (user/customer/name-phone)", () => {
  function buildUserSvc(elchiOrders: Array<Record<string, unknown>>) {
    const customer = {
      id: 'cu-1',
      name: 'Aliyev Vali',
      phone_number: '+998901234567',
    };
    const manager = {
      findOne: jest.fn().mockResolvedValue(customer),
      find: jest.fn().mockResolvedValue(elchiOrders),
      save: jest.fn(async (x: unknown) => x),
    };
    const qr = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager,
    };
    const svc = Object.create(UserService.prototype) as UserService;
    Object.assign(svc as unknown as Record<string, unknown>, {
      dataSource: { createQueryRunner: () => qr },
    });
    return { svc, manager };
  }

  it("mijozning faol buyurtmasi Elchi'da — 409, sababi aytiladi", async () => {
    const { svc, manager } = buildUserSvc([
      { id: 'o-1', order_number: 100003 },
    ]);
    const err = await svc
      .updateCustomerNamePhone('cu-1', { phone_number: '+998935554433' } as any)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(String((err as Error).message)).toMatch(/#100003/);
    expect(String((err as Error).message)).toMatch(/mijoz telefoni/);
    expect(manager.save).not.toHaveBeenCalled();
    // Faqat faol (yo'ldagi/kutilayotgan) Elchi buyurtmalari qidiriladi.
    expect(manager.find.mock.calls[0][1].where).toMatchObject({
      customer_id: 'cu-1',
      control_owner: 'elchi',
    });
  });

  it("Elchi'da faol buyurtma yo'q — saqlanadi", async () => {
    const { svc, manager } = buildUserSvc([]);
    await svc.updateCustomerNamePhone('cu-1', {
      phone_number: '+998935554433',
    } as any);
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ phone_number: '+998935554433' }),
    );
  });

  it("qiymat o'zgarmagan — Elchi tekshirilmaydi, to'silmaydi", async () => {
    const { svc, manager } = buildUserSvc([{ id: 'o-1', order_number: 1 }]);
    await svc.updateCustomerNamePhone('cu-1', {
      name: 'Aliyev Vali',
      phone_number: '+998901234567',
    } as any);
    expect(manager.find).not.toHaveBeenCalled();
    expect(manager.save).toHaveBeenCalled();
  });
});
