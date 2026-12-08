import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrderEntity } from 'src/core/entity/order.entity';
import { CashEntity } from 'src/core/entity/cash-box.entity';
import { UserEntity } from 'src/core/entity/users.entity';
import {
  Cashbox_type,
  Order_status,
  Roles,
  Where_deliver,
} from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { getUzbekistanDayRange } from 'src/common/utils/date.util';
import { catchError, successRes } from 'src/infrastructure/lib/response';

/** Hali yetkazilmagan, lekin markaz qo'liga tushgan buyurtmalar. */
export const CIRCULATION_STATUSES = [
  Order_status.RECEIVED,
  Order_status.ON_THE_ROAD,
  Order_status.WAITING,
];

/** Sotilgan deb hisoblanadigan holatlar (courierStat bilan bir xil). */
export const SOLD_STATUSES = [
  Order_status.SOLD,
  Order_status.PAID,
  Order_status.PARTLY_PAID,
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** getRawOne/getRawMany qatori: pg COUNT/SUM ni matn qilib qaytaradi. */
type RawRow = Record<string, string | number | null | undefined>;

/** Soni va summasi. */
export interface HotAmount {
  count: number;
  amount: number;
}

export interface AdminHot {
  role: 'admin';
  /** Asosiy kassadagi pul. */
  mainCashbox: number;
  /** Markaz qo'lidagi, hali sotilmagan buyurtmalar (narxi bo'yicha). */
  inCirculation: HotAmount;
  /** Bugun sotilganlar (narxi bo'yicha). */
  soldToday: HotAmount;
  /** Marketlarga to'lanishi kerak: musbat market kassalari yig'indisi. */
  payableToMarkets: HotAmount;
  /** Kuryerlar qo'lidagi naqd: musbat kuryer kassalari yig'indisi. */
  cashAtCouriers: HotAmount;
  /** Bugungi marja: Σ(market tarifi − kuryer tarifi) bugun sotilganlarda. */
  marginToday: number;
  marginYesterday: number;
  /** Kechagiga nisbatan foiz (kecha 0 bo'lsa — null). */
  marginChangePct: number | null;
}

export interface MarketHot {
  role: 'market';
  /** Yo'ldagi mahsulot: markazda, yo'lda va kuryerda kutayotganlar (yetkazish haqisiz). */
  inTransit: HotAmount;
  /**
   * Bugun qabul qilingan va hali sotilmagan buyurtmalar (yetkazish haqisiz).
   * «Bugun» — `created_at` bo'yicha, marketStat dagi «Jami» bilan bir xil.
   */
  handedToday: HotAmount;
  /** Bugun sotildi: marketga to'lanadigan summa. */
  soldToday: HotAmount;
  /** Olishingiz mumkin: kassa balansi (manfiy bo'lsa 0). */
  available: number;
  /** Kassa manfiy bo'lsa — marketning qarzi. */
  debt: number;
}

export interface CourierHot {
  role: 'courier';
  /** Qo'limdagi: menga biriktirilgan, mijozga yetkazilishi kutilayotganlar. */
  inHand: HotAmount;
  /** Bugun sotganlarim (narxi bo'yicha). */
  soldToday: HotAmount;
  /** Bugungi ishlaganim: kuryer tariflari yig'indisi. */
  earnedToday: number;
  /** Qo'limdagi naqd: kuryer kassasi balansi (markazga topshiriladi). */
  cashOnHand: number;
}

export type HotBalance = AdminHot | MarketHot | CourierHot;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Kechagiga nisbatan o'zgarish foizi (1 xona aniqlikda). */
export const changePct = (today: number, yesterday: number): number | null =>
  yesterday === 0
    ? null
    : Math.round(((today - yesterday) / Math.abs(yesterday)) * 1000) / 10;

/**
 * Dashboard «Hot balans» — rolga qarab hozirgi holat. Davr filtriga
 * bo'ysunmaydi: doim «hozir» va «bugun» (Toshkent vaqti).
 */
@Injectable()
export class DashboardHotService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    @InjectRepository(CashEntity)
    private readonly cashRepo: Repository<CashEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  async getHot(user: JwtPayload) {
    try {
      const today = getUzbekistanDayRange();
      const role = user.role as Roles;
      let data: HotBalance;
      if (role === Roles.MARKET) data = await this.marketHot(user.id, today);
      else if (role === Roles.COURIER)
        data = await this.courierHot(user.id, today);
      else data = await this.adminHot(today);
      return successRes(data, 200, 'Hot balance');
    } catch (error) {
      return catchError(error);
    }
  }

  async adminHot(today: { start: number; end: number }): Promise<AdminHot> {
    const yStart = today.start - DAY_MS;
    const yEnd = today.start - 1;

    const orders = await this.orderRepo
      .createQueryBuilder('o')
      .select('COUNT(*) FILTER (WHERE o.status IN (:...circ))', 'circ_count')
      .addSelect(
        'COALESCE(SUM(o.total_price) FILTER (WHERE o.status IN (:...circ)), 0)',
        'circ_sum',
      )
      .addSelect(
        'COUNT(*) FILTER (WHERE o.status IN (:...sold) AND o.sold_at BETWEEN :ts AND :te)',
        'sold_count',
      )
      .addSelect(
        'COALESCE(SUM(o.total_price) FILTER (WHERE o.status IN (:...sold) AND o.sold_at BETWEEN :ts AND :te), 0)',
        'sold_sum',
      )
      .addSelect(
        'COALESCE(SUM(COALESCE(o.market_tariff, 0) - COALESCE(o.courier_tariff, 0)) FILTER (WHERE o.status IN (:...sold) AND o.sold_at BETWEEN :ts AND :te), 0)',
        'margin_today',
      )
      .addSelect(
        'COALESCE(SUM(COALESCE(o.market_tariff, 0) - COALESCE(o.courier_tariff, 0)) FILTER (WHERE o.status IN (:...sold) AND o.sold_at BETWEEN :ys AND :ye), 0)',
        'margin_yesterday',
      )
      .setParameters({
        circ: CIRCULATION_STATUSES,
        sold: SOLD_STATUSES,
        ts: today.start,
        te: today.end,
        ys: yStart,
        ye: yEnd,
      })
      .getRawOne<RawRow>();

    const cash: Array<{
      type: Cashbox_type;
      pos_count: string;
      pos_sum: string;
      total: string;
    }> = await this.cashRepo
      .createQueryBuilder('c')
      .select('c.cashbox_type', 'type')
      .addSelect('COUNT(*) FILTER (WHERE c.balance > 0)', 'pos_count')
      .addSelect(
        'COALESCE(SUM(c.balance) FILTER (WHERE c.balance > 0), 0)',
        'pos_sum',
      )
      .addSelect('COALESCE(SUM(c.balance), 0)', 'total')
      .groupBy('c.cashbox_type')
      .getRawMany();

    const byType = (t: Cashbox_type) => cash.find((r) => r.type === t);
    const markets = byType(Cashbox_type.FOR_MARKET);
    const couriers = byType(Cashbox_type.FOR_COURIER);
    const main = byType(Cashbox_type.MAIN);

    const marginToday = num(orders?.margin_today);
    const marginYesterday = num(orders?.margin_yesterday);

    return {
      role: 'admin',
      mainCashbox: num(main?.total),
      inCirculation: {
        count: num(orders?.circ_count),
        amount: num(orders?.circ_sum),
      },
      soldToday: {
        count: num(orders?.sold_count),
        amount: num(orders?.sold_sum),
      },
      payableToMarkets: {
        count: num(markets?.pos_count),
        amount: num(markets?.pos_sum),
      },
      cashAtCouriers: {
        count: num(couriers?.pos_count),
        amount: num(couriers?.pos_sum),
      },
      marginToday,
      marginYesterday,
      marginChangePct: changePct(marginToday, marginYesterday),
    };
  }

  async marketHot(
    marketId: string,
    today: { start: number; end: number },
  ): Promise<MarketHot> {
    const market = await this.userRepo.findOne({ where: { id: marketId } });
    const tariffHome = num(market?.tariff_home);
    const tariffCenter = num(market?.tariff_center);

    // Sotilmagan buyurtmada tarif hali yozilmagan — market tarifidan taxmin.
    const net =
      'GREATEST(o.total_price - COALESCE(o.market_tariff, CASE WHEN o.where_deliver = :center THEN CAST(:tc AS bigint) ELSE CAST(:th AS bigint) END), 0)';

    const row = await this.orderRepo
      .createQueryBuilder('o')
      .select('COUNT(*) FILTER (WHERE o.status IN (:...circ))', 'transit_count')
      .addSelect(
        `COALESCE(SUM(${net}) FILTER (WHERE o.status IN (:...circ)), 0)`,
        'transit_sum',
      )
      // ⚠️ `center_received_at` EMAS — u bekor qaytarishning «markazga
      // qaytib keldi» belgisi. Oldinga oqimda qabul vaqti alohida
      // saqlanmaydi; marketStat ham «Jami» ni `created_at` bilan sanaydi.
      .addSelect(
        'COUNT(*) FILTER (WHERE o.status IN (:...circ) AND o.created_at BETWEEN :ts AND :te AND o.parent_order_id IS NULL)',
        'handed_count',
      )
      .addSelect(
        `COALESCE(SUM(${net}) FILTER (WHERE o.status IN (:...circ) AND o.created_at BETWEEN :ts AND :te AND o.parent_order_id IS NULL), 0)`,
        'handed_sum',
      )
      .addSelect(
        'COUNT(*) FILTER (WHERE o.status IN (:...sold) AND o.sold_at BETWEEN :ts AND :te)',
        'sold_count',
      )
      .addSelect(
        'COALESCE(SUM(o.to_be_paid) FILTER (WHERE o.status IN (:...sold) AND o.sold_at BETWEEN :ts AND :te), 0)',
        'sold_sum',
      )
      .where('o.user_id = :marketId', { marketId })
      .setParameters({
        circ: CIRCULATION_STATUSES,
        sold: SOLD_STATUSES,
        ts: today.start,
        te: today.end,
        center: Where_deliver.CENTER,
        tc: tariffCenter,
        th: tariffHome,
      })
      .getRawOne<RawRow>();

    const cashbox = await this.cashRepo.findOne({
      where: { user_id: marketId, cashbox_type: Cashbox_type.FOR_MARKET },
    });
    const balance = num(cashbox?.balance);

    return {
      role: 'market',
      inTransit: {
        count: num(row?.transit_count),
        amount: num(row?.transit_sum),
      },
      handedToday: {
        count: num(row?.handed_count),
        amount: num(row?.handed_sum),
      },
      soldToday: { count: num(row?.sold_count), amount: num(row?.sold_sum) },
      available: Math.max(balance, 0),
      debt: Math.max(-balance, 0),
    };
  }

  async courierHot(
    courierId: string,
    today: { start: number; end: number },
  ): Promise<CourierHot> {
    const courier = await this.userRepo.findOne({ where: { id: courierId } });
    const tariffHome = num(courier?.tariff_home);
    const tariffCenter = num(courier?.tariff_center);

    // Eski buyurtmalarda kuryer tarifi yozilmagan — kuryerning joriy tarifi.
    const tariff =
      'COALESCE(o.courier_tariff, CASE WHEN o.where_deliver = :address THEN CAST(:th AS bigint) ELSE CAST(:tc AS bigint) END)';

    const row = await this.orderRepo
      .createQueryBuilder('o')
      .innerJoin('o.post', 'post')
      .select('COUNT(*) FILTER (WHERE o.status = :waiting)', 'hand_count')
      .addSelect(
        'COALESCE(SUM(o.total_price) FILTER (WHERE o.status = :waiting), 0)',
        'hand_sum',
      )
      .addSelect(
        'COUNT(*) FILTER (WHERE o.status IN (:...sold) AND o.sold_at BETWEEN :ts AND :te)',
        'sold_count',
      )
      .addSelect(
        'COALESCE(SUM(o.total_price) FILTER (WHERE o.status IN (:...sold) AND o.sold_at BETWEEN :ts AND :te), 0)',
        'sold_sum',
      )
      .addSelect(
        `COALESCE(SUM(${tariff}) FILTER (WHERE o.status IN (:...sold) AND o.sold_at BETWEEN :ts AND :te), 0)`,
        'earned',
      )
      .where('post.courier_id = :courierId', { courierId })
      .setParameters({
        waiting: Order_status.WAITING,
        sold: SOLD_STATUSES,
        ts: today.start,
        te: today.end,
        address: Where_deliver.ADDRESS,
        th: tariffHome,
        tc: tariffCenter,
      })
      .getRawOne<RawRow>();

    const cashbox = await this.cashRepo.findOne({
      where: { user_id: courierId, cashbox_type: Cashbox_type.FOR_COURIER },
    });

    return {
      role: 'courier',
      inHand: { count: num(row?.hand_count), amount: num(row?.hand_sum) },
      soldToday: { count: num(row?.sold_count), amount: num(row?.sold_sum) },
      earnedToday: num(row?.earned),
      cashOnHand: num(cashbox?.balance),
    };
  }
}
