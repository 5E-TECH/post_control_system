import { Global, Module } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import { transports, format } from 'winston';
import { MyLogger } from './logger.service';

/**
 * ⚠️ 2026-12-03 audit (ops-13):
 *  - Fayl jurnallari cheksiz o'sardi (baza, zaxira va yuklangan fayllar
 *    bilan bitta diskda). Endi har fayl 20 MB gacha, eng ko'pi 10 ta eski
 *    nusxa saqlanadi (~200 MB chegarasi har jurnal uchun).
 *  - `MyLogger.error` stack'ni `trace` meta maydonida uzatadi, printf esa
 *    faqat `message` ni yozardi — hech bir stack jurnalga tushmasdi.
 */
const LOG_MAX_BYTES = 20 * 1024 * 1024;
const LOG_MAX_FILES = 10;

const withTrace = ({
  message,
  trace,
  stack,
}: {
  message: unknown;
  trace?: unknown;
  stack?: unknown;
}) => {
  const extra = trace || stack;
  return extra ? `${String(message)}\n${String(extra)}` : String(message);
};

@Global()
@Module({
  imports: [
    WinstonModule.forRoot({
      format: format.combine(
        format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        format.errors({ stack: true }),
        format.splat(),
        format.printf(({ timestamp, level, message, context, ms, trace, stack }) => {
          return `[${timestamp}] ${level} [${context || 'NestApp'}]: ${withTrace({ message, trace, stack })} ${ms || ''}`;
        }),
      ),
      transports: [
        // Console uchun
        new transports.Console({
          format: format.combine(
            format.colorize(),
            format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
            format.printf(({ timestamp, level, message, context, trace, stack }) => {
              return `[${timestamp}] ${level} [${context || 'NestApp'}]: ${withTrace({ message, trace, stack })}`;
            }),
          ),
        }),
        // Faqat errorlar
        new transports.File({
          filename: 'logs/app-error.log',
          level: 'error',
          maxsize: LOG_MAX_BYTES,
          maxFiles: LOG_MAX_FILES,
          tailable: true,
        }),
        // Barcha info va undan yuqori darajadagi loglar
        new transports.File({
          filename: 'logs/app-combined.log',
          level: 'info',
          maxsize: LOG_MAX_BYTES,
          maxFiles: LOG_MAX_FILES,
          tailable: true,
        }),
      ],
    }),
  ],
  providers: [MyLogger],
  exports: [MyLogger],
})
export class LoggerModule {}
