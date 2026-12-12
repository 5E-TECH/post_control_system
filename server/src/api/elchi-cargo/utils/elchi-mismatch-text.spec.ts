/// <reference types="jest" />
import { mentionsElchiShipment } from './elchi-mismatch-text';

describe('mentionsElchiShipment', () => {
  it('posilka raqami matnda bor -> true', () => {
    expect(
      mentionsElchiShipment('qolgan qism (Elchi #602, «cancelled») bor', '602'),
    ).toBe(true);
    expect(mentionsElchiShipment('Elchi #602 | boshqa', 602)).toBe(true);
  });

  it('boshqa raqamning boshi mos kelmaydi (#60 ≠ #602)', () => {
    expect(mentionsElchiShipment('Elchi #602 bor', '60')).toBe(false);
  });

  it('bo‘sh qiymatlar -> false', () => {
    expect(mentionsElchiShipment(null, '602')).toBe(false);
    expect(mentionsElchiShipment('Elchi #602', '')).toBe(false);
    expect(mentionsElchiShipment('Elchi #602', null)).toBe(false);
  });
});
