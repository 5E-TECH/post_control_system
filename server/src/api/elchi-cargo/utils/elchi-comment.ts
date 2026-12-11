/**
 * Elchi'ga yuboriladigan buyurtma izohi.
 *
 * ⚠️ NIMA BUZILGAN EDI (e2e, 2026-12-11). Elchi partner API `comment`
 * maydonini `@MaxLength(1000)` bilan tekshiradi. Rizo esa izoh uzunligini
 * cheklamasdi: 1000 belgidan uzun izohli buyurtma 400 bilan RAD ETILARDI
 * va Elchi'ga yetmasdi. Omborga qaytarilgach izohni UI'dan tuzatib ham
 * bo'lmasdi (izoh faqat «new» holatida tahrirlanadi) — qayta jo'natish
 * yana rad etilardi.
 *
 * Endi izoh chegaradan oshsa qisqartiriladi va oxiriga «…» qo'yiladi:
 * Elchi kuryeri izoh to'liq emasligini ko'radi, posilka esa yetib boradi.
 * Izohning o'zi bizda o'zgarmaydi (faqat yuboriladigan nusxa).
 *
 * Kod nuqtalari bo'yicha kesiladi (`Array.from`): UTF-16 juftligi (emoji)
 * o'rtasidan bo'linmaydi. Elchi'ning `class-validator` hisobi kod
 * nuqtalaridan ko'p bo'lmaydi, shu bois natija har doim chegarada.
 */
export const ELCHI_COMMENT_MAX = 1000;

export function elchiComment(raw: unknown): string | undefined {
  const text = String(raw ?? '').trim();
  if (!text) return undefined;
  const chars = Array.from(text);
  if (chars.length <= ELCHI_COMMENT_MAX) return text;
  return chars.slice(0, ELCHI_COMMENT_MAX - 1).join('').trimEnd() + '…';
}
