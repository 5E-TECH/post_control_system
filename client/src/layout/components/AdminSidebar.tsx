import { memo } from "react";
import {
  House,
  ShoppingBag,
  MailOpen,
  Apple,
  UserRound,
  MapPinned,
  Calendar1,
  CreditCard,
  Scale,
  Settings,
  Repeat,
  Megaphone,
  ScanLine,
  Warehouse,
  Gavel,
} from "../../shared/ui/icons";
import SidebarNav from "./SidebarNav";
import { bottomSlots, type RoleNavProps } from "./navSlots";
import { useTranslation } from "react-i18next";

const AdminSidebar = ({ variant }: RoleNavProps) => {
  const { t } = useTranslation(["sidebar", "header"]);

  const links = [
    { to: "/", icon: <House />, label: t("dashboard"), end: true },
    { to: "/orders", icon: <ShoppingBag />, label: t("orders") },
    {
      to: "/order/markets/new-orders",
      icon: <Calendar1 />,
      label: t("new_orders"),
    },
    { to: "/mails", icon: <MailOpen />, label: t("mails") },
    {
      to: "/awaiting-market",
      icon: <Warehouse />,
      label: t("awaiting_market"),
    },
    {
      to: "/replacement-returns",
      icon: <Repeat />,
      label: t("replacements"),
    },
    {
      to: "/marketplace-intake",
      icon: <ScanLine />,
      label: t("marketplace_intake"),
    },
    { to: "/products", icon: <Apple />, label: t("products") },
    { to: "/all-users", icon: <UserRound />, label: t("users") },
    { to: "/payments", icon: <CreditCard />, label: t("payments") },
    { to: "/courier-penalty", icon: <Gavel />, label: t("courier_penalty") },
    { to: "/m-balance", icon: <Scale />, label: t("balance") },
    { to: "/regions", icon: <MapPinned />, label: t("region") },
    { to: "/send-message", icon: <Megaphone />, label: t("notifications") },
    { to: "/settings", icon: <Settings />, label: t("settings") },
  ];
  // Test deploy
  return <SidebarNav links={links} variant={variant} bottom={bottomSlots("admin", t)} />;
};

export default memo(AdminSidebar);
