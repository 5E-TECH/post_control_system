import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * QO'SHIMCHA XARAJAT — ESLATMA HAQIQATAN YETDIMI.
 *
 * ── NEGA ────────────────────────────────────────────────────────────────
 *
 * Market 2 kun javob bermasa cron oxirgi Telegram eslatmasini yuboradi,
 * yana 1 kundan keyin esa so'rovni AVTOMATIK tasdiqlab, summani market
 * hisobidan yechadi. Avto-tasdiq `escalated_at` ga qarardi — bu belgi esa
 * eslatma YETMAGAN holda ham qo'yilardi (market Telegram'ni ulamagan, botni
 * bloklagan, tarmoq xatosi). Ya'ni market umuman bilmagan pul jimgina
 * yechilishi mumkin edi.
 *
 * `reminder_sent_at` — eslatma Telegram'ga MUVAFFAQIYATLI ketgan payt.
 * Avto-tasdiq endi faqat shu ustunga qaraydi.
 *
 * ── MAVJUD QATORLAR ─────────────────────────────────────────────────────
 *
 * Ataylab to'ldirilmaydi (NULL). Deploydan keyin javobsiz turgan so'rovlarga
 * cron eslatmani QAYTA yuboradi va avto-tasdiq shundan kamida 1 kun keyin
 * bo'ladi — xavfsiz tomonga siljish. Pulga tegmaydi.
 *
 * Migratsiya IDEMPOTENT (`IF NOT EXISTS`).
 */
export class ExtraCostReminderSentAt1751300000000
  implements MigrationInterface
{
  name = 'ExtraCostReminderSentAt1751300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "extra_cost_request"
        ADD COLUMN IF NOT EXISTS "reminder_sent_at" bigint
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "extra_cost_request"
        DROP COLUMN IF EXISTS "reminder_sent_at"
    `);
  }
}
