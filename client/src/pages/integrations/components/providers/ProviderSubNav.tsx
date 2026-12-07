import type { ReactNode } from "react";
import { cx } from "../../../../shared/ui/bp";

export interface SubNavItem {
  key: string;
  label: string;
  icon: ReactNode;
  desc: string;
  content: ReactNode;
}

interface Props {
  items: SubNavItem[];
  active: string;
  onChange: (key: string) => void;
}

/**
 * Yetkazuvchi paneli ichidagi sub-tab navigatsiyasi.
 *
 * UMUMIY komponent — LDG va Elchi (va keyingi provayderlar) AYNI shu navni
 * ishlatadi. Har provayder uchun nusxa ko'chirilsa, uchinchisi kelganda
 * uchinchi nusxa paydo bo'lardi va ular asta bir-biridan farq qila boshlardi.
 */
export const ProviderSubNav = ({ items, active, onChange }: Props) => (
  // «Okean»: kompyuterda qatorga o'raladi, telefonda — ustun (har biri
  // to'liq kenglikda, bosish maydoni ≥ 52).
  <div className="flex flex-wrap gap-2 max-md:flex-col">
    {items.map((it) => {
      const on = it.key === active;
      return (
        <button
          key={it.key}
          onClick={() => onChange(it.key)}
          className={cx(
            "bp-focus group flex min-w-0 shrink-0 cursor-pointer items-center gap-2.5 rounded-bp-in border py-2 pl-2 pr-3.5 text-left transition-colors max-md:min-h-[52px] max-md:py-1.5 max-md:pr-3",
            on
              ? "border-bp-focus bg-bp-brand-soft"
              : "border-bp-line bg-bp-card hover:border-bp-line-hover",
          )}
        >
          <span
            className={cx(
              "flex size-8 shrink-0 items-center justify-center rounded-bp-seg transition-colors [&_svg]:size-4",
              on
                ? "bp-primary"
                : "bg-bp-sub text-bp-muted group-hover:text-bp-brand-ink",
            )}
          >
            {it.icon}
          </span>
          <span className="flex min-w-0 flex-col">
            <span
              className={cx(
                "block text-[13px] font-semibold leading-tight",
                on ? "text-bp-brand-ink" : "text-bp-text",
              )}
            >
              {it.label}
            </span>
            <span className="block text-xs leading-tight text-bp-faint">
              {it.desc}
            </span>
          </span>
        </button>
      );
    })}
  </div>
);

export default ProviderSubNav;
