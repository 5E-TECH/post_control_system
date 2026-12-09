import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * ELCHI POSILKASI QAYSI QOP BILAN YARATILGAN (koordinator review SF12).
 *
 * ── NEGA ────────────────────────────────────────────────────────────────
 *
 * Elchi `external_order_id` bo'yicha idempotent: buyurtma ikkinchi pochtada
 * qayta jo'natilsa, Elchi YANGI posilka ochmaydi — mavjudini `idempotent`
 * deb qaytaradi va uning QOPI (`batch_ref` / `batch_label_token`) eskicha
 * qoladi. Yangi qop yorlig'ini skanerlagan Elchi operatori bu posilkani
 * ko'rmaydi. `prepareShipmentRows` qayta jo'natishda `post_id` ni yangi
 * pochtaga almashtiradi, ya'ni eski qop haqidagi ma'lumot yo'qolardi.
 *
 * `elchi_batch_ref` — Elchi posilkani YARATGANDA olgan `batch_ref` (pochta
 * id'si). Qayta jo'natishda tozalanmaydi. Idempotent javobda u yangi qopdan
 * farq qilsa — nomuvofiqlik.
 *
 * ── MAVJUD QATORLAR ─────────────────────────────────────────────────────
 *
 * Elchi'da yaratilgan qatorlar uchun `post_id` bilan to'ldiriladi: bu
 * qatorning pochtasi — posilka yaratilgan pochta. Hali yaratilmaganlarda
 * NULL (noma'lum — tekshiruv o'tkazib yuboriladi). Pulga tegmaydi.
 *
 * Migratsiya IDEMPOTENT (`IF NOT EXISTS`, faqat NULL qatorlar to'ldiriladi).
 */
export class ElchiShipmentBatchRef1751600000002 implements MigrationInterface {
  name = 'ElchiShipmentBatchRef1751600000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "elchi_shipment"
        ADD COLUMN IF NOT EXISTS "elchi_batch_ref" varchar
    `);
    await queryRunner.query(`
      UPDATE "elchi_shipment"
         SET "elchi_batch_ref" = "post_id"::varchar
       WHERE "elchi_batch_ref" IS NULL
         AND "elchi_shipment_id" IS NOT NULL
         AND "post_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "elchi_shipment" DROP COLUMN IF EXISTS "elchi_batch_ref"
    `);
  }
}
