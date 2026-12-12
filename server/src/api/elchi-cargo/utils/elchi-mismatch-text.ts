/**
 * Nomuvofiqlik matnida shu Elchi posilkasi (`Elchi #<id>`) allaqachon
 * tilga olinganmi.
 *
 * NEGA KERAK. Bitta muammo ikki yo'ldan kelishi mumkin: webhook va
 * solishtiruv. Ikkalasi bir xil hodisani boshqa so'zlar bilan yozadi
 * (masalan nabira — qolgan qismning qolgan qismi). Faqat aynan bir xil
 * matnni tekshirish yetmaydi: operator bitta muammo uchun ikkita izoh
 * ko'radi. Posilka raqami ikkala matnda ham bor, shuning uchun takrorni
 * raqam bo'yicha aniqlaymiz.
 *
 * `#60` `#602` ga mos kelmasligi uchun raqamdan keyin boshqa raqam
 * bo'lmasligi tekshiriladi.
 */
export function mentionsElchiShipment(
  text: string | null | undefined,
  elchiShipmentId: string | number | null | undefined,
): boolean {
  const id = String(elchiShipmentId ?? '').trim();
  if (!id) return false;
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`Elchi #${escaped}(?!\\d)`).test(String(text ?? ''));
}
