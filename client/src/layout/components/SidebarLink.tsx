import { NavLink } from "react-router-dom";
import { cx } from "../../shared/ui/bp";
import { badgeText } from "./navSlots";

export interface SidebarLinkProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  end?: boolean;
  /**
   * Qizil bildirishnoma raqami (0 yoki `undefined` bo'lsa ko'rinmaydi).
   *
   * ⚠️ Yopiq menyuda YOZUV yo'q, faqat belgi qoladi — shuning uchun raqam
   * belgining ustiga chiqariladi, aks holda "3 ta ish kutmoqda" degani
   * butunlay ko'rinmay qolardi.
   */
  badge?: number;
}

/**
 * To'q dengiz menyu kartasidagi band (kompyuter menyusi va planshet paneli).
 * Tanlangani qahrabo fon, qolganlari och kulrang-ko'k yozuv.
 */
const SidebarLink = ({
  to,
  icon,
  label,
  badge = 0,
  collapsed = false,
  onNavigate,
}: SidebarLinkProps & { collapsed?: boolean; onNavigate?: () => void }) => {
  const show = badge > 0;
  const text = badgeText(badge);

  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      // Yopiq menyuda yozuv yo'q — nom sichqoncha ustida va ekran
      // o'quvchida baribir eshitilsin.
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      className={({ isActive }) =>
        cx(
          "relative flex h-[42px] items-center gap-3 rounded-[10px] text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/90",
          collapsed ? "justify-center px-0" : "px-3",
          isActive
            ? "bg-bp-nav-active font-semibold text-bp-nav-active-ink"
            : "font-medium text-bp-nav hover:bg-bp-nav-hover hover:text-white",
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className="relative shrink-0 [&_svg]:size-5">
            {icon}
            {show && collapsed && (
              <span
                className={cx(
                  "absolute -right-2.5 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-bp-badge px-1 text-xs font-bold leading-none text-white tabular-nums ring-2",
                  isActive ? "ring-bp-nav-active" : "ring-bp-nav-bg",
                )}
              >
                {text}
              </span>
            )}
          </span>
          {!collapsed && (
            <>
              <span className="truncate">{label}</span>
              {show && (
                <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-bp-badge px-1.5 text-xs font-bold leading-none text-white tabular-nums">
                  {text}
                </span>
              )}
            </>
          )}
        </>
      )}
    </NavLink>
  );
};

export default SidebarLink;
