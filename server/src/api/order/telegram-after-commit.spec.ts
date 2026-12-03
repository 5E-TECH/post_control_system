/// <reference types="jest" />
import * as fs from 'fs';
import * as path from 'path';
import { OrderService } from './order.service';

/**
 * TELEGRAM XABARI TRANZAKSIYA ICHIDA KUTILMAYDI.
 *
 * ⚠️ 2026-12-03 audit (integrations-8 / data-5): `cancelOrder` va
 * `partlySold` market guruhiga xabarni tranzaksiya ichida `await` qilardi —
 * buyurtma va kassa qatorlari qulfda turganda. Telegram sekinlashsa har bir
 * bekor qilish bazani ushlab turardi va tizim qotib qolishi mumkin edi.
 */

const src = fs.readFileSync(path.join(__dirname, 'order.service.ts'), 'utf8');

function methodBody(name: string): string {
  const start = src.indexOf(`  async ${name}(`);
  if (start < 0) throw new Error(`method not found: ${name}`);
  const next = src.indexOf('\n  async ', start + 10);
  return src.slice(start, next < 0 ? undefined : next);
}

describe('Telegram xabarlari commit dan keyin', () => {
  it.each(['cancelOrder', 'partlySold'])(
    '%s: tranzaksiya ichida sendMessageToGroup kutilmaydi',
    (name) => {
      const body = methodBody(name);
      const commitAt = body.indexOf('await queryRunner.commitTransaction()');
      expect(commitAt).toBeGreaterThan(0);
      const beforeCommit = body.slice(0, commitAt);
      expect(beforeCommit).not.toContain(
        'await this.botService.sendMessageToGroup(',
      );
      expect(body.slice(commitAt)).toContain(
        'this.sendGroupNoticeAfterCommit(',
      );
    },
  );

  it('yuborish xatosi chaqiruvchiga chiqmaydi — faqat jurnalga yoziladi', async () => {
    const svc = Object.create(OrderService.prototype) as OrderService;
    const warn = jest.fn();
    Object.assign(svc as unknown as Record<string, unknown>, {
      botService: {
        sendMessageToGroup: jest
          .fn()
          .mockRejectedValue(new Error('telegram down')),
      },
      logger: { warn, log: jest.fn(), error: jest.fn() },
    });
    expect(() =>
      (
        svc as unknown as {
          sendGroupNoticeAfterCommit: (g: string, t: string) => void;
        }
      ).sendGroupNoticeAfterCommit('-100', 'salom'),
    ).not.toThrow();
    await new Promise((r) => setImmediate(r));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('telegram down'));
  });
});
