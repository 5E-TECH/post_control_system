import { memo } from "react";
import { useTranslation } from "react-i18next";
import {
  ClipboardList,
  Gavel,
  ListChecks,
  ScrollText,
  Settings2,
  Sigma,
} from "../../shared/ui/icons";
import { useSearchParams } from "react-router-dom";
import OverdueTab from "./tabs/OverdueTab";
import LedgerTab from "./tabs/LedgerTab";
import RulesTab from "./tabs/RulesTab";
import SummaryTab from "./tabs/SummaryTab";
import SettingsTab from "./tabs/SettingsTab";
import ModuleStatusBar from "./components/ModuleStatusBar";
import { PageHeader } from "../../shared/ui/bp";

type TabKey = "overdue" | "summary" | "ledger" | "rules" | "settings";

/**
 * KURYER SHTRAFLARI — admin ekrani.
 *
 * ⚠️ TAB TARTIBI MA'NO TASHIYDI. «Kechikkanlar» birinchi o'rinda, chunki
 * modulning eng katta kamchiligi aynan shu: shtraf faqat kuryer tugmani
 * BOSGANDA yoziladi, umuman bosmagan kuryer esa hech narsa to'lamaydi.
 * Ya'ni admin eng avval «kim bosmay o'tiribdi» degan savolga javob
 * ko'rishi kerak — qoidalar va daftar undan keyin keladi.
 *
 * Faol tab URL'da saqlanadi: admin kuryerga qo'ng'iroq qilib, orqaga
 * qaytganda yana birinchi tabdan boshlamasin.
 */
const CourierPenaltyPage = () => {
  const { t } = useTranslation("penalty");
  const [params, setParams] = useSearchParams();
  const active = (params.get("tab") as TabKey) || "overdue";

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: "overdue", label: t("tabs.overdue"), icon: <ListChecks className="size-4" /> },
    { key: "summary", label: t("tabs.summary"), icon: <Sigma className="size-4" /> },
    { key: "ledger", label: t("tabs.ledger"), icon: <ScrollText className="size-4" /> },
    { key: "rules", label: t("tabs.rules"), icon: <ClipboardList className="size-4" /> },
    { key: "settings", label: t("tabs.settings"), icon: <Settings2 className="size-4" /> },
  ];

  return (
    <div className="px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="flex flex-col gap-4 lg:gap-5">
        <PageHeader
          icon={<Gavel />}
          title={t("title")}
          subtitle={t("subtitle")}
        />

        {/*
          ⚠️ Tablar tor ekranda O'RALMAYDI, SURILADI. Beshta tab 390px
          kenglikda ikki qatorga tushib, sarlavha bilan kontent orasini
          ochib yuborardi; surilish tartibni saqlaydi va «yana tab bormi»
          degan savolni ham yo'qotadi.
        */}
        <div className="flex max-w-full gap-1 self-start overflow-x-auto rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setParams({ tab: tab.key }, { replace: true })}
              className={`bp-focus inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-bp-seg px-4 text-sm font-semibold transition md:h-[38px] ${
                active === tab.key
                  ? "bp-primary shadow-bp-brand"
                  : "text-bp-muted hover:text-bp-text"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/*
          ⚠️ HOLAT SATRI HAR TABDA. Modulning sinov rejimi va langar sanasi
          — ekranning bo'sh ko'rinishini tushuntiradigan ikki fakt; ular
          avval faqat «Sozlamalar» tabida, ya'ni hech kim qaramaydigan
          joyda turardi.
        */}
        <ModuleStatusBar />

        {active === "overdue" && <OverdueTab />}
        {active === "summary" && <SummaryTab />}
        {active === "ledger" && <LedgerTab />}
        {active === "rules" && <RulesTab />}
      {active === "settings" && <SettingsTab />}
      </div>
    </div>
  );
};

export default memo(CourierPenaltyPage);
