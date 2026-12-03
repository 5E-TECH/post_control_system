import type { ReactNode } from "react";
import { cx } from "./tones";

export interface EmptyStateProps {
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** Ro'yxat bo'sh bo'lganda: kulrang doira ichida belgi, sarlavha, izoh. */
export const EmptyState = ({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) => (
  <div
    className={cx(
      "flex flex-col items-center gap-2.5 px-6 py-14 text-center",
      className,
    )}
  >
    <span
      aria-hidden="true"
      className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint [&_svg]:size-7"
    >
      {icon}
    </span>
    <p className="m-0 text-base font-bold text-bp-text">{title}</p>
    {description && <p className="m-0 max-w-md text-bp-muted">{description}</p>}
    {action}
  </div>
);
