import type { ReactNode } from "react";
import { IconTile } from "./IconTile";
import { cx } from "./tones";

export interface PageHeaderProps {
  icon: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** O'ng tomondagi qidiruv, sana, tugmalar. */
  actions?: ReactNode;
  className?: string;
}

/** Har sahifaning tepasi: gradient belgi + sarlavha + (ixtiyoriy) izoh va amallar. */
export const PageHeader = ({
  icon,
  title,
  subtitle,
  actions,
  className,
}: PageHeaderProps) => (
  <div
    className={cx(
      "flex flex-wrap items-center justify-between gap-4",
      className,
    )}
  >
    <div className="flex min-w-0 items-center gap-3.5">
      <IconTile icon={icon} tone="gradient" size="lg" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 className="m-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
          {title}
        </h1>
        {subtitle && <p className="m-0 text-[13px] text-bp-muted">{subtitle}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </div>
);
