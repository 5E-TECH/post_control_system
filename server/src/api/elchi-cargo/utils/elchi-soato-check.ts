/**
 * SOATO SOLISHTIRUVI — Rizo va Elchi hudud kodlari bir xilmi.
 *
 * NEGA KERAK. Tuman moslash (`syncDistricts`) SOATO kodiga tayanadi: Rizo
 * tumanining kodi Elchi tumanining kodiga teng bo'lsa, ular bitta joy deb
 * bog'lanadi va posilka o'sha Elchi tumaniga yuboriladi. Ikki tomon kodlarni
 * bir manbadan (rasmiy SOATO), lekin ALOHIDA to'ldirgan. Shu bois farqlar
 * jimgina paydo bo'lishi mumkin:
 *   - kod bir tomonda bor, ikkinchisida yo'q (tuman moslanmaydi, pochta
 *     darvozada to'xtaydi);
 *   - bitta kod Elchi'da ikki marta (eski/o'chirilgan dublikat) — noto'g'ri
 *     Elchi tumaniga bog'lanib qolish xavfi;
 *   - kod bir xil, lekin viloyatlar boshqa (kod xato yozilgan) — posilka
 *     boshqa viloyatga ketadi;
 *   - Rizo'da tuman kodi o'zgartirilgan, moslama esa eski kodda qolgan.
 *
 * Bu funksiya FAQAT hisobot beradi, hech narsani o'zgartirmaydi. Bazaga ham,
 * tarmoqqa ham murojaat qilmaydi — kirish ma'lumotlarini chaqiruvchi beradi,
 * shuning uchun to'liq test qilinadi.
 */

export interface SoatoRizoRegion {
  id: string;
  name: string;
  sato_code: string | null;
}

export interface SoatoRizoDistrict {
  id: string;
  name: string;
  sato_code: string | null;
  region_id: string | null;
}

export interface SoatoElchiRegion {
  id: string;
  name: string;
  sato_code: string | null;
}

export interface SoatoElchiDistrict {
  id: string;
  name: string;
  region_id: string;
  sato_code: string | null;
}

export interface SoatoMapRow {
  district_id: string;
  elchi_district_id: string | null;
  sato_code: string | null;
  matched_automatically: boolean;
  is_enabled: boolean;
}

export interface ElchiSoatoReport {
  /** Bloklovchi muammo yo'q — farqlar faqat ma'lumot uchun (nom, ortiqcha). */
  ok: boolean;
  /** Bloklovchi muammolar soni (ok=false bo'lsa > 0). */
  problems: number;
  totals: {
    rizo_regions: number;
    elchi_regions: number;
    rizo_districts: number;
    elchi_districts: number;
    /** Kodi ikki tomonda bir xil va viloyati mos tumanlar. */
    matched_districts: number;
  };
  regions: {
    /** Rizo viloyatida SOATO yo'q. */
    missing_code: Array<{ id: string; name: string }>;
    /** Rizo viloyat kodi Elchi'da yo'q. */
    not_in_elchi: Array<{ id: string; name: string; sato_code: string }>;
    /** Kod bir xil, nom boshqacha (faqat ma'lumot). */
    name_differs: Array<{
      sato_code: string;
      rizo_name: string;
      elchi_name: string;
    }>;
    /** Elchi'da bor, Rizo'da yo'q kod (faqat ma'lumot). */
    elchi_only: Array<{ elchi_id: string; name: string; sato_code: string }>;
  };
  districts: {
    missing_code: Array<{ id: string; name: string; region_name: string }>;
    not_in_elchi: Array<{
      id: string;
      name: string;
      region_name: string;
      sato_code: string;
    }>;
    /** Rizo tuman kodi o'z viloyati kodi bilan boshlanmaydi — kod xato. */
    wrong_prefix: Array<{
      id: string;
      name: string;
      region_name: string;
      sato_code: string;
      region_sato: string;
    }>;
    /** Kod bir xil, lekin Elchi uni BOSHQA viloyatda deb biladi. */
    region_mismatch: Array<{
      id: string;
      name: string;
      sato_code: string;
      rizo_region: string;
      elchi_region: string;
    }>;
    /** Bitta kod Elchi'da bir necha tumanda (dublikat yoki o'chirilgani). */
    elchi_duplicates: Array<{
      sato_code: string;
      candidates: Array<{ elchi_id: string; name: string }>;
    }>;
    /** Bitta kod Rizo'da bir necha tumanda. */
    rizo_duplicates: Array<{ sato_code: string; names: string[] }>;
    /** Kod bir xil, nom boshqacha (faqat ma'lumot). */
    name_differs: Array<{
      id: string;
      sato_code: string;
      rizo_name: string;
      elchi_name: string;
    }>;
    /** Elchi'da bor, Rizo'da yo'q kod (faqat ma'lumot). */
    elchi_only: Array<{
      elchi_id: string;
      name: string;
      sato_code: string;
      elchi_region: string;
    }>;
  };
  mapping: {
    /**
     * Moslama Elchi tumaniga ishora qiladi, lekin o'sha tumanning kodi Rizo
     * tumani kodiga TENG EMAS — posilka boshqa joyga ketishi mumkin.
     */
    code_mismatch: Array<{
      district_id: string;
      name: string;
      rizo_sato: string | null;
      elchi_district_id: string;
      elchi_name: string;
      elchi_sato: string | null;
      is_enabled: boolean;
      manual: boolean;
    }>;
    /** Moslama ko'rsatgan Elchi tumani Elchi ro'yxatida umuman yo'q. */
    remote_missing: Array<{
      district_id: string;
      name: string;
      elchi_district_id: string;
      is_enabled: boolean;
    }>;
  };
}

const code = (raw: unknown): string =>
  typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : '';

/** Haqiqiy SOATO — faqat raqamlar (`REG-03-DIS-02` kabi o'rinbosar emas). */
export const isRealSoato = (value: unknown): boolean =>
  /^\d+$/.test(code(value));

/**
 * Hudud nomini solishtirish uchun normallashtiradi: qo'shimchalar
 * (`tumani`, `shahri`, `viloyati`, `respublikasi`), apostrof variantlari
 * va `x`/`h` farqi tushadi.
 */
export function normalizePlaceName(name: unknown): string {
  return (typeof name === 'string' ? name : '')
    .toLowerCase()
    .replace(/(tumani|tuman|shahri|shahar|viloyati|viloyat|respublikasi)/g, '')
    .replace(/x/g, 'h')
    .replace(/[^a-z0-9]/g, '');
}

export function buildSoatoReport(input: {
  rizoRegions: SoatoRizoRegion[];
  rizoDistricts: SoatoRizoDistrict[];
  elchiRegions: SoatoElchiRegion[];
  elchiDistricts: SoatoElchiDistrict[];
  mapRows: SoatoMapRow[];
}): ElchiSoatoReport {
  const { rizoRegions, rizoDistricts, elchiRegions, elchiDistricts, mapRows } =
    input;

  const report: ElchiSoatoReport = {
    ok: true,
    problems: 0,
    totals: {
      rizo_regions: rizoRegions.length,
      elchi_regions: elchiRegions.length,
      rizo_districts: rizoDistricts.length,
      elchi_districts: elchiDistricts.length,
      matched_districts: 0,
    },
    regions: {
      missing_code: [],
      not_in_elchi: [],
      name_differs: [],
      elchi_only: [],
    },
    districts: {
      missing_code: [],
      not_in_elchi: [],
      wrong_prefix: [],
      region_mismatch: [],
      elchi_duplicates: [],
      rizo_duplicates: [],
      name_differs: [],
      elchi_only: [],
    },
    mapping: { code_mismatch: [], remote_missing: [] },
  };

  // ---------- VILOYATLAR ----------
  const elchiRegionByCode = new Map<string, SoatoElchiRegion>();
  const elchiRegionById = new Map<string, SoatoElchiRegion>();
  for (const r of elchiRegions) {
    elchiRegionById.set(code(r.id), r);
    const c = code(r.sato_code);
    if (c && !elchiRegionByCode.has(c)) elchiRegionByCode.set(c, r);
  }

  const rizoRegionById = new Map<string, SoatoRizoRegion>();
  const rizoRegionCodes = new Set<string>();
  for (const r of rizoRegions) {
    rizoRegionById.set(code(r.id), r);
    const c = code(r.sato_code);
    if (!c) {
      report.regions.missing_code.push({ id: r.id, name: r.name });
      continue;
    }
    rizoRegionCodes.add(c);
    const remote = elchiRegionByCode.get(c);
    if (!remote) {
      report.regions.not_in_elchi.push({
        id: r.id,
        name: r.name,
        sato_code: c,
      });
    } else if (normalizePlaceName(remote.name) !== normalizePlaceName(r.name)) {
      report.regions.name_differs.push({
        sato_code: c,
        rizo_name: r.name,
        elchi_name: remote.name,
      });
    }
  }
  for (const [c, r] of elchiRegionByCode) {
    if (!rizoRegionCodes.has(c)) {
      report.regions.elchi_only.push({
        elchi_id: code(r.id),
        name: r.name,
        sato_code: c,
      });
    }
  }

  const elchiRegionLabel = (regionId: string): string => {
    const r = elchiRegionById.get(code(regionId));
    return r
      ? `${r.name}${code(r.sato_code) ? ` (${code(r.sato_code)})` : ''}`
      : `#${regionId}`;
  };

  // ---------- TUMANLAR ----------
  const elchiByCode = new Map<string, SoatoElchiDistrict[]>();
  const elchiById = new Map<string, SoatoElchiDistrict>();
  for (const d of elchiDistricts) {
    elchiById.set(code(d.id), d);
    const c = code(d.sato_code);
    if (!c) continue;
    const list = elchiByCode.get(c);
    if (list) list.push(d);
    else elchiByCode.set(c, [d]);
  }
  for (const [c, list] of elchiByCode) {
    if (list.length > 1) {
      report.districts.elchi_duplicates.push({
        sato_code: c,
        candidates: list.map((d) => ({ elchi_id: code(d.id), name: d.name })),
      });
    }
  }

  const rizoByCode = new Map<string, SoatoRizoDistrict[]>();
  for (const d of rizoDistricts) {
    const c = code(d.sato_code);
    const region = rizoRegionById.get(code(d.region_id));
    const regionName = region?.name ?? '-';
    if (!c) {
      report.districts.missing_code.push({
        id: d.id,
        name: d.name,
        region_name: regionName,
      });
      continue;
    }

    const sameCode = rizoByCode.get(c);
    if (sameCode) sameCode.push(d);
    else rizoByCode.set(c, [d]);

    // SOATO tuzilishi: tuman kodi viloyat kodi bilan boshlanadi
    // (1708 → 1708204). Boshlanmasa — kod yoki viloyat xato.
    const regionSato = code(region?.sato_code);
    if (regionSato && !c.startsWith(regionSato)) {
      report.districts.wrong_prefix.push({
        id: d.id,
        name: d.name,
        region_name: regionName,
        sato_code: c,
        region_sato: regionSato,
      });
    }

    const candidates = elchiByCode.get(c) ?? [];
    if (!candidates.length) {
      report.districts.not_in_elchi.push({
        id: d.id,
        name: d.name,
        region_name: regionName,
        sato_code: c,
      });
      continue;
    }

    // Viloyat mosligi: Elchi nomzodlaridan BIRORTASI bizdagi viloyat kodida
    // bo'lsa yetarli (dublikatlar alohida ro'yxatda).
    if (isRealSoato(regionSato)) {
      const consistent = candidates.some((cand) => {
        const remoteRegionSato = code(
          elchiRegionById.get(code(cand.region_id))?.sato_code,
        );
        // O'rinbosar (raqamsiz) kod — noma'lum deb olinadi; u viloyatlar
        // bo'limida (`regions.not_in_elchi`) baribir ko'rinadi.
        return (
          !isRealSoato(remoteRegionSato) || remoteRegionSato === regionSato
        );
      });
      if (!consistent) {
        report.districts.region_mismatch.push({
          id: d.id,
          name: d.name,
          sato_code: c,
          rizo_region: `${regionName} (${regionSato})`,
          elchi_region: elchiRegionLabel(candidates[0].region_id),
        });
        continue;
      }
    }

    report.totals.matched_districts += 1;
    const ourName = normalizePlaceName(d.name);
    if (!candidates.some((cand) => normalizePlaceName(cand.name) === ourName)) {
      report.districts.name_differs.push({
        id: d.id,
        sato_code: c,
        rizo_name: d.name,
        elchi_name: candidates[0].name,
      });
    }
  }

  for (const [c, list] of rizoByCode) {
    if (list.length > 1) {
      report.districts.rizo_duplicates.push({
        sato_code: c,
        names: list.map((d) => d.name),
      });
    }
  }
  for (const [c, list] of elchiByCode) {
    if (!rizoByCode.has(c)) {
      for (const d of list) {
        report.districts.elchi_only.push({
          elchi_id: code(d.id),
          name: d.name,
          sato_code: c,
          elchi_region: elchiRegionLabel(d.region_id),
        });
      }
    }
  }

  // ---------- MOSLAMALAR ----------
  const rizoDistrictById = new Map(rizoDistricts.map((d) => [code(d.id), d]));
  for (const row of mapRows) {
    const remoteId = code(row.elchi_district_id);
    if (!remoteId) continue;
    const ours = rizoDistrictById.get(code(row.district_id));
    const name = ours?.name ?? row.district_id;
    const remote = elchiById.get(remoteId);
    if (!remote) {
      report.mapping.remote_missing.push({
        district_id: row.district_id,
        name,
        elchi_district_id: remoteId,
        is_enabled: !!row.is_enabled,
      });
      continue;
    }
    const ourCode = code(ours?.sato_code);
    const remoteCode = code(remote.sato_code);
    // Ikkala tomonda kod bo'lsa va TENG bo'lmasa — noto'g'ri bog'lanish.
    // Qo'lda moslamada ham ko'rsatiladi: operator uni ataylab qilgan
    // bo'lishi mumkin, lekin ko'rinib turishi shart.
    if (ourCode && remoteCode && ourCode !== remoteCode) {
      report.mapping.code_mismatch.push({
        district_id: row.district_id,
        name,
        rizo_sato: ourCode,
        elchi_district_id: remoteId,
        elchi_name: remote.name,
        elchi_sato: remoteCode,
        is_enabled: !!row.is_enabled,
        manual: !row.matched_automatically,
      });
    }
  }

  report.problems =
    report.regions.missing_code.length +
    report.regions.not_in_elchi.length +
    report.districts.missing_code.length +
    report.districts.not_in_elchi.length +
    report.districts.wrong_prefix.length +
    report.districts.region_mismatch.length +
    report.districts.elchi_duplicates.length +
    report.districts.rizo_duplicates.length +
    report.mapping.code_mismatch.length +
    report.mapping.remote_missing.length;
  report.ok = report.problems === 0;

  return report;
}
