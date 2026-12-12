/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/require-await */
import { FindOperator } from 'typeorm';
import { OrderService } from './order.service';
import { Order_status } from 'src/common/enums';
import { OrderEntity } from 'src/core/entity/order.entity';
import { OrderItemEntity } from 'src/core/entity/order-item.entity';

/**
 * QISMAN SOTUV ROLLBACKI — QO'SHILMAGAN BOLA SUMMASI (e2e 2026-12-12, №590).
 *
 * 3 donali 300 000 lik buyurtma 1 donasi 100 000 ga sotildi, qolgan 2 dona
 * (200 000) bola buyurtma bo'lib qaytish pochtasiga ketdi va markazda qabul
 * qilindi. Keyin sotuv qaytarildi. Elchi ota buyurtmani 100 000 da qoldirdi,
 * Rizo esa `original_total_price` ni (300 000) shundayligicha tiklab,
 * 1 donali buyurtmani 300 000 qilib qo'yardi.
 */
type Child = Partial<OrderEntity> & { id: string };

function matches(row: Child, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, cond]) => {
    const value = (row as Record<string, unknown>)[key];
    if (cond instanceof FindOperator) {
      if (cond.type === 'not') return value !== cond.value;
      if (cond.type === 'isNull') return value == null;
      throw new Error(`kutilmagan operator: ${cond.type}`);
    }
    return value === cond;
  });
}

function buildRunner(
  children: Child[],
  parentItems: Partial<OrderItemEntity>[],
  elchiRows: Array<{ order_id: string; elchi_status: string | null }> = [],
) {
  const updates: Array<{ ids: unknown; patch: Record<string, unknown> }> = [];
  const softDeleted: string[] = [];
  const manager = {
    find: jest.fn(async (entity: unknown, opts: { where: any }) => {
      if (entity === OrderEntity) {
        return children.filter(
          (c) => !softDeleted.includes(c.id) && matches(c, opts.where),
        );
      }
      if (entity === OrderItemEntity) {
        return parentItems.filter((i) => i.orderId === opts.where.orderId);
      }
      return [];
    }),
    update: jest.fn(async (_entity: unknown, crit: any, patch: any) => {
      updates.push({ ids: crit.id, patch });
      const ids: string[] = crit.id?.value ?? [crit.id];
      for (const c of children) {
        if (ids.includes(c.id)) Object.assign(c, patch);
      }
    }),
    save: jest.fn(async (row: unknown) => row),
    create: jest.fn((_e: unknown, row: unknown) => row),
    softDelete: jest.fn(async (_e: unknown, crit: { id: string }) => {
      softDeleted.push(crit.id);
    }),
  };
  const query = jest.fn(async (_sql: string, params: [string[]]) =>
    elchiRows.filter((r) => params[0].includes(r.order_id)),
  );
  return { runner: { manager, query } as any, updates, softDeleted, query };
}

const svc: any = Object.create(OrderService.prototype);

function parent(extra: Partial<OrderEntity> = {}): OrderEntity {
  return {
    id: 'p-1',
    total_price: 100000,
    original_total_price: 300000,
    product_quantity: 1,
    ...extra,
  } as OrderEntity;
}

describe('mergePartialChildrenBack — qo’shilmagan bola summasi ayiriladi', () => {
  it('qaytish pochtasidagi bola qo’shilmaydi, summasi ayiriladi, belgi qo’yiladi', async () => {
    const child: Child = {
      id: 'c-1',
      parent_order_id: 'p-1',
      status: Order_status.CANCELLED_SENT,
      total_price: 200000,
      product_quantity: 2,
      partial_detached_at: null,
    };
    const { runner, softDeleted } = buildRunner([child], []);
    const order = parent();

    const merged = await svc.mergePartialChildrenBack(runner, order);

    expect(merged).toBe(0);
    expect(softDeleted).toEqual([]);
    expect(order.total_price).toBe(100000); // Elchi bilan bir xil
    expect(order.product_quantity).toBe(1);
    expect(order.original_total_price).toBeNull();
    expect(typeof child.partial_detached_at).toBe('number');
  });

  it('hali bekor (cancelled) bola qo’shiladi — summa to’liq tiklanadi (avvalgidek)', async () => {
    const child: Child = {
      id: 'c-1',
      parent_order_id: 'p-1',
      status: Order_status.CANCELLED,
      total_price: 200000,
      product_quantity: 2,
      partial_detached_at: null,
    };
    const items = [
      { id: 'i-1', orderId: 'p-1', productId: 'pr-1', quantity: 1 },
    ];
    const { runner, softDeleted } = buildRunner([child], items);
    // bola qatorlari
    runner.manager.find.mockImplementation(
      async (entity: unknown, opts: any) => {
        if (entity === OrderEntity) {
          return [child].filter(
            (c) => !softDeleted.includes(c.id) && matches(c, opts.where),
          );
        }
        if (opts.where.orderId === 'c-1') {
          return [{ productId: 'pr-1', quantity: 2, orderId: 'c-1' }];
        }
        return items;
      },
    );
    const order = parent();

    const merged = await svc.mergePartialChildrenBack(runner, order);

    expect(merged).toBe(1);
    expect(softDeleted).toEqual(['c-1']);
    expect(order.total_price).toBe(300000);
    expect(order.product_quantity).toBe(3);
    expect(items[0].quantity).toBe(3);
  });

  it('aralash: biri qo’shiladi, biri markazda — faqat markazdagisi ayiriladi', async () => {
    const a: Child = {
      id: 'c-a',
      parent_order_id: 'p-1',
      status: Order_status.CANCELLED,
      total_price: 100000,
      product_quantity: 1,
      partial_detached_at: null,
    };
    const b: Child = {
      id: 'c-b',
      parent_order_id: 'p-1',
      status: Order_status.CLOSED,
      total_price: 150000,
      product_quantity: 1,
      partial_detached_at: null,
    };
    const { runner } = buildRunner(
      [a, b],
      [{ id: 'i-1', orderId: 'p-1', productId: 'pr-1', quantity: 1 }],
    );
    const order = parent({ total_price: 50000, original_total_price: 300000 });

    await svc.mergePartialChildrenBack(runner, order);

    expect(order.total_price).toBe(150000); // 300 000 − 150 000
    expect(b.partial_detached_at).not.toBeNull();
    expect(a.partial_detached_at).toBeNull();
  });

  it('keyingi siklda oldin ayirilgan bola ikkinchi marta ayirilmaydi', async () => {
    // 1-sikl rollbackidan keyin: ota 100 000, bola belgilangan.
    const old: Child = {
      id: 'c-old',
      parent_order_id: 'p-1',
      status: Order_status.CLOSED,
      total_price: 200000,
      product_quantity: 2,
      partial_detached_at: 1765500000000,
    };
    const { runner, updates } = buildRunner([old], []);
    // 2-sikl: faqat narx tushirib 80 000 ga sotilgan, asl summa 100 000.
    const order = parent({ total_price: 80000, original_total_price: 100000 });

    await svc.mergePartialChildrenBack(runner, order);

    expect(order.total_price).toBe(100000);
    expect(updates).toEqual([]);
    expect(old.partial_detached_at).toBe(1765500000000);
  });

  it('eski buyurtma (original_total_price yo’q): narx o’zgarmaydi, bola belgilanadi', async () => {
    const child: Child = {
      id: 'c-1',
      parent_order_id: 'p-1',
      status: Order_status.CANCELLED_SENT,
      total_price: 200000,
      product_quantity: 2,
      partial_detached_at: null,
    };
    const { runner } = buildRunner([child], []);
    const order = parent({ original_total_price: null });

    await svc.mergePartialChildrenBack(runner, order);

    expect(order.total_price).toBe(100000);
    expect(child.partial_detached_at).not.toBeNull();
  });
});

describe('mergePartialChildrenBack — Elchi boshqaruvida qo’shilish `merged` signali bo’yicha', () => {
  const cancelledChild = (id: string, total: number, qty: number): Child => ({
    id,
    parent_order_id: 'p-1',
    status: Order_status.CANCELLED,
    total_price: total,
    product_quantity: qty,
    partial_detached_at: null,
  });

  it('Elchi qo’shgan (`merged`) kuryerdagi bola -> qo’shiladi', async () => {
    const child = cancelledChild('c-1', 200000, 2);
    const { runner, softDeleted } = buildRunner(
      [child],
      [],
      [{ order_id: 'c-1', elchi_status: 'merged' }],
    );
    const order = parent({ control_owner: 'elchi' });

    expect(await svc.mergePartialChildrenBack(runner, order)).toBe(1);
    expect(softDeleted).toEqual(['c-1']);
    expect(order.total_price).toBe(300000);
    expect(order.product_quantity).toBe(3);
  });

  it('Elchi qo’shMAgan (pochtaga solingan, jo’natilmagan) kuryerdagi bola -> ajratiladi, summasi ayiriladi', async () => {
    const child = cancelledChild('c-1', 200000, 2);
    const { runner, softDeleted } = buildRunner(
      [child],
      [],
      [{ order_id: 'c-1', elchi_status: 'cancelled' }],
    );
    const order = parent({ control_owner: 'elchi' });

    expect(await svc.mergePartialChildrenBack(runner, order)).toBe(0);
    expect(softDeleted).toEqual([]);
    expect(order.total_price).toBe(100000); // Elchi bilan bir xil
    expect(order.product_quantity).toBe(1);
    expect(typeof child.partial_detached_at).toBe('number');
  });

  it('aralash: signalli bola qo’shiladi, signalsizi ajratiladi', async () => {
    const a = cancelledChild('c-1', 100000, 1);
    const b = cancelledChild('c-2', 100000, 1);
    const { runner, softDeleted } = buildRunner(
      [a, b],
      [],
      [
        { order_id: 'c-1', elchi_status: 'merged' },
        { order_id: 'c-2', elchi_status: 'cancelled' },
      ],
    );
    const order = parent({ control_owner: 'elchi' });

    expect(await svc.mergePartialChildrenBack(runner, order)).toBe(1);
    expect(softDeleted).toEqual(['c-1']);
    expect(order.total_price).toBe(200000);
    expect(order.product_quantity).toBe(2);
    expect(a.partial_detached_at).toBeNull();
    expect(typeof b.partial_detached_at).toBe('number');
  });

  it('Elchi qolgan qismi bo’lmagan bola (Elchi yozuvi yo’q) -> avvalgidek qo’shiladi', async () => {
    const child = cancelledChild('c-1', 200000, 2);
    const { runner, softDeleted } = buildRunner([child], [], []);
    const order = parent({ control_owner: 'elchi' });

    expect(await svc.mergePartialChildrenBack(runner, order)).toBe(1);
    expect(softDeleted).toEqual(['c-1']);
  });

  it('boshqaruv Rizo’da (o’z qisman sotuvi) -> signal so’ralmaydi, kuryerdagi bola qo’shiladi', async () => {
    const child = cancelledChild('c-1', 200000, 2);
    const { runner, softDeleted, query } = buildRunner(
      [child],
      [],
      [{ order_id: 'c-1', elchi_status: 'cancelled' }],
    );
    const order = parent({ control_owner: null });

    expect(await svc.mergePartialChildrenBack(runner, order)).toBe(1);
    expect(softDeleted).toEqual(['c-1']);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('mergeDetachedElchiChild — kechikkan `merged`', () => {
  function build(opts: {
    child: Partial<OrderEntity>;
    parent: Partial<OrderEntity> | null;
    parentItems?: Array<Partial<OrderItemEntity>>;
    childItems?: Array<Partial<OrderItemEntity>>;
  }) {
    const updates: any[] = [];
    const softDeleted: string[] = [];
    const created: any[] = [];
    const m = {
      findOne: jest.fn(async (_e: unknown, { where }: any) => {
        if (where.id === 'c-1') return { id: 'c-1', ...opts.child };
        if (where.id === 'p-1')
          return opts.parent ? { id: 'p-1', ...opts.parent } : null;
        return null;
      }),
      find: jest.fn(async (_e: unknown, { where }: any) =>
        where.orderId === 'p-1'
          ? (opts.parentItems ?? [])
          : (opts.childItems ?? []),
      ),
      save: jest.fn(async (row: any) => row),
      create: jest.fn((_e: unknown, row: any) => {
        created.push(row);
        return row;
      }),
      update: jest.fn(async (_e: unknown, crit: any, patch: any) => {
        updates.push({ crit, patch });
      }),
      softDelete: jest.fn(async (_e: unknown, crit: any) => {
        softDeleted.push(crit.id);
      }),
    };
    const s: any = Object.create(OrderService.prototype);
    s.dataSource = { transaction: jest.fn(async (cb: any) => cb(m)) };
    s.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    return { s, m, updates, softDeleted, created };
  }

  const detachedChild = {
    parent_order_id: 'p-1',
    status: Order_status.CANCELLED,
    partial_detached_at: 1765500000000,
    total_price: 100000,
    product_quantity: 1,
  };

  it('bola kuryerda va ajratilgan, asl buyurtma kutilmoqda -> qo’shiladi', async () => {
    const { s, updates, softDeleted, created } = build({
      child: detachedChild,
      parent: {
        status: Order_status.WAITING,
        total_price: 200000,
        product_quantity: 2,
      },
      parentItems: [{ id: 'i-1', productId: 'A', quantity: 2, orderId: 'p-1' }],
      childItems: [{ id: 'i-2', productId: 'B', quantity: 1, orderId: 'c-1' }],
    });

    expect(await s.mergeDetachedElchiChild('c-1')).toEqual({ merged: true });
    expect(updates).toEqual([
      {
        crit: { id: 'p-1' },
        patch: { total_price: 300000, product_quantity: 3 },
      },
    ]);
    expect(created).toEqual([
      expect.objectContaining({ productId: 'B', quantity: 1, orderId: 'p-1' }),
    ]);
    expect(softDeleted).toEqual(['c-1']);
  });

  it('asl buyurtma yana sotilgan -> qo’shilmaydi, sabab qaytadi', async () => {
    const { s, updates, softDeleted } = build({
      child: detachedChild,
      parent: {
        status: Order_status.SOLD,
        total_price: 200000,
        product_quantity: 2,
      },
    });
    const res = await s.mergeDetachedElchiChild('c-1');
    expect(res).toEqual({ merged: false, reason: 'asl buyurtma holati: sold' });
    expect(updates).toEqual([]);
    expect(softDeleted).toEqual([]);
  });

  it('bola qaytish yo’lida (CANCELLED_SENT) -> qo’shilmaydi', async () => {
    const { s, softDeleted } = build({
      child: { ...detachedChild, status: Order_status.CANCELLED_SENT },
      parent: { status: Order_status.WAITING },
    });
    const res = await s.mergeDetachedElchiChild('c-1');
    expect(res.merged).toBe(false);
    expect(softDeleted).toEqual([]);
  });

  it('bola ajratilmagan -> qo’shilmaydi (ikki marta qo’shilmasin)', async () => {
    const { s, softDeleted } = build({
      child: { ...detachedChild, partial_detached_at: null },
      parent: { status: Order_status.WAITING },
    });
    const res = await s.mergeDetachedElchiChild('c-1');
    expect(res).toEqual({
      merged: false,
      reason: 'bola buyurtma ajratilmagan',
    });
    expect(softDeleted).toEqual([]);
  });
});
