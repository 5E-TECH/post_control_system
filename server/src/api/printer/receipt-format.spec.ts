import { brandMarkFor } from 'src/config/brand';
import { rizoWordmarkMonoSvg } from './brand-marks';
import {
  formatReceiptDate,
  formatReceiptMoney,
  formatReceiptPhone,
  formatReceiptProducts,
} from './receipt-format';

const NBSP = '\u00A0';

describe('chek formatlash', () => {
  it("summa bo'shliq bilan guruhlanadi (vergul kasr deb o'qilmasin)", () => {
    expect(formatReceiptMoney(285000)).toBe(`285${NBSP}000${NBSP}so'm`);
    expect(formatReceiptMoney('12450000')).toBe(
      `12${NBSP}450${NBSP}000${NBSP}so'm`,
    );
    expect(formatReceiptMoney(900)).toBe(`900${NBSP}so'm`);
    expect(formatReceiptMoney(null)).toBe(`0${NBSP}so'm`);
    expect(formatReceiptMoney(1000.6)).toBe(`1${NBSP}001${NBSP}so'm`);
  });

  it("sana — Toshkent vaqti, dd.mm.yyyy (server UTC bo'lsa ham)", () => {
    // 2026-12-10 20:30 UTC = 2026-12-11 01:30 Toshkent
    expect(formatReceiptDate(String(Date.parse('2026-12-10T20:30:00Z')))).toBe(
      '11.12.2026',
    );
    // 2026-12-11 18:59 UTC = 23:59 Toshkent — hali o'sha kun
    expect(formatReceiptDate(Date.parse('2026-12-11T18:59:00Z'))).toBe(
      '11.12.2026',
    );
    expect(formatReceiptDate(Date.parse('2026-01-05T09:00:00Z'))).toBe(
      '05.01.2026',
    );
  });

  it('mahsulotlar: `Nomi ×2` — son model nomiga yopishmaydi', () => {
    expect(
      formatReceiptProducts([
        { quantity: 1, product: { name: 'Redmi Note 13 Pro 8/256' } },
        { quantity: 2, product: { name: "G'ilof" } },
        { product: null },
      ]),
    ).toBe(`Redmi Note 13 Pro 8/256${NBSP}×1, G'ilof${NBSP}×2, N/A${NBSP}×1`);
    expect(formatReceiptProducts(undefined)).toBe('');
  });

  it('telefon', () => {
    expect(formatReceiptPhone('998901234567')).toBe('+998 (90) 123-45-67');
    expect(formatReceiptPhone('+998 90 123 45 67')).toBe('+998 (90) 123-45-67');
    expect(formatReceiptPhone('12345')).toBe('12345');
    expect(formatReceiptPhone(null)).toBe('');
  });
});

describe('chek brend belgisi', () => {
  it('faqat `Rizo` nomi Rizo logosini oladi; qolgani — BeePost (sukut)', () => {
    expect(brandMarkFor('Rizo')).toBe('rizo');
    expect(brandMarkFor(' rizo ')).toBe('rizo');
    expect(brandMarkFor('BeePost')).toBe('beepost');
    expect(brandMarkFor('')).toBe('beepost');
  });

  it("Rizo tasmasi oq-qora: markalar qora, harflar oq, boshqa rang yo'q", () => {
    const svg = rizoWordmarkMonoSvg();
    expect(svg.startsWith('<svg')).toBe(true);
    const fills = new Set(svg.match(/fill="#[0-9a-f]+"/gi));
    expect([...fills].sort()).toEqual(['fill="#000"', 'fill="#fff"']);
  });
});
