import { useSyncExternalStore } from "react";

/**
 * Tungi rejim holati — bitta manba.
 *
 * Avval holat faqat Header ichidagi `useState` da edi. Endi uni telefon
 * menyusi varaqasi ham almashtiradi, shuning uchun ikkalasi shu yerdan
 * o'qiydi. Saqlash joyi o'zgarmadi: `localStorage["darkMode"]` va
 * `<html class="dark">` (antd mavzusi shu klassni kuzatadi).
 */
const KEY = "darkMode";
const listeners = new Set<() => void>();

const read = (): boolean => {
  try {
    const stored = localStorage.getItem(KEY);
    return stored ? JSON.parse(stored) === true : false;
  } catch {
    return false;
  }
};

let dark = typeof window !== "undefined" ? read() : false;

const apply = () => {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", dark);
};

apply();

export const setDarkMode = (value: boolean) => {
  dark = value;
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Saqlab bo'lmasa ham joriy oynada ishlayveradi.
  }
  apply();
  listeners.forEach((listener) => listener());
};

export const toggleDarkMode = () => setDarkMode(!dark);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useDarkMode = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => dark,
    () => false,
  );
