/**
 * ELCHI `label_token` FORMATI (koordinator review SF9, Elchi #893).
 *
 * Elchi `label_token` ni shu qoida bilan tekshiradi va mos kelmasa posilka
 * yaratishni BUTUNLAY rad etadi (422). Pochta darvozasi buni oldindan
 * ko'rmasa, pochta jo'natilib qop yorlig'i chiqadi, posilka esa Elchi'da
 * hech qachon yaratilmaydi («11/12»).
 *
 * Odatdagi buyurtma tokeni — 24 belgili hex (`generateCustomToken`), ya'ni
 * o'tadi. Tashqi yorliqdan skanerlab qabul qilingan buyurtmalarda
 * (`receiveWithScaner`) token boshqa belgilardan iborat bo'lishi mumkin.
 *
 * Bo'sh token bu yerda XATO EMAS: u holda `label_token` umuman yuborilmaydi,
 * Elchi o'z tokenini yaratadi va QR farqi jo'natishdan keyin nomuvofiqlik
 * sifatida belgilanadi (`createShipmentForOrder`).
 */
export const ELCHI_LABEL_TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/;

/** Token Elchi formatiga mos kelmasa — operator uchun sabab, aks holda `null`. */
export function elchiLabelTokenProblem(
  token: string | null | undefined,
): string | null {
  const value = String(token ?? '').trim();
  if (!value || ELCHI_LABEL_TOKEN_RE.test(value)) return null;
  const preview = value.length > 24 ? `${value.slice(0, 24)}…` : value;
  return (
    `yorliq QR'i Elchi formatiga mos emas («${preview}»: faqat lotin harf, ` +
    `raqam, «_» va «-», 8–128 belgi)`
  );
}
