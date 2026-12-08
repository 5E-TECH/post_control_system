import { describe, expect, it } from "vitest";
import {
  buildUpdatePayload,
  canRestart,
  errorText,
  ERROR_TEXT,
  isTransitional,
  statusLook,
} from "./telegramBotStatus";

describe("buildUpdatePayload — bo'sh token eski tokenni saqlaydi", () => {
  it("bo'sh yoki faqat probel token yuborilmaydi", () => {
    expect(buildUpdatePayload({ is_enabled: true }, { token: "" })).toBeNull();
    expect(buildUpdatePayload({ is_enabled: true }, { token: "   " })).toBeNull();
    expect(buildUpdatePayload({ is_enabled: true }, { token: null })).toBeNull();
  });

  it("token chetidagi probellar olib tashlanadi", () => {
    expect(buildUpdatePayload({ is_enabled: true }, { token: "  123456:AAabc  " })).toEqual({
      token: "123456:AAabc",
    });
  });

  it("yoqish/o'chirish faqat o'zgarganda yuboriladi", () => {
    expect(buildUpdatePayload({ is_enabled: true }, { is_enabled: true })).toBeNull();
    expect(buildUpdatePayload({ is_enabled: true }, { is_enabled: false })).toEqual({ is_enabled: false });
    expect(buildUpdatePayload({ is_enabled: false }, { token: "1:x", is_enabled: true })).toEqual({
      token: "1:x",
      is_enabled: true,
    });
  });
});

describe("holat va xato matnlari", () => {
  it("har holatning o'zbekcha nomi bor, noma'lumi buzilmaydi", () => {
    expect(statusLook("running")).toEqual({ label: "Ishlayapti", tone: "success" });
    expect(statusLook("error").tone).toBe("error");
    expect(statusLook("env_disabled").label).toBe("Serverda o'chirilgan");
    expect(statusLook("weird")).toEqual({ label: "weird", tone: "default" });
  });

  it("xato turi → keyingi qadam; noma'lum tur — umumiy matn", () => {
    expect(errorText("token_rejected")).toMatch(/BotFather/);
    expect(errorText("conflict")).toMatch(/boshqa joyda/);
    expect(errorText("something_new")).toBe(ERROR_TEXT.unknown);
    expect(errorText(null)).toBeNull();
  });
});

describe("tugmalar va yangilash chastotasi", () => {
  const base = { status: "running" as const, is_enabled: true, token_set: true, bots_enabled_env: true, retry_at: null };

  it("qayta ishga tushirish faqat ma'noli holatda", () => {
    expect(canRestart(base)).toBe(true);
    expect(canRestart({ ...base, status: "error" })).toBe(true);
    expect(canRestart({ ...base, is_enabled: false })).toBe(false);
    expect(canRestart({ ...base, token_set: false })).toBe(false);
    expect(canRestart({ ...base, bots_enabled_env: false })).toBe(false);
    expect(canRestart({ ...base, status: "starting" })).toBe(false);
  });

  it("ishga tushish/to'xtash/qayta urinish paytida tez yangilanadi", () => {
    expect(isTransitional(base)).toBe(false);
    expect(isTransitional({ ...base, status: "starting" })).toBe(true);
    expect(isTransitional({ ...base, status: "stopping" })).toBe(true);
    expect(isTransitional({ ...base, status: "error", retry_at: Date.now() + 1000 })).toBe(true);
  });
});
