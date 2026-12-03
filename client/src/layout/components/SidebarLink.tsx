import { NavLink } from "react-router-dom";
import type { RootState } from "../../app/store";
import { useSelector } from "react-redux";

interface SidebarLinkProps {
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

const SidebarLink: React.FC<SidebarLinkProps> = ({
  to,
  icon,
  label,
  badge = 0,
}) => {
  const sidebarRedux = useSelector((state: RootState) => state.sidebar);
  const show = badge > 0;
  const text = badge > 99 ? "99+" : String(badge);
  const open = sidebarRedux.isOpen;

  return (
    <NavLink
      to={to}
      // end={end}
      // Yopiq menyuda yozuv yo'q — nom sichqoncha ustida va ekran
      // o'quvchida baribir eshitilsin.
      title={open ? undefined : label}
      aria-label={open ? undefined : label}
      className={({ isActive }) =>
        `bp-focus relative flex h-11 items-center gap-3 rounded-bp-ctl text-sm transition-colors ${
          open ? "px-3" : "justify-center px-0"
        } ${
          isActive
            ? "bp-gradient font-semibold text-white shadow-bp-brand"
            : "font-medium text-bp-nav hover:bg-bp-sub"
        }`
      }
    >
      <span className="relative shrink-0 [&_svg]:size-5">
        {icon}
        {show && !open && (
          <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white">
            {text}
          </span>
        )}
      </span>
      {open && (
        <>
          <span className="truncate">{label}</span>
          {show && (
            <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold leading-none text-white">
              {text}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
};

export default SidebarLink;
