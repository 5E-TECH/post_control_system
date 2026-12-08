/// <reference types="jest" />
import {
  buildSoatoReport,
  isRealSoato,
  normalizePlaceName,
} from './elchi-soato-check';

/**
 * SOATO hisobotining sof mantiqi — baza va tarmoqsiz.
 * Har bir test bitta turdagi nomuvofiqlikni qulflaydi.
 */
const RIZO_REGIONS = [
  { id: 'r-and', name: 'Andijon viloyati', sato_code: '1703' },
  { id: 'r-tash', name: 'Toshkent shahri', sato_code: '1726' },
];
const ELCHI_REGIONS = [
  { id: '3', name: 'Andijon', sato_code: '1703' },
  { id: '17', name: 'Toshkent shahri', sato_code: '1726' },
];

function base() {
  return {
    rizoRegions: RIZO_REGIONS,
    elchiRegions: ELCHI_REGIONS,
    rizoDistricts: [
      {
        id: 'd-1',
        name: 'Chilonzor tumani',
        sato_code: '1726269',
        region_id: 'r-tash',
      },
      {
        id: 'd-2',
        name: 'Asaka tumani',
        sato_code: '1703209',
        region_id: 'r-and',
      },
    ],
    elchiDistricts: [
      { id: '482', name: 'Chilonzor', region_id: '17', sato_code: '1726269' },
      { id: '30', name: 'Asaka', region_id: '3', sato_code: '1703209' },
    ],
    mapRows: [] as Array<{
      district_id: string;
      elchi_district_id: string | null;
      sato_code: string | null;
      matched_automatically: boolean;
      is_enabled: boolean;
    }>,
  };
}

describe('buildSoatoReport', () => {
  it("hammasi mos -> ok, muammo yo'q", () => {
    const r = buildSoatoReport(base());

    expect(r.ok).toBe(true);
    expect(r.problems).toBe(0);
    expect(r.totals.matched_districts).toBe(2);
    // "tumani" qo'shimchasi farq hisoblanmaydi.
    expect(r.districts.name_differs).toHaveLength(0);
  });

  it("viloyat kodi Elchi'da yo'q yoki bizda kodsiz -> muammo", () => {
    const input = base();
    input.rizoRegions = [
      { id: 'r-and', name: 'Andijon viloyati', sato_code: '1703' },
      { id: 'r-tash', name: 'Toshkent shahri', sato_code: '1726' },
      { id: 'r-x', name: 'Xorazm viloyati', sato_code: '1733' },
      { id: 'r-y', name: 'Kodsiz', sato_code: null as unknown as string },
    ];

    const r = buildSoatoReport(input);

    expect(r.regions.not_in_elchi).toEqual([
      expect.objectContaining({ id: 'r-x', sato_code: '1733' }),
    ]);
    expect(r.regions.missing_code).toEqual([
      expect.objectContaining({ id: 'r-y' }),
    ]);
    expect(r.ok).toBe(false);
  });

  it("tuman kodi Elchi'da yo'q -> not_in_elchi", () => {
    const input = base();
    input.elchiDistricts = [input.elchiDistricts[0]];

    const r = buildSoatoReport(input);

    expect(r.districts.not_in_elchi).toEqual([
      expect.objectContaining({ id: 'd-2', sato_code: '1703209' }),
    ]);
    expect(r.problems).toBe(1);
  });

  it("tuman kodi o'z viloyati kodi bilan boshlanmaydi -> wrong_prefix", () => {
    const input = base();
    // Andijon tumani, lekin kod Toshkentniki.
    input.rizoDistricts[1] = {
      id: 'd-2',
      name: 'Asaka tumani',
      sato_code: '1726209',
      region_id: 'r-and',
    };
    input.elchiDistricts.push({
      id: '99',
      name: 'Asaka',
      region_id: '17',
      sato_code: '1726209',
    });

    const r = buildSoatoReport(input);

    expect(r.districts.wrong_prefix).toEqual([
      expect.objectContaining({ id: 'd-2', region_sato: '1703' }),
    ]);
    // Elchi uni Toshkentda biladi, biz Andijonda -> viloyat nomuvofiqligi ham.
    expect(r.districts.region_mismatch).toEqual([
      expect.objectContaining({ id: 'd-2' }),
    ]);
  });

  it('kod bir xil, Elchi BOSHQA viloyatda biladi -> region_mismatch', () => {
    const input = base();
    input.elchiDistricts[0] = { ...input.elchiDistricts[0], region_id: '3' };

    const r = buildSoatoReport(input);

    expect(r.districts.region_mismatch).toEqual([
      expect.objectContaining({ id: 'd-1', sato_code: '1726269' }),
    ]);
    expect(r.totals.matched_districts).toBe(1);
  });

  it("Elchi viloyat kodi o'rinbosar bo'lsa region_mismatch BERILMAYDI", () => {
    const input = base();
    input.elchiRegions = [
      { id: '3', name: 'Andijon', sato_code: 'REG-03' },
      { id: '17', name: 'Toshkent', sato_code: 'REG-17' },
    ];

    const r = buildSoatoReport(input);

    expect(r.districts.region_mismatch).toHaveLength(0);
    // Lekin viloyat kodlari mos emasligi o'zi ko'rinadi.
    expect(r.regions.not_in_elchi).toHaveLength(2);
  });

  it("Elchi'da takroriy kod va Rizo'da takroriy kod ko'rsatiladi", () => {
    const input = base();
    input.elchiDistricts.push({
      id: '483',
      name: 'Chilonzor-2',
      region_id: '17',
      sato_code: '1726269',
    });
    input.rizoDistricts.push({
      id: 'd-3',
      name: 'Asaka (eski)',
      sato_code: '1703209',
      region_id: 'r-and',
    });

    const r = buildSoatoReport(input);

    expect(r.districts.elchi_duplicates).toEqual([
      expect.objectContaining({
        sato_code: '1726269',
        candidates: [
          { elchi_id: '482', name: 'Chilonzor' },
          { elchi_id: '483', name: 'Chilonzor-2' },
        ],
      }),
    ]);
    expect(r.districts.rizo_duplicates).toEqual([
      { sato_code: '1703209', names: ['Asaka tumani', 'Asaka (eski)'] },
    ]);
  });

  it("moslama boshqa kodli Elchi tumaniga ishora qilsa -> code_mismatch (qo'lda ham)", () => {
    const input = base();
    input.mapRows = [
      {
        district_id: 'd-1',
        elchi_district_id: '30', // Asaka — boshqa joy
        sato_code: null,
        matched_automatically: false,
        is_enabled: true,
      },
    ];

    const r = buildSoatoReport(input);

    expect(r.mapping.code_mismatch).toEqual([
      expect.objectContaining({
        district_id: 'd-1',
        rizo_sato: '1726269',
        elchi_sato: '1703209',
        manual: true,
        is_enabled: true,
      }),
    ]);
  });

  it("moslama Elchi ro'yxatida yo'q tumanga ishora qilsa -> remote_missing", () => {
    const input = base();
    input.mapRows = [
      {
        district_id: 'd-1',
        elchi_district_id: '9999',
        sato_code: '1726269',
        matched_automatically: true,
        is_enabled: false,
      },
    ];

    const r = buildSoatoReport(input);

    expect(r.mapping.remote_missing).toEqual([
      expect.objectContaining({
        district_id: 'd-1',
        elchi_district_id: '9999',
      }),
    ]);
  });

  it("nom farqi va Elchi'dagi ortiqcha kodlar — faqat ma'lumot, muammo emas", () => {
    const input = base();
    input.elchiDistricts[1] = { ...input.elchiDistricts[1], name: 'Assake' };
    input.elchiDistricts.push({
      id: '700',
      name: 'Ortiqcha',
      region_id: '17',
      sato_code: '1726299',
    });

    const r = buildSoatoReport(input);

    expect(r.districts.name_differs).toHaveLength(1);
    expect(r.districts.elchi_only).toEqual([
      expect.objectContaining({ elchi_id: '700', sato_code: '1726299' }),
    ]);
    expect(r.ok).toBe(true);
  });
});

describe('SOATO yordamchilari', () => {
  it('isRealSoato faqat raqamli kodni qabul qiladi', () => {
    expect(isRealSoato('1726269')).toBe(true);
    expect(isRealSoato(' 1703 ')).toBe(true);
    expect(isRealSoato('REG-03-DIS-02')).toBe(false);
    expect(isRealSoato('')).toBe(false);
    expect(isRealSoato(null)).toBe(false);
  });

  it("normalizePlaceName qo'shimcha va x/h farqini olib tashlaydi", () => {
    expect(normalizePlaceName('Xonqa tumani')).toBe(
      normalizePlaceName('Honqa'),
    );
    expect(normalizePlaceName("Qo'qon shahri")).toBe(
      normalizePlaceName('Qoqon'),
    );
  });
});
