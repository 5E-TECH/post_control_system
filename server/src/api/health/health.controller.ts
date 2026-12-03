import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';

/**
 * HAYOTIYLIK TEKSHIRUVI — `GET /api/v1/health`.
 *
 * ⚠️ 2026-12-03 audit (ops-6): deploy restartdan keyin faqat 3 soniya
 * kutib, systemd "active" deyishiga ishonardi. Server bazaga ulana olmasa
 * ham yoki bir daqiqadan keyin yiqilsa ham deploy "muvaffaqiyatli" bo'lardi.
 * Bu manzil bazaga haqiqiy so'rov yuboradi: 200 — ishlayapti, 503 — yo'q.
 *
 * Ochiq (tokensiz), hech qanday ma'lumot qaytarmaydi.
 */
@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  async check() {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException({ status: 'error', db: 'down' });
    }
    return { status: 'ok', db: 'up', uptime_s: Math.round(process.uptime()) };
  }
}
