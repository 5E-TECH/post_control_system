import { memo, useId } from "react";

interface Props {
  value: string;
  onChange: (digits: string) => void;
  /**
   * To'liq to'lganda chaqiriladi — xodim tugmani bosmasin.
   *
   * ⚠️ Raqamlar ARGUMENT bilan uzatiladi: `onChange` dan keyin `value`
   * propi hali YANGILANMAGAN (React holati keyingi renderda keladi), ya'ni
   * chaqiruvchi `value` ga tayansa ESKI qiymatni yuborardi.
   */
  onComplete?: (digits: string) => void;
  length?: number;
  disabled?: boolean;
  /**
   * Skanerlangan token prefiksi (masalan `"mrc-"`).
   *
   * ⚠️ NEGA KERAK. Bu sahifada apparat skaner DOIM aktiv, lekin fokus
   * INPUT da bo'lsa skaner hooki hodisani o'tkazib yuboradi — belgilar
   * esa TO'G'RIDAN-TO'G'RI shu maydonga tushadi. Token raqamlari
   * filtrlanib 6 xonaga yetgach AVTO-YUBORILARDI, ya'ni skanerlash
   * SOXTA PIN urinishiga aylanardi. Besh marta takrorlansa server
   * sessiyani BLOKLAYDI (`MARKET_HANDOVER_PIN_MAX_ATTEMPTS`) va market
   * yangi QR ko'rsatishga majbur bo'lardi — sababi esa ekranda
   * ko'rinmasdi.
   */
  scannerPrefix?: string;
  /** Skanerlangan token aniqlanganda — PIN o'rniga shu chaqiriladi. */
  onScannedToken?: (raw: string) => void;
  /** Server rad etgandan keyin qizil holat. */
  invalid?: boolean;
  label?: string;
  className?: string;
}

/**
 * 6 XONALI KOD INPUTI (market PIN'i).
 *
 * ⚠️ AUTOFOCUS YO'Q — VA BU ATAYLAB. Shu sahifada APPARAT SKANERI doim
 * aktiv turadi va u klaviatura hodisalari bilan ishlaydi; `useMarketQrScanner`
 * esa fokus `INPUT`/`TEXTAREA` da bo'lsa hodisani O'TKAZIB YUBORADI
 * (useMarketQrScanner.ts:54). Ya'ni bu maydonni avtomatik fokuslasak,
 * sahifaga kirgan xodim QR'ni skanerlay OLMAY qolardi — asosiy yo'l
 * buzilardi. PIN — QR o'qilmagandagi ZAXIRA, shuning uchun fokus faqat
 * xodim o'zi bosganda beriladi.
 *
 * ⚠️ BITTA `<input>`, 6 ta alohida emas. Alohida kataklar chiroyli
 * ko'rinadi, lekin: (a) nusxa-joylashtirish buziladi, (b) brauzerning
 * `one-time-code` avto-to'ldirishi ishlamaydi, (c) backspace mantiqini
 * qo'lda yozish kerak. Shuning uchun bitta maydon — ustiga katak
 * chiziqlari CHIZILADI (fon gradienti), qiymat esa `tracking` bilan
 * kataklarga tushadi.
 *
 * ⚠️ `inputMode="numeric"` — telefonda RAQAMLI klaviatura chiqadi;
 * `autoComplete="one-time-code"` — brauzer SMS/parol menejeridan taklif
 * qiladi. Ikkisi ham bo'lmasa xodim harfli klaviaturada raqam qidirardi.
 */
function PinInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  scannerPrefix,
  onScannedToken,
  invalid = false,
  label,
  className = "",
}: Props) {
  const id = useId();

  const handle = (raw: string) => {
    /**
     * ⚠️ SKANERLANGAN TOKEN PIN EMAS — uni YEB QO'YMAYMIZ.
     *
     * Fokus shu maydonda bo'lsa skaner belgilari to'g'ridan-to'g'ri bu
     * yerga tushadi. Filtrlangan raqamlar 6 xonaga yetganda avto-yuborish
     * ishga tushib, har skan bitta SOXTA PIN urinishiga aylanardi.
     * Endi token tanib olinadi va kerakli joyga yo'naltiriladi —
     * ya'ni PIN maydoni fokusda bo'lsa ham skanerlash ISHLAYDI.
     */
    if (scannerPrefix && raw.toLowerCase().includes(scannerPrefix)) {
      onChange("");
      onScannedToken?.(raw.trim());
      return;
    }

    const digits = raw.replace(/\D/g, "").slice(0, length);
    onChange(digits);
    // To'lgan zahoti yuboriladi — «Tasdiqlash» tugmasi faqat zaxira.
    if (digits.length === length) onComplete?.(digits);
  };

  const filled = value.length === length;

  return (
    <div className={`inline-flex flex-col gap-1 ${className}`}>
      {label && (
        <label
          htmlFor={id}
          className="text-xs font-semibold uppercase tracking-[0.02em] text-bp-muted"
        >
          {label}
        </label>
      )}

      <input
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => handle(e.target.value)}
        onPaste={(e) => {
          // Qo'lda ushlab olinadi: `onChange` joylashtirilgan matnni
          // qiymatga QO'SHIB yuborardi (eski raqamlar oldinda qolardi).
          e.preventDefault();
          handle(e.clipboardData.getData("text"));
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        // `type="text"` — `number` bo'lsa yo'q strelkalar chiqadi va
        // `maxLength` ishlamaydi.
        type="text"
        maxLength={length}
        placeholder={"•".repeat(length)}
        aria-label={label}
        aria-invalid={invalid}
        className={`h-11 w-[9.5rem] rounded-bp-ctl border-2 bg-bp-card text-center font-mono text-lg font-bold tabular-nums tracking-[0.35em] text-bp-text transition-all placeholder:font-normal placeholder:tracking-[0.3em] placeholder:text-bp-faint focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg ${
          invalid
            ? "border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700"
            : filled
              ? "border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/20 dark:border-emerald-600"
              : "border-bp-line hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring focus:ring-0"
        }`}
      />
    </div>
  );
}

export default memo(PinInput);
