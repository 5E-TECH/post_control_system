import { memo, Suspense, useEffect, useRef, type ComponentType } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import Sidebar from "./components/Sidebar";
import Suspensee from "../shared/ui/Suspensee";
import Header from "./components/Header";
import Footer from "./components/Footer";
import type { RootState } from "../app/store";
import AdminSidebar from "./components/AdminSidebar";
import Courier from "./components/Courier";
import MarketSidebar from "./components/MarketSidebar";
import RegistratorSidebar from "./components/RegistratorSidebar";
import LogistSidebar from "./components/LogistSidebar";
import OperatorSidebar from "./components/OperatorSidebar";
import InvestorSidebar from "./components/InvestorSidebar";
import type { RoleNavProps } from "./components/navSlots";
import type { UserRole } from "../shared/enums/Roles";
import { LdgBulkProgress } from "../shared/components/ldg-bulk-progress";
import { ShellProvider } from "./shell/ShellContext";
import { useShell } from "./shell/shellState";
import LogoutConfirm from "./shell/LogoutConfirm";
import { useBreakpoint } from "./shell/useBreakpoint";

const ROLE_NAV: Record<UserRole, ComponentType<RoleNavProps>> = {
  superadmin: Sidebar,
  admin: AdminSidebar,
  courier: Courier,
  market: MarketSidebar,
  registrator: RegistratorSidebar,
  logist: LogistSidebar,
  operator: OperatorSidebar,
  investor: InvestorSidebar,
};

/**
 * «Okean» qobig'i:
 *  - kompyuter (≥ 1024): header, chapda to'q dengiz menyu kartasi, o'ngda
 *    oq asosiy karta, pastda footer;
 *  - planshet (768–1023): ixcham header, 64 px ikonkali menyu, to'liq menyu
 *    chapdan ochiladigan panelda;
 *  - telefon (< 768): ixcham header, pastki menyu va «Menyu» varaqasi.
 */
const Shell = () => {
  const role = useSelector((state: RootState) => state.roleSlice.role);
  const { pathname } = useLocation();
  const { closeMenu } = useShell();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
    closeMenu();
  }, [pathname, closeMenu]);

  const RoleNav = ROLE_NAV[role as UserRole] ?? null;
  const size = useBreakpoint();

  return (
    <div className="flex h-dvh flex-col bg-bp-page text-bp-text">
      <Header />

      <div className="flex min-h-0 flex-1">
        {RoleNav && size !== "phone" && (
          <aside className="shrink-0 overflow-y-auto">
            <RoleNav variant={size === "desktop" ? "desktop" : "rail"} />
          </aside>
        )}

        {/* Asosiy karta */}
        <div className="min-w-0 flex-1 overflow-y-auto p-3 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-3 lg:py-4 lg:pl-4 lg:pr-5">
          <main
            ref={mainRef}
            className="h-full w-full overflow-y-auto rounded-bp-main border border-transparent bg-bp-main shadow-bp-main dark:border-bp-border [&>*]:min-h-full"
          >
            <Suspense fallback={<Suspensee />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>

      <Footer />

      {RoleNav && size === "phone" && <RoleNav variant="bottom" />}

      {/* LDG ommaviy jo'natish — global, persistent progress widget.
          Faqat LDG'ni boshqaradigan rollar uchun (superadmin/admin). */}
      {(role === "superadmin" || role === "admin") && <LdgBulkProgress />}

      <LogoutConfirm />
    </div>
  );
};

const DashboardLayout = () => (
  <ShellProvider>
    <Shell />
  </ShellProvider>
);

export default memo(DashboardLayout);
