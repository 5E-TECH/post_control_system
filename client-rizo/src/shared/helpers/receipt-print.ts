import wordmarkMonoSvg from "../assets/logo-wordmark-mono.svg?raw";

/**
 * Chop etiladigan chek/yorliqlar uchun umumiy yordamchilar
 * (`generate-courier-receipt.ts`, `generate-elchi-bag-label.ts`).
 */

/**
 * ⚠️ Chek HTML'i `document.write` bilan SAYT MANZILIDAGI oynaga yoziladi —
 * matnlar tozalanmasa ulardagi kod admin brauzerida ishga tushadi.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * `11.12.2026 14:30` (brauzer vaqti). Avval `toLocaleDateString("uz-UZ")`
 * `11/12/2026, 14:30` berardi — oy/kun deb ham o'qilardi.
 */
export function formatReceiptDateTime(timestamp: string | number): string {
  const d = new Date(Number(timestamp) || Date.now());
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * Rizo «Marka bloki» — oq-qora (termal printer kulrangni nuqtalab bosadi).
 * `data:` URI: chop etish oynasi rasmni tarmoqdan kutmaydi.
 */
export const RIZO_WORDMARK_MONO_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(wordmarkMonoSvg)}`;
