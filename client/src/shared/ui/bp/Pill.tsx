import type { ReactNode } from "react";
import { TONE_SOFT, cx, type Tone } from "./tones";

export interface PillProps {
  tone?: Tone;
  children: ReactNode;
  title?: string;
  className?: string;
}

/** Holat / yorliq: och fon, to'q yozuv, bir xil balandlik. */
export const Pill = ({ tone = "neutral", children, title, className }: PillProps) => (
  <span
    title={title}
    className={cx(
      "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold [&_svg]:size-3",
      TONE_SOFT[tone],
      className,
    )}
  >
    {children}
  </span>
);

/** Kichik son belgisi (masalan, faol filtrlar soni). */
export const CountBadge = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <span
    className={cx(
      "bp-primary inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums",
      className,
    )}
  >
    {children}
  </span>
);
