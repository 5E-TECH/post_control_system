import { describe, expect, it } from "vitest";
import {
  checkMapping,
  groupRemoteDistricts,
  sameRegion,
} from "./elchiMappingCheck";

/**
 * Staging (2026-12-11): «Baxt shahri» (Sirdaryo, 1724414) Elchi'ning
 * «Sirdaryo» tumaniga (1724231) jimgina moslangan — posilka boshqa tumanga
 * ketardi. Oyna endi farqni ko'rsatadi va tasdiq so'raydi.
 */
const BAXT = {
  name: "Baxt shahri",
  sato_code: "1724414",
  region_name: "Sirdaryo viloyati",
  region_sato_code: "1724",
};

const remote = (over: Record<string, unknown>) => ({
  id: "1",
  name: "X",
  region_id: "9",
  sato_code: null as string | null,
  region_name: "Sirdaryo viloyati",
  region_sato_code: "1724",
  ...over,
});

describe("checkMapping", () => {
  it("Baxt shahri → Elchi «Sirdaryo» (1724231): SOATO farqi, tasdiq kerak", () => {
    const res = checkMapping(
      BAXT,
      remote({ id: "231", name: "Sirdaryo", sato_code: "1724231" }),
    );
    expect(res.sato).toBe("different");
    expect(res.region).toBe("same");
    expect(res.needsConfirm).toBe(true);
    expect(res.problems.join(" ")).toContain("1724414");
    expect(res.problems.join(" ")).toContain("1724231");
  });

  it("boshqa viloyat tumani — tasdiq kerak", () => {
    const res = checkMapping(
      BAXT,
      remote({
        id: "482",
        name: "Chilonzor",
        sato_code: null,
        region_id: "17",
        region_name: "Toshkent shahri",
        region_sato_code: "1726",
      }),
    );
    expect(res.region).toBe("different");
    expect(res.sato).toBe("unknown");
    expect(res.needsConfirm).toBe(true);
  });

  it("SOATO va viloyat mos — tasdiqsiz", () => {
    const res = checkMapping(
      BAXT,
      remote({ id: "414", name: "Baxt", sato_code: "1724414" }),
    );
    expect(res).toEqual({
      sato: "same",
      region: "same",
      needsConfirm: false,
      problems: [],
    });
  });

  it("Elchi'da o'rinbosar kod (REG-..) — SOATO noma'lum, bloklamaydi", () => {
    const res = checkMapping(
      { name: "Asaka", sato_code: "1703224" },
      remote({
        sato_code: "REG-03-DIS-02",
        region_name: null,
        region_sato_code: "REG-03",
      }),
    );
    expect(res.sato).toBe("unknown");
    expect(res.region).toBe("unknown");
    expect(res.needsConfirm).toBe(false);
  });
});

describe("sameRegion", () => {
  it("viloyat SOATO'si bo'lmasa tuman SOATO'sining boshidan aniqlanadi", () => {
    expect(
      sameRegion(
        { name: "Baxt shahri", sato_code: "1724414" },
        remote({ sato_code: "1724231", region_sato_code: null, region_name: null }),
      ),
    ).toBe(true);
  });

  it("kodsiz: nom bo'yicha, lekin Toshkent shahri ≠ Toshkent viloyati", () => {
    expect(
      sameRegion(
        { name: "A", region_name: "Toshkent viloyati" },
        remote({ region_sato_code: null, region_name: "Toshkent shahri" }),
      ),
    ).toBe(false);
    expect(
      sameRegion(
        { name: "A", region_name: "Sirdaryo viloyati" },
        remote({ region_sato_code: null, region_name: "Sirdaryo" }),
      ),
    ).toBe(true);
  });
});

describe("groupRemoteDistricts", () => {
  it("bizdagi tuman viloyati birinchi, SOATO'si mos tuman guruh boshida", () => {
    const groups = groupRemoteDistricts(BAXT, [
      remote({
        id: "482",
        name: "Chilonzor",
        region_id: "17",
        region_name: "Toshkent shahri",
        region_sato_code: "1726",
      }),
      remote({ id: "231", name: "Sirdaryo", sato_code: "1724231" }),
      remote({ id: "414", name: "Baxt", sato_code: "1724414" }),
      remote({
        id: "100",
        name: "Andijon",
        region_id: "3",
        region_name: "Andijon viloyati",
        region_sato_code: "1703",
      }),
    ]);

    expect(groups.map((g) => g.title)).toEqual([
      "Sirdaryo viloyati",
      "Andijon viloyati",
      "Toshkent shahri",
    ]);
    expect(groups[0].isOurRegion).toBe(true);
    expect(groups[0].items.map((d) => d.id)).toEqual(["414", "231"]);
    expect(groups[0].items[0].satoMatch).toBe(true);
  });
});
