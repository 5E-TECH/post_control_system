import { Cashbox_type, Roles } from 'src/common/enums';
import {
  changePct,
  CIRCULATION_STATUSES,
  DashboardHotService,
  SOLD_STATUSES,
} from './dashboard-hot.service';

/** createQueryBuilder zanjiri: har bir metod o'zini qaytaradi. */
const qb = (raw: { one?: any; many?: any[] }) => {
  const calls: Record<string, any[][]> = {};
  const chain: any = {};
  for (const m of [
    'select',
    'addSelect',
    'innerJoin',
    'where',
    'setParameters',
    'groupBy',
  ]) {
    chain[m] = jest.fn((...args: any[]) => {
      (calls[m] ??= []).push(args);
      return chain;
    });
  }
  chain.getRawOne = jest.fn().mockResolvedValue(raw.one);
  chain.getRawMany = jest.fn().mockResolvedValue(raw.many ?? []);
  chain.calls = calls;
  return chain;
};

const TODAY = { start: 1_765_134_000_000, end: 1_765_220_399_999 };

const build = (opts: {
  orderRaw?: any;
  cashRaw?: any[];
  cashbox?: any;
  user?: any;
}) => {
  const orderQb = qb({ one: opts.orderRaw });
  const cashQb = qb({ many: opts.cashRaw });
  const orderRepo = { createQueryBuilder: jest.fn(() => orderQb) };
  const cashRepo = {
    createQueryBuilder: jest.fn(() => cashQb),
    findOne: jest.fn().mockResolvedValue(opts.cashbox ?? null),
  };
  const userRepo = { findOne: jest.fn().mockResolvedValue(opts.user ?? null) };
  const service = new DashboardHotService(
    orderRepo as any,
    cashRepo as any,
    userRepo as any,
  );
  return { service, orderQb, cashQb, cashRepo, userRepo };
};

describe('changePct', () => {
  it('kecha 0 bo‘lsa — null (nolga bo‘lish yo‘q)', () => {
    expect(changePct(500, 0)).toBeNull();
  });
  it('o‘sish va kamayish foizi, 1 xona aniqlikda', () => {
    expect(changePct(150, 100)).toBe(50);
    expect(changePct(50, 100)).toBe(-50);
    expect(changePct(1, 3)).toBe(-66.7);
  });
  it('kecha manfiy bo‘lsa ham ishorasi to‘g‘ri', () => {
    expect(changePct(100, -100)).toBe(200);
  });
});

describe('DashboardHotService.adminHot', () => {
  it('buyurtma va kassa raqamlarini songa aylantirib qaytaradi', async () => {
    const { service, orderQb } = build({
      orderRaw: {
        circ_count: '12',
        circ_sum: '3400000',
        sold_count: '5',
        sold_sum: '1250000',
        margin_today: '90000',
        margin_yesterday: '60000',
      },
      cashRaw: [
        {
          type: Cashbox_type.MAIN,
          pos_count: '1',
          pos_sum: '7000000',
          total: '7000000',
        },
        {
          type: Cashbox_type.FOR_MARKET,
          pos_count: '3',
          pos_sum: '2100000',
          total: '1500000',
        },
        {
          type: Cashbox_type.FOR_COURIER,
          pos_count: '2',
          pos_sum: '800000',
          total: '800000',
        },
      ],
    });

    const res = await service.adminHot(TODAY);

    expect(res).toEqual({
      role: 'admin',
      mainCashbox: 7000000,
      inCirculation: { count: 12, amount: 3400000 },
      soldToday: { count: 5, amount: 1250000 },
      // Faqat MUSBAT market kassalari — manfiylar (market qarzi) ayirilmaydi.
      payableToMarkets: { count: 3, amount: 2100000 },
      cashAtCouriers: { count: 2, amount: 800000 },
      marginToday: 90000,
      marginYesterday: 60000,
      marginChangePct: 50,
    });

    const params = orderQb.setParameters.mock.calls[0][0];
    expect(params.circ).toEqual(CIRCULATION_STATUSES);
    expect(params.sold).toEqual(SOLD_STATUSES);
    expect(params.ts).toBe(TODAY.start);
    expect(params.te).toBe(TODAY.end);
    // Kecha = bugundan oldingi to'liq 24 soat.
    expect(params.ys).toBe(TODAY.start - 86_400_000);
    expect(params.ye).toBe(TODAY.start - 1);
  });

  it('bo‘sh baza — hammasi 0, foiz null', async () => {
    const { service } = build({ orderRaw: undefined, cashRaw: [] });
    const res = await service.adminHot(TODAY);
    expect(res.mainCashbox).toBe(0);
    expect(res.inCirculation).toEqual({ count: 0, amount: 0 });
    expect(res.payableToMarkets).toEqual({ count: 0, amount: 0 });
    expect(res.marginChangePct).toBeNull();
  });
});

describe('DashboardHotService.marketHot', () => {
  it('faqat o‘z buyurtmalari; musbat balans — olish mumkin', async () => {
    const { service, orderQb, cashRepo } = build({
      user: { id: 'm1', tariff_home: 30000, tariff_center: 20000 },
      orderRaw: {
        transit_count: '4',
        transit_sum: '900000',
        handed_count: '2',
        handed_sum: '410000',
        sold_count: '3',
        sold_sum: '540000',
      },
      cashbox: { balance: '1200000' },
    });

    const res = await service.marketHot('m1', TODAY);

    expect(res).toEqual({
      role: 'market',
      inTransit: { count: 4, amount: 900000 },
      handedToday: { count: 2, amount: 410000 },
      soldToday: { count: 3, amount: 540000 },
      available: 1200000,
      debt: 0,
    });
    expect(orderQb.where).toHaveBeenCalledWith('o.user_id = :marketId', {
      marketId: 'm1',
    });
    const params = orderQb.setParameters.mock.calls[0][0];
    expect(params).toMatchObject({ tc: 20000, th: 30000, center: 'center' });
    expect(cashRepo.findOne).toHaveBeenCalledWith({
      where: { user_id: 'm1', cashbox_type: Cashbox_type.FOR_MARKET },
    });
  });

  it('manfiy balans — qarz, olish mumkin 0', async () => {
    const { service } = build({
      user: { id: 'm1' },
      orderRaw: {},
      cashbox: { balance: -45000 },
    });
    const res = await service.marketHot('m1', TODAY);
    expect(res.available).toBe(0);
    expect(res.debt).toBe(45000);
  });
});

describe('DashboardHotService.courierHot', () => {
  it('faqat o‘ziga biriktirilgan pochtalar; naqd — kuryer kassasi', async () => {
    const { service, orderQb, cashRepo } = build({
      user: { id: 'c1', tariff_home: 15000, tariff_center: 10000 },
      orderRaw: {
        hand_count: '7',
        hand_sum: '2100000',
        sold_count: '4',
        sold_sum: '1300000',
        earned: '55000',
      },
      cashbox: { balance: '640000' },
    });

    const res = await service.courierHot('c1', TODAY);

    expect(res).toEqual({
      role: 'courier',
      inHand: { count: 7, amount: 2100000 },
      soldToday: { count: 4, amount: 1300000 },
      earnedToday: 55000,
      cashOnHand: 640000,
    });
    expect(orderQb.innerJoin).toHaveBeenCalledWith('o.post', 'post');
    expect(orderQb.where).toHaveBeenCalledWith('post.courier_id = :courierId', {
      courierId: 'c1',
    });
    expect(orderQb.setParameters.mock.calls[0][0]).toMatchObject({
      th: 15000,
      tc: 10000,
      address: 'address',
    });
    expect(cashRepo.findOne).toHaveBeenCalledWith({
      where: { user_id: 'c1', cashbox_type: Cashbox_type.FOR_COURIER },
    });
  });
});

describe('DashboardHotService.getHot', () => {
  it('rolga qarab to‘g‘ri bo‘limni tanlaydi', async () => {
    const { service } = build({ orderRaw: {}, cashRaw: [] });
    const admin = jest.spyOn(service, 'adminHot');
    const market = jest.spyOn(service, 'marketHot');
    const courier = jest.spyOn(service, 'courierHot');

    await service.getHot({ id: 'a', role: Roles.SUPERADMIN } as any);
    await service.getHot({ id: 'm', role: Roles.MARKET } as any);
    await service.getHot({ id: 'c', role: Roles.COURIER } as any);

    expect(admin).toHaveBeenCalledTimes(1);
    expect(market).toHaveBeenCalledWith('m', expect.any(Object));
    expect(courier).toHaveBeenCalledWith('c', expect.any(Object));
  });

  it('javob successRes ko‘rinishida', async () => {
    const { service } = build({ orderRaw: {}, cashRaw: [] });
    const res: any = await service.getHot({
      id: 'a',
      role: Roles.ADMIN,
    } as any);
    expect(res.statusCode).toBe(200);
    expect(res.data.role).toBe('admin');
  });
});
