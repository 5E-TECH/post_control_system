import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * ELCHI QISMAN SOTUVIDAN QOLGAN QISM (E6, Elchi-Backend PR #916).
 *
 * Elchi qisman sotuvda qolgan mahsulotlarni alohida bekor posilka qiladi va
 * `shipment.remainder_status_changed` hodisasi bilan xabar beradi. Rizo uni
 * bola buyurtma (`parent_order_id`) va o'z `elchi_shipment` qatori bilan
 * kuzatadi; `remainder_of_shipment_id` — ASL posilka qatorining id'si.
 *
 * Mavjud qatorlar NULL qoladi (hammasi oddiy posilka). Pulga tegmaydi.
 * Migratsiya IDEMPOTENT (`IF NOT EXISTS`).
 */
export class ElchiShipmentRemainderOf1751600000003
  implements MigrationInterface
{
  name = 'ElchiShipmentRemainderOf1751600000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "elchi_shipment"
        ADD COLUMN IF NOT EXISTS "remainder_of_shipment_id" uuid
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ELCHI_SHIPMENT_REMAINDER_OF"
        ON "elchi_shipment" ("remainder_of_shipment_id")
       WHERE "remainder_of_shipment_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ELCHI_SHIPMENT_REMAINDER_OF"`,
    );
    await queryRunner.query(`
      ALTER TABLE "elchi_shipment" DROP COLUMN IF EXISTS "remainder_of_shipment_id"
    `);
  }
}
