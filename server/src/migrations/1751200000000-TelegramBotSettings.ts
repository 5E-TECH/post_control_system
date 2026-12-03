import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * TELEGRAM BOT SOZLAMALARI — tokenni platformadan almashtirish va botni
 * yoqish/o'chirish.
 *
 * ── NEGA ────────────────────────────────────────────────────────────────
 *
 * Avval bot tokenlari faqat `.env` dan o'qilardi (`BOT_TOKEN`,
 * `ORDER_BOT_TOKEN`). Token sizib chiqsa (2026-12-03 auditida bitta token
 * ochiq repoda topildi) uni BotFather'da yangilash yetmasdi: serverga kirib
 * `.env` ni o'zgartirish va qayta deploy qilish kerak edi. Endi superadmin
 * yangi tokenni «Sozlamalar → Telegram botlar» sahifasiga kiritadi va bot
 * redeploysiz qayta ishga tushadi.
 *
 * ── SUKUT ───────────────────────────────────────────────────────────────
 *
 * Jadval BO'SH yaratiladi. Qator yo'q → env tokeni va «yoqilgan» holat —
 * ya'ni deploydan keyin hech narsa o'zgarmaydi. Qator birinchi marta
 * superadmin sozlamani saqlaganda paydo bo'ladi.
 *
 * Migratsiya IDEMPOTENT (`IF NOT EXISTS`), pulga va mavjud jadvallarga
 * tegmaydi. `down()` jadvalni olib tashlaydi: eski kod faqat env'ni o'qiydi.
 */
export class TelegramBotSettings1751200000000 implements MigrationInterface {
  name = 'TelegramBotSettings1751200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "telegram_bot_settings" (
        "id"         uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" bigint NOT NULL,
        "updated_at" bigint NOT NULL,
        "kind"       varchar(32) NOT NULL,
        "token"      text,
        "is_enabled" boolean NOT NULL DEFAULT true,
        CONSTRAINT "PK_TELEGRAM_BOT_SETTINGS" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_TELEGRAM_BOT_SETTINGS_KIND" UNIQUE ("kind"),
        CONSTRAINT "CHK_TELEGRAM_BOT_SETTINGS_KIND"
          CHECK ("kind" IN ('notify', 'order'))
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "telegram_bot_settings"`);
  }
}
