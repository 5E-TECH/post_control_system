import { useEffect } from "react";
import { Outlet, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Settings as SettingsIcon,
  Plug,
  MapPin,
  Map,
  UserCog,
  ShieldCheck,
  FileText,
  Lock,
  Bot,
  ChevronDown,
  Tag,
} from "../../shared/ui/icons";
import { useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import { PageHeader, TONE_SOFT, cx } from "../../shared/ui/bp";
import { useExpenseCategories } from "../../shared/api/hooks/useExpenseCategories";

/**
 * Sozlamalar sahifa parent — guruhlangan bo'limlar menyusi va nested route
 * content. Bo'limlar rol bo'yicha filtrlanadi: ayrimlari faqat superadmin
 * uchun (Lock belgisi bilan ko'rsatiladi).
 *
 * «Okean» joylashuvi (dizayn: BSettings / BSettingsTab / BSettingsMob):
 *  - kompyuter (≥ 1024): chapda 264 px menyu kartasi, o'ngda bo'lim kartasi;
 *  - planshet (768–1023): menyu tepada — guruhlar bo'yicha ixcham tugmalar;
 *  - telefon (< 768): menyu o'rnida «joriy bo'lim» tugmasi, bosilsa to'liq
 *    ro'yxat ochiladi; bo'lim tarkibi kartasiz, to'g'ridan-to'g'ri sahifada.
 */

// Har bir ohang uchun to'liq (statik) Tailwind klasslari — dinamik
// generatsiya purge'ga tushmasligi uchun. Belgi — `TONE_SOFT`, tanlangan
// band — och fon + ichki 1 px chiziq (dizayn: SNAV).
const ACCENTS: Record<
  string,
  { icon: string; activeWrap: string; activeText: string }
> = {
  blue: {
    icon: TONE_SOFT.blue,
    activeWrap:
      "bg-blue-100 ring-1 ring-inset ring-blue-600 dark:bg-blue-500/15 dark:ring-blue-300",
    activeText: "text-blue-700 dark:text-blue-300",
  },
  sky: {
    icon: TONE_SOFT.sky,
    activeWrap:
      "bg-sky-100 ring-1 ring-inset ring-sky-600 dark:bg-sky-500/15 dark:ring-sky-300",
    activeText: "text-sky-700 dark:text-sky-300",
  },
  teal: {
    icon: TONE_SOFT.teal,
    activeWrap:
      "bg-teal-100 ring-1 ring-inset ring-teal-600 dark:bg-teal-500/15 dark:ring-teal-300",
    activeText: "text-teal-700 dark:text-teal-300",
  },
  emerald: {
    icon: TONE_SOFT.emerald,
    activeWrap:
      "bg-emerald-100 ring-1 ring-inset ring-emerald-600 dark:bg-emerald-500/15 dark:ring-emerald-300",
    activeText: "text-emerald-700 dark:text-emerald-300",
  },
  amber: {
    icon: TONE_SOFT.amber,
    activeWrap:
      "bg-amber-100 ring-1 ring-inset ring-amber-600 dark:bg-amber-500/15 dark:ring-amber-300",
    activeText: "text-amber-700 dark:text-amber-300",
  },
  zinc: {
    icon: TONE_SOFT.zinc,
    activeWrap:
      "bg-zinc-100 ring-1 ring-inset ring-zinc-600 dark:bg-zinc-500/25 dark:ring-zinc-300",
    activeText: "text-zinc-700 dark:text-zinc-300",
  },
};

/** «SA» — faqat superadmin uchun bo'lim belgisi. */
const SA_TAG =
  "inline-flex h-[18px] shrink-0 items-center gap-0.5 rounded-[5px] bg-bp-warn-soft px-[5px] text-xs font-bold text-bp-warn";

interface NavItem {
  to: string;
  icon: typeof Plug;
  label: string;
  description: string;
  accent: keyof typeof ACCENTS;
  roles: string[];
  /** Server flagiga bog'liq bo'lim — flag o'chiq bo'lsa menyuda yo'q. */
  feature?: "expenseCategories";
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const GROUPS: NavGroup[] = [
  {
    title: "Integratsiya",
    items: [
      {
        to: "/settings/integrations",
        icon: Plug,
        label: "Integratsiyalar",
        description: "Tashqi sayt va provayderlar",
        accent: "blue",
        roles: ["admin", "superadmin"],
      },
      {
        to: "/settings/telegram-bots",
        icon: Bot,
        label: "Telegram botlar",
        description: "Token, yoqish/o'chirish, holat",
        accent: "sky",
        roles: ["superadmin"],
      },
    ],
  },
  {
    title: "Geografiya",
    items: [
      {
        to: "/settings/logist-assignment",
        icon: UserCog,
        label: "Logist biriktirish",
        description: "Viloyatlarga logist tayinlash",
        accent: "sky",
        roles: ["admin", "superadmin"],
      },
      {
        to: "/settings/districts",
        icon: Map,
        label: "Tumanlar",
        description: "Tuman ro'yxati va boshqaruvi",
        accent: "teal",
        roles: ["superadmin"],
      },
      {
        to: "/settings/sato-management",
        icon: MapPin,
        label: "SATO kodlari",
        description: "Viloyat/tuman SATO kodlari",
        accent: "emerald",
        roles: ["superadmin"],
      },
    ],
  },
  {
    title: "Moliya",
    items: [
      {
        to: "/settings/expense-categories",
        icon: Tag,
        label: "Xarajat kategoriyalari",
        description: "Kassadan chiqim kategoriyalari",
        accent: "emerald",
        roles: ["superadmin"],
        feature: "expenseCategories",
      },
    ],
  },
  {
    title: "Xavfsizlik va tizim",
    items: [
      {
        to: "/settings/roles-permissions",
        icon: ShieldCheck,
        label: "Rollar va ruxsatlar",
        description: "Foydalanuvchi rollari",
        accent: "amber",
        roles: ["superadmin"],
      },
      {
        to: "/settings/logs",
        icon: FileText,
        label: "Tizim jurnallari",
        description: "Audit va tizim loglari",
        accent: "zinc",
        roles: ["admin", "superadmin"],
      },
    ],
  },
];

export default function SettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const role =
    useSelector((s: RootState) => s.roleSlice.role) ||
    localStorage.getItem("role") ||
    "";

  // /settings ga to'g'ridan-to'g'ri kelsa, /settings/integrations ga yo'naltiramiz
  useEffect(() => {
    if (location.pathname === "/settings" || location.pathname === "/settings/") {
      navigate("/settings/integrations", { replace: true });
    }
  }, [location.pathname, navigate]);

  // Flagli bo'limlar: server aytadi (faqat superadmin so'raydi — bo'lim
  // faqat unga ko'rinadi).
  const { enabled: expenseCategoriesOn } = useExpenseCategories({
    enabled: role === "superadmin",
  });
  const features = { expenseCategories: expenseCategoriesOn };

  // Rol va flag bo'yicha filtr — bo'sh guruhlarni tashlab yuboramiz
  const groups = GROUPS.map((g) => ({
    ...g,
    items: g.items.filter(
      (it) => it.roles.includes(role) && (!it.feature || features[it.feature]),
    ),
  })).filter((g) => g.items.length > 0);

  // Guruhlangan bo'limlar ro'yxati — kompyuter/planshet menyusida va
  // telefondagi ochiluvchi ro'yxatda bir xil (o'lcham klasslari bilan).
  const navGroups = groups.map((group) => (
    <div key={group.title} className="flex flex-col gap-1 md:gap-1.5 lg:gap-1">
      <div className="px-1 pt-1 text-xs font-bold uppercase tracking-[0.05em] text-bp-faint md:pt-0 lg:px-2 lg:pb-1">
        {group.title}
      </div>
      <div className="flex flex-col gap-1 md:flex-row md:flex-wrap md:gap-1.5 lg:flex-col lg:gap-1">
        {group.items.map((item) => {
          const accent = ACCENTS[item.accent];
          const superadminOnly =
            item.roles.length === 1 && item.roles[0] === "superadmin";
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} className="bp-focus block rounded-bp-in">
              {({ isActive }) => (
                <div
                  className={cx(
                    "flex min-h-14 items-center gap-3 rounded-bp-in px-2.5 py-1.5 transition-colors md:min-h-11 md:gap-2 md:py-1 md:pl-1.5 md:pr-3 lg:min-h-0 lg:gap-2.5 lg:px-2.5 lg:py-2",
                    isActive ? accent.activeWrap : "hover:bg-bp-row-hover",
                  )}
                >
                  <span
                    className={cx(
                      "flex size-10 shrink-0 items-center justify-center rounded-bp-in md:size-8 lg:size-9",
                      accent.icon,
                    )}
                  >
                    <Icon className="size-[18px] md:size-4 lg:size-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cx(
                          "truncate text-sm font-bold md:text-[13px] md:font-semibold",
                          isActive ? accent.activeText : "text-bp-text",
                        )}
                      >
                        {item.label}
                      </span>
                      {superadminOnly && (
                        <span
                          className={SA_TAG}
                          title="Faqat superadmin"
                        >
                          <Lock className="size-2.5" />
                          SA
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-bp-muted md:max-lg:hidden">
                      {item.description}
                    </div>
                  </div>
                </div>
              )}
            </NavLink>
          );
        })}
      </div>
    </div>
  ));

  // Telefon: joriy bo'lim (menyu o'rnidagi tugmada ko'rinadi).
  const flatItems = groups.flatMap((g) =>
    g.items.map((it) => ({ ...it, group: g.title })),
  );
  const current =
    flatItems.find(
      (it) =>
        location.pathname === it.to ||
        location.pathname.startsWith(`${it.to}/`),
    ) ?? flatItems[0];
  const CurrentIcon = current?.icon;

  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* Header */}
      <PageHeader
        icon={<SettingsIcon />}
        title="Sozlamalar"
        subtitle="Tizim konfiguratsiyasi va boshqaruvi"
      />

      {/* Telefon: joriy bo'lim — bosilsa to'liq ro'yxat ochiladi; boshqa
          bo'limga o'tilganda (key) yana yopiladi. */}
      {current && CurrentIcon && (
        <details key={location.pathname} className="group md:hidden">
          <summary className="bp-focus flex min-h-[60px] cursor-pointer list-none items-center gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2 text-bp-text [&::-webkit-details-marker]:hidden">
            <span
              className={cx(
                "flex size-10 shrink-0 items-center justify-center rounded-bp-in",
                ACCENTS[current.accent].icon,
              )}
            >
              <CurrentIcon className="size-[18px]" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-xs font-bold uppercase tracking-[0.05em] text-bp-faint">
                {current.group}
              </span>
              <b className="truncate text-[15px]">{current.label}</b>
            </span>
            <ChevronDown className="size-[18px] shrink-0 text-bp-faint transition-transform group-open:rotate-180" />
          </summary>
          <nav
            aria-label="Sozlamalar bo'limlari"
            className="mt-2 flex flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-2 shadow-bp-pop"
          >
            {navGroups}
          </nav>
        </details>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[264px_minmax(0,1fr)] lg:items-start">
        {/* Sidebar nav — planshetda tepada, kompyuterda chapda */}
        <aside className="h-fit rounded-bp-card border border-bp-border bg-bp-card px-3.5 py-3 shadow-bp-card max-md:hidden lg:sticky lg:top-4 lg:p-3">
          <nav aria-label="Sozlamalar bo'limlari" className="flex flex-col gap-2.5 lg:gap-4">
            {navGroups}
          </nav>
        </aside>

        <div aria-hidden="true" className="-mx-4 h-px bg-bp-border md:hidden" />

        {/* Content — padding shu yerda (bolalar yalang'och); telefonda kartasiz */}
        <main className="min-w-0 md:rounded-bp-card md:border md:border-bp-border md:bg-bp-card md:p-5 md:shadow-bp-card lg:px-6 lg:pb-[26px] lg:pt-[22px]">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
