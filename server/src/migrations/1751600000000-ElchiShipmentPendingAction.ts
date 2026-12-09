import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * ELCHI POSILKASI — QO'LLANMAGAN TERMINAL AMAL BELGISI.
 *
 * ── NEGA ────────────────────────────────────────────────────────────────
 *
 * `applyStatusUpdate` Elchi statusini posilkaga Rizo amalidan (sotish,
 * bekor qilish, qaytarish, rollback) OLDIN yozadi. Amal yiqilsa (DB xatosi,
 * vakil-kuryer sozlanmagan) status allaqachon yangi edi va solishtiruv
 * (reconcile) uni «o'zgarmagan» deb qayta urinmasdi — Elchi sotgan buyurtma
 * Rizo'da «Yo'lda» qotib qolar, pul kassaga tushmasdi (holat-1, pul-7,
 * qaytish-8).
 *
 * `elchi_pending_action` amal boshlanishidan oldin yoziladi va faqat aniq
 * natijadan keyin tozalanadi. Bo'sh bo'lmasa solishtiruv posilkani qayta
 * oladi va amalni takrorlaydi.
 *
 * ── MAVJUD QATORLAR ─────────────────────────────────────────────────────
 *
 * NULL qoladi. Eski «qotgan» holatlarni solishtiruv buyurtma holatiga qarab
 * alohida topadi (`elchiReapplyAction`). Pulga tegmaydi.
 *
 * Migratsiya IDEMPOTENT (`IF NOT EXISTS`) — `db:init-fresh` (synchronize +
 * migratsiyalar) bilan ham ishlaydi.
 */
export class ElchiShipmentPendingAction1751600000000
  implements MigrationInterface
{
  name = 'ElchiShipmentPendingAction1751600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "elchi_shipment"
        ADD COLUMN IF NOT EXISTS "elchi_pending_action" varchar(16)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "elchi_shipment"
        DROP COLUMN IF EXISTS "elchi_pending_action"
    `);
  }
}
