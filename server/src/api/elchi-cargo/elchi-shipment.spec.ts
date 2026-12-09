/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { ElchiShipmentService } from './elchi-shipment.service';
import { Order_status, Status, Where_deliver } from 'src/common/enums';

/**
 * P3 — Elchi'ga jo'natish: kill-switch, HUDUD DARVOZASI, dispatch va
 * BOSHQARUVNI QAYTARIB OLISH.
 *
 * Eng muhim invariantlar:
 *   - darvoza "hammasi yoki hech biri" (qisman jo'natish yetim buyurtma qoldiradi);
 *   - dispatch muvaffaqiyatda `control_owner = 'elchi'` qo'yadi (pul ikki
 *     daftarda paydo bo'lishining oldini oladi);
 *   - `subtotal` va `cod_amount` TENG yuboriladi (M3);
 *   - qaytarib olish AVVAL Elchi posilkasini bekor qiladi, keyin boshqaruvni
 *     bo'shatadi — ikki tomon bir vaqtda faol bo'lib qolmaydi.
 */
function buildSvc(
  over: {
    config?: unknown;
    courier?: unknown;
    order?: Record<string, unknown> | null;
    shipment?: Record<string, unknown> | null;
    geo?: { elchi_district_id: string; elchi_region_id: string | null } | null;
    allowedDistricts?: Set<string>;
    createShipmentImpl?: jest.Mock;
    /** Pochtadagi buyurtmalar soni — qop hajmi zaxirasi uchun. */
    postOrderCount?: number;
    cancelShipmentImpl?: jest.Mock;
    ordersForPreview?: Array<Record<string, unknown>>;
    shipmentsForPost?: Array<Record<string, unknown>>;
  } = {},
) {
  const savedShipments: any[] = [];
  const orderUpdates: any[] = [];
  const svc: any = Object.create(ElchiShipmentService.prototype);

  svc.configRepo = {
    findOne: jest.fn().mockResolvedValue(
      over.config === undefined
        ? {
            id: 'cfg',
            is_active: true,
            elchi_market_id: '500',
            elchi_courier_user_id: null,
          }
        : over.config,
    ),
  };
  svc.userRepo = {
    findOne: jest.fn().mockResolvedValue(over.courier ?? null),
  };
  svc.orderRepo = {
    /**
     * ⚠️ `count` — QOP HAJMI zaxirasi uchun. Chaqiruvchi hajmni bermasa
     * (qayta jo'natish yo'li), servis pochtadagi buyurtmalarni sanaydi.
     * Mockda bo'lmasa `this.orderRepo.count is not a function` chiqadi.
     */
    count: jest.fn().mockResolvedValue(over.postOrderCount ?? 5),
    findOne: jest.fn().mockResolvedValue(
      over.order === undefined
        ? {
            id: 'o-1',
            order_number: 100042,
            status: Order_status.RECEIVED,
            post_id: 'p-1',
            // HAQIQIY jo'natilgan pochta — kuryer biriktirilgan (qop yuboriladi).
            post: {
              id: 'p-1',
              qr_code_token: 'DEFAULT-QOP',
              courier_id: 'elchi-courier',
            },
            // JISMONIY YORLIQDAGI token — Elchi ga `label_token` bolib ketadi.
            qr_code_token: 'PCS-LABEL-XYZ',
            district_id: 'd-1',
            district: { name: 'Chilonzor' },
            address: 'Chilonzor 12',
            where_deliver: Where_deliver.ADDRESS,
            // ATAYLAB FARQLI: `to_be_paid` PCS'da "marketga qarz" ma'nosini
            // bildiradi va yaratilganda 0 bo'ladi. Mijoz `total_price` to'laydi.
            to_be_paid: 0,
            total_price: 250000,
            customer: { name: 'Aliyev Vali', phone_number: '+998901234567' },
            items: [{ quantity: 2, product: { name: 'Futbolka' } }],
          }
        : over.order,
    ),
    update: jest.fn((where: any, patch: any) => {
      orderUpdates.push({ where, patch });
      return Promise.resolve({ affected: 1 });
    }),
    find: jest.fn().mockResolvedValue((over as any).ordersForPreview ?? []),
  };
  svc.shipmentRepo = {
    findOne: jest.fn().mockResolvedValue(over.shipment ?? null),
    create: jest.fn((x: unknown) => ({ ...(x as object) })),
    save: jest.fn((x: any) => {
      savedShipments.push({ ...x });
      return Promise.resolve(x);
    }),
    find: jest.fn().mockResolvedValue((over as any).shipmentsForPost ?? []),
  };
  svc.api = {
    createShipment:
      over.createShipmentImpl ??
      jest.fn().mockResolvedValue({
        shipment_id: '9001',
        qr_code_token: 'tok-abc',
        order_status: 'new',
      }),
    cancelShipment:
      over.cancelShipmentImpl ??
      jest.fn().mockResolvedValue({ shipment_id: '9001', status: 'cancelled' }),
  };
  svc.configService = {
    resolveElchiGeo: jest
      .fn()
      .mockResolvedValue(
        over.geo === undefined
          ? { elchi_district_id: '482', elchi_region_id: '17' }
          : over.geo,
      ),
    isDistrictAllowed: jest.fn((id: string) =>
      Promise.resolve((over.allowedDistricts ?? new Set(['d-1'])).has(id)),
    ),
  };
  svc.activityLog = { log: jest.fn().mockResolvedValue(undefined) };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };

  return { svc, savedShipments, orderUpdates };
}

describe('ElchiShipmentService — kill switch', () => {
  it("sozlama yo'q -> jo'natilmaydi", async () => {
    const { svc } = buildSvc({ config: null });
    await expect(svc.assertElchiDispatchEnabled()).rejects.toThrow(
      /sozlamalari topilmadi/,
    );
  });

  it("master kalit o'chirilgan -> jo'natilmaydi", async () => {
    const { svc } = buildSvc({
      config: { id: 'cfg', is_active: false, elchi_market_id: '500' },
    });
    await expect(svc.assertElchiDispatchEnabled()).rejects.toThrow(
      /o'chirilgan/,
    );
  });

  it('virtual kuryer BLOKLANGAN -> tez tormoz ishlaydi', async () => {
    const { svc } = buildSvc({
      config: {
        id: 'cfg',
        is_active: true,
        elchi_market_id: '500',
        elchi_courier_user_id: 'c-1',
      },
      courier: { id: 'c-1', status: Status.INACTIVE },
    });
    await expect(svc.assertElchiDispatchEnabled()).rejects.toThrow(
      /bloklangan/,
    );
  });

  it("market akkaunti sozlanmagan -> jo'natilmaydi", async () => {
    const { svc } = buildSvc({
      config: { id: 'cfg', is_active: true, elchi_market_id: null },
    });
    await expect(svc.assertElchiDispatchEnabled()).rejects.toThrow(/market/);
  });

  it('hammasi joyida -> config qaytadi', async () => {
    const { svc } = buildSvc({
      config: {
        id: 'cfg',
        is_active: true,
        elchi_market_id: '500',
        elchi_courier_user_id: 'c-1',
      },
      courier: { id: 'c-1', status: Status.ACTIVE },
    });
    await expect(svc.assertElchiDispatchEnabled()).resolves.toMatchObject({
      id: 'cfg',
    });
  });
});

describe('ElchiShipmentService — HUDUD DARVOZASI', () => {
  it('hamma tuman ruxsat etilgan -> o‘tadi', async () => {
    const { svc } = buildSvc({ allowedDistricts: new Set(['d-1', 'd-2']) });
    await expect(
      svc.assertDistrictsAllowedForPost([
        { id: 'o-1', order_number: 1, district_id: 'd-1' },
        { id: 'o-2', order_number: 2, district_id: 'd-2' },
      ]),
    ).resolves.toBeUndefined();
  });

  // ASOSIY INVARIANT: qisman jo'natish YO'Q.
  it('bitta ruxsatsiz tuman BUTUN pochtani bloklaydi', async () => {
    const { svc } = buildSvc({ allowedDistricts: new Set(['d-1']) });

    await expect(
      svc.assertDistrictsAllowedForPost([
        { id: 'o-1', order_number: 1, district_id: 'd-1' },
        {
          id: 'o-2',
          order_number: 2,
          district_id: 'd-9',
          district: { name: 'Yunusobod' },
        },
      ]),
    ).rejects.toThrow(/#2 \(Yunusobod\)/);
  });

  it('tumani belgilanmagan buyurtma ham bloklaydi', async () => {
    const { svc } = buildSvc({ allowedDistricts: new Set(['d-1']) });
    await expect(
      svc.assertDistrictsAllowedForPost([
        { id: 'o-1', order_number: 7, district_id: null },
      ]),
    ).rejects.toThrow(/tuman belgilanmagan/);
  });
});

describe('ElchiShipmentService — dispatch', () => {
  it('posilka yaratiladi va BOSHQARUV Elchiga o‘tadi', async () => {
    const { svc, savedShipments, orderUpdates } = buildSvc();

    const res: any = await svc.createShipmentForOrder('o-1');

    expect(res.elchi_shipment_id).toBe('9001');
    expect(savedShipments[0]).toMatchObject({
      elchi_shipment_id: '9001',
      qr_code_token: 'tok-abc',
      cod_amount_sent: '250000.00',
      last_error: null,
    });
    // Boshqaruv egasi — shundan keyin Rizoda sotish/bekor bloklanadi.
    expect(orderUpdates).toHaveLength(1);
    expect(orderUpdates[0].patch).toEqual({ control_owner: 'elchi' });
  });

  // M3: Elchi sotuv matematikasi `to_be_paid`ni o'qimaydi -> ikki maydon teng
  // bo'lishi SHART, aks holda pul hisobi biz kutgandan boshqacha chiqadi.
  // Bu test bir marta yuz bergan BUG'ni qulflaydi: `to_be_paid` yuborilganda
  // Elchi'ga cod_amount=0 ketib, kuryer mijozdan hech narsa undirmasdi.
  it('cod_amount = total_price (to_be_paid EMAS)', async () => {
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({ createShipmentImpl: createShipment });

    await svc.createShipmentForOrder('o-1');

    const body = createShipment.mock.calls[0][0];
    expect(body.cod_amount).toBe(250000);
    expect(body.cod_amount).not.toBe(0);
  });

  it('subtotal va cod_amount TENG yuboriladi (M3)', async () => {
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({ createShipmentImpl: createShipment });

    await svc.createShipmentForOrder('o-1');

    const body = createShipment.mock.calls[0][0];
    expect(body.cod_amount).toBe(250000);
    expect(body.subtotal).toBe(250000);
    expect(body.external_order_id).toBe('o-1');
    expect(body.district_id).toBe('482');
  });

  it('ayni post uchun allaqachon yuborilgan -> idempotent (API chaqirilmaydi)', async () => {
    const createShipment = jest.fn();
    const { svc, orderUpdates } = buildSvc({
      shipment: {
        order_id: 'o-1',
        post_id: 'p-1',
        elchi_shipment_id: '9001',
      },
      createShipmentImpl: createShipment,
    });

    const res: any = await svc.createShipmentForOrder('o-1');

    expect(res.elchi_shipment_id).toBe('9001');
    expect(createShipment).not.toHaveBeenCalled();
    expect(orderUpdates).toHaveLength(0);
  });

  it('yakunlangan buyurtma jo‘natilmaydi (nomuvofiqlik oldini olish)', async () => {
    const { svc } = buildSvc({
      order: {
        id: 'o-1',
        status: Order_status.SOLD,
        district_id: 'd-1',
        customer: { name: 'A', phone_number: '+998901234567' },
        items: [],
      },
    });

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /yakunlangan/,
    );
  });

  it('tuman ruxsat etilmagan -> dispatch to‘xtaydi (ikkinchi qatlam)', async () => {
    const createShipment = jest.fn();
    const { svc } = buildSvc({ geo: null, createShipmentImpl: createShipment });

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /ruxsat etilmagan/,
    );
    expect(createShipment).not.toHaveBeenCalled();
  });

  it('Elchi javobida shipment_id yo‘q -> aniq xato + boshqaruv O‘TMAYDI', async () => {
    const { svc, orderUpdates, savedShipments } = buildSvc({
      createShipmentImpl: jest.fn().mockResolvedValue({ ok: true }),
    });

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /shipment_id topilmadi/,
    );
    // Boshqaruv Elchi'ga O'TMAYDI — aks holda buyurtma "muallaq" qolardi.
    expect(orderUpdates).toHaveLength(0);
    // Xato posilka yozuviga saqlanadi (qayta jo'natish uchun ko'rinadi).
    expect(savedShipments[savedShipments.length - 1].last_error).toMatch(
      /shipment_id topilmadi/,
    );
  });

  it('mijoz telefoni yo‘q -> jo‘natilmaydi', async () => {
    const { svc } = buildSvc({
      order: {
        id: 'o-1',
        status: Order_status.RECEIVED,
        district_id: 'd-1',
        customer: { name: 'A', phone_number: null },
        items: [],
      },
    });
    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(/telefoni/);
  });
});

describe('ElchiShipmentService — boshqaruvni qaytarib olish', () => {
  it('AVVAL Elchi posilkasi bekor qilinadi, KEYIN boshqaruv bo‘shatiladi', async () => {
    const cancelShipment = jest
      .fn()
      .mockResolvedValue({ shipment_id: '9001', status: 'cancelled' });
    const { svc, orderUpdates } = buildSvc({
      order: { id: 'o-1', order_number: 5, control_owner: 'elchi' },
      shipment: { order_id: 'o-1', elchi_shipment_id: '9001' },
      cancelShipmentImpl: cancelShipment,
    });

    const res: any = await svc.reclaimControl('o-1');

    expect(cancelShipment).toHaveBeenCalledWith('9001');
    expect(res).toMatchObject({ reclaimed: true, elchi_cancelled: true });
    expect(orderUpdates[0].patch).toEqual({ control_owner: null });
  });

  // MUHIM: bekor qilinmasa boshqaruv QAYTARILMAYDI — aks holda ikki tomon
  // bir vaqtda faol bo'lib qoladi va pul ikki daftarda paydo bo'ladi.
  it('Elchi bekor qila olmasa -> boshqaruv QAYTARILMAYDI', async () => {
    const { svc, orderUpdates } = buildSvc({
      order: { id: 'o-1', order_number: 5, control_owner: 'elchi' },
      shipment: { order_id: 'o-1', elchi_shipment_id: '9001' },
      cancelShipmentImpl: jest
        .fn()
        .mockRejectedValue(new Error('409 yetkazib bo‘lingan')),
    });

    await expect(svc.reclaimControl('o-1')).rejects.toThrow(/qaytarilmadi/);
    expect(orderUpdates).toHaveLength(0);
  });

  it('force -> boshqaruv tortib olinadi va NOMUVOFIQLIK belgilanadi', async () => {
    const { svc, orderUpdates, savedShipments } = buildSvc({
      order: { id: 'o-1', order_number: 5, control_owner: 'elchi' },
      shipment: { order_id: 'o-1', elchi_shipment_id: '9001' },
      cancelShipmentImpl: jest
        .fn()
        .mockRejectedValue(new Error('Elchi API ishlamayapti')),
    });

    const res: any = await svc.reclaimControl('o-1', undefined, {
      force: true,
    });

    expect(res.reclaimed).toBe(true);
    expect(res.elchi_cancelled).toBe(false);
    expect(orderUpdates[0].patch).toEqual({ control_owner: null });
    expect(savedShipments[0].mismatch_at).toBeGreaterThan(0);
    expect(savedShipments[0].mismatch_reason).toMatch(/Majburiy/);
  });

  it('allaqachon Rizo nazoratida -> hech narsa qilinmaydi', async () => {
    const cancelShipment = jest.fn();
    const { svc, orderUpdates } = buildSvc({
      order: { id: 'o-1', control_owner: null },
      cancelShipmentImpl: cancelShipment,
    });

    const res: any = await svc.reclaimControl('o-1');

    expect(res.reclaimed).toBe(true);
    expect(cancelShipment).not.toHaveBeenCalled();
    expect(orderUpdates).toHaveLength(0);
  });
});

describe('ElchiShipmentService — DARVOZA oldindan tekshiruvi (P5b)', () => {
  it('hammasi ruxsat etilgan -> bloklangan yo‘q', async () => {
    const { svc } = buildSvc({
      allowedDistricts: new Set(['d-1']),
      ordersForPreview: [
        {
          id: 'o-1',
          order_number: 1,
          district_id: 'd-1',
          customer: { name: 'A', phone_number: '+998901234567' },
        },
        {
          id: 'o-2',
          order_number: 2,
          district_id: 'd-1',
          customer: { name: 'A', phone_number: '+998901234567' },
        },
      ],
    });

    const res: any = await svc.previewGate(['o-1', 'o-2']);

    expect(res).toMatchObject({ total: 2, allowed: 2 });
    expect(res.blocked).toHaveLength(0);
  });

  // Oldindan tekshiruv XATO TASHLAMAYDI — u faqat ma'lumot. Operator
  // muammoni jo'natishdan OLDIN ko'radi.
  it('bloklanganlar ro‘yxat bo‘lib qaytadi (xato tashlanmaydi)', async () => {
    const { svc } = buildSvc({
      allowedDistricts: new Set(['d-1']),
      ordersForPreview: [
        {
          id: 'o-1',
          order_number: 1,
          district_id: 'd-1',
          customer: { name: 'A', phone_number: '+998901234567' },
        },
        {
          id: 'o-2',
          order_number: 2,
          district_id: 'd-9',
          district: { name: 'Yunusobod' },
          customer: { name: 'A', phone_number: '+998901234567' },
        },
      ],
    });

    const res: any = await svc.previewGate(['o-1', 'o-2']);

    expect(res.total).toBe(2);
    expect(res.allowed).toBe(1);
    expect(res.blocked).toEqual([
      { order_id: 'o-2', label: '#2', district_name: 'Yunusobod' },
    ]);
  });

  it('bo‘sh ro‘yxat -> so‘rov yuborilmaydi', async () => {
    const { svc } = buildSvc();
    const res: any = await svc.previewGate([]);
    expect(res).toEqual({
      total: 0,
      allowed: 0,
      blocked: [],
      invalid_customers: [],
      invalid_labels: [],
      previous_shipments: [],
    });
    expect(svc.orderRepo.find).not.toHaveBeenCalled();
  });

  // Oldindan tekshiruv va haqiqiy guard AYNI mantiqni ishlatishi shart —
  // aks holda UI "joyida" deb ko'rsatib, jo'natishda xato chiqardi.
  it('oldindan tekshiruv va guard bir xil natija beradi', async () => {
    const orders = [
      {
        id: 'o-1',
        order_number: 1,
        district_id: 'd-9',
        district: { name: 'X' },
      },
    ];
    const { svc } = buildSvc({
      allowedDistricts: new Set(['d-1']),
      ordersForPreview: orders,
    });

    const preview: any = await svc.previewGate(['o-1']);
    expect(preview.blocked).toHaveLength(1);

    await expect(svc.assertDistrictsAllowedForPost(orders)).rejects.toThrow(
      /#1 \(X\)/,
    );
  });
});

describe('ElchiShipmentService — jo‘natish holati (P5b)', () => {
  it('yetgan va yetmagan buyurtmalar sanaladi', async () => {
    const { svc } = buildSvc({
      shipmentsForPost: [
        {
          order_id: 'o-1',
          elchi_shipment_id: '9001',
          last_error: null,
          send_attempts: 1,
        },
        {
          order_id: 'o-2',
          elchi_shipment_id: null,
          last_error: 'Elchi 503',
          send_attempts: 2,
        },
        {
          order_id: 'o-3',
          elchi_shipment_id: '9003',
          last_error: null,
          send_attempts: 1,
        },
      ],
    });

    const res: any = await svc.getDispatchStatusForPost('p-1');

    expect(res).toMatchObject({ total: 3, delivered: 2, failed: 1 });
    // Xato matni UI'da ko'rsatiladi — operator sababni bilishi kerak.
    expect(res.items.find((i: any) => i.order_id === 'o-2').last_error).toBe(
      'Elchi 503',
    );
  });

  it('posilka yo‘q -> nollar', async () => {
    const { svc } = buildSvc({ shipmentsForPost: [] });
    const res: any = await svc.getDispatchStatusForPost('p-1');
    expect(res).toMatchObject({ total: 0, delivered: 0, failed: 0 });
  });
});

/**
 * YORLIQ TOKENI — ELCHI SKANERIDA ISHLASHI UCHUN (real sinovda topilgan bug).
 *
 * ⚠️ NIMA BUZILGAN EDI. `label_token` UMUMAN YUBORILMASDI. Elchi o'z
 * tasodifiy `qr_code_token` ini yaratardi, jismoniy yorliqda esa BIZNING
 * tokenimiz turardi. Elchi ning "Kiruvchi buyurtmalar" ekranida operator
 * qopdagi yorliqni skanerlaganda Elchi uni ro'yxatida topa OLMASDI va
 * "topilmadi" deb javob berardi — ya'ni posilkalarni skaner bilan qabul
 * qilish UMUMAN ishlamasdi.
 *
 * Mexanizm Elchi da allaqachon bor edi (`label_token` -> buyurtmaning
 * `qr_code_token` i), biz uzatmagandik.
 */
describe('⭐ createShipmentForOrder — yorliq tokeni (label_token)', () => {
  it('⭐ `label_token` = PCS yorliq tokeni yuboriladi', async () => {
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({ createShipmentImpl: createShipment });

    await svc.createShipmentForOrder('o-1');

    const body = createShipment.mock.calls[0][0];
    expect(body.label_token).toBe('PCS-LABEL-XYZ');
  });

  it('⭐ AYNI qiymat — bizning skanerimiz ham shuni izlaydi', async () => {
    /**
     * Boshqa qiymat yuborilsa muammo shunchaki ikkinchi tomonga ko'chardi:
     * Elchi skaneri ishlardi, bizniki esa yo'q.
     */
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({
      createShipmentImpl: createShipment,
      order: {
        id: 'o-1',
        order_number: 7,
        status: Order_status.RECEIVED,
        post_id: 'p-1',
        district_id: 'd-1',
        district: { name: 'Chilonzor' },
        where_deliver: Where_deliver.CENTER,
        to_be_paid: 0,
        total_price: 100000,
        customer: { name: 'Test', phone_number: '+998901112233' },
        items: [],
        qr_code_token: 'BOSHQA-TOKEN-999',
      },
    });

    await svc.createShipmentForOrder('o-1');

    expect(createShipment.mock.calls[0][0].label_token).toBe(
      'BOSHQA-TOKEN-999',
    );
  });

  it('token bo`sh bo`lsa `undefined` — bo`sh satr YUBORILMAYDI', async () => {
    /**
     * Bo'sh satr yuborilsa Elchi uni "token berilgan" deb qabul qilib,
     * noyoblik tekshiruvini bo'sh qiymat bo'yicha bajarardi va ikkinchi
     * posilkada 409 chiqardi. `undefined` esa "token yo'q" degani.
     */
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({
      createShipmentImpl: createShipment,
      order: {
        id: 'o-1',
        order_number: 8,
        status: Order_status.RECEIVED,
        post_id: 'p-1',
        district_id: 'd-1',
        district: { name: 'Chilonzor' },
        where_deliver: Where_deliver.CENTER,
        to_be_paid: 0,
        total_price: 100000,
        customer: { name: 'Test', phone_number: '+998901112233' },
        items: [],
        qr_code_token: '   ',
      },
    });

    await svc.createShipmentForOrder('o-1');

    expect(createShipment.mock.calls[0][0].label_token).toBeUndefined();
  });
});

/**
 * QOP (batch) MA'LUMOTI — Elchi kiruvchi ekranida guruhlash va qop
 * yorlig'ini skanerlash uchun.
 *
 * ⚠️ NEGA KERAK. Elchi operatori 12 posilkani BITTALAB skanerlashga majbur
 * edi, va "12 kelayotgan edi, 11 yetdi" holatini KO'RMASDI. Endi qop
 * ustidagi umumiy yorliq bitta skan bilan butun qopni qabul qiladi.
 */
describe('⭐ createShipmentForOrder — qop (batch) ma`lumoti', () => {
  const callBody = (mock: jest.Mock) => mock.mock.calls[0][0];

  it('⭐ `batch_label_token` = POCHTA stikeridagi token', async () => {
    /**
     * ⚠️ Aynan `post.qr_code_token` — bizning pochta stikerida chop
     * etiladigan token. Boshqa qiymat yuborilsa Elchi operatori
     * skanerlagan yorliq mos kelmasdi.
     */
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({
      createShipmentImpl: createShipment,
      order: {
        id: 'o-1',
        order_number: 11,
        status: Order_status.RECEIVED,
        post_id: 'post-77',
        post: {
          id: 'post-77',
          qr_code_token: 'QOP-STIKER-77',
          courier_id: 'elchi-courier',
        },
        district_id: 'd-1',
        district: { name: 'Chilonzor' },
        where_deliver: Where_deliver.CENTER,
        to_be_paid: 0,
        total_price: 100000,
        customer: { name: 'Test', phone_number: '+998901112233' },
        items: [],
        qr_code_token: 'PCS-LABEL-11',
      },
    });

    await svc.createShipmentForOrder('o-1', undefined, { size: 12 });

    const body = callBody(createShipment);
    expect(body.batch_label_token).toBe('QOP-STIKER-77');
    expect(body.batch_ref).toBe('post-77');
    expect(body.batch_size).toBe(12);
    // Posilka yorlig'i ALOHIDA maydon — ikkisi aralashmasligi kerak.
    expect(body.label_token).toBe('PCS-LABEL-11');
  });

  it('pochta tokeni yo`q bo`lsa `undefined` — bo`sh satr yuborilmaydi', async () => {
    /**
     * Bo'sh satr yuborilsa Elchi tomonida barcha qopsiz posilkalar BITTA
     * soxta qopga yig'ilib qolardi — va qop skani ularning hammasini
     * qabul qilib yuborardi.
     */
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({
      createShipmentImpl: createShipment,
      order: {
        id: 'o-1',
        order_number: 12,
        status: Order_status.RECEIVED,
        post_id: 'post-78',
        post: {
          id: 'post-78',
          qr_code_token: '   ',
          courier_id: 'elchi-courier',
        },
        district_id: 'd-1',
        district: { name: 'Chilonzor' },
        where_deliver: Where_deliver.CENTER,
        to_be_paid: 0,
        total_price: 100000,
        customer: { name: 'Test', phone_number: '+998901112233' },
        items: [],
        qr_code_token: 'PCS-LABEL-12',
      },
    });

    await svc.createShipmentForOrder('o-1', undefined, { size: 3 });

    expect(callBody(createShipment).batch_label_token).toBeUndefined();
    // `batch_ref` esa qoladi — guruhlash pochta id'si bilan ham ishlaydi.
    expect(callBody(createShipment).batch_ref).toBe('post-78');
  });

  it('⭐ QORALAMA pochta (kuryer YO`Q) -> qop UMUMAN yuborilmaydi (#436)', async () => {
    /**
     * ⚠️ E2E #436. Buyurtma qoralama pochtada bo'lsa (status=new, kuryer
     * biriktirilmagan), o'sha qoralamaning tokeni yuborilardi — lekin
     * jismoniy yorliqda HAQIQIY jo'natilgan pochtaning tokeni turadi.
     * Elchi operatori skanerlaganda "topilmadi" derdi. Endi kuryersiz
     * pochta uchun qop MA'LUMOTI umuman yuborilmaydi.
     */
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({
      createShipmentImpl: createShipment,
      order: {
        id: 'o-1',
        order_number: 13,
        status: Order_status.RECEIVED,
        post_id: 'draft-post',
        // QORALAMA: courier_id YO'Q.
        post: {
          id: 'draft-post',
          qr_code_token: 'DRAFT-TOKEN',
          courier_id: null,
        },
        district_id: 'd-1',
        district: { name: 'Chilonzor' },
        where_deliver: Where_deliver.CENTER,
        to_be_paid: 0,
        total_price: 100000,
        customer: { name: 'Test', phone_number: '+998901112233' },
        items: [],
        qr_code_token: 'PCS-LABEL-13',
      },
    });

    await svc.createShipmentForOrder('o-1', undefined, { size: 5 });

    const body = callBody(createShipment);
    expect(body.batch_label_token).toBeUndefined(); // qoralama tokeni YUBORILMAYDI
    expect(body.batch_ref).toBeUndefined();
    expect(body.batch_size).toBeUndefined();
    // Posilkaning O'Z yorlig'i esa baribir ketadi (yakka qabul qilinadi).
    expect(body.label_token).toBe('PCS-LABEL-13');
  });

  it('⭐ qop hajmi berilmasa POCHTADAN sanaladi (qayta jo`natish yo`li)', async () => {
    /**
     * ⚠️ NEGA ZAXIRA KERAK. Asosiy yo'l (`dispatchOrdersToElchi`) hajmni
     * uzatadi, lekin QAYTA JO'NATISH bitta buyurtma bilan chaqiriladi va
     * hajmni BILMAYDI. Zaxira bo'lmasa o'sha buyurtma Elchi tomonida
     * `batch_size = null` bo'lib qolardi — bitta qopdagi buyurtmalar HAR
     * XIL hajm ko'rsatardi va "11/12" hisobi ishonchsiz bo'lardi.
     *
     * Bu real jo'natishda ko'rindi: `dispatch-retry` dan keyin Elchi
     * bazasida `external_batch_size` bo'sh qoldi.
     */
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({
      createShipmentImpl: createShipment,
      postOrderCount: 7,
    });

    await svc.createShipmentForOrder('o-1');

    expect(callBody(createShipment).batch_size).toBe(7);
  });

  it('BERILGAN hajm ustun — pochtadan sanalmaydi', async () => {
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({
      createShipmentImpl: createShipment,
      postOrderCount: 7,
    });

    await svc.createShipmentForOrder('o-1', undefined, { size: 12 });

    // Chaqiruvchi aytgan son ANIQROQ: u aynan jo'natilayotganlarni biladi.
    expect(callBody(createShipment).batch_size).toBe(12);
  });

  it('⭐ pochta bo`sh bo`lsa `undefined` — 0 YUBORILMAYDI', async () => {
    /**
     * 0 "qopda nol posilka" degan ma'noli da'vo bo'lardi va Elchi
     * "hech narsa yetmadi" deb ko'rsatardi.
     */
    const createShipment = jest.fn().mockResolvedValue({ shipment_id: '9001' });
    const { svc } = buildSvc({
      createShipmentImpl: createShipment,
      postOrderCount: 0,
    });

    await svc.createShipmentForOrder('o-1');

    expect(callBody(createShipment).batch_size).toBeUndefined();
  });
});

/**
 * POCHTA KURYERI VA VILOYAT (2026-12-08).
 */
describe('createShipmentForOrder — pochta kuryeri va region_id', () => {
  const ELCHI_CONFIG = {
    id: 'cfg',
    is_active: true,
    elchi_market_id: '500',
    elchi_courier_user_id: 'elchi-courier',
  };

  it("pochta boshqa kuryerga o'tkazilgan -> Elchi'ga jo'natilMAYDI", async () => {
    const { svc } = buildSvc({
      config: ELCHI_CONFIG,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
      order: {
        id: 'o-1',
        status: Order_status.ON_THE_ROAD,
        post_id: 'p-1',
        post: { id: 'p-1', courier_id: 'oddiy-kuryer' },
        district_id: 'd-1',
        customer: { name: 'Vali', phone_number: '+998901234567' },
        items: [],
      },
    });

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /Elchi kuryerida emas/,
    );
    expect(svc.api.createShipment).not.toHaveBeenCalled();
  });

  it('pochta Elchi kuryerida -> jo‘natiladi', async () => {
    const { svc } = buildSvc({
      config: ELCHI_CONFIG,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
    });

    await svc.createShipmentForOrder('o-1');

    expect(svc.api.createShipment).toHaveBeenCalled();
  });

  /**
   * Bizdagi `elchi_region_id` — GEOGRAFIK viloyat. Elchi raqamli
   * `region_id` ni so'zsiz ishlatadi va tumanning xizmat viloyatini
   * (`assigned_region`) chetlab o'tadi. Shu bois yuborilmaydi.
   */
  it('`region_id` Elchi’ga YUBORILMAYDI (viloyatni Elchi tumandan aniqlaydi)', async () => {
    const { svc } = buildSvc();

    await svc.createShipmentForOrder('o-1');

    const body = (svc.api.createShipment as jest.Mock).mock.calls[0][0];
    expect(body).not.toHaveProperty('region_id');
    expect(body.district_id).toBe('482');
  });
});

/**
 * qabul-1 (P0) + qop-3 — POCHTA DARVOZASI `sendPost` ichida.
 *
 * Ilgari pochta faqat tuman darvozasidan o'tardi; integratsiya o'chiq,
 * market sozlanmagan yoki mijoz telefoni buzuq bo'lsa ham pochta jo'natilib,
 * posilka Elchi'da yaratilmay qolardi («11/12»). Endi hammasi jo'natishdan
 * OLDIN, «hammasi yoki hech biri» qoidasi bilan tekshiriladi.
 */
describe('assertPostDispatchable — pochta darvozasi (qabul-1, qop-3)', () => {
  const readyConfig = {
    id: 'cfg',
    is_active: true,
    elchi_market_id: '500',
    elchi_courier_user_id: 'elchi-courier',
  };
  const okOrder = (over: Record<string, unknown> = {}) => ({
    id: 'o-1',
    order_number: 1,
    district_id: 'd-1',
    customer: { name: 'Aliyev Vali', phone_number: '+998901234567' },
    ...over,
  });

  it('hammasi joyida -> config qaytadi', async () => {
    const { svc } = buildSvc({
      config: readyConfig,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [
        okOrder(),
        // Elchi qabul qiladigan boshqa shakl ham o'tadi.
        okOrder({
          id: 'o-2',
          order_number: 2,
          customer: { name: 'Vali', phone_number: '90 123 45 67' },
        }),
      ]),
    ).resolves.toMatchObject({ id: 'cfg' });
  });

  it("SF9: yorliq QR'i Elchi `label_token` formatiga mos emas -> pochta jo'natilmaydi", async () => {
    const { svc } = buildSvc({
      config: readyConfig,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [
        okOrder({ qr_code_token: 'a1b2c3d4e5f6a1b2c3d4e5f6' }),
        okOrder({ id: 'o-2', order_number: 2, qr_code_token: 'ABC 12/3' }),
      ]),
    ).rejects.toThrow(/#2 \(yorliq QR'i Elchi formatiga mos emas/);
  });

  it("⭐ Elchi'da avvalgi posilkasi BEKOR qilingan buyurtma -> pochta jo'natilmaydi (Elchi eskisini qaytarardi)", async () => {
    const { svc } = buildSvc({
      config: readyConfig,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
      shipmentsForPost: [
        {
          order_id: 'o-2',
          elchi_shipment_id: '777',
          elchi_status: 'cancelled',
        },
      ],
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [
        okOrder(),
        okOrder({ id: 'o-2', order_number: 2 }),
      ]),
    ).rejects.toThrow(
      /#2 \(Elchi'da bu buyurtmaning avvalgi posilkasi bor \(№777, holat «cancelled»\)/,
    );
  });

  it('avvalgi posilka `new` yoki holati noma’lum -> darvoza to‘smaydi', async () => {
    const { svc } = buildSvc({
      config: readyConfig,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
      shipmentsForPost: [
        { order_id: 'o-1', elchi_shipment_id: '701', elchi_status: 'New' },
        { order_id: 'o-2', elchi_shipment_id: '702', elchi_status: null },
        { order_id: 'o-3', elchi_shipment_id: null, elchi_status: null },
      ],
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [
        okOrder(),
        okOrder({ id: 'o-2', order_number: 2 }),
        okOrder({ id: 'o-3', order_number: 3 }),
      ]),
    ).resolves.toMatchObject({ id: 'cfg' });
  });

  it('SF9: odatdagi hex token va bo‘sh token darvozadan o‘tadi', async () => {
    const { svc } = buildSvc({
      config: readyConfig,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [
        okOrder({ qr_code_token: 'a1b2c3d4e5f6a1b2c3d4e5f6' }),
        okOrder({ id: 'o-2', order_number: 2, qr_code_token: '' }),
      ]),
    ).resolves.toMatchObject({ id: 'cfg' });
  });

  it("integratsiya o'chiq -> pochta JO'NATILMAYDI (ilgari o'tib ketardi)", async () => {
    const { svc } = buildSvc({
      config: { ...readyConfig, is_active: false },
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [okOrder()]),
    ).rejects.toThrow(/o'chirilgan/);
  });

  it("market akkaunti yo'q -> pochta jo'natilmaydi", async () => {
    const { svc } = buildSvc({
      config: { ...readyConfig, elchi_market_id: null },
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [okOrder()]),
    ).rejects.toThrow(/market/);
  });

  it("vakil-kuryer biriktirilmagan -> jo'natilmaydi (auto-retry ishlamasdi)", async () => {
    const { svc } = buildSvc({
      config: { ...readyConfig, elchi_courier_user_id: null },
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [okOrder()]),
    ).rejects.toThrow(/vakil-kuryeri biriktirilmagan/);
  });

  it("boshqa kuryer tanlangan -> jo'natilmaydi", async () => {
    const { svc } = buildSvc({
      config: readyConfig,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
    });
    await expect(
      svc.assertPostDispatchable('other-courier', [okOrder()]),
    ).rejects.toThrow(/vakil-kuryer emas/);
  });

  // qop-3 holati: 12 buyurtmadan bittasining telefoni '90-123'.
  it("bitta buzuq telefon BUTUN pochtani bloklaydi va sababi ko'rinadi", async () => {
    const { svc } = buildSvc({
      config: readyConfig,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
    });
    const orders = Array.from({ length: 11 }, (_, i) =>
      okOrder({ id: `o-${i}`, order_number: 100 + i }),
    );
    orders.push(
      okOrder({
        id: 'o-bad',
        order_number: 777,
        customer: { name: 'Ali', phone_number: '90-123' },
      }),
    );
    await expect(
      svc.assertPostDispatchable('elchi-courier', orders),
    ).rejects.toThrow(/#777 \(mijoz telefoni noto'g'ri \(90-123\)/);
  });

  it("mijoz ismi bo'sh -> bloklanadi", async () => {
    const { svc } = buildSvc({
      config: readyConfig,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [
        okOrder({ customer: { name: ' ', phone_number: '+998901234567' } }),
      ]),
    ).rejects.toThrow(/#1 \(mijoz ismi yo'q\)/);
  });

  it('tuman darvozasi ham shu yerda ishlaydi', async () => {
    const { svc } = buildSvc({
      config: readyConfig,
      courier: { id: 'elchi-courier', status: Status.ACTIVE },
      allowedDistricts: new Set(['d-1']),
    });
    await expect(
      svc.assertPostDispatchable('elchi-courier', [
        okOrder({ district_id: 'd-9', district: { name: 'Yunusobod' } }),
      ]),
    ).rejects.toThrow(/Yunusobod/);
  });
});

/**
 * qabul-1 (P0) — QATOR POCHTA BILAN BIR TRANZAKSIYADA.
 *
 * Holat: 100 buyurtmali pochta, fon tsikli 40-buyurtmada deploy tufayli
 * to'xtaydi. Ilgari qolgan 60 tasining qatori umuman yo'q edi va ularni
 * hech kim yubormasdi. Endi hammasining qatori tranzaksiyada yaratiladi —
 * auto-retry qatorlardan boshlaydi va qolganini o'zi yuboradi.
 */
describe('prepareShipmentRows — qator oldindan (qabul-1)', () => {
  const manager = (existing: Array<{ id: string; order_id: string }>) => {
    const created: any[] = [];
    const updates: any[] = [];
    const m: any = {
      find: jest.fn().mockResolvedValue(existing),
      update: jest.fn((_e: unknown, where: unknown, patch: unknown) => {
        updates.push({ where, patch });
        return Promise.resolve({ affected: existing.length });
      }),
      create: jest.fn((_e: unknown, data: any) => ({ ...data })),
      save: jest.fn((_e: unknown, rows: Array<Record<string, unknown>>) => {
        created.push(...rows);
        return Promise.resolve(rows);
      }),
    };
    return { m, created, updates };
  };

  it('100 buyurtmaning hammasiga navbatdagi qator yaratiladi', async () => {
    const { svc } = buildSvc();
    const { m, created } = manager([]);
    const ids = Array.from({ length: 100 }, (_, i) => `o-${i}`);

    await svc.prepareShipmentRows(m, ids, 'post-new');

    expect(created).toHaveLength(100);
    expect(created[0]).toEqual({
      order_id: 'o-0',
      post_id: 'post-new',
      send_attempts: 0,
    });
    // Hech biri hali "yetdi" emas — auto-retry navbatida (elchi id yo'q).
    expect(created.every((row) => !row.elchi_shipment_id)).toBe(true);
  });

  it('eski qator (avvalgi jo`natish) yangi urinish uchun tozalanadi', async () => {
    const { svc } = buildSvc();
    const { m, created, updates } = manager([{ id: 'row-1', order_id: 'o-1' }]);

    await svc.prepareShipmentRows(m, ['o-1', 'o-2'], 'post-new');

    expect(updates).toHaveLength(1);
    expect(updates[0].patch).toMatchObject({
      post_id: 'post-new',
      elchi_shipment_id: null,
      elchi_status: null,
      send_attempts: 0,
      last_error: null,
      // Koordinator review nit: avvalgi urinishning nomuvofiqligi tozalanadi.
      mismatch_at: null,
      mismatch_reason: null,
    });
    // SF12: Elchi'dagi eski qop ma'lumoti ATAYLAB qoladi.
    expect(updates[0].patch).not.toHaveProperty('elchi_batch_ref');
    // Faqat qatori yo'q buyurtma uchun yangi qator.
    expect(created.map((row) => row.order_id)).toEqual(['o-2']);
  });

  it("bo'sh ro'yxat -> bazaga so'rov yo'q", async () => {
    const { svc } = buildSvc();
    const { m } = manager([]);
    await svc.prepareShipmentRows(m, [], 'post-new');
    expect(m.find).not.toHaveBeenCalled();
  });
});

/**
 * qop-3 — keyin (qayta jo'natish / auto-retry) tekshiruvda yiqilgan
 * buyurtma ko'rinadi: qator yaratiladi, sabab `last_error` da, urinish
 * sanaladi. Ilgari xato qatordan OLDIN otilib, buyurtma hech qayerda
 * ko'rinmasdi va UI cheksiz «navbatda» turardi.
 */
describe('createShipmentForOrder — tekshiruv xatosi qatorga yoziladi (qop-3)', () => {
  it("buzuq telefon -> Elchi'ga so'rov yo'q, sabab qatorda, urinish sanaladi", async () => {
    const createShipment = jest.fn();
    const { svc, savedShipments } = buildSvc({
      createShipmentImpl: createShipment,
      order: {
        id: 'o-1',
        status: Order_status.ON_THE_ROAD,
        post_id: 'p-1',
        district_id: 'd-1',
        customer: { name: 'Ali', phone_number: '90-123' },
        items: [],
      },
    });

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /mijoz telefoni noto'g'ri/,
    );
    expect(createShipment).not.toHaveBeenCalled();
    expect(savedShipments).toHaveLength(1);
    expect(savedShipments[0]).toMatchObject({
      order_id: 'o-1',
      post_id: 'p-1',
      elchi_shipment_id: null,
      send_attempts: 1,
    });
    expect(savedShipments[0].last_error).toMatch(/90-123/);
  });

  it("SF9: yorliq tokeni Elchi formatiga mos emas -> Elchi'ga so'rov yo'q, sabab qatorda", async () => {
    const createShipment = jest.fn();
    const { svc, savedShipments } = buildSvc({
      createShipmentImpl: createShipment,
      order: {
        id: 'o-1',
        status: Order_status.ON_THE_ROAD,
        post_id: 'p-1',
        district_id: 'd-1',
        customer: { name: 'Ali', phone_number: '+998901234567' },
        qr_code_token: 'tashqi:QR/77',
        items: [],
      },
    });

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /yorliq QR'i Elchi formatiga mos emas/,
    );
    expect(createShipment).not.toHaveBeenCalled();
    expect(savedShipments[0]).toMatchObject({ send_attempts: 1 });
    expect(savedShipments[0].last_error).toMatch(/tashqi:QR\/77/);
  });

  it("ruxsatsiz tuman -> sabab qatorda (jo'natish holatida ko'rinadi)", async () => {
    const { svc, savedShipments } = buildSvc({ geo: null });
    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /ruxsat etilmagan/,
    );
    expect(savedShipments[0].last_error).toMatch(/Chilonzor/);
  });
});

describe('DARVOZA oldindan tekshiruvi — mijoz (qop-3)', () => {
  it('buzuq telefonli buyurtma `invalid_customers` da qaytadi', async () => {
    const { svc } = buildSvc({
      ordersForPreview: [
        {
          id: 'o-1',
          order_number: 1,
          district_id: 'd-1',
          customer: { name: 'A', phone_number: '+998901234567' },
        },
        {
          id: 'o-2',
          order_number: 2,
          district_id: 'd-1',
          customer: { name: 'B', phone_number: '12345' },
        },
      ],
    });

    const res: any = await svc.previewGate(['o-1', 'o-2']);

    expect(res.total).toBe(2);
    expect(res.allowed).toBe(1);
    expect(res.blocked).toEqual([]);
    expect(res.invalid_customers).toEqual([
      expect.objectContaining({ order_id: 'o-2', label: '#2' }),
    ]);
    expect(res.invalid_labels).toEqual([]);
  });

  it('SF9: Elchi formatiga mos kelmaydigan yorliq `invalid_labels` da, `allowed` dan chiqadi', async () => {
    const { svc } = buildSvc({
      ordersForPreview: [
        {
          id: 'o-1',
          order_number: 1,
          district_id: 'd-1',
          qr_code_token: 'a1b2c3d4e5f6a1b2c3d4e5f6',
          customer: { name: 'A', phone_number: '+998901234567' },
        },
        {
          id: 'o-2',
          order_number: 2,
          district_id: 'd-1',
          qr_code_token: 'qisqa',
          customer: { name: 'B', phone_number: '+998901234568' },
        },
      ],
    });

    const res: any = await svc.previewGate(['o-1', 'o-2']);

    expect(res.allowed).toBe(1);
    expect(res.invalid_customers).toEqual([]);
    expect(res.invalid_labels).toEqual([
      expect.objectContaining({
        order_id: 'o-2',
        label: '#2',
        reason: expect.stringContaining('qisqa'),
      }),
    ]);
    expect(res.previous_shipments).toEqual([]);
    // Token tekshiruv uchun o'qiladi.
    expect(svc.orderRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.arrayContaining(['qr_code_token']),
      }),
    );
  });
});

describe('DARVOZA oldindan tekshiruvi — Elchi’da avvalgi posilka', () => {
  it('`new` dan boshqa holatdagi avvalgi posilka `previous_shipments` da, `allowed` dan chiqadi', async () => {
    const { svc } = buildSvc({
      ordersForPreview: [
        {
          id: 'o-1',
          order_number: 1,
          district_id: 'd-1',
          qr_code_token: 'a1b2c3d4e5f6a1b2c3d4e5f6',
          customer: { name: 'A', phone_number: '+998901234567' },
        },
        {
          id: 'o-2',
          order_number: 2,
          district_id: 'd-1',
          qr_code_token: 'b1b2c3d4e5f6a1b2c3d4e5f6',
          customer: { name: 'B', phone_number: '+998901234568' },
        },
      ],
      shipmentsForPost: [
        {
          order_id: 'o-2',
          elchi_shipment_id: '777',
          elchi_status: 'returned_to_market',
        },
      ],
    });

    const res: any = await svc.previewGate(['o-1', 'o-2']);

    expect(res.allowed).toBe(1);
    expect(res.previous_shipments).toEqual([
      expect.objectContaining({
        order_id: 'o-2',
        label: '#2',
        reason: expect.stringContaining('returned_to_market'),
      }),
    ]);
  });
});

/**
 * Koordinator review SF12 — qayta jo'natishda qop QR'i. Elchi
 * `external_order_id` bo'yicha idempotent: buyurtma boshqa pochtada qayta
 * jo'natilsa mavjud posilkani ESKI qopi bilan qaytaradi va yangi qop
 * yorlig'ini skanerlagan operator uni ko'rmaydi.
 */
describe('createShipmentForOrder — qop mosligi (SF12)', () => {
  const redispatchRow = (elchiBatchRef: string | null) => ({
    id: 's-1',
    order_id: 'o-1',
    post_id: 'p-1',
    elchi_shipment_id: null,
    elchi_batch_ref: elchiBatchRef,
    send_attempts: 0,
    mismatch_at: null,
    mismatch_reason: null,
  });
  const idempotentReply = () =>
    jest.fn().mockResolvedValue({
      shipment_id: '9001',
      idempotent: true,
      qr_code_token: 'PCS-LABEL-XYZ',
      order_status: 'new',
    });

  it('yangi posilka -> Elchi olgan qop eslab qolinadi', async () => {
    const { svc, savedShipments } = buildSvc({
      createShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        qr_code_token: 'PCS-LABEL-XYZ',
      }),
    });

    await svc.createShipmentForOrder('o-1');

    const last = savedShipments[savedShipments.length - 1];
    expect(last.elchi_batch_ref).toBe('p-1');
    expect(last.mismatch_reason ?? null).toBeNull();
  });

  it('⭐ idempotent javob, Elchi’dagi qop BOSHQA -> «Qop mos emas» nomuvofiqligi, eski qop saqlanadi', async () => {
    const { svc, savedShipments } = buildSvc({
      shipment: redispatchRow('old-post-1234'),
      createShipmentImpl: idempotentReply(),
    });

    await svc.createShipmentForOrder('o-1');

    const last = savedShipments[savedShipments.length - 1];
    expect(last.elchi_shipment_id).toBe('9001');
    expect(last.mismatch_at).toEqual(expect.any(Number));
    expect(last.mismatch_reason).toMatch(/Qop mos emas/);
    expect(last.mismatch_reason).toContain('old-post');
    expect(last.elchi_batch_ref).toBe('old-post-1234');
    expect(svc.logger.error).toHaveBeenCalledWith(
      expect.stringContaining('ELCHI BATCH MISMATCH'),
    );
  });

  it('idempotent javob, ayni qop (javobi yo‘qolgan avvalgi urinish) -> nomuvofiqlik yo‘q', async () => {
    const { svc, savedShipments } = buildSvc({
      shipment: redispatchRow('p-1'),
      createShipmentImpl: idempotentReply(),
    });

    await svc.createShipmentForOrder('o-1');

    const last = savedShipments[savedShipments.length - 1];
    expect(last.mismatch_reason).toBeNull();
    expect(last.elchi_batch_ref).toBe('p-1');
  });

  /**
   * Koordinator (#1148): Elchi'da BEKOR qilingan buyurtma Rizo'da qayta
   * ochilib yangi pochtada jo'natilsa, Elchi eski posilkani qaytaradi.
   * Boshqaruv Elchi'ga berilsa solishtiruv buyurtmani yana bekor qilardi.
   */
  it('⭐ idempotent ESKI posilka (cancelled, boshqa qop) -> boshqaruv Elchi’ga BERILMAYDI, nomuvofiqlik, auto-retry to‘xtaydi', async () => {
    const { svc, savedShipments, orderUpdates } = buildSvc({
      shipment: redispatchRow('old-post-1234'),
      createShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '777',
        idempotent: true,
        qr_code_token: 'PCS-LABEL-XYZ',
        order_status: 'cancelled',
      }),
    });

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /avvalgi posilkasi bor \(№777, holat «cancelled»\)/,
    );

    expect(orderUpdates).toHaveLength(0);
    const last = savedShipments[savedShipments.length - 1];
    expect(last.elchi_shipment_id).toBeNull();
    expect(last.mismatch_reason).toMatch(/^Qayta jo'natilmadi:/);
    expect(last.last_error).toMatch(/avvalgi posilkasi bor/);
    expect(last.send_attempts).toBeGreaterThanOrEqual(6);
  });

  it('idempotent, `new` emas, lekin AYNI qopda (javobi yo‘qolgan urinish) -> odatdagidek', async () => {
    const { svc, savedShipments, orderUpdates } = buildSvc({
      shipment: redispatchRow('p-1'),
      createShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        idempotent: true,
        qr_code_token: 'PCS-LABEL-XYZ',
        order_status: 'received',
      }),
    });

    await svc.createShipmentForOrder('o-1');

    expect(orderUpdates).toHaveLength(1);
    const last = savedShipments[savedShipments.length - 1];
    expect(last.elchi_shipment_id).toBe('9001');
    expect(last.mismatch_reason).toBeNull();
  });

  it('Elchi #899 javobidagi `batch_ref` qopimiz bo‘lsa — eski qator qopi noma’lum bo‘lsa ham odatdagidek', async () => {
    const { svc, orderUpdates } = buildSvc({
      shipment: redispatchRow(null),
      createShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        idempotent: true,
        qr_code_token: 'PCS-LABEL-XYZ',
        order_status: 'received',
        batch_updated: false,
        batch_mismatch: false,
        batch_ref: 'p-1',
      }),
    });

    await svc.createShipmentForOrder('o-1');

    expect(orderUpdates).toHaveLength(1);
  });

  it('Elchi #899 `batch_updated` -> yangi qop qo‘llandi, nomuvofiqlik yo‘q', async () => {
    const { svc, savedShipments, orderUpdates } = buildSvc({
      shipment: redispatchRow('old-post-1234'),
      createShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        idempotent: true,
        qr_code_token: 'PCS-LABEL-XYZ',
        order_status: 'new',
        batch_updated: true,
        batch_ref: 'p-1',
      }),
    });

    await svc.createShipmentForOrder('o-1');

    const last = savedShipments[savedShipments.length - 1];
    expect(last.mismatch_reason).toBeNull();
    expect(last.elchi_batch_ref).toBe('p-1');
    expect(orderUpdates).toHaveLength(1);
  });

  it('Elchi #899 `batch_mismatch` (posilka `new`, Elchi timeout) -> nomuvofiqlik Elchi’dagi qop bilan, boshqaruv Elchi’da', async () => {
    const { svc, savedShipments, orderUpdates } = buildSvc({
      shipment: redispatchRow('old-post-1234'),
      createShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        idempotent: true,
        qr_code_token: 'PCS-LABEL-XYZ',
        order_status: 'new',
        batch_mismatch: true,
        batch_ref: 'old-post-1234',
        batch_label_token: 'ESKI-QOP-QR-77',
      }),
    });

    await svc.createShipmentForOrder('o-1');

    const last = savedShipments[savedShipments.length - 1];
    expect(last.mismatch_reason).toMatch(/Qop mos emas/);
    expect(last.mismatch_reason).toContain('old-post-1234');
    expect(last.mismatch_reason).toContain('ESKI-QOP-QR-77');
    expect(last.elchi_batch_ref).toBe('old-post-1234');
    expect(orderUpdates).toHaveLength(1);
  });

  it('Elchi #899 `batch_mismatch` va posilka qabul qilingan (`received`) -> eski posilka: boshqaruv berilmaydi', async () => {
    const { svc, orderUpdates, savedShipments } = buildSvc({
      shipment: redispatchRow('old-post-1234'),
      createShipmentImpl: jest.fn().mockResolvedValue({
        shipment_id: '9001',
        idempotent: true,
        qr_code_token: 'PCS-LABEL-XYZ',
        order_status: 'received',
        batch_mismatch: true,
        batch_ref: 'old-post-1234',
        batch_label_token: 'ESKI-QOP-QR-77',
      }),
    });

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /holat «received»/,
    );
    expect(orderUpdates).toHaveLength(0);
    expect(
      savedShipments[savedShipments.length - 1].elchi_shipment_id,
    ).toBeNull();
  });

  it('qo‘lda qayta jo‘natish: qatorda boshqa pochtaning `cancelled` posilkasi -> so‘rov yo‘q, qator o‘zgarmaydi', async () => {
    const createShipment = jest.fn();
    const { svc, savedShipments } = buildSvc({
      shipment: {
        id: 's-1',
        order_id: 'o-1',
        post_id: 'old-post-1234',
        elchi_shipment_id: '777',
        elchi_status: 'Cancelled',
        send_attempts: 1,
      },
      createShipmentImpl: createShipment,
    });

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      /avvalgi posilkasi bor \(№777, holat «cancelled»\)/,
    );
    expect(createShipment).not.toHaveBeenCalled();
    expect(savedShipments).toHaveLength(0);
  });

  it('idempotent javob, qop noma’lum (eski qator) -> nomuvofiqlik yo‘q, joriy qop yoziladi', async () => {
    const { svc, savedShipments } = buildSvc({
      shipment: redispatchRow(null),
      createShipmentImpl: idempotentReply(),
    });

    await svc.createShipmentForOrder('o-1');

    const last = savedShipments[savedShipments.length - 1];
    expect(last.mismatch_reason).toBeNull();
    expect(last.elchi_batch_ref).toBe('p-1');
  });
});

describe('jo‘natish holati — navbatdagi qator (qabul-1)', () => {
  it("hali urinilmagan qator 'failed' emas, 'pending' sanaladi", async () => {
    const { svc } = buildSvc({
      shipmentsForPost: [
        { order_id: 'o-1', elchi_shipment_id: '9001', last_error: null },
        { order_id: 'o-2', elchi_shipment_id: null, last_error: 'Elchi 503' },
        { order_id: 'o-3', elchi_shipment_id: null, last_error: null },
      ],
    });

    const res: any = await svc.getDispatchStatusForPost('p-1');

    expect(res).toMatchObject({
      total: 3,
      delivered: 1,
      failed: 1,
      pending: 1,
    });
  });
});
