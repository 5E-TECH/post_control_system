import { useQuery } from "@tanstack/react-query";
import { api } from "../..";

/** Soni va summasi. */
export interface HotAmount {
  count: number;
  amount: number;
}

export interface AdminHot {
  role: "admin";
  mainCashbox: number;
  /** Markaz qo'lidagi, hali sotilmagan buyurtmalar (narxi bo'yicha). */
  inCirculation: HotAmount;
  soldToday: HotAmount;
  /** Musbat market kassalari — marketlarga to'lanadi. */
  payableToMarkets: HotAmount;
  /** Musbat kuryer kassalari — kuryerlar topshirishi kerak. */
  cashAtCouriers: HotAmount;
  marginToday: number;
  marginYesterday: number;
  /** Kechagiga nisbatan foiz; kecha 0 bo'lsa — null. */
  marginChangePct: number | null;
}

export interface MarketHot {
  role: "market";
  /** Yo'ldagi mahsulot (yetkazish haqisiz). */
  inTransit: HotAmount;
  /** Bugun qabul qilingan, hali sotilmagan (yetkazish haqisiz). */
  handedToday: HotAmount;
  /** Bugun sotildi — marketga to'lanadigan summa. */
  soldToday: HotAmount;
  available: number;
  debt: number;
}

export interface CourierHot {
  role: "courier";
  inHand: HotAmount;
  soldToday: HotAmount;
  earnedToday: number;
  cashOnHand: number;
}

export type HotBalance = AdminHot | MarketHot | CourierHot;

export const dashboardHotKey = "dashboard-hot";

/**
 * «Hot balans» — rolga qarab hozirgi holat (`GET dashboard/hot`).
 * Davr filtriga bo'ysunmaydi; daqiqada bir yangilanadi.
 */
export const useDashboardHot = (enabled: boolean) =>
  useQuery({
    queryKey: [dashboardHotKey],
    queryFn: () =>
      api
        .get<{ data: HotBalance }>("dashboard/hot")
        .then((res) => res.data.data),
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
