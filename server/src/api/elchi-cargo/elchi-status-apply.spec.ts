/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { ElchiWebhookService } from './elchi-webhook.service';
import { ElchiReconcileService } from './elchi-reconcile.service';
import {
  elchiReapplyAction,
  isElchiSaleRollback,
  mapElchiStatus,
} from './utils/elchi-status.mapper';

/**
 * Hisobot `rizo-elchi-oqim-tahlili-2026-12-09`:
 *   [holat-1] / [pul-7] / [qaytish-8] — status Rizo amalidan OLDIN yoziladi,
 *     amal yiqilsa solishtiruv «o'zgarmagan» deb qayta urinmasdi;
 *   [holat-2] — rollback faqat aynan `waiting` bo'lsa tanilardi
 *     (rollback + darhol qayta sotuv, reconcile'da waiting → on the road).
 */

const CONFIG = { id: 'cfg', elchi_courier_user_id: 'c-elchi' };

function buildWebhook(
  over: {
    shipment?: Record<string, unknown>;
    terminal?: Record<string, jest.Mock>;
    elchiNow?: Record<string, unknown>;
    controlOwner?: string | null;
  } = {},
) {
  const shipment: any = {
    id: 's-1',
    order_id: 'o-1',
    elchi_shipment_id: '9001',
    elchi_status: 'on the road',
    elchi_pending_action: null,
    ...over.shipment,
  };
  const saved: any[] = [];
  const svc: any = Object.create(ElchiWebhookService.prototype);
  svc.shipmentRepo = {
    findOne: jest.fn().mockResolvedValue(shipment),
    save: jest.fn((x: any) => {
      saved.push({ ...x });
      return Promise.resolve(x);
    }),
  };
  svc.orderRepo = {
    findOne: jest.fn().mockResolvedValue({
      id: 'o-1',
      control_owner:
        'controlOwner' in over ? over.controlOwner : ('elchi' as string | null),
    }),
  };
  svc.orderService = {
    markDeliveredByElchi:
      over.terminal?.markDeliveredByElchi ??
      jest.fn().mockResolvedValue({ kind: 'applied' }),
    markCancelledByElchi:
      over.terminal?.markCancelledByElchi ??
      jest.fn().mockResolvedValue({ kind: 'applied' }),
    markReturnedByElchi:
      over.terminal?.markReturnedByElchi ??
      jest.fn().mockResolvedValue({ kind: 'applied' }),
    markRolledBackByElchi:
      over.terminal?.markRolledBackByElchi ??
      jest.fn().mockResolvedValue({ kind: 'applied' }),
  };
  svc.api = {
    getShipment: jest
      .fn()
      .mockResolvedValue(over.elchiNow ?? { status: 'waiting' }),
  };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const last = () => saved[saved.length - 1];
  return { svc, shipment, saved, last };
}

const update = (over: Record<string, unknown> = {}) => ({
  event: 'shipment.status_changed',
  external_order_id: 'o-1',
  shipment_id: '9001',
  status: 'sold',
  ...over,
});

// ─────────────────────────────────────────────────────────────────────────
describe('[holat-1/pul-7/qaytish-8] qo‘llanmagan amal belgisi', () => {
  it('sotuv yiqilsa: status yoziladi, `elchi_pending_action=sell` QOLADI, xato tashlanadi', async () => {
    const { svc, last } = buildWebhook({
      terminal: {
        markDeliveredByElchi: jest
          .fn()
          .mockRejectedValue(new Error('deadlock')),
      },
    });

    await expect(svc.applyStatusUpdate(CONFIG, update())).rejects.toThrow(
      'deadlock',
    );

    expect(last().elchi_status).toBe('sold');
    expect(last().elchi_pending_action).toBe('sell');
  });

  it('ayni `sold` qayta kelsa (Elchi qayta yubordi) — kutayotgan sotuv bajariladi va belgi tozalanadi', async () => {
    const { svc, last } = buildWebhook({
      shipment: { elchi_status: 'sold', elchi_pending_action: 'sell' },
    });

    const res = await svc.applyStatusUpdate(CONFIG, update());

    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledTimes(1);
    expect(res.status).toBe('success');
    expect(last().elchi_pending_action).toBeNull();
  });

  it('vakil-kuryer yo‘q -> `failed`, amal belgisi QOLADI (kuryer ulangach qayta qo‘llanadi)', async () => {
    const { svc, last } = buildWebhook();

    const res = await svc.applyStatusUpdate(
      { id: 'cfg', elchi_courier_user_id: null },
      update(),
    );

    expect(res.status).toBe('failed');
    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
    expect(last().elchi_pending_action).toBe('sell');
  });

  it('sotuv kutilmoqda, Elchi `closed` (hisob-kitob yopildi) yubordi -> SOTUV takrorlanadi, qaytish EMAS', async () => {
    const { svc, last } = buildWebhook({
      shipment: { elchi_status: 'sold', elchi_pending_action: 'sell' },
    });

    await svc.applyStatusUpdate(CONFIG, update({ status: 'closed' }));

    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledTimes(1);
    expect(svc.orderService.markReturnedByElchi).not.toHaveBeenCalled();
    expect(last().elchi_status).toBe('closed');
    expect(last().elchi_pending_action).toBeNull();
  });

  it('teng `closed` qayta kelsa, kutayotgan sotuv bo‘lsa -> sotuv (mapping qayta hisoblanmaydi)', async () => {
    const { svc } = buildWebhook({
      shipment: { elchi_status: 'closed', elchi_pending_action: 'sell' },
    });

    await svc.applyStatusUpdate(CONFIG, update({ status: 'closed' }));

    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledTimes(1);
    expect(svc.orderService.markReturnedByElchi).not.toHaveBeenCalled();
  });

  it('sotuv kutilmoqda, Elchi uni qaytardi (`waiting`) -> rollback amali o‘rnini oladi', async () => {
    const { svc, last } = buildWebhook({
      shipment: { elchi_status: 'sold', elchi_pending_action: 'sell' },
      terminal: {
        markRolledBackByElchi: jest
          .fn()
          .mockResolvedValue({ kind: 'skipped', reason: 'oldinga oqim' }),
      },
    });

    await svc.applyStatusUpdate(CONFIG, update({ status: 'waiting' }), {
      confirmedByElchi: true,
    });

    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
    expect(svc.orderService.markRolledBackByElchi).toHaveBeenCalledTimes(1);
    expect(last().elchi_pending_action).toBeNull();
  });

  it('solishtiruv `reapplyAction` bersa — status teng bo‘lsa ham amal bajariladi', async () => {
    const { svc } = buildWebhook({
      shipment: { elchi_status: 'cancelled (sent)' },
    });

    await svc.applyStatusUpdate(
      CONFIG,
      update({ status: 'cancelled (sent)' }),
      { confirmedByElchi: true, reapplyAction: 'return' },
    );

    expect(svc.orderService.markReturnedByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      // Flag o'chiq (sukut) — sotuv avtomatik qaytarilmaydi.
      expect.objectContaining({ reverseSale: false }),
    );
  });

  it('nomuvofiqlik ham aniq natija -> belgi tozalanadi, `mismatch_at` qo‘yiladi', async () => {
    const { svc, last } = buildWebhook({
      terminal: {
        markDeliveredByElchi: jest
          .fn()
          .mockResolvedValue({ kind: 'mismatch', reason: 'bizda bekor' }),
      },
    });

    await svc.applyStatusUpdate(CONFIG, update());

    expect(last().elchi_pending_action).toBeNull();
    expect(last().mismatch_at).toBeGreaterThan(0);
  });

  it('boshqaruv Rizo’ga qaytarilgan -> amal kerak emas, belgi tozalanadi', async () => {
    const { svc, last } = buildWebhook({
      shipment: { elchi_status: 'sold', elchi_pending_action: 'sell' },
      controlOwner: null,
    });

    const res = await svc.applyStatusUpdate(CONFIG, update());

    expect(res.status).toBe('skipped');
    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
    expect(last().elchi_pending_action).toBeNull();
  });

  it('oraliq status, kutayotgan amal yo‘q -> buyurtmaga tegilmaydi, belgi qo‘yilmaydi', async () => {
    const { svc, last } = buildWebhook({
      shipment: { elchi_status: 'received' },
    });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      update({ status: 'on the road' }),
    );

    expect(res.status).toBe('success');
    expect(last().elchi_pending_action).toBeNull();
    expect(svc.orderService.markRolledBackByElchi).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[holat-2] rollback faqat `waiting` emas', () => {
  const T_SOLD = Date.parse('2026-12-09T10:00:00.000Z');
  const sold = (over: Record<string, unknown> = {}) => ({
    elchi_status: 'sold',
    elchi_status_changed_at: T_SOLD,
    ...over,
  });

  it('sotuvdan keyin `on the road`, Elchi’da ham `on the road` -> rollback TASDIQLANADI', async () => {
    const { svc } = buildWebhook({
      shipment: sold(),
      elchiNow: { status: 'on the road' },
    });

    await svc.applyStatusUpdate(CONFIG, update({ status: 'on the road' }));

    expect(svc.api.getShipment).toHaveBeenCalledWith('9001');
    expect(svc.orderService.markRolledBackByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      expect.anything(),
    );
  });

  it('solishtiruv rejimi: sotuvdan keyin `on the road` (oraliq `waiting` ko‘rinmadi) -> rollback', async () => {
    const { svc } = buildWebhook({ shipment: sold() });

    await svc.applyStatusUpdate(CONFIG, update({ status: 'on the road' }), {
      confirmedByElchi: true,
    });

    expect(svc.api.getShipment).not.toHaveBeenCalled();
    expect(svc.orderService.markRolledBackByElchi).toHaveBeenCalledTimes(1);
  });

  it('sotuvdan keyin `waiting_customer` -> rollback tasdig‘i so‘raladi', async () => {
    const { svc } = buildWebhook({
      shipment: sold(),
      elchiNow: { status: 'waiting_customer' },
    });

    await svc.applyStatusUpdate(CONFIG, update({ status: 'waiting_customer' }));

    expect(svc.orderService.markRolledBackByElchi).toHaveBeenCalledTimes(1);
  });

  it('Elchi’da hozir `cancelled` -> rollback YO‘Q (sotuvdan bekorga — ega qarori, holat-3)', async () => {
    const { svc, saved } = buildWebhook({
      shipment: sold(),
      elchiNow: { status: 'cancelled' },
    });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      update({ status: 'waiting' }),
    );

    expect(res.status).toBe('skipped');
    expect(svc.orderService.markRolledBackByElchi).not.toHaveBeenCalled();
    expect(svc.orderService.markCancelledByElchi).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
  });

  it('⭐ ROLLBACK + DARHOL QAYTA SOTUV: rollback, keyin Elchi’dagi yangi narx bilan sotuv', async () => {
    const order: string[] = [];
    const { svc, last } = buildWebhook({
      shipment: sold(),
      elchiNow: {
        shipment_id: '9001',
        status: 'sold',
        total_price: 450000,
        collected_from_customer: 450000,
        elchi_fee: 25000,
        cod_collected: 0,
      },
      terminal: {
        markRolledBackByElchi: jest.fn(() => {
          order.push('rollback');
          return Promise.resolve({ kind: 'applied' });
        }),
        markDeliveredByElchi: jest.fn(() => {
          order.push('sell');
          return Promise.resolve({ kind: 'applied' });
        }),
      },
    });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      update({
        status: 'waiting',
        // Sotuvimizdan YANGIROQ — eskirgan hodisa emas.
        occurred_at: '2026-12-09T10:05:00.000Z',
      }),
    );

    expect(order).toEqual(['rollback', 'sell']);
    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      // Izoh uchun MIJOZDAN yig'ilgan summa (`cod_collected` = 0 emas).
      450000,
      { totalPrice: 450000, extraCost: undefined },
      expect.objectContaining({ reverseSale: false }),
    );
    expect(res.status).toBe('success');
    expect(res.message).toMatch(/qayta sotuv/);
    expect(last().elchi_status).toBe('sold');
    expect(last().collected_from_customer_reported).toBe('450000.00');
    expect(last().elchi_pending_action).toBeNull();
  });

  it('qayta sotuv, lekin rollback nomuvofiqlik bersa -> qayta sotilmaydi', async () => {
    const { svc } = buildWebhook({
      shipment: sold(),
      elchiNow: { status: 'sold', total_price: 450000 },
      terminal: {
        markRolledBackByElchi: jest
          .fn()
          .mockResolvedValue({ kind: 'mismatch', reason: 'kassa yopiq' }),
      },
    });

    await svc.applyStatusUpdate(
      CONFIG,
      update({ status: 'waiting', occurred_at: '2026-12-09T10:05:00.000Z' }),
    );

    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
  });

  it('Elchi’da yana sotuv, lekin `occurred_at` yo‘q -> eski hodisa bo‘lishi mumkin, qo‘llanmaydi', async () => {
    const { svc, saved } = buildWebhook({
      shipment: sold(),
      elchiNow: { status: 'sold' },
    });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      update({ status: 'waiting' }),
    );

    expect(res.status).toBe('skipped');
    expect(svc.orderService.markRolledBackByElchi).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('mapper: rollback va qayta qo‘llash qoidalari', () => {
  it('sotuvdan keyingi sotuv/bekor bo‘lmagan status -> rollback', () => {
    for (const st of [
      'waiting',
      'on the road',
      'waiting_customer',
      'received',
    ]) {
      expect(isElchiSaleRollback(st, 'sold')).toBe(true);
      expect(mapElchiStatus(st, 'paid')?.terminal_action).toBe('rollback');
    }
  });

  it('oddiy oqimda `on the road` / `waiting_customer` oraliq bo‘lib qoladi', () => {
    expect(
      mapElchiStatus('on the road', 'received')?.terminal_action,
    ).toBeNull();
    expect(
      mapElchiStatus('waiting_customer', 'on the road')?.terminal_action,
    ).toBeNull();
  });

  it('sotuvdan bekorga / `closed` — o‘zgarmagan (holat-3 tegilmaydi)', () => {
    expect(isElchiSaleRollback('cancelled', 'sold')).toBe(false);
    expect(mapElchiStatus('cancelled', 'sold')?.terminal_action).toBe('cancel');
    expect(mapElchiStatus('closed', 'sold')).toBeNull();
  });

  it('elchiReapplyAction: faqat «oldinga» qo‘llanmay qolgan holatlar', () => {
    expect(elchiReapplyAction('sold', 'on the road')).toBe('sell');
    expect(elchiReapplyAction('paid', 'waiting')).toBe('sell');
    expect(elchiReapplyAction('sold', 'sold')).toBeNull();
    expect(elchiReapplyAction('cancelled', 'waiting')).toBe('cancel');
    expect(elchiReapplyAction('cancelled', 'cancelled')).toBeNull();
    expect(elchiReapplyAction('cancelled (sent)', 'cancelled')).toBe('return');
    expect(elchiReapplyAction('returned_to_market', 'waiting')).toBe('return');
    expect(elchiReapplyAction('waiting', 'waiting')).toBeNull();
    // Teskari yozish belgisiz YO'Q: eski yoki operator yopgan tafovut pulni
    // ikkinchi marta qaytarardi. Yiqilgan rollback belgi orqali qayta urinadi.
    expect(elchiReapplyAction('on the road', 'sold')).toBeNull();
    expect(elchiReapplyAction('waiting', 'paid')).toBeNull();
    // To'qnashuvlar ham belgisiz avtomatik emas (flagdan qat'i nazar).
    expect(elchiReapplyAction('cancelled', 'sold')).toBeNull();
    expect(elchiReapplyAction('sold', 'cancelled')).toBeNull();
    // `closed` ma'nosi oldingi statusga bog'liq — taxmin qilinmaydi.
    expect(elchiReapplyAction('closed', 'waiting')).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────
function buildReconcile(over: {
  shipments: Array<Record<string, unknown>>;
  remote: Record<string, unknown>;
  orderStatus?: string;
}) {
  const svc: any = Object.create(ElchiReconcileService.prototype);
  const qb: any = {
    innerJoin: jest.fn(() => qb),
    addSelect: jest.fn(() => qb),
    where: jest.fn(() => qb),
    andWhere: jest.fn(() => qb),
    orderBy: jest.fn(() => qb),
    limit: jest.fn(() => qb),
    getMany: jest.fn(() => Promise.resolve(over.shipments)),
  };
  svc.configRepo = {
    findOne: jest.fn().mockResolvedValue({
      id: 'cfg',
      is_active: true,
      reconcile_enabled: true,
      elchi_courier_user_id: 'c-elchi',
    }),
    save: jest.fn((x: unknown) => Promise.resolve(x)),
  };
  svc.shipmentRepo = {
    createQueryBuilder: jest.fn(() => qb),
    findOne: jest.fn().mockResolvedValue(over.shipments[0] ?? null),
    // Rizo bilgan qolgan qismlar (`reconcileMergedRemainders`) — bu sinovlarda yo'q.
    find: jest.fn().mockResolvedValue([]),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  svc.orderRepo = {
    findOne: jest.fn().mockResolvedValue({
      id: 'o-1',
      status: over.orderStatus ?? 'sold',
      total_price: 500000,
      order_number: 1,
    }),
  };
  svc.userRepo = { findOne: jest.fn().mockResolvedValue(null) };
  svc.api = {
    getShipmentsStatus: jest
      .fn()
      .mockRejectedValue(new Error('batch yo‘q (test)')),
    getShipment: jest.fn().mockResolvedValue(over.remote),
  };
  svc.webhookService = {
    applyStatusUpdate: jest
      .fn()
      .mockResolvedValue({ status: 'success', message: 'ok' }),
  };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  svc.running = false;
  return { svc, qb };
}

describe('[holat-1] solishtiruv status teng bo‘lsa ham qo‘llanmagan amalni topadi', () => {
  const base = {
    id: 's-1',
    order_id: 'o-1',
    elchi_shipment_id: '9001',
  };

  it('Elchi `sold`, bizda ham `sold`, lekin buyurtma hali «Kutilmoqda» -> sotuv QAYTA qo‘llanadi', async () => {
    const { svc } = buildReconcile({
      shipments: [
        {
          ...base,
          elchi_status: 'sold',
          order: { id: 'o-1', status: 'waiting' },
        },
      ],
      remote: { shipment_id: '9001', status: 'sold' },
    });

    const res = await svc.reconcileBatch();

    expect(svc.webhookService.applyStatusUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'sold' }),
      { confirmedByElchi: true, reapplyAction: 'sell' },
    );
    expect(res.applied).toBe(1);
  });

  it('`elchi_pending_action` bor -> buyurtma holatidan qat’i nazar shu amal', async () => {
    const { svc } = buildReconcile({
      shipments: [
        {
          ...base,
          elchi_status: 'cancelled',
          elchi_pending_action: 'cancel',
          order: { id: 'o-1', status: 'cancelled' },
        },
      ],
      remote: { shipment_id: '9001', status: 'cancelled' },
    });

    await svc.reconcileBatch();

    expect(svc.webhookService.applyStatusUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      { confirmedByElchi: true, reapplyAction: 'cancel' },
    );
  });

  it('buyurtma Elchi holatiga mos -> `unchanged`, hech narsa qo‘llanmaydi', async () => {
    const { svc } = buildReconcile({
      shipments: [
        { ...base, elchi_status: 'sold', order: { id: 'o-1', status: 'sold' } },
      ],
      remote: { shipment_id: '9001', status: 'sold' },
    });

    const res = await svc.reconcileBatch();

    expect(svc.webhookService.applyStatusUpdate).not.toHaveBeenCalled();
    expect(res.unchanged).toBe(1);
  });

  it('⭐ Elchi `waiting`, Rizo SOTILGAN, belgi YO‘Q (eski yoki operator yopgan) -> avtomatik qaytarilmaydi', async () => {
    const { svc } = buildReconcile({
      shipments: [
        {
          ...base,
          elchi_status: 'waiting',
          elchi_pending_action: null,
          mismatch_at: null,
          order: { id: 'o-1', status: 'sold' },
        },
      ],
      remote: { shipment_id: '9001', status: 'waiting' },
    });

    const res = await svc.reconcileBatch();

    expect(svc.webhookService.applyStatusUpdate).not.toHaveBeenCalled();
    expect(res.unchanged).toBe(1);
  });

  it('yiqilgan rollback (`elchi_pending_action = rollback`) -> belgi orqali qayta urinadi', async () => {
    const { svc } = buildReconcile({
      shipments: [
        {
          ...base,
          elchi_status: 'waiting',
          elchi_pending_action: 'rollback',
          order: { id: 'o-1', status: 'sold' },
        },
      ],
      remote: { shipment_id: '9001', status: 'waiting' },
    });

    await svc.reconcileBatch();

    expect(svc.webhookService.applyStatusUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      { confirmedByElchi: true, reapplyAction: 'rollback' },
    );
  });

  it('nomuvofiqlik allaqachon belgilangan -> har tikda qayta urinilmaydi', async () => {
    const { svc } = buildReconcile({
      shipments: [
        {
          ...base,
          elchi_status: 'sold',
          mismatch_at: 1,
          order: { id: 'o-1', status: 'waiting' },
        },
      ],
      remote: { shipment_id: '9001', status: 'sold' },
    });

    await svc.reconcileBatch();

    expect(svc.webhookService.applyStatusUpdate).not.toHaveBeenCalled();
  });

  it('kutayotgan amalli posilka terminal statusda bo‘lsa ham olinadi', async () => {
    const { svc, qb } = buildReconcile({ shipments: [], remote: {} });

    await svc.reconcileBatch();

    const conds = qb.andWhere.mock.calls.map((c: any[]) => c[0]);
    expect(conds.join(' ')).toMatch(/elchi_pending_action IS NOT NULL/);
    expect(qb.addSelect).toHaveBeenCalledWith(['o.id', 'o.status']);
  });

  it('«Sinxronlash» tugmasi (reconcileOne) buyurtma holatini alohida o‘qiydi', async () => {
    const { svc } = buildReconcile({
      shipments: [{ ...base, elchi_status: 'paid' }],
      remote: { shipment_id: '9001', status: 'paid' },
      orderStatus: 'on the road',
    });

    const res = await svc.reconcileOne('o-1');

    expect(res.outcome).toBe('applied');
    expect(svc.webhookService.applyStatusUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      { confirmedByElchi: true, reapplyAction: 'sell' },
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────
/**
 * «yig'ilgan» izohi (2026-12-11, staging). Elchi `cod_collected` ga marketga
 * TO'LANGAN summani (`paid_amount`) soladi — oddiy sotuvda 0. Sotuv izohiga
 * aynan shu berilardi va kassa/buyurtmada «Elchi yetkazib berdi
 * (yig'ilgan: 0)» chiqardi. Izoh uchun mijozdan yig'ilgan summa beriladi.
 */
describe("sotuv izohi — mijozdan yig'ilgan summa (cod_collected emas)", () => {
  it('`collected_from_customer` beriladi, `cod_collected` (0) emas', async () => {
    const { svc } = buildWebhook();

    await svc.applyStatusUpdate(
      CONFIG,
      update({ cod_collected: 0, collected_from_customer: 140000 }),
    );

    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledTimes(1);
    expect(svc.orderService.markDeliveredByElchi.mock.calls[0][2]).toBe(140000);
  });

  it("pul ma'lumoti yo'q (`null`) — summasiz izoh, 0 emas", async () => {
    const { svc } = buildWebhook();

    await svc.applyStatusUpdate(
      CONFIG,
      update({ cod_collected: 0, collected_from_customer: null }),
    );

    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledTimes(1);
    expect(
      svc.orderService.markDeliveredByElchi.mock.calls[0][2],
    ).toBeUndefined();
  });
});
