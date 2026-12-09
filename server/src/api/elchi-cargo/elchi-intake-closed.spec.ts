/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument */
import { HttpException } from '@nestjs/common';
import { throwError } from 'rxjs';
import { ElchiApiException, ElchiApiService } from './elchi-api.service';
import {
  ELCHI_INTAKE_CLOSED_CODE,
  ElchiShipmentService,
} from './elchi-shipment.service';
import { Order_status, Where_deliver } from 'src/common/enums';

/**
 * ELCHI QABULI YOPIQ (`409 ORDER_INTAKE_CLOSED`).
 *
 * Elchi kunlik qabulni belgilangan soatda yopishi mumkin va ish kuni
 * almashguncha yangi posilka olmaydi. Ilgari Rizo buni oddiy xato deb
 * sanardi: auto-retry har 2 daqiqada urinib, 6 urinishni ~12 daqiqada
 * tugatardi va posilka Elchi'da HECH QACHON yaratilmasdi — ertalab qop
 * skanerlanganda u ro'yxatda chiqmasdi.
 *
 * Endi: urinish sanalmaydi, `reopens_at` gacha so'rov yuborilmaydi,
 * ochilgach auto-retry o'zi yuboradi.
 */

const NOW = Date.parse('2026-12-08T13:00:00.000Z'); // 18:00 Toshkent
const REOPENS_AT = '2026-12-08T19:00:00.000Z'; // 00:00 Toshkent

function intakeClosedError(reopensAt: string | null = REOPENS_AT) {
  return new ElchiApiException(
    'Elchi API xatosi (409): Order intake is closed for today',
    409,
    ELCHI_INTAKE_CLOSED_CODE,
    reopensAt,
  );
}

function buildSvc(createShipmentImpl: jest.Mock) {
  const saved: any[] = [];
  const svc: any = Object.create(ElchiShipmentService.prototype);
  let shipmentRow: any = null;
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
    count: jest.fn().mockResolvedValue(3),
    findOne: jest.fn().mockResolvedValue({
      id: 'o-1',
      order_number: 100042,
      status: Order_status.RECEIVED,
      post_id: 'p-1',
      post: { id: 'p-1', qr_code_token: 'qop-token-1', courier_id: 'elchi' },
      qr_code_token: 'label-token-1',
      district_id: 'd-1',
      district: { name: 'Chilonzor' },
      address: 'Chilonzor 12',
      where_deliver: Where_deliver.ADDRESS,
      total_price: 250000,
      customer: { name: 'Aliyev Vali', phone_number: '+998901234567' },
      items: [],
    }),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  svc.shipmentRepo = {
    // Qator DB'da saqlanib turgandek: keyingi chaqiruv uni qayta topadi.
    findOne: jest.fn(() =>
      Promise.resolve(shipmentRow ? { ...shipmentRow } : null),
    ),
    create: jest.fn((x: unknown) => ({ ...(x as object) })),
    save: jest.fn((x: any) => {
      saved.push({ ...x });
      shipmentRow = { ...x };
      return Promise.resolve(x);
    }),
  };
  svc.api = { createShipment: createShipmentImpl };
  svc.configService = {
    resolveElchiGeo: jest
      .fn()
      .mockResolvedValue({ elchi_district_id: '482', elchi_region_id: '17' }),
  };
  svc.activityLog = { log: jest.fn().mockResolvedValue(undefined) };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { svc, saved };
}

describe('Elchi qabuli yopiq (ORDER_INTAKE_CLOSED)', () => {
  let nowSpy: jest.SpyInstance;
  beforeEach(() => {
    nowSpy = jest.spyOn(Date, 'now').mockReturnValue(NOW);
  });
  afterEach(() => nowSpy.mockRestore());

  it('urinish SANALMAYDI, operator tushunarli xabar ko‘radi', async () => {
    const create = jest.fn().mockRejectedValue(intakeClosedError());
    const { svc, saved } = buildSvc(create);

    const err = await svc.createShipmentForOrder('o-1').catch((e: any) => e);

    expect(err).toBeInstanceOf(ElchiApiException);
    expect(err.getStatus()).toBe(409);
    expect(err.message).toBe(
      'Elchi bugungi qabulni yopgan — 2026-12-09 00:00 (Toshkent) dan ' +
        'keyin avtomatik qayta yuboriladi',
    );
    const last = saved[saved.length - 1];
    expect(last.send_attempts ?? 0).toBe(0);
    expect(last.last_error).toBe(err.message);
    expect(last.elchi_shipment_id).toBeNull();
  });

  it('yopiq paytda Elchi’ga QAYTA so‘rov yuborilmaydi, qator saqlanadi', async () => {
    const create = jest.fn().mockRejectedValue(intakeClosedError());
    const { svc, saved } = buildSvc(create);

    await svc.createShipmentForOrder('o-1').catch(() => undefined);
    await svc.createShipmentForOrder('o-1').catch(() => undefined);
    await svc.createShipmentForOrder('o-1').catch(() => undefined);

    expect(create).toHaveBeenCalledTimes(1);
    expect(saved).toHaveLength(3);
    expect(saved.every((s) => (s.send_attempts ?? 0) === 0)).toBe(true);
  });

  it('auto-retry yopiq paytda hech narsa qilmaydi', async () => {
    const create = jest.fn().mockRejectedValue(intakeClosedError());
    const { svc } = buildSvc(create);
    await svc.createShipmentForOrder('o-1').catch(() => undefined);

    const qb = jest.fn();
    svc.shipmentRepo.createQueryBuilder = qb;
    const res = await svc.autoRetryUnsentShipments();

    expect(res).toEqual({ retried: 0, success: 0, failed: 0 });
    expect(qb).not.toHaveBeenCalled();
  });

  it('`reopens_at` o‘tgach yana yuboriladi va posilka yaratiladi', async () => {
    const create = jest
      .fn()
      .mockRejectedValueOnce(intakeClosedError())
      .mockResolvedValueOnce({
        shipment_id: '9001',
        qr_code_token: 'label-token-1',
        order_status: 'new',
      });
    const { svc, saved } = buildSvc(create);
    await svc.createShipmentForOrder('o-1').catch(() => undefined);

    nowSpy.mockReturnValue(Date.parse(REOPENS_AT) + 1000);
    const shipment = await svc.createShipmentForOrder('o-1');

    expect(create).toHaveBeenCalledTimes(2);
    expect(shipment.elchi_shipment_id).toBe('9001');
    expect(saved[saved.length - 1].send_attempts).toBe(1);
  });

  it('`reopens_at` kelmasa — 30 daqiqa kutiladi', async () => {
    const create = jest.fn().mockRejectedValue(intakeClosedError(null));
    const { svc } = buildSvc(create);
    const err = await svc.createShipmentForOrder('o-1').catch((e: any) => e);

    // 13:00Z + 30 daq = 13:30Z = 18:30 Toshkent
    expect(err.message).toContain('2026-12-08 18:30 (Toshkent)');
    nowSpy.mockReturnValue(NOW + 29 * 60_000);
    await svc.createShipmentForOrder('o-1').catch(() => undefined);
    expect(create).toHaveBeenCalledTimes(1);
    nowSpy.mockReturnValue(NOW + 31 * 60_000);
    await svc.createShipmentForOrder('o-1').catch(() => undefined);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('boshqa xato (502 va h.k.) avvalgidek urinish sifatida sanaladi', async () => {
    const create = jest
      .fn()
      .mockRejectedValue(new HttpException('Elchi API xatosi (400): x', 400));
    const { svc, saved } = buildSvc(create);

    await svc.createShipmentForOrder('o-1').catch(() => undefined);
    await svc.createShipmentForOrder('o-1').catch(() => undefined);

    expect(create).toHaveBeenCalledTimes(2);
    expect(saved[saved.length - 1].send_attempts).toBe(2);
  });
});

describe('ElchiApiService — biznes xatosida `code` va `reopens_at` saqlanadi', () => {
  it('409 ORDER_INTAKE_CLOSED -> ElchiApiException', async () => {
    const http = {
      request: jest.fn(() =>
        throwError(() => ({
          message: 'Request failed with status code 409',
          response: {
            status: 409,
            data: {
              statusCode: 409,
              message: 'Order intake is closed for today',
              code: 'ORDER_INTAKE_CLOSED',
              reopens_at: REOPENS_AT,
            },
          },
        })),
      ),
    };
    const configRepo = {
      findOne: jest.fn().mockResolvedValue({
        api_base_url: 'https://elchi.example/api',
        api_key: 'k',
      }),
    };
    const api = new ElchiApiService(configRepo as any, http as any);

    const err = (await api
      .createShipment({} as any)
      .catch((e: unknown) => e)) as ElchiApiException;

    expect(err).toBeInstanceOf(ElchiApiException);
    expect(err).toBeInstanceOf(HttpException);
    expect(err.getStatus()).toBe(409);
    expect(err.code).toBe('ORDER_INTAKE_CLOSED');
    expect(err.reopensAt).toBe(REOPENS_AT);
    expect(err.message).toContain('Order intake is closed');
    expect(http.request).toHaveBeenCalledTimes(1); // 409 qayta urinilmaydi
  });

  it('409 SHIPMENT_NOT_CANCELLABLE -> `code` va joriy `status` saqlanadi', async () => {
    const http = {
      request: jest.fn(() =>
        throwError(() => ({
          message: 'Request failed with status code 409',
          response: {
            status: 409,
            data: {
              statusCode: 409,
              message: 'Posilka Elchi’da «received» holatida',
              code: 'SHIPMENT_NOT_CANCELLABLE',
              status: 'received',
            },
          },
        })),
      ),
    };
    const configRepo = {
      findOne: jest.fn().mockResolvedValue({
        api_base_url: 'https://elchi.example/api',
        api_key: 'k',
      }),
    };
    const api = new ElchiApiService(configRepo as any, http as any);

    const err = (await api
      .cancelShipment('9001')
      .catch((e: unknown) => e)) as ElchiApiException;

    expect(err.code).toBe('SHIPMENT_NOT_CANCELLABLE');
    expect(err.elchiStatus).toBe('received');
    expect(http.request).toHaveBeenCalledTimes(1);
  });
});
