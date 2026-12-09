import { describe, expect, it } from "vitest";
import { normalizeUzPhoneInput } from "./normalizeUzPhoneInput";

/**
 * Maydon har doim `+998 ` bilan boshlanadi. Shuning uchun `onChange` ga
 * kelgan qiymat «prefiks + foydalanuvchi yozgani» ko'rinishida bo'ladi.
 */
describe("normalizeUzPhoneInput", () => {
  it("prefiksdan keyin milliy qism yozilsa", () => {
    expect(normalizeUzPhoneInput("+998 900000000")).toBe("+998900000000");
    expect(normalizeUzPhoneInput("+998 90 123 45 67")).toBe("+998901234567");
  });

  it("prefiks ustiga to'liq raqam yozilsa yoki joylansa, 998 ikki marta tushmaydi", () => {
    expect(normalizeUzPhoneInput("+998 +998900000000")).toBe("+998900000000");
    expect(normalizeUzPhoneInput("+998 998900000000")).toBe("+998900000000");
    expect(normalizeUzPhoneInput("+998 +998 90 123 45 67")).toBe("+998901234567");
  });

  it("998 bilan boshlanadigan 9 raqamli milliy raqam saqlanadi", () => {
    expect(normalizeUzPhoneInput("+998 998123456")).toBe("+998998123456");
    expect(normalizeUzPhoneInput("+998 +998998123456")).toBe("+998998123456");
  });

  it("yozish jarayonidagi qisqa qiymatlar o'zgarmaydi", () => {
    expect(normalizeUzPhoneInput("+998 ")).toBe("+998");
    expect(normalizeUzPhoneInput("+998 9")).toBe("+9989");
    expect(normalizeUzPhoneInput("+998 99 8")).toBe("+998998");
  });

  it("10-raqam qo'shilmaydi", () => {
    expect(normalizeUzPhoneInput("+998 90 000 00 001")).toBe("+998900000000");
  });

  it("prefiks o'chirilib faqat milliy qism yozilsa", () => {
    expect(normalizeUzPhoneInput("900000000")).toBe("+998900000000");
  });
});
