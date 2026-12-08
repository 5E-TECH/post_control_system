import { useCallback, useMemo, useState, type ReactNode } from "react";
import { ShellContext } from "./shellState";

/**
 * Qobiq holati: planshet paneli / telefon «Menyu» varaqasi ochiqmi va
 * chiqishni tasdiqlash oynasi (`shellState.ts` dagi kontekst).
 */
export const ShellProvider = ({ children }: { children: ReactNode }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const openMenu = useCallback(() => setMenuOpen(true), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const toggleMenu = useCallback(() => setMenuOpen((open) => !open), []);
  const askLogout = useCallback(() => {
    setMenuOpen(false);
    setLogoutOpen(true);
  }, []);
  const closeLogout = useCallback(() => setLogoutOpen(false), []);

  const value = useMemo(
    () => ({
      menuOpen,
      openMenu,
      closeMenu,
      toggleMenu,
      logoutOpen,
      askLogout,
      closeLogout,
    }),
    [menuOpen, openMenu, closeMenu, toggleMenu, logoutOpen, askLogout, closeLogout],
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
};
