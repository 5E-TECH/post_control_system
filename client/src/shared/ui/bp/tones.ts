/**
 * Rang «ohanglari» — belgilar (IconTile), yorliqlar (Pill) va holatlar uchun
 * yagona jadval. Har biri yorug' va tungi rejimda o'qiladigan (kontrast
 * AA) juftlik: och fon + to'q yozuv. Qiymatlar «Okean» dizayn tizimidagi
 * holat jadvali bilan bir xil. Okean'da binafsha yo'q: `violet` (masalan
 * «Sotilgan») indigo bo'lib chiqadi.
 */
export type Tone =
  | "brand"
  | "neutral"
  | "blue"
  | "sky"
  | "green"
  | "emerald"
  | "teal"
  | "amber"
  | "orange"
  | "red"
  | "rose"
  | "violet"
  | "zinc";

export const TONE_SOFT: Record<Tone, string> = {
  brand: "bg-bp-brand-soft text-bp-brand-ink",
  neutral: "bg-bp-sub text-bp-muted",
  blue: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  sky: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  green: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300",
  emerald:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  teal: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  orange:
    "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  red: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  violet:
    "bg-[#E0E7FF] text-[#4338CA] dark:bg-[rgba(99,102,241,0.18)] dark:text-[#A5B4FC]",
  zinc: "bg-zinc-100 text-zinc-700 dark:bg-zinc-500/25 dark:text-zinc-300",
};

/** Klasslarni birlashtiradi, bo'sh qiymatlarni tashlab yuboradi. */
export const cx = (...parts: Array<string | false | null | undefined>) =>
  parts.filter(Boolean).join(" ");
