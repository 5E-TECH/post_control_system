/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { In, Not } from 'typeorm';
import { Order_status, Where_deliver } from 'src/common/enums';
import { ElchiShipmentService } from './elchi-shipment.service';

/**
 * QOP HAJMI — qopdan buyurtma olib qolingach Elchi'dagi son yangilanadi
 * (staging e2e, 2026-12-11).
 *
 * Qopda 3 ta buyurtma edi, 2 tasi Elchi'ga yetmadi va omborga qaytarildi.
 * Elchi'ga esa «qopda 3 ta» deyilgan edi: skaner «1/3, 2 tasi yetishmaydi»
 * deb ko'rsatib turardi. Endi qopda qolgan, hali qabul qilinmagan (`new`)
 * posilkalar yangi son bilan qayta yuboriladi — Elchi idempotent, faqat
 * qop hajmini yangilaydi.
 */

const POST = 'p-bag';
const BAG_QR = 'BAG-QR-1';

function bagOrder(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    order_number: 100100,
    status: Order_status.ON_THE_ROAD,
    post_id: POST,
    post: { id: POST, qr_code_token: BAG_QR, courier_id: 'elchi-courier' },
    qr_code_token: `LABEL-${id}`,
    district_id: 'd-1',
    district: { name: 'Olmazor' },
    address: 'Olmazor 1',
    where_deliver: Where_deliver.CENTER,
    total_price: 300000,
    comment: null,
    customer: { name: 'Test Mijoz', phone_number: '+998901234567' },
    items: [{ quantity: 1, product: { id: 'pr-1', name: 'Mahsulot' } }],
    ...over,
  };
}

function buildSvc(
  opts: {
    rows?: Array<{ order_id: string; elchi_status: string | null }>;
    bagCount?: number;
    orders?: Record<string, Record<string, unknown>>;
    shipments?: Record<string, Record<string, unknown>>;
    createShipment?: jest.Mock;
    config?: unknown;
    geo?: unknown;
  } = {},
) {
  const svc: any = Object.create(ElchiShipmentService.prototype);
  svc.configRepo = {
    findOne: jest.fn().mockResolvedValue(
      opts.config === undefined
        ? {
            id: 'cfg',
            is_active: true,
            elchi_market_id: '500',
            elchi_courier_user_id: null,
          }
        : opts.config,
    ),
  };
  svc.userRepo = { findOne: jest.fn().mockResolvedValue(null) };
  const orders = opts.orders ?? {
    'o-1': bagOrder('o-1'),
    'o-2': bagOrder('o-2'),
  };
  svc.orderRepo = {
    count: jest.fn().mockResolvedValue(opts.bagCount ?? 2),
    findOne: jest.fn(({ where }: any) =>
      Promise.resolve(orders[where.id] ?? null),
    ),
  };
  const shipments = opts.shipments ?? {
    'o-1': { order_id: 'o-1', elchi_shipment_id: '701', post_id: POST },
    'o-2': { order_id: 'o-2', elchi_shipment_id: '702', post_id: POST },
  };
  const qb: any = {
    innerJoin: jest.fn(() => qb),
    select: jest.fn(() => qb),
    addSelect: jest.fn(() => qb),
    where: jest.fn(() => qb),
    andWhere: jest.fn(() => qb),
    getRawMany: jest.fn().mockResolvedValue(
      opts.rows ?? [
        { order_id: 'o-1', elchi_status: 'new' },
        { order_id: 'o-2', elchi_status: 'new' },
      ],
    ),
  };
  svc.shipmentRepo = {
    createQueryBuilder: jest.fn(() => qb),
    findOne: jest.fn(({ where }: any) =>
      Promise.resolve(shipments[where.order_id] ?? null),
    ),
    save: jest.fn(),
    update: jest.fn(),
  };
  svc.api = {
    createShipment:
      opts.createShipment ??
      jest.fn((body: any) =>
        Promise.resolve({
          shipment_id: body.external_order_id === 'o-1' ? '701' : '702',
          idempotent: true,
          order_status: 'new',
          batch_updated: true,
          batch_mismatch: false,
        }),
      ),
  };
  svc.configService = {
    resolveElchiGeo: jest
      .fn()
      .mockResolvedValue(
        opts.geo === undefined
          ? { elchi_district_id: '482', elchi_region_id: '17' }
          : opts.geo,
      ),
  };
  svc.activityLog = { log: jest.fn() };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { svc, qb };
}

describe('ElchiShipmentService.resyncBatchSize — qop hajmi', () => {
  it('qopda qolgan `new` posilkalar yangi son bilan qayta yuboriladi', async () => {
    const { svc } = buildSvc({ bagCount: 2 });
    const res = await svc.resyncBatchSize(POST);

    expect(res).toEqual({ size: 2, updated: 2, failed: 0 });
    expect(svc.api.createShipment).toHaveBeenCalledTimes(2);
    const body = svc.api.createShipment.mock.calls[0][0];
    expect(body).toMatchObject({
      external_order_id: 'o-1',
      batch_ref: POST,
      batch_label_token: BAG_QR,
      batch_size: 2,
      cod_amount: 300000,
      subtotal: 300000,
      label_token: 'LABEL-o-1',
    });
  });

  it("Rizo qopdan olib qolgan buyurtmalar sanalmaydi (bekor va bekor-jo'natilgan)", async () => {
    const { svc } = buildSvc();
    await svc.resyncBatchSize(POST);
    expect(svc.orderRepo.count).toHaveBeenCalledWith({
      where: {
        post_id: POST,
        status: Not(In([Order_status.CANCELLED, Order_status.CANCELLED_SENT])),
      },
    });
  });

  it('Elchi qabul qilgan posilka qayta yuborilmaydi', async () => {
    const { svc } = buildSvc({
      rows: [
        { order_id: 'o-1', elchi_status: 'waiting' },
        { order_id: 'o-2', elchi_status: 'new' },
      ],
    });
    const res = await svc.resyncBatchSize(POST);
    expect(svc.api.createShipment).toHaveBeenCalledTimes(1);
    expect(svc.api.createShipment.mock.calls[0][0].external_order_id).toBe(
      'o-2',
    );
    expect(res.updated).toBe(1);
  });

  it("Rizo'dagi posilka yozuviga tegilmaydi (faqat ko'rsatkich)", async () => {
    const { svc } = buildSvc();
    await svc.resyncBatchSize(POST);
    expect(svc.shipmentRepo.save).not.toHaveBeenCalled();
    expect(svc.shipmentRepo.update).not.toHaveBeenCalled();
    expect(svc.activityLog.log).not.toHaveBeenCalled();
  });

  it('bitta posilkada xato — qolganlari davom etadi, xato tashqariga chiqmaydi', async () => {
    const createShipment = jest.fn((body: any) =>
      body.external_order_id === 'o-1'
        ? Promise.reject(new Error('timeout'))
        : Promise.resolve({
            shipment_id: '702',
            idempotent: true,
            order_status: 'new',
            batch_updated: true,
          }),
    );
    const { svc } = buildSvc({ createShipment });
    const res = await svc.resyncBatchSize(POST);
    expect(res).toEqual({ size: 2, updated: 1, failed: 1 });
    expect(svc.logger.warn).toHaveBeenCalled();
  });

  it("Elchi boshqa posilka qaytarsa — o'zgartirilmadi deb sanaladi", async () => {
    const createShipment = jest.fn().mockResolvedValue({
      shipment_id: '999',
      idempotent: true,
      order_status: 'new',
      batch_updated: true,
    });
    const { svc } = buildSvc({
      rows: [{ order_id: 'o-1', elchi_status: 'new' }],
      createShipment,
    });
    const res = await svc.resyncBatchSize(POST);
    expect(res).toEqual({ size: 2, updated: 0, failed: 1 });
  });

  it('qop qabul qilinib bo`lgan (`batch_mismatch`) — xato emas', async () => {
    const createShipment = jest.fn().mockResolvedValue({
      shipment_id: '701',
      idempotent: true,
      order_status: 'new',
      batch_updated: false,
      batch_mismatch: true,
    });
    const { svc } = buildSvc({
      rows: [{ order_id: 'o-1', elchi_status: 'new' }],
      createShipment,
    });
    const res = await svc.resyncBatchSize(POST);
    expect(res).toEqual({ size: 2, updated: 0, failed: 0 });
  });

  it("integratsiya o'chiq — Elchi'ga so'rov yuborilmaydi", async () => {
    const { svc } = buildSvc({
      config: {
        id: 'cfg',
        is_active: false,
        elchi_market_id: '500',
        elchi_courier_user_id: null,
      },
    });
    const res = await svc.resyncBatchSize(POST);
    expect(res).toEqual({ size: 0, updated: 0, failed: 0 });
    expect(svc.api.createShipment).not.toHaveBeenCalled();
  });

  it("Elchi qabuli yopiq — so'rov yuborilmaydi", async () => {
    const { svc } = buildSvc();
    svc.intakeClosedUntil = Date.now() + 60_000;
    await svc.resyncBatchSize(POST);
    expect(svc.api.createShipment).not.toHaveBeenCalled();
  });

  it("qop bo'sh qoldi — so'rov yuborilmaydi", async () => {
    const { svc } = buildSvc({ bagCount: 0 });
    const res = await svc.resyncBatchSize(POST);
    expect(res.size).toBe(0);
    expect(svc.api.createShipment).not.toHaveBeenCalled();
  });

  it('hozir yuborilayotgan buyurtma o`tkazib yuboriladi (poyga yo`q)', async () => {
    const { svc } = buildSvc({
      rows: [{ order_id: 'o-1', elchi_status: 'new' }],
    });
    svc.inFlightOrderIds().add('o-1');
    await svc.resyncBatchSize(POST);
    expect(svc.api.createShipment).not.toHaveBeenCalled();
  });

  it('buyurtma boshqa pochtaga ko`chgan — qayta yuborilmaydi', async () => {
    const { svc } = buildSvc({
      rows: [{ order_id: 'o-1', elchi_status: 'new' }],
      orders: { 'o-1': bagOrder('o-1', { post_id: 'p-other' }) },
    });
    await svc.resyncBatchSize(POST);
    expect(svc.api.createShipment).not.toHaveBeenCalled();
  });

  it("qayta jo'natishda qop hajmi ham shu qoida bilan sanaladi", async () => {
    const { svc } = buildSvc({ bagCount: 1 });
    await expect(svc.resolveBatchSize(POST)).resolves.toBe(1);
    await expect(svc.resolveBatchSize(POST, 3)).resolves.toBe(3);
  });
});
