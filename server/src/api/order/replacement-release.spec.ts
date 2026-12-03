/// <reference types="jest" />
import * as fs from 'fs';
import * as path from 'path';
import { Replacement_state } from 'src/common/enums';
import { OrderService } from './order.service';

/**
 * ALMASHTIRISH BEKOR/O'CHIRILSA ESKI BUYURTMA BO'SHATILADI.
 *
 * ⚠️ 2026-12-03 audit (orders-7): eski buyurtmadagi `is_replacement_return`
 * hech qachon tozalanmasdi — yangi (almashtirish) buyurtma bekor qilinsa
 * yoki o'chirilsa, eski buyurtma "qaytarilishi kutilmoqda" ro'yxatida
 * abadiy qolar va uni qayta almashtirib bo'lmasdi.
 */

type Release = (
  manager: unknown,
  newOrder: {
    id: string;
    replacement_of_order_id: string | null;
    replacement_state: Replacement_state | null;
  },
) => Promise<boolean>;

function setup(oldOrder: Record<string, unknown> | null) {
  const manager = {
    findOne: jest.fn().mockResolvedValue(oldOrder),
    save: jest.fn(async (x: unknown) => x),
  };
  const svc = Object.create(OrderService.prototype) as unknown as {
    releaseReplacementIfNotCollected: Release;
  };
  return { svc, manager };
}

const awaitingOld = () => ({
  id: 'old-1',
  is_replacement_return: true,
  replacement_state: Replacement_state.AWAITING_OLD_PICKUP,
});

describe('releaseReplacementIfNotCollected', () => {
  it("eski mahsulot hali olinmagan bo'lsa — eski buyurtma bo'shatiladi", async () => {
    const old = awaitingOld();
    const { svc, manager } = setup(old);
    const released = await svc.releaseReplacementIfNotCollected(manager, {
      id: 'new-1',
      replacement_of_order_id: 'old-1',
      replacement_state: Replacement_state.AWAITING_OLD_PICKUP,
    });
    expect(released).toBe(true);
    expect(manager.findOne.mock.calls[0][1]).toMatchObject({
      where: { id: 'old-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'old-1',
        is_replacement_return: false,
        replacement_state: null,
      }),
    );
  });

  it("kuryer eskisini allaqachon olgan bo'lsa (OLD_COLLECTED) — belgi qoladi", async () => {
    const { svc, manager } = setup(awaitingOld());
    const released = await svc.releaseReplacementIfNotCollected(manager, {
      id: 'new-1',
      replacement_of_order_id: 'old-1',
      replacement_state: Replacement_state.OLD_COLLECTED,
    });
    expect(released).toBe(false);
    expect(manager.findOne).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it("eski buyurtmaning o'zi OLD_COLLECTED bo'lsa ham tegilmaydi", async () => {
    const { svc, manager } = setup({
      ...awaitingOld(),
      replacement_state: Replacement_state.OLD_COLLECTED,
    });
    const released = await svc.releaseReplacementIfNotCollected(manager, {
      id: 'new-1',
      replacement_of_order_id: 'old-1',
      replacement_state: Replacement_state.AWAITING_OLD_PICKUP,
    });
    expect(released).toBe(false);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it("almashtirish bo'lmagan oddiy buyurtma — hech narsa qilinmaydi", async () => {
    const { svc, manager } = setup(awaitingOld());
    const released = await svc.releaseReplacementIfNotCollected(manager, {
      id: 'new-1',
      replacement_of_order_id: null,
      replacement_state: null,
    });
    expect(released).toBe(false);
    expect(manager.findOne).not.toHaveBeenCalled();
  });
});

describe('chaqiruv joylari', () => {
  const src = fs.readFileSync(path.join(__dirname, 'order.service.ts'), 'utf8');
  const methodBody = (name: string) => {
    const start = src.indexOf(`  async ${name}(`);
    if (start < 0) throw new Error(`method not found: ${name}`);
    const next = src.indexOf('\n  async ', start + 10);
    return src.slice(start, next < 0 ? undefined : next);
  };

  it.each(['cancelOrder', 'remove'])(
    "%s eski buyurtmani bo'shatadi (tranzaksiya ichida)",
    (name) => {
      expect(methodBody(name)).toContain(
        'await this.releaseReplacementIfNotCollected(queryRunner.manager, order)',
      );
    },
  );
});
