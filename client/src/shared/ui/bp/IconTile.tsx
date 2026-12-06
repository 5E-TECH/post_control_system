import type { ReactNode } from "react";
import { TONE_SOFT, cx, type Tone } from "./tones";

const SIZE = {
  sm: "size-8 rounded-bp-seg [&_svg]:size-4",
  md: "size-[38px] rounded-[10px] [&_svg]:size-[18px]",
  lg: "size-11 rounded-[10px] [&_svg]:size-[22px]",
} as const;

export interface IconTileProps {
  icon: ReactNode;
  /**
   * `gradient` — sahifa sarlavhasi belgisi (nomi «Brend»dan qolgan;
   * Okean'da asosiy rangdagi tekis kvadrat, oq ikonka).
   */
  tone?: Tone | "gradient";
  size?: keyof typeof SIZE;
  className?: string;
}

/** Ikonka uchun bir xil o'lchamli rangli kvadrat. Ekran o'quvchiga ko'rinmaydi. */
export const IconTile = ({
  icon,
  tone = "brand",
  size = "md",
  className,
}: IconTileProps) => (
  <span
    aria-hidden="true"
    className={cx(
      "flex shrink-0 items-center justify-center [&_svg]:shrink-0",
      SIZE[size],
      tone === "gradient"
        ? "bp-primary"
        : TONE_SOFT[tone],
      className,
    )}
  >
    {icon}
  </span>
);
