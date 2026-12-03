import { memo } from "react";
import { LayoutDashboard, Banknote, Activity, UserRound, PieChart } from "lucide-react";
import SidebarNav from "./SidebarNav";
import { useTranslation } from "react-i18next";

const InvestorSidebar = () => {
  const { t } = useTranslation(["investor"]);

  const links = [
    {
      to: "/investor/my-investment",
      icon: <PieChart />,
      label: t("navMyMoney", "Mening foydam"),
    },
    {
      to: "/investor/overview",
      icon: <LayoutDashboard />,
      label: t("navOverview", "Biznes ko'rinishi"),
    },
    {
      to: "/investor/financials",
      icon: <Banknote />,
      label: t("navFinancials", "Moliya"),
    },
    {
      to: "/investor/operations",
      icon: <Activity />,
      label: t("navOperations", "Operatsiyalar"),
    },
    { to: "/profile", icon: <UserRound />, label: t("navProfile", "Profil") },
  ];

  return <SidebarNav links={links} />;
};

export default memo(InvestorSidebar);
