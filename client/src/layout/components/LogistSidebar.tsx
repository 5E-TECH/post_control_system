import { memo } from "react";
import { House, ShoppingBag, MailOpen, MapPin } from "lucide-react";
import SidebarNav from "./SidebarNav";
import { useTranslation } from "react-i18next";

const LogistSidebar = () => {
  const { t } = useTranslation(["sidebar"]);

  const links = [
    { to: "/", icon: <House />, label: t("dashboard"), end: true },
    { to: "/orders", icon: <ShoppingBag />, label: t("orders") },
    { to: "/mails", icon: <MailOpen />, label: t("mails") },
    { to: "/regions", icon: <MapPin />, label: t("region") },
  ];

  return <SidebarNav links={links} />;
};

export default memo(LogistSidebar);
