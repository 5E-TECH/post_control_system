import { describe, expect, it } from "vitest";
import type { TFunction } from "i18next";
import { badgeText, bottomSlots } from "./navSlots";

const t = ((key: string) => key) as unknown as TFunction;

describe("telefon pastki menyusi", () => {
  it("skaner ishlatadigan rollarda markazda skaner, oxirida «Menyu»", () => {
    for (const role of ["superadmin", "admin", "registrator", "courier"] as const) {
      const kinds = bottomSlots(role, t).map((slot) => slot.kind);
      expect(kinds).toHaveLength(5);
      expect(kinds[2]).toBe("scan");
      expect(kinds[4]).toBe("menu");
    }
  });

  it("market, logist, operator va investorda skaner yo'q", () => {
    for (const role of ["market", "logist", "operator", "investor"] as const) {
      const kinds = bottomSlots(role, t).map((slot) => slot.kind);
      expect(kinds).not.toContain("scan");
      expect(kinds[kinds.length - 1]).toBe("menu");
    }
  });

  it("kuryer bo'limlari kuryer menyusidagi manzillar bilan bir xil", () => {
    const paths = bottomSlots("courier", t)
      .filter((slot) => slot.kind === "link")
      .map((slot) => (slot.kind === "link" ? slot.to : ""));
    expect(paths).toEqual(["/", "/courier-orders/orders", "/courier-bulk"]);
  });

  it("son belgisi 99 dan oshsa «99+»", () => {
    expect(badgeText(7)).toBe("7");
    expect(badgeText(99)).toBe("99");
    expect(badgeText(140)).toBe("99+");
  });
});
