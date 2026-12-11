/// <reference types="jest" />
import { createHmac } from 'crypto';
import { ElchiWebhookService } from './elchi-webhook.service';

/**
 * P4 — Elchi webhookini qabul qilish.
 *
 * Eng muhim invariantlar:
 *   - imzo XOM tana ustidan tekshiriladi, xato bo'lsa 401 va holat TEGILMAYDI;
 *   - takror himoyasi `event_id` bo'yicha (status bo'yicha EMAS — bir status
 *     qayta yuz berishi mumkin);
 *   - oldingi urinish `failed` bo'lsa QAYTA ISHLASHGA ruxsat (aks holda
 *     vaqtinchalik xato hodisani abadiy yo'q qilardi);
 *   - integratsiya o'chirilgan bo'lsa 200 qaytadi (Elchi cheksiz urinmasin),
 *     lekin buyurtma tegilmaydi.
 */
const SECRET = 'topsecret';
const sign = (body: string) =>
  createHmac('sha256', SECRET).update(body, 'utf8').digest('hex');

function buildSvc(
  over: {
    config?: unknown;
    shipment?: Record<string, unknown> | null;
    existingLog?: Record<string, unknown> | null;
    logSaveError?: unknown;
    terminal?: Record<string, jest.Mock>;
    controlOwner?: string | null;
    elchiNow?: string;
    getShipment?: jest.Mock;
  } = {},
) {
  const savedLogs: any[] = [];
  const logUpdates: any[] = [];
  const savedShipments: any[] = [];
  const svc: any = Object.create(ElchiWebhookService.prototype);

  svc.configRepo = {
    findOne: jest.fn().mockResolvedValue(
      over.config === undefined
        ? {
            id: 'cfg',
            is_active: true,
            webhook_enabled: true,
            webhook_secret: SECRET,
            webhook_secret_previous: null,
            elchi_courier_user_id: 'c-elchi',
          }
        : over.config,
    ),
  };
  svc.shipmentRepo = {
    findOne: jest
      .fn()
      .mockResolvedValue(
        over.shipment === undefined
          ? { id: 's-1', order_id: 'o-1', elchi_shipment_id: '9001' }
          : over.shipment,
      ),
    save: jest.fn((x: any) => {
      savedShipments.push({ ...x });
      return Promise.resolve(x);
    }),
  };
  // `insert` — asosiy yo'l (takror kalitda xato beradi); `save` — faqat
  // imzo xatosi / o'chirilgan holat jurnali (`writeLog`).
  const persist = (x: any) => {
    if (over.logSaveError) return Promise.reject(over.logSaveError);
    savedLogs.push({ ...x });
    return Promise.resolve(x);
  };
  svc.logRepo = {
    create: jest.fn((x: unknown) => ({ ...(x as object) })),
    save: jest.fn(persist),
    insert: jest.fn(persist),
    findOne: jest.fn().mockResolvedValue(over.existingLog ?? null),
    update: jest.fn((where: any, patch: any) => {
      logUpdates.push({ where, patch });
      return Promise.resolve({ affected: 1 });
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
  svc.orderRepo = {
    findOne: jest
      .fn()
      .mockResolvedValue({
        id: 'o-1',
        control_owner: 'controlOwner' in over ? over.controlOwner : 'elchi',
      }),
  };
  svc.api = {
    getShipment:
      over.getShipment ??
      jest.fn().mockResolvedValue({ status: over.elchiNow ?? 'waiting' }),
  };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };

  return { svc, savedLogs, logUpdates, savedShipments };
}

const payload = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    event: 'shipment.status_changed',
    event_id: 'ev-1',
    external_order_id: 'o-1',
    shipment_id: '9001',
    status: 'sold',
    cod_collected: 240000,
    ...over,
  });

describe('ElchiWebhookService — imzo', () => {
  it('imzo xato -> 401 va buyurtma TEGILMAYDI', async () => {
    const { svc, savedLogs } = buildSvc();
    const body = payload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: 'deadbeef',
    });

    expect(res.http_status).toBe(401);
    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
    expect(savedLogs[0]).toMatchObject({
      status: 'invalid_signature',
      signature_valid: false,
    });
  });

  // ⚠️ Audit integrations-5: imzosiz so'rovning to'liq tanasi (5 MB gacha)
  // saqlanardi — diskni to'ldirish yo'li.
  it("imzosi xato so'rovning faqat qisqa parchasi saqlanadi", async () => {
    const { svc, savedLogs } = buildSvc();
    const body = payload({ junk: 'x'.repeat(50_000) });
    await svc.process({ rawBody: body, signatureHeader: 'deadbeef' });
    const stored = JSON.stringify(savedLogs[0].raw_payload);
    expect(stored.length).toBeLessThan(3_000);
    expect(savedLogs[0].raw_payload).toMatchObject({
      _truncated: true,
      size: body.length,
    });
  });

  it("sozlama yo'q -> 200, hech narsa qilinmaydi", async () => {
    const { svc } = buildSvc({ config: null });
    const res = await svc.process({ rawBody: payload(), signatureHeader: 'x' });
    expect(res.http_status).toBe(200);
    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
  });

  // Elchi 2xx bo'lmasa cheksiz qayta yuboradi — o'chirilgan holatda 200 berish
  // ATAYLAB, lekin buyurtma tegilmaydi.
  it("integratsiya o'chirilgan -> 200 (skipped), buyurtma tegilmaydi", async () => {
    const { svc, savedLogs } = buildSvc({
      config: {
        id: 'cfg',
        is_active: false,
        webhook_enabled: true,
        webhook_secret: SECRET,
        elchi_courier_user_id: 'c-elchi',
      },
    });
    const body = payload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    expect(savedLogs[0].status).toBe('skipped');
    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
  });
});

describe('ElchiWebhookService — takror himoyasi', () => {
  const uniqueViolation = { code: '23505' };

  it('ayni event_id ikkinchi marta -> TAKROR (200, amal bajarilmaydi)', async () => {
    const { svc } = buildSvc({
      logSaveError: uniqueViolation,
      existingLog: { event_id: 'ev-1', status: 'success' },
    });
    const body = payload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.message).toMatch(/Takror/);
    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
  });

  // MUHIM: vaqtinchalik xato hodisani ABADIY yo'q qilmasligi kerak.
  it("oldingi urinish 'failed' bo'lsa -> QAYTA ishlanadi", async () => {
    const { svc } = buildSvc({
      logSaveError: uniqueViolation,
      existingLog: { event_id: 'ev-1', status: 'failed' },
    });
    const body = payload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledTimes(1);
  });

  /**
   * ⚠️ 2026-12-03 audit (integrations-6): asosiy yozuv `save()` bilan
   * qilinardi — u PK bo'yicha UPDATE qiladi va takror kalitda xato
   * BERMASDI, ya'ni bu himoya umuman ishlamasdi.
   */
  it('asosiy jurnal yozuvi insert() bilan — takror kalitda xato chiqadi', async () => {
    const { svc } = buildSvc();
    const body = payload();
    await svc.process({ rawBody: body, signatureHeader: sign(body) });
    expect(svc.logRepo.insert).toHaveBeenCalledTimes(1);
    expect(svc.logRepo.insert.mock.calls[0][0]).toMatchObject({
      event_id: 'ev-1',
      signature_valid: true,
    });
  });

  /**
   * ⚠️ Imzosi XATO soxta so'rov haqiqiy hodisa id'sini oldindan egallab
   * qo'ysa, haqiqiy hodisa "takror" deb tashlab yuborilmasligi kerak.
   */
  it("imzosi xato oldingi qator haqiqiy hodisani to'smaydi", async () => {
    const { svc, logUpdates } = buildSvc({
      logSaveError: uniqueViolation,
      existingLog: {
        event_id: 'ev-1',
        status: 'invalid_signature',
        signature_valid: false,
      },
    });
    const body = payload();
    const res = await svc.process({ rawBody: body, signatureHeader: sign(body) });
    expect(res.http_status).toBe(200);
    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledTimes(1);
    // Soxta qator haqiqiy ma'lumot bilan almashtiriladi.
    expect(logUpdates[0].patch).toMatchObject({ signature_valid: true });
  });

  it("event_id yo'q -> xom tana hashidan zaxira kalit yasaydi", async () => {
    const { svc, savedLogs } = buildSvc();
    const body = payload({ event_id: undefined });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(savedLogs[0].event_id).toMatch(/^syn_[0-9a-f]{48}$/);
    expect(savedLogs[0].synthesized_key).toBe(true);
    expect(svc.logger.warn).toHaveBeenCalled();
  });
});

describe('ElchiWebhookService — statusni qo‘llash', () => {
  it('sold -> sotuv oqimi + narx/xarajat uzatiladi', async () => {
    const { svc, savedShipments, logUpdates } = buildSvc();
    const body = payload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    /**
     * 4-argument — Elchi tomonidagi YAKUNIY narx va qo'shimcha xarajat.
     * Ular berilsa PCS sotishdan oldin o'z narxini tenglashtiradi va
     * xarajatni marketdan yechadi; aks holda eski narx bo'yicha xato summa
     * yozilardi. Bu payloadda ular yo'q, shuning uchun `undefined`.
     */
    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      /**
       * 3-argument — faqat sotuv IZOHI uchun mijozdan yig'ilgan summa
       * (`collected_from_customer`). Bu payloadda u yo'q -> `undefined`.
       * `cod_collected` (240000, marketga to'langan) bu yerga BERILMAYDI —
       * ilgari berilardi va izohda «yig'ilgan: 0» chiqardi.
       */
      undefined,
      { totalPrice: undefined, extraCost: undefined },
      // Oddiy oldinga oqim — Elchi qarorini o'zgartirmagan (holat-3 emas).
      expect.objectContaining({ reverseSale: false, reopenCancelled: false }),
    );
    // `cod_collected` — Elchi marketga to'lab bergan qism; faqat qayd etamiz.
    expect(savedShipments[0].cod_collected_reported).toBe('240000.00');
    expect(savedShipments[0].elchi_status).toBe('sold');
    expect(logUpdates[0].patch.status).toBe('success');
  });

  it('cancelled -> bekor qilish oqimi', async () => {
    const { svc } = buildSvc();
    const body = payload({ status: 'cancelled' });
    await svc.process({ rawBody: body, signatureHeader: sign(body) });
    expect(svc.orderService.markCancelledByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      expect.objectContaining({ reverseSale: false, reopenCancelled: false }),
    );
  });

  it('returned_to_market -> qaytarish oqimi (CLOSED EMAS)', async () => {
    const { svc } = buildSvc();
    const body = payload({ status: 'returned_to_market' });
    await svc.process({ rawBody: body, signatureHeader: sign(body) });
    expect(svc.orderService.markReturnedByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      expect.objectContaining({ reverseSale: false, reopenCancelled: false }),
    );
  });

  // Oraliq status buyurtma holatiga TEGMAYDI — faqat posilkada qayd etiladi.
  it('oraliq status -> terminal amal chaqirilmaydi', async () => {
    const { svc, savedShipments } = buildSvc();
    const body = payload({ status: 'on the road' });

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.message).toMatch(/Oraliq status/);
    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
    expect(savedShipments[0].elchi_status).toBe('on the road');
  });

  it("`closed` sotuvdan keyin -> e'tiborga olinmaydi", async () => {
    const { svc, logUpdates } = buildSvc({
      shipment: {
        id: 's-1',
        order_id: 'o-1',
        elchi_shipment_id: '9001',
        elchi_status: 'paid',
      },
    });
    const body = payload({ status: 'closed' });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
    expect(svc.orderService.markReturnedByElchi).not.toHaveBeenCalled();
    expect(logUpdates[0].patch.status).toBe('skipped');
  });

  it('`closed` bekor qilingandan keyin -> QAYTISH (markReturnedByElchi)', async () => {
    const { svc } = buildSvc({
      shipment: {
        id: 's-1',
        order_id: 'o-1',
        elchi_shipment_id: '9001',
        elchi_status: 'cancelled',
      },
    });
    const body = payload({ status: 'closed' });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.orderService.markReturnedByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      expect.objectContaining({ reverseSale: false, reopenCancelled: false }),
    );
  });

  it('posilka topilmadi -> skipped (xato emas)', async () => {
    const { svc, logUpdates } = buildSvc({ shipment: null });
    const body = payload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    expect(logUpdates[0].patch.status).toBe('skipped');
  });

  it("Elchi id'si bog'lanmagan posilka -> BACKFILL qilinadi", async () => {
    const { svc, savedShipments } = buildSvc({
      shipment: { id: 's-1', order_id: 'o-1', elchi_shipment_id: null },
    });
    const body = payload();

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(savedShipments[0].elchi_shipment_id).toBe('9001');
  });

  it('NOMUVOFIQLIK -> posilkaga belgilanadi (admin paneli topadi)', async () => {
    const { svc, savedShipments } = buildSvc({
      terminal: {
        markDeliveredByElchi: jest.fn().mockResolvedValue({
          kind: 'mismatch',
          reason: 'bizda bekor qilingan',
        }),
      },
    });
    const body = payload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    const last = savedShipments[savedShipments.length - 1];
    expect(last.mismatch_at).toBeGreaterThan(0);
    expect(last.mismatch_reason).toMatch(/bekor qilingan/);
  });

  it('vakil-kuryer biriktirilmagan -> failed (terminal amal bajarilmaydi)', async () => {
    const { svc, logUpdates } = buildSvc({
      config: {
        id: 'cfg',
        is_active: true,
        webhook_enabled: true,
        webhook_secret: SECRET,
        elchi_courier_user_id: null,
      },
    });
    const body = payload();

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
    expect(logUpdates[0].patch.status).toBe('failed');
  });

  // Elchi outboxi 2xx bo'lmasa qayta yuboradi — vaqtinchalik xatoda 500 TO'G'RI.
  it('terminal amal xato tashlasa -> 500 va jurnal `failed`', async () => {
    const { svc, logUpdates } = buildSvc({
      terminal: {
        markDeliveredByElchi: jest
          .fn()
          .mockRejectedValue(new Error('DB timeout')),
      },
    });
    const body = payload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(500);
    expect(logUpdates[0].patch.status).toBe('failed');
    expect(logUpdates[0].patch.error_message).toMatch(/DB timeout/);
  });
});

/**
 * SINOV WEBHOOKI (`webhook.test`).
 *
 * Elchi adminidagi "sinov yuborish" tugmasi shu hodisani yuboradi — zanjirni
 * tekshirish uchun: manzil yetib boradimi, imzo mos keladimi. Buyurtma bilan
 * aloqasi yo'q.
 *
 * Ilgari bunday hodisa "posilka topilmadi" deb yopilardi va operator sinov
 * O'TDIMI yoki imzo xatoligi bordimi — ajrata olmasdi.
 */
describe('ElchiWebhookService — sinov webhooki', () => {
  const testPayload = (over: Record<string, unknown> = {}) =>
    JSON.stringify({
      event: 'webhook.test',
      event_id: 'test-ev-1',
      test: true,
      partner_id: '7',
      occurred_at: '2026-09-12T06:00:00.000Z',
      ...over,
    });

  it("TC1: ANIQ javob qaytaradi ('posilka topilmadi' EMAS)", async () => {
    const { svc } = buildSvc();
    const body = testPayload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    expect(res.message).toMatch(/Sinov webhooki qabul qilindi/);
    expect(res.message).not.toMatch(/topilmadi/);
  });

  it('TC2: buyurtmaga TEGMAYDI', async () => {
    const { svc } = buildSvc();
    const body = testPayload();

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
    expect(svc.orderService.markCancelledByElchi).not.toHaveBeenCalled();
  });

  it('TC3: jurnalga muvaffaqiyat sifatida yoziladi', async () => {
    const { svc, savedLogs } = buildSvc();
    const body = testPayload();

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(savedLogs[0].event_type).toBe('webhook.test');
    expect(savedLogs[0].signature_valid).toBe(true);
    expect(savedLogs[0].status).toBe('success');
  });

  it('TC4: IMZOSI XATO sinov ham RAD ETILADI', async () => {
    // ⭐ Sinov shoxchasi imzo tekshiruvidan KEYIN turishi shart — aks holda
    // imzosiz so'rov ham o'zini "sinov" deb tanitib javob olardi.
    const { svc } = buildSvc();
    const body = testPayload();

    const res = await svc.process({
      rawBody: body,
      signatureHeader: 'a'.repeat(64),
    });

    expect(res.http_status).toBe(401);
    expect(res.message).not.toMatch(/Sinov webhooki qabul qilindi/);
  });
});

/**
 * ROLLBACK — QABUL MEZONI №5.
 *
 * Elchi sotilgan buyurtmani `waiting`ga qaytarsa, ilgari webhook kelardi,
 * jurnalga "success" yozilardi va SHU YERDA TO'XTARDI: buyurtma holatiga
 * tegilmasdi, `mismatch_at` ham qo'yilmasdi. PCS'da SOLD qolardi, pul
 * kassada qolardi, Elchi'da esa WAITING.
 */
describe('⭐ Elchi ROLLBACK webhooki (mezon №5)', () => {
  const waitingBody = () => payload({ status: 'waiting' });

  it('`waiting` kelganda rollback metodi CHAQIRILADI', async () => {
    const spy = jest.fn().mockResolvedValue({ kind: 'applied' });
    const { svc } = buildSvc({ terminal: { markRolledBackByElchi: spy } });
    const body = waitingBody();

    const res: any = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(res.http_status).toBe(200);
    // Sotuv oqimi CHAQIRILMAYDI — aks holda pul ikki marta harakat qilardi.
    expect(svc.orderService.markDeliveredByElchi).not.toHaveBeenCalled();
  });

  it('⭐ ODDIY OQIM buzilmaydi — `skipped` javobi xato EMAS', async () => {
    /**
     * `waiting` oldinga yo'nalishda ham keladi (kuryer pochtani qabul
     * qildi). Bunda `markRolledBackByElchi` `skipped` qaytaradi va bu
     * NORMAL: webhook 200 bo'lishi kerak, aks holda Elchi tomonida
     * qayta urinish tsikli boshlanardi.
     */
    const { svc, savedShipments } = buildSvc({
      terminal: {
        markRolledBackByElchi: jest.fn().mockResolvedValue({
          kind: 'skipped',
          reason: 'oldinga oqim (waiting)',
        }),
      },
    });
    const body = waitingBody();

    const res: any = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    // Nomuvofiqlik YOZILMAYDI — bu xato emas, oddiy oqim.
    expect(savedShipments.find((x: any) => x.mismatch_at)).toBeUndefined();
  });

  it('⭐ rollback yiqilsa NOMUVOFIQLIK yoziladi, jim qolmaydi', async () => {
    const { svc, savedShipments } = buildSvc({
      terminal: {
        markRolledBackByElchi: jest.fn().mockResolvedValue({
          kind: 'mismatch',
          reason: "Elchi rollback qo'llanmadi: kassa yopiq",
        }),
      },
    });
    const body = waitingBody();

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    const flagged = savedShipments.find((x: any) => x.mismatch_at);
    expect(flagged).toBeDefined();
    expect(String(flagged?.mismatch_reason)).toMatch(/rollback/i);
  });
});

/**
 * TARTIB VA BOSHQARUV HIMOYALARI (2026-12-08).
 *
 * Elchi webhooklari tartibni kafolatlamaydi va rollback alohida belgisiz
 * `waiting` bilan keladi. Kechikkan `waiting` sotilgan buyurtmani kassadan
 * qaytarib yubormasligi, boshqaruvi Rizo'ga qaytarilgan buyurtmani esa
 * Elchi'ning bekor xabari bekor qilmasligi kerak.
 */
describe('ElchiWebhookService — eskirgan hodisa va rollback tasdig‘i', () => {
  const T_SOLD = Date.parse('2026-12-08T10:00:00.000Z');
  const soldShipment = (over: Record<string, unknown> = {}) => ({
    id: 's-1',
    order_id: 'o-1',
    elchi_shipment_id: '9001',
    elchi_status: 'sold',
    elchi_status_changed_at: T_SOLD,
    ...over,
  });

  it('sotuvdan ESKI `waiting` kechikib keldi -> qo‘llanmaydi, posilka tegilmaydi', async () => {
    const { svc, logUpdates, savedShipments } = buildSvc({
      shipment: soldShipment(),
    });
    const body = payload({
      status: 'waiting',
      occurred_at: '2026-12-08T09:55:00.000Z',
    });

    const res = await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(res.http_status).toBe(200);
    expect(svc.orderService.markRolledBackByElchi).not.toHaveBeenCalled();
    expect(savedShipments).toHaveLength(0);
    expect(logUpdates[0].patch.status).toBe('skipped');
    expect(logUpdates[0].patch.error_message).toMatch(/occurred_at/);
  });

  it('sotuvdan KEYINGI `waiting` + Elchi ham `waiting` -> rollback qo‘llanadi', async () => {
    const { svc } = buildSvc({ shipment: soldShipment(), elchiNow: 'waiting' });
    const body = payload({
      status: 'waiting',
      occurred_at: '2026-12-08T10:30:00.000Z',
    });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.api.getShipment).toHaveBeenCalledWith('9001');
    expect(svc.orderService.markRolledBackByElchi).toHaveBeenCalledWith(
      'o-1',
      'c-elchi',
      expect.anything(),
    );
  });

  it('`waiting` sotuvdan keyin, lekin Elchi’da hozir `sold` -> rollback YO‘Q', async () => {
    const { svc, logUpdates, savedShipments } = buildSvc({
      shipment: soldShipment(),
      elchiNow: 'sold',
    });
    // occurred_at yo'q — eskirganlik tekshiruvi ishlamaydi, tasdiq ushlaydi.
    const body = payload({ status: 'waiting' });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.orderService.markRolledBackByElchi).not.toHaveBeenCalled();
    expect(savedShipments).toHaveLength(0);
    expect(logUpdates[0].patch.status).toBe('skipped');
  });

  it('tasdiq so‘rovi xato bersa -> 500 (Elchi qayta yuboradi), rollback YO‘Q', async () => {
    const { svc, logUpdates } = buildSvc({
      shipment: soldShipment(),
      getShipment: jest.fn().mockRejectedValue(new Error('timeout')),
    });
    const body = payload({ status: 'waiting' });

    const res = await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(res.http_status).toBe(500);
    expect(svc.orderService.markRolledBackByElchi).not.toHaveBeenCalled();
    expect(logUpdates[0].patch.status).toBe('failed');
  });

  it('oddiy oldinga `waiting` (on the road dan) -> Elchi’dan so‘ralmaydi', async () => {
    const { svc } = buildSvc({
      shipment: soldShipment({ elchi_status: 'on the road' }),
    });
    const body = payload({ status: 'waiting' });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.api.getShipment).not.toHaveBeenCalled();
  });

  it('reconcile (confirmedByElchi) -> rollback qayta so‘ralmaydi', async () => {
    const { svc } = buildSvc({ shipment: soldShipment() });

    await svc.applyStatusUpdate(
      { elchi_courier_user_id: 'c-elchi' },
      {
        event: 'shipment.status_changed',
        external_order_id: 'o-1',
        shipment_id: '9001',
        status: 'waiting',
      },
      { confirmedByElchi: true },
    );

    expect(svc.api.getShipment).not.toHaveBeenCalled();
    expect(svc.orderService.markRolledBackByElchi).toHaveBeenCalled();
  });
});

describe('ElchiWebhookService — boshqaruv Rizo’ga qaytarilgan', () => {
  it('reclaim qilingan buyurtmaga Elchi `cancelled` -> buyurtma BEKOR QILINMAYDI', async () => {
    const { svc, logUpdates, savedShipments } = buildSvc({
      shipment: {
        id: 's-1',
        order_id: 'o-1',
        elchi_shipment_id: '9001',
        elchi_status: 'on the road',
      },
      controlOwner: null,
    });
    const body = payload({ status: 'cancelled' });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.orderService.markCancelledByElchi).not.toHaveBeenCalled();
    expect(logUpdates[0].patch.status).toBe('skipped');
    // Posilkada Elchi holati baribir qayd etiladi (ma'lumot uchun).
    expect(savedShipments[0].elchi_status).toBe('cancelled');
  });

  it('Elchi id’si webhook orqali endi bog‘lanmoqda (backfill) -> amal QO‘LLANADI', async () => {
    const { svc } = buildSvc({
      shipment: { id: 's-1', order_id: 'o-1', elchi_shipment_id: null },
      controlOwner: null,
    });
    const body = payload({ status: 'sold' });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalled();
  });

  it('Elchi boshqaruvidagi buyurtma -> odatdagidek qo‘llanadi', async () => {
    const { svc } = buildSvc({ controlOwner: 'elchi' });
    const body = payload({ status: 'cancelled' });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.orderService.markCancelledByElchi).toHaveBeenCalled();
  });
});
