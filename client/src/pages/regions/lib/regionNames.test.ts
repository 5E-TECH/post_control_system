import { describe, expect, it } from "vitest";
import uzTopology from "@highcharts/map-collection/countries/uz/uz-all.topo.json";
import { HC_KEY_UZ_LABEL, shortRegionName } from "./regionNames";

/**
 * Viloyat nomlari: SATO paneli va Tumanlar sahifasidagi qisqartirish hamda
 * Viloyatlar xaritasining o'zbekcha yorliqlari.
 */
describe("shortRegionName", () => {
  it("Toshkent shahri va Toshkent viloyati qisqartirilganda ham farqlanadi", () => {
    // Avval ikkalasi ham `split(" ")[0]` bilan «Toshkent» bo'lardi.
    const city = shortRegionName("Toshkent shahri", 12);
    const region = shortRegionName("Toshkent viloyati", 12);
    expect(city).toBe("Toshkent sh.");
    expect(region).toBe("Toshkent vil.");
    expect(city).not.toBe(region);
  });

  it("chegaradan qisqa nom o'zgarmaydi", () => {
    expect(shortRegionName("Toshkent shahri", 15)).toBe("Toshkent shahri");
    expect(shortRegionName("Navoiy", 12)).toBe("Navoiy");
  });

  it("respublika ham qisqartiriladi, turi noma'lum nom esa o'zgarmaydi", () => {
    expect(shortRegionName("Qoraqalpog'iston Respublikasi", 15)).toBe(
      "Qoraqalpog'iston Resp.",
    );
    expect(shortRegionName("Juda uzun nomli joy", 5)).toBe(
      "Juda uzun nomli joy",
    );
  });
});

describe("HC_KEY_UZ_LABEL — xarita yorliqlari", () => {
  type Topo = {
    objects: Record<
      string,
      { geometries: Array<{ properties: Record<string, string> }> }
    >;
  };
  const geometries = Object.values((uzTopology as unknown as Topo).objects)[0]
    .geometries;

  it("topologiyadagi HAR bir viloyat uchun o'zbekcha yorliq bor", () => {
    const keys = geometries.map((g) => g.properties["hc-key"]).sort();
    expect(keys.length).toBe(14);
    expect(Object.keys(HC_KEY_UZ_LABEL).sort()).toEqual(keys);
  });

  it("yorliq topologiyaning inglizcha nomi emas", () => {
    // Masalan «Samarkand», «Ferghana», «Karakalpakstan», «Bukhoro».
    for (const g of geometries) {
      const key = g.properties["hc-key"];
      const english = g.properties.name;
      if (english === "Andijon" || english === "Namangan" || english === "Sirdaryo") {
        continue; // bu uchtasining inglizcha nomi o'zbekcha bilan bir xil
      }
      expect(HC_KEY_UZ_LABEL[key], key).not.toBe(english);
    }
  });

  it("ikki Toshkent ham farqli yorliqqa ega", () => {
    expect(HC_KEY_UZ_LABEL["uz-tk"]).not.toBe(HC_KEY_UZ_LABEL["uz-ta"]);
  });
});
