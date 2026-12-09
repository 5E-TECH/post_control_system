import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BIRINCHI KIRISHDA PAROLNI MAJBURIY ALMASHTIRISH
 * (`FEATURE_FORCE_PASSWORD_CHANGE`, ega 2026-12-09 — Rizo).
 *
 * `users.must_change_password` — parolni boshqa odam (admin, market, bot)
 * qo'ygan, egasi keyingi parol bilan kirishda uni almashtirishi shart.
 *
 * ── MAVJUD QATORLAR ─────────────────────────────────────────────────────
 *
 * Hammasi `false` (sukut). Ya'ni deploydan keyin hech kim majburlanmaydi —
 * talab faqat flag yoqiq serverda YANGI yaratilgan yoki paroli admin
 * tomonidan almashtirilgan foydalanuvchiga qo'yiladi. Beepost bazasida
 * (flag o'chiq) ustun doim `false` qoladi — zararsiz.
 *
 * Migratsiya IDEMPOTENT (`IF NOT EXISTS`).
 */
export class UserMustChangePassword1751500000000 implements MigrationInterface {
  name = 'UserMustChangePassword1751500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "must_change_password" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN IF EXISTS "must_change_password"
    `);
  }
}
