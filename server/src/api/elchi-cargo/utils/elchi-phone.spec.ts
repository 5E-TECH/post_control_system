/// <reference types="jest" />
import { elchiCustomerProblem, normalizeElchiPhone } from './elchi-phone';

/**
 * qop-3 — telefon Elchi bilan AYNAN bir xil qoida bilan tekshiriladi.
 * Holatlar Elchi-Backend `partner-dto-contract.spec.ts` (`customer.phone`)
 * dan olingan: o'sha raqamlarni Elchi qabul qiladi / 400 bilan rad etadi.
 */
describe('normalizeElchiPhone — Elchi qoidasi bilan bir xil', () => {
  it.each([
    ['998900000001'],
    ['900000001'],
    ['+998 90 000 00 01'],
    ['0900000001'],
    ['+998 (90) 000-00-01'],
    ['8 90 000 00 01'],
  ])('%p -> +998900000001', (phone) => {
    expect(normalizeElchiPhone(phone)).toBe('+998900000001');
  });

  it.each([
    ['not-a-phone'],
    ['12345'],
    ['+1 202 555 0100'],
    [''],
    ['90-123'],
    // 8 raqam to'ldirilmaydi, 13 raqam kesilmaydi.
    ['90000000'],
    ['9989000000011'],
  ])('%p -> null (Elchi 400 qaytaradi)', (phone) => {
    expect(normalizeElchiPhone(phone)).toBeNull();
  });

  it('son ko`rinishidagi telefon ham qabul qilinadi', () => {
    expect(normalizeElchiPhone(998900000001)).toBe('+998900000001');
    expect(normalizeElchiPhone(-1)).toBeNull();
    expect(normalizeElchiPhone(null)).toBeNull();
  });
});

describe('elchiCustomerProblem', () => {
  it('ism va to`g`ri telefon -> muammo yo`q', () => {
    expect(
      elchiCustomerProblem({ name: 'Ali', phone_number: '+998901234567' }),
    ).toBeNull();
  });

  it('ism bo`sh (faqat probel) -> muammo', () => {
    expect(
      elchiCustomerProblem({ name: '  ', phone_number: '+998901234567' }),
    ).toMatch(/ismi/);
  });

  it('buzuq telefon -> sababda raqamning o`zi ko`rinadi', () => {
    expect(
      elchiCustomerProblem({ name: 'Ali', phone_number: '90-123' }),
    ).toMatch(/noto'g'ri \(90-123\)/);
  });

  it('mijoz umuman yo`q -> muammo', () => {
    expect(elchiCustomerProblem(null)).toMatch(/ismi va telefoni/);
  });
});
