import { Tabs } from "antd";
import { Truck, Globe, Store } from "../../shared/ui/icons";
import { cx } from "../../shared/ui/bp";
import IntegrationsPage from "./index";
import { ProvidersTab } from "./components/providers/ProvidersTab";
import { MarketplaceRoot } from "./components/marketplace/MarketplaceRoot";

/**
 * «Okean»: yuqori tablar segment ko'rinishida (dizayn → «Integratsiya turi»).
 * antd Tabs mantiqi (faol tab, ichki panellar saqlanishi) o'zgarmaydi —
 * faqat sarlavha qatori bezatiladi. Selektorlar `>` bilan cheklangan, shuning
 * uchun ichki panellardagi antd Tabs'ga ta'sir qilmaydi. Telefonda 3 teng
 * ustun, ikonka yozuv ustida.
 */
const SEG_TABS = cx(
  // pastki chiziq va ink-bar yo'q
  "[&>.ant-tabs-nav]:mb-[18px]! [&>.ant-tabs-nav::before]:hidden! [&>.ant-tabs-nav_.ant-tabs-ink-bar]:hidden!",
  // segment qobig'i
  "[&>.ant-tabs-nav_.ant-tabs-nav-list]:gap-1! [&>.ant-tabs-nav_.ant-tabs-nav-list]:rounded-bp-ctl [&>.ant-tabs-nav_.ant-tabs-nav-list]:border [&>.ant-tabs-nav_.ant-tabs-nav-list]:border-bp-border [&>.ant-tabs-nav_.ant-tabs-nav-list]:bg-bp-seg-bg [&>.ant-tabs-nav_.ant-tabs-nav-list]:p-1",
  // tugmalar
  "[&>.ant-tabs-nav_.ant-tabs-tab]:m-0! [&>.ant-tabs-nav_.ant-tabs-tab]:h-[38px] [&>.ant-tabs-nav_.ant-tabs-tab]:rounded-bp-seg [&>.ant-tabs-nav_.ant-tabs-tab]:px-4! [&>.ant-tabs-nav_.ant-tabs-tab]:py-0! [&>.ant-tabs-nav_.ant-tabs-tab]:text-sm! [&>.ant-tabs-nav_.ant-tabs-tab]:font-semibold [&>.ant-tabs-nav_.ant-tabs-tab]:text-bp-muted! [&>.ant-tabs-nav_.ant-tabs-tab]:transition-colors [&>.ant-tabs-nav_.ant-tabs-tab:hover]:text-bp-text!",
  // tanlangan tab
  "[&>.ant-tabs-nav_.ant-tabs-tab-active]:bg-bp-seg-on! [&>.ant-tabs-nav_.ant-tabs-tab-active]:shadow-bp-seg [&>.ant-tabs-nav_.ant-tabs-tab-active_.ant-tabs-tab-btn]:text-bp-seg-on-ink!",
  // telefon: 3 teng ustun
  "max-md:[&>.ant-tabs-nav_.ant-tabs-nav-list]:grid! max-md:[&>.ant-tabs-nav_.ant-tabs-nav-list]:w-full max-md:[&>.ant-tabs-nav_.ant-tabs-nav-list]:grid-cols-3 max-md:[&>.ant-tabs-nav_.ant-tabs-tab]:h-[52px] max-md:[&>.ant-tabs-nav_.ant-tabs-tab]:justify-center max-md:[&>.ant-tabs-nav_.ant-tabs-tab]:px-1! max-md:[&>.ant-tabs-nav_.ant-tabs-tab]:text-xs!",
);

/** Tab yorlig'i: kompyuterda ikonka yonida, telefonda ustida. */
const LABEL = "flex items-center gap-2 max-md:flex-col max-md:gap-1";
const LABEL_ICON = "size-4 max-md:size-[18px]";

/**
 * Integratsiyalar root — 3 ta tab:
 *   1. Tashqi saytlar — buyurtma MANBALARI (do'kon/market ulanishlari)
 *   2. Yetkazuvchilar — cargo provayderlari (LDG, Elchi, ...)
 *   3. Marketplace — ko'p sotuvchili manba (skan bilan qabul, kassa sinxroni)
 *
 * Ikkinchi tab avval "LDG Cargo" deb atalgan va faqat LDG'ni ko'rsatardi.
 * Endi u provayder tanlovi bilan keladi: LDG paneli o'zgarmagan holda ichida
 * qoldi, Elchi ikkinchi variant bo'lib qo'shildi.
 *
 * Settings parent ichida render qilinadi — shuning uchun outer wrapper
 * (background, padding) tashqaridan keladi.
 */
export default function IntegrationsRoot() {
  return (
    <Tabs
      defaultActiveKey="external"
      size="large"
      className={SEG_TABS}
      items={[
        {
          key: "external",
          label: (
            <span className={LABEL}>
              <Globe className={LABEL_ICON} />
              Tashqi saytlar
            </span>
          ),
          children: <IntegrationsPage />,
        },
        {
          key: "providers",
          label: (
            <span className={LABEL}>
              <Truck className={LABEL_ICON} />
              Yetkazuvchilar
            </span>
          ),
          children: <ProvidersTab />,
        },
        {
          key: "marketplace",
          label: (
            <span className={LABEL}>
              <Store className={LABEL_ICON} />
              Marketplace
            </span>
          ),
          children: <MarketplaceRoot />,
        },
      ]}
    />
  );
}
