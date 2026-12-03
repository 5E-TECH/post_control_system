import type { HTMLAttributes, ReactNode } from "react";
import { IconTile } from "./IconTile";
import { cx, type Tone } from "./tones";

/** Oq karta: chegara + yumshoq soya. Ichidagi bo'limlar `CardHeader` bilan boshlanadi. */
export const Card = ({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLElement>) => (
  <section
    className={cx(
      "rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card",
      className,
    )}
    {...rest}
  >
    {children}
  </section>
);

export interface CardHeaderProps {
  icon?: ReactNode;
  iconTone?: Tone;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** Karta sarlavhasi: belgi + nom + izoh, o'ngda amallar; pastida ajratuvchi chiziq. */
export const CardHeader = ({
  icon,
  iconTone = "brand",
  title,
  subtitle,
  actions,
  className,
}: CardHeaderProps) => (
  <div
    className={cx(
      "flex flex-wrap items-center justify-between gap-3 border-b border-bp-border px-5 py-4",
      className,
    )}
  >
    <div className="flex min-w-0 items-center gap-3">
      {icon && <IconTile icon={icon} tone={iconTone} />}
      <div className="flex min-w-0 flex-col">
        <h2 className="m-0 flex items-center gap-2 text-base font-bold tracking-[-0.02em] text-bp-text">
          {title}
        </h2>
        {subtitle && <p className="m-0 text-[13px] text-bp-muted">{subtitle}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </div>
);
