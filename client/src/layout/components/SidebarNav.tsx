import { useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import SidebarLink from "./SidebarLink";

type NavItem = React.ComponentProps<typeof SidebarLink>;

/**
 * Barcha rollar menyusining umumiy qobig'i: oq karta ichida bo'limlar
 * ro'yxati. Har bir rol faqat o'z `links` ro'yxatini beradi — ko'rinish
 * bitta joyda.
 */
const SidebarNav = ({ links }: { links: NavItem[] }) => {
  const isOpen = useSelector((state: RootState) => state.sidebar.isOpen);

  return (
    <nav aria-label="Asosiy menyu" className="pb-4 pl-4 pt-4">
      <ul
        className={`m-0 flex list-none flex-col gap-1 rounded-bp-main border border-transparent bg-bp-main p-2.5 shadow-bp-main transition-[width] duration-300 ease-in-out dark:border-bp-border ${
          isOpen ? "w-[228px]" : "w-16"
        }`}
      >
        {links.map((link) => (
          <li key={link.to}>
            <SidebarLink {...link} />
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default SidebarNav;
