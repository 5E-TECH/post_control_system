import { BaseEntity } from 'src/common/database/BaseEntity';
import { Column, Entity } from 'typeorm';

/**
 * Asosiy kassadan QO'LDA CHIQIM kategoriyasi («Yoqilg'i», «Ijara», …).
 *
 * Faqat `FEATURE_EXPENSE_CATEGORIES` yoqiq serverda (Rizo) ishlatiladi —
 * jadval Beepost bazasida ham bor, lekin u yerda o'qilmaydi.
 *
 *  - `is_default = true` — migratsiya seed qilgan standart kategoriya:
 *    tahrirlab ham, o'chirib ham bo'lmaydi (servis 403 beradi).
 *  - Superadmin qo'shganlari tahrirlanadi va o'chiriladi.
 *  - O'chirish YUMSHOQ (`is_deleted`): tarix qatorlari nom nusxasini
 *    (`cashbox_history.expense_category_name`) saqlaydi, o'chirilgan nom
 *    qayta ishlatilishi mumkin.
 *
 * ⚠️ Nom noyobligi (katta-kichik harf farqsiz, faqat o'chirilmaganlar
 * orasida) — migratsiyadagi `UQ_CASHBOX_EXPENSE_CATEGORY_NAME` partial
 * indeksi (`lower(btrim(name))`). TypeORM dekoratori ifoda indeksini
 * ifodalay olmaydi; `synchronize` o'chiq, manba — migratsiya.
 */
@Entity('cashbox_expense_category')
export class CashboxExpenseCategoryEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'boolean', default: false })
  is_deleted: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string | null;
}
