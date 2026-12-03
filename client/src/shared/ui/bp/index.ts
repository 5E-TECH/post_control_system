/**
 * «Brend» dizayn tizimi komponentlari. Ranglar va o'lchamlar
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

/** Jadval bo'laklari uchun bir xil klasslar. */
export const TABLE = {
  wrap: "overflow-x-auto",
  table: "w-full border-collapse text-sm",
  headRow: "bg-bp-head text-left text-xs tracking-[0.02em] text-bp-head-ink",
  th: "px-4 py-3 font-semibold",
  row: "border-t border-bp-border transition-colors hover:bg-bp-strip",
  td: "px-4 py-3",
} as const;

/** Matn maydoni, tanlash va sana maydoni uchun bir xil ko'rinish. */
export const FIELD =
  "h-10 rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-sm text-bp-text placeholder:text-bp-faint outline-none transition focus:border-bp-focus focus:shadow-bp-ring";
