/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { createHmac } from 'crypto';
import { ElchiWebhookService } from './elchi-webhook.service';
import { ElchiReconcileService } from './elchi-reconcile.service';
import { ElchiAdminService } from './elchi-admin.service';
import {
  elchiExpectedTariff,
  elchiMoneyIssue,
  elchiSaleMoneyRecheckNeeded,
} from './utils/elchi-money-check';

/**
 * Hisobot `rizo-elchi-oqim-tahlili-2026-12-09`:
 *   [pul-2] — tarif/narx tekshiruvi webhook yo'lida umuman ishlamasdi va
 *     `total − to_be_paid` tarifdan arzon / onlayn sotuvda soxta farq berardi;
 *   [pul-8] — qo'lda va avtomatik to'lov yozuvi ikki marta sanalishi mumkin.
 */

const ORDER_ID = '11111111-2222-4333-8444-555555555555';

// ─────────────────────────────────────────────────────────────────────────
describe('[pul-2] elchiMoneyIssue — umumiy qoida', () => {
  const base = {
    orderNumber: 7,
    bookedPrice: 500000,
    sentPrice: 500000,
    remoteTotal: 500000,
    expectedTariff: 25000,
  };

  it('`elchi_fee` bizdagi tarifga teng -> nomuvofiqlik yo‘q', () => {
    expect(elchiMoneyIssue({ ...base, elchiFee: 25000 })).toBeNull();
  });

  it('Elchi tarifni 25 000 dan 27 000 ga oshirgan -> TUTILADI', () => {
    const issue = elchiMoneyIssue({ ...base, elchiFee: 27000 });
    expect(issue).toMatch(/tarif farqi/);
    expect(issue).toContain('27000');
    expect(issue).toContain('25000');
    expect(issue).toContain('2000');
  });

  it('⭐ tarifdan arzon sotuv: `to_be_paid=0`, lekin `elchi_fee` to‘g‘ri -> SOXTA farq YO‘Q', () => {
    // Ilgari: kept = 20000 − 0 = 20000 ≠ 25000 -> soxta «tarif farqi».
    expect(
      elchiMoneyIssue({
        ...base,
        bookedPrice: 20000,
        remoteTotal: 20000,
        remoteOwed: 0,
        elchiFee: 25000,
      }),
    ).toBeNull();
  });

  it('`elchi_fee` kelmasa — eski zaxira `narx − to_be_paid`', () => {
    expect(elchiMoneyIssue({ ...base, remoteOwed: 475000 })).toBeNull();
    expect(elchiMoneyIssue({ ...base, remoteOwed: 470000 })).toMatch(
      /tarif farqi/,
    );
  });

  it('narx farqi tarifdan oldin tekshiriladi', () => {
    expect(
      elchiMoneyIssue({ ...base, remoteTotal: 450000, elchiFee: 25000 }),
    ).toMatch(/narx farqi/);
  });

  it('bizdagi tarif noma’lum -> tarif tekshirilmaydi (soxta ogohlantirish yo‘q)', () => {
    expect(
      elchiMoneyIssue({ ...base, expectedTariff: null, elchiFee: 99999 }),
    ).toBeNull();
  });

  it('bizdagi tarif: sotuvda yozilgan `courier_tariff`, bo‘lmasa vakil-kuryer tarifi', () => {
    const courier = { tariff_home: 25000, tariff_center: 15000 };
    expect(
      elchiExpectedTariff(
        { courier_tariff: 22000, where_deliver: 'address' },
        courier,
      ),
    ).toBe(22000);
    expect(
      elchiExpectedTariff(
        { courier_tariff: null, where_deliver: 'center' },
        courier,
      ),
    ).toBe(15000);
    expect(
      elchiExpectedTariff(
        { courier_tariff: null, where_deliver: 'address' },
        courier,
      ),
    ).toBe(25000);
    expect(elchiExpectedTariff({ courier_tariff: null }, null)).toBeNull();
  });

  /**
   * Tashqi yetkazib beruvchi yo'li (Elchi #893): sotuv kassa yozuvlarisiz
   * keladi — `collected_from_customer` va `elchi_fee` ANIQ `null`. Bu «0
   * yig'ildi» ham, orqaga qaytarish ham EMAS: sotuv qo'llanadi, operator
   * pulni qo'lda tekshiradi.
   */
  it('⭐ sotuvda pul maydonlari aniq `null` -> «pul ma’lumoti yo’q» (tarif noma’lum bo‘lsa ham)', () => {
    const issue = elchiMoneyIssue({
      ...base,
      expectedTariff: null,
      collectedFromCustomer: null,
      elchiFee: null,
    });
    expect(issue).toMatch(/pul ma'lumoti yo'q/);
    expect(issue).toMatch(/qo'lda tekshiring/);
  });

  it('maydonlar umuman yuborilmagan (eski Elchi) -> «pul yo‘q» deyilmaydi', () => {
    expect(elchiMoneyIssue({ ...base })).toBeNull();
    expect(
      elchiMoneyIssue({ ...base, collectedFromCustomer: null }),
    ).toBeNull();
  });

  it('narx farqi ham bo‘lsa — ikkalasi bitta sababda', () => {
    const issue = elchiMoneyIssue({
      ...base,
      remoteTotal: 450000,
      collectedFromCustomer: null,
      elchiFee: null,
    });
    expect(issue).toMatch(/^narx farqi.*; pul ma'lumoti yo'q/);
  });
});

// ─────────────────────────────────────────────────────────────────────────
const SECRET = 'topsecret';
const sign = (body: string) =>
  createHmac('sha256', SECRET).update(body, 'utf8').digest('hex');

function buildWebhook(over: {
  order?: Record<string, unknown> | null;
  shipment?: Record<string, unknown>;
  courier?: Record<string, unknown> | null;
}) {
  const svc: any = Object.create(ElchiWebhookService.prototype);
  const shipment = {
    id: 's-1',
    order_id: ORDER_ID,
    elchi_shipment_id: '9001',
    elchi_status: 'on the road',
    cod_amount_sent: '500000.00',
    mismatch_reason: null,
    ...over.shipment,
  };
  const logUpdates: any[] = [];
  svc.configRepo = {
    findOne: jest.fn().mockResolvedValue({
      id: 'cfg',
      is_active: true,
      webhook_enabled: true,
      webhook_secret: SECRET,
      webhook_secret_previous: null,
      elchi_courier_user_id: 'c-elchi',
    }),
  };
  svc.shipmentRepo = {
    findOne: jest.fn().mockResolvedValue(shipment),
    save: jest.fn((x: unknown) => Promise.resolve(x)),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  svc.logRepo = {
    create: jest.fn((x: unknown) => ({ ...(x as object) })),
    save: jest.fn((x: unknown) => Promise.resolve(x)),
    insert: jest.fn((x: unknown) => Promise.resolve(x)),
    findOne: jest.fn().mockResolvedValue(null),
    update: jest.fn((where: unknown, patch: unknown) => {
      logUpdates.push(patch);
      return Promise.resolve({ affected: 1 });
    }),
  };
  const order =
    over.order === undefined
      ? {
          id: ORDER_ID,
          order_number: 7,
          total_price: 500000,
          where_deliver: 'address',
          courier_tariff: 25000,
          status: 'sold',
          control_owner: 'elchi',
        }
      : over.order;
  svc.orderRepo = { findOne: jest.fn().mockResolvedValue(order) };
  svc.userRepo = {
    findOne: jest
      .fn()
      .mockResolvedValue(
        over.courier === undefined
          ? { id: 'c-elchi', tariff_home: 25000, tariff_center: 15000 }
          : over.courier,
      ),
  };
  svc.orderService = {
    markDeliveredByElchi: jest.fn().mockResolvedValue({ kind: 'applied' }),
    markCancelledByElchi: jest.fn().mockResolvedValue({ kind: 'applied' }),
    markReturnedByElchi: jest.fn().mockResolvedValue({ kind: 'applied' }),
    markRolledBackByElchi: jest.fn().mockResolvedValue({ kind: 'applied' }),
  };
  svc.api = { getShipment: jest.fn() };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { svc, shipment, logUpdates };
}

const soldBody = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    event: 'shipment.status_changed',
    event_id: 'ev-1',
    external_order_id: ORDER_ID,
    shipment_id: '9001',
    status: 'sold',
    total_price: 500000,
    elchi_fee: 25000,
    collected_from_customer: 500000,
    ...over,
  });

describe('[pul-2] webhook yo‘lida ham narx/tarif tekshiriladi', () => {
  it('⭐ `sold` webhooki, Elchi tarifi 27 000, bizda 25 000 -> `mismatch_at` qo‘yiladi', async () => {
    const { svc, logUpdates } = buildWebhook({});
    const body = soldBody({ elchi_fee: 27000 });

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    expect(svc.shipmentRepo.update).toHaveBeenCalledWith(
      { id: 's-1' },
      expect.objectContaining({
        mismatch_at: expect.any(Number),
        mismatch_reason: expect.stringMatching(/tarif farqi/),
      }),
    );
    // Jurnal ham sababni ko'rsatadi.
    expect(logUpdates[0].error_message).toMatch(/pul: tarif farqi/);
  });

  it('hammasi mos -> nomuvofiqlik yozilmaydi', async () => {
    const { svc } = buildWebhook({});
    const body = soldBody();

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.shipmentRepo.update).not.toHaveBeenCalled();
  });

  it('⭐ `sold` webhooki pulsiz (`null`) -> sotuv qo‘llanadi, pul 0 deb yozilmaydi, nomuvofiqlik', async () => {
    const { svc, shipment, logUpdates } = buildWebhook({});
    const body = soldBody({ collected_from_customer: null, elchi_fee: null });

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    expect(svc.orderService.markDeliveredByElchi).toHaveBeenCalled();
    const saved = shipment as Record<string, unknown>;
    expect(saved.collected_from_customer_reported).toBeNull();
    expect(saved.elchi_fee_reported).toBeNull();
    expect(svc.shipmentRepo.update).toHaveBeenCalledWith(
      { id: 's-1' },
      expect.objectContaining({
        mismatch_reason: expect.stringMatching(/pul ma'lumoti yo'q/),
      }),
    );
    expect(logUpdates[0].error_message).toMatch(/pul: pul ma'lumoti yo'q/);
  });

  it('`sold` webhooki pul maydonlarisiz (`null`) -> «pul ma’lumoti yo’q» nomuvofiqligi', async () => {
    const { svc } = buildWebhook({});

    const issue = await svc.verifySaleMoney(
      { elchi_courier_user_id: 'c-elchi' },
      {
        status: 'sold',
        external_order_id: ORDER_ID,
        total_price: 500000,
        collected_from_customer: null,
        elchi_fee: null,
      },
    );

    expect(issue).toMatch(/pul ma'lumoti yo'q/);
    expect(svc.shipmentRepo.update).toHaveBeenCalledWith(
      { id: 's-1' },
      expect.objectContaining({ mismatch_at: expect.any(Number) }),
    );
  });

  it('`paid` webhooki ham tekshiriladi (`sold`dan keyin terminal)', async () => {
    const { svc } = buildWebhook({});

    const issue = await svc.verifySaleMoney(
      { elchi_courier_user_id: 'c-elchi' },
      {
        status: 'paid',
        external_order_id: ORDER_ID,
        total_price: 500000,
        elchi_fee: 30000,
      },
    );

    expect(issue).toMatch(/tarif farqi/);
  });

  it('Rizo’da sotuv hali qo‘llanmagan -> tekshirilmaydi (tarif yozilmagan)', async () => {
    const { svc } = buildWebhook({
      order: {
        id: ORDER_ID,
        order_number: 7,
        total_price: 500000,
        courier_tariff: null,
        status: 'waiting',
      },
    });

    const issue = await svc.verifySaleMoney(
      { elchi_courier_user_id: 'c-elchi' },
      { status: 'sold', external_order_id: ORDER_ID, elchi_fee: 99999 },
    );

    expect(issue).toBeNull();
    expect(svc.shipmentRepo.update).not.toHaveBeenCalled();
  });

  it('sotuv bo‘lmagan status -> tekshirilmaydi', async () => {
    const { svc } = buildWebhook({});
    const issue = await svc.verifySaleMoney(
      { elchi_courier_user_id: 'c-elchi' },
      { status: 'cancelled', external_order_id: ORDER_ID, elchi_fee: 1 },
    );
    expect(issue).toBeNull();
    expect(svc.orderRepo.findOne).not.toHaveBeenCalled();
  });

  it('mavjud nomuvofiqlik sababi ustidan YOZILMAYDI — qo‘shiladi, takrorlanmaydi', async () => {
    const { svc } = buildWebhook({
      shipment: { mismatch_reason: 'Elchi narxni pasaytirdi' },
    });
    const payload = {
      status: 'sold',
      external_order_id: ORDER_ID,
      total_price: 500000,
      elchi_fee: 27000,
    };

    await svc.verifySaleMoney({ elchi_courier_user_id: 'c-elchi' }, payload);
    const patch = svc.shipmentRepo.update.mock.calls[0][1];
    expect(patch.mismatch_reason).toMatch(
      /^Elchi narxni pasaytirdi \| tarif farqi/,
    );

    // Ayni sabab allaqachon yozilgan bo'lsa — qayta yozilmaydi.
    svc.shipmentRepo.findOne.mockResolvedValue({
      id: 's-1',
      order_id: ORDER_ID,
      mismatch_reason: patch.mismatch_reason,
    });
    svc.shipmentRepo.update.mockClear();
    await svc.verifySaleMoney({ elchi_courier_user_id: 'c-elchi' }, payload);
    expect(svc.shipmentRepo.update).not.toHaveBeenCalled();
  });

  it('tekshiruv xato bersa webhook YIQILMAYDI (status allaqachon qo‘llangan)', async () => {
    const { svc } = buildWebhook({});
    svc.orderRepo.findOne.mockRejectedValueOnce(new Error('DB band'));
    // `applyStatusUpdate` ning o'zi buyurtmani o'qiydi (boshqaruv tekshiruvi)
    // — xatoni faqat pul tekshiruviga yo'naltiramiz.
    jest.spyOn(svc, 'applyStatusUpdate').mockResolvedValue({
      status: 'success',
      message: 'ok',
    });
    const body = soldBody({ elchi_fee: 27000 });

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
  });
});

// ─────────────────────────────────────────────────────────────────────────
/**
 * KOORDINATOR REVIEW SF5: sotuvdan sotuvga o'tish (`sold` → `paid`) pulni
 * o'zgartirmasa — pul qayta tekshirilmaydi, operator yopgan nomuvofiqlik
 * qayta ochilmaydi. Pul o'zgarsa yoki sotuvga endi kirilsa — tekshiriladi.
 */
describe('[SF5] yopilgan nomuvofiqlik sotuvdan sotuvga o‘tishda qayta ochilmaydi', () => {
  it('elchiSaleMoneyRecheckNeeded — qachon qayta tekshiriladi', () => {
    const soldNull = {
      elchi_status: 'sold',
      collected_from_customer_reported: null,
      elchi_fee_reported: null,
    };
    // Sotuvdan sotuvga, pul hamon null — YO'Q.
    expect(
      elchiSaleMoneyRecheckNeeded(soldNull, {
        collected_from_customer: null,
        elchi_fee: null,
      }),
    ).toBe(false);
    // Elchi maydonni bermadi — o'zgarmagan.
    expect(elchiSaleMoneyRecheckNeeded(soldNull, {})).toBe(false);
    // Pul keyin to'ldirildi — HA.
    expect(
      elchiSaleMoneyRecheckNeeded(soldNull, {
        collected_from_customer: 500000,
        elchi_fee: 25000,
      }),
    ).toBe(true);
    // Sotuvga endi kirildi — HA.
    expect(
      elchiSaleMoneyRecheckNeeded(
        { ...soldNull, elchi_status: 'on the road' },
        { collected_from_customer: null, elchi_fee: null },
      ),
    ).toBe(true);
    // Oldingi holat noma'lum (eski chaqiruv) — avvalgidek HA.
    expect(elchiSaleMoneyRecheckNeeded(null, {})).toBe(true);
  });

  it('⭐ webhook: `sold` (pulsiz, operator yopgan) → `paid` pulsiz — nomuvofiqlik QAYTA OCHILMAYDI', async () => {
    const { svc, logUpdates } = buildWebhook({
      shipment: {
        elchi_status: 'sold',
        collected_from_customer_reported: null,
        elchi_fee_reported: null,
        mismatch_at: null,
        mismatch_reason: null,
      },
    });
    const body = soldBody({
      status: 'paid',
      collected_from_customer: null,
      elchi_fee: null,
    });

    const res = await svc.process({
      rawBody: body,
      signatureHeader: sign(body),
    });

    expect(res.http_status).toBe(200);
    const flagged = svc.shipmentRepo.update.mock.calls.filter(
      ([, patch]: any[]) => patch?.mismatch_reason,
    );
    expect(flagged).toHaveLength(0);
    expect(String(logUpdates[0].error_message ?? '')).not.toMatch(/pul:/);
  });

  it('webhook: `sold` → `paid` va Elchi pulni to‘ldirdi (tarif farqli) — tekshiriladi', async () => {
    const { svc } = buildWebhook({
      shipment: {
        elchi_status: 'sold',
        collected_from_customer_reported: null,
        elchi_fee_reported: null,
      },
    });
    const body = soldBody({ status: 'paid', elchi_fee: 27000 });

    await svc.process({ rawBody: body, signatureHeader: sign(body) });

    expect(svc.shipmentRepo.update).toHaveBeenCalledWith(
      { id: 's-1' },
      expect.objectContaining({
        mismatch_reason: expect.stringMatching(/tarif farqi/),
      }),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[pul-2] reconcile `elchi_fee` va `order.courier_tariff` bilan solishtiradi', () => {
  function buildReconcile(
    remote: Record<string, unknown>,
    order: Record<string, unknown>,
  ) {
    const svc: any = Object.create(ElchiReconcileService.prototype);
    svc.configRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'cfg',
        elchi_courier_user_id: 'c-1',
      }),
    };
    svc.orderRepo = { findOne: jest.fn().mockResolvedValue(order) };
    svc.userRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'c-1',
        tariff_home: 25000,
        tariff_center: 15000,
      }),
    };
    return {
      verify: () =>
        svc.verifyMoney(
          { id: 's-1', order_id: 'o-1', cod_amount_sent: '20000.00' },
          remote,
        ),
      svc,
    };
  }

  it('⭐ tarifdan arzon sotuv (to_be_paid=0) -> soxta «tarif farqi» YO‘Q', async () => {
    const { verify } = buildReconcile(
      { status: 'sold', total_price: 20000, cod_amount: 0, elchi_fee: 25000 },
      {
        id: 'o-1',
        order_number: 7,
        total_price: 20000,
        where_deliver: 'address',
        courier_tariff: 25000,
      },
    );
    expect(await verify()).toBeNull();
  });

  it('⭐ tashqi yetkazib beruvchi: GET `sold`, pul maydonlari `null` -> nomuvofiqlik (0 deb o‘qilmaydi)', async () => {
    const { verify } = buildReconcile(
      {
        status: 'sold',
        total_price: 500000,
        cod_amount: null,
        collected_from_customer: null,
        elchi_fee: null,
      },
      {
        id: 'o-1',
        order_number: 7,
        total_price: 500000,
        where_deliver: 'address',
        courier_tariff: 25000,
      },
    );
    expect(await verify()).toMatch(/pul ma'lumoti yo'q/);
  });

  it('sotuvda yozilgan `courier_tariff` ustun — kuryerning joriy tarifi o‘zgargan bo‘lsa ham', async () => {
    const { verify, svc } = buildReconcile(
      { status: 'paid', total_price: 500000, elchi_fee: 22000 },
      {
        id: 'o-1',
        order_number: 7,
        total_price: 500000,
        where_deliver: 'address',
        courier_tariff: 22000,
      },
    );
    expect(await verify()).toBeNull();
    expect(svc.userRepo.findOne).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('[pul-8] qo‘lda va avtomatik to‘lov', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const T = Date.parse('2026-12-05T10:00:00.000Z');

  function buildAdmin(
    payments: Array<Record<string, unknown>>,
    autoNearby: Array<Record<string, unknown>> = [],
  ) {
    const svc: any = Object.create(ElchiAdminService.prototype);
    const qb: any = {
      select: () => qb,
      addSelect: () => qb,
      where: () => qb,
      andWhere: () => qb,
      innerJoin: () => qb,
      leftJoin: () => qb,
      getRawOne: () => Promise.resolve({ sum: '0', cnt: '0', fee: '0' }),
    };
    svc.shipmentRepo = { createQueryBuilder: () => qb };
    svc.paymentRepo = {
      createQueryBuilder: () => qb,
      find: jest
        .fn()
        .mockResolvedValueOnce(payments)
        .mockResolvedValueOnce(autoNearby),
    };
    svc.sumMoney = jest.fn().mockResolvedValue({});
    return svc;
  }

  it('ro‘yxatda manba ko‘rinadi: webhook -> `auto`, operator -> `manual`', async () => {
    const svc = buildAdmin([
      {
        id: 'a',
        amount: '500000.00',
        paid_at: T,
        external_payment_id: 'pay-9',
        created_at: T,
      },
      {
        id: 'm',
        amount: '120000.00',
        paid_at: T,
        external_payment_id: null,
        created_at: T,
      },
    ]);

    const res = await svc.getSettlement({ from: T - DAY, to: T + DAY });

    expect(res.payments.map((p: any) => [p.id, p.source])).toEqual([
      ['a', 'auto'],
      ['m', 'manual'],
    ]);
  });

  it('⭐ qo‘lda yozuv, yonida summasi teng AVTO yozuv bor -> «takror bo‘lishi mumkin»', async () => {
    const auto = {
      id: 'a',
      amount: '500000.00',
      paid_at: T + DAY,
      external_payment_id: 'pay-9',
      created_at: T,
    };
    const svc = buildAdmin(
      [
        {
          id: 'm',
          amount: '500000.00',
          paid_at: T,
          external_payment_id: null,
          created_at: T,
        },
      ],
      // Avto yozuv davrdan TASHQARIDA bo'lsa ham topiladi.
      [auto],
    );

    const res = await svc.getSettlement({ from: T - DAY, to: T + 1 });

    expect(res.payments[0].possible_duplicate).toBe(true);
  });

  it('summa farq qiladi yoki sana 3 kundan uzoq -> takror emas', async () => {
    const svc = buildAdmin(
      [
        {
          id: 'm1',
          amount: '500000.00',
          paid_at: T,
          external_payment_id: null,
          created_at: T,
        },
        {
          id: 'm2',
          amount: '300000.00',
          paid_at: T,
          external_payment_id: null,
          created_at: T,
        },
      ],
      [
        {
          id: 'a1',
          amount: '500000.00',
          paid_at: T + 4 * DAY,
          external_payment_id: 'p1',
        },
        {
          id: 'a2',
          amount: '300001.00',
          paid_at: T,
          external_payment_id: 'p2',
        },
      ],
    );

    const res = await svc.getSettlement({ from: T - DAY, to: T + DAY });

    expect(res.payments.map((p: any) => p.possible_duplicate)).toEqual([
      false,
      false,
    ]);
  });

  it('o‘xshash to‘lovlar: summa teng, ±3 kun, manbai bilan', async () => {
    const svc: any = Object.create(ElchiAdminService.prototype);
    svc.paymentRepo = {
      find: jest.fn().mockResolvedValue([
        {
          id: 'a',
          amount: '500000.00',
          paid_at: T,
          note: 'Elchi avto (webhook)',
          external_payment_id: 'pay-9',
        },
      ]),
    };

    const res = await svc.findSimilarPayments({
      amount: 500000,
      paid_at: T + DAY,
    });

    expect(res).toEqual([
      {
        id: 'a',
        amount: 500000,
        paid_at: T,
        note: 'Elchi avto (webhook)',
        source: 'auto',
      },
    ]);
    const where = svc.paymentRepo.find.mock.calls[0][0].where;
    expect(where.amount).toBe('500000.00');
    expect(where.paid_at.value).toEqual([T + DAY - 3 * DAY, T + DAY + 3 * DAY]);
  });

  it('noto‘g‘ri summa -> 400', async () => {
    const svc: any = Object.create(ElchiAdminService.prototype);
    svc.paymentRepo = { find: jest.fn() };
    await expect(svc.findSimilarPayments({ amount: 0 })).rejects.toThrow(
      /musbat/,
    );
  });
});
