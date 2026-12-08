/**
 * Viloyat nomlarini ko'rsatish yordamchilari.
 *
 * ⚠️ NEGA. SATO paneli (12 belgi) va Tumanlar sahifasi (15 belgi) uzun
 * nomni `name.split(" ")[0]` bilan kesardi — «Toshkent shahri» va
 * «Toshkent viloyati» ikkalasi ham «Toshkent» bo'lib, farqlab
 * bo'lmasdi. Endi birinchi so'z emas, oxirgi so'z (turi) QISQARTIRILADI.
 */

/** Viloyat turi so'zlarining qisqa shakli (katta-kichik harfga qaramaydi). */
const TYPE_ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\s+viloyati$/i, " vil."],
  [/\s+shahri$/i, " sh."],
  [/\s+respublikasi$/i, " Resp."],
];

/**
 * Nom `max` belgidan uzun bo'lsa, turini qisqartiradi:
 * «Toshkent viloyati» → «Toshkent vil.», «Toshkent shahri» → «Toshkent sh.».
 * Qisqartirib bo'lmasa — nom o'zgarmaydi (CSS `truncate` kesadi, to'liq
 * nom Tooltip'da).
 */
export function shortRegionName(name: string, max: number): string {
  const trimmed = (name ?? "").trim();
  if (trimmed.length <= max) return trimmed;
  for (const [re, short] of TYPE_ABBREVIATIONS) {
    if (re.test(trimmed)) return trimmed.replace(re, short);
  }
  return trimmed;
}

/**
 * Highcharts `uz-all` topologiyasi nomlari inglizcha (Natural Earth:
 * «Samarkand», «Ferghana», «Karakalpakstan»…). Xaritadagi yorliqlar shu
 * jadvaldan olinadi — `hc-key` bo'yicha, nomlar bo'yicha emas.
 */
export const HC_KEY_UZ_LABEL: Record<string, string> = {
  "uz-an": "Andijon",
  "uz-bu": "Buxoro",
  "uz-ji": "Jizzax",
  "uz-qa": "Qashqadaryo",
  "uz-nw": "Navoiy",
  "uz-ng": "Namangan",
  "uz-sa": "Samarqand",
  "uz-su": "Surxondaryo",
  "uz-si": "Sirdaryo",
  "uz-tk": "Toshkent sh.",
  "uz-ta": "Toshkent vil.",
  "uz-fa": "Farg'ona",
  "uz-kh": "Xorazm",
  "uz-qr": "Qoraqalpog'iston",
};
