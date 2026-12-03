import { memo } from "react";
import {
  House,
  ShoppingBag,
  MailOpen,
  Calendar1,
  Apple,
  ScanLine,
  Warehouse,
} from "lucide-react";
import SidebarNav from "./SidebarNav";
import { useTranslation } from "react-i18next";

const RegistratorSidebar = () => {
  const { t } = useTranslation(["sidebar"]);

  const links = [
    { to: "/", icon: <House />, label: t("dashboard"), end: true },
    { to: "/orders", icon: <ShoppingBag />, label: t("orders") },
    { to: "/order/markets/new-orders", icon: <Calendar1 />, label: t("new_orders") },
    { to: "/mails", icon: <MailOpen />, label: t("mails") },
    {
      to: "/marketplace-intake",
      icon: <ScanLine />,
      label: t("marketplace_intake"),
    },
    {
      to: "/awaiting-market",
      icon: <Warehouse />,
      label: t("awaiting_market"),
    },
    { to: "/products", icon: <Apple />, label: t("products") },
  ];

  return <SidebarNav links={links} />;
};

export default memo(RegistratorSidebar);
