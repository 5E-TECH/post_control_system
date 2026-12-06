import { memo } from "react";
import { House, ShoppingBag, Apple, Calendar1, CreditCard, Users, Bot, Receipt, PackageCheck } from "../../shared/ui/icons";
import SidebarNav from "./SidebarNav";
import { bottomSlots, type RoleNavProps } from "./navSlots";
import { useTranslation } from "react-i18next";
import { useExtraCost } from "../../shared/api/hooks/useExtraCost";
import { useMarketHandover } from "../../shared/api/hooks/useMarketHandover";

const MarketSidebar = ({ variant }: RoleNavProps) => {
  const { t } = useTranslation(["sidebar", "header"])

  // ⚠️ Qo'shimcha xarajat so'rovlari — market javob bermasa pul avtomatik
  // tasdiqlanadi, shuning uchun raqam yon menyuda DOIM ko'rinib turadi.
  // Bu komponent faqat market roli uchun render bo'ladi.
  const { getMarketCounts } = useExtraCost();
  const { data: extraCostCounts } = getMarketCounts();

  // ⚠️ Markazda turgan bekor posilkalar — market ruxsat bermasa ular
  // OMBORDA QOLADI (avto-yopish yo'q). Shuning uchun raqam menyuda doim
  // ko'rinib turadi, aks holda market "mendan nima kutilyapti" ni bilmaydi.
  const { getMyReturnCounts } = useMarketHandover();
  const { data: returnCounts } = getMyReturnCounts();

  const links = [
    { to: "/", icon: <House />, label: t("dashboard"), end: true },
    {
      to: "/orders",
      icon: <ShoppingBag />,
      label: t("orders"),
    },
    // { to: "/clients", icon: <MailOpen />, label: t("clients") },
    {
      to: "/order/markets/new-orders",
      icon: <Calendar1 />,
      label: t("new_orders"),
    },
    { to: "/products", icon: <Apple />, label: t("products") },
    { to: "/cash-box", icon: <CreditCard />, label: t("payments") },
    {
      to: "/extra-cost",
      icon: <Receipt />,
      label: t("extra_cost"),
      badge: Number(extraCostCounts?.open ?? 0),
    },
    {
      to: "/market-returns",
      icon: <PackageCheck />,
      label: t("market_returns"),
      badge: Number(returnCounts?.awaiting ?? 0),
    },
    { to: "/market-operators", icon: <Users />, label: t("market_operators") },
    { to: "/ai-balance", icon: <Bot />, label: t("ai_balance") },
  ];

  return <SidebarNav links={links} variant={variant} bottom={bottomSlots("market", t)} />;
};

export default memo(MarketSidebar);
