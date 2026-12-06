import type { TFunction } from "i18next";
import type { UserRole } from "../../shared/enums/Roles";
import type { BottomSlot, NavVariant } from "./SidebarNav";

/** Son belgisi matni: 99 dan ko'p bo'lsa «99+». */
export const badgeText = (badge: number) => (badge > 99 ? "99+" : String(badge));

/** Har bir rol menyusi komponenti qabul qiladigan prop. */
export interface RoleNavProps {
  variant?: NavVariant;
}

/**
 * Telefon pastki menyusi (dizayn tizimi → Navigatsiya → «Telefon menyusi»):
 * 4–5 katak, skaner ishlatadigan rollarda markazda QR tugmasi, oxirida
 * «Menyu» — rolning to'liq menyusi pastdan ochiladigan varaqada.
 * Manzillar rol menyusidagi (`links`) bilan bir xil; menyuda yo'q bo'lgan
 * katak (masalan, operatorda «Daromadlarim» yopiq bo'lsa) ko'rsatilmaydi.
 */
export const bottomSlots = (role: UserRole, t: TFunction): BottomSlot[] => {
  const home: BottomSlot = { kind: "link", to: "/", label: t("sidebar:short_home") };
  const orders: BottomSlot = { kind: "link", to: "/orders", label: t("sidebar:orders") };
  const today: BottomSlot = {
    kind: "link",
    to: "/order/markets/new-orders",
    label: t("sidebar:short_today"),
  };
  const scan: BottomSlot = { kind: "scan", label: t("sidebar:short_scan") };
  const menu: BottomSlot = { kind: "menu", label: t("header:menu") };

  switch (role) {
    case "superadmin":
    case "admin":
    case "registrator":
      return [home, orders, scan, today, menu];
    case "courier":
      return [
        home,
        { kind: "link", to: "/courier-orders/orders", label: t("sidebar:orders") },
        scan,
        { kind: "link", to: "/courier-bulk", label: t("sidebar:courier_bulk") },
        menu,
      ];
    case "market":
      return [
        home,
        orders,
        today,
        { kind: "link", to: "/cash-box", label: t("sidebar:payments") },
        menu,
      ];
    case "logist":
      return [
        home,
        orders,
        { kind: "link", to: "/mails", label: t("sidebar:mails") },
        { kind: "link", to: "/regions", label: t("sidebar:region") },
        menu,
      ];
    case "operator":
      return [
        home,
        orders,
        today,
        { kind: "link", to: "/my-earnings", label: t("sidebar:short_earnings") },
        menu,
      ];
    case "investor":
      return [
        { kind: "link", to: "/investor/my-investment", label: t("sidebar:short_profit") },
        { kind: "link", to: "/investor/overview", label: t("sidebar:short_overview") },
        { kind: "link", to: "/investor/financials", label: t("sidebar:short_finance") },
        menu,
      ];
    default:
      return [menu];
  }
};
