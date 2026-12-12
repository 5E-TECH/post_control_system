/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/require-await */
import { Order_status } from 'src/common/enums';
import { OrderEntity } from 'src/core/entity/order.entity';
import { OrderItemEntity } from 'src/core/entity/order-item.entity';
import { ElchiShipmentEntity } from 'src/core/entity/elchi-shipment.entity';
import {
  ELCHI_REMAINDER_EVENT,
  ElchiRemainderService,
  matchRemainderItems,
} from './elchi-remainder.service';
import { ElchiWebhookService } from './elchi-webhook.service';

/**
 * Elchi E6 — qisman sotuvdan qolgan qism (Elchi-Backend PR #916, §6.5.4).
 * Staging misoli: asl posilka №558, qolgan qism №561.
 */

const PARENT_SHIPMENT = {
  id: 'ps-1',
  order_id: '11111111-1111-4111-8111-111111111111',
  post_id: 'post-1',
  elchi_shipment_id: '558',
  elchi_status: 'sold',
};

const PARENT_ITEMS = [
  {
    id: 'it-a',
    productId: 'prod-a',
    quantity: 2,
    product: { name: 'Futbolka' },
  },
  { id: 'it-b', productId: 'prod-b', quantity: 1, product: { name: 'Kepka' } },
];

const remainderEvent = (over: Record<string, unknown> = {}) => ({
  event: ELCHI_REMAINDER_EVENT,
  event_id: 'ev-1',
  external_order_id: PARENT_SHIPMENT.order_id,
  shipment_id: 558,
  remaining_shipment_id: 561,
  status: 'cancelled',
  total_price: 90_000,
  remaining_items: [
    { external_product_id: 'prod-a', name: 'Futbolka', quantity: 1 },
  ],
  remaining_qr_code_token: 'CANCEL-AB12CD',
  occurred_at: '2026-12-12T08:00:00.000Z',
  ...over,
});

/** Tranzaksiya menejeri — yaratilgan/yangilangan narsalarni yozib boradi. */
function buildManager(opts: { childExistsInTx?: boolean } = {}) {
  const saved: any[] = [];
  const updates: any[] = [];
  const m: any = {
    findOne: jest.fn(async (entity: unknown) => {
      if (entity === OrderEntity) {
        return {
          id: PARENT_SHIPMENT.order_id,
          order_number: 100_021,
          user_id: 'market-1',
          customer_id: 'cust-1',
          where_deliver: 'address',
          post_id: 'post-1',
          district_id: 'dist-1',
          address: 'Toshkent',
          product_quantity: 3,
          control_owner: 'elchi',
          status: Order_status.SOLD,
        };
      }
      if (entity === ElchiShipmentEntity) {
        return opts.childExistsInTx ? { id: 'cs-race' } : null;
      }
      return null;
    }),
    find: jest.fn(async () => PARENT_ITEMS.map((i) => ({ ...i }))),
    update: jest.fn(async (entity: unknown, where: unknown, set: unknown) => {
      updates.push({ entity, where, set });
    }),
    create: jest.fn((entity: unknown, data: any) => ({
      __entity: entity,
      ...data,
    })),
    save: jest.fn(async (x: any) => {
      const withId = {
        ...x,
        id:
          x.__entity === OrderEntity
            ? 'child-order'
            : x.__entity === ElchiShipmentEntity
              ? 'cs-1'
              : `row-${saved.length}`,
      };
      saved.push(withId);
      return withId;
    }),
  };
  return { m, saved, updates };
}

function buildRemainder(
  over: {
    existingChild?: Record<string, unknown> | null;
    childOrder?: Record<string, unknown> | null;
    parentOrderStatus?: string;
    parentFound?: boolean;
    childExistsInTx?: boolean;
    /** Asl posilkaning Rizo'dagi boshqa qolgan qismlari (nabira himoyasi). */
    siblings?: Array<Record<string, unknown>>;
    /** Ulardan qo'shilmagan va ajratilmagan (tirik) bola buyurtmalar. */
    liveOrders?: Array<Record<string, unknown>>;
  } = {},
) {
  const { m, saved, updates } = buildManager({
    childExistsInTx: over.childExistsInTx,
  });
  const svc: any = Object.create(ElchiRemainderService.prototype);
  let child: any = over.existingChild ? { ...over.existingChild } : null;
  svc.shipmentRepo = {
    findOne: jest.fn(async ({ where }: any) => {
      if (where.elchi_shipment_id === '561') return child;
      if (where.order_id === PARENT_SHIPMENT.order_id) {
        return over.parentFound === false ? null : { ...PARENT_SHIPMENT };
      }
      if (where.elchi_shipment_id === '558') {
        return over.parentFound === false ? null : { ...PARENT_SHIPMENT };
      }
      return null;
    }),
    find: jest.fn(async () => over.siblings ?? []),
    save: jest.fn(async (x: any) => {
      child = { ...x };
      return x;
    }),
    update: jest.fn(async () => undefined),
  };
  svc.orderRepo = {
    find: jest.fn(async () => over.liveOrders ?? []),
    manager: {
      transaction: jest.fn(async (cb: (mm: unknown) => unknown) => {
        const res: any = await cb(m);
        if (res?.created) child = { ...res.child };
        return res;
      }),
    },
    findOne: jest.fn(async ({ where }: any) => {
      if (where.id === PARENT_SHIPMENT.order_id) {
        return {
          id: PARENT_SHIPMENT.order_id,
          status: over.parentOrderStatus ?? Order_status.SOLD,
        };
      }
      if ('childOrder' in over) {
        return over.childOrder
          ? { id: 'child-order', ...over.childOrder }
          : null;
      }
      return {
        id: 'child-order',
        order_number: 100_022,
        status: Order_status.CANCELLED,
      };
    }),
    update: jest.fn(async () => undefined),
  };
  svc.orderService = {
    markReturnedByElchi: jest.fn().mockResolvedValue({ kind: 'applied' }),
    mergeDetachedElchiChild: jest.fn().mockResolvedValue({
      merged: false,
      reason: 'bola buyurtma holati: cancelled (sent)',
    }),
  };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { svc, m, saved, updates, getChild: () => child };
}

const CONFIG = { elchi_courier_user_id: 'c-elchi' };

/** Elchi QR'i allaqachon yozilgan bola qatori (faqat holat o'zgarishi sinaladi). */
const CHILD_WITH_QR = {
  id: 'cs-1',
  order_id: 'child-order',
  elchi_shipment_id: '561',
  qr_code_token: 'CANCEL-AB12CD',
};

// ─────────────────────────────────────────────────────────────────────────
describe('matchRemainderItems — qolgan qism qatorlarini moslash', () => {
  it('`external_product_id` bo‘yicha moslaydi', () => {
    const res = matchRemainderItems(PARENT_ITEMS, [
      { external_product_id: 'prod-a', quantity: 1 },
    ]);
    expect(res.matched).toEqual([{ productId: 'prod-a', quantity: 1 }]);
    expect(res.unmatched).toEqual([]);
  });

  it('id `null` — NOMI bo‘yicha (katta-kichik harf, bo‘shliq farqi muhim emas)', () => {
    const res = matchRemainderItems(PARENT_ITEMS, [
      { external_product_id: null, name: '  kepka ', quantity: 1 },
    ]);
    expect(res.matched).toEqual([{ productId: 'prod-b', quantity: 1 }]);
  });

  it('nomi IKKI xil mahsulotga mos — taxmin qilinmaydi, moslanmagan', () => {
    const items = [
      ...PARENT_ITEMS,
      {
        id: 'it-c',
        productId: 'prod-c',
        quantity: 1,
        product: { name: 'Kepka' },
      },
    ];
    const res = matchRemainderItems(items, [{ name: 'Kepka', quantity: 1 }]);
    expect(res.matched).toEqual([]);
    expect(res.unmatched).toEqual(['Kepka × 1']);
  });

  it('buyurtmadagidan KO‘P dona — ortig‘i moslanmagan', () => {
    const res = matchRemainderItems(PARENT_ITEMS, [
      { external_product_id: 'prod-a', name: 'Futbolka', quantity: 5 },
    ]);
    expect(res.matched).toEqual([{ productId: 'prod-a', quantity: 2 }]);
    expect(res.unmatched).toEqual(['Futbolka × 3']);
  });
});

describe('ElchiRemainderService.fromSale — sotuv hodisasidagi qolgan qism', () => {
  it('`partial_sale` yo‘q — null (to‘liq sotuv o‘zgarmaydi)', () => {
    expect(ElchiRemainderService.fromSale({ status: 'sold' })).toBeNull();
  });

  it('narx tushirib sotuv (qolgan mahsulot yo‘q) — null', () => {
    expect(
      ElchiRemainderService.fromSale({
        partial_sale: true,
        remaining_items: [],
        remaining_total_price: 0,
        remaining_shipment_id: null,
      }),
    ).toBeNull();
  });

  it('qisman sotuv — qolgan qism manbai (boshlang‘ich holat `cancelled`)', () => {
    const src = ElchiRemainderService.fromSale({
      partial_sale: true,
      remaining_items: [{ external_product_id: 'prod-a', quantity: 1 }],
      remaining_total_price: 90_000,
      remaining_shipment_id: 561,
    });
    expect(src).toMatchObject({
      remainingShipmentId: '561',
      totalPrice: 90_000,
      status: 'cancelled',
    });
  });
});

describe('ensureRemainder — Rizo’da bola buyurtma', () => {
  it('bola ochiladi: BEKOR, ota bog‘langan, QR = Elchi yorlig‘i, mahsulot otadan ko‘chadi', async () => {
    const { svc, saved, updates } = buildRemainder();
    const res = await svc.ensureRemainder(
      { ...PARENT_SHIPMENT },
      {
        remainingShipmentId: '561',
        items: [{ external_product_id: 'prod-a', quantity: 1 }],
        totalPrice: 90_000,
        qrToken: 'CANCEL-AB12CD',
        status: 'cancelled',
        occurredAt: 1,
      },
    );

    expect(res.created).toBe(true);
    expect(res.issue).toBeNull();

    const childOrder = saved.find((x) => x.__entity === OrderEntity);
    expect(childOrder).toMatchObject({
      status: Order_status.CANCELLED,
      parent_order_id: PARENT_SHIPMENT.order_id,
      total_price: 90_000,
      to_be_paid: 0,
      product_quantity: 1,
      qr_code_token: 'cancel-ab12cd',
      user_id: 'market-1',
      control_owner: 'elchi',
    });

    const childItem = saved.find((x) => x.__entity === OrderItemEntity);
    expect(childItem).toMatchObject({
      productId: 'prod-a',
      quantity: 1,
      orderId: 'child-order',
    });

    const childShipment = saved.find((x) => x.__entity === ElchiShipmentEntity);
    expect(childShipment).toMatchObject({
      order_id: 'child-order',
      remainder_of_shipment_id: 'ps-1',
      elchi_shipment_id: '561',
      cod_amount_sent: '0',
      extra_cost_settled: '0.00',
      elchi_status: 'cancelled',
    });

    // Ota: Futbolka 2 -> 1, jami dona 3 -> 2.
    expect(updates).toContainEqual(
      expect.objectContaining({
        entity: OrderItemEntity,
        where: { id: 'it-a' },
        set: { quantity: 1 },
      }),
    );
    expect(updates).toContainEqual(
      expect.objectContaining({
        entity: OrderEntity,
        set: { product_quantity: 2 },
      }),
    );
  });

  it('bola ALLAQACHON bor — qayta ochilmaydi (idempotent)', async () => {
    const { svc, saved } = buildRemainder({
      existingChild: {
        id: 'cs-1',
        order_id: 'child-order',
        elchi_shipment_id: '561',
      },
    });
    const res = await svc.ensureRemainder(
      { ...PARENT_SHIPMENT },
      {
        remainingShipmentId: '561',
        items: [{ external_product_id: 'prod-a', quantity: 1 }],
        totalPrice: 90_000,
        qrToken: null,
        status: 'cancelled',
        occurredAt: null,
      },
    );
    expect(res.created).toBe(false);
    expect(saved).toHaveLength(0);
  });

  it('parallel hodisa qulf ostida ochib ulgurgan — ikkinchi bola ochilmaydi', async () => {
    const { svc, saved } = buildRemainder({ childExistsInTx: true });
    const res = await svc.ensureRemainder(
      { ...PARENT_SHIPMENT },
      {
        remainingShipmentId: '561',
        items: [{ external_product_id: 'prod-a', quantity: 1 }],
        totalPrice: 90_000,
        qrToken: null,
        status: 'cancelled',
        occurredAt: null,
      },
    );
    expect(res.created).toBe(false);
    expect(res.child).toEqual({ id: 'cs-race' });
    expect(saved).toHaveLength(0);
  });

  it('mahsulot moslanmasa — bola baribir ochiladi, sabab qaytadi (nomuvofiqlik uchun)', async () => {
    const { svc } = buildRemainder();
    const res = await svc.ensureRemainder(
      { ...PARENT_SHIPMENT },
      {
        remainingShipmentId: '561',
        items: [{ external_product_id: 'unknown', name: 'Shim', quantity: 1 }],
        totalPrice: 50_000,
        qrToken: null,
        status: 'cancelled',
        occurredAt: null,
      },
    );
    expect(res.created).toBe(true);
    expect(res.issue).toMatch(/Shim × 1/);
  });
});

describe('applyRemainderEvent — `shipment.remainder_status_changed`', () => {
  it('`remaining_shipment_id` yo‘q — skipped', async () => {
    const { svc } = buildRemainder();
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ remaining_shipment_id: null }),
    );
    expect(res.status).toBe('skipped');
  });

  it('asl posilka topilmadi — skipped (200, Elchi qayta urmaydi)', async () => {
    const { svc } = buildRemainder({ parentFound: false });
    const res = await svc.applyRemainderEvent(CONFIG, remainderEvent());
    expect(res.status).toBe('skipped');
    expect(res.message).toMatch(/asl posilka topilmadi/);
  });

  it('birinchi `cancelled` (sotuvdan oldin kelgan) — bola ochiladi, qaytish kutiladi', async () => {
    const { svc, saved } = buildRemainder();
    const res = await svc.applyRemainderEvent(CONFIG, remainderEvent());
    expect(res.status).toBe('success');
    expect(res.message).toMatch(/qaytish kutilmoqda/);
    expect(saved.some((x) => x.__entity === OrderEntity)).toBe(true);
    expect(svc.orderService.markReturnedByElchi).not.toHaveBeenCalled();
  });

  it('`cancelled (sent)` — bola CANCELLED_SENT ga (markazga qabul kutiladi)', async () => {
    const { svc } = buildRemainder({
      existingChild: {
        id: 'cs-1',
        order_id: 'child-order',
        elchi_shipment_id: '561',
        elchi_status: 'cancelled',
        elchi_status_changed_at: Date.parse('2026-12-12T08:00:00.000Z'),
        qr_code_token: 'CANCEL-AB12CD',
      },
    });
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({
        status: 'cancelled (sent)',
        occurred_at: '2026-12-12T09:00:00.000Z',
      }),
    );
    expect(res.status).toBe('success');
    expect(svc.orderService.markReturnedByElchi).toHaveBeenCalledWith(
      'child-order',
      'c-elchi',
    );
  });

  it('`returned_to_market` ham qaytish', async () => {
    const { svc } = buildRemainder({
      existingChild: {
        id: 'cs-1',
        order_id: 'child-order',
        elchi_shipment_id: '561',
      },
    });
    await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ status: 'returned_to_market' }),
    );
    expect(svc.orderService.markReturnedByElchi).toHaveBeenCalledTimes(1);
  });

  it('vakil-kuryer yo‘q — failed (Elchi qayta yuboradi)', async () => {
    const { svc } = buildRemainder({
      existingChild: {
        id: 'cs-1',
        order_id: 'child-order',
        elchi_shipment_id: '561',
      },
    });
    const res = await svc.applyRemainderEvent(
      { elchi_courier_user_id: null },
      remainderEvent({ status: 'cancelled (sent)' }),
    );
    expect(res.status).toBe('failed');
  });

  it('ESKIRGAN hodisa (tartib buzilgan) — qo‘llanmaydi', async () => {
    const { svc } = buildRemainder({
      existingChild: {
        id: 'cs-1',
        order_id: 'child-order',
        elchi_shipment_id: '561',
        elchi_status: 'cancelled (sent)',
        elchi_status_changed_at: Date.parse('2026-12-12T10:00:00.000Z'),
      },
    });
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({
        status: 'cancelled',
        occurred_at: '2026-12-12T08:00:00.000Z',
      }),
    );
    expect(res.status).toBe('skipped');
    expect(svc.shipmentRepo.save).not.toHaveBeenCalled();
  });

  it('QR eskirgan hodisada kelsa ham yoziladi (sotuv bilan birga kelgan birinchi `cancelled`)', async () => {
    const { svc } = buildRemainder({
      existingChild: {
        id: 'cs-1',
        order_id: 'child-order',
        elchi_shipment_id: '561',
        qr_code_token: null,
        elchi_status: 'cancelled',
        elchi_status_changed_at: Date.parse('2026-12-12T08:00:05.000Z'),
      },
    });
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ occurred_at: '2026-12-12T08:00:00.000Z' }),
    );
    expect(res.status).toBe('skipped');
    expect(svc.orderRepo.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'child-order' }),
      { qr_code_token: 'cancel-ab12cd' },
    );
    expect(svc.shipmentRepo.update).toHaveBeenCalledWith(
      { id: 'cs-1' },
      { qr_code_token: 'CANCEL-AB12CD' },
    );
  });

  it('Elchi QR keyin kelsa — bola buyurtma QR’i ham almashtiriladi (normallashtirilgan)', async () => {
    const { svc } = buildRemainder({
      existingChild: {
        id: 'cs-1',
        order_id: 'child-order',
        elchi_shipment_id: '561',
        qr_code_token: null,
      },
    });
    await svc.applyRemainderEvent(CONFIG, remainderEvent());
    expect(svc.orderRepo.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'child-order' }),
      { qr_code_token: 'cancel-ab12cd' },
    );
  });

  it('`merged` — Rizo rollbacki bolani allaqachon qo‘shgan (soft-delete) -> success', async () => {
    const { svc } = buildRemainder({
      existingChild: { ...CHILD_WITH_QR },
      childOrder: null,
    });
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ status: 'merged', merged_into_shipment_id: 558 }),
    );
    expect(res.status).toBe('success');
    expect(res.message).toMatch(/qo'shildi/);
    expect(svc.shipmentRepo.update).not.toHaveBeenCalled();
  });

  it('`merged`, asl buyurtma hali SOTILGAN (rollback kechikdi) -> kutiladi, nomuvofiqlik yo‘q', async () => {
    const { svc } = buildRemainder({
      existingChild: { ...CHILD_WITH_QR },
      parentOrderStatus: Order_status.SOLD,
    });
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ status: 'merged' }),
    );
    expect(res.message).toMatch(/rollbacki kutilmoqda/);
    expect(svc.shipmentRepo.update).not.toHaveBeenCalled();
  });

  it('`merged`, lekin Rizo’da bola alohida qolgan -> nomuvofiqlik', async () => {
    const { svc } = buildRemainder({
      existingChild: { ...CHILD_WITH_QR },
      parentOrderStatus: Order_status.WAITING,
      childOrder: {
        status: Order_status.CANCELLED_SENT,
        order_number: 100_022,
      },
    });
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ status: 'merged' }),
    );
    expect(res.message).toMatch(/Nomuvofiqlik/);
    expect(svc.shipmentRepo.update).toHaveBeenCalledWith(
      { id: 'cs-1' },
      expect.objectContaining({
        mismatch_reason: expect.stringMatching(/alohida qoldi/),
      }),
    );
  });

  it('`merged` rollbackdan KEYIN keldi, bola kuryerda va ajratilgan -> Rizo’da ham qo‘shiladi, nomuvofiqlik yo‘q', async () => {
    const { svc } = buildRemainder({
      existingChild: { ...CHILD_WITH_QR },
      parentOrderStatus: Order_status.WAITING,
      childOrder: { status: Order_status.CANCELLED, order_number: 100_022 },
    });
    svc.orderService.mergeDetachedElchiChild.mockResolvedValue({
      merged: true,
    });
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ status: 'merged' }),
    );
    expect(svc.orderService.mergeDetachedElchiChild).toHaveBeenCalledWith(
      'child-order',
    );
    expect(res.status).toBe('success');
    expect(res.message).toMatch(/Rizo'da ham asl buyurtmaga qo'shildi/);
    expect(svc.shipmentRepo.update).not.toHaveBeenCalled();
  });

  it('`merged` rollbackdan keyin, lekin qo‘shib bo‘lmaydi -> sabab bilan nomuvofiqlik', async () => {
    const { svc } = buildRemainder({
      existingChild: { ...CHILD_WITH_QR },
      parentOrderStatus: Order_status.WAITING,
      childOrder: { status: Order_status.CANCELLED, order_number: 100_022 },
    });
    svc.orderService.mergeDetachedElchiChild.mockResolvedValue({
      merged: false,
      reason: 'asl buyurtma holati: sold',
    });
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ status: 'merged' }),
    );
    expect(res.message).toMatch(/Nomuvofiqlik/);
    expect(svc.shipmentRepo.update).toHaveBeenCalledWith(
      { id: 'cs-1' },
      expect.objectContaining({
        mismatch_reason: expect.stringMatching(/asl buyurtma holati: sold/),
      }),
    );
  });

  it('`merged`, bola Rizo’da umuman ochilmagan -> skipped', async () => {
    const { svc, saved } = buildRemainder();
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ status: 'merged' }),
    );
    expect(res.status).toBe('skipped');
    expect(saved).toHaveLength(0);
  });

  it('qolgan qism alohida SOTILDI (`sold`) — pul avtomatik emas, nomuvofiqlik', async () => {
    const { svc } = buildRemainder({
      existingChild: {
        id: 'cs-1',
        order_id: 'child-order',
        elchi_shipment_id: '561',
      },
    });
    const res = await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ status: 'sold', collected_from_customer: 90_000 }),
    );
    expect(res.message).toMatch(/Nomuvofiqlik/);
    expect(svc.orderService.markReturnedByElchi).not.toHaveBeenCalled();
  });

  // ── NABIRA HIMOYASI: Rizo'da yo'q qolgan qism asl posilkaning bolasimi ──
  describe('nabira himoyasi (qolgan qismning qolgan qismi)', () => {
    const flagged = (svc: any) =>
      (svc.shipmentRepo.update as jest.Mock).mock.calls.find(
        ([where, set]: any[]) => where.id === 'ps-1' && set.mismatch_reason,
      );

    it('Elchi `parent_shipment_id` = asl posilka -> bola ochiladi', async () => {
      const { svc, saved } = buildRemainder({
        siblings: [{ id: 'cs-9', order_id: 'o-9', elchi_status: 'sold' }],
      });
      const res = await svc.applyRemainderEvent(
        CONFIG,
        remainderEvent({ parent_shipment_id: 558 }),
      );
      expect(res.message).toMatch(/qaytish kutilmoqda/);
      expect(saved.some((x) => x.__entity === OrderEntity)).toBe(true);
    });

    it('Elchi `parent_shipment_id` = boshqa qolgan qism -> OCHILMAYDI, asl posilkada nomuvofiqlik', async () => {
      const { svc, saved } = buildRemainder();
      const res = await svc.applyRemainderEvent(
        CONFIG,
        remainderEvent({ parent_shipment_id: '559' }),
      );
      expect(res.status).toBe('success');
      expect(res.message).toMatch(/Nomuvofiqlik.*Elchi #559 qolgan qismidan/);
      expect(saved).toHaveLength(0);
      expect(svc.orderRepo.manager.transaction).not.toHaveBeenCalled();
      expect(flagged(svc)).toBeDefined();
    });

    it('maydon yo‘q, `shipment_id` asl posilkaniki emas -> ochilmaydi', async () => {
      const { svc, saved } = buildRemainder();
      const res = await svc.applyRemainderEvent(
        CONFIG,
        remainderEvent({ shipment_id: 559 }),
      );
      expect(res.message).toMatch(/boshqa posilkaga \(Elchi #559\)/);
      expect(saved).toHaveLength(0);
    });

    it('maydon yo‘q, asl buyurtmaning boshqa qolgan qismi Elchi’da SOTILGAN -> ochilmaydi', async () => {
      const { svc, saved } = buildRemainder({
        siblings: [
          {
            id: 'cs-9',
            order_id: 'o-9',
            elchi_shipment_id: '559',
            elchi_status: 'sold',
          },
        ],
      });
      const res = await svc.applyRemainderEvent(CONFIG, remainderEvent());
      expect(res.message).toMatch(/Elchi #559.*«sold»/);
      expect(saved).toHaveLength(0);
    });

    it('maydon yo‘q, shu sotuvning TIRIK bolasi allaqachon bor -> ochilmaydi', async () => {
      const { svc, saved } = buildRemainder({
        siblings: [
          {
            id: 'cs-9',
            order_id: 'o-9',
            elchi_shipment_id: '559',
            elchi_status: 'cancelled',
          },
        ],
        liveOrders: [{ id: 'o-9', order_number: 100_030 }],
      });
      const res = await svc.applyRemainderEvent(CONFIG, remainderEvent());
      expect(res.message).toMatch(/Elchi #559, Rizo #100030\) allaqachon bor/);
      expect(saved).toHaveLength(0);
    });

    it('maydon yo‘q, avvalgi bola rollbackda AJRATILGAN (qaytishda) -> yangi sotuv bolasi ochiladi', async () => {
      const { svc, saved } = buildRemainder({
        siblings: [
          {
            id: 'cs-9',
            order_id: 'o-9',
            elchi_shipment_id: '559',
            elchi_status: 'cancelled (sent)',
          },
        ],
        liveOrders: [],
      });
      const res = await svc.applyRemainderEvent(CONFIG, remainderEvent());
      expect(res.message).toMatch(/qaytish kutilmoqda/);
      expect(saved.some((x) => x.__entity === OrderEntity)).toBe(true);
    });

    it('nomuvofiqlik matni takrorlanmaydi (Elchi qayta yuborsa)', async () => {
      const { svc } = buildRemainder();
      const ev = remainderEvent({ parent_shipment_id: '559' });
      await svc.applyRemainderEvent(CONFIG, ev);
      const first = (svc.shipmentRepo.update as jest.Mock).mock.calls.length;
      // `flagMismatch` avvalgi sababni o'qiydi — mock qiymatni qaytaradi
      svc.shipmentRepo.findOne = jest.fn(async ({ where }: any) =>
        where.order_id === PARENT_SHIPMENT.order_id
          ? {
              ...PARENT_SHIPMENT,
              mismatch_reason: flagged(svc)[1].mismatch_reason,
            }
          : null,
      );
      await svc.applyRemainderEvent(CONFIG, ev);
      expect((svc.shipmentRepo.update as jest.Mock).mock.calls.length).toBe(
        first,
      );
    });

    it('solishtiruv shu qolgan qismni boshqa so‘zlar bilan yozgan -> ikkinchi izoh qo‘shilmaydi', async () => {
      const { svc } = buildRemainder();
      const prior =
        "Elchi'da qolgan qism (Elchi #561, «cancelled») bor, Rizo'da esa " +
        "bola buyurtma yo'q — avtomatik ochilmadi, qo'lda tekshiring";
      svc.shipmentRepo.findOne = jest.fn(async ({ where }: any) =>
        where.order_id === PARENT_SHIPMENT.order_id
          ? { ...PARENT_SHIPMENT, mismatch_reason: prior }
          : null,
      );
      const res = await svc.applyRemainderEvent(
        CONFIG,
        remainderEvent({ parent_shipment_id: '559' }),
      );
      expect(res.message).toMatch(/Nomuvofiqlik/);
      expect(flagged(svc)).toBeUndefined();
    });

    it('boshqa qolgan qism haqidagi izoh bor (#56 ≠ #561) -> yangi izoh qo‘shiladi', async () => {
      const { svc } = buildRemainder();
      svc.shipmentRepo.findOne = jest.fn(async ({ where }: any) =>
        where.order_id === PARENT_SHIPMENT.order_id
          ? { ...PARENT_SHIPMENT, mismatch_reason: 'Elchi #56 — eski izoh' }
          : null,
      );
      await svc.applyRemainderEvent(
        CONFIG,
        remainderEvent({ parent_shipment_id: '559' }),
      );
      expect(flagged(svc)[1].mismatch_reason).toMatch(
        /^Elchi #56 — eski izoh \| /,
      );
    });
  });

  it('bekor xarajati qolgan qism qatoriga yoziladi', async () => {
    const { svc, getChild } = buildRemainder({
      existingChild: {
        id: 'cs-1',
        order_id: 'child-order',
        elchi_shipment_id: '561',
      },
    });
    await svc.applyRemainderEvent(
      CONFIG,
      remainderEvent({ extra_cost: 15_000 }),
    );
    expect(getChild().extra_cost_reported).toBe('15000.00');
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('ElchiWebhookService — E6 ulanishi', () => {
  function buildWebhook() {
    const shipment: any = { ...PARENT_SHIPMENT, elchi_status: 'on the road' };
    const svc: any = Object.create(ElchiWebhookService.prototype);
    const calls: string[] = [];
    svc.shipmentRepo = {
      findOne: jest.fn().mockResolvedValue(shipment),
      save: jest.fn(async (x: any) => x),
      update: jest.fn(async () => undefined),
    };
    svc.orderRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: PARENT_SHIPMENT.order_id,
        control_owner: 'elchi',
        status: Order_status.SOLD,
      }),
    };
    svc.orderService = {
      markDeliveredByElchi: jest.fn(async () => {
        calls.push('sell');
        return { kind: 'applied' };
      }),
    };
    svc.remainder = {
      ensureRemainder: jest.fn(async () => {
        calls.push('ensure');
        return { child: { id: 'cs-1' }, created: true, issue: null };
      }),
      applyRemainderEvent: jest.fn().mockResolvedValue({
        status: 'success',
        message: 'ok',
        child: null,
      }),
    };
    svc.api = { getShipment: jest.fn() };
    svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    return { svc, calls };
  }

  it('qolgan qism hodisasi — «noma‘lum hodisa» emas, qolgan qism servisiga boradi', async () => {
    const { svc } = buildWebhook();
    const res = await svc.applyStatusUpdate(
      { id: 'cfg', elchi_courier_user_id: 'c-elchi' },
      remainderEvent(),
    );
    expect(res.status).toBe('success');
    expect(svc.remainder.applyRemainderEvent).toHaveBeenCalledTimes(1);
    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
  });

  it('qisman sotuv — bola SOTUVDAN OLDIN ochiladi, sotuvga `partial` beriladi', async () => {
    const { svc, calls } = buildWebhook();
    await svc.applyStatusUpdate(
      { id: 'cfg', elchi_courier_user_id: 'c-elchi' },
      {
        event: 'shipment.status_changed',
        external_order_id: PARENT_SHIPMENT.order_id,
        shipment_id: 558,
        status: 'sold',
        total_price: 90_000,
        partial_sale: true,
        original_total_price: 180_000,
        remaining_items: [{ external_product_id: 'prod-a', quantity: 1 }],
        remaining_total_price: 90_000,
        remaining_shipment_id: 561,
      },
    );
    expect(calls).toEqual(['ensure', 'sell']);
    const remote = svc.orderService.markDeliveredByElchi.mock.calls[0][3];
    expect(remote.partial).toEqual({
      remainingTotalPrice: 90_000,
      remainingShipmentId: '561',
    });
  });

  it('to‘liq sotuv — bola ochilmaydi, `partial` kaliti yo‘q (eski shakl)', async () => {
    const { svc, calls } = buildWebhook();
    await svc.applyStatusUpdate(
      { id: 'cfg', elchi_courier_user_id: 'c-elchi' },
      {
        event: 'shipment.status_changed',
        external_order_id: PARENT_SHIPMENT.order_id,
        shipment_id: 558,
        status: 'sold',
        total_price: 180_000,
      },
    );
    expect(calls).toEqual(['sell']);
    expect(
      svc.orderService.markDeliveredByElchi.mock.calls[0][3],
    ).not.toHaveProperty('partial');
  });
});
