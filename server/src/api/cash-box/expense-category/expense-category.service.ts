import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import config from 'src/config';
import { FinancialSource_type } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { CashboxExpenseCategoryEntity } from 'src/core/entity/cashbox-expense-category.entity';
import { catchError, successRes } from 'src/infrastructure/lib/response';
import { EntityManager, Repository } from 'typeorm';
import { ActivityLogService } from '../../activity-log/activity-log.service';
import {
  CreateExpenseCategoryDto,
  UpdateExpenseCategoryDto,
} from './expense-category.dto';

/** Hisobot/filtrda kategoriyasiz (eski) qo'lda chiqimlar kaliti. */
export const EXPENSE_CATEGORY_NONE = 'none';
/** Kategoriyasiz qo'lda chiqimlar qatori nomi (hisobot va AI'da). */
export const UNCATEGORIZED_EXPENSE_LABEL = 'Kategoriyasiz';

export type ExpenseCategoryRef = { id: string; name: string };

export type ExpenseCategoryBreakdownRow = {
  /** `null` — «Kategoriyasiz» (kategoriya tanlanmagan eski chiqimlar). */
  category_id: string | null;
  name: string;
  total_amount: number;
  transaction_count: number;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Postgres unique buzilishi (nom band). */
const isUniqueViolation = (error: unknown) =>
  (error as { code?: string })?.code === '23505' ||
  (error as { driverError?: { code?: string } })?.driverError?.code === '23505';

/**
 * Qo'lda chiqim kategoriyalari (`FEATURE_EXPENSE_CATEGORIES`).
 *
 * Flag o'chiq (Beepost) bo'lsa: ro'yxat `enabled: false` bilan bo'sh
 * qaytadi (klient ekranni yashiradi), o'zgartirish 404, chiqimga kategoriya
 * yozilmaydi va hisobotda kategoriya kesimi berilmaydi.
 */
@Injectable()
export class ExpenseCategoryService {
  constructor(
    @InjectRepository(CashboxExpenseCategoryEntity)
    private readonly repo: Repository<CashboxExpenseCategoryEntity>,
    private readonly activityLog: ActivityLogService,
  ) {}

  /** Flag — har chaqiruvda o'qiladi (testlar almashtira oladi). */
  isEnabled(): boolean {
    return config.FEATURE_EXPENSE_CATEGORIES === true;
  }

  private requireEnabled(): void {
    if (!this.isEnabled()) {
      throw new NotFoundException(
        'Xarajat kategoriyalari bu serverda yoqilmagan',
      );
    }
  }

  private toDto(c: CashboxExpenseCategoryEntity) {
    return {
      id: c.id,
      name: c.name,
      description: c.description ?? null,
      sort_order: c.sort_order,
      is_default: c.is_default,
    };
  }

  // ==================== RO'YXAT VA BOSHQARUV ====================

  /** Faol kategoriyalar + flag holati (klient shu bilan ekranni ko'rsatadi). */
  async list() {
    try {
      if (!this.isEnabled()) {
        return successRes(
          { enabled: false, items: [] },
          200,
          'Expense categories',
        );
      }
      const items = await this.repo.find({
        where: { is_deleted: false },
        order: { sort_order: 'ASC', created_at: 'ASC' },
      });
      return successRes(
        { enabled: true, items: items.map((c) => this.toDto(c)) },
        200,
        'Expense categories',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  /** Faol qatorlar orasida shu nom bormi (`exceptId` — o'zi hisoblanmaydi). */
  private async nameTaken(name: string, exceptId?: string): Promise<boolean> {
    const qb = this.repo
      .createQueryBuilder('c')
      .where('c.is_deleted = false')
      .andWhere('lower(btrim(c.name)) = lower(btrim(:name))', { name });
    if (exceptId) qb.andWhere('c.id <> :exceptId', { exceptId });
    return (await qb.getCount()) > 0;
  }

  async create(user: JwtPayload, dto: CreateExpenseCategoryDto) {
    try {
      this.requireEnabled();
      const name = dto.name.trim();
      if (await this.nameTaken(name)) {
        throw new ConflictException(
          `«${name}» nomli kategoriya allaqachon bor`,
        );
      }
      const raw = await this.repo
        .createQueryBuilder('c')
        .select('COALESCE(MAX(c.sort_order), 0)', 'max')
        .getRawOne<{ max: string | number }>();
      const saved = await this.repo.save(
        this.repo.create({
          name,
          description: dto.description?.trim() || null,
          sort_order: Number(raw?.max ?? 0) + 1,
          is_default: false,
          is_deleted: false,
          created_by: user.id,
          updated_by: user.id,
        }),
      );
      this.activityLog.log({
        entity_type: 'expense_category',
        entity_id: saved.id,
        action: 'create',
        new_value: { name: saved.name, description: saved.description },
        description: `Xarajat kategoriyasi qo'shildi: ${saved.name}`,
        user,
      });
      return successRes(this.toDto(saved), 201, 'Expense category created');
    } catch (error) {
      if (isUniqueViolation(error)) {
        return catchError(
          new ConflictException('Bu nomli kategoriya allaqachon bor'),
        );
      }
      return catchError(error);
    }
  }

  /** Faol (o'chirilmagan) kategoriya, standart bo'lsa — 403. */
  private async findEditable(
    id: string,
  ): Promise<CashboxExpenseCategoryEntity> {
    if (!UUID_RE.test(id)) {
      throw new NotFoundException('Kategoriya topilmadi');
    }
    const category = await this.repo.findOne({
      where: { id, is_deleted: false },
    });
    if (!category) {
      throw new NotFoundException('Kategoriya topilmadi');
    }
    if (category.is_default) {
      throw new ForbiddenException(
        "Standart kategoriyani o'zgartirib yoki o'chirib bo'lmaydi",
      );
    }
    return category;
  }

  async update(user: JwtPayload, id: string, dto: UpdateExpenseCategoryDto) {
    try {
      this.requireEnabled();
      const category = await this.findEditable(id);
      const old = { name: category.name, description: category.description };
      if (dto.name !== undefined) {
        const name = dto.name.trim();
        if (await this.nameTaken(name, category.id)) {
          throw new ConflictException(
            `«${name}» nomli kategoriya allaqachon bor`,
          );
        }
        category.name = name;
      }
      if (dto.description !== undefined) {
        category.description = dto.description.trim() || null;
      }
      category.updated_by = user.id;
      const saved = await this.repo.save(category);
      this.activityLog.log({
        entity_type: 'expense_category',
        entity_id: saved.id,
        action: 'update',
        old_value: old,
        new_value: { name: saved.name, description: saved.description },
        description: `Xarajat kategoriyasi tahrirlandi: ${old.name} → ${saved.name}`,
        user,
      });
      return successRes(this.toDto(saved), 200, 'Expense category updated');
    } catch (error) {
      if (isUniqueViolation(error)) {
        return catchError(
          new ConflictException('Bu nomli kategoriya allaqachon bor'),
        );
      }
      return catchError(error);
    }
  }

  /** Yumshoq o'chirish — tarix qatorlari nom nusxasini saqlab qoladi. */
  async remove(user: JwtPayload, id: string) {
    try {
      this.requireEnabled();
      const category = await this.findEditable(id);
      category.is_deleted = true;
      category.updated_by = user.id;
      await this.repo.save(category);
      this.activityLog.log({
        entity_type: 'expense_category',
        entity_id: category.id,
        action: 'delete',
        old_value: { name: category.name },
        description: `Xarajat kategoriyasi o'chirildi: ${category.name}`,
        user,
      });
      return successRes({ id: category.id }, 200, 'Expense category deleted');
    } catch (error) {
      return catchError(error);
    }
  }

  // ==================== QO'LDA CHIQIM ====================

  /**
   * Qo'lda chiqimga yoziladigan kategoriya (chiqim tranzaksiyasi ichida).
   *
   * Flag o'chiq — doim `null` (yuborilgan qiymat e'tiborsiz, Beepost
   * avvalgidek). Yoqiq — MAJBURIY: bo'sh, noto'g'ri yoki o'chirilgan
   * kategoriya 400.
   */
  async resolveForExpense(
    manager: EntityManager,
    categoryId: string | null | undefined,
  ): Promise<ExpenseCategoryRef | null> {
    if (!this.isEnabled()) return null;
    if (!categoryId) {
      throw new BadRequestException('Xarajat kategoriyasini tanlang');
    }
    const category = UUID_RE.test(categoryId)
      ? await manager.findOne(CashboxExpenseCategoryEntity, {
          where: { id: categoryId, is_deleted: false },
        })
      : null;
    if (!category) {
      throw new BadRequestException(
        "Tanlangan xarajat kategoriyasi topilmadi yoki o'chirilgan",
      );
    }
    return { id: category.id, name: category.name };
  }

  // ==================== HISOBOT ====================

  /**
   * Qo'lda chiqimlar kategoriya bo'yicha (moliyaviy daftar,
   * `financial_balance_history`). Kategoriyasiz eski chiqimlar — bitta
   * «Kategoriyasiz» qatori (`category_id: null`). Nom — kategoriyaning
   * HOZIRGI nomi (qayta nomlangan bo'lsa yangisi), jadvalda bo'lmasa —
   * yozilgan paytdagi nusxa.
   */
  async breakdown(
    manager: EntityManager,
    fromTs: number | null,
    toTs: number | null,
  ): Promise<ExpenseCategoryBreakdownRow[]> {
    const params: Array<string | number> = [
      FinancialSource_type.MANUAL_EXPENSE,
    ];
    let range = '';
    if (fromTs !== null) {
      params.push(fromTs);
      range += ` AND h.created_at >= $${params.length}`;
    }
    if (toTs !== null) {
      params.push(toTs);
      range += ` AND h.created_at <= $${params.length}`;
    }
    const rows: Array<{
      category_id: string | null;
      name: string | null;
      total: string | number;
      cnt: string | number;
    }> = await manager.query(
      `SELECT h.expense_category_id AS category_id,
              COALESCE(c.name, MAX(h.expense_category_name)) AS name,
              SUM(-1 * h.amount)::bigint AS total,
              COUNT(*)::int AS cnt
         FROM financial_balance_history h
         LEFT JOIN cashbox_expense_category c ON c.id = h.expense_category_id
        WHERE h.source_type::text = $1 AND h.amount < 0${range}
        GROUP BY h.expense_category_id, c.name
        ORDER BY total DESC`,
      params,
    );
    return rows.map((r) => ({
      category_id: r.category_id ?? null,
      name: r.category_id
        ? r.name || UNCATEGORIZED_EXPENSE_LABEL
        : UNCATEGORIZED_EXPENSE_LABEL,
      total_amount: Number(r.total) || 0,
      transaction_count: Number(r.cnt) || 0,
    }));
  }
}
