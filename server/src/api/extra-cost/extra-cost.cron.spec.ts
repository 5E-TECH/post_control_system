/// <reference types="jest" />
import { ExtraCostCron } from './extra-cost.cron';

/**
 * QO'SHIMCHA XARAJAT — ESLATMA VA AVTOMATIK TASDIQ.
 *
 * ⚠️ PRODUCTION NUQSONI (2026-12-08). Market 2 kun javob bermasa eslatma
 * yuboriladi, yana 1 kundan keyin so'rov avtomatik tasdiqlanib, summa market
 * hisobidan yechiladi. Avto-tasdiq «eskalatsiya» belgisiga qarardi, belgi
 * esa eslatma YETMAGANDA ham qo'yilardi (market Telegram'ni ulamagan,
 * botni bloklagan) — ya'ni market bilmagan pul yechilardi.
 */

type Call = { method: string; args: unknown[] };

function buildCron(rows: Record<string, unknown>[]) {
  const calls: Call[] = [];
  const updates: { set: Record<string, unknown>; calls: Call[] }[] = [];

  const makeQb = () => {
    const own: Call[] = [];
    const qb: Record<string, jest.Mock> = {};
    const rec =
      (method: string, ret?: () => unknown) =>
      (...args: unknown[]) => {
        own.push({ method, args });
        calls.push({ method, args });
        return ret ? ret() : qb;
      };
    Object.assign(qb, {
      where: jest.fn(rec('where')),
      andWhere: jest.fn(rec('andWhere')),
      limit: jest.fn(rec('limit')),
      getMany: jest.fn(rec('getMany', () => Promise.resolve(rows))),
      update: jest.fn(rec('update')),
      set: jest.fn((partial: Record<string, unknown>) => {
        updates.push({ set: partial, calls: own });
        return qb;
      }),
      whereInIds: jest.fn(rec('whereInIds')),
      execute: jest.fn(rec('execute', () => Promise.resolve({ affected: 1 }))),
    });
    return qb;
  };

  const cron: any = Object.create(ExtraCostCron.prototype);
  cron.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  cron.requestRepo = { createQueryBuilder: jest.fn(makeQb) };
  cron.telegram = { sendReminder: jest.fn() };
  cron.decisions = { approve: jest.fn().mockResolvedValue(undefined) };
  return { cron, calls, updates };
}

const where = (calls: Call[]) =>
  calls
    .filter((c) => c.method === 'where' || c.method === 'andWhere')
    .map((c) => String(c.args[0]));

describe('ExtraCostCron — eslatma', () => {
  it('faqat YETGAN eslatmaga `reminder_sent_at` qo‘yiladi', async () => {
    const { cron, updates } = buildCron([
      { id: 'r-ok', status: 'pending' },
      { id: 'r-no-tg', status: 'pending' },
    ]);
    cron.telegram.sendReminder.mockImplementation((r: { id: string }) =>
      Promise.resolve(r.id === 'r-ok'),
    );

    await cron.escalateStale();

    const sent = updates.find((u) => 'reminder_sent_at' in u.set);
    expect(sent).toBeDefined();
    const ids = sent!.calls.find((c) => c.method === 'whereInIds')?.args[0];
    expect(ids).toEqual(['r-ok']);
    expect(cron.logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('eslatma YETMADI'),
    );
  });

  it('yetmagan eslatma ertasi kuni QAYTA olinadi (tanlov `reminder_sent_at IS NULL`)', async () => {
    const { cron, calls } = buildCron([]);
    await cron.escalateStale();
    const w = where(calls);
    expect(w).toContain('r.reminder_sent_at IS NULL');
    expect(w).not.toContain('r.escalated_at IS NULL');
  });

  it('«muddati o‘tgan» belgisi qayta urinishda SILJIMAYDI', async () => {
    const { cron, updates } = buildCron([{ id: 'r-1', status: 'pending' }]);
    cron.telegram.sendReminder.mockResolvedValue(false);

    await cron.escalateStale();

    const flag = updates.find((u) => 'escalated_at' in u.set);
    expect(where(flag!.calls)).toContain('escalated_at IS NULL');
    // Yetmadi — demak avto-tasdiq soati ham boshlanmaydi.
    expect(updates.some((u) => 'reminder_sent_at' in u.set)).toBe(false);
  });
});

describe('ExtraCostCron — avtomatik tasdiq', () => {
  it('faqat eslatmasi YETGAN so‘rovlarni oladi', async () => {
    const { cron, calls } = buildCron([]);
    await cron.backstopApprove();
    const w = where(calls);
    expect(w).toContain('r.reminder_sent_at IS NOT NULL');
    expect(w).toContain('r.reminder_sent_at < :cutoff');
    expect(w.some((x) => x.includes('escalated_at'))).toBe(false);
    expect(cron.decisions.approve).not.toHaveBeenCalled();
  });

  it('tanlanganlar `autoBackstop` bilan tasdiqlanadi', async () => {
    const { cron } = buildCron([
      { id: 'r-1', market_id: 'm-1', order_number: 7, amount: 15000 },
    ]);
    await cron.backstopApprove();
    expect(cron.decisions.approve).toHaveBeenCalledWith(
      'r-1',
      expect.objectContaining({ id: 'm-1', role: 'market' }),
      { autoBackstop: true },
    );
  });
});
