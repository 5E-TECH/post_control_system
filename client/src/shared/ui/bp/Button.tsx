import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cx } from "./tones";

/**
 * «Okean» tugmalari (dizayn tizimi → «Tugmalar»):
 *  - `primary` — sahifadagi eng muhim amal, sahifada bitta;
 *  - `secondary` — oq, chegarali (masalan «Bekor qilish»);
 *  - `danger` — chegarali qizil, ro'yxat va filtrlardagi xavfli amal;
 *  - `danger-solid` — to'la qizil, faqat tasdiqlash oynasida («O'chirish»);
 *  - `soft` — och fonli ikkinchi darajali amal;
 *  - `ghost` — fonsiz, havola kabi.
 * O'chiq tugma yashirilmaydi va shaffof bo'lmaydi — kulrang fon bilan.
 */
const VARIANT = {
  primary:
    "bp-primary shadow-bp-brand hover:bg-bp-primary-hover active:bg-bp-primary-press active:shadow-none disabled:bg-bp-dis-bg disabled:text-bp-dis-fg disabled:shadow-none",
  secondary:
    "border border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover hover:bg-bp-strip active:bg-bp-sub disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg",
  danger:
    "border border-bp-danger-line bg-bp-card text-bp-danger hover:border-bp-danger hover:bg-bp-danger-soft-hover active:bg-bp-bad-soft disabled:border-bp-border disabled:bg-transparent disabled:text-bp-faint",
  "danger-solid":
    "bg-bp-danger-fill text-white hover:bg-bp-danger-hover active:bg-bp-danger-hover disabled:bg-bp-dis-bg disabled:text-bp-dis-fg",
  soft: "bg-bp-brand-soft text-bp-brand-ink hover:bg-bp-brand-press disabled:bg-bp-dis-bg disabled:text-bp-dis-fg",
  ghost:
    "bg-transparent text-bp-brand-ink hover:bg-bp-brand-soft active:bg-bp-brand-press disabled:bg-transparent disabled:text-bp-dis-fg",
} as const;

const SIZE = {
  sm: "h-8 px-3 text-[13px] [&_svg]:size-4",
  md: "h-10 px-4 text-sm [&_svg]:size-4",
  /** Telefondagi asosiy amal va pastki oyna tugmasi. */
  lg: "h-12 px-5 text-[15px] [&_svg]:size-[18px]",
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
        "bp-focus inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-ctl font-semibold transition-colors disabled:cursor-not-allowed [&_svg]:shrink-0",
        SIZE[size],
        VARIANT[variant],
        className,
      )}
      {...rest}
    />
  ),
);
Button.displayName = "Button";
