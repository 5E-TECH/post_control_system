/// <reference types="jest" />
import { ELCHI_COMMENT_MAX, elchiComment } from './elchi-comment';

/**
 * Elchi `comment` ni `@MaxLength(1000)` bilan tekshiradi — uzun izoh
 * posilkani butunlay rad ettirardi (e2e topilmasi, 2026-12-11).
 */
describe('elchiComment', () => {
  it("bo'sh izoh yuborilmaydi", () => {
    expect(elchiComment(null)).toBeUndefined();
    expect(elchiComment(undefined)).toBeUndefined();
    expect(elchiComment('   ')).toBeUndefined();
  });

  it("chegaradagi izoh o'zgarmaydi (faqat chetdagi bo'shliq olinadi)", () => {
    const exact = 'a'.repeat(ELCHI_COMMENT_MAX);
    expect(elchiComment(`  ${exact}  `)).toBe(exact);
    expect(elchiComment('Eshik kodi 1234')).toBe('Eshik kodi 1234');
  });

  it('uzun izoh 1000 belgiga qisqartiriladi va «…» bilan tugaydi', () => {
    const out = elchiComment('b'.repeat(ELCHI_COMMENT_MAX + 500))!;
    expect(Array.from(out)).toHaveLength(ELCHI_COMMENT_MAX);
    expect(out.endsWith('…')).toBe(true);
  });

  it("emoji (UTF-16 juftligi) o'rtasidan bo'linmaydi", () => {
    const out = elchiComment('😀'.repeat(ELCHI_COMMENT_MAX + 10))!;
    const chars = Array.from(out);
    expect(chars).toHaveLength(ELCHI_COMMENT_MAX);
    // Yolg'iz surrogat qolmagan: har bir belgi to'liq emoji yoki «…».
    expect(chars.every((c) => c === '😀' || c === '…')).toBe(true);
    // Elchi JS uzunligi bo'yicha emas, belgi bo'yicha sanaydi — lekin
    // xavfsizlik uchun: kod nuqtalari soni chegaradan oshmaydi.
    expect(chars.length).toBeLessThanOrEqual(ELCHI_COMMENT_MAX);
  });
});
