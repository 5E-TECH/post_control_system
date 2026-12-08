import type { ReactNode } from "react";
import { cx } from "../../../shared/ui/bp";

export interface PillOption {
  value: string;
  label: string;
  count?: number | null;
  icon?: ReactNode;
  /** active holatdagi rang (tailwind sinflari) */
  activeClass?: string;
}

interface Props {
  value: string;
  onChange: (v: string) => void;
  options: PillOption[];
}

/**
 * Filtr "pill"lari — har birida ixtiyoriy sanoq (badge). Admin/dasturchi bir
 * qarashda qaysi guruhda nechta yozuv borligini ko'radi. Segmented'dan ko'ra
 * boyroq va tushunarliroq.
 */
export const FilterPills = ({ value, onChange, options }: Props) => {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((o) => {
        const active = value === o.value;
        // «Okean» filtr chipi: tanlangani brandSoft + fokus chegarasi.
        // `activeClass` berilsa — o'sha ohang (masalan, xatolar qizil).
        const activeCls =
          o.activeClass ?? "border-bp-focus bg-bp-brand-soft text-bp-brand-ink";
        return (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            className={cx(
              "bp-focus group inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-bp-pill border px-3 text-[13px] font-semibold transition-colors max-md:h-10 [&_svg]:shrink-0",
              active
                ? activeCls
                : "border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover hover:bg-bp-strip",
            )}
          >
            {o.icon}
            <span>{o.label}</span>
            {o.count != null && (
              <span
                className={cx(
                  "bp-num inline-flex h-[18px] min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold",
                  active
                    ? o.activeClass
                      ? "bg-current/15"
                      : "bp-primary"
                    : "bg-bp-sub text-bp-muted",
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
};

export default FilterPills;
