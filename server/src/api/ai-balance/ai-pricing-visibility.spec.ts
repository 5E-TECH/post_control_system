import { NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import config from 'src/config';
import { Roles } from 'src/common/enums';
import { AiPricingVisibleGuard } from 'src/common/guards/ai-pricing-visible.guard';
import { AiBalanceService } from './ai-balance.service';
import { AiBalanceController } from './ai-balance.controller';
import { AiUsageController } from '../ai-usage/ai-usage.controller';
import { AiOrderService } from '../bots/order_create-bot/ai-order.service';
import { OrderBotUpdate } from '../bots/order_create-bot/order-bot.update';

/**
 * `FEATURE_HIDE_AI_PRICING` (ega, 2026-12-11 — Rizo): AI narxi, balansi va
 * real xarajati hech bir foydalanuvchiga ko'rinmaydi. O'chiq holat —
 * Beepost'da hech narsa o'zgarmagani kafolati.
 */
describe('FEATURE_HIDE_AI_PRICING', () => {
  const original = config.FEATURE_HIDE_AI_PRICING;
  afterEach(() => {
    config.FEATURE_HIDE_AI_PRICING = original;
  });

  // Konstruktorni chetlab o'tamiz — faqat kerakli maydonlar.
  const makeBalance = (
    state = { enabled: true, balance: 100, price: 300 },
  ): AiBalanceService => {
    const svc = Object.create(AiBalanceService.prototype);
    svc.getState = jest.fn().mockResolvedValue(state);
    return svc;
  };

  const makeAiOrder = (balance: AiBalanceService) => {
    const svc = Object.create(AiOrderService.prototype);
    svc.claude = { isEnabled: () => true };
    svc.aiBalance = balance;
    svc.userRepo = { findOne: jest.fn() };
    return svc as AiOrderService;
  };

  const makeBot = (balance: AiBalanceService) => {
    const bot = Object.create(OrderBotUpdate.prototype);
    bot.aiBalanceService = balance;
    return bot as {
      createReasonText: (r?: string) => string;
      buildSummaryText: (p: unknown[], marketId: string) => Promise<string>;
      aiBalanceSuffix: (ctx: unknown) => string;
    };
  };

  const market = { id: 'm1', role: Roles.MARKET } as never;

  describe("o'chiq (sukut, Beepost) — avvalgidek", () => {
    beforeEach(() => {
      config.FEATURE_HIDE_AI_PRICING = false;
    });

    it("guard o'tkazadi", () => {
      expect(new AiPricingVisibleGuard().canActivate()).toBe(true);
    });

    it('ai-availability balans va narxni qaytaradi', async () => {
      const res =
        await makeAiOrder(makeBalance()).aiAvailabilityForUser(market);
      expect(res).toMatchObject({
        available: false,
        balance: 100,
        price: 300,
        reason: 'insufficient',
      });
    });

    it('bot balans va narxni yozadi', async () => {
      const bot = makeBot(makeBalance());
      expect(bot.createReasonText('insufficient')).toContain('balans');
      const summary = await bot.buildSummaryText([], 'm1');
      expect(summary).toContain("AI balans: 100 so'm");
      expect(summary).toContain("300 so'm");
      expect(
        bot.aiBalanceSuffix({ session: { ai_balance_display: 50 } }),
      ).toContain("50 so'm");
    });
  });

  describe('yoqiq (Rizo) — narx hech kimga ko`rinmaydi', () => {
    beforeEach(() => {
      config.FEATURE_HIDE_AI_PRICING = true;
    });

    it('guard 404 qaytaradi', () => {
      expect(() => new AiPricingVisibleGuard().canActivate()).toThrow(
        NotFoundException,
      );
    });

    it.each([
      ['ai-balance', AiBalanceController],
      ['ai-usage', AiUsageController],
    ])('%s controlleri guard bilan yopilgan', (_name, ctrl) => {
      const guards = Reflect.getMetadata(GUARDS_METADATA, ctrl) ?? [];
      expect(guards).toContain(AiPricingVisibleGuard);
    });

    it('visiblePricing maydonlarni umuman bermaydi', () => {
      const svc = makeBalance();
      expect(svc.visiblePricing(100, 300)).toEqual({});
      expect(svc.visiblePricing(100)).toEqual({});
    });

    it('ai-availability balans va narxsiz', async () => {
      const res =
        await makeAiOrder(makeBalance()).aiAvailabilityForUser(market);
      expect(res).toMatchObject({ available: false, reason: 'insufficient' });
      expect(res).not.toHaveProperty('balance');
      expect(res).not.toHaveProperty('price');
    });

    it("bot so'm va balansni yozmaydi", async () => {
      const balance = makeBalance();
      const bot = makeBot(balance);
      const reason = bot.createReasonText('insufficient');
      expect(reason).not.toMatch(/so'm|balans|to'lov/i);
      const summary = await bot.buildSummaryText([], 'm1');
      expect(summary).not.toMatch(/so'm|balans/i);
      expect(balance.getState).not.toHaveBeenCalled();
      expect(bot.aiBalanceSuffix({ session: { ai_balance_display: 50 } })).toBe(
        '',
      );
    });
  });
});
