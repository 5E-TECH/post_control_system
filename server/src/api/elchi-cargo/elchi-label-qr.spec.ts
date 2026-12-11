/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call */

/**
 * QR MOSLIGI — Elchi Rizo posilkalarini SKANER bilan qabul qiladi
 * (ega talabi, 2026-12-09): qop QR'i yoki buyurtmani bittalab.
 *
 * Elchi skanerlashda Rizo serveriga so'rov YUBORMAYDI — faqat jo'natishda
 * olgan ma'lumot bilan ishlaydi. Demak:
 *   - posilka yorlig'ida CHOP ETILGAN QR === Elchi'ga `label_token`;
 *   - Elchi javobida qaytgan `qr_code_token` ham shu bo'lishi shart —
 *     bo'lmasa yorliq Elchi'da «topilmadi» va bu jim o'tmasligi kerak.
 * (Qop QR'i === `batch_label_token` — `elchi-shipment.spec.ts` va
 * client `generate-elchi-bag-label.test.ts` da.)
 */

const qrValues: string[] = [];
jest.mock('qrcode', () => ({
  toDataURL: jest.fn((v: string) => {
    qrValues.push(v);
    return Promise.resolve(`data:image/png;base64,${v}`);
  }),
  toBuffer: jest.fn(() => Promise.resolve(Buffer.from(''))),
  // Chek QR'i endi vektor (SVG) — `toString` bilan chiziladi (#1164).
  toString: jest.fn((v: string) => {
    qrValues.push(v);
    return Promise.resolve('<svg/>');
  }),
}));

import { PrinterService } from '../printer/printer.service';
import { ElchiShipmentService } from './elchi-shipment.service';
import { orderLabelQrValue } from 'src/common/utils/order-label-qr.util';
import { Order_status, Where_deliver } from 'src/common/enums';

const order = (token: string) => ({
  id: 'o-1',
  order_number: 501,
  status: Order_status.RECEIVED,
  post_id: 'p-1',
  post: { id: 'p-1', qr_code_token: 'QOP-1', courier_id: 'elchi-courier' },
  qr_code_token: token,
  district_id: 'd-1',
  district: { name: 'Chilonzor' },
  address: 'Chilonzor 12',
  where_deliver: Where_deliver.ADDRESS,
  to_be_paid: 0,
  total_price: 250000,
  created_at: '1765000000000',
  comment: '',
  customer: {
    name: 'Aliyev Vali',
    phone_number: '+998901234567',
    district: { name: 'Chilonzor', assignedToRegion: { name: 'Toshkent' } },
  },
  market: { name: "Do'kon" },
  items: [{ quantity: 1, product: { name: 'Futbolka' } }],
});

function dispatchSvc(o: Record<string, unknown>, response: unknown) {
  const saved: any[] = [];
  const svc: any = Object.create(ElchiShipmentService.prototype);
  svc.configRepo = {
    findOne: jest.fn().mockResolvedValue({
      id: 'cfg',
      is_active: true,
      elchi_market_id: '500',
      elchi_courier_user_id: null,
    }),
  };
  svc.userRepo = { findOne: jest.fn().mockResolvedValue(null) };
  svc.orderRepo = {
    count: jest.fn().mockResolvedValue(1),
    findOne: jest.fn().mockResolvedValue(o),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    find: jest.fn().mockResolvedValue([]),
  };
  svc.shipmentRepo = {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((x: unknown) => ({ ...(x as object) })),
    save: jest.fn((x: any) => {
      saved.push({ ...x });
      return Promise.resolve(x);
    }),
    find: jest.fn().mockResolvedValue([]),
  };
  const createShipment = jest.fn().mockResolvedValue(response);
  svc.api = { createShipment };
  svc.configService = {
    resolveElchiGeo: jest
      .fn()
      .mockResolvedValue({ elchi_district_id: '482', elchi_region_id: '17' }),
    isDistrictAllowed: jest.fn().mockResolvedValue(true),
  };
  svc.activityLog = { log: jest.fn().mockResolvedValue(undefined) };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { svc, saved, createShipment };
}

async function printedQr(o: Record<string, unknown>): Promise<string> {
  qrValues.length = 0;
  const qb: Record<string, jest.Mock> = {};
  for (const m of ['leftJoinAndSelect', 'where']) qb[m] = jest.fn(() => qb);
  qb.getMany = jest.fn().mockResolvedValue([o]);
  const printer = new PrinterService({
    createQueryBuilder: jest.fn(() => qb),
  } as never);
  await printer.generateReceiptHtml({ orderIds: ['o-1'] } as never);
  expect(qrValues).toHaveLength(1);
  return qrValues[0];
}

describe('QR mosligi — yorliq ↔ Elchi', () => {
  it('⭐ chop etilgan yorliq QR === Elchi’ga yuborilgan label_token', async () => {
    const o = order('PCS-LBL-77');
    const printed = await printedQr(o);
    const { svc, createShipment } = dispatchSvc(o, {
      shipment_id: '9001',
      qr_code_token: 'PCS-LBL-77',
    });

    await svc.createShipmentForOrder('o-1');

    expect(printed).toBe('PCS-LBL-77');
    expect(createShipment.mock.calls[0][0].label_token).toBe(printed);
  });

  it('chetidagi bo‘shliq ikkala tomonda ham bir xil qirqiladi', async () => {
    const o = order('  PCS-LBL-78 ');
    const printed = await printedQr(o);
    const { svc, createShipment } = dispatchSvc(o, {
      shipment_id: '9001',
      qr_code_token: 'PCS-LBL-78',
    });

    await svc.createShipmentForOrder('o-1');

    expect(printed).toBe('PCS-LBL-78');
    expect(createShipment.mock.calls[0][0].label_token).toBe(printed);
    expect(orderLabelQrValue({ qr_code_token: null })).toBe('');
  });

  it('Elchi aynan bizning tokenni saqlasa — nomuvofiqlik yo‘q', async () => {
    const { svc, saved } = dispatchSvc(order('PCS-LBL-79'), {
      shipment_id: '9001',
      qr_code_token: 'PCS-LBL-79',
    });

    await svc.createShipmentForOrder('o-1');

    const last = saved[saved.length - 1];
    expect(last.qr_code_token).toBe('PCS-LBL-79');
    expect(last.mismatch_at ?? null).toBeNull();
  });

  it('⭐ Elchi BOSHQA token qaytarsa — nomuvofiqlik (skaner topmaydi), jo‘natish o‘tadi', async () => {
    const { svc, saved, createShipment } = dispatchSvc(order('PCS-LBL-80'), {
      shipment_id: '9001',
      qr_code_token: 'ELCHI-RANDOM-1',
    });

    await svc.createShipmentForOrder('o-1');

    expect(createShipment).toHaveBeenCalledTimes(1);
    const last = saved[saved.length - 1];
    expect(last.elchi_shipment_id).toBe('9001');
    expect(last.mismatch_at).toEqual(expect.any(Number));
    expect(last.mismatch_reason).toContain('QR mos emas');
    expect(last.mismatch_reason).toContain('PCS-LBL-80');
    expect(last.mismatch_reason).toContain('ELCHI-RANDOM-1');
    expect(svc.logger.error).toHaveBeenCalled();
  });

  it('Elchi javobida token bo‘lmasa — taxmin qilinmaydi, belgi qo‘yilmaydi', async () => {
    const { svc, saved } = dispatchSvc(order('PCS-LBL-81'), {
      shipment_id: '9001',
    });

    await svc.createShipmentForOrder('o-1');

    expect(saved[saved.length - 1].mismatch_at ?? null).toBeNull();
  });
});

describe('Izoh — Elchi 1000 belgidan uzunini rad etadi (e2e, 2026-12-11)', () => {
  it('uzun izoh Elchi’ga 1000 belgigacha qisqartirib yuboriladi', async () => {
    const long = 'Uzun izoh. '.repeat(150); // ~1650 belgi
    const { svc, createShipment } = dispatchSvc(
      { ...order('PCS-LBL-90'), comment: long },
      { shipment_id: '9002', qr_code_token: 'PCS-LBL-90' },
    );

    await svc.createShipmentForOrder('o-1');

    const sent = createShipment.mock.calls[0][0].comment as string;
    expect(Array.from(sent).length).toBeLessThanOrEqual(1000);
    expect(sent.endsWith('…')).toBe(true);
    expect(long.startsWith(sent.slice(0, -1))).toBe(true);
  });

  it('qisqa izoh o‘zgarmaydi, bo‘sh izoh yuborilmaydi', async () => {
    const a = dispatchSvc(
      { ...order('PCS-LBL-91'), comment: ' Eshik kodi 1234 ' },
      { shipment_id: '9003', qr_code_token: 'PCS-LBL-91' },
    );
    await a.svc.createShipmentForOrder('o-1');
    expect(a.createShipment.mock.calls[0][0].comment).toBe('Eshik kodi 1234');

    const b = dispatchSvc(order('PCS-LBL-92'), {
      shipment_id: '9004',
      qr_code_token: 'PCS-LBL-92',
    });
    await b.svc.createShipmentForOrder('o-1');
    expect(b.createShipment.mock.calls[0][0].comment).toBeUndefined();
  });
});
