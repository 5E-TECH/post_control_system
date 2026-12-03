import {
  BadRequestException,
  HttpException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { catchError } from '.';
import { HealthController } from 'src/api/health/health.controller';

/**
 * ⚠️ 2026-12-03 audit (ops-1): kutilmagan 500 xatolar jurnalga YOZILMASDI,
 * foydalanuvchiga esa bazaning ichki inglizcha xabari (jadval/ustun
 * nomlari bilan) chiqardi.
 */

const thrown = (err: unknown): HttpException => {
  try {
    catchError(err);
  } catch (e) {
    return e as HttpException;
  }
  throw new Error('catchError did not throw');
};

describe('catchError', () => {
  let logSpy: jest.SpyInstance;
  beforeEach(() => {
    logSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });
  afterEach(() => logSpy.mockRestore());

  it("HttpException o'zgarishsiz o'tadi va jurnalga yozilmaydi", () => {
    const e = thrown(new NotFoundException('Buyurtma topilmadi'));
    expect(e.getStatus()).toBe(404);
    expect(e.message).toBe('Buyurtma topilmadi');
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('validatsiya xabarlari (massiv) saqlanadi', () => {
    const e = thrown(new BadRequestException(['amount must be positive']));
    expect(e.getStatus()).toBe(400);
    expect((e.getResponse() as { message: string[] }).message).toEqual([
      'amount must be positive',
    ]);
  });

  it("baza xatosi: foydalanuvchi ichki matnni ko'rmaydi, jurnalga stack bilan yoziladi", () => {
    const db = new QueryFailedError(
      'INSERT INTO "cashbox_history" ...',
      [],
      new Error(
        'null value in column "cashbox_id" violates not-null constraint',
      ),
    );
    const e = thrown(db);
    expect(e.getStatus()).toBe(500);
    expect(e.message).not.toContain('cashbox_id');
    expect(e.message).toMatch(/kod: [0-9a-f]{8}/);
    expect(logSpy).toHaveBeenCalledTimes(1);
    const ref = e.message.match(/kod: ([0-9a-f]{8})/)![1];
    expect(logSpy.mock.calls[0][0]).toContain(ref);
  });

  it('dasturlash xatosi (TypeError) ham yashiriladi', () => {
    const e = thrown(
      new TypeError("Cannot read properties of undefined (reading 'id')"),
    );
    expect(e.getStatus()).toBe(500);
    expect(e.message).not.toContain('reading');
  });

  it("oddiy Error dagi o'zbekcha xabar saqlanadi, lekin jurnalga ham yoziladi", () => {
    const e = thrown(new Error('Tuman topilmadi (SOATO 1726)'));
    expect(e.getStatus()).toBe(500);
    expect(e.message).toBe('Tuman topilmadi (SOATO 1726)');
    expect(logSpy).toHaveBeenCalledTimes(1);
  });
});

describe('HealthController', () => {
  it("baza ishlasa 200 va 'ok'", async () => {
    const ctrl = new HealthController({
      query: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as never);
    await expect(ctrl.check()).resolves.toMatchObject({
      status: 'ok',
      db: 'up',
    });
  });

  it('baza ishlamasa 503', async () => {
    const ctrl = new HealthController({
      query: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    } as never);
    await expect(ctrl.check()).rejects.toMatchObject({ status: 503 });
  });
});
