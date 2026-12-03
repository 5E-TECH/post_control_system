import { Roles } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { OrderService } from './order.service';
import { PrinterService } from '../printer/printer.service';
import { ProductService } from '../product/product.service';
import { IntegrationSyncService } from '../integration-sync/integration-sync.service';
import { DistrictController } from '../district/district.controller';
import { ROLES_KEY } from 'src/common/decorator/roles.decorator';

/**
 * DO'KON VA OPERATOR FAQAT O'Z DO'KONI MA'LUMOTINI KO'RADI.
 *
 * ⚠️ 2026-12-03 audit (security-6, orders-6, orders-11, integrations-11/12,
 * security-3): buyurtma, mahsulot yoki do'kon id'sini bilgan do'kon/operator
 * boshqa do'konning buyurtmasini ochar, yangi buyurtmalar ro'yxatini ko'rar,
 * chekini chop etar, mahsulotini o'chirar va sinxron tarixini o'qirdi.
 */

const MARKET = { id: 'm-own', role: Roles.MARKET } as JwtPayload;
const OPERATOR = { id: 'op-1', role: Roles.OPERATOR } as JwtPayload;
const ADMIN = { id: 'a-1', role: Roles.ADMIN } as JwtPayload;

describe('OrderService.newOrdersByMarketId()', () => {
  function makeSvc() {
    const svc = Object.create(OrderService.prototype) as OrderService;
    const qb: Record<string, jest.Mock> = {};
    for (const m of [
      'leftJoinAndSelect',
      'where',
      'andWhere',
      'orderBy',
      'skip',
      'take',
    ]) {
      qb[m] = jest.fn(() => qb);
    }
    qb.getManyAndCount = jest.fn().mockResolvedValue([[], 0]);
    Object.assign(svc as unknown as Record<string, unknown>, {
      userRepo: {
        findOne: jest.fn(async ({ where }: { where: { id: string } }) =>
          where.id === 'op-1'
            ? { id: 'op-1', market_id: 'm-own' }
            : { id: where.id, name: 'M', tariff_home: 1, tariff_center: 1 },
        ),
      },
      orderRepo: { createQueryBuilder: jest.fn(() => qb) },
    });
    return { svc, qb };
  }

  it("operator begona do'kon ro'yxatini ocholmaydi", async () => {
    const { svc } = makeSvc();
    await expect(
      svc.newOrdersByMarketId('m-other', undefined, 1, 10, OPERATOR),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("operator o'z do'konini ko'radi, limit 100 bilan cheklanadi", async () => {
    const { svc, qb } = makeSvc();
    await expect(
      svc.newOrdersByMarketId('m-own', undefined, 1, 100000, OPERATOR),
    ).resolves.toMatchObject({ statusCode: 200 });
    expect(qb.take).toHaveBeenCalledWith(100);
  });

  it("admin istalgan do'konni ko'radi", async () => {
    const { svc } = makeSvc();
    await expect(
      svc.newOrdersByMarketId('m-other', undefined, 1, 10, ADMIN),
    ).resolves.toMatchObject({ statusCode: 200 });
  });
});

describe('PrinterService — chop etish doirasi', () => {
  function makeSvc() {
    const qb: Record<string, jest.Mock> = {};
    for (const m of ['leftJoinAndSelect', 'where', 'andWhere'])
      qb[m] = jest.fn(() => qb);
    qb.getMany = jest.fn().mockResolvedValue([]);
    const svc = new PrinterService({
      createQueryBuilder: jest.fn(() => qb),
      manager: {
        findOne: jest
          .fn()
          .mockResolvedValue({ id: 'op-1', market_id: 'm-own' }),
      },
    } as never);
    return { svc, qb };
  }

  it.each([
    ['market', MARKET],
    ['operator', OPERATOR],
  ])("%s faqat o'z do'koni buyurtmalarini chop etadi", async (_n, user) => {
    const { svc, qb } = makeSvc();
    await svc
      .generateReceiptHtml({ orderIds: ['o-1'] } as never, user)
      .catch(() => undefined);
    expect(qb.andWhere).toHaveBeenCalledWith('order.user_id = :marketId', {
      marketId: 'm-own',
    });
  });

  it('admin cheklanmaydi', async () => {
    const { svc, qb } = makeSvc();
    await svc
      .generateReceiptHtml({ orderIds: ['o-1'] } as never, ADMIN)
      .catch(() => undefined);
    expect(qb.andWhere).not.toHaveBeenCalled();
  });
});

describe('ProductService.remove() — begona mahsulot', () => {
  it("do'kon boshqa do'kon mahsulotini o'chira olmaydi", async () => {
    const svc = Object.create(ProductService.prototype) as ProductService;
    const productRepo = {
      findOne: jest
        .fn()
        .mockResolvedValue({
          id: 'p-1',
          user_id: 'm-other',
          name: 'X',
          image_url: null,
        }),
      save: jest.fn(),
      update: jest.fn(),
    };
    Object.assign(svc as unknown as Record<string, unknown>, { productRepo });
    await expect(svc.remove('p-1', MARKET)).rejects.toMatchObject({
      status: 404,
    });
    expect(productRepo.save).not.toHaveBeenCalled();
    expect(productRepo.update).not.toHaveBeenCalled();
  });
});

describe('IntegrationSyncService.getSyncsByOrder()', () => {
  it("do'kon begona buyurtma tarixini ko'rmaydi", async () => {
    const svc = Object.create(
      IntegrationSyncService.prototype,
    ) as IntegrationSyncService;
    const baseSyncQuery = jest.fn();
    Object.assign(svc as unknown as Record<string, unknown>, {
      orderRepo: { count: jest.fn().mockResolvedValue(0) },
      baseSyncQuery,
    });
    await expect(svc.getSyncsByOrder('o-x', MARKET)).rejects.toMatchObject({
      status: 404,
    });
    expect(baseSyncQuery).not.toHaveBeenCalled();
  });
});

describe("DistrictController — tumanni boshqa hududga o'tkazish", () => {
  it('faqat admin va superadmin', () => {
    const roles = Reflect.getMetadata(
      ROLES_KEY,
      DistrictController.prototype.update,
    );
    expect(roles).toEqual([Roles.ADMIN, Roles.SUPERADMIN]);
  });
});
