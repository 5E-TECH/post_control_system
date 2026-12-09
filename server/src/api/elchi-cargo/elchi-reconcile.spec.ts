/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import {
  ElchiReconcileService,
  moneyDiffers,
} from './elchi-reconcile.service';

/**
 * P5 — solishtiruvchi (reconcile) CRON.
 *
 * NEGA MAJBURIY: Elchi webhookni outbox orqali yuboradi va 4 urinishdan keyin
 * BOSHQA HECH QACHON urinmaydi. Tarmoq uzilishi yoki deploy oynasi webhookni
 * butunlay yo'q qilishi mumkin — bunday buyurtma bizda abadiy "kutilmoqda"da
 * qolib, pul esa Elchi'da yig'ilgan bo'lardi.
 *
 * Qulflanadigan invariantlar:
 *   - kill-switch o'chirilgan bo'lsa hech qanday so'rov YUBORILMAYDI;
 *   - status o'zgarmasa ham `last_synced_at` YANGILANADI (aylanish kafolati);
 *   - xato bo'lgan posilka navbatni BLOKLAMAYDI;
 *   - `cod_collected` solishtiruvdan HAM yuboriladi (Elchi `GET`ga qo'shildi);
 *   - PUL NOMUVOFIQLIGI (narx / tarif farqi) sotuvda TUTILADI;
 *   - hammasi mos bo'lsa SOXTA nomuvofiqlik chiqmaydi;
 *   - qo'llash mantiqi webhook bilan AYNI (`applyStatusUpdate`).
 */
function buildSvc(
  over: {
    config?: unknown;
    shipments?: Array<Record<string, unknown>>;
    remoteStatus?: string | ((id: string) => string);
    getShipmentImpl?: jest.Mock;
    /** `POST /partner/shipments/status` — berilmasa batch "ishlamaydi" (eski yo'l). */
    batchImpl?: jest.Mock;
    applyImpl?: jest.Mock;
    order?: Record<string, unknown> | null;
    courier?: Record<string, unknown> | null;
  } = {},
) {
  const touched: string[] = [];
  const applyCalls: any[] = [];
  const svc: any = Object.create(ElchiReconcileService.prototype);

  const qb: any = {
    innerJoin: jest.fn(() => qb),
    addSelect: jest.fn(() => qb),
    where: jest.fn(() => qb),
    andWhere: jest.fn(() => qb),
    orderBy: jest.fn(() => qb),
    limit: jest.fn(() => qb),
    getMany: jest.fn(() => Promise.resolve(over.shipments ?? [])),
  };

  svc.configRepo = {
    findOne: jest.fn().mockResolvedValue(
      over.config === undefined
        ? {
            id: 'cfg',
            is_active: true,
            reconcile_enabled: true,
            elchi_courier_user_id: 'c-1',
          }
        : over.config,
    ),
    save: jest.fn((x: unknown) => Promise.resolve(x)),
  };
  svc.shipmentRepo = {
    createQueryBuilder: jest.fn(() => qb),
    findOne: jest.fn().mockResolvedValue(over.shipments?.[0] ?? null),
    update: jest.fn((where: any) => {
      touched.push(where.id);
      return Promise.resolve({ affected: 1 });
    }),
  };
  svc.orderRepo = {
    findOne: jest.fn().mockResolvedValue(
      over.order === undefined
        ? {
            id: 'o-1',
            order_number: 100001,
            total_price: 500000,
            where_deliver: 'center',
          }
        : over.order,
    ),
  };
  svc.userRepo = {
    findOne: jest
      .fn()
      .mockResolvedValue(
        over.courier === undefined
          ? { id: 'c-1', tariff_center: 15000, tariff_home: 25000 }
          : over.courier,
      ),
  };
  svc.api = {
    getShipmentsStatus:
      over.batchImpl ??
      jest.fn().mockRejectedValue(new Error('batch mavjud emas (test)')),
    getShipment:
      over.getShipmentImpl ??
      jest.fn((id: string) =>
        Promise.resolve({
          shipment_id: id,
          status:
            typeof over.remoteStatus === 'function'
              ? over.remoteStatus(id)
              : (over.remoteStatus ?? 'sold'),
        }),
      ),
  };
  svc.webhookService = {
    applyStatusUpdate:
      over.applyImpl ??
      jest.fn((cfg: unknown, payload: unknown) => {
        applyCalls.push(payload);
        return Promise.resolve({ status: 'success', message: 'qo‘llanildi' });
      }),
  };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  svc.running = false;

  return {
    svc,
    touched,
    applyCalls,
    qb,
    svcShipmentUpdate: svc.shipmentRepo.update as jest.Mock,
  };
}

const shipment = (over: Record<string, unknown> = {}) => ({
  id: 's-1',
  order_id: 'o-1',
  elchi_shipment_id: '9001',
  elchi_status: 'on the road',
  ...over,
});

describe('ElchiReconcileService — kill switch', () => {
  it("sozlama yo'q -> so'rov yubormaydi", async () => {
    const { svc } = buildSvc({ config: null });
    const res = await svc.reconcileBatch();
    expect(res.checked).toBe(0);
    expect(svc.api.getShipment).not.toHaveBeenCalled();
  });

  it("master kalit o'chirilgan -> so'rov yubormaydi", async () => {
    const { svc } = buildSvc({
      config: { id: 'cfg', is_active: false, reconcile_enabled: true },
      shipments: [shipment()],
    });
    const res = await svc.reconcileBatch();
    expect(res.checked).toBe(0);
    expect(svc.api.getShipment).not.toHaveBeenCalled();
  });

  it("solishtirish alohida o'chirilgan -> so'rov yubormaydi", async () => {
    const { svc } = buildSvc({
      config: { id: 'cfg', is_active: true, reconcile_enabled: false },
      shipments: [shipment()],
    });
    const res = await svc.reconcileBatch();
    expect(res.checked).toBe(0);
    expect(svc.api.getShipment).not.toHaveBeenCalled();
  });
});

describe('ElchiReconcileService — solishtirish', () => {
  it("status o'zgargan -> webhook bilan AYNI mantiq chaqiriladi", async () => {
    const { svc, applyCalls, touched } = buildSvc({
      shipments: [shipment()],
      remoteStatus: 'sold',
    });

    const res = await svc.reconcileBatch();

    expect(res.applied).toBe(1);
    expect(applyCalls).toHaveLength(1);
    expect(applyCalls[0]).toMatchObject({
      external_order_id: 'o-1',
      shipment_id: '9001',
      status: 'sold',
    });
    expect(touched).toContain('s-1');
  });

  /**
   * Ilgari bu test `cod_collected` YUBORILMASLIGINI talab qilardi, chunki
   * `GET` javobida bunday maydon yo'q edi va `cod_amount` boshqa miqdor edi.
   * Endi Elchi `GET`ga alohida `cod_collected` qo'shildi — shuning uchun
   * invariant TESKARI: u uzatilishi kerak.
   */
  it('cod_collected solishtiruvdan HAM uzatiladi', async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [shipment()],
      getShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        status: 'sold',
        cod_amount: 485000,
        cod_collected: 120000,
        total_price: 500000,
      }),
    });

    await svc.reconcileBatch();

    expect(applyCalls[0].cod_collected).toBe(120000);
  });

  // AYLANISH KAFOLATI: status o'zgarmasa ham belgi yangilanadi, aks holda
  // tartib o'zgarmay ayni posilkalar qayta-qayta tekshirilardi.
  it("status o'zgarmagan -> qo'llanmaydi, lekin last_synced_at YANGILANADI", async () => {
    const { svc, applyCalls, touched } = buildSvc({
      shipments: [shipment({ elchi_status: 'sold' })],
      remoteStatus: 'sold',
    });

    const res = await svc.reconcileBatch();

    expect(res.unchanged).toBe(1);
    expect(applyCalls).toHaveLength(0);
    expect(touched).toContain('s-1');
  });

  it('status normalizatsiya bilan solishtiriladi (SOLD == sold)', async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [shipment({ elchi_status: 'SOLD' })],
      remoteStatus: '  sold ',
    });

    const res = await svc.reconcileBatch();

    expect(res.unchanged).toBe(1);
    expect(applyCalls).toHaveLength(0);
  });

  /**
   * PUL BACKFILL (E2E Andijon P0): status o'zgarmagan bo'lsa ham, shipmentда
   * pul maydoni BO'SH va remote BERGAN bo'lsa — applyStatusUpdate orqali
   * backfill qilinishi kerak (aks holda pul maydonlari abadiy null qolardi).
   */
  it("status o'zgarmagan LEKIN pul bo'sh + remote bergan -> BACKFILL", async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [
        shipment({
          elchi_status: 'sold',
          collected_from_customer_reported: null,
          elchi_fee_reported: null,
        }),
      ],
      getShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        status: 'sold', // O'ZGARMAGAN
        collected_from_customer: 25000,
        elchi_fee: 15000,
      }),
    });

    await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(1); // backfill uchun chaqirildi
    expect(applyCalls[0].collected_from_customer).toBe(25000);
    expect(applyCalls[0].elchi_fee).toBe(15000);
  });

  it("status o'zgarmagan VA pul allaqachon bor -> backfill YO'Q", async () => {
    const { svc, applyCalls, touched } = buildSvc({
      shipments: [
        shipment({
          elchi_status: 'sold',
          collected_from_customer_reported: '25000.00',
          elchi_fee_reported: '15000.00',
        }),
      ],
      getShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        status: 'sold',
        collected_from_customer: 25000,
        elchi_fee: 15000,
      }),
    });

    await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(0); // pul bor -> qayta yozilmaydi
    expect(touched).toContain('s-1');
  });

  /**
   * ESKI SUMMA TOZALANADI (2026-12-08). Rollback webhooki sotuvdagi summani
   * yozib qoldirgan; Elchi'da endi `waiting`, summa yo'q. Status bir xil,
   * lekin bizdagi pul KUTILGANdan (null) farq qiladi -> qo'llanadi.
   */
  it("status o'zgarmagan, bizda ESKI summa, Elchi'da sotuv yo'q -> TOZALASH uchun qo'llanadi", async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [
        shipment({
          elchi_status: 'waiting',
          collected_from_customer_reported: '25000.00',
          elchi_fee_reported: '15000.00',
        }),
      ],
      getShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        status: 'waiting',
        collected_from_customer: null,
        elchi_fee: null,
      }),
    });

    const res = await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(1);
    expect(res.applied).toBe(1);
  });

  it("sotuv yo'q statusda Elchi GET ham eski summa bersa -> bizda null, QAYTA-QAYTA qo'llanmaydi", async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [
        shipment({
          elchi_status: 'waiting',
          collected_from_customer_reported: null,
          elchi_fee_reported: null,
        }),
      ],
      getShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        status: 'waiting',
        collected_from_customer: 25000,
        elchi_fee: 15000,
      }),
    });

    await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(0);
  });

  it("sotilgan posilkada Elchi summani O'ZGARTIRGAN -> yangilanadi", async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [
        shipment({
          elchi_status: 'sold',
          collected_from_customer_reported: '25000.00',
          elchi_fee_reported: '15000.00',
        }),
      ],
      getShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        status: 'sold',
        collected_from_customer: 25000,
        elchi_fee: 18000,
      }),
    });

    await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(1);
    expect(applyCalls[0].elchi_fee).toBe(18000);
  });

  /**
   * ELCHI ROLLBACK RECONCILE ORQALI (P1 #423). `sold` endi TERMINAL EMAS
   * (482), shuning uchun sotilgan posilka qayta so'raladi. Elchi sotuvni
   * qaytarsa (sold -> waiting), reconcile buni KO'RADI va applyStatusUpdate
   * orqali qo'llaydi (waiting -> rollback). Ilgari sold terminal bo'lgani
   * uchun bu yo'lga FAQAT webhook orqali kirish mumkin edi — webhook o'lik
   * bo'lsa rollback Rizoga yetmasdi (pul kassada qolardi).
   */
  it("sold -> waiting (Elchi rollback) reconcile orqali qo'llanadi (#423)", async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [shipment({ elchi_status: 'sold' })],
      remoteStatus: 'waiting',
    });

    const res = await svc.reconcileBatch();

    expect(res.applied).toBe(1);
    expect(applyCalls).toHaveLength(1);
    expect(applyCalls[0].status).toBe('waiting'); // rollback triggeri yetib keladi
  });

  /**
   * YOLG'ON 'unchanged' YO'Q (JdOAAthq). sold->paid: status O'ZGARDI, lekin
   * buyurtma allaqachon SOLD bo'lgani uchun terminal amal 'skipped' qaytaradi
   * (pul maydonlari esa yangilandi). Reconcile buni 'applied' deb sanashi
   * kerak — ilgari 'unchanged' deb yolg'on hisobot berardi.
   */
  it("status o'zgardi + terminal 'skipped' (sold->paid) -> 'applied', 'unchanged' EMAS (JdOAAthq)", async () => {
    const { svc } = buildSvc({
      shipments: [shipment({ elchi_status: 'sold' })],
      remoteStatus: 'paid',
      applyImpl: jest.fn(() =>
        Promise.resolve({ status: 'skipped', message: 'already sold' }),
      ),
    });

    const res = await svc.reconcileBatch();

    expect(res.applied).toBe(1);
    expect(res.unchanged).toBe(0);
  });

  it('Elchi status qaytarmasa -> tegilmaydi, belgi yangilanadi', async () => {
    const { svc, applyCalls, touched } = buildSvc({
      shipments: [shipment()],
      remoteStatus: '',
    });

    const res = await svc.reconcileBatch();

    expect(res.unchanged).toBe(1);
    expect(applyCalls).toHaveLength(0);
    expect(touched).toContain('s-1');
  });

  // Bitta muammoli posilka navbatni bloklab qo'ymasligi kerak.
  it('bitta posilka xato bersa -> qolganlari tekshirilishda davom etadi', async () => {
    const { svc, touched } = buildSvc({
      shipments: [
        shipment({ id: 's-1' }),
        shipment({ id: 's-2', order_id: 'o-2' }),
      ],
      getShipmentImpl: jest.fn((id: string) => {
        void id;
        return Promise.reject(new Error('Elchi 500'));
      }),
    });

    const res = await svc.reconcileBatch();

    expect(res.checked).toBe(2);
    expect(res.failed).toBe(2);
    // Xato bo'lsa HAM belgi yangilanadi — aks holda navbat bloklanardi.
    expect(touched).toEqual(expect.arrayContaining(['s-1', 's-2']));
  });

  it('nomuvofiqlik alohida hisoblanadi', async () => {
    const { svc } = buildSvc({
      shipments: [shipment()],
      applyImpl: jest.fn().mockResolvedValue({
        status: 'success',
        message: 'Nomuvofiqlik qayd etildi: bizda bekor qilingan',
        note: 'bizda bekor qilingan',
      }),
    });

    const res = await svc.reconcileBatch();

    expect(res.mismatched).toBe(1);
    expect(res.applied).toBe(0);
  });

  it("posilka yo'q -> hech narsa qilinmaydi", async () => {
    const { svc } = buildSvc({ shipments: [] });
    const res = await svc.reconcileBatch();
    expect(res).toMatchObject({ checked: 0, applied: 0, failed: 0 });
    expect(svc.configRepo.save).not.toHaveBeenCalled();
  });
});

describe('ElchiReconcileService — bitta posilkani sinxronlash', () => {
  it("Elchi'da bog'lanmagan posilka -> tekshirilmaydi", async () => {
    const { svc } = buildSvc({ shipments: [] });
    svc.shipmentRepo.findOne = jest.fn().mockResolvedValue({
      id: 's-1',
      order_id: 'o-1',
      elchi_shipment_id: null,
    });

    const res = await svc.reconcileOne('o-1');

    expect(res.checked).toBe(false);
    expect(svc.api.getShipment).not.toHaveBeenCalled();
  });

  it("bog'langan posilka -> tekshiriladi", async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [shipment()],
      remoteStatus: 'cancelled',
    });
    svc.shipmentRepo.findOne = jest.fn().mockResolvedValue(shipment());

    const res = await svc.reconcileOne('o-1');

    expect(res.checked).toBe(true);
    expect(res.outcome).toBe('applied');
    expect(applyCalls[0].status).toBe('cancelled');
  });
});

describe('ElchiReconcileService — CRON', () => {
  it("ustma-ust tik -> ikkinchisi o'tkazib yuboriladi", async () => {
    const { svc } = buildSvc({ shipments: [] });
    svc.running = true;

    await svc.scheduledReconcile();

    expect(svc.configRepo.findOne).not.toHaveBeenCalled();
    expect(svc.logger.warn).toHaveBeenCalled();
  });

  it('xato bo‘lsa CRON yiqilmaydi va qulf bo‘shatiladi', async () => {
    const { svc } = buildSvc({ shipments: [] });
    svc.configRepo.findOne = jest.fn().mockRejectedValue(new Error('DB down'));

    await expect(svc.scheduledReconcile()).resolves.toBeUndefined();
    expect(svc.logger.error).toHaveBeenCalled();
    expect(svc.running).toBe(false);
  });
});

/**
 * PUL NOMUVOFIQLIGI.
 *
 * Sotuvda bizda kuryer kassasiga `total_price − bizdagi_Elchi_tarifi` yoziladi,
 * Elchi esa `total_price − O'ZINING_tarifi` ni bizga qarz deb yozadi. Ikki
 * tarif ajralsa, farq HAR BUYURTMADA jimgina yo'qoladi va hech qaysi ekranda
 * ko'rinmaydi — ikkala tomon ham o'zicha "to'g'ri" hisoblaydi.
 *
 * Eng muhim talab: hammasi mos bo'lganda SOXTA nomuvofiqlik CHIQMASLIGI.
 * Soxta ogohlantirish tez orada e'tiborsiz qoldiriladi va keyin haqiqiysi ham
 * ko'rinmay ketadi.
 */
describe('ElchiReconcileService — pul nomuvofiqligi', () => {
  const sold = (over: Record<string, unknown> = {}) => ({
    shipment_id: '9001',
    status: 'sold',
    total_price: 500000,
    cod_amount: 485000, // 500000 − 15000 (markaz tarifi) — MOS
    cod_collected: 0,
    ...over,
  });

  const ship = () => ({
    id: 's-1',
    order_id: 'o-1',
    elchi_shipment_id: '9001',
    elchi_status: 'waiting',
    cod_amount_sent: '500000.00',
  });

  it("TC1: hammasi mos -> SOXTA nomuvofiqlik YO'Q", async () => {
    const { svc } = buildSvc({
      shipments: [ship()],
      getShipmentImpl: jest.fn().mockResolvedValue(sold()),
    });

    const res = await svc.reconcileBatch();

    expect(res.mismatched).toBe(0);
    expect(res.applied).toBe(1);
  });

  it('TC2: Elchi tarifini oshirgan -> TUTILADI', async () => {
    // Elchi 20000 ushlab qoldi (bizda tarif 15000) -> har buyurtmada 5000
    // jimgina yo'qolardi.
    const { svc, svcShipmentUpdate } = buildSvc({
      shipments: [ship()],
      getShipmentImpl: jest
        .fn()
        .mockResolvedValue(sold({ cod_amount: 480000 })),
    });

    const res = await svc.reconcileBatch();

    expect(res.mismatched).toBe(1);
    const patch = svcShipmentUpdate.mock.calls.at(-1)?.[1];
    expect(patch.mismatch_at).toBeGreaterThan(0);
    expect(patch.mismatch_reason).toMatch(/tarif farqi/);
    expect(patch.mismatch_reason).toContain('20000');
    expect(patch.mismatch_reason).toContain('15000');
  });

  it("TC3: Elchi tomonda NARX o'zgargan -> TUTILADI", async () => {
    const { svc, svcShipmentUpdate } = buildSvc({
      shipments: [ship()],
      getShipmentImpl: jest
        .fn()
        .mockResolvedValue(sold({ total_price: 400000, cod_amount: 385000 })),
    });

    const res = await svc.reconcileBatch();

    expect(res.mismatched).toBe(1);
    const patch = svcShipmentUpdate.mock.calls.at(-1)?.[1];
    expect(patch.mismatch_reason).toMatch(/narx farqi/);
  });

  it('TC4: uyga yetkazishda UY tarifi olinadi', async () => {
    // where_deliver=address -> tariff_home=25000. 500000−25000=475000 MOS.
    const { svc } = buildSvc({
      shipments: [ship()],
      order: {
        id: 'o-1',
        order_number: 100001,
        total_price: 500000,
        where_deliver: 'address',
      },
      getShipmentImpl: jest
        .fn()
        .mockResolvedValue(sold({ cod_amount: 475000 })),
    });

    const res = await svc.reconcileBatch();

    expect(res.mismatched).toBe(0);
  });

  it('TC5: SOTILMAGAN posilkada tarif tekshirilMAYDI (soxta oldini olish)', async () => {
    // ⭐ Sotuvgacha `to_be_paid` to'liq COD ga teng — tarif hali ushlanmagan.
    // Bu holatda (B) tekshiruvini qo'llasak, HAR BIR yo'ldagi posilka
    // "tarif farqi 0 != 15000" deb nomuvofiq bo'lib chiqardi.
    const { svc } = buildSvc({
      shipments: [ship()],
      getShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        status: 'on the road',
        total_price: 500000,
        cod_amount: 500000,
      }),
    });

    const res = await svc.reconcileBatch();

    expect(res.mismatched).toBe(0);
  });

  it("TC6: kuryer/tarif yo'q -> tekshiruv O'TKAZIB YUBORILADI", async () => {
    // Ma'lumot yetarli bo'lmasa jim qolish kerak — taxminga asoslangan
    // ogohlantirish soxta bo'ladi.
    const { svc } = buildSvc({
      shipments: [ship()],
      courier: null,
      getShipmentImpl: jest.fn().mockResolvedValue(sold({ cod_amount: 1 })),
    });

    const res = await svc.reconcileBatch();

    expect(res.mismatched).toBe(0);
  });

  it("TC7: Elchi summa qaytarmasa -> tekshiruv O'TKAZIB YUBORILADI", async () => {
    const { svc } = buildSvc({
      shipments: [ship()],
      getShipmentImpl: jest
        .fn()
        .mockResolvedValue({ shipment_id: '9001', status: 'sold' }),
    });

    const res = await svc.reconcileBatch();

    expect(res.mismatched).toBe(0);
  });
});

/**
 * TASHQI YETKAZIB BERUVCHI (Elchi #893, ega qarori 2026-12-09).
 *
 * Elchi Rizo posilkasini tashqi provayderga berishi mumkin. Bu yo'lda
 * webhook yo'q: `sold` faqat shu solishtiruv GET'ida keladi va pul maydonlari
 * (`collected_from_customer`, `elchi_fee`) hozircha ANIQ `null`. Sotuv
 * qo'llanadi, operator «pul ma'lumoti yo'q» ni ko'radi; `null` «0 yig'ildi»
 * deb o'qilmaydi. Elchi pulni keyin to'ldirsa — qo'shimcha kodsiz odatdagi
 * sotuv backfill'i bilan o'qiladi.
 */
describe('[Elchi #893] tashqi yetkazib beruvchi: pulsiz sotuv, keyin to‘ldirish', () => {
  const ship = (over: Record<string, unknown> = {}) => ({
    id: 's-1',
    order_id: 'o-1',
    elchi_shipment_id: '9001',
    elchi_status: 'on the road',
    cod_amount_sent: '500000.00',
    ...over,
  });
  const remote = (over: Record<string, unknown> = {}) => ({
    shipment_id: '9001',
    status: 'sold',
    total_price: 500000,
    cod_amount: null,
    cod_collected: 0,
    collected_from_customer: null,
    elchi_fee: null,
    ...over,
  });
  /** Sotuv qo'llangan, pul hali `null` — oldingi aylanishdan keyingi holat. */
  const soldNoMoney = () =>
    ship({
      elchi_status: 'sold',
      collected_from_customer_reported: null,
      elchi_fee_reported: null,
    });

  it('⭐ GET `sold`, pul `null` -> sotuv qo‘llanadi (`null` uzatiladi, 0 emas) va nomuvofiqlik', async () => {
    const { svc, applyCalls, svcShipmentUpdate } = buildSvc({
      shipments: [ship()],
      getShipmentImpl: jest.fn().mockResolvedValue(remote()),
    });

    const res = await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(1);
    expect(applyCalls[0]).toMatchObject({
      status: 'sold',
      collected_from_customer: null,
      elchi_fee: null,
    });
    expect(res.mismatched).toBe(1);
    expect(svcShipmentUpdate).toHaveBeenCalledWith(
      { id: 's-1' },
      expect.objectContaining({
        mismatch_at: expect.any(Number),
        mismatch_reason: expect.stringMatching(/pul ma'lumoti yo'q/),
      }),
    );
  });

  it('keyingi aylanishda pul hamon `null` -> qayta qo‘llanmaydi, nomuvofiqlik takrorlanmaydi', async () => {
    const { svc, applyCalls, svcShipmentUpdate } = buildSvc({
      shipments: [soldNoMoney()],
      getShipmentImpl: jest.fn().mockResolvedValue(remote()),
    });

    const res = await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(0);
    expect(res.mismatched).toBe(0);
    expect(res.unchanged).toBe(1);
    const flagged = svcShipmentUpdate.mock.calls.filter(
      ([, patch]: any[]) => patch?.mismatch_reason,
    );
    expect(flagged).toHaveLength(0);
  });

  it('⭐ Elchi pulni keyin to‘ldirsa -> odatdagi sotuvdek o‘qiladi (backfill), tarif mos -> nomuvofiqlik yo‘q', async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [soldNoMoney()],
      getShipmentImpl: jest.fn().mockResolvedValue(
        remote({
          cod_amount: 485000,
          collected_from_customer: 500000,
          elchi_fee: 15000,
        }),
      ),
    });

    const res = await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(1);
    expect(applyCalls[0]).toMatchObject({
      status: 'sold',
      collected_from_customer: 500000,
      elchi_fee: 15000,
    });
    expect(res.applied).toBe(1);
    expect(res.mismatched).toBe(0);
  });

  it('⭐ SF5: `sold` pulsiz (operator yopgan) → GET `paid` pulsiz — qo‘llanadi, nomuvofiqlik QAYTA OCHILMAYDI', async () => {
    const { svc, applyCalls, svcShipmentUpdate } = buildSvc({
      shipments: [
        { ...soldNoMoney(), mismatch_at: null, mismatch_reason: null },
      ],
      getShipmentImpl: jest.fn().mockResolvedValue(remote({ status: 'paid' })),
    });

    const res = await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(1);
    expect(res.mismatched).toBe(0);
    const flagged = svcShipmentUpdate.mock.calls.filter(
      ([, patch]: any[]) => patch?.mismatch_reason,
    );
    expect(flagged).toHaveLength(0);
  });

  it('SF5: pul tekshiruvi avvalgi sababni USTIDAN yozmaydi — qo‘shadi', async () => {
    const { svc, svcShipmentUpdate } = buildSvc({
      shipments: [
        ship({
          mismatch_at: 1,
          mismatch_reason: 'Elchi narxni pasaytirdi',
        }),
      ],
      getShipmentImpl: jest.fn().mockResolvedValue(
        remote({
          cod_amount: 480000,
          collected_from_customer: 500000,
          elchi_fee: 20000,
        }),
      ),
    });

    await svc.reconcileBatch();

    expect(svcShipmentUpdate).toHaveBeenCalledWith(
      { id: 's-1' },
      expect.objectContaining({
        mismatch_reason: expect.stringMatching(
          /^Elchi narxni pasaytirdi \| tarif farqi/,
        ),
      }),
    );
  });

  it('to‘ldirilgan tarif bizdagidan farq qilsa -> odatdagi «tarif farqi»', async () => {
    const { svc, svcShipmentUpdate } = buildSvc({
      shipments: [soldNoMoney()],
      getShipmentImpl: jest.fn().mockResolvedValue(
        remote({
          cod_amount: 480000,
          collected_from_customer: 500000,
          elchi_fee: 20000,
        }),
      ),
    });

    const res = await svc.reconcileBatch();

    expect(res.mismatched).toBe(1);
    expect(svcShipmentUpdate).toHaveBeenCalledWith(
      { id: 's-1' },
      expect.objectContaining({
        mismatch_reason: expect.stringMatching(/tarif farqi/),
      }),
    );
  });
});

/**
 * HAQIQIY PUL MAYDONLARI CRON YO'LIDAN HAM O'TISHI SHART (audit M2).
 *
 * ⚠️ NEGA BU TEST MAJBURIY. Hozir Rizo hamkorida `webhook_url` BO'SH,
 * ya'ni status ma'lumoti FAQAT shu CRON orqali keladi. Agar yangi pul
 * maydonlari faqat webhook yo'lida uzatilsa, hisob-kitob paneli abadiy
 * bo'sh qolardi — va "tuzatdik" degan XATO ISHONCH paydo bo'lardi.
 *
 * Bu ikki yo'l ajralib ketishining klassik holati: biri tuzatiladi,
 * ikkinchisi esa jimgina eski holatda qoladi.
 */
describe('⭐ ElchiReconcileService — pul maydonlari CRON orqali ham uzatiladi', () => {
  const remoteSold = (over: Record<string, unknown> = {}) => ({
    status: 'sold',
    cod_collected: 0,
    total_price: 500000,
    extra_cost: 0,
    collected_from_customer: 500000,
    elchi_fee: 15000,
    ...over,
  });

  it("⭐ `collected_from_customer` va `elchi_fee` qo'llash payloadiga tushadi", async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [
        {
          id: 's1',
          order_id: 'o1',
          elchi_shipment_id: 'e1',
          elchi_status: 'waiting',
        },
      ],
      getShipmentImpl: jest.fn().mockResolvedValue(remoteSold()),
    });

    await svc.reconcileBatch();

    expect(applyCalls).toHaveLength(1);
    expect(applyCalls[0]).toMatchObject({
      collected_from_customer: 500000,
      elchi_fee: 15000,
    });
  });

  it("⭐ 0 SAQLANADI — onlayn to'langan buyurtmada naqd yig'ilmaydi", async () => {
    /**
     * 0 ni "yo'q" deb tashlab yuborish eng oson xato: onlayn to'langan
     * buyurtmada kuryer naqd YIG'MAYDI va 0 HAQIQIY javob. U tushib
     * qolsa panel eski, yolg'on maydonga qaytib qolardi.
     */
    const { svc, applyCalls } = buildSvc({
      shipments: [
        {
          id: 's2',
          order_id: 'o2',
          elchi_shipment_id: 'e2',
          elchi_status: 'waiting',
        },
      ],
      getShipmentImpl: jest
        .fn()
        .mockResolvedValue(remoteSold({ collected_from_customer: 0 })),
    });

    await svc.reconcileBatch();

    expect(applyCalls[0].collected_from_customer).toBe(0);
  });

  it("⭐ `null` ham saqlanadi — 'hali hisoblanmagan' 0 dan FARQ qiladi", async () => {
    const { svc, applyCalls } = buildSvc({
      shipments: [
        {
          id: 's3',
          order_id: 'o3',
          elchi_shipment_id: 'e3',
          elchi_status: 'waiting',
        },
      ],
      getShipmentImpl: jest
        .fn()
        .mockResolvedValue(
          remoteSold({ collected_from_customer: null, elchi_fee: null }),
        ),
    });

    await svc.reconcileBatch();

    expect(applyCalls[0].collected_from_customer).toBeNull();
    expect(applyCalls[0].elchi_fee).toBeNull();
  });

  it('Elchi maydonni UMUMAN yubormasa — undefined, yiqilmaydi', async () => {
    // Eski Elchi versiyasi bilan moslik.
    const { svc, applyCalls } = buildSvc({
      shipments: [
        {
          id: 's4',
          order_id: 'o4',
          elchi_shipment_id: 'e4',
          elchi_status: 'waiting',
        },
      ],
      getShipmentImpl: jest.fn().mockResolvedValue({
        status: 'sold',
        total_price: 500000,
      }),
    });

    await svc.reconcileBatch();

    expect(applyCalls[0].collected_from_customer).toBeUndefined();
  });
});


describe('moneyDiffers', () => {
  it("undefined -> solishtirilmaydi; null/son -> tiyingacha", () => {
    expect(moneyDiffers('25000.00', undefined)).toBe(false);
    expect(moneyDiffers(null, null)).toBe(false);
    expect(moneyDiffers('25000.00', null)).toBe(true);
    expect(moneyDiffers(null, 0)).toBe(true);
    expect(moneyDiffers('0.00', 0)).toBe(false);
    expect(moneyDiffers('25000.00', 25000)).toBe(false);
    expect(moneyDiffers('25000.00', '25000.004')).toBe(false);
    expect(moneyDiffers('25000.00', 25001)).toBe(true);
    expect(moneyDiffers('25000.00', 'axlat')).toBe(false);
  });
});

describe('ElchiReconcileService — boshqaruv va tasdiq (2026-12-08)', () => {
  it('faqat Elchi BOSHQARAYOTGAN buyurtmalar so‘raladi (reclaim qilinganlar emas)', async () => {
    const { svc, qb } = buildSvc({ shipments: [] });

    await svc.reconcileBatch();

    expect(qb.innerJoin).toHaveBeenCalledWith('s.order', 'o');
    expect(qb.andWhere).toHaveBeenCalledWith('o.control_owner = :owner', {
      owner: 'elchi',
    });
  });

  it('status Elchi’ning o‘zidan olingan -> applyStatusUpdate ga confirmedByElchi beriladi', async () => {
    const { svc } = buildSvc({
      shipments: [shipment({ elchi_status: 'sold' })],
      remoteStatus: 'waiting',
    });

    await svc.reconcileBatch();

    const call = (svc.webhookService.applyStatusUpdate as jest.Mock).mock
      .calls[0];
    expect(call[2]).toEqual({ confirmedByElchi: true });
  });
});


/**
 * BATCH SO'ROV (2026-12-08). Ilgari har posilka alohida `GET` edi va tikda
 * faqat 40 tasi sig'ardi. Endi 100 tadan bitta so'rovda; batch ishlamasa —
 * eski yo'l (bittalab, tikda 40 tagacha).
 */
describe('ElchiReconcileService — batch holat so‘rovi', () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      shipment({
        id: `s-${i}`,
        order_id: `o-${i}`,
        elchi_shipment_id: String(9000 + i),
        elchi_status: 'on the road',
      }),
    );

  it('bitta so‘rovda olinadi, alohida GET yuborilmaydi; topilmagani xato sanaladi', async () => {
    const batch = jest.fn().mockResolvedValue({
      items: [
        { shipment_id: '9000', status: 'sold' },
        { shipment_id: '9001', status: 'on the road' },
      ],
      not_found: ['9002'],
      failed: [],
    });
    const { svc, applyCalls, touched } = buildSvc({
      shipments: many(3),
      batchImpl: batch,
    });

    const res = await svc.reconcileBatch();

    expect(batch).toHaveBeenCalledTimes(1);
    expect(batch).toHaveBeenCalledWith(['9000', '9001', '9002']);
    expect(svc.api.getShipment).not.toHaveBeenCalled();
    expect(res).toMatchObject({ checked: 3, applied: 1, unchanged: 1, failed: 1 });
    expect(applyCalls[0]).toMatchObject({ status: 'sold' });
    // Topilmagani ham belgilanadi — navbatni to'smaydi.
    expect(touched).toContain('s-2');
  });

  it('100 tadan bo‘linadi (150 ta -> 2 so‘rov)', async () => {
    const batch = jest.fn((ids: string[]) =>
      Promise.resolve({
        items: ids.map((id) => ({ shipment_id: id, status: 'on the road' })),
        not_found: [],
        failed: [],
      }),
    );
    const { svc } = buildSvc({ shipments: many(150), batchImpl: batch });

    const res = await svc.reconcileBatch();

    expect(batch).toHaveBeenCalledTimes(2);
    expect(batch.mock.calls[0][0]).toHaveLength(100);
    expect(batch.mock.calls[1][0]).toHaveLength(50);
    expect(res.checked).toBe(150);
  });

  it('batch ishlamasa -> bittalab, lekin tikda 40 tadan oshmaydi', async () => {
    const { svc } = buildSvc({ shipments: many(45) });

    const res = await svc.reconcileBatch();

    expect(svc.api.getShipment).toHaveBeenCalledTimes(40);
    expect(res.checked).toBe(40);
  });
});
