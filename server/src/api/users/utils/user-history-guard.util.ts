import { EntityManager } from 'typeorm';

/**
 * FOYDALANUVCHINI QATTIQ O'CHIRISHDAN OLDIN UNING TARIXINI TEKSHIRISH.
 *
 * ⚠️ NEGA KERAK (2026-12-03 audit, data-3): `DELETE /user/:id` qatorni
 * bazadan butunlay o'chiradi, `users` ga bog'langan ko'p jadval esa
 * `ON DELETE CASCADE`: buyurtmalar (`order.user_id`), kassa (`cash_box` →
 * `cashbox_history`), investor hisoblari, qo'shimcha xarajatlar va h.k.
 * Bitta noto'g'ri bosish marketning yuzlab sotilgan buyurtmalari va butun
 * pul tarixini yo'q qilardi — faqat zaxiradan tiklash mumkin edi.
 *
 * Endi: foydalanuvchining tizimda HAR QANDAY tarixi bo'lsa, o'chirish rad
 * etiladi — uning o'rniga bloklash kerak. Tarixsiz (xato yaratilgan)
 * foydalanuvchini avvalgidek o'chirish mumkin.
 *
 * Tekshiruv CASCADE bog'lanishlarni bazaning o'zidan (pg_catalog) o'qiydi,
 * ya'ni kelajakda `users` ga yangi jadval bog'lansa ham u avtomatik
 * hisobga olinadi.
 */

/**
 * Bu CASCADE jadvallardagi qator o'z-o'zidan "tarix" emas:
 *  - `cash_box` — har market/kuryerga avtomatik ochiladi; uning tarixi
 *    (`cashbox_history`) va qoldig'i alohida tekshiriladi;
 *  - `customer_market`, `courier_regions` — bog'lanish jadvallari;
 *  - `product` — mahsulot katalogi (sotuv bo'lsa `order` orqali ushlanadi).
 */
const NON_HISTORY_TABLES = new Set([
  'cash_box',
  'customer_market',
  'courier_regions',
  'product',
]);

const TABLE_LABELS: Record<string, string> = {
  order: 'buyurtmalar',
  cashbox_history: 'kassa tarixi',
  external_integration: 'tashqi sayt integratsiyasi',
  extra_cost_request: "qo'shimcha xarajatlar",
  investor_distribution: 'investor foyda taqsimoti',
  investor_capital_contribution: 'investor kapitali',
  investor_capital_withdrawal: 'investor kapital yechimi',
  investor_ownership_stake: 'investor ulushi',
  investor_basis_request: "investor so'rovlari",
};

export function historyLabel(table: string): string {
  return TABLE_LABELS[table] ?? table;
}

const quoteIdent = (name: string) => `"${String(name).replace(/"/g, '""')}"`;

/**
 * Foydalanuvchiga tegishli tarix bor jadvallar nomini qaytaradi
 * (bo'sh massiv — tarix yo'q, o'chirish xavfsiz).
 */
export async function findUserHistory(
  manager: EntityManager,
  userId: string,
): Promise<string[]> {
  // pg_catalog — information_schema'dan farqli, DB foydalanuvchisining
  // huquqlariga qarab jadvallarni yashirmaydi.
  const fks: Array<{ table_name: string; column_name: string }> =
    await manager.query(
      `SELECT DISTINCT cl.relname AS table_name, a.attname AS column_name
         FROM pg_catalog.pg_constraint c
         JOIN pg_catalog.pg_class cl ON cl.oid = c.conrelid
         JOIN pg_catalog.pg_attribute a
           ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
        WHERE c.contype = 'f'
          AND c.confrelid = 'users'::regclass
          -- Faqat CASCADE: aynan shular qatorni O'CHIRADI. SET NULL
          -- (jurnallar, smenalar, pochtalar) qatorni saqlab qoladi.
          AND c.confdeltype = 'c'`,
    );

  const found = new Set<string>();
  for (const { table_name, column_name } of fks) {
    if (NON_HISTORY_TABLES.has(table_name) || found.has(table_name)) continue;
    const rows = await manager.query(
      `SELECT 1 FROM ${quoteIdent(table_name)} WHERE ${quoteIdent(column_name)} = $1 LIMIT 1`,
      [userId],
    );
    if (rows.length) found.add(table_name);
  }

  // Kassaning o'zi tarix emas, lekin undagi harakatlar va qoldiq — tarix.
  const cash = await manager.query(
    `SELECT 1
       FROM "cash_box" c
      WHERE c."user_id" = $1
        AND (c."balance" <> 0
             OR EXISTS (SELECT 1 FROM "cashbox_history" h WHERE h."cashbox_id" = c."id"))
      LIMIT 1`,
    [userId],
  );
  if (cash.length) found.add('cashbox_history');

  return [...found];
}
