import { memo } from "react";
import { House, ShoppingBag, MailOpen, MapPin } from "../../shared/ui/icons";
import SidebarNav from "./SidebarNav";
import { bottomSlots, type RoleNavProps } from "./navSlots";
import { useTranslation } from "react-i18next";

const LogistSidebar = ({ variant }: RoleNavProps) => {
  const { t } = useTranslation(["sidebar", "header"]);

  const links = [
    { to: "/", icon: <House />, label: t("dashboard"), end: true },
    { to: "/orders", icon: <ShoppingBag />, label: t("orders") },
    { to: "/mails", icon: <MailOpen />, label: t("mails") },
    { to: "/regions", icon: <MapPin />, label: t("region") },
  ];

  return <SidebarNav links={links} variant={variant} bottom={bottomSlots("logist", t)} />;
};

export default memo(LogistSidebar);
