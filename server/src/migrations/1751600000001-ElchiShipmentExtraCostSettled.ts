import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * ELCHI POSILKASI — QO'SHIMCHA XARAJATNING RIZO'DA HAL QILINGAN QISMI.
 *
 * ── NEGA ────────────────────────────────────────────────────────────────
 *
 * Ega qarori (2026-12-09, pul-1): Elchi kuryeri bekor qilingan (yoki
 * sotilgan) posilkaga yozgan qo'shimcha xarajatni SOTUVCHI to'laydi. Elchi
 * summani YAKUNIY jami sifatida yuboradi — bekor webhookida, kechiktirilgan
 * tasdiqdan keyin `shipment.extra_cost_applied` hodisasida va GET javobida.
 * `extra_cost_settled` Rizo'da allaqachon yechilgan summani saqlaydi, shunda
 * faqat FARQ yechiladi va takroriy hodisa ikki marta yechmaydi.
 *
 * ── MAVJUD QATORLAR ─────────────────────────────────────────────────────
 *
 * NULL qoladi = «eski qator, avtomatik yechilmaydi». Backfill ATAYLAB yo'q:
 * reliz paytida o'tgan bekorlar uchun birdaniga pul ko'chmasin. Bunday
 * qatorlarni ko'rish:
 *   SELECT order_id, extra_cost_reported FROM elchi_shipment
 *    WHERE extra_cost_settled IS NULL AND extra_cost_reported > 0;
 *
 * Migratsiya IDEMPOTENT (`IF NOT EXISTS`) — `db:init-fresh` (synchronize +
 * migratsiyalar) bilan ham ishlaydi.
 */
export class ElchiShipmentExtraCostSettled1751600000001
  implements MigrationInterface
{
  name = 'ElchiShipmentExtraCostSettled1751600000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "elchi_shipment"
        ADD COLUMN IF NOT EXISTS "extra_cost_settled" numeric(14,2)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "elchi_shipment"
        DROP COLUMN IF EXISTS "extra_cost_settled"
    `);
  }
}
