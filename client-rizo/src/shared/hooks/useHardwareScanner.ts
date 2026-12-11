import { useEffect, useRef } from "react";
import { normalizeQrToken } from "../helpers/normalizeQrToken";
import { isTextEntryTarget } from "../helpers/isTextEntryTarget";

/**
 * APPARAT (USB) SKANER — UMUMIY QR TINGLOVCHISI.
 *
 * Skaner klaviatura-wedge sifatida ishlaydi: QR'ni o'qiydi, belgilarni
 * terib beradi va Enter bosadi. Bu hook o'sha ketma-ketlikni yig'ib,
 * normalizatsiyadan o'tgan tokenni beradi.
 *
 * ⚠️ NEGA KERAK. «QR skaner» sahifasi faqat kamera bilan ishlardi. Ombordagi
 * kompyuterda kamera yo'q, xodim esa apparat skaner bilan ishlaydi —
 * natijada qaytgan posilkani skanerlab ochishning yo'li yo'q edi.
 *
 * Matn maydoniga yozilayotgan belgilar tinglanmaydi (`isTextEntryTarget`),
 * 1.5 s jimlikdan keyin bufer tozalanadi — odam tasodifan bosgan tugmalar
 * keyingi skanga qo'shilib ketmasin.
 */
export function useHardwareScanner({
  enabled,
  onToken,
}: {
  enabled: boolean;
  /** Normalizatsiyadan o'tgan token (URL bo'lsa — oxirgi segmenti). */
  onToken: (token: string) => void;
}): void {
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    if (!enabled) return;

    let buffer = "";
    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleKeyPress = (e: KeyboardEvent) => {
      if (isTextEntryTarget(e.target)) return;

      if (e.key === "Enter") {
        const raw = buffer.trim();
        buffer = "";
        if (!raw) return;
        const value = raw.startsWith("http")
          ? raw.split("/").pop() || raw
          : raw;
        const token = normalizeQrToken(value);
        if (token) onTokenRef.current(token);
        return;
      }

      if (e.key.length === 1) buffer += e.key;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        buffer = "";
      }, 1500);
    };

    window.addEventListener("keypress", handleKeyPress);
    return () => {
      window.removeEventListener("keypress", handleKeyPress);
      if (timer) clearTimeout(timer);
    };
  }, [enabled]);
}
