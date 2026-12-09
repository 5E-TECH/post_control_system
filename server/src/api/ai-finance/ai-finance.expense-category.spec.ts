import config from 'src/config';
import { ExpenseCategoryService } from '../cash-box/expense-category/expense-category.service';
import { AiFinanceService } from './ai-finance.service';

/**
 * AI XARAJAT HISOBOTI — qo'lda chiqim kategoriyasi qayerdan olinadi.
 *
 *  - `FEATURE_EXPENSE_CATEGORIES` o'chiq (Beepost): avvalgidek — izohlar AI
 *    (kalit-so'z + Haiku) bilan kategoriyalanadi.
 *  - yoqiq (Rizo): xodim TANLAGAN kategoriya bo'yicha, AI chaqirilmaydi;
 *    kategoriyasiz eski chiqimlar «Kategoriyasiz».
 *  - Snapshot rejimi boshqa bo'lsa (flag almashgan) — qayta hisoblanadi.
 */

const CAT_ID = '11111111-1111-4111-8111-111111111111';
const setFlag = (on: boolean) => {
  (
    config as { FEATURE_EXPENSE_CATEGORIES: boolean }
  ).FEATURE_EXPENSE_CATEGORIES = on;
};
const ORIGINAL_FLAG = config.FEATURE_EXPENSE_CATEGORIES;
afterAll(() => setFlag(ORIGINAL_FLAG));

function makeSvc() {
  const fbhRepo = {
    manager: { tag: 'manager' },
    query: jest.fn(async (_sql: string, params: unknown[]) => {
      // commentGroups: 5-parametr — kategoriya id (bo'lsa).
      if (params[4] === CAT_ID) {
        return [
          { comment: 'benzin', cnt: 2, total: 250 },
          { comment: '(izohsiz)', cnt: 1, total: 50 },
        ];
      }
      return [{ comment: 'eski chiqim', cnt: 1, total: 100 }];
    }),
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
        transaction_count: 3,
      },
      {
        category_id: null,
        name: 'Kategoriyasiz',
        total_amount: 100,
        transaction_count: 1,
      },
    ]);
  const svc = Object.create(AiFinanceService.prototype) as AiFinanceService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    fbhRepo,
    expenseCategories,
    categoryCache: new Map(),
    claude: { isEnabled: () => false },
    logger: { log: jest.fn() },
  });
  const classify = jest
    .spyOn(svc as never, 'classifyComments')
    .mockImplementation((async (c: string[]) => c.map(() => 'Ovqat')) as never);
  return { svc, fbhRepo, breakdown, classify };
}

const buildCategories = (svc: AiFinanceService) =>
  (
    svc as unknown as {
      buildCategories: (
        from: number,
        to: number,
        totals: Record<string, number>,
      ) => Promise<Array<Record<string, any>>>;
    }
  ).buildCategories(1, 2, { salary: 0, bills: 0, manual_expense: 400 });

describe('AI xarajat hisoboti — qo‘lda chiqim kategoriyasi', () => {
  it("flag o'chiq: avvalgidek AI taxmini, tanlangan kategoriya o'qilmaydi", async () => {
    setFlag(false);
    const { svc, breakdown, classify } = makeSvc();
    const cats = await buildCategories(svc);
    expect(breakdown).not.toHaveBeenCalled();
    expect(classify).toHaveBeenCalled();
    // Avvalgi mantiq: AI nomi + taqsimlanmagan qoldiq «Boshqa» ga.
    expect(cats.map((c) => c.name)).toEqual(['Boshqa', 'Ovqat']);
  });

  it('flag yoqiq: tanlangan kategoriya bo‘yicha, AI chaqirilmaydi', async () => {
    setFlag(true);
    const { svc, fbhRepo, breakdown, classify } = makeSvc();
    const cats = await buildCategories(svc);

    expect(classify).not.toHaveBeenCalled();
    expect(breakdown).toHaveBeenCalledWith(fbhRepo.manager, 1, 2);
    expect(cats).toEqual([
      expect.objectContaining({
        name: "Yoqilg'i",
        total: 300,
        count: 3,
        source: 'manual_expense',
        examples: ['benzin'],
      }),
      expect.objectContaining({ name: 'Kategoriyasiz', total: 100 }),
    ]);

    // Har kategoriya ichidagi izohlar faqat o'sha kategoriyadan.
    const [[catSql, catParams], [noneSql, noneParams]] =
      fbhRepo.query.mock.calls;
    expect(catSql).toContain('expense_category_id = $5');
    expect(catParams[4]).toBe(CAT_ID);
    expect(noneSql).toContain('expense_category_id IS NULL');
    expect(noneParams).toHaveLength(4);
  });

  describe('snapshot rejimi', () => {
    const run = async (payload: Record<string, unknown>) => {
      const { svc } = makeSvc();
      const fresh = { byCategory: [], categoryMode: 'fresh' };
      const internals = svc as unknown as Record<string, jest.Mock>;
      internals.readSnapshot = jest
        .fn()
        .mockResolvedValue({ payload, computed_at: '1' });
      internals.computeExpenseReport = jest.fn().mockResolvedValue(fresh);
      internals.saveSnapshot = jest.fn().mockResolvedValue(undefined);
      const res = await svc.getExpenseReport('monthly');
      return { res, compute: internals.computeExpenseReport };
    };

    it("flag o'chiq: rejimsiz eski snapshot ishlatiladi (Beepost avvalgidek)", async () => {
      setFlag(false);
      const { res, compute } = await run({ byCategory: ['eski'] });
      expect(compute).not.toHaveBeenCalled();
      expect(res.data.cached).toBe(true);
    });

    it('flag yoqiq: AI rejimidagi snapshot eskirgan — qayta hisoblanadi', async () => {
      setFlag(true);
      const { res, compute } = await run({ byCategory: ['eski'] });
      expect(compute).toHaveBeenCalled();
      expect(res.data.cached).toBe(false);
    });

    it('flag yoqiq: manual rejimdagi snapshot ishlatiladi', async () => {
      setFlag(true);
      const { compute } = await run({ categoryMode: 'manual' });
      expect(compute).not.toHaveBeenCalled();
    });
  });
});
