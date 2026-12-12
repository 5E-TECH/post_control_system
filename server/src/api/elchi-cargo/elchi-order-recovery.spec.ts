/// <reference types="jest" />
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Order_status, Post_status, Roles } from 'src/common/enums';
import { OrderService } from '../order/order.service';
import { ElchiOrderRecoveryService } from './elchi-order-recovery.service';
import { ElchiShipmentService } from './elchi-shipment.service';

/**
 * ELCHI'GA TOPSHIRILMAGAN BUYURTMANI RIZO'DA YOPISH (staging 2-topilma,
 * 2026-12-11).
 *
 * Elchi'da `new` posilka bekor qilindi — boshqaruv Rizo'ga qaytdi, lekin
 * buyurtma Elchi virtual vakil-kuryerining pochtasida «Yo'lda» qotdi:
 * uni faqat kuryer roli bekor qila olardi, admin panelida bekor qilish yoki
 * omborga qaytarish amali yo'q edi.
 */

const admin = { id: 'admin-1', role: Roles.ADMIN } as any;
const ELCHI_COURIER = 'elchi-courier';

function stuckOrder(over: Record<string, unknown> = {}) {
  return {
    id: 'o-1',
    order_number: 100003,
    status: Order_status.ON_THE_ROAD,
    control_owner: null as string | null,
    post_id: 'p-elchi',
    post: { id: 'p-elchi', courier_id: ELCHI_COURIER },
    ...over,
  };
}

function buildRecovery(opts: {
  order?: Record<string, unknown> | null;
  shipment?: Record<string, unknown> | null;
  liveStatus?: string | null;
  courierId?: string | null;
}) {
  const shipmentSvc: any = Object.create(ElchiShipmentService.prototype);
  shipmentSvc.readElchiStatus = jest
    .fn()
    .mockResolvedValue(opts.liveStatus ?? null);
  shipmentSvc.scheduleBatchResync = jest.fn();
  const orderService = {
    returnElchiUndeliveredToWarehouse: jest.fn().mockResolvedValue({
      status: Order_status.RECEIVED,
    }),
    cancelElchiUndelivered: jest.fn().mockResolvedValue({
      status: Order_status.CANCELLED_SENT,
    }),
  };
  const svc: any = Object.create(ElchiOrderRecoveryService.prototype);
  svc.configRepo = {
    findOne: jest.fn().mockResolvedValue({
      elchi_courier_user_id:
        opts.courierId === undefined ? ELCHI_COURIER : opts.courierId,
    }),
  };
  svc.orderRepo = {
    findOne: jest
      .fn()
      .mockResolvedValue(opts.order === undefined ? stuckOrder() : opts.order),
  };
  svc.shipmentRepo = {
    findOne: jest.fn().mockResolvedValue(opts.shipment ?? null),
  };
  svc.shipmentService = shipmentSvc;
  svc.orderService = orderService;
  return { svc, orderService, shipmentSvc };
}

describe('ElchiOrderRecoveryService — Elchi tomonidan tekshiruv', () => {
  it("Elchi'da `new` posilka bekor qilingan — omborga qaytariladi (qator saqlanadi)", async () => {
    const { svc, orderService } = buildRecovery({
      shipment: { id: 's-1', elchi_shipment_id: '541', elchi_status: 'new' },
      liveStatus: 'cancelled',
    });
    await svc.returnToWarehouse('o-1', admin);
    const [orderId, courierId, actor, options] =
      orderService.returnElchiUndeliveredToWarehouse.mock.calls[0];
    expect([orderId, courierId, actor]).toEqual(['o-1', ELCHI_COURIER, admin]);
    // Elchi'dagi bekor posilka qatori QOLADI — qayta jo'natishda darvoza
    // uni ko'rishi kerak (Elchi eski posilkani qaytaradi).
    expect(options.inTransaction).toBeUndefined();
  });

  it("Elchi umuman yaratmagan (last_error) — bekor qilinadi, qator shu commit'da o'chiriladi", async () => {
    const { svc, orderService } = buildRecovery({
      shipment: {
        id: 's-1',
        elchi_shipment_id: null,
        last_error: 'Elchi 409: telefon band',
      },
    });
    await svc.cancel('o-1', admin);
    const options = orderService.cancelElchiUndelivered.mock.calls[0][3];
    const del = jest.fn();
    await options.inTransaction({ manager: { delete: del } });
    expect(del).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ id: 's-1' }),
    );
  });

  it("Elchi'da posilka hali faol — rad etiladi (ikki tizimda faol bo'lmasin)", async () => {
    const { svc, orderService } = buildRecovery({
      shipment: { id: 's-1', elchi_shipment_id: '541', elchi_status: 'new' },
      liveStatus: 'new',
    });
    const err = await svc.cancel('o-1', admin).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(String(err.message)).toMatch(/hali faol/);
    expect(orderService.cancelElchiUndelivered).not.toHaveBeenCalled();
  });

  it("Elchi o'qilmasa — bizdagi oxirgi holat (bekor) bo'yicha", async () => {
    const { svc, orderService } = buildRecovery({
      shipment: {
        id: 's-1',
        elchi_shipment_id: '541',
        elchi_status: 'cancelled',
      },
      liveStatus: null,
    });
    await svc.returnToWarehouse('o-1', admin);
    expect(orderService.returnElchiUndeliveredToWarehouse).toHaveBeenCalled();
  });

  it('boshqaruv Elchi\'da — rad (avval «Elchi\'da bekor qilish»)', async () => {
    const { svc, orderService } = buildRecovery({
      order: stuckOrder({ control_owner: 'elchi' }),
    });
    await expect(svc.returnToWarehouse('o-1', admin)).rejects.toThrow(
      ConflictException,
    );
    expect(orderService.returnElchiUndeliveredToWarehouse).not.toHaveBeenCalled();
  });

  it('pochta boshqa kuryerda — rad', async () => {
    const { svc } = buildRecovery({
      order: stuckOrder({ post: { id: 'p-1', courier_id: 'oddiy-kuryer' } }),
    });
    await expect(svc.cancel('o-1', admin)).rejects.toThrow(BadRequestException);
  });

  it("allaqachon yakunlangan buyurtma — rad", async () => {
    const { svc } = buildRecovery({
      order: stuckOrder({ status: Order_status.SOLD }),
    });
    await expect(svc.cancel('o-1', admin)).rejects.toThrow(/faqat/);
  });

  it("Elchi'ga yuborilayotgan paytda — rad (poyga yo'q)", async () => {
    const { svc, shipmentSvc, orderService } = buildRecovery({});
    shipmentSvc.inFlightOrderIds().add('o-1');
    await expect(svc.returnToWarehouse('o-1', admin)).rejects.toThrow(
      /yuborilmoqda/,
    );
    expect(orderService.returnElchiUndeliveredToWarehouse).not.toHaveBeenCalled();
  });

  it("omborga qaytarilgach — ESKI qopning Elchi'dagi hajmi yangilanadi", async () => {
    const { svc, shipmentSvc } = buildRecovery({ liveStatus: 'cancelled' });
    await svc.returnToWarehouse('o-1', admin);
    expect(shipmentSvc.scheduleBatchResync).toHaveBeenCalledWith('p-elchi');
  });

  it("bekor qilingach — qopning Elchi'dagi hajmi yangilanadi", async () => {
    const { svc, shipmentSvc } = buildRecovery({ liveStatus: 'cancelled' });
    await svc.cancel('o-1', admin);
    expect(shipmentSvc.scheduleBatchResync).toHaveBeenCalledWith('p-elchi');
  });

  it('amal rad etilsa — qop hajmiga tegilmaydi', async () => {
    const { svc, shipmentSvc } = buildRecovery({
      order: stuckOrder({ status: Order_status.SOLD }),
    });
    await expect(svc.cancel('o-1', admin)).rejects.toThrow();
    expect(shipmentSvc.scheduleBatchResync).not.toHaveBeenCalled();
  });
});

function buildOrderSvc(order: Record<string, unknown>, opts: {
  courierId?: string;
  newPost?: Record<string, unknown> | null;
} = {}) {
  const oldPost = {
    id: 'p-elchi',
    courier_id: opts.courierId ?? ELCHI_COURIER,
    order_quantity: 3,
    post_total_price: 750000,
  };
  const updates: Array<{ entity: string; where: any; patch: any }> = [];
  const manager = {
    findOne: jest.fn(async (entity: { name: string }, q: any) => {
      if (entity.name === 'OrderEntity') return order;
      if (entity.name === 'DistrictEntity') {
        return { id: 'd-1', assigned_region: 'r-tosh' };
      }
      if (entity.name === 'PostEntity') {
        if (q.where.id === 'p-elchi') return oldPost;
        if (q.where.status === Post_status.NEW) {
          return opts.newPost === undefined
            ? { id: 'p-new', order_quantity: 1, post_total_price: 100000 }
            : opts.newPost;
        }
      }
      return null;
    }),
    update: jest.fn(async (entity: { name: string }, where: any, patch: any) => {
      updates.push({ entity: entity.name, where, patch });
      return { affected: 1 };
    }),
    create: jest.fn((_e: unknown, x: any) => ({ id: 'p-created', ...x })),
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
  const svc: any = Object.create(OrderService.prototype);
  svc.dataSource = {
    createQueryRunner: () => qr,
    transaction: (fn: (m: unknown) => unknown) => fn(manager),
  };
  svc.activityLog = { log: jest.fn() };
  svc.logger = { warn: jest.fn() };
  return { svc, qr, manager, updates };
}

describe('OrderService.returnElchiUndeliveredToWarehouse', () => {
  const order = {
    id: 'o-1',
    order_number: 100003,
    status: Order_status.ON_THE_ROAD,
    control_owner: null,
    post_id: 'p-elchi',
    district_id: 'd-1',
    customer_id: 'cu-1',
    total_price: 250000,
  };

  it("«Qabul qilingan», viloyatning yangi pochtasiga; hisoblagichlar to'g'ri", async () => {
    const { svc, qr, updates } = buildOrderSvc(order);
    const hook = jest.fn();
    const res = await svc.returnElchiUndeliveredToWarehouse(
      'o-1',
      ELCHI_COURIER,
      admin,
      { inTransaction: hook },
    );
    expect(res).toMatchObject({ status: Order_status.RECEIVED, post_id: 'p-new' });
    expect(updates).toEqual(
      expect.arrayContaining([
        {
          entity: 'OrderEntity',
          where: { id: 'o-1' },
          patch: {
            status: Order_status.RECEIVED,
            post_id: 'p-new',
            return_requested: false,
          },
        },
        {
          entity: 'PostEntity',
          where: { id: 'p-elchi' },
          patch: { order_quantity: 2, post_total_price: 500000 },
        },
        {
          entity: 'PostEntity',
          where: { id: 'p-new' },
          patch: { order_quantity: 2, post_total_price: 350000 },
        },
      ]),
    );
    // Elchi qatori Rizo bilan BIR commit'da.
    expect(hook).toHaveBeenCalledWith(qr);
    expect(hook.mock.invocationCallOrder[0]).toBeLessThan(
      qr.commitTransaction.mock.invocationCallOrder[0],
    );
  });

  it('vakil-kuryer pochtasida emas — rad, hech narsa yozilmaydi', async () => {
    const { svc, qr, updates } = buildOrderSvc(order, {
      courierId: 'oddiy-kuryer',
    });
    await expect(
      svc.returnElchiUndeliveredToWarehouse('o-1', ELCHI_COURIER, admin),
    ).rejects.toThrow(/Elchi kuryeri pochtasida emas/);
    expect(updates).toHaveLength(0);
    expect(qr.rollbackTransaction).toHaveBeenCalled();
  });

  it("qulf ostida Elchi boshqaruvi qaytgan bo'lsa — rad", async () => {
    const { svc, updates } = buildOrderSvc({ ...order, control_owner: 'elchi' });
    await expect(
      svc.returnElchiUndeliveredToWarehouse('o-1', ELCHI_COURIER, admin),
    ).rejects.toThrow(ConflictException);
    expect(updates).toHaveLength(0);
  });
});

describe('OrderService.cancelElchiUndelivered', () => {
  it("vakil-kuryer nomidan xarajatsiz bekor, so'ng CANCELLED_SENT (skaner kutadi)", async () => {
    const order = {
      id: 'o-1',
      order_number: 100003,
      status: Order_status.ON_THE_ROAD,
      control_owner: null,
      post_id: 'p-elchi',
    };
    const { svc } = buildOrderSvc(order);
    svc.cancelOrder = jest.fn().mockResolvedValue({ statusCode: 200 });
    svc.orderRepo = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      findOne: jest.fn().mockResolvedValue({
        ...order,
        status: Order_status.CANCELLED_SENT,
      }),
    };
    const hook = jest.fn();
    const res = await svc.cancelElchiUndelivered('o-1', ELCHI_COURIER, admin, {
      inTransaction: hook,
    });

    const [actor, id, dto, options] = svc.cancelOrder.mock.calls[0];
    expect(actor).toMatchObject({ id: ELCHI_COURIER, role: Roles.COURIER });
    expect(id).toBe('o-1');
    expect(dto).toMatchObject({ extraCost: 0 });
    // Boshqaruv guardi CHETLAB O'TILMAYDI — u Rizo'da bo'lishi shart.
    expect(options.bypassControlGuard).toBeUndefined();
    expect(options.inTransaction).toBe(hook);
    expect(svc.orderRepo.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'o-1' }),
      { status: Order_status.CANCELLED_SENT },
    );
    expect(res).toMatchObject({ status: Order_status.CANCELLED_SENT });
  });

  it("Elchi boshqaruvidagi buyurtma — bekor qilinmaydi", async () => {
    const { svc } = buildOrderSvc({
      id: 'o-1',
      status: Order_status.ON_THE_ROAD,
      control_owner: 'elchi',
      post_id: 'p-elchi',
    });
    svc.cancelOrder = jest.fn();
    await expect(
      svc.cancelElchiUndelivered('o-1', ELCHI_COURIER, admin),
    ).rejects.toThrow(ConflictException);
    expect(svc.cancelOrder).not.toHaveBeenCalled();
  });
});
