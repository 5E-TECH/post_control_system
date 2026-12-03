import type { ReactNode } from "react";
import { cx } from "./tones";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Yorliq yonidagi son (masalan, «Marketlar 8»). */
  count?: number;
  /** Rangli nuqta klassi, masalan `bg-emerald-500`. */
  dot?: string;
}

export interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  /**
   * `tabs` — bo'limlar (role=tab), `toggle` — tugmalar guruhi (aria-pressed).
   * `filled` — tanlangan tugma brend gradienti bilan (davr tanlash kabi).
   */
  mode?: "tabs" | "toggle";
  filled?: boolean;
  size?: "md" | "sm";
  className?: string;
}

/** Bir nechta variantdan bittasini tanlash: bo'limlar, davrlar, grafik turi. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  mode = "toggle",
  filled = false,
  size = "md",
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role={mode === "tabs" ? "tablist" : "group"}
      aria-label={ariaLabel}
      className={cx(
        "inline-flex flex-wrap gap-1 rounded-bp-ctl border border-bp-border bg-bp-sub p-1",
        className,
      )}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role={mode === "tabs" ? "tab" : undefined}
            aria-selected={mode === "tabs" ? on : undefined}
            aria-pressed={mode === "toggle" ? on : undefined}
            onClick={() => onChange(o.value)}
            className={cx(
              "bp-focus inline-flex cursor-pointer items-center gap-2 rounded-bp-seg font-semibold transition",
              size === "md" ? "h-8 px-3.5 text-sm" : "h-[30px] px-3 text-[13px]",
              on
                ? filled
                  ? "bp-gradient text-white shadow-bp-brand"
                  : "bg-bp-card text-bp-brand-ink shadow-bp-seg"
                : "text-bp-muted hover:text-bp-text",
            )}
          >
            {o.dot && <span aria-hidden="true" className={cx("size-2 rounded-full", o.dot)} />}
            {o.label}
            {o.count !== undefined && (
              <span
                className={cx(
                  "inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs",
                  on && !filled ? "bp-gradient text-white" : "bg-bp-card text-bp-muted",
                )}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
