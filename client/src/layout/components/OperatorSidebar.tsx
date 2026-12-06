import { memo } from "react";
import { House, ShoppingBag, Apple, Calendar1, Wallet, ClipboardList, Bot } from "../../shared/ui/icons";
import SidebarNav from "./SidebarNav";
import { bottomSlots, type RoleNavProps } from "./navSlots";
import { useTranslation } from "react-i18next";
import { useUser } from "../../shared/api/hooks/useRegister";

const OperatorSidebar = ({ variant }: RoleNavProps) => {
  const { t } = useTranslation(["sidebar", "header"])
  const { getMyEarnings } = useUser();
  const { data } = getMyEarnings();
  const showEarnings = data?.data?.visible === true;

  const links = [
    { to: "/", icon: <House />, label: t("dashboard"), end: true },
    {
      to: "/orders",
      icon: <ShoppingBag />,
      label: t("orders"),
    },
    {
      to: "/my-orders",
      icon: <ClipboardList />,
      label: t("my_orders"),
    },
    {
      to: "/order/markets/new-orders",
      icon: <Calendar1 />,
      label: t("new_orders"),
    },
    { to: "/products", icon: <Apple />, label: t("products") },
    { to: "/ai-balance", icon: <Bot />, label: t("ai_balance") },
    ...(showEarnings
      ? [{ to: "/my-earnings", icon: <Wallet />, label: t("my_earnings") }]
      : []),
  ];

  return <SidebarNav links={links} variant={variant} bottom={bottomSlots("operator", t)} />;
};

export default memo(OperatorSidebar);
