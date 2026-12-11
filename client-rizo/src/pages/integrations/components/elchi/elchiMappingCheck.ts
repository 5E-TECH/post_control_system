import type { ElchiRemoteDistrict } from "../../../../shared/api/hooks/useElchiConfig";

/**
 * QO'LDA MOSLASH TEKSHIRUVI — tanlangan Elchi tumani bizdagi tumanga mosmi.
 *
 * ⚠️ NEGA KERAK BO'LDI (2026-12-11, staging). Moslash oynasi Elchi'ning
 * hamma tumanini viloyatsiz aralash ko'rsatardi va kodi yoki viloyati boshqa
 * tuman tanlansa indamasdi: «Baxt shahri» (Sirdaryo, 1724414) Elchi'ning
 * «Sirdaryo» tumaniga (1724231) moslangan — posilka boshqa tumanga ketardi.
 *
 * Tekshiruv BLOKLAMAYDI: qo'lda moslash aynan SOATO mos kelmagan holat uchun
 * bor (Elchi'da kod yo'q yoki o'rinbosar). Farq bo'lsa operator buni ko'rib,
 * ataylab tasdiqlaydi.
 */

/** Bizdagi (moslanayotgan) tuman. */
export interface OurDistrictRef {
  name: string;
  sato_code?: string | null;
  region_name?: string | null;
  region_sato_code?: string | null;
}

export type MatchState = "same" | "different" | "unknown";

export interface MappingCheck {
  sato: MatchState;
  region: MatchState;
  /** SOATO yoki viloyat ANIQ boshqacha — saqlashdan oldin tasdiq so'raladi. */
  needsConfirm: boolean;
  /** Operatorga ko'rsatiladigan farqlar (bo'sh — farq topilmadi). */
  problems: string[];
}

const code = (v: unknown) => String(v ?? "").trim();

/** Server bilan bir xil: faqat raqamli kod haqiqiy SOATO (`REG-03` emas). */
export const isRealSoato = (v: unknown) => /^\d+$/.test(code(v));

/** Viloyat SOATO'si — O'zbekistonda 4 xonali (masalan Sirdaryo 1724). */
const REGION_SOATO_LEN = 4;

/**
 * Viloyat kaliti: avval viloyatning o'z SOATO'si, bo'lmasa tuman SOATO'sining
 * boshi (tuman kodi viloyat kodi bilan boshlanadi: 1724414 → 1724).
 */
const regionKey = (
  regionSato: string | null | undefined,
  districtSato: string | null | undefined,
): string | null => {
  if (isRealSoato(regionSato)) return code(regionSato);
  const d = code(districtSato);
  if (isRealSoato(d) && d.length > REGION_SOATO_LEN) {
    return d.slice(0, REGION_SOATO_LEN);
  }
  return null;
};

/**
 * Nomni solishtirish uchun: «viloyati»/«respublikasi» va apostrof
 * variantlari tushadi. «shahri» ATAYLAB qoladi — aks holda «Toshkent shahri»
 * va «Toshkent viloyati» bir xil bo'lib qolardi.
 */
export const normalizeRegionName = (name: unknown) =>
  String(name ?? "")
    .toLowerCase()
    .replace(/[ʻʼ'`‘’]/g, "")
    .replace(/\b(viloyati|viloyat|respublikasi|respublika)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Elchi tumani bizdagi tuman viloyatidami (`null` — aniqlab bo'lmadi). */
export const sameRegion = (
  ours: OurDistrictRef,
  remote: ElchiRemoteDistrict,
): boolean | null => {
  const a = regionKey(ours.region_sato_code, ours.sato_code);
  const b = regionKey(remote.region_sato_code, remote.sato_code);
  if (a && b) return a === b;
  const an = normalizeRegionName(ours.region_name);
  const bn = normalizeRegionName(remote.region_name);
  if (an && bn) return an === bn;
  return null;
};

export const checkMapping = (
  ours: OurDistrictRef,
  remote: ElchiRemoteDistrict,
): MappingCheck => {
  const problems: string[] = [];

  let sato: MatchState = "unknown";
  if (isRealSoato(ours.sato_code) && isRealSoato(remote.sato_code)) {
    sato = code(ours.sato_code) === code(remote.sato_code) ? "same" : "different";
  }
  if (sato === "different") {
    problems.push(
      `SOATO boshqacha: bizda ${code(ours.sato_code)}, Elchi'da ${code(remote.sato_code)}`,
    );
  }

  const same = sameRegion(ours, remote);
  const region: MatchState = same == null ? "unknown" : same ? "same" : "different";
  if (region === "different") {
    problems.push(
      `Viloyat boshqacha: bizda ${ours.region_name || "?"}, Elchi'da ${
        remote.region_name || "?"
      }`,
    );
  }

  return {
    sato,
    region,
    needsConfirm: sato === "different" || region === "different",
    problems,
  };
};

export interface RemoteDistrictGroup {
  key: string;
  /** Guruh sarlavhasi — Elchi viloyati nomi. */
  title: string;
  /** Bizdagi tuman viloyati — ro'yxatda birinchi turadi. */
  isOurRegion: boolean;
  items: Array<ElchiRemoteDistrict & { satoMatch: boolean }>;
}

/**
 * Elchi tumanlarini VILOYAT bo'yicha guruhlaydi. Bizdagi tuman viloyati
 * birinchi, uning ichida SOATO'si aynan mos tuman birinchi; qolgan
 * viloyatlar nomi bo'yicha.
 */
export const groupRemoteDistricts = (
  ours: OurDistrictRef | null,
  remote: ElchiRemoteDistrict[],
): RemoteDistrictGroup[] => {
  const groups = new Map<string, RemoteDistrictGroup>();
  for (const d of remote) {
    const key = String(d.region_id ?? "");
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        title: d.region_name || (key ? `Viloyat #${key}` : "Viloyati noma'lum"),
        isOurRegion: !!ours && sameRegion(ours, d) === true,
        items: [],
      };
      groups.set(key, g);
    }
    g.items.push({
      ...d,
      satoMatch:
        !!ours &&
        isRealSoato(ours.sato_code) &&
        code(ours.sato_code) === code(d.sato_code),
    });
  }

  const byName = (a: string, b: string) => a.localeCompare(b, "uz");
  const list = [...groups.values()];
  for (const g of list) {
    g.items.sort(
      (a, b) => Number(b.satoMatch) - Number(a.satoMatch) || byName(a.name, b.name),
    );
  }
  return list.sort(
    (a, b) =>
      Number(b.isOurRegion) - Number(a.isOurRegion) || byName(a.title, b.title),
  );
};
