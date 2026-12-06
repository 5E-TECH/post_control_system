/**
 * «Okean» dizayn tizimi komponentlari. Ranglar va o'lchamlar
 * `shared/styles/brand.css` da; bu yerda faqat tayyor bo'laklar.
 *
 * Jadvallar uchun alohida komponent yo'q — mavjud jadvallar o'z
 * mantiqi bilan qoladi, faqat `TABLE` klasslarini oladi.
 */
export { Button, type ButtonProps } from "./Button";
export { Card, CardHeader, type CardHeaderProps } from "./Card";
export { EmptyState, type EmptyStateProps } from "./EmptyState";
export { IconTile, type IconTileProps } from "./IconTile";
export { PageHeader, type PageHeaderProps } from "./PageHeader";
export { CountBadge, Pill, type PillProps } from "./Pill";
export { Segmented, type SegmentedOption, type SegmentedProps } from "./Segmented";
export { StatCard, type StatCardProps } from "./StatCard";
export { TONE_SOFT, cx, type Tone } from "./tones";

/**
 * Jadval bo'laklari uchun bir xil klasslar (dizayn tizimi → «Jadval»):
 * sarlavha 40 px, KATTA HARF 12/600; qator 56 px; raqam ustunlari o'ngga
 * tekis (`TABLE.num`).
 */
export const TABLE = {
  wrap: "overflow-x-auto",
  table: "w-full border-collapse text-sm",
  headRow:
    "bg-bp-head text-left text-xs uppercase tracking-[0.02em] text-bp-head-ink",
  th: "h-10 px-4 font-semibold whitespace-nowrap",
  row: "border-t border-bp-border transition-colors hover:bg-bp-row-hover",
  td: "h-14 px-4 py-2",
  num: "text-right tabular-nums whitespace-nowrap",
} as const;

/** Matn maydoni, tanlash va sana maydoni uchun bir xil ko'rinish. */
export const FIELD =
  "h-10 rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-sm text-bp-text placeholder:text-bp-faint outline-none transition hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring disabled:cursor-not-allowed disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg";
