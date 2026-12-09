/**
 * Login formasidagi telefon maydoni uchun: kiritilgan matndan `+998` va
 * 9 raqamli milliy qismni ajratib, `+998901234567` ko'rinishida qaytaradi.
 *
 * Maydonda `+998 ` oldindan turadi. Ilgari kod `998` ni faqat bir marta
 * olib tashlardi. Foydalanuvchi ustiga to'liq raqamni (`+998900000000`)
 * yozsa yoki joylasa, `998` ikki marta tushardi. Natijada raqam
 * `+998 99 890 00 00` bo'lib qolar va forma uni rad etardi.
 *
 * Milliy qism 9 raqamdan oshmaydi. Ilgari ortiqcha raqam ekranda ko'rinmasa
 * ham holatda qolardi, va to'g'ri ko'ringan raqam baribir xato deb chiqardi.
 */
export const normalizeUzPhoneInput = (raw: string): string => {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("998")) digits = digits.slice(3);
  // Mamlakat kodi qayta yozilgan: milliy qism 9 raqamdan uzun va 998 bilan
  // boshlanadi. 9 raqamli `998…` (masalan 99 812 34 56) tegilmaydi.
  while (digits.length > 9 && digits.startsWith("998")) {
    digits = digits.slice(3);
  }
  return "+998" + digits.slice(0, 9);
};
