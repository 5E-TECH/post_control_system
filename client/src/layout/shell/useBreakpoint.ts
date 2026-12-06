import { useSyncExternalStore } from "react";

/**
 * Qobiq o'lchami: telefon (< 768), planshet (768–1023), kompyuter (≥ 1024).
 * Menyuning faqat kerakli ko'rinishi yaratiladi — yashirin nusxalar
 * fokus, Esc va sahifa skrollini bir-biriga xalal bermasin.
 */
export type Breakpoint = "phone" | "tablet" | "desktop";

const TABLET = "(min-width: 768px)";
const DESKTOP = "(min-width: 1024px)";

const read = (): Breakpoint => {
  if (typeof window === "undefined" || !window.matchMedia) return "desktop";
  if (window.matchMedia(DESKTOP).matches) return "desktop";
  if (window.matchMedia(TABLET).matches) return "tablet";
  return "phone";
};

const subscribe = (listener: () => void) => {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const queries = [window.matchMedia(TABLET), window.matchMedia(DESKTOP)];
  queries.forEach((q) => q.addEventListener?.("change", listener));
  return () => queries.forEach((q) => q.removeEventListener?.("change", listener));
};

export const useBreakpoint = (): Breakpoint =>
  useSyncExternalStore(subscribe, read, () => "desktop");
