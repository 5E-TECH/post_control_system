import { memo } from "react";

/**
 * STATISTIKA KATAKCHASI.
 *
 * ⚠️ `emphasis` BOR, CHUNKI UCHTA SON TENG EMAS. Ilgari «Kuryerlar /
 * Buyurtmalar / Hozirgi shtraf» bir qatorda mayda matn bo'lib turardi va
 * eng muhim son — pul — ko'zga tashlanmasdi. Admin ekranga «qancha
 * yig'ilyapti» degan savol bilan keladi, shuning uchun o'sha katak
 * kattaroq va ohangli.
 */
export type TileTone = "neutral" | "danger" | "good" | "muted";

const toneRing: Record<TileTone, string> = {
  neutral: "border-bp-border bg-bp-card shadow-bp-card",
  danger: "border-transparent bg-bp-bad-soft",
  good: "border-transparent bg-bp-ok-soft",
  muted: "border-bp-border bg-bp-strip",
};

const toneValue: Record<TileTone, string> = {
  neutral: "text-bp-text",
  danger: "text-bp-bad",
  good: "text-bp-ok",
  muted: "text-bp-faint",
};

const StatTile = ({
  label,
  value,
  unit,
  hint,
  tone = "neutral",
  emphasis = false,
  badge,
}: {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  tone?: TileTone;
  emphasis?: boolean;
  badge?: React.ReactNode;
}) => (
  <div className={`flex h-full flex-col gap-1 rounded-bp-card border p-3.5 md:px-5 md:py-4 ${toneRing[tone]}`}>
    <div className="flex items-center gap-2">
      <p className="m-0 text-xs font-semibold text-bp-muted">
        {label}
      </p>
      {badge}
    </div>
    <p
      className={`m-0 tabular-nums ${toneValue[tone]} ${
        emphasis
          ? "text-[28px] font-extrabold tracking-[-0.02em] md:text-[30px]"
          : "text-[22px] font-bold md:text-2xl"
      }`}
    >
      {value}
      {unit && (
        <span className="ml-1 text-sm font-medium tracking-normal text-bp-muted">
          {unit}
        </span>
      )}
    </p>
    {hint && (
      <p className="m-0 text-xs text-bp-muted">{hint}</p>
    )}
  </div>
);

export default memo(StatTile);
