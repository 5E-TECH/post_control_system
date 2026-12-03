import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cx } from "./tones";

const VARIANT = {
  /** Sahifadagi asosiy amal — bitta bo'lishi kerak. */
  primary: "bp-gradient text-white shadow-bp-brand hover:brightness-110",
  secondary: "border border-bp-line bg-bp-card text-bp-text hover:bg-bp-sub",
  danger:
    "border border-bp-danger-line bg-transparent text-bp-danger hover:bg-bp-bad-soft",
  ghost: "bg-transparent text-bp-brand-ink hover:bg-bp-brand-soft",
} as const;

const SIZE = {
  md: "h-10 px-4 text-sm",
  sm: "h-8 px-3 text-[13px]",
} as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANT;
  size?: keyof typeof SIZE;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "secondary", size = "md", className, type = "button", ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cx(
        "bp-focus inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-ctl font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        SIZE[size],
        VARIANT[variant],
        className,
      )}
      {...rest}
    />
  ),
);
Button.displayName = "Button";
