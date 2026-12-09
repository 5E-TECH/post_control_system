import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * QO'LDA CHIQIM KATEGORIYASI (`FEATURE_EXPENSE_CATEGORIES`, ega 2026-12-09).
 *
 * ── NEGA ────────────────────────────────────────────────────────────────
 *
 * Rizo moliyaviy hisobotida qo'lda chiqimlar bitta «Qo'lda chiqim» qatori
 * edi — nimaga qancha ketgani faqat izohdan (AI taxmini bilan) bilinardi.
 * Endi chiqim paytida kategoriya tanlanadi (Elchi pochtadagi kabi) va
 * hisobot shu kategoriyalar bo'yicha kesim beradi.
 *
 * ── NIMA QO'SHILADI ─────────────────────────────────────────────────────
 *
 *   1. `cashbox_expense_category` — kategoriyalar ro'yxati. Nom o'chirilmagan
 *      qatorlar orasida noyob (katta-kichik harf va chetdagi bo'shliq
 *      farqsiz, partial unique indeks). O'chirish yumshoq (`is_deleted`).
 *   2. 17 ta STANDART kategoriya (`is_default = true`, Elchi ro'yxati) —
 *      superadmin ularni tahrirlay/o'chira olmaydi, o'zi yangisini qo'shadi.
 *      Shu nomdagi o'chirilmagan qator bo'lsa o'tkazib yuboriladi.
 *   3. `cashbox_history` va `financial_balance_history` ga
 *      `expense_category_id` (uuid) + `expense_category_name` (nom NUSXASI)
 *      — ikkalasi NULL. Hisobot `financial_balance_history` dan o'qiydi,
 *      kassa tarixi `cashbox_history` dan.
 *
 * ── MAVJUD MA'LUMOT ─────────────────────────────────────────────────────
 *
 * Faqat qo'shuvchi: mavjud qatorlar O'ZGARTIRILMAYDI (yangi ustunlar NULL —
 * eski chiqimlar hisobotda «Kategoriyasiz»). `ADD COLUMN ... NULL` defaultsiz
 * — Postgres'da jadvalni qayta yozmaydi. Pulga tegmaydi. Beepost bazasida
 * ham zararsiz: flag o'chiq bo'lsa jadval va ustunlar ishlatilmaydi.
 *
 * Tashqi kalit ATAYLAB yo'q: kategoriya hech qachon qattiq o'chirilmaydi,
 * tarix esa nom nusxasiga tayanadi.
 *
 * Migratsiya IDEMPOTENT (`IF NOT EXISTS`, seed nom bo'yicha tekshiradi).
 */
export const CASHBOX_EXPENSE_CATEGORY_SEED: ReadonlyArray<{
  name: string;
  description: string;
}> = Object.freeze([
  { name: 'Ovqatlanish', description: 'Xodimlarning ovqati, tushlik' },
  { name: "Yoqilg'i", description: 'Benzin, gaz, dizel' },
  {
    name: 'Avtomobil xarajatlari',
    description: "Ta'mirlash, moy almashtirish, ehtiyot qismlar",
  },
  { name: 'Ijara (arenda)', description: 'Filial, ombor, ofis ijarasi' },
  { name: "Kommunal to'lovlar", description: 'Elektr, suv, gaz, chiqindi' },
  { name: 'Internet va aloqa', description: 'Internet, telefon, SIM-karta' },
  { name: 'Xodimlar oyligi', description: 'Oylik, avans, bonus' },
  {
    name: 'Yetkazib berish',
    description: 'Tashqi transport, yuk tashish xizmati',
  },
  {
    name: 'Qadoqlash materiallari',
    description: 'Paket, skotch, quti, yorliq',
  },
  {
    name: 'Ofis xarajatlari',
    description: "Qog'oz, ruchka, printer, kanselyariya",
  },
  {
    name: "Ta'mirlash",
    description: "Filial, ombor va ofis jihozlarini ta'mirlash",
  },
  {
    name: 'Texnika va jihozlar',
    description: 'Kompyuter, printer, skaner, mebel',
  },
  {
    name: 'Reklama va marketing',
    description: 'Telegram, Instagram reklamasi, banner',
  },
  {
    name: 'Xizmat xarajatlari',
    description: 'Bank komissiyasi, dastur obunalari',
  },
  {
    name: "Soliq va majburiy to'lovlar",
    description: 'Soliq, davlat bojlari',
  },
  {
    name: "Tozalik va xo'jalik",
    description: "Tozalash vositalari, xo'jalik buyumlari",
  },
  { name: 'Qaytarilgan pullar', description: 'Mijozga pul qaytarish' },
]);

export class CashboxExpenseCategories1751400000000
  implements MigrationInterface
{
  name = 'CashboxExpenseCategories1751400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1) Kategoriyalar jadvali
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "cashbox_expense_category" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" bigint NOT NULL,
        "updated_at" bigint NOT NULL,
        "name" varchar(100) NOT NULL,
        "description" varchar(500),
        "sort_order" integer NOT NULL DEFAULT 0,
        "is_default" boolean NOT NULL DEFAULT false,
        "is_deleted" boolean NOT NULL DEFAULT false,
        "created_by" uuid,
        "updated_by" uuid,
        CONSTRAINT "PK_cashbox_expense_category" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_CASHBOX_EXPENSE_CATEGORY_NAME"
          CHECK (length(btrim("name")) > 0)
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_CASHBOX_EXPENSE_CATEGORY_NAME"
        ON "cashbox_expense_category" (lower(btrim("name")))
        WHERE "is_deleted" = false
    `);

    // 2) Standart kategoriyalar — parametrlar bilan (nomlardagi `'`
    //    SQL'da qochirilmaydi). Shu nomdagi faol qator bo'lsa tashlanadi.
    for (const [index, category] of CASHBOX_EXPENSE_CATEGORY_SEED.entries()) {
      await queryRunner.query(
        `
        INSERT INTO "cashbox_expense_category"
          ("created_at", "updated_at", "name", "description", "sort_order", "is_default")
        SELECT now_ms, now_ms, $1::varchar, $2::varchar, $3::int, true
          FROM (SELECT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::bigint AS now_ms) t
         WHERE NOT EXISTS (
           SELECT 1 FROM "cashbox_expense_category"
            WHERE lower(btrim("name")) = lower(btrim($1::varchar))
              AND "is_deleted" = false
         )
      `,
        [category.name, category.description, index + 1],
      );
    }

    // 3) Tarix qatorlarida kategoriya (NULL — eski qatorlar o'zgarmaydi)
    for (const table of ['cashbox_history', 'financial_balance_history']) {
      await queryRunner.query(`
        ALTER TABLE "${table}"
          ADD COLUMN IF NOT EXISTS "expense_category_id" uuid,
          ADD COLUMN IF NOT EXISTS "expense_category_name" varchar(100)
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['financial_balance_history', 'cashbox_history']) {
      await queryRunner.query(`
        ALTER TABLE "${table}"
          DROP COLUMN IF EXISTS "expense_category_name",
          DROP COLUMN IF EXISTS "expense_category_id"
      `);
    }
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_CASHBOX_EXPENSE_CATEGORY_NAME"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "cashbox_expense_category"`);
  }
}
