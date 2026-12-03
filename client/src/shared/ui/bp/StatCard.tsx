import type { ReactNode } from "react";
import { Card } from "./Card";
import { IconTile } from "./IconTile";
import { Pill } from "./Pill";
import { cx, type Tone } from "./tones";

export interface StatCardProps {
  icon: ReactNode;
  tone: Tone;
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  /** Masalan, «75.0%» — yashil yorliq. */
  badge?: ReactNode;
  /** `stack` — belgi tepada (Dashboard), `row` — belgi yonida (ro'yxat sahifalari). */
  layout?: "stack" | "row";
  className?: string;
}

/** Bitta raqamli ko'rsatkich kartasi. */
export const StatCard = ({
  icon,
  tone,
  label,
  value,
  unit,
  badge,
  layout = "stack",
  className,
}: StatCardProps) => {
  const number = (
    <span className="text-2xl font-bold tracking-[-0.02em] tabular-nums text-bp-text">
      {value}
      {unit && <span className="ml-1 text-[13px] font-medium text-bp-muted">{unit}</span>}
    </span>
  );

  if (layout === "row") {
    return (
      <Card className={cx("flex items-center gap-3.5 p-[18px]", className)}>
        <IconTile icon={icon} tone={tone} size="lg" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[13px] text-bp-muted">{label}</span>
          {number}
        </div>
      </Card>
    );
  }

  return (
    <Card className={cx("flex flex-col gap-3 p-[18px]", className)}>
      <div className="flex items-center justify-between">
        <IconTile icon={icon} tone={tone} />
        {badge && <Pill tone="green">{badge}</Pill>}
      </div>
      <span className="text-[13px] text-bp-muted">{label}</span>
      {number}
    </Card>
  );
};
