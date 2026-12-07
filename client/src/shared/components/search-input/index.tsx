import { memo, useRef } from "react";
import { Loader2, Search, X } from "../../ui/icons";

interface Props {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  /** Debounce ishlayotganini ko'rsatadi — ikonka spinnerga aylanadi. */
  loading?: boolean;
  /** Tashqi o'ram sinflari (kenglik/flex) — ko'rinish o'zgarmaydi. */
  className?: string;
  /** Enter bosilganda (ba'zi sahifalarda darhol qo'llash kerak). */
  onEnter?: () => void;
  "aria-label"?: string;
}

/**
 * QIDIRUV INPUTI — loyihaning XOM `<input>` dialekti.
 *
 * ⚠️ NEGA antd `Input` EMAS. Kod bazasida qidiruv inputi hamma joyda xom
 * `<input>` + absolyut ikonka naqshida yozilgan (`today-orders`,
 * `logs-page`, `marketplace-intake`, `users/*`, `market-operators`) va
 * antd `Input` dan vizual jihatdan farq qiladi. Ko'rinish «Okean» maydoni
 * bilan bir xil: 40 px (telefonda 48 px / 16 px shrift), `rounded-bp-ctl`,
 * fokusda okean rangidagi halqa.
 *
 * ⚠️ NEGA KOMPONENT, NUSXA EMAS. Ayni input ikki sahifada kerak (market
 * ro'yxati va admin navbati) va uchinchisi ham qo'shilishi mumkin. Sinf
 * ro'yxati 9 ta modifikatorli — nusxalansa biri jimgina orqada qolardi
 * (loyihada `pl-9` va `pl-10` variantlari allaqachon ajralib ketgan).
 *
 * ⚠️ TOZALASH TUGMASI o'ngda: antd `allowClear` o'rnini bosadi, LEKIN
 * teginish nishoni kattaroq (36px) — telefonda antd'ning 14px ikonkasiga
 * tegish qiyin edi.
 */
function SearchInput({
  value,
  onChange,
  placeholder,
  loading = false,
  className = "",
  onEnter,
  "aria-label": ariaLabel,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={`relative ${className}`}>
      {/* `pointer-events-none` — ikonka ustiga bosilganda ham input fokuslanadi. */}
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin text-bp-brand-ink" />
        ) : (
          <Search className="h-4 w-4 text-bp-faint" />
        )}
      </span>

      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onEnter?.();
          // Escape — tozalash (brauzer `type=search` da o'zi qiladi, lekin
          // nazoratli inputda holat yangilanmay qolardi).
          if (e.key === "Escape" && value) {
            e.preventDefault();
            onChange("");
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className="h-10 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-10 text-sm text-bp-text transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring focus:outline-none max-md:h-12 max-md:text-base [&::-webkit-search-cancel-button]:appearance-none"
      />

      {value && (
        <button
          type="button"
          // Tozalagandan keyin fokus inputda qolsin — yozishni davom etish uchun.
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          aria-label="clear"
          className="bp-focus absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-bp-seg text-bp-faint transition-colors hover:bg-bp-sub hover:text-bp-text max-md:h-10 max-md:w-10"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export default memo(SearchInput);
