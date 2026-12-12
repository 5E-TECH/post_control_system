/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { IsNull, Not } from 'typeorm';
import {
  ElchiReconcileService,
  remainderSnapshotChanged,
} from './elchi-reconcile.service';
import {
  elchiPayloadFromRemote,
  elchiRemainderPayloadFromRemote,
} from './utils/elchi-remote-payload';

/**
 * QISMAN SOTUV VA QOLGAN QISMLAR SOLISHTIRUVDA (Elchi-Backend PR #918).
 *
 * Elchi `GET /partner/shipments/:id` va `POST /partner/shipments/status`
 * javobiga qisman sotuv maydonlari va `remainders[]` ni qo'shdi. Webhook
 * yo'qolsa ham:
 *   - qisman sotuv «narx pasaydi» nomuvofiqligi bo'lmaydi (`partial_sale`);
 *   - qolgan qism bola buyurtmasi ochiladi va holati yangilanadi;
 *   - maydonlar kelmasa (fail-soft) hech narsa o'zgarmaydi.
 */

const REMAINDER = {
  remaining_shipment_id: '561',
  status: 'cancelled',
  cod_collected: 0,
  market_paid_amount: 0,
  collected_from_customer: null,
  elchi_fee: null,
  market_amount: null,
  total_price: 150000,
  extra_cost: 0,
  remaining_items: [
    { external_product_id: 'SKU-1', name: 'Quloqchin', quantity: 1 },
  ],
  remaining_qr_code_token: 'CANCEL-1765445401235-k3j9x2',
};

const PARTIAL_REMOTE = {
  shipment_id: '558',
  status: 'sold',
  total_price: 300000,
  collected_from_customer: 300000,
  elchi_fee: 30000,
  partial_sale: true,
  original_total_price: 450000,
  sold_items: [
    { external_product_id: 'SKU-1', name: 'Quloqchin', quantity: 2 },
  ],
  remaining_items: [
    { external_product_id: 'SKU-1', name: 'Quloqchin', quantity: 1 },
  ],
  remaining_total_price: 150000,
  remaining_shipment_id: '561',
  remainders: [REMAINDER],
};

const parent = (over: Record<string, unknown> = {}) => ({
  id: 's-1',
  order_id: '0b7a2c1e-0000-4000-8000-000000000001',
  elchi_shipment_id: '558',
  elchi_status: 'on the road',
  ...over,
});

function buildSvc(opts: {
  remote: Record<string, unknown>;
  children?: Record<string, Record<string, unknown>>;
  applyImpl?: (payload: any) => {
    status: string;
    message: string;
    note?: string;
  };
}) {
  const svc: any = Object.create(ElchiReconcileService.prototype);
  const applyCalls: any[] = [];
  svc.shipmentRepo = {
    findOne: jest.fn(
      async ({ where }: any) =>
        opts.children?.[String(where.elchi_shipment_id)] ?? null,
    ),
    update: jest.fn(async () => ({ affected: 1 })),
  };
  svc.orderRepo = {
    findOne: jest.fn(async () => ({
      id: 'o',
      status: 'sold',
      total_price: 300000,
    })),
  };
  svc.userRepo = { findOne: jest.fn(async () => null) };
  svc.api = { getShipment: jest.fn(async () => opts.remote) };
  svc.webhookService = {
    applyStatusUpdate: jest.fn(async (_cfg: unknown, payload: any) => {
      applyCalls.push(payload);
      return (
        opts.applyImpl?.(payload) ?? {
          status: 'success',
          message: 'qo‘llanildi',
        }
      );
    }),
  };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  // pul tekshiruvi bu sinov mavzusi emas
  svc.verifyMoney = jest.fn(async () => null);
  return { svc, applyCalls };
}

const CONFIG = { id: 'cfg', elchi_courier_user_id: 'c-1' };

describe('elchiPayloadFromRemote — qisman sotuv maydonlari (#918)', () => {
  it('qisman sotuv webhook shaklida uzatiladi, bola o‘z mahsuloti va yorlig‘i bilan', () => {
    const p = elchiPayloadFromRemote(parent(), PARTIAL_REMOTE as any);
    expect(p).toMatchObject({
      status: 'sold',
      partial_sale: true,
      original_total_price: 450000,
      remaining_shipment_id: '561',
      remaining_total_price: 150000,
      remaining_qr_code_token: 'CANCEL-1765445401235-k3j9x2',
    });
    expect(p.remaining_items).toEqual(REMAINDER.remaining_items);
  });

  it('bir nechta qolgan qism: bolaga faqat O‘ZINIKI (yig‘indi emas)', () => {
    const p = elchiPayloadFromRemote(parent(), {
      ...PARTIAL_REMOTE,
      remaining_items: [{ external_product_id: 'SKU-1', quantity: 3 }],
      remaining_total_price: 400000,
      remaining_shipment_id: '563',
      remainders: [
        REMAINDER,
        {
          ...REMAINDER,
          remaining_shipment_id: '563',
          total_price: 250000,
          remaining_items: [{ external_product_id: 'SKU-1', quantity: 2 }],
          remaining_qr_code_token: 'CANCEL-2',
        },
      ],
    } as any);
    expect(p.remaining_items).toEqual([
      { external_product_id: 'SKU-1', quantity: 2 },
    ]);
    expect(p.remaining_total_price).toBe(250000);
    expect(p.remaining_qr_code_token).toBe('CANCEL-2');
  });

  it('narx tushirib sotuv: bola yo‘q, remaining_shipment_id null', () => {
    const p = elchiPayloadFromRemote(parent(), {
      shipment_id: '558',
      status: 'sold',
      total_price: 120000,
      partial_sale: true,
      original_total_price: 150000,
      sold_items: [{ external_product_id: 'SKU-1', quantity: 1 }],
      remaining_items: [],
      remaining_total_price: 0,
      remaining_shipment_id: null,
    } as any);
    expect(p.partial_sale).toBe(true);
    expect(p.remaining_shipment_id).toBeNull();
    expect(p.remaining_items).toEqual([]);
  });

  it('to‘liq sotuv / maydonlarsiz javob: qisman kalitlar umuman qo‘shilmaydi', () => {
    const p = elchiPayloadFromRemote(parent(), {
      shipment_id: '558',
      status: 'sold',
      total_price: 300000,
    } as any);
    expect('partial_sale' in p).toBe(false);
    expect('remaining_shipment_id' in p).toBe(false);
  });

  it('qolgan qism hodisasi: asl posilka bilan bog‘lanadi, occurred_at = olingan payt − soat zaxirasi', () => {
    const at = Date.parse('2026-12-12T10:00:00Z');
    const p = elchiRemainderPayloadFromRemote(parent(), REMAINDER as any, at);
    expect(p).toMatchObject({
      event: 'shipment.remainder_status_changed',
      external_order_id: parent().order_id,
      shipment_id: '558',
      remaining_shipment_id: '561',
      status: 'cancelled',
      total_price: 150000,
      extra_cost: 0,
      remaining_qr_code_token: 'CANCEL-1765445401235-k3j9x2',
      occurred_at: '2026-12-12T09:59:50.000Z',
    });
  });

  it('Rizo soati 3 s oldinda: so‘rovdan keyingi haqiqiy webhook eskirgan deb tashlanmaydi', () => {
    // Rizo 10:00:00 deb yozdi, Elchi uchun esa so‘rov 09:59:57 da bo‘lgan.
    const fetchedAt = Date.parse('2026-12-12T10:00:00Z');
    const p = elchiRemainderPayloadFromRemote(
      parent(),
      REMAINDER as any,
      fetchedAt,
    );
    // So‘rovdan keyin Elchi’da bo‘lgan o‘zgarish (Elchi soati bilan).
    const laterWebhookAt = Date.parse('2026-12-12T09:59:58Z');
    expect(Date.parse(p.occurred_at!)).toBeLessThan(laterWebhookAt);
  });
});

describe('elchiRemainderPayloadFromRemote — ota posilka id', () => {
  it('`parent_shipment_id` kelsa uzatiladi, kelmasa kalit qo‘shilmaydi', () => {
    const at = Date.parse('2026-12-12T10:00:00Z');
    const withParent = elchiRemainderPayloadFromRemote(
      parent(),
      { ...REMAINDER, parent_shipment_id: 595 } as any,
      at,
    );
    expect(withParent.parent_shipment_id).toBe('595');
    const without = elchiRemainderPayloadFromRemote(
      parent(),
      REMAINDER as any,
      at,
    );
    expect('parent_shipment_id' in without).toBe(false);
  });
});

describe('remainderSnapshotChanged', () => {
  const child = {
    elchi_status: 'cancelled',
    qr_code_token: 'CANCEL-1765445401235-k3j9x2',
    extra_cost_reported: '0.00',
  } as any;

  it('hammasi teng -> false', () => {
    expect(remainderSnapshotChanged(child, REMAINDER as any)).toBe(false);
  });
  it('holat o‘zgardi (normalizatsiya bilan) -> true', () => {
    expect(
      remainderSnapshotChanged(child, {
        ...REMAINDER,
        status: 'Cancelled (sent)',
      } as any),
    ).toBe(true);
    expect(
      remainderSnapshotChanged(child, {
        ...REMAINDER,
        status: ' CANCELLED ',
      } as any),
    ).toBe(false);
  });
  it('xarajat o‘zgardi -> true; null va 0 teng', () => {
    expect(
      remainderSnapshotChanged(child, {
        ...REMAINDER,
        extra_cost: 20000,
      } as any),
    ).toBe(true);
    expect(
      remainderSnapshotChanged(child, {
        ...REMAINDER,
        extra_cost: null,
      } as any),
    ).toBe(false);
  });
  it('yorliq keyin kelgan -> true', () => {
    expect(
      remainderSnapshotChanged(
        { ...child, qr_code_token: null },
        REMAINDER as any,
      ),
    ).toBe(true);
  });
});

describe('ElchiReconcileService — qolgan qismlar (#918)', () => {
  it('webhook yo‘qolgan qisman sotuv: avval bola, keyin sotuv (qisman maydonlar bilan)', async () => {
    const { svc, applyCalls } = buildSvc({ remote: PARTIAL_REMOTE });

    const res = await svc.reconcileShipment(CONFIG, parent());

    expect(res).toBe('applied');
    expect(applyCalls).toHaveLength(2);
    expect(applyCalls[0]).toMatchObject({
      event: 'shipment.remainder_status_changed',
      remaining_shipment_id: '561',
      status: 'cancelled',
    });
    expect(applyCalls[1]).toMatchObject({
      status: 'sold',
      partial_sale: true,
      remaining_shipment_id: '561',
    });
  });

  it('asl posilka o‘zgarmagan, qolgan qism «cancelled (sent)» bo‘ldi -> qo‘llanadi', async () => {
    const { svc, applyCalls } = buildSvc({
      remote: {
        ...PARTIAL_REMOTE,
        remainders: [{ ...REMAINDER, status: 'cancelled (sent)' }],
      },
      children: {
        '561': {
          id: 'child-s',
          elchi_status: 'cancelled',
          qr_code_token: REMAINDER.remaining_qr_code_token,
          extra_cost_reported: '0.00',
        },
      },
    });

    const res = await svc.reconcileShipment(
      CONFIG,
      parent({
        elchi_status: 'sold',
        collected_from_customer_reported: '300000',
        elchi_fee_reported: '30000',
      }),
    );

    expect(res).toBe('applied');
    expect(applyCalls).toHaveLength(1);
    expect(applyCalls[0]).toMatchObject({
      event: 'shipment.remainder_status_changed',
      status: 'cancelled (sent)',
    });
  });

  it('qolgan qism o‘zgarmagan -> qayta qo‘llanmaydi', async () => {
    const { svc, applyCalls } = buildSvc({
      remote: PARTIAL_REMOTE,
      children: {
        '561': {
          id: 'child-s',
          elchi_status: 'cancelled',
          qr_code_token: REMAINDER.remaining_qr_code_token,
          extra_cost_reported: '0.00',
        },
      },
    });

    const res = await svc.reconcileShipment(
      CONFIG,
      parent({
        elchi_status: 'sold',
        collected_from_customer_reported: '300000',
        elchi_fee_reported: '30000',
      }),
    );

    expect(res).toBe('unchanged');
    expect(applyCalls).toHaveLength(0);
  });

  it('fail-soft: remainders kelmasa hech narsa qilinmaydi', async () => {
    const { svc, applyCalls } = buildSvc({
      remote: {
        shipment_id: '558',
        status: 'sold',
        collected_from_customer: 300000,
        elchi_fee: 30000,
      },
    });

    const res = await svc.reconcileShipment(
      CONFIG,
      parent({
        elchi_status: 'sold',
        collected_from_customer_reported: '300000',
        elchi_fee_reported: '30000',
      }),
    );

    expect(res).toBe('unchanged');
    expect(applyCalls).toHaveLength(0);
    expect(svc.shipmentRepo.findOne).not.toHaveBeenCalled();
  });

  it('qolgan qism nomuvofiqligi solishtiruv natijasida ko‘rinadi', async () => {
    const { svc } = buildSvc({
      remote: {
        ...PARTIAL_REMOTE,
        remainders: [{ ...REMAINDER, status: 'waiting' }],
      },
      children: {
        '561': {
          id: 'child-s',
          elchi_status: 'cancelled',
          qr_code_token: REMAINDER.remaining_qr_code_token,
          extra_cost_reported: '0.00',
        },
      },
      applyImpl: (p) =>
        p.event === 'shipment.remainder_status_changed'
          ? { status: 'success', message: 'Nomuvofiqlik: qayta ochildi' }
          : { status: 'success', message: 'ok' },
    });

    const res = await svc.reconcileShipment(
      CONFIG,
      parent({
        elchi_status: 'sold',
        collected_from_customer_reported: '300000',
        elchi_fee_reported: '30000',
      }),
    );

    expect(res).toBe('mismatch');
  });
});

describe('ElchiReconcileService — nabira himoyasi va vaqt belgisi', () => {
  it('Rizo’da yo‘q, lekin shu sotuvning bolasi EMAS -> ochilmaydi, nomuvofiqlik BIR marta', async () => {
    const { svc, applyCalls } = buildSvc({
      remote: {
        ...PARTIAL_REMOTE,
        remainders: [
          REMAINDER,
          { ...REMAINDER, remaining_shipment_id: '777', status: 'cancelled' },
        ],
      },
      children: {
        '561': {
          id: 'child-s',
          elchi_status: 'cancelled',
          qr_code_token: REMAINDER.remaining_qr_code_token,
          extra_cost_reported: '0.00',
        },
      },
    });
    let reason = '';
    svc.shipmentRepo.findOne = jest.fn(async ({ where }: any) => {
      if (where.id) return { id: where.id, mismatch_reason: reason };
      return where.elchi_shipment_id === '561'
        ? {
            id: 'child-s',
            elchi_status: 'cancelled',
            qr_code_token: REMAINDER.remaining_qr_code_token,
            extra_cost_reported: '0.00',
          }
        : null;
    });
    svc.shipmentRepo.update = jest.fn(async (_w: any, patch: any) => {
      if (patch.mismatch_reason) reason = patch.mismatch_reason;
      return { affected: 1 };
    });
    const sold = parent({
      elchi_status: 'sold',
      collected_from_customer_reported: '300000',
      elchi_fee_reported: '30000',
    });

    expect(await svc.reconcileShipment(CONFIG, sold)).toBe('mismatch');
    expect(applyCalls).toHaveLength(0);
    expect(reason).toMatch(/Elchi #777/);

    // keyingi aylanish: sabab takrorlanmaydi, natija `unchanged`
    expect(await svc.reconcileShipment(CONFIG, sold)).toBe('unchanged');
    expect(reason.match(/Elchi #777/g)).toHaveLength(1);
  });

  it('webhook shu nabirani boshqa so‘zlar bilan yozgan -> solishtiruv ikkinchi izoh qo‘shmaydi', async () => {
    const { svc, applyCalls } = buildSvc({
      remote: {
        ...PARTIAL_REMOTE,
        remainders: [
          REMAINDER,
          { ...REMAINDER, remaining_shipment_id: '777', status: 'cancelled' },
        ],
      },
    });
    const webhookReason =
      'Elchi qolgan qismni (Elchi #777) boshqa posilkaga (Elchi #561) ' +
      "bog'ladi — avtomatik ochilmadi";
    svc.shipmentRepo.findOne = jest.fn(async ({ where }: any) => {
      if (where.id) return { id: where.id, mismatch_reason: webhookReason };
      return where.elchi_shipment_id === '561'
        ? {
            id: 'child-s',
            elchi_status: 'cancelled',
            qr_code_token: REMAINDER.remaining_qr_code_token,
            extra_cost_reported: '0.00',
          }
        : null;
    });
    svc.shipmentRepo.update = jest.fn(async () => ({ affected: 1 }));
    const sold = parent({
      elchi_status: 'sold',
      collected_from_customer_reported: '300000',
      elchi_fee_reported: '30000',
    });

    await svc.reconcileShipment(CONFIG, sold);
    expect(applyCalls).toHaveLength(0);
    const patches = (svc.shipmentRepo.update as jest.Mock).mock.calls
      .map(([, patch]: any[]) => patch)
      .filter((patch: any) => patch?.mismatch_reason);
    expect(patches).toHaveLength(0);
  });

  describe('`parent_shipment_id` (Elchi-Backend #921) bilan', () => {
    const sold = () =>
      parent({
        elchi_status: 'sold',
        collected_from_customer_reported: '300000',
        elchi_fee_reported: '30000',
      });
    const flagged = (svc: any) =>
      (svc.shipmentRepo.update as jest.Mock).mock.calls
        .map(([, patch]: any[]) => patch)
        .filter((patch: any) => patch?.mismatch_reason);

    it('webhook’i yo‘qolgan OLDINGI sotuv bolasi (ota = asl posilka) -> ochiladi', async () => {
      const { svc, applyCalls } = buildSvc({
        remote: {
          ...PARTIAL_REMOTE,
          remainders: [
            { ...REMAINDER, parent_shipment_id: '558' },
            {
              ...REMAINDER,
              remaining_shipment_id: '540',
              status: 'cancelled (sent)',
              parent_shipment_id: 558,
            },
          ],
        },
      });
      await svc.reconcileShipment(CONFIG, sold());
      const opened = applyCalls
        .filter((p) => p.remaining_shipment_id)
        .map((p) => p.remaining_shipment_id);
      expect(opened).toEqual(expect.arrayContaining(['561', '540']));
      expect(flagged(svc)).toHaveLength(0);
    });

    it('narx tushirib sotuv (`remaining_shipment_id` null), bola ota = asl posilka -> ochiladi', async () => {
      const { svc, applyCalls } = buildSvc({
        remote: {
          ...PARTIAL_REMOTE,
          remaining_shipment_id: null,
          remainders: [{ ...REMAINDER, parent_shipment_id: '558' }],
        },
      });
      await svc.reconcileShipment(CONFIG, sold());
      expect(applyCalls.some((p) => p.remaining_shipment_id === '561')).toBe(
        true,
      );
      expect(flagged(svc)).toHaveLength(0);
    });

    it('ota = boshqa qolgan qism (nabira) -> ochilmaydi, aniq sabab bilan belgilanadi', async () => {
      const { svc, applyCalls } = buildSvc({
        remote: {
          ...PARTIAL_REMOTE,
          remainders: [
            REMAINDER,
            {
              ...REMAINDER,
              remaining_shipment_id: '777',
              parent_shipment_id: '561',
            },
          ],
        },
        children: {
          '561': {
            id: 'child-s',
            elchi_status: 'cancelled',
            qr_code_token: REMAINDER.remaining_qr_code_token,
            extra_cost_reported: '0.00',
          },
        },
      });
      expect(await svc.reconcileShipment(CONFIG, sold())).toBe('mismatch');
      expect(applyCalls.some((p) => p.remaining_shipment_id === '777')).toBe(
        false,
      );
      const [patch] = flagged(svc);
      expect(patch.mismatch_reason).toMatch(
        /Elchi #777.*Elchi #561 qolgan qismidan/,
      );
    });

    it('ota = joriy sotuv bolasi bo‘lsa ham `remaining_shipment_id` bilan teng bo‘lmagan nabira ochilmaydi', async () => {
      const { svc, applyCalls } = buildSvc({
        remote: {
          ...PARTIAL_REMOTE,
          remaining_shipment_id: '777',
          remainders: [
            {
              ...REMAINDER,
              remaining_shipment_id: '777',
              parent_shipment_id: '561',
            },
          ],
        },
      });
      await svc.reconcileShipment(CONFIG, sold());
      expect(applyCalls.some((p) => p.remaining_shipment_id === '777')).toBe(
        false,
      );
    });
  });

  it('partiya: occurred_at = so‘rov YUBORILGAN payt (qo‘llash payti emas)', async () => {
    const { svc, applyCalls } = buildSvc({ remote: PARTIAL_REMOTE });
    const at = Date.parse('2026-12-12T08:00:00Z');

    await svc.reconcileShipment(CONFIG, parent(), PARTIAL_REMOTE, at);

    expect(svc.api.getShipment).not.toHaveBeenCalled();
    expect(applyCalls[0].occurred_at).toBe('2026-12-12T07:59:50.000Z');
  });
});

describe('findOpenShipments — kuryerdagi qolgan qism asl posilkani ochiq tutadi', () => {
  it('so‘rovda EXISTS sharti va `cancelled` parametri bor', async () => {
    const svc: any = Object.create(ElchiReconcileService.prototype);
    const calls: any[] = [];
    const qb: any = {
      innerJoin: jest.fn(() => qb),
      addSelect: jest.fn(() => qb),
      where: jest.fn(() => qb),
      andWhere: jest.fn((sql: string, params?: unknown) => {
        calls.push({ sql, params });
        return qb;
      }),
      orderBy: jest.fn(() => qb),
      limit: jest.fn(() => qb),
      getMany: jest.fn(async () => []),
    };
    svc.shipmentRepo = { createQueryBuilder: jest.fn(() => qb) };

    await svc.findOpenShipments(10);

    const open = calls.find((c) => /EXISTS/.test(c.sql));
    expect(open).toBeDefined();
    expect(open.sql).toMatch(/remainder_of_shipment_id" = s\.id/);
    expect(open.sql).toMatch(/deleted_at" IS NULL/);
    expect(open.params).toMatchObject({ remainderOpen: 'cancelled' });
  });

  it('qaytish yo‘lidagi bola ham — Elchi uni marketga topshirmaguncha asl posilka so‘raladi', async () => {
    const svc: any = Object.create(ElchiReconcileService.prototype);
    const calls: any[] = [];
    const qb: any = {
      innerJoin: jest.fn(() => qb),
      addSelect: jest.fn(() => qb),
      where: jest.fn(() => qb),
      andWhere: jest.fn((sql: string, params?: unknown) => {
        calls.push({ sql, params });
        return qb;
      }),
      orderBy: jest.fn(() => qb),
      limit: jest.fn(() => qb),
      getMany: jest.fn(async () => []),
    };
    svc.shipmentRepo = { createQueryBuilder: jest.fn(() => qb) };

    await svc.findOpenShipments(10);

    const open = calls.find((c) => /EXISTS/.test(c.sql));
    expect(open.sql).toMatch(/ro\."status" = :remainderReturning/);
    expect(open.sql).toMatch(
      /LOWER\(rc\."elchi_status"\) NOT IN \(:\.\.\.remainderQuiet\)/,
    );
    expect(open.params).toMatchObject({
      remainderReturning: 'cancelled (sent)',
      remainderQuiet: ['returned_to_market', 'closed', 'merged'],
    });
  });
});

describe('reconcileMergedRemainders — webhook yo‘qolgan rollbackda `merged` signali tiklanadi', () => {
  const FETCHED = Date.parse('2026-12-12T12:00:00Z');

  function build(opts: {
    remote: Record<string, unknown>;
    rootStatus?: string;
    rootTotal?: number;
    known?: Array<Record<string, unknown>>;
    atCourier?: string[];
    childTotal?: number;
  }) {
    const svc: any = Object.create(ElchiReconcileService.prototype);
    const applied: any[] = [];
    svc.orderRepo = {
      findOne: jest.fn(async () => ({
        id: 'root-order',
        status: opts.rootStatus ?? 'sold',
        total_price: opts.rootTotal ?? 100000,
      })),
      find: jest.fn(async () =>
        (opts.atCourier ?? ['child-order']).map((id) => ({
          id,
          total_price: opts.childTotal ?? 100000,
        })),
      ),
    };
    svc.shipmentRepo = {
      find: jest.fn(
        async () =>
          opts.known ?? [
            {
              id: 'cs-1',
              order_id: 'child-order',
              elchi_shipment_id: '561',
              elchi_status: 'cancelled',
            },
          ],
      ),
    };
    svc.webhookService = {
      applyStatusUpdate: jest.fn(async (_cfg: unknown, payload: any) => {
        applied.push(payload);
        return { status: 'success', message: 'kutilmoqda' };
      }),
    };
    svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    return { svc, applied };
  }
  const root = parent({
    id: 's-1',
    order_id: 'root-order',
    elchi_status: 'sold',
  });

  it('Elchi rollback qildi, kuryerdagi bola `remainders[]` da yo‘q -> `merged` qo‘llanadi', async () => {
    const { svc, applied } = build({
      remote: { status: 'waiting', remainders: [] },
    });
    const res = await svc.reconcileMergedRemainders(
      CONFIG,
      root,
      { status: 'waiting', remainders: [] },
      FETCHED,
    );
    expect(res).toBe('applied');
    expect(applied).toEqual([
      expect.objectContaining({
        event: 'shipment.remainder_status_changed',
        status: 'merged',
        remaining_shipment_id: '561',
        external_order_id: 'root-order',
        occurred_at: '2026-12-12T11:59:50.000Z',
      }),
    ]);
  });

  it('bola `remainders[]` da BOR (tirik, masalan pochtada) -> tegilmaydi', async () => {
    const remote = {
      status: 'waiting',
      remainders: [{ ...REMAINDER, remaining_shipment_id: '561' }],
    };
    const { svc, applied } = build({ remote });
    expect(
      await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED),
    ).toBeNull();
    expect(applied).toEqual([]);
  });

  it('`remainders` maydoni kelmadi -> avvalgi qoida: kuryerdagi bola qo‘shilgan deb olinadi', async () => {
    const remote = { status: 'waiting' };
    const { svc, applied } = build({ remote });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied.map((p) => p.remaining_shipment_id)).toEqual(['561']);
  });

  it('bola kuryerda emas (qaytish yo‘lida yoki ajratilgan) -> tegilmaydi', async () => {
    const remote = { status: 'waiting', remainders: [] };
    const { svc, applied } = build({ remote, atCourier: [] });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied).toEqual([]);
  });

  it('signal allaqachon kelgan (`merged`) -> qayta qo‘llanmaydi', async () => {
    const remote = { status: 'waiting', remainders: [] };
    const { svc, applied } = build({
      remote,
      known: [
        {
          id: 'cs-1',
          order_id: 'child-order',
          elchi_shipment_id: '561',
          elchi_status: 'merged',
        },
      ],
    });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied).toEqual([]);
  });

  it('Elchi’da hali sotilgan -> hech narsa qilinmaydi', async () => {
    const remote = { status: 'sold', remainders: [] };
    const { svc, applied } = build({ remote });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied).toEqual([]);
    expect(svc.shipmentRepo.find).not.toHaveBeenCalled();
  });

  it('Rizo’da rollback qo‘llangan, `merged` yo‘qolgan: ajratilgan kuryerdagi bola ro‘yxatda yo‘q -> `merged` qo‘llanadi', async () => {
    const remote = { status: 'waiting', remainders: [] };
    const { svc, applied } = build({ remote, rootStatus: 'waiting' });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied.map((p) => p.remaining_shipment_id)).toEqual(['561']);
    const where = svc.orderRepo.find.mock.calls[0][0].where;
    expect(where.partial_detached_at).toEqual(Not(IsNull()));
  });

  it('rollback qo‘llangan, ro‘yxat kelmadi, summa mos (Rizo + bola = Elchi) -> `merged` qo‘llanadi', async () => {
    const remote = { status: 'waiting', total_price: 200000 };
    const { svc, applied } = build({
      remote,
      rootStatus: 'waiting',
      rootTotal: 100000,
      childTotal: 100000,
    });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied.map((p) => p.remaining_shipment_id)).toEqual(['561']);
  });

  it('⭐ rollback qo‘llangan, ro‘yxat kelmadi, summa mos EMAS (filialda qabul qilingan eski qism, Elchi #926) -> qo‘shilmaydi', async () => {
    const remote = { status: 'waiting', total_price: 100000 };
    const { svc, applied } = build({
      remote,
      rootStatus: 'waiting',
      rootTotal: 100000,
      childTotal: 100000,
    });
    expect(
      await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED),
    ).toBeNull();
    expect(applied).toEqual([]);
  });

  it('rollback qo‘llangan, ro‘yxat kelmadi, Elchi summasi yo‘q -> qo‘shilmaydi', async () => {
    const remote = { status: 'waiting' };
    const { svc, applied } = build({ remote, rootStatus: 'waiting' });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied).toEqual([]);
  });

  it('rollback qo‘llangan, ro‘yxat kelmadi, ikki bola: faqat summaga mos kelgani qo‘shiladi', async () => {
    const remote = { status: 'waiting', total_price: 200000 };
    const { svc, applied } = build({
      remote,
      rootStatus: 'waiting',
      rootTotal: 100000,
      childTotal: 100000,
      atCourier: ['child-order', 'child-2'],
      known: [
        {
          id: 'cs-1',
          order_id: 'child-order',
          elchi_shipment_id: '561',
          elchi_status: 'cancelled',
        },
        {
          id: 'cs-2',
          order_id: 'child-2',
          elchi_shipment_id: '562',
          elchi_status: 'cancelled',
        },
      ],
    });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied.map((p) => p.remaining_shipment_id)).toEqual(['561']);
  });

  it('Rizo’da asl buyurtma sotilgan, ro‘yxat kelmadi -> summa tekshirilmaydi (avvalgi qoida)', async () => {
    const remote = { status: 'waiting', total_price: 999 };
    const { svc, applied } = build({ remote });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied.map((p) => p.remaining_shipment_id)).toEqual(['561']);
  });

  it('Elchi ro‘yxati 50 taga to‘lgan (kesilgan bo‘lishi mumkin) -> xulosa yo‘q', async () => {
    const remote = {
      status: 'waiting',
      remainders: Array.from({ length: 50 }, (_, i) => ({
        ...REMAINDER,
        remaining_shipment_id: String(1000 + i),
      })),
    };
    const { svc, applied } = build({ remote });
    expect(
      await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED),
    ).toBeNull();
    expect(applied).toEqual([]);
  });

  it('Rizo’da asl buyurtma sotilgan: faqat ajratilMAgan bolalar qaraladi', async () => {
    const remote = { status: 'waiting', remainders: [] };
    const { svc } = build({ remote });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    const where = svc.orderRepo.find.mock.calls[0][0].where;
    expect(where.partial_detached_at).toEqual(IsNull());
  });

  it('Rizo’da asl buyurtma boshqa holatda (masalan qaytgan) -> hech narsa qilinmaydi', async () => {
    const remote = { status: 'waiting', remainders: [] };
    const { svc, applied } = build({ remote, rootStatus: 'cancelled' });
    await svc.reconcileMergedRemainders(CONFIG, root, remote, FETCHED);
    expect(applied).toEqual([]);
    expect(svc.shipmentRepo.find).not.toHaveBeenCalled();
  });

  it('solishtiruv uni asl posilka holatidan OLDIN chaqiradi', async () => {
    const remote = { status: 'waiting', remainders: [] };
    const { svc } = build({ remote });
    const spy = jest.spyOn(svc, 'reconcileMergedRemainders');
    await svc.reconcileRemainders(CONFIG, root, remote, FETCHED);
    expect(spy).toHaveBeenCalledWith(CONFIG, root, remote, FETCHED);
  });
});
