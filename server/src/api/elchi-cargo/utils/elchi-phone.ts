/**
 * Mijoz telefonini Elchi qabul qiladigan `+998XXXXXXXXX` shakliga keltiradi.
 * Yaroqsiz bo'lsa — `null`.
 *
 * ⚠️ ELCHI BILAN AYNAN BIR XIL QOIDA (qop-3, 2026-12-09). Elchi
 * `POST /partner/shipments` da `customer.phone` ni shu qoida bilan
 * normallashtiradi va yaroqsizini 400 bilan rad etadi (Elchi-Backend
 * `libs/common/src/ai-text/phone.ts` `normalizeUzPhone`, gateway DTO
 * `ShipmentCustomerDto.phone`). Pochta jo'natilishidan OLDIN biz ham ayni
 * qoidani tekshiramiz: aks holda pochta jo'natilib, qop yorlig'i chiqadi,
 * posilka esa Elchi'da yaratilmay qoladi («11/12»).
 *
 * Qabul qilinadi (probel, qavs, defis, nuqta, `+` tashlanadi):
 *   - `998` + 9 raqam: "+998 (90) 123-45-67", "998901234567";
 *   - `0` yoki `8` + 9 raqam: "0901234567", "8 90 123 45 67";
 *   - 9 raqam: "90 123 45 67".
 *
 * Hech qachon "tuzatmaydi": 8 raqamni to'ldirmaydi, 13 raqamni kesmaydi.
 */
export function normalizeElchiPhone(input: unknown): string | null {
  if (typeof input === 'number') {
    if (!Number.isSafeInteger(input) || input < 0) return null;
  } else if (typeof input !== 'string') {
    return null;
  }
  let digits = String(input).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('998')) {
    digits = digits.slice(3);
  } else if (
    digits.length === 10 &&
    (digits.startsWith('0') || digits.startsWith('8'))
  ) {
    digits = digits.slice(1);
  }
  return /^\d{9}$/.test(digits) ? `+998${digits}` : null;
}

/**
 * Elchi posilka yaratishi uchun mijoz ma'lumoti yetarlimi.
 * Muammo bo'lsa — operator o'qiydigan sabab, aks holda `null`.
 */
export function elchiCustomerProblem(
  customer?: { name?: string | null; phone_number?: string | null } | null,
): string | null {
  const name = String(customer?.name ?? '').trim();
  const rawPhone = String(customer?.phone_number ?? '').trim();
  if (!name && !rawPhone) return "mijoz ismi va telefoni yo'q";
  if (!name) return "mijoz ismi yo'q";
  if (!rawPhone) return "mijoz telefoni yo'q";
  if (!normalizeElchiPhone(rawPhone)) {
    return `mijoz telefoni noto'g'ri (${rawPhone}) — +998XXXXXXXXX kerak`;
  }
  return null;
}
