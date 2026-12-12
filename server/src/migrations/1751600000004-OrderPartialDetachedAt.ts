import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * QISMAN SOTUV ROLLBACKI — AJRALGAN BOLA BUYURTMA BELGISI.
 *
 * Qisman sotilgan buyurtma rollback qilinganda hali `cancelled` bo'lgan bola
 * ota buyurtmaga qo'shiladi. Qaytish pochtasidagi / markazdagi / yopilgan
 * bola esa alohida qoladi — endi uning summasi ota buyurtmaning tiklangan
 * narxidan AYIRILADI va bolaga `partial_detached_at` belgisi qo'yiladi:
 * keyingi sotuv-rollback siklida summa ikkinchi marta ayirilmaydi.
 *
 * Mavjud qatorlar NULL qoladi. Pulga tegmaydi. Migratsiya IDEMPOTENT.
 */
export class OrderPartialDetachedAt1751600000004 implements MigrationInterface {
  name = 'OrderPartialDetachedAt1751600000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order"
        ADD COLUMN IF NOT EXISTS "partial_detached_at" bigint
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order" DROP COLUMN IF EXISTS "partial_detached_at"
    `);
  }
}
