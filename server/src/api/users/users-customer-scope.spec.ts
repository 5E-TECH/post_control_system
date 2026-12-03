import { Roles } from 'src/common/enums';
import { UserService } from './users.service';
import { JwtPayload } from 'src/common/utils/types/user.type';

/**
 * MIJOZ QIDIRUVI VA MIJOZ TARIXI — kim qaysi do'kon doirasida ko'radi.
 *
 * ⚠️ 2026-12-03 audit (security-2): OPERATOR `market_id` yubormasa butun
 * platformadagi mijozlarni, yuborsa istalgan do'konnikini ko'rardi; mijoz
 * tarixi esa OPERATOR/KURYER uchun barcha do'konlardagi buyurtmalarni
 * qaytarardi. Do'kon o'z operatorini o'zi ochadi — ya'ni har qanday do'kon
 * raqobatchilarning mijoz bazasini yig'ib olardi.
 */

const OPERATOR = { id: 'op-1', role: Roles.OPERATOR } as JwtPayload;
const MARKET = { id: 'm-own', role: Roles.MARKET } as JwtPayload;
const ADMIN = { id: 'a-1', role: Roles.ADMIN } as JwtPayload;
const COURIER = { id: 'c-1', role: Roles.COURIER } as JwtPayload;

function makeQb(rows: unknown[] = []) {
  const qb: Record<string, jest.Mock> = {};
  for (const m of [
    'leftJoinAndSelect',
    'innerJoin',
    'where',
    'andWhere',
    'orderBy',
    'take',
    'select',
  ]) {
    qb[m] = jest.fn(() => qb);
  }
  qb.getMany = jest.fn().mockResolvedValue(rows);
  qb.clone = jest.fn(() => qb);
  return qb;
}

function makeSvc(
  opts: {
    operatorMarketId?: string | null;
    linked?: number;
    ownOrders?: number;
    rows?: unknown[];
  } = {},
) {
  const qb = makeQb(opts.rows ?? []);
  const userRepo = {
    findOne: jest.fn(
      async ({ where }: { where: { id: string; role?: Roles } }) => {
        if (where.id === OPERATOR.id) {
          return {
            id: OPERATOR.id,
            market_id:
              opts.operatorMarketId === undefined
                ? 'm-own'
                : opts.operatorMarketId,
          };
        }
        // getCustomerOrderHistory: mijozning o'zi
        return {
          id: where.id,
          role: Roles.CUSTOMER,
          name: 'Mijoz',
          phone_number: '+998900000000',
        };
      },
    ),
    createQueryBuilder: jest.fn(() => qb),
  };
  const orderRepo = {
    createQueryBuilder: jest.fn(() => qb),
    count: jest.fn().mockResolvedValue(opts.ownOrders ?? 0),
  };
  const customerMarketRepo = {
    count: jest.fn().mockResolvedValue(opts.linked ?? 1),
  };
  const svc = Object.create(UserService.prototype) as UserService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    userRepo,
    customerMarketRepo,
    dataSource: { getRepository: jest.fn(() => orderRepo) },
  });
  return { svc, qb, userRepo, orderRepo, customerMarketRepo };
}

const marketParamOf = (qb: Record<string, jest.Mock>) =>
  qb.innerJoin.mock.calls.find((c) => c[0] === 'customer_market')?.[3]
    ?.marketId;

describe("suggestCustomerByPhone() — do'kon doirasi", () => {
  it("operator market_id yubormasa ham faqat o'z do'koni mijozlari qidiriladi", async () => {
    const { svc, qb } = makeSvc();
    await svc.suggestCustomerByPhone(OPERATOR, '99890');
    expect(marketParamOf(qb)).toBe('m-own');
  });

  it("operator begona market_id yuborsa ham o'z do'koni ishlatiladi", async () => {
    const { svc, qb } = makeSvc();
    await svc.suggestCustomerByPhone(OPERATOR, '99890', 'm-competitor');
    expect(marketParamOf(qb)).toBe('m-own');
  });

  it("do'konga biriktirilmagan operator rad etiladi", async () => {
    const { svc, qb } = makeSvc({ operatorMarketId: null });
    await expect(
      svc.suggestCustomerByPhone(OPERATOR, '99890'),
    ).rejects.toMatchObject({ status: 403 });
    expect(qb.getMany).not.toHaveBeenCalled();
  });

  it("do'kon har doim o'zi bilan cheklanadi", async () => {
    const { svc, qb } = makeSvc();
    await svc.suggestCustomerByPhone(MARKET, '99890', 'm-competitor');
    expect(marketParamOf(qb)).toBe('m-own');
  });

  it("admin market_id'siz barcha mijozlarni qidira oladi (o'zgarmagan)", async () => {
    const { svc, qb } = makeSvc();
    await svc.suggestCustomerByPhone(ADMIN, '99890');
    expect(marketParamOf(qb)).toBeUndefined();
    expect(qb.getMany).toHaveBeenCalled();
  });
});

describe("getCustomerOrderHistory() — do'kon va kuryer doirasi", () => {
  it("operator begona do'kon mijozini ochsa — topilmadi", async () => {
    const { svc } = makeSvc({ linked: 0, ownOrders: 0 });
    await expect(
      svc.getCustomerOrderHistory(OPERATOR, 'cust-x', 'm-competitor'),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("operator o'z mijozining tarixini faqat o'z do'koni bo'yicha ko'radi", async () => {
    const { svc, qb, customerMarketRepo } = makeSvc({ linked: 1 });
    await svc.getCustomerOrderHistory(OPERATOR, 'cust-1', 'm-competitor');
    expect(customerMarketRepo.count).toHaveBeenCalledWith({
      where: { customer_id: 'cust-1', market_id: 'm-own' },
    });
    const marketFilters = qb.andWhere.mock.calls.filter(
      (c) => c[1]?.marketId !== undefined,
    );
    expect(marketFilters.length).toBeGreaterThan(0);
    expect(marketFilters.every((c) => c[1].marketId === 'm-own')).toBe(true);
  });

  it("customer_market bog'lanishi yo'q, lekin do'konda buyurtmasi bor mijoz ko'rinadi", async () => {
    const { svc } = makeSvc({ linked: 0, ownOrders: 2 });
    await expect(
      svc.getCustomerOrderHistory(MARKET, 'cust-1'),
    ).resolves.toMatchObject({ statusCode: 200 });
  });

  it("kuryer faqat o'z pochtalaridagi buyurtmalarni ko'radi", async () => {
    const { svc, qb } = makeSvc({
      rows: [{ status: 'sold', total_price: 1000, items: [] }],
    });
    await svc.getCustomerOrderHistory(COURIER, 'cust-1');
    expect(qb.innerJoin).toHaveBeenCalledWith('order.post', 'scope_post');
    expect(qb.andWhere).toHaveBeenCalledWith(
      'scope_post.courier_id = :courierId',
      { courierId: 'c-1' },
    );
  });

  it("kuryerning pochtalarida bu mijoz yo'q bo'lsa — topilmadi", async () => {
    const { svc } = makeSvc({ rows: [] });
    await expect(
      svc.getCustomerOrderHistory(COURIER, 'cust-1'),
    ).rejects.toMatchObject({ status: 404 });
  });
});
