import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import config from 'src/config';
import {
  Cashbox_type,
  FinancialSource_type,
  PaymentMethod,
  Roles,
  Source_type,
} from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { CashEntity } from 'src/core/entity/cash-box.entity';
import { CashboxExpenseCategoryEntity } from 'src/core/entity/cashbox-expense-category.entity';
import { CashboxHistoryEntity } from 'src/core/entity/cashbox-history.entity';
import { FinancialBalanceHistoryEntity } from 'src/core/entity/financial-balance-history.entity';
import { CashBoxService } from '../cash-box.service';
import {
  EXPENSE_CATEGORY_NONE,
  ExpenseCategoryService,
  UNCATEGORIZED_EXPENSE_LABEL,
} from './expense-category.service';

/**
 * QO'LDA CHIQIM KATEGORIYASI — `FEATURE_EXPENSE_CATEGORIES` (ega, 2026-12-09).
 *
 * Har bir holat ikki marta tekshiriladi:
 *   - flag O'CHIQ (Beepost) — hech narsa o'zgarmagan: kategoriya so'ralmaydi,
 *     yozilmaydi, javobda yangi maydon yo'q;
 *   - flag YOQIQ (Rizo) — kategoriya majburiy, tarixga nom nusxasi bilan
 *     yoziladi, hisobotda kategoriya kesimi bor.
 */

const SA = { id: 'sa-1', role: Roles.SUPERADMIN } as JwtPayload;
const CAT_ID = '11111111-1111-4111-8111-111111111111';
const CUSTOM_ID = '22222222-2222-4222-8222-222222222222';

const setFlag = (on: boolean) => {
  (
    config as { FEATURE_EXPENSE_CATEGORIES: boolean }
  ).FEATURE_EXPENSE_CATEGORIES = on;
};
const ORIGINAL_FLAG = config.FEATURE_EXPENSE_CATEGORIES;
afterAll(() => setFlag(ORIGINAL_FLAG));

// ─────────────────────────── ExpenseCategoryService ───────────────────────────

function makeCategoryService(rows: Partial<CashboxExpenseCategoryEntity>[]) {
  const count = { value: 0 };
  const qb: Record<string, jest.Mock> = {};
  for (const m of ['where', 'andWhere', 'select']) qb[m] = jest.fn(() => qb);
  qb.getCount = jest.fn(async () => count.value);
  qb.getRawOne = jest.fn(async () => ({ max: 17 }));
  const repo = {
    find: jest.fn(async () => rows),
    findOne: jest.fn(
      async ({ where }: { where: { id: string } }) =>
        rows.find((r) => r.id === where.id && !r.is_deleted) ?? null,
    ),
    createQueryBuilder: jest.fn(() => qb),
    create: jest.fn((x: object) => ({ id: 'new-1', ...x })),
    save: jest.fn(async (x: object) => x),
  };
  const activityLog = { log: jest.fn() };
  const svc = new ExpenseCategoryService(repo as never, activityLog as never);
  return { svc, repo, qb, count, activityLog };
}

const DEFAULT_ROW = {
  id: CAT_ID,
  name: "Yoqilg'i",
  description: 'Benzin',
  sort_order: 2,
  is_default: true,
  is_deleted: false,
};
const CUSTOM_ROW = {
  id: CUSTOM_ID,
  name: 'Kiyim',
  description: null,
  sort_order: 18,
  is_default: false,
  is_deleted: false,
};

describe('ExpenseCategoryService', () => {
  describe("flag o'chiq (Beepost)", () => {
    beforeEach(() => setFlag(false));

    it("ro'yxat bo'sh va enabled=false — bazaga so'rov yo'q", async () => {
      const { svc, repo } = makeCategoryService([DEFAULT_ROW]);
      const res = await svc.list();
      expect(res.data).toEqual({ enabled: false, items: [] });
      expect(repo.find).not.toHaveBeenCalled();
    });

    it("qo'shish/tahrirlash/o'chirish — 404", async () => {
      const { svc, repo } = makeCategoryService([CUSTOM_ROW]);
      await expect(svc.create(SA, { name: 'X' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(
        svc.update(SA, CUSTOM_ID, { name: 'Y' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(svc.remove(SA, CUSTOM_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('chiqim kategoriyasi e’tiborsiz — yuborilgan bo‘lsa ham null', async () => {
      const { svc } = makeCategoryService([DEFAULT_ROW]);
      const manager = { findOne: jest.fn() };
      await expect(
        svc.resolveForExpense(manager as never, CAT_ID),
      ).resolves.toBeNull();
      await expect(
        svc.resolveForExpense(manager as never, undefined),
      ).resolves.toBeNull();
      expect(manager.findOne).not.toHaveBeenCalled();
    });
  });

  describe('flag yoqiq (Rizo)', () => {
    beforeEach(() => setFlag(true));

    it("ro'yxat: faol kategoriyalar sort_order bo'yicha, enabled=true", async () => {
      const { svc, repo } = makeCategoryService([DEFAULT_ROW, CUSTOM_ROW]);
      const res = await svc.list();
      expect(res.data.enabled).toBe(true);
      expect(res.data.items.map((i: { name: string }) => i.name)).toEqual([
        "Yoqilg'i",
        'Kiyim',
      ]);
      expect(repo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { is_deleted: false } }),
      );
    });

    it("qo'shish: nom kesiladi, oxiriga qo'yiladi, standart emas", async () => {
      const { svc, repo } = makeCategoryService([]);
      const res = await svc.create(SA, { name: '  Kiyim  ', description: '' });
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Kiyim',
          description: null,
          sort_order: 18,
          is_default: false,
          created_by: SA.id,
        }),
      );
      expect(res.statusCode).toBe(201);
    });

    it('band nom (katta-kichik harf farqsiz) — 409', async () => {
      const { svc, count, repo } = makeCategoryService([]);
      count.value = 1;
      await expect(svc.create(SA, { name: 'yoqilg’i' })).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("baza unique xatosi (poyga) ham 409 bo'ladi", async () => {
      const { svc, repo } = makeCategoryService([]);
      repo.save.mockRejectedValueOnce(
        Object.assign(new Error('dup'), { code: '23505' }),
      );
      await expect(svc.create(SA, { name: 'Kiyim' })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it("standart kategoriyani tahrirlab/o'chirib bo'lmaydi — 403", async () => {
      const { svc, repo } = makeCategoryService([DEFAULT_ROW]);
      await expect(
        svc.update(SA, CAT_ID, { name: 'Benzin' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(svc.remove(SA, CAT_ID)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("superadmin qo'shganini tahrirlash va yumshoq o'chirish", async () => {
      const { svc, repo } = makeCategoryService([{ ...CUSTOM_ROW }]);
      await svc.update(SA, CUSTOM_ID, { name: 'Forma', description: ' x ' });
      expect(repo.save).toHaveBeenLastCalledWith(
        expect.objectContaining({ name: 'Forma', description: 'x' }),
      );
      await svc.remove(SA, CUSTOM_ID);
      expect(repo.save).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: CUSTOM_ID, is_deleted: true }),
      );
    });

    it("noto'g'ri id — 404 (bazaga bormaydi)", async () => {
      const { svc, repo } = makeCategoryService([]);
      await expect(svc.remove(SA, 'abc')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repo.findOne).not.toHaveBeenCalled();
    });

    it('chiqim: kategoriya MAJBURIY', async () => {
      const { svc } = makeCategoryService([]);
      const manager = { findOne: jest.fn() };
      await expect(
        svc.resolveForExpense(manager as never, undefined),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        svc.resolveForExpense(manager as never, ''),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("chiqim: o'chirilgan/yo'q kategoriya — 400", async () => {
      const { svc } = makeCategoryService([]);
      const manager = { findOne: jest.fn().mockResolvedValue(null) };
      await expect(
        svc.resolveForExpense(manager as never, CAT_ID),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(manager.findOne).toHaveBeenCalledWith(
        CashboxExpenseCategoryEntity,
        { where: { id: CAT_ID, is_deleted: false } },
      );
    });

    it('hisobot kesimi: kategoriyasiz qator «Kategoriyasiz»', async () => {
      const { svc } = makeCategoryService([]);
      const manager = {
        query: jest.fn().mockResolvedValue([
          { category_id: CAT_ID, name: "Yoqilg'i", total: '150000', cnt: 2 },
          { category_id: null, name: null, total: '90000', cnt: '2' },
        ]),
      };
      const rows = await svc.breakdown(manager as never, 10, 20);
      expect(rows).toEqual([
        {
          category_id: CAT_ID,
          name: "Yoqilg'i",
          total_amount: 150000,
          transaction_count: 2,
        },
        {
          category_id: null,
          name: UNCATEGORIZED_EXPENSE_LABEL,
          total_amount: 90000,
          transaction_count: 2,
        },
      ]);
      const [sql, params] = manager.query.mock.calls[0];
      expect(params).toEqual([FinancialSource_type.MANUAL_EXPENSE, 10, 20]);
      expect(sql).toContain('h.amount < 0');
    });
  });
});

// ─────────────────────────── CashBoxService.spendMoney ───────────────────────────

function makeCashbox() {
  const saved: Array<{ entity: unknown; row: Record<string, unknown> }> = [];
  const category = {
    id: CAT_ID,
    name: "Yoqilg'i",
    is_deleted: false,
  };
  const manager = {
    findOne: jest.fn(async (entity: unknown, opts: { where?: any }) => {
      if (
        entity === CashEntity &&
        opts?.where?.cashbox_type === Cashbox_type.MAIN
      ) {
        return {
          id: 'main-1',
          cashbox_type: Cashbox_type.MAIN,
          balance: 1_000_000,
          balance_cash: 1_000_000,
          balance_card: 0,
        };
      }
      if (entity === CashboxExpenseCategoryEntity) {
        return opts.where.id === CAT_ID ? category : null;
      }
      return null;
    }),
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((entity: unknown, row: Record<string, unknown>) => ({
      __entity: entity,
      ...row,
    })),
    save: jest.fn(async (row: Record<string, unknown>) => {
      saved.push({ entity: row?.__entity, row });
      return row;
    }),
  };
  const queryRunner = {
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager,
  };
  const activityLog = { log: jest.fn() };
  const svc = Object.create(CashBoxService.prototype) as CashBoxService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    dataSource: { createQueryRunner: () => queryRunner, manager },
    activityLog,
    requireOpenShift: jest.fn().mockResolvedValue(undefined),
    expenseCategories: new ExpenseCategoryService(
      {} as never,
      { log: jest.fn() } as never,
    ),
  });
  const rowsOf = (entity: unknown) =>
    saved.filter((s) => s.entity === entity).map((s) => s.row);
  return { svc, queryRunner, activityLog, rowsOf, manager };
}

const SPEND = {
  amount: 100_000,
  type: PaymentMethod.CASH,
  comment: 'benzin',
};

describe('CashBoxService.spendMoney — kategoriya', () => {
  it("flag o'chiq: avvalgidek — kategoriya yozilmaydi, yuborilgani ham e'tiborsiz", async () => {
    setFlag(false);
    const { svc, rowsOf, activityLog, queryRunner } = makeCashbox();
    await svc.spendMoney(SA, {
      ...SPEND,
      expense_category_id: CAT_ID,
    } as never);

    const [history] = rowsOf(CashboxHistoryEntity);
    expect(history).toMatchObject({
      source_type: Source_type.MANUAL_EXPENSE,
      amount: 100_000,
      expense_category_id: null,
      expense_category_name: null,
    });
    const [fbh] = rowsOf(FinancialBalanceHistoryEntity);
    expect(fbh).toMatchObject({
      source_type: FinancialSource_type.MANUAL_EXPENSE,
      amount: -100_000,
      expense_category_id: null,
      expense_category_name: null,
    });
    const log = activityLog.log.mock.calls[0][0];
    expect(log.description).toBe("Qo'lda chiqim: 100000 so'm — benzin");
    expect(log.new_value).toEqual({
      amount: 100_000,
      type: PaymentMethod.CASH,
      comment: 'benzin',
    });
    expect(queryRunner.commitTransaction).toHaveBeenCalled();
  });

  it("flag o'chiq: kategoriyasiz chiqim o'tadi", async () => {
    setFlag(false);
    const { svc, queryRunner } = makeCashbox();
    await svc.spendMoney(SA, { ...SPEND } as never);
    expect(queryRunner.commitTransaction).toHaveBeenCalled();
  });

  it('flag yoqiq: kategoriya id + nom nusxasi kassa tarixiga va daftarga yoziladi', async () => {
    setFlag(true);
    const { svc, rowsOf, activityLog } = makeCashbox();
    await svc.spendMoney(SA, {
      ...SPEND,
      expense_category_id: CAT_ID,
    } as never);

    for (const entity of [
      CashboxHistoryEntity,
      FinancialBalanceHistoryEntity,
    ]) {
      expect(rowsOf(entity)[0]).toMatchObject({
        expense_category_id: CAT_ID,
        expense_category_name: "Yoqilg'i",
      });
    }
    const log = activityLog.log.mock.calls[0][0];
    expect(log.new_value.expense_category).toBe("Yoqilg'i");
    expect(log.description).toContain("[Yoqilg'i]");
  });

  it('flag yoqiq: kategoriyasiz chiqim — 400, kassa o‘zgarmaydi', async () => {
    setFlag(true);
    const { svc, manager, queryRunner } = makeCashbox();
    await expect(
      svc.spendMoney(SA, { ...SPEND } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    // Kassa ham, tarix ham saqlanmadi.
    expect(manager.save).not.toHaveBeenCalled();
    expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
    expect(queryRunner.commitTransaction).not.toHaveBeenCalled();
  });

  it("flag yoqiq: o'chirilgan kategoriya — 400", async () => {
    setFlag(true);
    const { svc, queryRunner } = makeCashbox();
    await expect(
      svc.spendMoney(SA, { ...SPEND, expense_category_id: CUSTOM_ID } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(queryRunner.commitTransaction).not.toHaveBeenCalled();
  });
});

// ─────────────────────── Moliyaviy tarix va tahlil ───────────────────────

const FBH_ROW = {
  id: 'h-1',
  created_at: 1,
  source_type: FinancialSource_type.MANUAL_EXPENSE,
  amount: -100,
  balance_before: 0,
  balance_after: -100,
  comment: 'benzin',
  expense_category_id: CAT_ID,
  expense_category_name: "Yoqilg'i",
};

function makeReports() {
  const qb: Record<string, jest.Mock> = {};
  for (const m of [
    'leftJoinAndSelect',
    'orderBy',
    'addOrderBy',
    'skip',
    'take',
    'andWhere',
    'where',
    'select',
    'addSelect',
    'groupBy',
  ]) {
    qb[m] = jest.fn(() => qb);
  }
  qb.getManyAndCount = jest.fn(async () => [[FBH_ROW], 1]);
  qb.getMany = jest.fn(async () => [FBH_ROW]);
  qb.getRawMany = jest.fn(async () => []);
  qb.getRawOne = jest.fn(async () => ({}));
  const manager = {
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
  };
  const expenseCategories = new ExpenseCategoryService(
    {} as never,
    { log: jest.fn() } as never,
  );
  const breakdown = jest
    .spyOn(expenseCategories, 'breakdown')
    .mockResolvedValue([
      {
        category_id: CAT_ID,
        name: "Yoqilg'i",
        total_amount: 300,
        transaction_count: 2,
      },
      {
        category_id: null,
        name: UNCATEGORIZED_EXPENSE_LABEL,
        total_amount: 100,
        transaction_count: 1,
      },
    ]);
  const svc = Object.create(CashBoxService.prototype) as CashBoxService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    dataSource: { manager },
    financialHistoryRepo: { createQueryBuilder: jest.fn(() => qb) },
    expenseCategories,
  });
  return { svc, qb, breakdown };
}

const whereSql = (qb: Record<string, jest.Mock>) =>
  qb.andWhere.mock.calls.map((c) => c[0] as string);

describe('Moliyaviy tarix — kategoriya', () => {
  it("flag o'chiq: javobda expense_category maydoni yo'q, filtr e'tiborsiz", async () => {
    setFlag(false);
    const { svc, qb } = makeReports();
    const res = await svc.financialBalanceHistory({
      expenseCategoryId: CAT_ID,
    });
    expect(res.data.history[0]).not.toHaveProperty('expense_category');
    expect(whereSql(qb).join(' ')).not.toContain('expense_category_id');
  });

  it('flag yoqiq: qatorda kategoriya nusxasi', async () => {
    setFlag(true);
    const { svc } = makeReports();
    const res = await svc.financialBalanceHistory({});
    expect(res.data.history[0].expense_category).toEqual({
      id: CAT_ID,
      name: "Yoqilg'i",
    });
  });

  it('flag yoqiq: filtr — uuid va «none» (kategoriyasiz)', async () => {
    setFlag(true);
    let r = makeReports();
    await r.svc.financialBalanceHistory({ expenseCategoryId: CAT_ID });
    expect(whereSql(r.qb)).toEqual(
      expect.arrayContaining([
        'h.source_type = :manualExpense',
        'h.expense_category_id = :expenseCategoryId',
      ]),
    );
    r = makeReports();
    await r.svc.financialBalanceHistory({
      expenseCategoryId: EXPENSE_CATEGORY_NONE,
    });
    expect(whereSql(r.qb)).toEqual(
      expect.arrayContaining(['h.expense_category_id IS NULL']),
    );
  });

  it("flag yoqiq: noto'g'ri filtr — 400", async () => {
    setFlag(true);
    const { svc } = makeReports();
    await expect(
      svc.financialBalanceHistory({ expenseCategoryId: "1' or 1=1" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('Moliyaviy tahlil — kategoriya kesimi', () => {
  it("flag o'chiq: expenseByCategory yo'q, so'rov ham yo'q", async () => {
    setFlag(false);
    const { svc, breakdown } = makeReports();
    const res = await svc.financialBalanceAnalytics({});
    expect(res.data).not.toHaveProperty('expenseByCategory');
    expect(res.data.topTransactions[0]).not.toHaveProperty('expense_category');
    expect(breakdown).not.toHaveBeenCalled();
  });

  it('flag yoqiq: kategoriyalar ulushi (%) bilan, «Kategoriyasiz» alohida', async () => {
    setFlag(true);
    const { svc, breakdown } = makeReports();
    const res = await svc.financialBalanceAnalytics({
      fromDate: '2026-12-01',
      toDate: '2026-12-09',
    });
    expect(breakdown).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Number),
      expect.any(Number),
    );
    expect(res.data.expenseByCategory).toEqual([
      expect.objectContaining({
        name: "Yoqilg'i",
        total_amount: 300,
        percentage: 75,
      }),
      expect.objectContaining({
        category_id: null,
        name: UNCATEGORIZED_EXPENSE_LABEL,
        percentage: 25,
      }),
    ]);
  });
});
