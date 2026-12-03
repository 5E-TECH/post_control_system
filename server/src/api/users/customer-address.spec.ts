import { Order_status, Post_status } from 'src/common/enums';
import { UserService } from './users.service';

/**
 * MIJOZ MANZILINI O'ZGARTIRISH (2026-12-03 audit, orders-10).
 *
 * Avval: ixtiyoriy (tartibsiz) buyurtma olinardi; hudud o'zgarmasa ham
 * buyurtma "ko'chirilib" hisoblagichlar ikki marta qo'shilardi; eski
 * pochtada boshqa buyurtmalar qolsa ham u qattiq o'chirilib, ular hech
 * qaysi pochtaga tegishli bo'lmay qolardi.
 */

type Opts = {
  oldPostRegion: string;
  newRegion: string;
  stillInOldPost: number;
};

function setup(opts: Opts) {
  const oldPost = {
    id: 'p-old',
    region_id: opts.oldPostRegion,
    status: Post_status.NEW,
    post_total_price: 300000,
    order_quantity: 3,
  };
  const order = {
    id: 'o-1',
    customer_id: 'cu-1',
    status: Order_status.RECEIVED,
    post_id: 'p-old',
    total_price: 100000,
  };
  const calls: string[] = [];
  const manager = {
    findOne: jest.fn(
      async (
        entity: { name: string },
        q: { where: Record<string, unknown> },
      ) => {
        if (entity.name === 'UserEntity') {
          return {
            id: 'cu-1',
            district_id: 'd-1',
            district: { assigned_region: opts.newRegion },
          };
        }
        if (entity.name === 'OrderEntity') {
          calls.push(`order-query:${JSON.stringify(q)}`);
          return order;
        }
        if (entity.name === 'DistrictEntity') return { id: 'd-2' };
        if (entity.name === 'PostEntity') {
          if (q.where.id === 'p-old') return oldPost;
          // region bo'yicha NEW pochta
          return q.where.region_id === opts.oldPostRegion ? oldPost : null;
        }
        return null;
      },
    ),
    create: jest.fn((_e: unknown, x: Record<string, unknown>) => ({
      id: 'p-new',
      ...x,
    })),
    save: jest.fn(async (x: unknown) => x),
    count: jest.fn().mockResolvedValue(opts.stillInOldPost),
    delete: jest.fn(),
  };
  const qr = {
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager,
  };
  const svc = Object.create(UserService.prototype) as UserService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    dataSource: { createQueryRunner: () => qr },
  });
  return { svc, manager, order, oldPost, calls };
}

describe('updateCustomerAddress', () => {
  it("o'zgartirib bo'ladigan eng yangi buyurtma tanlanadi", async () => {
    const { svc, calls } = setup({
      oldPostRegion: 'r-1',
      newRegion: 'r-1',
      stillInOldPost: 2,
    });
    await svc.updateCustomerAddress('cu-1', { address: 'Yangi' } as never);
    expect(calls[0]).toContain('"customer_id":"cu-1"');
    expect(calls[0]).toContain('"created_at":"DESC"');
    expect(calls[0]).toContain('"status"');
  });

  it("hudud o'zgarmasa buyurtma ko'chirilmaydi va hisoblagichlar tegilmaydi", async () => {
    const { svc, manager, oldPost } = setup({
      oldPostRegion: 'r-1',
      newRegion: 'r-1',
      stillInOldPost: 2,
    });
    await svc.updateCustomerAddress('cu-1', { address: 'Yangi' } as never);
    expect(oldPost).toMatchObject({
      post_total_price: 300000,
      order_quantity: 3,
    });
    expect(manager.delete).not.toHaveBeenCalled();
  });

  it("eski pochtada boshqa buyurtmalar qolsa u o'chirilmaydi", async () => {
    const { svc, manager, oldPost, order } = setup({
      oldPostRegion: 'r-1',
      newRegion: 'r-2',
      stillInOldPost: 2,
    });
    await svc.updateCustomerAddress('cu-1', { district_id: 'd-2' } as never);
    expect(order.post_id).toBe('p-new');
    expect(manager.delete).not.toHaveBeenCalled();
    expect(oldPost).toMatchObject({
      post_total_price: 200000,
      order_quantity: 2,
    });
  });

  it("eski pochtada buyurtma qolmasa — o'chiriladi", async () => {
    const { svc, manager } = setup({
      oldPostRegion: 'r-1',
      newRegion: 'r-2',
      stillInOldPost: 0,
    });
    await svc.updateCustomerAddress('cu-1', { district_id: 'd-2' } as never);
    expect(manager.delete).toHaveBeenCalledWith(expect.anything(), {
      id: 'p-old',
    });
  });
});
