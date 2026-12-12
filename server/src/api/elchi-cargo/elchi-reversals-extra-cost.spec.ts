/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
/**
 * ELCHI QARORINI O'ZGARTIRSA VA BEKOR HAQI (2026-12-09, ega qarorlari).
 *
 *   • holat-3 / qaytish-3 / qaytish-4 — «Avtomatik qo'llasin»:
 *       A) Elchi sotuvni bekor/qaytishga o'zgartirdi → Rizo sotuvni qaytaradi,
 *          keyin odatdagi bekor/qaytish (CANCELLED_SENT, skaner ishlaydi);
 *       B) Elchi bekorni qayta ochdi (waiting/sotuv) → Rizo CANCELLED ni ochadi,
 *          posilka jismonan qaytgan bo'lsa — faqat nomuvofiqlik.
 *     Har o'tish Elchi'dan GET bilan tasdiqlanadi; eskirgan hodisa o'tmaydi.
 *   • pul-1 — «Sotuvchi to'laydi»: bekor/qaytishdagi `extra_cost` sotuvchi
 *     kassasidan yechiladi, keyin oshgan farq (keyingi status hodisasi yoki
 *     solishtiruv) ham. Takror hodisa ikki marta yechmaydi. Alohida xarajat
 *     hodisasi YO'Q (Elchi): noma'lum `event` e'tiborsiz.
 *   • Elchi #893 §6.5.2 — orqaga qaytarishda `extra_cost` kamayadi: bu
 *     qaytarish (rollback amali), nomuvofiqlik emas. `closed` (tashqi
 *     yetkazib beruvchi qaytardi): sotuvdan keyin — nomuvofiqlik, `waiting`
 *     ga qaytsa — bekordek qayta ochish.
 *
 * Ikkalasi flag orqasida (docs/BEEPOST-RIZO-QOIDALARI.md):
 * `FEATURE_ELCHI_AUTO_REVERSAL`, `FEATURE_ELCHI_CANCEL_EXTRA_COST` — sukut
 * o'chiq. Oxirgi blok o'chiq holatda Beepost avvalgidek ekanini tekshiradi.
 */
import {
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import config from 'src/config';
import { Order_status, Roles } from 'src/common/enums';
import { OrderService, OrderStatusRaceError } from '../order/order.service';
import { ExtraCostLimitException } from '../order/utils/extra-cost-limit.util';
import { ElchiAdminService } from './elchi-admin.service';
import { ElchiReconcileService } from './elchi-reconcile.service';
import { getMetadataArgsStorage } from 'typeorm';
import { ElchiShipmentEntity } from 'src/core/entity/elchi-shipment.entity';
import { ElchiWebhookService } from './elchi-webhook.service';
import {
  elchiReapplyAction,
  isElchiCancelReopen,
  isElchiSaleReversal,
  mapElchiStatus,
} from './utils/elchi-status.mapper';

/** Ikkala Elchi flagini shu `describe` uchun o'rnatadi va qaytaradi. */
function withElchiFlags(on: boolean) {
  const original = {
    auto: config.FEATURE_ELCHI_AUTO_REVERSAL,
    extra: config.FEATURE_ELCHI_CANCEL_EXTRA_COST,
  };
  beforeEach(() => {
    config.FEATURE_ELCHI_AUTO_REVERSAL = on;
    config.FEATURE_ELCHI_CANCEL_EXTRA_COST = on;
  });
  afterEach(() => {
    config.FEATURE_ELCHI_AUTO_REVERSAL = original.auto;
    config.FEATURE_ELCHI_CANCEL_EXTRA_COST = original.extra;
  });
}

const AUTO = { autoReversal: true };

// ─────────────────────────────────────────────────────────────────────────
describe('mapper: Elchi qarorini o‘zgartirishi', () => {
  it('bekordan keyingi `waiting` — `reopen` amali (flag bilan)', () => {
    expect(mapElchiStatus('waiting', 'cancelled', AUTO)?.terminal_action).toBe(
      'reopen',
    );
    // Flag o'chiq — avvalgidek oddiy `waiting` xaritasi.
    expect(mapElchiStatus('waiting', 'cancelled')?.terminal_action).not.toBe(
      'reopen',
    );
    // Oddiy oldinga `waiting` — bekorni ochish EMAS.
    expect(mapElchiStatus('waiting', 'on the road')?.terminal_action).not.toBe(
      'reopen',
    );
  });

  it('sotuv → bekor oilasi = sotuv bekori', () => {
    expect(isElchiSaleReversal('cancelled', 'sold')).toBe(true);
    expect(isElchiSaleReversal('cancelled (sent)', 'paid')).toBe(true);
    expect(isElchiSaleReversal('returned_to_market', 'partly_paid')).toBe(true);
    expect(isElchiSaleReversal('cancelled', 'waiting')).toBe(false);
    expect(isElchiSaleReversal('sold', 'sold')).toBe(false);
  });

  it('bekor → waiting/sotuv = bekorni qayta ochish; bekor → qaytish emas', () => {
    expect(isElchiCancelReopen('waiting', 'cancelled')).toBe(true);
    expect(isElchiCancelReopen('sold', 'cancelled')).toBe(true);
    expect(isElchiCancelReopen('waiting', 'sold')).toBe(false);
    expect(isElchiCancelReopen('cancelled (sent)', 'cancelled')).toBe(false);
  });

  it('`closed` (tashqi yetkazib beruvchi qaytardi): `waiting` ga qaytsa — bekordek qayta ochish', () => {
    expect(isElchiCancelReopen('waiting', 'closed')).toBe(true);
    expect(mapElchiStatus('waiting', 'closed', AUTO)?.terminal_action).toBe(
      'reopen',
    );
    expect(mapElchiStatus('waiting', 'closed')?.terminal_action).not.toBe(
      'reopen',
    );
  });

  it('`closed` talqini o‘zgarmagan: bekordan keyin — qaytish, sotuvdan keyin — amal yo‘q', () => {
    expect(mapElchiStatus('closed', 'cancelled', AUTO)?.terminal_action).toBe(
      'return',
    );
    expect(mapElchiStatus('closed', 'waiting')?.terminal_action).toBe('return');
    expect(mapElchiStatus('closed', 'sold', AUTO)).toBeNull();
    expect(isElchiSaleReversal('closed', 'sold')).toBe(false);
  });

  /**
   * Koordinator review (SF2): solishtiruv belgisiz faqat «oldinga» amal
   * qo'llaydi — eski yoki operator yopgan tafovutni teskari yozish pulni
   * ikkinchi marta qaytarardi. Teskari o'tish webhook/GET da ko'rilgan paytda
   * qo'llanadi, yiqilsa `elchi_pending_action` orqali qayta urinadi.
   */
  it('solishtiruv belgisiz faqat oldinga — teskari yozish yo‘q (flagdan qat’i nazar)', () => {
    expect(elchiReapplyAction('waiting', Order_status.CANCELLED)).toBeNull();
    expect(elchiReapplyAction('sold', Order_status.CANCELLED)).toBeNull();
    expect(elchiReapplyAction('cancelled', Order_status.SOLD)).toBeNull();
    expect(
      elchiReapplyAction('cancelled (sent)', Order_status.SOLD),
    ).toBeNull();
    expect(elchiReapplyAction('waiting', Order_status.SOLD)).toBeNull();
    expect(elchiReapplyAction('sold', Order_status.WAITING)).toBe('sell');
    expect(elchiReapplyAction('cancelled (sent)', Order_status.CANCELLED)).toBe(
      'return',
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────
function buildOrderSvc(orders: Array<Record<string, unknown>>) {
  const svc: any = Object.create(OrderService.prototype);
  const calls: string[] = [];
  const updates: { criteria: any; partial: any }[] = [];
  const findOne = jest.fn();
  orders.forEach((o) => findOne.mockResolvedValueOnce({ id: 'o-1', ...o }));
  findOne.mockResolvedValue({ id: 'o-1', ...orders[orders.length - 1] });
  svc.orderRepo = {
    findOne,
    update: jest.fn((criteria: any, partial: any) => {
      updates.push({ criteria, partial });
      return Promise.resolve({ affected: 1 });
    }),
  };
  svc.rollbackOrderToWaiting = jest.fn(() => {
    calls.push('rollback');
    return Promise.resolve();
  });
  svc.cancelOrder = jest.fn(() => {
    calls.push('cancel');
    return Promise.resolve();
  });
  svc.sellOrder = jest.fn(() => {
    calls.push('sell');
    return Promise.resolve();
  });
  svc.acceptElchiPriceChange = jest.fn().mockResolvedValue(null);
  svc.elchiActor = jest.fn((id: string) => ({ id, role: 'courier' }));
  svc.logElchiMismatch = jest.fn();
  svc.logLdgMismatch = jest.fn();
  svc.activityLog = { log: jest.fn() };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { svc, calls, updates };
}

describe('[holat-3 A / qaytish-4] Elchi sotuvni bekorga qaytardi', () => {
  it('tasdiqlangan: avval sotuv qaytariladi, keyin bekor — xarajati bilan', async () => {
    const { svc, calls } = buildOrderSvc([{ status: Order_status.SOLD }]);

    const res = await svc.markCancelledByElchi('o-1', 'c-elchi', {
      reverseSale: true,
      extraCost: 5000,
    });

    expect(calls).toEqual(['rollback', 'cancel']);
    expect(svc.rollbackOrderToWaiting).toHaveBeenCalledWith(
      expect.objectContaining({ role: Roles.SUPERADMIN }),
      'o-1',
      expect.anything(),
      // Qulf ostida faqat sotilgan holat qaytariladi (SF3).
      {
        bypassControlGuard: true,
        expectedStatuses: [
          Order_status.SOLD,
          Order_status.PAID,
          Order_status.PARTLY_PAID,
        ],
      },
    );
    expect(svc.cancelOrder).toHaveBeenCalledWith(
      expect.anything(),
      'o-1',
      expect.objectContaining({ extraCost: 5000 }),
      { bypassControlGuard: true },
    );
    expect(res).toEqual({ kind: 'applied', extra_cost_settled: 5000 });
  });

  it('tasdiqlanmagan (oddiy webhook) — avvalgidek nomuvofiqlik, pulga tegilmaydi', async () => {
    const { svc, calls } = buildOrderSvc([{ status: Order_status.PAID }]);

    const res = await svc.markCancelledByElchi('o-1', 'c-elchi', {});

    expect(calls).toEqual([]);
    expect(res.kind).toBe('mismatch');
  });

  it('sotuvni qaytarish biznes sababli rad etilsa — nomuvofiqlik, bekor qilinmaydi', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.SOLD }]);
    svc.rollbackOrderToWaiting.mockRejectedValueOnce(
      new BadRequestException('Kassa yopilgan'),
    );

    const res = await svc.markCancelledByElchi('o-1', 'c-elchi', {
      reverseSale: true,
    });

    expect(svc.cancelOrder).not.toHaveBeenCalled();
    expect(res).toEqual({
      kind: 'mismatch',
      reason: expect.stringMatching(/Kassa yopilgan/),
    });
  });

  it('vaqtinchalik xato (deadlock) TASHLANADI — belgi qoladi, solishtiruv qayta urinadi (holat-1)', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.SOLD }]);
    svc.rollbackOrderToWaiting.mockRejectedValueOnce(new Error('deadlock'));

    await expect(
      svc.markCancelledByElchi('o-1', 'c-elchi', { reverseSale: true }),
    ).rejects.toThrow('deadlock');
    expect(svc.cancelOrder).not.toHaveBeenCalled();
  });

  it('sotuv → `cancelled (sent)`: qaytariladi, bekor, CANCELLED_SENT — skaner qabul qiladi', async () => {
    const { svc, calls, updates } = buildOrderSvc([
      { status: Order_status.SOLD, order_number: 7 },
    ]);

    const res = await svc.markReturnedByElchi('o-1', 'c-elchi', {
      reverseSale: true,
      extraCost: 3000,
    });

    expect(calls).toEqual(['rollback', 'cancel']);
    const promote = updates.find(
      (u) => u.partial?.status === Order_status.CANCELLED_SENT,
    );
    expect(promote).toBeTruthy();
    expect(res).toEqual({ kind: 'applied', extra_cost_settled: 3000 });
  });

  it('sotuv → bekor → `cancelled (sent)`: ikkinchisi qayta bekor qilmaydi, faqat CANCELLED_SENT', async () => {
    const { svc, updates } = buildOrderSvc([
      { status: Order_status.CANCELLED, order_number: 7 },
    ]);

    const res = await svc.markReturnedByElchi('o-1', 'c-elchi', {
      reverseSale: true,
      extraCost: 3000,
    });

    expect(svc.rollbackOrderToWaiting).not.toHaveBeenCalled();
    expect(svc.cancelOrder).not.toHaveBeenCalled();
    expect(
      updates.some((u) => u.partial?.status === Order_status.CANCELLED_SENT),
    ).toBe(true);
    // Xarajat birinchi bekorda hal qilingan — bu yerda yangisi yozilmaydi.
    expect(res).toEqual({ kind: 'applied' });
  });
});

describe('[pul-1] bekor xarajati Rizo chegarasidan oshsa', () => {
  it('bekor YIQILMAYDI: xarajatsiz bekor qilinadi, nomuvofiqlik, summa «hal qilingan» deb belgilanadi', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.WAITING }]);
    svc.cancelOrder
      .mockRejectedValueOnce(new ExtraCostLimitException('Chegaradan oshdi'))
      .mockResolvedValueOnce(undefined);

    const res = await svc.markCancelledByElchi('o-1', 'c-elchi', {
      extraCost: 90000,
    });

    expect(svc.cancelOrder).toHaveBeenCalledTimes(2);
    expect(svc.cancelOrder.mock.calls[1][2]).toMatchObject({ extraCost: 0 });
    expect(res).toEqual({
      kind: 'mismatch',
      reason: expect.stringMatching(/90000 so'm qo'llanmadi/),
      // Operatorga topshirildi — keyingi hodisa uni yana yechmaydi.
      extra_cost_settled: 90000,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[holat-3 B / qaytish-3] Elchi bekorni qayta ochdi', () => {
  it('CANCELLED, markazga qabul qilinmagan — Rizo ochadi (WAITING)', async () => {
    const { svc } = buildOrderSvc([
      { status: Order_status.CANCELLED, center_received_at: null },
    ]);

    const res = await svc.markCancelReopenedByElchi('o-1', 'c-elchi');

    expect(svc.rollbackOrderToWaiting).toHaveBeenCalledWith(
      expect.objectContaining({ role: Roles.SUPERADMIN }),
      'o-1',
      expect.anything(),
      // Qulf ostida faqat CANCELLED ochiladi (SF3).
      { bypassControlGuard: true, expectedStatuses: [Order_status.CANCELLED] },
    );
    // Bekordagi xarajat ham teskari — keyingi hisob noldan.
    expect(res).toEqual({ kind: 'applied', extra_cost_settled: 0 });
  });

  it('posilka markazga qabul qilingan — OCHILMAYDI, faqat nomuvofiqlik', async () => {
    const { svc } = buildOrderSvc([
      { status: Order_status.CANCELLED, center_received_at: 1_700_000_000 },
    ]);

    const res = await svc.markCancelReopenedByElchi('o-1', 'c-elchi');

    expect(svc.rollbackOrderToWaiting).not.toHaveBeenCalled();
    expect(res).toEqual({
      kind: 'mismatch',
      reason: expect.stringMatching(/jismonan qaytgan/),
    });
  });

  it.each([Order_status.CANCELLED_SENT, Order_status.CLOSED])(
    '%s (qaytish yo‘lida / sotuvchiga berilgan) — ochilmaydi',
    async (status) => {
      const { svc } = buildOrderSvc([{ status }]);

      const res = await svc.markCancelReopenedByElchi('o-1', 'c-elchi');

      expect(svc.rollbackOrderToWaiting).not.toHaveBeenCalled();
      expect(res.kind).toBe('mismatch');
    },
  );

  it('Rizo’da allaqachon ochiq — hech narsa qilinmaydi (takror hodisa)', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.WAITING }]);

    const res = await svc.markCancelReopenedByElchi('o-1', 'c-elchi');

    expect(svc.rollbackOrderToWaiting).not.toHaveBeenCalled();
    expect(res.kind).toBe('skipped');
  });

  it('bekor → sotuv (oraliq `waiting` yo‘qolgan): avval ochiladi, keyin sotiladi', async () => {
    const { svc, calls } = buildOrderSvc([
      { status: Order_status.CANCELLED, center_received_at: null },
      { status: Order_status.WAITING, total_price: 200000 },
    ]);

    const res = await svc.markDeliveredByElchi(
      'o-1',
      'c-elchi',
      0,
      { totalPrice: 200000, extraCost: 0 },
      { reopenCancelled: true },
    );

    expect(calls).toEqual(['rollback', 'sell']);
    expect(res).toEqual({ kind: 'applied', extra_cost_settled: 0 });
  });

  it('tasdiqsiz bekor → sotuv — avvalgidek nomuvofiqlik, sotilmaydi', async () => {
    const { svc, calls } = buildOrderSvc([{ status: Order_status.CANCELLED }]);

    const res = await svc.markDeliveredByElchi('o-1', 'c-elchi', 0, {}, {});

    expect(calls).toEqual([]);
    expect(res.kind).toBe('mismatch');
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[pul-1] OrderService.applyElchiExtraCost — atomik farq', () => {
  function build(claimOk: boolean) {
    const svc: any = Object.create(OrderService.prototype);
    const manager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce({ id: 'o-1', user_id: 'm-1', cancelled_at: 5 })
        .mockResolvedValueOnce({ id: 'cash-m' })
        .mockResolvedValueOnce({ id: 'cash-c' }),
    };
    const qr: any = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      isTransactionActive: true,
      manager,
    };
    svc.dataSource = { createQueryRunner: jest.fn(() => qr) };
    svc.extraCostApplier = { applyAtomic: jest.fn().mockResolvedValue({}) };
    svc.activityLog = { log: jest.fn() };
    svc.elchiActor = jest.fn((id: string) => ({ id, role: 'courier' }));
    const claim = jest.fn().mockResolvedValue(claimOk);
    return { svc, qr, claim };
  }

  it('claim o‘tsa — sotuvchi kassasidan yechiladi, Elchi kuryeriga yoziladi', async () => {
    const { svc, qr, claim } = build(true);

    const out = await svc.applyElchiExtraCost({
      orderId: 'o-1',
      elchiCourierUserId: 'c-elchi',
      amount: 2000,
      comment: 'x',
      claim,
    });

    expect(out).toBe('applied');
    expect(claim).toHaveBeenCalledWith(qr);
    expect(svc.extraCostApplier.applyAtomic).toHaveBeenCalledWith(
      qr,
      expect.objectContaining({
        marketCashboxId: 'cash-m',
        courierCashboxId: 'cash-c',
        amount: 2000,
        marketId: 'm-1',
        courierId: 'c-elchi',
      }),
    );
    expect(qr.commitTransaction).toHaveBeenCalled();
  });

  it('claim o‘tmasa (parallel hodisa oldi) — hech narsa yozilmaydi', async () => {
    const { svc, qr, claim } = build(false);

    const out = await svc.applyElchiExtraCost({
      orderId: 'o-1',
      elchiCourierUserId: 'c-elchi',
      amount: 2000,
      comment: 'x',
      claim,
    });

    expect(out).toBe('claimed');
    expect(svc.extraCostApplier.applyAtomic).not.toHaveBeenCalled();
    expect(qr.rollbackTransaction).toHaveBeenCalled();
    expect(qr.commitTransaction).not.toHaveBeenCalled();
  });

  it('nol yoki manfiy summa rad etiladi', async () => {
    const { svc, claim } = build(true);
    await expect(
      svc.applyElchiExtraCost({
        orderId: 'o-1',
        elchiCourierUserId: 'c-elchi',
        amount: 0,
        comment: 'x',
        claim,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

// ─────────────────────────────────────────────────────────────────────────
const CONFIG = { id: 'cfg', elchi_courier_user_id: 'c-elchi' };

function buildWebhook(
  over: {
    shipment?: Record<string, unknown>;
    orderStatus?: string;
    controlOwner?: string | null;
    elchiNow?: Record<string, unknown>;
    claimRows?: number;
    terminal?: Record<string, jest.Mock>;
  } = {},
) {
  const shipment: any = {
    id: 's-1',
    order_id: 'o-1',
    elchi_shipment_id: '9001',
    elchi_status: 'sold',
    elchi_pending_action: null,
    extra_cost_reported: null,
    extra_cost_settled: '0.00',
    mismatch_at: null,
    mismatch_reason: null,
    ...over.shipment,
  };
  const order: any = {
    id: 'o-1',
    control_owner: 'controlOwner' in over ? over.controlOwner : 'elchi',
    status: over.orderStatus ?? Order_status.SOLD,
  };
  const calls: string[] = [];
  const claimSql: any[][] = [];
  /**
   * Bazadagi `extra_cost_settled` — xotiradagi `shipment` dan ALOHIDA.
   * Ustun `update: false`: `save()` uni yozmaydi; faqat xom SQL (amal
   * tranzaksiyasidagi yozuv va shartli `claim`) o'zgartiradi.
   */
  const db = { settled: shipment.extra_cost_settled as string | null };
  const settledWrites: any[][] = [];
  const qr = {
    manager: {
      query: jest.fn((sql: string, params: any[]) => {
        if (/AND "extra_cost_settled" = \$3/.test(sql)) {
          claimSql.push(params);
          const ok =
            over.claimRows !== undefined
              ? over.claimRows > 0
              : db.settled === params[2];
          if (ok) db.settled = params[0];
          const rows = ok ? [{ id: 's-1' }] : [];
          return Promise.resolve([rows, rows.length]);
        }
        settledWrites.push(params);
        db.settled = params[0];
        return Promise.resolve([[], 1]);
      }),
    },
  };
  /**
   * OrderService amali kabi: «hal qilingan» summani pul bilan BIR
   * tranzaksiyada yozadi (`ctx.recordExtraCostSettled`, oxirgi argument).
   */
  const terminal = (
    method: string,
    name: string,
    res: Record<string, unknown>,
    to?: string,
  ) =>
    over.terminal?.[method] ??
    jest.fn(async (...args: any[]) => {
      calls.push(name);
      if (to) order.status = to;
      const ctx = args[args.length - 1];
      if (res.extra_cost_settled !== undefined && ctx?.recordExtraCostSettled) {
        await ctx.recordExtraCostSettled(qr, res.extra_cost_settled);
      }
      return res;
    });

  const svc: any = Object.create(ElchiWebhookService.prototype);
  svc.shipmentRepo = {
    findOne: jest.fn((opts?: any) => {
      if (opts?.select) {
        return Promise.resolve({
          id: shipment.id,
          extra_cost_settled: db.settled,
        });
      }
      // To'liq yuklash — bazadagi qiymat bilan (jarayon qayta ishga tushgandek).
      shipment.extra_cost_settled = db.settled;
      return Promise.resolve(shipment);
    }),
    save: jest.fn((x: any) => Promise.resolve(x)),
    update: jest.fn(() => Promise.resolve({ affected: 1 })),
  };
  svc.orderRepo = { findOne: jest.fn(() => Promise.resolve({ ...order })) };
  svc.orderService = {
    markDeliveredByElchi: terminal(
      'markDeliveredByElchi',
      'sell',
      { kind: 'applied', extra_cost_settled: 0 },
      Order_status.SOLD,
    ),
    markCancelledByElchi: terminal(
      'markCancelledByElchi',
      'cancel',
      { kind: 'applied', extra_cost_settled: 5000 },
      Order_status.CANCELLED,
    ),
    markReturnedByElchi: terminal(
      'markReturnedByElchi',
      'return',
      { kind: 'applied', extra_cost_settled: 5000 },
      Order_status.CANCELLED_SENT,
    ),
    markRolledBackByElchi: terminal(
      'markRolledBackByElchi',
      'rollback',
      { kind: 'applied', extra_cost_settled: 0 },
      Order_status.WAITING,
    ),
    markCancelReopenedByElchi: terminal(
      'markCancelReopenedByElchi',
      'reopen',
      { kind: 'applied', extra_cost_settled: 0 },
      Order_status.WAITING,
    ),
    applyElchiExtraCost: jest.fn(async (p: any) => {
      calls.push(`extra:${p.amount}`);
      return (await p.claim(qr)) ? 'applied' : 'claimed';
    }),
  };
  svc.api = {
    getShipment: jest.fn().mockResolvedValue(over.elchiNow ?? null),
  };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { svc, shipment, order, calls, claimSql, db, settledWrites, qr };
}

const status = (s: string, over: Record<string, unknown> = {}) => ({
  event: 'shipment.status_changed',
  external_order_id: 'o-1',
  shipment_id: '9001',
  status: s,
  ...over,
});

describe('[holat-3] webhook: o‘tish Elchi’dan tasdiqlanadi', () => {
  withElchiFlags(true);

  it('sotuv → bekor, Elchi’da ham bekor: sotuv qaytarilib bekor qilinadi, xarajat bir marta', async () => {
    const { svc, shipment, calls } = buildWebhook({
      elchiNow: { status: 'cancelled' },
    });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 5000 }),
    );

    expect(svc.orderService.markCancelledByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      {
        extraCost: 5000,
        reverseSale: true,
        reopenCancelled: true,
        recordExtraCostSettled: expect.any(Function),
      },
    );
    expect(shipment.extra_cost_settled).toBe('5000.00');
    // Bekorning o'zi yechdi — farq yo'q, qo'shimcha yechish chaqirilmaydi.
    expect(calls).toEqual(['cancel']);
    expect(res.status).toBe('success');
  });

  it('sotuv → bekor, lekin Elchi’da hozir sotuv (eskirgan hodisa) — QO‘LLANMAYDI', async () => {
    const { svc, calls } = buildWebhook({ elchiNow: { status: 'sold' } });

    const res = await svc.applyStatusUpdate(CONFIG, status('cancelled'));

    expect(calls).toEqual([]);
    expect(res.status).toBe('skipped');
    expect(res.message).toMatch(/tasdiqlanmadi/);
  });

  it('sotuv → `cancelled (sent)` — qaytish amali, sotuv qaytariladi', async () => {
    const { svc } = buildWebhook({
      elchiNow: { status: 'cancelled (sent)' },
    });

    await svc.applyStatusUpdate(CONFIG, status('cancelled (sent)'));

    expect(svc.orderService.markReturnedByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      expect.objectContaining({ reverseSale: true }),
    );
  });

  it('bekor → waiting, Elchi’da ham waiting — Rizo bekori ochiladi', async () => {
    const { svc, calls } = buildWebhook({
      shipment: { elchi_status: 'cancelled', extra_cost_settled: '5000.00' },
      orderStatus: Order_status.CANCELLED,
      elchiNow: { status: 'waiting' },
    });

    const res = await svc.applyStatusUpdate(CONFIG, status('waiting'));

    expect(calls).toEqual(['reopen']);
    expect(res.status).toBe('success');
  });

  it('bekor → waiting → sold (keyingi sotuv odatdagidek)', async () => {
    const { svc, shipment, calls } = buildWebhook({
      shipment: { elchi_status: 'cancelled', extra_cost_settled: '5000.00' },
      orderStatus: Order_status.CANCELLED,
      elchiNow: { status: 'waiting' },
    });

    await svc.applyStatusUpdate(CONFIG, status('waiting'));
    expect(shipment.extra_cost_settled).toBe('0.00');

    await svc.applyStatusUpdate(CONFIG, status('sold', { cod_collected: 0 }));

    expect(calls).toEqual(['reopen', 'sell']);
    // Oldinga sotuv — tasdiq so'ralmaydi (faqat bir marta, ochish uchun).
    expect(svc.api.getShipment).toHaveBeenCalledTimes(1);
  });

  it('bekor → waiting, lekin Elchi’da hozir sotuv — ochiladi va darhol yangi sotuv', async () => {
    const { svc, calls } = buildWebhook({
      shipment: { elchi_status: 'cancelled' },
      orderStatus: Order_status.CANCELLED,
      elchiNow: { status: 'sold', total_price: 150000 },
    });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      status('waiting', {
        occurred_at: new Date(Date.now() - 1000).toISOString(),
      }),
    );

    expect(calls).toEqual(['reopen', 'sell']);
    expect(res.message).toMatch(/Bekor ochildi \+ qayta sotuv/);
  });

  it('bekor → sold to‘g‘ridan-to‘g‘ri (Elchi’da sotuv) — ochib sotiladi', async () => {
    const { svc } = buildWebhook({
      shipment: { elchi_status: 'cancelled' },
      orderStatus: Order_status.CANCELLED,
      elchiNow: { status: 'sold' },
    });

    await svc.applyStatusUpdate(CONFIG, status('sold'));

    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      undefined,
      expect.anything(),
      expect.objectContaining({ reopenCancelled: true }),
    );
  });

  it('bekor → waiting, lekin Elchi’da hozir ham bekor — QO‘LLANMAYDI', async () => {
    const { svc, calls } = buildWebhook({
      shipment: { elchi_status: 'cancelled' },
      orderStatus: Order_status.CANCELLED,
      elchiNow: { status: 'cancelled' },
    });

    const res = await svc.applyStatusUpdate(CONFIG, status('waiting'));

    expect(calls).toEqual([]);
    expect(res.status).toBe('skipped');
  });

  it('tartibsiz hodisa (occurred_at oxirgi o‘zgarishdan oldin) — GET ham, amal ham yo‘q', async () => {
    const changedAt = Date.now() - 60_000;
    const { svc, calls } = buildWebhook({
      shipment: {
        elchi_status: 'cancelled',
        elchi_status_changed_at: changedAt,
      },
      orderStatus: Order_status.CANCELLED,
      elchiNow: { status: 'waiting' },
    });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      status('waiting', {
        occurred_at: new Date(changedAt - 30_000).toISOString(),
      }),
    );

    expect(res.status).toBe('skipped');
    expect(res.message).toMatch(/Eskirgan/);
    expect(svc.api.getShipment).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });
});

describe('[pul-1] webhook: bekor xarajati — takror yechilmaydi', () => {
  withElchiFlags(true);

  it('ayni bekor webhooki ikki marta kelsa — sotuvchidan BIR marta yechiladi', async () => {
    const markCancelledByElchi = jest.fn();
    const { svc, shipment, order, qr } = buildWebhook({
      shipment: { elchi_status: 'waiting' },
      orderStatus: Order_status.WAITING,
      terminal: { markCancelledByElchi },
    });
    markCancelledByElchi
      .mockImplementationOnce(async (_o: string, _c: string, ctx: any) => {
        order.status = Order_status.CANCELLED;
        // OrderService kabi: «hal qilingan» bekor bilan bir tranzaksiyada.
        await ctx.recordExtraCostSettled(qr, 5000);
        return { kind: 'applied', extra_cost_settled: 5000 };
      })
      .mockResolvedValueOnce({ kind: 'skipped', reason: 'already cancelled' });

    const body = status('cancelled', { extra_cost: 5000 });
    await svc.applyStatusUpdate(CONFIG, body);
    const again = await svc.applyStatusUpdate(CONFIG, body);

    expect(markCancelledByElchi).toHaveBeenCalledTimes(2);
    expect(svc.orderService.applyElchiExtraCost).not.toHaveBeenCalled();
    expect(shipment.extra_cost_settled).toBe('5000.00');
    expect(again.status).toBe('skipped');
  });

  it('bekor webhookida xarajat kattaroq bo‘lsa (bekor avval yozilgan) — faqat FARQ yechiladi', async () => {
    const { svc, shipment, calls, claimSql } = buildWebhook({
      shipment: {
        elchi_status: 'cancelled',
        extra_cost_reported: '5000.00',
        extra_cost_settled: '5000.00',
      },
      orderStatus: Order_status.CANCELLED,
      terminal: {
        markReturnedByElchi: jest.fn().mockResolvedValue({ kind: 'applied' }),
      },
    });

    await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled (sent)', { extra_cost: 8000 }),
    );

    expect(calls).toEqual(['extra:3000']);
    expect(claimSql[0]).toEqual(['8000.00', 's-1', '5000.00']);
    expect(shipment.extra_cost_settled).toBe('8000.00');
  });
});

describe('[pul-1] status o‘zgarmay xarajat o‘zgardi (alohida hodisa yo‘q)', () => {
  withElchiFlags(true);

  /**
   * Elchi `cancelled` ni yangi `extra_cost` bilan qayta yuboradi (yoki
   * solishtiruv GET'i shuni ko'radi). Bekor allaqachon qo'llangan —
   * `markCancelledByElchi` hech narsa qilmaydi, faqat FARQ yechiladi.
   */
  const cancelled = (over: Record<string, unknown> = {}, claimRows = 1) =>
    buildWebhook({
      shipment: {
        elchi_status: 'cancelled',
        extra_cost_reported: '5000.00',
        extra_cost_settled: '5000.00',
        ...over,
      },
      orderStatus: Order_status.CANCELLED,
      claimRows,
      terminal: {
        markCancelledByElchi: jest
          .fn()
          .mockResolvedValue({ kind: 'skipped', reason: 'already cancelled' }),
      },
    });

  it('jami oshdi — faqat farq yechiladi', async () => {
    const { svc, shipment, calls, claimSql } = cancelled();

    const res = await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 7000 }),
    );

    expect(calls).toEqual(['extra:2000']);
    expect(claimSql[0]).toEqual(['7000.00', 's-1', '5000.00']);
    expect(shipment.extra_cost_settled).toBe('7000.00');
    expect(res.note).toMatch(/\+2000/);
    expect(
      svc.orderService.applyElchiExtraCost.mock.calls[0][0].comment,
    ).toMatch(/sotuvchi to'laydi/);
  });

  it('ayni hodisa takror kelsa — ikkinchi marta yechilmaydi', async () => {
    const { svc, calls } = cancelled();

    await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 7000 }),
    );
    await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 7000 }),
    );

    expect(calls).toEqual(['extra:2000']);
  });

  it('parallel hodisa allaqachon olgan (claim 0 qator) — yozilmaydi', async () => {
    const { svc, shipment } = cancelled({}, 0);
    // Parallel hodisa allaqachon 7000 ni yechib qo'ygan.
    svc.shipmentRepo.findOne
      .mockResolvedValueOnce(shipment)
      .mockResolvedValueOnce({ id: 's-1', extra_cost_settled: '7000.00' });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 7000 }),
    );

    expect(shipment.extra_cost_settled).toBe('7000.00');
    expect(res.note ?? '').not.toMatch(/xarajat/);
  });

  it('status o‘sha, jami KAMAYDI — avtomatik qaytarilmaydi, nomuvofiqlik', async () => {
    const { svc, shipment, calls } = cancelled();

    const res = await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 3000 }),
    );

    expect(calls).toEqual([]);
    expect(shipment.mismatch_reason).toMatch(/kamaydi/);
    expect(svc.shipmentRepo.update).toHaveBeenCalled();
    expect(res.note).toMatch(/kamaydi/);
  });

  it('eski qator (`extra_cost_settled` NULL) — avtomatik yechilmaydi', async () => {
    const { svc, calls } = cancelled({ extra_cost_settled: null });

    await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 9000 }),
    );

    expect(calls).toEqual([]);
  });

  it('boshqaruv Rizo’ga qaytarilgan — yechilmaydi', async () => {
    const { svc, calls } = buildWebhook({
      shipment: { elchi_status: 'cancelled', extra_cost_settled: '0.00' },
      orderStatus: Order_status.CANCELLED,
      controlOwner: null,
    });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 4000 }),
    );

    expect(res.status).toBe('skipped');
    expect(calls).toEqual([]);
    expect(svc.orderService.applyElchiExtraCost).not.toHaveBeenCalled();
  });

  it('yechish yiqilsa — webhook yiqilmaydi, nomuvofiqlik yoziladi', async () => {
    const { svc, shipment } = cancelled();
    svc.orderService.applyElchiExtraCost.mockRejectedValueOnce(
      new Error('kassa topilmadi'),
    );

    const res = await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 7000 }),
    );

    expect(res.status).toBe('skipped');
    expect(shipment.mismatch_reason).toMatch(/Elchi xarajati yechilmadi/);
    expect(shipment.extra_cost_settled).toBe('5000.00');
  });
});

describe('noma’lum hodisa turi — 200 bilan e’tiborsiz (Elchi tavsiyasi)', () => {
  withElchiFlags(true);

  it('`shipment.extra_cost_applied` (Elchi yubormaydi) — posilkaga ham, pulga ham tegilmaydi', async () => {
    const { svc, shipment, calls } = buildWebhook({
      shipment: {
        elchi_status: 'cancelled',
        extra_cost_reported: '5000.00',
        extra_cost_settled: '5000.00',
      },
      orderStatus: Order_status.CANCELLED,
    });

    const res = await svc.applyStatusUpdate(CONFIG, {
      event: 'shipment.extra_cost_applied',
      external_order_id: 'o-1',
      shipment_id: '9001',
      extra_cost: 9000,
    });

    expect(res.status).toBe('skipped');
    expect(res.message).toMatch(/Noma'lum hodisa turi/);
    expect(svc.shipmentRepo.findOne).not.toHaveBeenCalled();
    expect(svc.shipmentRepo.save).not.toHaveBeenCalled();
    expect(shipment.extra_cost_reported).toBe('5000.00');
    expect(calls).toEqual([]);
  });

  it('`event` yo‘q (eski Elchi) — status hodisasi deb ishlanadi', async () => {
    const { svc } = buildWebhook({
      shipment: { elchi_status: 'waiting' },
      orderStatus: Order_status.WAITING,
    });

    await svc.applyStatusUpdate(CONFIG, {
      external_order_id: 'o-1',
      shipment_id: '9001',
      status: 'cancelled',
    });

    expect(svc.orderService.markCancelledByElchi).toHaveBeenCalled();
  });
});

describe('[Elchi #893 §6.5.2] orqaga qaytarishda xarajat kamayishi — qaytarish, nomuvofiqlik emas', () => {
  withElchiFlags(true);

  const sold = (over: Record<string, unknown> = {}) => ({
    shipment: {
      elchi_status: 'sold',
      extra_cost_reported: '12000.00',
      extra_cost_settled: '12000.00',
      collected_from_customer_reported: '500000.00',
      elchi_fee_reported: '25000.00',
      ...over,
    },
    orderStatus: Order_status.SOLD,
  });
  /** Rollback hodisasi: pul maydonlari `null`, `extra_cost` qaytarishdan keyingi. */
  const rollbackBody = (to: string) =>
    status(to, {
      extra_cost: 0,
      collected_from_customer: null,
      elchi_fee: null,
      market_amount: null,
      cod_collected: 0,
    });

  it('⭐ sotuv → `waiting` (12000 → 0), GET tasdiqladi — rollback xarajatni qaytaradi, nomuvofiqlik YO‘Q', async () => {
    const { svc, shipment, calls } = buildWebhook({
      ...sold(),
      elchiNow: { status: 'waiting' },
    });

    const res = await svc.applyStatusUpdate(CONFIG, rollbackBody('waiting'));

    expect(svc.api.getShipment).toHaveBeenCalledWith('9001');
    expect(calls).toEqual(['rollback']);
    expect(shipment.extra_cost_settled).toBe('0.00');
    expect(shipment.extra_cost_reported).toBe('0.00');
    expect(shipment.mismatch_reason).toBeNull();
    expect(svc.orderService.applyElchiExtraCost).not.toHaveBeenCalled();
    // `null` — «hisoblanmagan», 0 emas: eski sotuv summalari tozalanadi.
    expect(shipment.collected_from_customer_reported).toBeNull();
    expect(shipment.elchi_fee_reported).toBeNull();
    expect(res.status).toBe('success');
  });

  it('sotuv → `cancelled` (12000 → 0), GET tasdiqladi — sotuv qaytariladi, bekor xarajatsiz, nomuvofiqlik YO‘Q', async () => {
    const ref: { qr?: any } = {};
    const markCancelledByElchi = jest.fn(
      async (_o: string, _c: string, ctx: any) => {
        // Sotuv qaytarilib, xarajatsiz bekor — «hal qilingan» 0, shu commit'da.
        await ctx.recordExtraCostSettled(ref.qr, 0);
        return { kind: 'applied', extra_cost_settled: 0 };
      },
    );
    const { svc, shipment, qr } = buildWebhook({
      ...sold(),
      elchiNow: { status: 'cancelled' },
      terminal: { markCancelledByElchi },
    });
    ref.qr = qr;

    await svc.applyStatusUpdate(CONFIG, rollbackBody('cancelled'));

    expect(markCancelledByElchi).toHaveBeenCalledWith('o-1', 'c-elchi', {
      extraCost: 0,
      reverseSale: true,
      reopenCancelled: true,
      recordExtraCostSettled: expect.any(Function),
    });
    expect(shipment.extra_cost_settled).toBe('0.00');
    expect(shipment.mismatch_reason).toBeNull();
  });

  it('solishtiruv (GET) rollback’ni ko‘rsa ham ayni natija — qayta GET yo‘q', async () => {
    const { svc, shipment, calls } = buildWebhook(sold());

    await svc.applyStatusUpdate(CONFIG, rollbackBody('waiting'), {
      confirmedByElchi: true,
    });

    expect(svc.api.getShipment).not.toHaveBeenCalled();
    expect(calls).toEqual(['rollback']);
    expect(shipment.mismatch_reason).toBeNull();
  });

  it('status o‘zgarmagan `sold`, xarajat 12000 → 5000 — nomuvofiqlik (qaytarish emas)', async () => {
    const { svc, shipment, calls } = buildWebhook({
      ...sold(),
      terminal: {
        markDeliveredByElchi: jest
          .fn()
          .mockResolvedValue({ kind: 'skipped', reason: 'already sold' }),
      },
    });

    await svc.applyStatusUpdate(CONFIG, status('sold', { extra_cost: 5000 }));

    expect(calls).toEqual([]);
    expect(shipment.extra_cost_settled).toBe('12000.00');
    expect(shipment.mismatch_reason).toMatch(/kamaydi/);
  });
});

describe('[Elchi #893] `closed` — tashqi yetkazib beruvchi posilkani qaytardi', () => {
  withElchiFlags(true);

  it.each(['cancelled', 'waiting', 'on the road'])(
    'sotuvdan OLDIN `closed` (oldingi `%s`) — yakuniy qaytish (CLOSED_AS_RETURN), nomuvofiqlik yo‘q',
    async (prev) => {
      const { svc, shipment, calls } = buildWebhook({
        shipment: { elchi_status: prev },
        orderStatus:
          prev === 'cancelled' ? Order_status.CANCELLED : Order_status.WAITING,
      });

      // GET doim yakuniy `extra_cost` ni beradi; qaytish uni bir marta yechadi.
      const res = await svc.applyStatusUpdate(
        CONFIG,
        status('closed', {
          extra_cost: 5000,
          collected_from_customer: null,
          elchi_fee: null,
        }),
        { confirmedByElchi: true },
      );

      expect(calls).toEqual(['return']);
      expect(shipment.extra_cost_settled).toBe('5000.00');
      expect(svc.orderService.markReturnedByElchi).toHaveBeenCalledWith(
        'o-1',
        'c-elchi',
        expect.objectContaining({ reverseSale: true }),
      );
      expect(shipment.mismatch_reason).toBeNull();
      expect(res.status).toBe('success');
    },
  );

  it.each(['paid', 'partly_paid'])(
    'sotuvdan keyin `closed` (oldingi `%s`) — ham nomuvofiqlik, amal yo‘q',
    async (prev) => {
      const { svc, shipment, calls } = buildWebhook({
        shipment: { elchi_status: prev },
        orderStatus: Order_status.SOLD,
      });

      await svc.applyStatusUpdate(CONFIG, status('closed'), {
        confirmedByElchi: true,
      });

      expect(calls).toEqual([]);
      expect(shipment.mismatch_reason).toMatch(/«closed»/);
    },
  );

  it('sotuvdan keyin `closed` (solishtiruv GET) — sotuv QAYTARILMAYDI, nomuvofiqlik', async () => {
    const { svc, shipment, calls } = buildWebhook({
      shipment: { elchi_status: 'sold' },
      orderStatus: Order_status.SOLD,
    });

    const res = await svc.applyStatusUpdate(
      CONFIG,
      status('closed', { collected_from_customer: null, elchi_fee: null }),
      { confirmedByElchi: true },
    );

    expect(calls).toEqual([]);
    expect(svc.orderService.markReturnedByElchi).not.toHaveBeenCalled();
    expect(svc.orderService.markCancelledByElchi).not.toHaveBeenCalled();
    expect(shipment.elchi_status).toBe('closed');
    expect(shipment.mismatch_at).toEqual(expect.any(Number));
    expect(shipment.mismatch_reason).toMatch(/«closed»/);
    // Solishtiruv buni `mismatch` deb sanaydi (xabarda «nomuvofiq»).
    expect(res.message).toMatch(/nomuvofiq/i);
  });

  it('⭐ `closed` → `waiting` (Elchi administratori qaytardi) — terminal `closed` webhookni to‘smaydi, bekordek ochiladi', async () => {
    const { svc, calls } = buildWebhook({
      shipment: { elchi_status: 'closed' },
      orderStatus: Order_status.CANCELLED,
      elchiNow: { status: 'waiting' },
    });

    const res = await svc.applyStatusUpdate(CONFIG, status('waiting'));

    expect(svc.api.getShipment).toHaveBeenCalledWith('9001');
    expect(calls).toEqual(['reopen']);
    expect(res.status).toBe('success');
  });

  it('`closed` → `waiting`, lekin Elchi’da hozir boshqa holat — qo‘llanmaydi', async () => {
    const { svc, calls } = buildWebhook({
      shipment: { elchi_status: 'closed' },
      orderStatus: Order_status.CANCELLED,
      elchiNow: { status: 'closed' },
    });

    const res = await svc.applyStatusUpdate(CONFIG, status('waiting'));

    expect(calls).toEqual([]);
    expect(res.status).toBe('skipped');
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[pul-1] solishtiruv xarajat farqini ham ko‘radi', () => {
  withElchiFlags(true);

  function buildReconcile(
    shipment: Record<string, unknown>,
    remote: Record<string, unknown>,
    orderStatus = Order_status.CANCELLED,
  ) {
    const applyCalls: any[] = [];
    const svc: any = Object.create(ElchiReconcileService.prototype);
    const qb: any = {
      innerJoin: jest.fn(() => qb),
      addSelect: jest.fn(() => qb),
      where: jest.fn(() => qb),
      andWhere: jest.fn(() => qb),
      orderBy: jest.fn(() => qb),
      limit: jest.fn(() => qb),
      getMany: jest.fn(() => Promise.resolve([shipment])),
    };
    svc.configRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'cfg',
        is_active: true,
        reconcile_enabled: true,
        elchi_courier_user_id: 'c-1',
      }),
      save: jest.fn((x: unknown) => Promise.resolve(x)),
    };
    svc.shipmentRepo = {
      createQueryBuilder: jest.fn(() => qb),
      findOne: jest.fn().mockResolvedValue(shipment),
      // Rizo bilgan qolgan qismlar (`reconcileMergedRemainders`) — bu sinovlarda yo'q.
      find: jest.fn().mockResolvedValue([]),
      update: jest.fn(() => Promise.resolve({ affected: 1 })),
    };
    svc.orderRepo = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'o-1', status: orderStatus, total_price: 1 }),
    };
    svc.userRepo = { findOne: jest.fn().mockResolvedValue({ id: 'c-1' }) };
    svc.api = {
      getShipmentsStatus: jest.fn().mockRejectedValue(new Error('batch yo‘q')),
      getShipment: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        ...remote,
      }),
    };
    svc.webhookService = {
      applyStatusUpdate: jest.fn((_c: unknown, payload: unknown) => {
        applyCalls.push(payload);
        return Promise.resolve({ status: 'success', message: 'ok' });
      }),
    };
    svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    svc.running = false;
    return { svc, qb, applyCalls };
  }
  const row = (over: Record<string, unknown> = {}) => ({
    id: 's-1',
    order_id: 'o-1',
    elchi_shipment_id: '9001',
    elchi_status: 'cancelled',
    extra_cost_reported: '5000.00',
    extra_cost_settled: '5000.00',
    ...over,
  });

  it('status teng, Elchi’da xarajat oshgan (webhook yo‘qolgan) — qo‘llanadi', async () => {
    const { svc, applyCalls } = buildReconcile(row(), {
      status: 'cancelled',
      extra_cost: 7000,
    });

    const res = await svc.reconcileBatch();

    expect(res.unchanged).toBe(0);
    expect(applyCalls[0]).toMatchObject({ extra_cost: 7000 });
  });

  it('status va xarajat teng — `unchanged`', async () => {
    const { svc, applyCalls } = buildReconcile(row(), {
      status: 'cancelled',
      extra_cost: 5000,
    });

    const res = await svc.reconcileBatch();

    expect(res.unchanged).toBe(1);
    expect(applyCalls).toHaveLength(0);
  });

  it('yozilgan-u yechilmagan farq (yechishdan oldin uzilgan) — qayta urinadi', async () => {
    const { svc, applyCalls } = buildReconcile(
      row({ extra_cost_reported: '7000.00' }),
      { status: 'cancelled', extra_cost: 7000 },
    );

    await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(1);
  });

  it('eski qator (NULL) yoki hali ochiq buyurtma — behuda qayta ishlanmaydi', async () => {
    const legacy = buildReconcile(row({ extra_cost_settled: null }), {
      status: 'cancelled',
      extra_cost: 7000,
    });
    expect((await legacy.svc.reconcileBatch()).unchanged).toBe(1);

    const open = buildReconcile(
      row({
        elchi_status: 'waiting',
        extra_cost_reported: '5000.00',
        extra_cost_settled: '0.00',
      }),
      { status: 'waiting', extra_cost: 5000 },
      Order_status.WAITING,
    );
    expect((await open.svc.reconcileBatch()).unchanged).toBe(1);
  });

  it('ochiq qatorlar so‘rovi yechilmagan xarajatli terminal qatorlarni ham oladi', async () => {
    const { svc, qb } = buildReconcile(row(), {
      status: 'cancelled',
      extra_cost: 5000,
    });

    await svc.reconcileBatch();

    const clauses = qb.andWhere.mock.calls.map((c: any[]) => String(c[0]));
    expect(
      clauses.some((c: string) =>
        /extra_cost_settled IS NOT NULL AND s\.mismatch_at IS NULL/.test(c),
      ),
    ).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[pul-1] «Elchi bizga qarz» bekor haqini ham ayiradi', () => {
  withElchiFlags(true);

  it('bekor qatorlaridagi `extra_cost` qarzdan ayiriladi', async () => {
    const svc: any = Object.create(ElchiAdminService.prototype);
    const queue: Array<Record<string, string>> = [
      { sum: '1000000' },
      { collected: '900000', fee: '30000', extra: '10000' },
      { sum: '100000' },
      { cnt: '0' },
      { extra: '20000' },
    ];
    let i = 0;
    const qbs: any[] = [];
    const makeQb = () => {
      const qb: any = {
        select: jest.fn(() => qb),
        addSelect: jest.fn(() => qb),
        where: jest.fn(() => qb),
        andWhere: jest.fn(() => qb),
        getRawOne: jest.fn(() => Promise.resolve(queue[i++] ?? {})),
      };
      qbs.push(qb);
      return qb;
    };
    svc.shipmentRepo = { createQueryBuilder: jest.fn(makeQb) };
    svc.paymentRepo = { createQueryBuilder: jest.fn(makeQb) };

    const money = await svc.sumMoney();

    expect(money.extra_cost).toBe(30000);
    // 900 000 − 30 000 tarif − (10 000 + 20 000) xarajat − 100 000 to'langan
    expect(money.debt).toBe(740000);

    const cancelQb = qbs[4];
    expect(cancelQb.where).toHaveBeenCalledWith(
      's.collected_from_customer_reported IS NULL',
    );
    expect(cancelQb.andWhere).toHaveBeenCalledWith(
      'LOWER(s.elchi_status) IN (:...cancelled)',
      { cancelled: expect.arrayContaining(['cancelled', 'cancelled (sent)']) },
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('flaglar o‘chiq (sukut, Beepost) — avvalgidek', () => {
  withElchiFlags(false);

  it('sotuv → bekor: GET yo‘q, sotuv qaytarilmaydi, xarajat uzatilmaydi', async () => {
    const { svc, shipment, calls } = buildWebhook({
      shipment: { extra_cost_settled: null },
      elchiNow: { status: 'cancelled' },
    });

    await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 5000 }),
    );

    expect(svc.api.getShipment).not.toHaveBeenCalled();
    expect(svc.orderService.markCancelledByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      { extraCost: undefined, reverseSale: false, reopenCancelled: false },
    );
    expect(calls).toEqual(['cancel']);
    expect(shipment.extra_cost_settled).toBeNull();
    // Summa avvalgidek qayd etiladi (hisob-kitob paneli uchun).
    expect(shipment.extra_cost_reported).toBe('5000.00');
  });

  it('bekor → waiting: bekor ochilmaydi (avvalgi `waiting` xaritasi)', async () => {
    const { svc, calls } = buildWebhook({
      shipment: { elchi_status: 'cancelled' },
      orderStatus: Order_status.CANCELLED,
      elchiNow: { status: 'waiting' },
    });

    await svc.applyStatusUpdate(CONFIG, status('waiting'));

    expect(svc.api.getShipment).not.toHaveBeenCalled();
    expect(svc.orderService.markCancelReopenedByElchi).not.toHaveBeenCalled();
    expect(calls).not.toContain('reopen');
  });

  it('sotuvdan keyingi `closed` — avvalgidek jim (nomuvofiqlik yo‘q)', async () => {
    const { svc, shipment, calls } = buildWebhook({
      shipment: { elchi_status: 'sold' },
      orderStatus: Order_status.SOLD,
    });

    const res = await svc.applyStatusUpdate(CONFIG, status('closed'), {
      confirmedByElchi: true,
    });

    expect(res.status).toBe('skipped');
    expect(calls).toEqual([]);
    expect(shipment.mismatch_reason).toBeNull();
  });

  it('status o‘zgarmay xarajat oshsa — faqat qayd etiladi, sotuvchidan yechilmaydi', async () => {
    const { svc, shipment, calls } = buildWebhook({
      shipment: {
        elchi_status: 'cancelled',
        extra_cost_reported: '5000.00',
        extra_cost_settled: '5000.00',
      },
      orderStatus: Order_status.CANCELLED,
      terminal: {
        markCancelledByElchi: jest
          .fn()
          .mockResolvedValue({ kind: 'skipped', reason: 'already cancelled' }),
      },
    });

    await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 9000 }),
    );

    expect(shipment.extra_cost_reported).toBe('9000.00');
    expect(calls).toEqual([]);
    expect(svc.orderService.applyElchiExtraCost).not.toHaveBeenCalled();
  });

  it('«Elchi bizga qarz» bekor haqini AYIRMAYDI — Beepost hisobi o‘zgarmagan (SF4)', async () => {
    const svc: any = Object.create(ElchiAdminService.prototype);
    const queue: Array<Record<string, string>> = [
      { sum: '1000000' },
      { collected: '900000', fee: '30000', extra: '10000' },
      { sum: '100000' },
      { cnt: '0' },
      { extra: '20000' },
    ];
    let i = 0;
    const makeQb = () => {
      const qb: any = {
        select: jest.fn(() => qb),
        addSelect: jest.fn(() => qb),
        where: jest.fn(() => qb),
        andWhere: jest.fn(() => qb),
        getRawOne: jest.fn(() => Promise.resolve(queue[i++] ?? {})),
      };
      return qb;
    };
    svc.shipmentRepo = { createQueryBuilder: jest.fn(makeQb) };
    svc.paymentRepo = { createQueryBuilder: jest.fn(makeQb) };

    const money = await svc.sumMoney();

    // Bekor qatorlari so'rovi umuman yuborilmaydi.
    expect(i).toBe(4);
    expect(money.extra_cost).toBe(10000);
    expect(money.debt).toBe(900000 - 30000 - 10000 - 100000);
  });
});

// ─────────────────────────────────────────────────────────────────────────
/**
 * KOORDINATOR REVIEW — BLOCKER: bekor/sotuv xarajati IKKI MARTA yechilmasin.
 *
 * Ilgari `extra_cost_settled` amal tugagach alohida `save` bilan yozilardi:
 *   • CRASH — xarajat yechilgan tranzaksiya commit bo'ldi, `save` dan oldin
 *     jarayon o'ldi → summa eski (0) qoldi → solishtiruv amalni qayta
 *     qo'llaydi (bekor «allaqachon» — o'tkaziladi), keyin farqni yechish
 *     `WHERE settled = 0` ni oladi va sotuvchidan YANA yechadi;
 *   • POYGA — webhook + solishtiruv eski nusxani o'qiydi, to'liq `save()`
 *     eski 0 ni qayta yozadi → yana o'sha yo'l.
 * Endi: summa pul bilan BIR tranzaksiyada (`recordExtraCostSettled`), ustun
 * `update: false` — `save()` uni hech qachon yozmaydi.
 */
describe('[blocker] xarajat ikki marta yechilmaydi — crash va poyga', () => {
  withElchiFlags(true);

  /** Bekor: birinchisi xarajatni yechadi, keyingilari «allaqachon bekor». */
  const cancelOnce = () => {
    const ref: { qr?: any; order?: any } = {};
    const fn = jest.fn(async (_o: string, _c: string, ctx: any) => {
      if (ref.order.status === Order_status.CANCELLED) {
        return { kind: 'skipped', reason: 'already cancelled' };
      }
      ref.order.status = Order_status.CANCELLED;
      await ctx.recordExtraCostSettled?.(ref.qr, 5000);
      return { kind: 'applied', extra_cost_settled: 5000 };
    });
    return { ref, fn };
  };

  it('ustun `update: false` — `save()`/`update()` uni yozmaydi', () => {
    const col = getMetadataArgsStorage().columns.find(
      (c) =>
        c.target === ElchiShipmentEntity &&
        c.propertyName === 'extra_cost_settled',
    );
    expect(col?.options.update).toBe(false);
  });

  it('«hal qilingan» summa amal tranzaksiyasining ICHIDA yoziladi', async () => {
    const { ref, fn } = cancelOnce();
    const { svc, order, qr, db, settledWrites } = buildWebhook({
      shipment: { elchi_status: 'waiting', extra_cost_settled: '0.00' },
      orderStatus: Order_status.WAITING,
      terminal: { markCancelledByElchi: fn },
    });
    Object.assign(ref, { qr, order });

    await svc.applyStatusUpdate(
      CONFIG,
      status('cancelled', { extra_cost: 5000 }),
    );

    expect(settledWrites).toEqual([['5000.00', 's-1']]);
    expect(db.settled).toBe('5000.00');
    expect(svc.orderService.applyElchiExtraCost).not.toHaveBeenCalled();
  });

  it('⭐ CRASH: xarajat commit bo‘ldi, keyingi `save` dan oldin jarayon o‘ldi — qayta qo‘llash YECHMAYDI', async () => {
    const { ref, fn } = cancelOnce();
    const { svc, order, qr, db, calls } = buildWebhook({
      shipment: { elchi_status: 'waiting', extra_cost_settled: '0.00' },
      orderStatus: Order_status.WAITING,
      terminal: { markCancelledByElchi: fn },
    });
    Object.assign(ref, { qr, order });
    const body = status('cancelled', { extra_cost: 5000 });
    // 1-save — status va amal belgisi; 2-save (amaldan keyin) — jarayon o'ldi.
    svc.shipmentRepo.save
      .mockImplementationOnce((x: any) => Promise.resolve(x))
      .mockRejectedValueOnce(new Error('SIGKILL'));

    await expect(svc.applyStatusUpdate(CONFIG, body)).rejects.toThrow(
      'SIGKILL',
    );
    expect(db.settled).toBe('5000.00');

    // Solishtiruv belgini ko'rib amalni qayta qo'llaydi.
    const res = await svc.applyStatusUpdate(CONFIG, body, {
      confirmedByElchi: true,
      reapplyAction: 'cancel',
    });

    expect(fn).toHaveBeenCalledTimes(2);
    expect(svc.orderService.applyElchiExtraCost).not.toHaveBeenCalled();
    expect(calls.filter((c) => c.startsWith('extra:'))).toEqual([]);
    expect(db.settled).toBe('5000.00');
    expect(res.status).toBe('skipped');
  });

  it('⭐ POYGA: ikkinchi jarayon eski nusxani (settled=0) saqlasa ham — bazadagi summa saqlanadi, yechilmaydi', async () => {
    const { ref, fn } = cancelOnce();
    const { svc, shipment, order, qr, db } = buildWebhook({
      shipment: { elchi_status: 'waiting', extra_cost_settled: '0.00' },
      orderStatus: Order_status.WAITING,
      terminal: { markCancelledByElchi: fn },
    });
    Object.assign(ref, { qr, order });
    const body = status('cancelled', { extra_cost: 5000 });
    // B jarayoni A commit qilishidan OLDIN o'qigan nusxa.
    const staleB = { ...shipment };

    await svc.applyStatusUpdate(CONFIG, body); // A
    expect(db.settled).toBe('5000.00');

    svc.shipmentRepo.findOne.mockImplementationOnce(() =>
      Promise.resolve(staleB),
    );
    await svc.applyStatusUpdate(CONFIG, body, { confirmedByElchi: true }); // B

    // B ning `save()` lari eski 0 ni yozmadi (`update: false`) — farq yo'q.
    expect(svc.shipmentRepo.save).toHaveBeenCalledWith(staleB);
    expect(db.settled).toBe('5000.00');
    expect(svc.orderService.applyElchiExtraCost).not.toHaveBeenCalled();
    expect(staleB.extra_cost_settled).toBe('5000.00');
  });

  it('POYGA (farqni yechish): ikkinchisi eski summa bilan claim qilsa — shartli UPDATE rad etadi', async () => {
    const { svc, shipment, db, calls } = buildWebhook({
      shipment: {
        elchi_status: 'cancelled',
        extra_cost_reported: '5000.00',
        extra_cost_settled: '5000.00',
      },
      orderStatus: Order_status.CANCELLED,
      terminal: {
        markCancelledByElchi: jest
          .fn()
          .mockResolvedValue({ kind: 'skipped', reason: 'already cancelled' }),
      },
    });
    const staleB = { ...shipment };
    const body = status('cancelled', { extra_cost: 8000 });

    await svc.applyStatusUpdate(CONFIG, body); // A: +3000
    svc.shipmentRepo.findOne.mockImplementationOnce(() =>
      Promise.resolve(staleB),
    );
    await svc.applyStatusUpdate(CONFIG, body); // B: eski nusxa

    expect(calls.filter((c) => c.startsWith('extra:'))).toEqual(['extra:3000']);
    expect(db.settled).toBe('8000.00');
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[SF1] qayta yuborilgan hodisa — GET tasdig‘i yo‘qolmaydi', () => {
  withElchiFlags(true);

  /** 1-urinish: status va belgi yozilgan, amal deadlock bilan yiqilgan. */
  const afterDeadlock = (elchiNow: Record<string, unknown>) =>
    buildWebhook({
      shipment: { elchi_status: 'cancelled', elchi_pending_action: 'cancel' },
      orderStatus: Order_status.SOLD,
      elchiNow,
    });

  it('Elchi’da hozir ham `cancelled` — tasdiqlangan: sotuv qaytarilib bekor qilinadi', async () => {
    const { svc, calls } = afterDeadlock({ status: 'cancelled' });

    await svc.applyStatusUpdate(CONFIG, status('cancelled', { extra_cost: 0 }));

    expect(svc.api.getShipment).toHaveBeenCalledWith('9001');
    expect(svc.orderService.markCancelledByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      expect.objectContaining({ reverseSale: true }),
    );
    expect(calls).toEqual(['cancel']);
  });

  it('Elchi davom etgan (hozir `waiting`) — amal bajarilmaydi, belgi turadi', async () => {
    const { svc, shipment, calls } = afterDeadlock({ status: 'waiting' });

    const res = await svc.applyStatusUpdate(CONFIG, status('cancelled'));

    expect(res.status).toBe('skipped');
    expect(calls).toEqual([]);
    expect(shipment.elchi_pending_action).toBe('cancel');
    expect(shipment.mismatch_reason).toBeNull();
  });

  it('flag o‘chiq — qo‘shimcha GET yo‘q (Beepost avvalgidek)', async () => {
    const { svc } = afterDeadlock({ status: 'cancelled' });
    config.FEATURE_ELCHI_AUTO_REVERSAL = false;

    await svc.applyStatusUpdate(CONFIG, status('cancelled'));

    expect(svc.api.getShipment).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[SF3 + nit] OrderService: qulf ostidagi holat va zaxira faqat chegarada', () => {
  it('rollbackOrderToWaiting: qulf ostida holat kutilmagan (CANCELLED) — `OrderStatusRaceError`, hech narsa yozilmaydi', async () => {
    const svc: any = Object.create(OrderService.prototype);
    svc.assertControlAllowed = jest.fn().mockResolvedValue(undefined);
    const qr: any = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager: {
        findOne: jest
          .fn()
          .mockResolvedValue({ id: 'o-1', status: Order_status.CANCELLED }),
        save: jest.fn(),
      },
    };
    svc.dataSource = { createQueryRunner: () => qr };

    await expect(
      svc.rollbackOrderToWaiting(
        { id: 'c-elchi', role: Roles.SUPERADMIN },
        'o-1',
        {},
        {
          bypassControlGuard: true,
          expectedStatuses: [Order_status.SOLD, Order_status.PAID],
        },
      ),
    ).rejects.toBeInstanceOf(OrderStatusRaceError);
    expect(qr.manager.findOne).toHaveBeenCalledTimes(1);
    expect(qr.manager.save).not.toHaveBeenCalled();
    expect(qr.commitTransaction).not.toHaveBeenCalled();
    expect(qr.rollbackTransaction).toHaveBeenCalled();
  });

  it('sotuvni qaytarishda holat poygasi — nomuvofiqlik EMAS, tashlanadi (qayta urinadi)', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.SOLD }]);
    svc.rollbackOrderToWaiting.mockRejectedValueOnce(
      new OrderStatusRaceError('o-1', Order_status.CANCELLED),
    );

    await expect(
      svc.markCancelledByElchi('o-1', 'c-elchi', { reverseSale: true }),
    ).rejects.toBeInstanceOf(OrderStatusRaceError);
    expect(svc.cancelOrder).not.toHaveBeenCalled();
  });

  it('`catchError` o‘ragan deadlock (500) — nomuvofiqlik emas, tashlanadi', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.SOLD }]);
    svc.rollbackOrderToWaiting.mockRejectedValueOnce(
      new InternalServerErrorException('deadlock detected'),
    );

    await expect(
      svc.markCancelledByElchi('o-1', 'c-elchi', { reverseSale: true }),
    ).rejects.toThrow('deadlock');
    expect(svc.cancelOrder).not.toHaveBeenCalled();
  });

  it('rollback amalida holat poygasi — tashlanadi (nomuvofiqlik yozilmaydi)', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.SOLD }]);
    svc.rollbackOrderToWaiting.mockRejectedValueOnce(
      new OrderStatusRaceError('o-1', Order_status.CANCELLED),
    );

    await expect(
      svc.markRolledBackByElchi('o-1', 'c-elchi'),
    ).rejects.toBeInstanceOf(OrderStatusRaceError);
    expect(svc.logElchiMismatch).not.toHaveBeenCalled();
  });

  it('bekor: chegara EMAS xato (deadlock) — xarajatsiz qayta bekor YO‘Q, tashlanadi', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.WAITING }]);
    svc.cancelOrder.mockRejectedValueOnce(new Error('deadlock detected'));

    await expect(
      svc.markCancelledByElchi('o-1', 'c-elchi', { extraCost: 5000 }),
    ).rejects.toThrow('deadlock');
    expect(svc.cancelOrder).toHaveBeenCalledTimes(1);
  });

  it('sotuv: chegara EMAS xato — xarajatsiz qayta sotuv YO‘Q, tashlanadi', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.WAITING }]);
    svc.sellOrder.mockRejectedValueOnce(new Error('deadlock detected'));

    await expect(
      svc.markDeliveredByElchi('o-1', 'c-elchi', 100000, { extraCost: 5000 }),
    ).rejects.toThrow('deadlock');
    expect(svc.sellOrder).toHaveBeenCalledTimes(1);
  });

  it('sotuv: chegaradan oshdi — xarajatsiz sotiladi, «hal qilingan» shu commit’da', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.WAITING }]);
    svc.sellOrder.mockRejectedValueOnce(
      new ExtraCostLimitException('Chegaradan oshdi'),
    );
    const record = jest.fn().mockResolvedValue(undefined);

    const res = await svc.markDeliveredByElchi(
      'o-1',
      'c-elchi',
      100000,
      { extraCost: 90000 },
      { recordExtraCostSettled: record },
    );

    expect(svc.sellOrder).toHaveBeenCalledTimes(2);
    const opts = svc.sellOrder.mock.calls[1][3];
    expect(svc.sellOrder.mock.calls[1][2]).toMatchObject({ extraCost: 0 });
    await opts.inTransaction('qr');
    expect(record).toHaveBeenCalledWith('qr', 90000);
    expect(res).toMatchObject({ kind: 'mismatch', extra_cost_settled: 90000 });
  });

  it('har amal «hal qilingan» summani o‘z tranzaksiyasiga uzatadi', async () => {
    const { svc } = buildOrderSvc([{ status: Order_status.SOLD }]);
    const record = jest.fn().mockResolvedValue(undefined);

    await svc.markCancelledByElchi('o-1', 'c-elchi', {
      reverseSale: true,
      extraCost: 3000,
      recordExtraCostSettled: record,
    });

    // Sotuv qaytarildi (xarajat ham) — 0; keyin bekor xarajati — 3000.
    await svc.rollbackOrderToWaiting.mock.calls[0][3].inTransaction('qr-1');
    await svc.cancelOrder.mock.calls[0][3].inTransaction('qr-2');
    expect(record.mock.calls).toEqual([
      ['qr-1', 0],
      ['qr-2', 3000],
    ]);
  });
});
