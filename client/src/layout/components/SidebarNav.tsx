import { useRef } from "react";
import { useSelector } from "react-redux";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { RootState } from "../../app/store";
import { useProfile } from "../../shared/api/hooks/useProfile";
import { AvatarDisplay } from "../../shared/components/AvatarSelector";
import { ROLE_LABEL } from "../../shared/const/role-labels";
import { toggleDarkMode, useDarkMode } from "../../shared/lib/theme";
import { cx } from "../../shared/ui/bp";
import {
  ChevronRight,
  Languages,
  LogOut,
  Menu as MenuIcon,
  Moon,
  QrCode,
  Sun,
  X,
} from "../../shared/ui/icons";
import { useShell } from "../shell/shellState";
import { useOverlay } from "../shell/useOverlay";
import { Brand, LanguageSwitch, Socials } from "../shell/parts";
import SidebarLink, { type SidebarLinkProps } from "./SidebarLink";
import { badgeText } from "./navSlots";

export type NavItem = SidebarLinkProps;

/**
 * Telefon pastki menyusining katagi (Elchi tuzilmasi): rol menyusidagi
 * bo'lim (`to` — `links` dagi manzil), markazdagi skaner yoki qolgan
 * bo'limlar ochiladigan «Menyu».
 */
export type BottomSlot =
  | { kind: "link"; to: string; label: string }
  | { kind: "scan"; label: string }
  | { kind: "menu"; label: string };

export type NavVariant = "desktop" | "rail" | "bottom";

interface SidebarNavProps {
  links: NavItem[];
  variant?: NavVariant;
  bottom?: BottomSlot[];
}

/**
 * Barcha rollar menyusining umumiy qobig'i. Har bir rol faqat o'z `links`
 * ro'yxatini (va telefon uchun `bottom` kataklarini) beradi — ko'rinish
 * bitta joyda:
 *  - `desktop` (≥ 1024): to'q dengiz karta, 232 / 64 px, yig'iladi;
 *  - `rail` (768–1023): 64 px ikonkali ustun + chapdan ochiladigan panel;
 *  - `bottom` (< 768): pastki menyu + «Menyu» varaqasi (barcha bo'limlar).
 */
const SidebarNav = ({ links, variant = "desktop", bottom = [] }: SidebarNavProps) => {
  if (variant === "rail") return <RailNav links={links} />;
  if (variant === "bottom") return <BottomNav links={links} slots={bottom} />;
  return <DesktopNav links={links} />;
};

export default SidebarNav;

/* ------------------------------------------------------------ kompyuter */

const DesktopNav = ({ links }: { links: NavItem[] }) => {
  const { t } = useTranslation(["header"]);
  const isOpen = useSelector((state: RootState) => state.sidebar.isOpen);

  return (
    <nav aria-label={t("main_menu")} className="py-4 pl-4">
      <ul
        className={cx(
          "m-0 flex list-none flex-col gap-0.5 rounded-bp-main bg-bp-nav-bg p-3 shadow-bp-nav transition-[width] duration-300 ease-in-out",
          isOpen ? "w-[232px]" : "w-16",
        )}
      >
        {links.map((link) => (
          <li key={link.to}>
            <SidebarLink {...link} collapsed={!isOpen} />
          </li>
        ))}
      </ul>
    </nav>
  );
};

/* ------------------------------------------------------------ planshet */

const RailNav = ({ links }: { links: NavItem[] }) => {
  const { t } = useTranslation(["header"]);
  const { menuOpen, closeMenu, askLogout } = useShell();
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlay(menuOpen, closeMenu, panelRef);

  return (
    <>
      <nav aria-label={t("main_menu")} className="py-3 pl-3">
        <ul className="m-0 flex w-16 list-none flex-col gap-1 rounded-bp-main bg-bp-nav-bg p-2 shadow-bp-nav">
          {links.map((link) => (
            <li key={link.to}>
              <RailLink {...link} />
            </li>
          ))}
        </ul>
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-[60] flex bg-bp-scrim">
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("menu")}
            className="flex w-[280px] flex-col gap-1.5 overflow-y-auto bg-bp-nav-bg px-3 py-4 shadow-bp-pop"
          >
            <div className="flex items-center gap-2.5 px-1.5 pb-3">
              <Brand size={28} textClass="text-lg" onNavy />
              <button
                type="button"
                onClick={closeMenu}
                aria-label={t("close_menu")}
                title={t("close_menu")}
                className="ml-auto flex size-9 cursor-pointer items-center justify-center rounded-bp-ctl bg-white/10 text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/90"
              >
                <X size={16} />
              </button>
            </div>
            <Persona onNavy onNavigate={closeMenu} />
            <ul className="m-0 flex list-none flex-col gap-0.5">
              {links.map((link) => (
                <li key={link.to}>
                  <SidebarLink {...link} onNavigate={closeMenu} />
                </li>
              ))}
            </ul>
            <div className="mt-auto flex flex-col gap-2.5 pt-4">
              <div className="flex items-center justify-between gap-2 px-1.5">
                <span className="flex items-center gap-2 text-sm font-semibold text-bp-nav">
                  <Languages size={18} />
                  {t("language")}
                </span>
                <LanguageSwitch navy />
              </div>
              <button
                type="button"
                onClick={askLogout}
                className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl bg-white/10 text-sm font-bold text-[#fca5a5] transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/90"
              >
                <LogOut size={18} />
                {t("logout")}
              </button>
            </div>
          </div>
          <button
            type="button"
            tabIndex={-1}
            aria-label={t("close_menu")}
            onClick={closeMenu}
            className="flex-1 cursor-pointer border-0 bg-transparent"
          />
        </div>
      )}
    </>
  );
};

const RailLink = ({ to, icon, label, badge = 0 }: NavItem) => (
  <NavLink
    to={to}
    title={label}
    aria-label={label}
    className={({ isActive }) =>
      cx(
        "relative flex h-11 items-center justify-center rounded-[10px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/90 [&_svg]:size-5",
        isActive
          ? "bg-bp-nav-active text-bp-nav-active-ink"
          : "text-bp-nav hover:bg-bp-nav-hover hover:text-white",
      )
    }
  >
    {icon}
    {badge > 0 && (
      <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-bp-badge px-1 text-xs font-bold leading-none text-white tabular-nums">
        {badgeText(badge)}
      </span>
    )}
  </NavLink>
);

/* ------------------------------------------------------------ telefon */

const BottomNav = ({ links, slots }: { links: NavItem[]; slots: BottomSlot[] }) => {
  const { t } = useTranslation(["header"]);
  const { menuOpen, toggleMenu, closeMenu } = useShell();
  const byPath = new Map(links.map((link) => [link.to, link]));
  const visible = slots.filter((slot) => slot.kind !== "link" || byPath.has(slot.to));

  return (
    <>
      <nav
        aria-label={t("bottom_menu")}
        className="fixed inset-x-0 bottom-0 z-[65] grid h-[calc(4rem+env(safe-area-inset-bottom,0px))] auto-cols-fr grid-flow-col border-t border-bp-border bg-bp-main pb-[env(safe-area-inset-bottom,0px)]"
      >
        {visible.map((slot) => {
          if (slot.kind === "menu") {
            return (
              <button
                key="menu"
                type="button"
                onClick={toggleMenu}
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
                className={cx(
                  "bp-focus flex min-w-0 cursor-pointer flex-col items-center justify-end gap-0.5 border-0 bg-transparent px-0.5 pb-[9px] text-xs font-semibold",
                  menuOpen ? "text-bp-brand-ink" : "text-bp-muted",
                )}
              >
                <MenuIcon size={22} />
                <span className="max-w-full truncate">{slot.label}</span>
              </button>
            );
          }
          if (slot.kind === "scan") {
            return (
              <NavLink
                key="scan"
                to="/scan"
                onClick={closeMenu}
                className={({ isActive }) =>
                  cx(
                    "bp-focus flex min-w-0 flex-col items-center justify-end gap-0.5 px-0.5 pb-[9px] text-xs font-semibold",
                    isActive ? "text-bp-brand-ink" : "text-bp-muted",
                  )
                }
              >
                <span className="-mt-7 flex size-[52px] items-center justify-center rounded-full border-4 border-bp-main bg-bp-primary text-white shadow-bp-fab">
                  <QrCode size={24} />
                </span>
                <span className="max-w-full truncate">{slot.label}</span>
              </NavLink>
            );
          }
          const link = byPath.get(slot.to)!;
          const badge = link.badge ?? 0;
          return (
            <NavLink
              key={slot.to}
              to={slot.to}
              onClick={closeMenu}
              className={({ isActive }) =>
                cx(
                  "bp-focus flex min-w-0 flex-col items-center justify-end gap-0.5 px-0.5 pb-[9px] text-xs font-semibold",
                  isActive && !menuOpen ? "text-bp-brand-ink" : "text-bp-muted",
                )
              }
            >
              <span className="relative flex [&_svg]:size-[22px]">
                {link.icon}
                {badge > 0 && (
                  <span className="absolute -right-3.5 -top-2 flex h-5 min-w-[22px] items-center justify-center rounded-full border-2 border-bp-main bg-bp-badge px-1 text-xs font-bold leading-none text-white tabular-nums">
                    {badgeText(badge)}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate tracking-[-0.01em]">{slot.label}</span>
            </NavLink>
          );
        })}
      </nav>
      <MenuSheet links={links} />
    </>
  );
};

const MenuSheet = ({ links }: { links: NavItem[] }) => {
  const { t } = useTranslation(["header"]);
  const { menuOpen, closeMenu, askLogout } = useShell();
  const dark = useDarkMode();
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlay(menuOpen, closeMenu, panelRef);

  if (!menuOpen) return null;

  return (
    <div className="fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-[60] flex flex-col justify-end bg-bp-scrim">
      <button
        type="button"
        tabIndex={-1}
        aria-label={t("close_menu")}
        onClick={closeMenu}
        className="min-h-6 flex-1 cursor-pointer border-0 bg-transparent"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-sheet-title"
        className="flex max-h-[calc(100%-24px)] flex-col gap-3.5 overflow-y-auto rounded-t-[24px] bg-bp-main px-4 pb-10 pt-2 shadow-bp-pop"
      >
        <span aria-hidden="true" className="mx-auto mt-0.5 h-1 w-10 shrink-0 rounded-full bg-bp-border" />
        <div className="flex items-center justify-between">
          <h2 id="menu-sheet-title" className="m-0 text-base font-bold tracking-[-0.01em]">
            {t("menu")}
          </h2>
          <button
            type="button"
            onClick={closeMenu}
            aria-label={t("close_menu")}
            title={t("close_menu")}
            className="bp-focus flex size-10 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text"
          >
            <X size={18} />
          </button>
        </div>

        <Persona onNavigate={closeMenu} />

        <nav aria-label={t("sections")}>
          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            {links.map((link) => (
              <li key={link.to} className="flex">
                <NavLink
                  to={link.to}
                  onClick={closeMenu}
                  className={({ isActive }) =>
                    cx(
                      "bp-focus relative flex min-h-[76px] flex-1 flex-col items-center justify-center gap-1.5 rounded-bp-in border px-1.5 py-2.5 text-center text-xs font-semibold leading-tight [&_svg]:size-[22px]",
                      isActive
                        ? "border-bp-focus bg-bp-brand-soft text-bp-brand-ink"
                        : "border-bp-border bg-bp-card-2 text-bp-text",
                    )
                  }
                >
                  {link.icon}
                  {link.label}
                  {(link.badge ?? 0) > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-bp-badge px-1.5 text-xs font-bold leading-none text-white tabular-nums">
                      {badgeText(link.badge ?? 0)}
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex min-h-14 items-center justify-between gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3">
          <span className="flex items-center gap-2.5 font-semibold">
            <Languages size={18} className="text-bp-muted" />
            {t("language")}
          </span>
          <LanguageSwitch size="lg" />
        </div>
        <button
          type="button"
          onClick={toggleDarkMode}
          aria-pressed={dark}
          className="bp-focus flex min-h-14 cursor-pointer items-center gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 text-left font-semibold text-bp-text"
        >
          {dark ? (
            <Sun size={18} className="text-bp-muted" />
          ) : (
            <Moon size={18} className="text-bp-muted" />
          )}
          <span className="flex-1">{dark ? t("light_mode") : t("dark_mode")}</span>
          <ChevronRight size={18} className="text-bp-faint" />
        </button>
        <button
          type="button"
          onClick={askLogout}
          className="bp-focus flex h-12 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl bg-bp-bad-soft font-bold text-bp-bad"
        >
          <LogOut size={18} />
          {t("logout")}
        </button>
        <div className="flex flex-col items-center gap-2 text-xs text-bp-faint">
          <Socials size={20} />
          <span>
            © 2025 <b>YE77I Tech</b>
          </span>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------ profil */

const Persona = ({
  onNavy = false,
  onNavigate,
}: {
  onNavy?: boolean;
  onNavigate?: () => void;
}) => {
  const { t } = useTranslation(["header"]);
  const { getUser } = useProfile();
  const { data } = getUser();
  const user = data?.data;
  const role: string = user?.role ?? "";

  return (
    <NavLink
      to="/profile"
      onClick={onNavigate}
      className={cx(
        "flex items-center gap-3 rounded-bp-in px-3 py-2.5",
        onNavy
          ? "mb-1.5 bg-white/[0.08] text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/90"
          : "bp-focus border border-bp-border bg-bp-card-2 text-bp-text",
      )}
    >
      <AvatarDisplay avatarId={user?.avatar_id} role={role} size="sm" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="truncate text-sm">{user?.name || t("profile")}</b>
        <span className={cx("text-[13px]", onNavy ? "text-bp-nav" : "text-bp-muted")}>
          {ROLE_LABEL[role] || role}
        </span>
      </span>
      {!onNavy && <ChevronRight size={18} className="text-bp-faint" />}
    </NavLink>
  );
};
