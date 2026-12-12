import { describe, expect, it } from "vitest";
import { canEditOrderContents } from "./orderEdit";

describe("canEditOrderContents", () => {
  it("yangi buyurtma — kuryerdan boshqa hamma", () => {
    for (const role of ["superadmin", "admin", "registrator", "market", "operator"]) {
      expect(canEditOrderContents({ status: "new", role })).toBe(true);
    }
    expect(canEditOrderContents({ status: "new", role: "courier" })).toBe(false);
  });

  it("omborda turgan (qabul qilingan) — faqat xodimlar", () => {
    for (const role of ["superadmin", "admin", "registrator"]) {
      expect(canEditOrderContents({ status: "received", role })).toBe(true);
    }
    for (const role of ["market", "operator", "courier"]) {
      expect(canEditOrderContents({ status: "received", role })).toBe(false);
    }
  });

  it("yo'ldagi va yakunlangan buyurtma — hech kim", () => {
    for (const status of ["on the road", "waiting", "sold", "cancelled", "paid"]) {
      expect(canEditOrderContents({ status, role: "superadmin" })).toBe(false);
    }
  });

  it("Elchi boshqaruvida — yopiq", () => {
    expect(
      canEditOrderContents({ status: "received", role: "admin", elchiLocked: true }),
    ).toBe(false);
  });

  it("rol yoki holat noma'lum — yopiq", () => {
    expect(canEditOrderContents({ status: "new", role: null })).toBe(false);
    expect(canEditOrderContents({ status: undefined, role: "admin" })).toBe(false);
  });
});
