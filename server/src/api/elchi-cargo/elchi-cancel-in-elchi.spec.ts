/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { ConflictException } from '@nestjs/common';
import { ElchiApiException } from './elchi-api.service';
import { ElchiShipmentService } from './elchi-shipment.service';
import { ElchiWebhookService } from './elchi-webhook.service';
import { ElchiConfigController } from './elchi-config.controller';

/**
 * Hisobot `rizo-elchi-oqim-tahlili-2026-12-09` — [qaytish-1].
 *
 * Holat: mijoz bekor qildi. Operator «boshqaruvni qaytarib olish»ni bosadi —
 * Elchi posilkani bekor qiladi, `control_owner` bo'shatiladi va Elchi'ning
 * `cancelled` → `cancelled (sent)` → `returned_to_market` xabarlari Rizo'da
 * `skipped` bo'ladi. Buyurtma «yo'lda» qotadi, qaytgan posilka skanerdan
 * o'tmaydi.
 *
 * Yechim: alohida «Elchi'da bekor qilish» — boshqaruv Elchi'da QOLADI va
 * qaytish xabarlari odatdagidek qo'llanadi.
 */

function buildShipmentSvc(
  over: {
    order?: Record<string, unknown> | null;
    shipment?: Record<string, unknown> | null;
    cancelImpl?: jest.Mock;
    /** Bekordan OLDIN Elchi'dagi holat (GET). */
    elchiBefore?: string | Error;
  } = {},
) {
  const svc: any = Object.create(ElchiShipmentService.prototype);
  svc.orderRepo = {
    findOne: jest.fn().mockResolvedValue(
      over.order === undefined
        ? {
            id: 'o-1',
            order_number: 501,
            control_owner: 'elchi',
            status: 'waiting',
          }
        : over.order,
    ),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  svc.shipmentRepo = {
    findOne: jest
      .fn()
      .mockResolvedValue(
        over.shipment === undefined
          ? { id: 's-1', order_id: 'o-1', elchi_shipment_id: '9001' }
          : over.shipment,
      ),
    save: jest.fn((x: unknown) => Promise.resolve(x)),
  };
  svc.api = {
    cancelShipment:
      over.cancelImpl ??
      jest.fn().mockResolvedValue({ shipment_id: '9001', status: 'cancelled' }),
    getShipment:
      over.elchiBefore instanceof Error
        ? jest.fn().mockRejectedValue(over.elchiBefore)
        : jest.fn().mockResolvedValue({
            shipment_id: '9001',
            status: over.elchiBefore ?? 'waiting',
          }),
  };
  svc.activityLog = { log: jest.fn().mockResolvedValue(undefined) };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return svc;
}

describe('[qaytish-1] Elchi’da bekor qilish — boshqaruv Elchi’da qoladi', () => {
  it('Elchi’ga bekor so‘rovi ketadi, `control_owner` TEGILMAYDI', async () => {
    const svc = buildShipmentSvc();

    const res = await svc.cancelInElchi('o-1', { id: 'u-1' });

    expect(svc.api.cancelShipment).toHaveBeenCalledWith('9001');
    expect(res).toEqual({ elchi_cancelled: true, elchi_status: 'cancelled' });
    expect(svc.orderRepo.update).not.toHaveBeenCalled();
    expect(svc.activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'elchi_cancel_requested',
        new_value: expect.objectContaining({ control_owner: 'elchi' }),
      }),
    );
  });

  it('⭐ SF7: Elchi’da `new` (hali topshirilmagan) -> bekor qilingach boshqaruv DARHOL Rizo’ga qaytadi', async () => {
    const svc = buildShipmentSvc({ elchiBefore: 'new' });

    const res = await svc.cancelInElchi('o-1', { id: 'u-1' });

    expect(svc.api.getShipment).toHaveBeenCalledWith('9001');
    expect(svc.api.cancelShipment).toHaveBeenCalledWith('9001');
    expect(res).toEqual({
      elchi_cancelled: true,
      elchi_status: 'cancelled',
      control_returned: true,
    });
    expect(svc.orderRepo.update).toHaveBeenCalledWith(
      { id: 'o-1', control_owner: 'elchi' },
      { control_owner: null },
    );
    expect(svc.activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({
        new_value: expect.objectContaining({
          control_owner: null,
          elchi_status_before: 'new',
        }),
      }),
    );
  });

  it('SF7: holatni o‘qib bo‘lmasa -> boshqaruv Elchi’da qoladi (qaytish kuzatiladi)', async () => {
    const svc = buildShipmentSvc({ elchiBefore: new Error('timeout') });

    const res = await svc.cancelInElchi('o-1', { id: 'u-1' });

    expect(res).toEqual({ elchi_cancelled: true, elchi_status: 'cancelled' });
    expect(svc.orderRepo.update).not.toHaveBeenCalled();
  });

  it('SF7: `new` bo‘lsa ham Elchi rad etsa -> boshqaruv qaytmaydi', async () => {
    const svc = buildShipmentSvc({
      elchiBefore: 'new',
      cancelImpl: jest
        .fn()
        .mockRejectedValue(
          new ElchiApiException(
            'not cancellable',
            409,
            'SHIPMENT_NOT_CANCELLABLE',
            null,
            'received',
          ),
        ),
    });

    await expect(
      svc.cancelInElchi('o-1', { id: 'u-1' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(svc.orderRepo.update).not.toHaveBeenCalled();
  });

  it('Elchi bekor qilmasa (409) -> xato aynan ko‘rsatiladi, hech narsa o‘zgarmaydi', async () => {
    const svc = buildShipmentSvc({
      cancelImpl: jest
        .fn()
        .mockRejectedValue(new Error('409 posilka allaqachon qabul qilingan')),
    });

    await expect(svc.cancelInElchi('o-1')).rejects.toThrow(
      /Elchi posilkani bekor qilmadi: 409 posilka allaqachon qabul qilingan/,
    );
    expect(svc.orderRepo.update).not.toHaveBeenCalled();
    expect(svc.activityLog.log).not.toHaveBeenCalled();
  });

  /**
   * Elchi #893 (MARKETPLACE_API §5.4): bekor qilish rad etilsa 409 `code` va
   * joriy `status` keladi. Qayta urinilmaydi — operatorga nima qilish kerakligi
   * aytiladi.
   */
  const refusal = (code: string, status: string) =>
    new ElchiApiException(
      'Elchi API xatosi (409): rad etildi',
      409,
      code,
      null,
      status,
    );

  it('409 SHIPMENT_DELIVERED -> «yetkazilgan», qayta urinilmaydi, hech narsa o‘zgarmaydi', async () => {
    const cancel = jest
      .fn()
      .mockRejectedValue(refusal('SHIPMENT_DELIVERED', 'sold'));
    const svc = buildShipmentSvc({ cancelImpl: cancel });

    const err = await svc.cancelInElchi('o-1').catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ConflictException);
    expect(err.message).toMatch(
      /yetkazilgan \(«sold»\) — bekor qilib bo'lmaydi/,
    );
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(svc.activityLog.log).not.toHaveBeenCalled();
  });

  it('409 SHIPMENT_NOT_CANCELLABLE -> «Elchi qo‘lida», operator Elchi bilan gaplashadi', async () => {
    const svc = buildShipmentSvc({
      cancelImpl: jest
        .fn()
        .mockRejectedValue(refusal('SHIPMENT_NOT_CANCELLABLE', 'received')),
    });

    await expect(svc.cancelInElchi('o-1')).rejects.toThrow(
      /«received» holatida — Elchi qo'lida.*Elchi operatori bilan bog'laning/,
    );
    expect(svc.orderRepo.update).not.toHaveBeenCalled();
  });

  it('200 idempotent (allaqachon sotuvchiga qaytgan) -> muvaffaqiyat, joriy status bilan', async () => {
    const svc = buildShipmentSvc({
      cancelImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        status: 'returned_to_market',
        idempotent: true,
      }),
    });

    const res = await svc.cancelInElchi('o-1');

    expect(res).toEqual({
      elchi_cancelled: true,
      elchi_status: 'returned_to_market',
      idempotent: true,
    });
    expect(svc.activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({
        description: expect.stringMatching(/allaqachon bekor qilingan/),
      }),
    );
  });

  it('boshqaruvni qaytarib olish ham rad etish matnini ko‘rsatadi va boshqaruvni qaytarmaydi', async () => {
    const svc = buildShipmentSvc({
      cancelImpl: jest
        .fn()
        .mockRejectedValue(refusal('SHIPMENT_NOT_CANCELLABLE', 'on the road')),
    });

    await expect(svc.reclaimControl('o-1')).rejects.toThrow(
      /«on the road» holatida — Elchi qo'lida/,
    );
    expect(svc.orderRepo.update).not.toHaveBeenCalled();
  });

  it('Elchi boshqaruvida bo‘lmagan buyurtma -> rad etiladi', async () => {
    const svc = buildShipmentSvc({
      order: { id: 'o-1', control_owner: null, status: 'waiting' },
    });
    await expect(svc.cancelInElchi('o-1')).rejects.toThrow(
      /Elchi boshqaruvida emas/,
    );
    expect(svc.api.cancelShipment).not.toHaveBeenCalled();
  });

  it('sotilgan / bekor qilingan buyurtma -> rad etiladi', async () => {
    for (const status of ['sold', 'cancelled', 'cancelled (sent)', 'closed']) {
      const svc = buildShipmentSvc({
        order: { id: 'o-1', control_owner: 'elchi', status },
      });
      await expect(svc.cancelInElchi('o-1')).rejects.toThrow(
        /bekor qilib bo'lmaydi/,
      );
      expect(svc.api.cancelShipment).not.toHaveBeenCalled();
    }
  });

  it('posilka Elchi’da hali yaratilmagan -> «boshqaruvni qaytarib olish»ga yo‘naltiradi', async () => {
    const svc = buildShipmentSvc({
      shipment: { id: 's-1', order_id: 'o-1', elchi_shipment_id: null },
    });
    await expect(svc.cancelInElchi('o-1')).rejects.toThrow(
      /Boshqaruvni qaytarib olish/,
    );
  });

  it('buyurtma topilmadi -> 404', async () => {
    const svc = buildShipmentSvc({ order: null });
    await expect(svc.cancelInElchi('o-1')).rejects.toThrow(/topilmadi/);
  });
});

// ─────────────────────────────────────────────────────────────────────────
/**
 * Asosiy farq: keyingi Elchi xabarlari. Boshqaruv Elchi'da qolgani uchun
 * `cancelled` buyurtmani bekor qiladi, `cancelled (sent)` esa uni
 * CANCELLED_SENT qiladi — posilka kelganda skanerdan o'tadi.
 */
function buildWebhook(controlOwner: string | null) {
  const shipment: any = {
    id: 's-1',
    order_id: 'o-1',
    elchi_shipment_id: '9001',
    elchi_status: 'waiting',
  };
  const svc: any = Object.create(ElchiWebhookService.prototype);
  svc.shipmentRepo = {
    findOne: jest.fn().mockResolvedValue(shipment),
    save: jest.fn((x: unknown) => Promise.resolve(x)),
  };
  svc.orderRepo = {
    findOne: jest
      .fn()
      .mockResolvedValue({ id: 'o-1', control_owner: controlOwner }),
  };
  svc.orderService = {
    markCancelledByElchi: jest.fn().mockResolvedValue({ kind: 'applied' }),
    markReturnedByElchi: jest.fn().mockResolvedValue({ kind: 'applied' }),
    markDeliveredByElchi: jest.fn(),
    markRolledBackByElchi: jest.fn(),
  };
  svc.api = { getShipment: jest.fn() };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return svc;
}

const CONFIG = { id: 'cfg', elchi_courier_user_id: 'c-elchi' };
// Haqiqiy webhook kabi — `external_order_id` bizning buyurtma UUID'si.
const ORDER_UUID = '6f1c2b4e-8a9d-4c3b-9e2f-1a2b3c4d5e6f';
const upd = (status: string) => ({
  event: 'shipment.status_changed',
  external_order_id: ORDER_UUID,
  shipment_id: '9001',
  status,
});

describe('[qaytish-1] bekordan keyingi qaytish xabarlari', () => {
  it('⭐ «Elchi’da bekor qilish»dan keyin: cancelled -> bekor, cancelled (sent) -> qaytish (skaner ochiladi)', async () => {
    const svc = buildWebhook('elchi');

    await svc.applyStatusUpdate(CONFIG, upd('cancelled'));
    await svc.applyStatusUpdate(CONFIG, upd('cancelled (sent)'));

    // Birinchi ikki argument — buyurtma va Elchi vakil-kuryeri (keyingi
    // ixtiyoriy kontekst argumenti bu testga tegishli emas).
    expect(
      svc.orderService.markCancelledByElchi.mock.calls[0].slice(0, 2),
    ).toEqual(['o-1', 'c-elchi']);
    expect(
      svc.orderService.markReturnedByElchi.mock.calls[0].slice(0, 2),
    ).toEqual(['o-1', 'c-elchi']);
  });

  it('taqqoslash: «boshqaruvni qaytarib olish»dan keyin ayni xabarlar ataylab qo‘llanmaydi', async () => {
    const svc = buildWebhook(null);

    const a = await svc.applyStatusUpdate(CONFIG, upd('cancelled'));
    const b = await svc.applyStatusUpdate(CONFIG, upd('cancelled (sent)'));

    expect(a.status).toBe('skipped');
    expect(b.status).toBe('skipped');
    expect(svc.orderService.markReturnedByElchi).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[qaytish-1] endpoint `orders/:orderId/cancel-in-elchi`', () => {
  const build = (reconcileImpl: jest.Mock) => {
    const ctrl: any = Object.create(ElchiConfigController.prototype);
    ctrl.shipmentService = {
      cancelInElchi: jest.fn().mockResolvedValue({
        elchi_cancelled: true,
        elchi_status: 'cancelled',
      }),
    };
    ctrl.reconcileService = { reconcileOne: reconcileImpl };
    return ctrl;
  };

  it('bekor qilingach holat darhol Elchi’dan o‘qiladi (webhookni kutmasdan)', async () => {
    const reconcileOne = jest
      .fn()
      .mockResolvedValue({ checked: true, outcome: 'applied' });
    const ctrl = build(reconcileOne);

    const res = await ctrl.cancelInElchi('o-1', { id: 'u-1' });

    expect(ctrl.shipmentService.cancelInElchi).toHaveBeenCalledWith('o-1', {
      id: 'u-1',
    });
    expect(reconcileOne).toHaveBeenCalledWith('o-1');
    expect(res).toMatchObject({
      elchi_cancelled: true,
      sync: { outcome: 'applied' },
    });
  });

  it('darhol o‘qish yiqilsa ham bekor qilish muvaffaqiyatli qaytadi', async () => {
    const ctrl = build(jest.fn().mockRejectedValue(new Error('timeout')));

    const res = await ctrl.cancelInElchi('o-1', { id: 'u-1' });

    expect(res).toMatchObject({ elchi_cancelled: true, sync: null });
  });
});
