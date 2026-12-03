import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * EKRANDA KALIT NOMI CHIQMASIN — redizayn auditida topilgan joylar.
 *
 * ⚠️ i18next yetishmagan kalit uchun KALIT NOMINI qaytaradi, shuning uchun
 * `t("kalit") || "zaxira"` hech qachon zaxiraga tushmaydi — ekranda
 * `umumiyBalans`, `start - end`, `Qoshimcha raqam` kabi xom matn turardi.
 * Bundan tashqari `fallbackNS` (dashboard va boshqalar) tufayli `users`
 * sahifasidagi `t("title")` «Bugungi statistika» ni ko'rsatardi.
 *
 * Har bir yozuv: kod qaysi namespace'dan qaysi kalitni so'raydi.
 */
const LOCALES_DIR = join(process.cwd(), "public", "locales");
const languages = readdirSync(LOCALES_DIR).filter((d) => !d.startsWith("."));

const read = (lng: string, ns: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(LOCALES_DIR, lng, `${ns}.json`), "utf8"));

const USED: Array<[ns: string, keys: string[], where: string]> = [
  ["dashboard", ["marketsCount", "couriersCount"], "SalesChart sarlavha osti"],
  ["dashboard", ["noData"], "EmptyPage"],
  [
    "payment",
    ["umumiyBalans", "investorgaTolash", "noHistory", "history"],
    "Kassa (CashCard, mainDetail, paymentHistory, payments)",
  ],
  ["users", ["title"], "Foydalanuvchilar sahifasi sarlavhasi"],
  ["orderList", ["start", "end"], "Kuryer buyurtmalari sana tugmasi"],
  ["createOrder", ["extraPhone"], "Buyurtma — mijoz ma'lumotlari"],
  ["mails", ["returnRequests"], "Pochtalar — «Qaytarish» tabi"],
  ["regions", ["removeLogist"], "Logist biriktirish — olib tashlash"],
];

describe("i18n — auditdagi xom kalitlar endi tarjimada bor", () => {
  it.each(USED)("%s: %j (%s)", (ns, keys) => {
    for (const lng of languages) {
      const data = read(lng, ns);
      for (const key of keys) {
        expect(
          typeof data[key] === "string" && (data[key] as string).trim(),
          `${lng}/${ns}.json → ${key}`,
        ).toBeTruthy();
      }
    }
  });

  it("users sahifasidagi har bir rol yorlig'i users.json da bor", () => {
    // Rol filtri va jadvaldagi rol nishoni `t(role)` bilan chiqadi.
    const src = readFileSync(
      join(process.cwd(), "src", "pages", "users", "index.tsx"),
      "utf8",
    );
    const block = src.match(/const roles = \[([\s\S]*?)\];/)?.[1] ?? "";
    const roles = [...block.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
    expect(roles).toEqual(
      expect.arrayContaining(["superadmin", "logist", "operator"]),
    );
    for (const lng of languages) {
      const data = read(lng, "users");
      for (const role of roles) {
        expect(data[role], `${lng}/users.json → ${role}`).toBeTruthy();
      }
    }
  });

  it("dashboard sanoq matnlari `n` ni ishlatadi (plural kalit talab qilmaydi)", () => {
    for (const lng of languages) {
      const data = read(lng, "dashboard");
      expect(data.marketsCount).toContain("{{n}}");
      expect(data.couriersCount).toContain("{{n}}");
    }
  });

  it("courierBulk.orders_total o'zbekchada inglizcha so'zsiz", () => {
    expect(read("uz", "courierBulk").orders_total).not.toMatch(/WAITING/);
  });
});
