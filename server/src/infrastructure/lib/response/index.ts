import {
  HttpException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { TypeORMError } from 'typeorm';

const logger = new Logger('catchError');

/**
 * Foydalanuvchiga ichki matni ko'rsatilmaydigan xatolar: baza (SQL, jadval
 * va ustun nomlari) va dasturlash xatolari. Oddiy `Error` esa ko'pincha
 * ataylab yozilgan o'zbekcha xabar ("Tuman topilmadi ...") — u saqlanadi.
 */
function isInternalError(error: unknown): boolean {
  return (
    error instanceof TypeORMError ||
    error instanceof TypeError ||
    error instanceof ReferenceError ||
    error instanceof SyntaxError ||
    // pg drayverining xatosi: 5 belgili SQLSTATE kodi bor.
    (typeof (error as { code?: unknown })?.code === 'string' &&
      /^[0-9A-Z]{5}$/.test((error as { code: string }).code) &&
      'severity' in (error as object))
  );
}

/**
 * ⚠️ 2026-12-03 audit (ops-1): avval kutilmagan xatolar HECH QAYERGA
 * yozilmasdi — `InternalServerErrorException` Nest uchun "kutilgan" xato,
 * u uni jurnalga chiqarmaydi. Pul yoki buyurtma amalida xato bo'lsa
 * dasturchi sababini topa olmasdi, xodim ekranida esa bazaning inglizcha
 * ichki xabari (jadval/ustun nomlari bilan) chiqardi.
 *
 * Endi: har bir 500 xato to'liq stack bilan qisqa kod ostida jurnalga
 * yoziladi; foydalanuvchi ichki xatolarda shu kodni ko'radi (dasturchiga
 * aytsa, jurnaldan topiladi).
 */
export const catchError = (error: any) => {
  if (error instanceof HttpException) {
    throw error;
  }
  if (error?.response && typeof error.response.statusCode === 'number') {
    throw new HttpException(
      error?.response?.message,
      error?.response?.statusCode,
    );
  }

  const ref = randomUUID().slice(0, 8);
  logger.error(
    `[${ref}] ${error?.name ?? 'Error'}: ${error?.message ?? String(error)}`,
    error?.stack,
  );
  if (isInternalError(error)) {
    throw new InternalServerErrorException(
      `Ichki xatolik yuz berdi (kod: ${ref}). Administratorga shu kodni ayting.`,
    );
  }
  throw new InternalServerErrorException(error?.message ?? 'Xatolik yuz berdi');
};

export const successRes = (resData: any, code?: number, message?: string) => {
  return {
    statusCode: code ? code : 200,
    message: message ? message : 'success',
    data: resData,
  };
};
