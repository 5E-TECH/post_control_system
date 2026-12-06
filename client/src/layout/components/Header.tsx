import { memo } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, useNavigate } from "react-router-dom";
import { buildAdminPath } from "../../shared/const";
import { useProfile } from "../../shared/api/hooks/useProfile";
import { AvatarDisplay } from "../../shared/components/AvatarSelector";
import SessionTimer from "../../shared/components/session-timer/SessionTimer";
import { toggleDarkMode, useDarkMode } from "../../shared/lib/theme";
import { cx } from "../../shared/ui/bp";
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu as MenuIcon,
  Moon,
  QrCode,
  Search,
  Sun,
} from "../../shared/ui/icons";
import { useShell } from "../shell/shellState";
import { Brand, LanguageSwitch } from "../shell/parts";

/** Header'dagi kvadrat ikonka tugmasi: 40 × 40, chegara, karta foni. */
const ICON_BTN =
  "bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip";

/**
 * «Okean» header (dizayn tizimi → Navigatsiya → Header):
 *  - kompyuter (≥ 1024, 64 px): logo, orqaga/oldinga, qidiruv, taymer,
 *    QR, til, mavzu, profil, chiqish;
 *  - planshet (768–1023, 60 px): menyu tugmasi, logo, taymer, QR, mavzu,
 *    profil (til va chiqish — menyu panelida);
 *  - telefon (< 768, 56 px): logo, taymer, «Menyu» (til, mavzu, chiqish —
 *    pastdan ochiladigan varaqada).
 * Chiqish endi darhol emas — «Tizimdan chiqasizmi?» tasdig'idan keyin.
 */
const Header = () => {
  const { t } = useTranslation(["header"]);
  const navigate = useNavigate();
  const dark = useDarkMode();
  const { menuOpen, toggleMenu, askLogout } = useShell();
  const { getUser } = useProfile();
  const { data: userData } = getUser();
  const user = userData?.data;

  const themeLabel = dark ? t("light_mode") : t("dark_mode");

  return (
    <header className="sticky top-0 left-0 z-50 flex h-14 w-full items-center gap-3 border-b border-bp-border bg-bp-main px-3.5 md:h-[60px] md:px-4 lg:h-16 lg:gap-4 lg:pl-6 lg:pr-5">
      {/* Planshet: menyu paneli */}
      <button
        type="button"
        onClick={toggleMenu}
        aria-label={t("menu")}
        title={t("menu")}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        className={cx(ICON_BTN, "hidden md:flex lg:hidden")}
      >
        <MenuIcon size={18} />
      </button>

      <NavLink to={buildAdminPath()} className="bp-focus shrink-0 rounded-bp-seg">
        <span className="md:hidden">
          <Brand size={26} textClass="text-[17px]" />
        </span>
        <span className="hidden md:block lg:hidden">
          <Brand size={28} textClass="text-lg" />
        </span>
        <span className="hidden lg:block">
          <Brand size={30} />
        </span>
      </NavLink>

      {/* Kompyuter: tarix bo'ylab yurish */}
      <div className="ml-8 hidden items-center gap-2 lg:flex">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t("back")}
          title={t("back")}
          className="bp-focus flex size-9 cursor-pointer items-center justify-center rounded-full border border-bp-line bg-bp-card text-bp-muted transition-colors hover:bg-bp-strip hover:text-bp-text"
        >
          <ChevronLeft size={18} />
        </button>
        <button
          type="button"
          onClick={() => navigate(1)}
          aria-label={t("forward")}
          title={t("forward")}
          className="bp-focus flex size-9 cursor-pointer items-center justify-center rounded-full border border-bp-line bg-bp-card text-bp-muted transition-colors hover:bg-bp-strip hover:text-bp-text"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Kompyuter: qidiruv (keng ekranda) */}
      <label
        htmlFor="search"
        className="ml-4 hidden h-10 min-w-0 max-w-[520px] flex-1 items-center gap-2 rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-bp-faint transition hover:border-bp-line-hover focus-within:border-bp-focus focus-within:shadow-bp-ring xl:flex"
      >
        <Search size={16} className="shrink-0" />
        <input
          className="w-full min-w-0 bg-transparent text-sm text-bp-text outline-none placeholder:text-bp-faint"
          type="text"
          id="search"
          placeholder={t("search.placeholder")}
        />
      </label>

      <div className="ml-auto flex items-center gap-2.5 lg:gap-3">
        {/* Taymer — hamma o'lchamda */}
        <SessionTimer />

        <button
          type="button"
          onClick={() => navigate(buildAdminPath("scan"))}
          aria-label={t("scanner")}
          title={t("scanner")}
          className={cx(ICON_BTN, "hidden md:flex")}
        >
          <QrCode size={20} />
        </button>

        <span className="hidden lg:block">
          <LanguageSwitch />
        </span>

        <button
          type="button"
          onClick={toggleDarkMode}
          aria-label={themeLabel}
          title={themeLabel}
          className={cx(ICON_BTN, "hidden md:flex")}
        >
          {dark ? <Sun size={20} /> : <Moon size={20} />}
        </button>

        <button
          type="button"
          onClick={() => navigate(buildAdminPath("profile"))}
          aria-label={t("profile")}
          title={t("profile")}
          className="bp-focus hidden cursor-pointer rounded-full transition-transform hover:scale-105 md:block"
        >
          <AvatarDisplay avatarId={user?.avatar_id} role={user?.role} size="sm" />
        </button>

        <button
          type="button"
          onClick={askLogout}
          aria-label={t("logout")}
          title={t("logout")}
          className="bp-focus hidden size-10 cursor-pointer items-center justify-center rounded-full border border-bp-danger-line text-bp-danger transition-colors hover:bg-bp-danger-fill hover:text-white lg:flex"
        >
          <LogOut size={18} />
        </button>

        {/* Telefon: «Menyu» varaqasi */}
        <button
          type="button"
          onClick={toggleMenu}
          aria-label={t("menu")}
          title={t("menu")}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          className={cx(ICON_BTN, "md:hidden")}
        >
          <MenuIcon size={18} />
        </button>
      </div>
    </header>
  );
};

export default memo(Header);
