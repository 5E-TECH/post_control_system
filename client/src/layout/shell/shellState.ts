import { createContext, useContext } from "react";

/**
 * Qobiq holati: planshet paneli / telefon «Menyu» varaqasi ochiqmi va
 * chiqishni tasdiqlash oynasi. Header'dagi tugma ochadi, menyu o'zi
 * yopadi — shuning uchun holat ikkalasidan yuqorida turadi.
 */
export interface ShellState {
  menuOpen: boolean;
  openMenu: () => void;
  closeMenu: () => void;
  toggleMenu: () => void;
  logoutOpen: boolean;
  askLogout: () => void;
  closeLogout: () => void;
}

export const ShellContext = createContext<ShellState | null>(null);

const FALLBACK: ShellState = {
  menuOpen: false,
  openMenu: () => {},
  closeMenu: () => {},
  toggleMenu: () => {},
  logoutOpen: false,
  askLogout: () => {},
  closeLogout: () => {},
};

/** Provider tashqarisida (masalan, alohida testda) ham yiqilmaydi. */
export const useShell = (): ShellState => useContext(ShellContext) ?? FALLBACK;
