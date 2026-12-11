import { afterEach, describe, expect, it, vi } from "vitest";
import QRCode from "qrcode";
import {
  elchiBagQrValue,
  generateElchiBagLabel,
} from "./generate-elchi-bag-label";

/**
 * ELCHI QOP YORLIG'I — QR qiymati Elchi'ga yuborilgan `batch_label_token`
 * bilan AYNAN bir xil bo'lishi shart (Elchi faqat `trim` qilib solishtiradi).
 * Kuryer chekidagi `post_<token>` Elchi'da topilmaydi.
 */
function mockPrintWindow() {
  const written: string[] = [];
  const win = {
    document: {
      write: (html: string) => written.push(html),
      close: vi.fn(),
    },
  };
  vi.spyOn(window, "open").mockReturnValue(win as unknown as Window);
  return written;
}

afterEach(() => vi.restoreAllMocks());

describe("Elchi qop yorlig'i", () => {
  it("QR — prefikssiz pochta tokeni (`post_` YO'Q)", async () => {
    const toDataURL = vi.spyOn(QRCode, "toDataURL");
    mockPrintWindow();

    await generateElchiBagLabel({ qrCodeToken: " 0a1b2c3d4e5f60718293a4b5 " });

    expect(toDataURL).toHaveBeenCalledTimes(1);
    expect(toDataURL.mock.calls[0][0]).toBe("0a1b2c3d4e5f60718293a4b5");
    expect(elchiBagQrValue("abc")).toBe("abc");
  });

  it("viloyat, son va tokenning oxiri yorliqda bor; matn tozalanadi", async () => {
    const written = mockPrintWindow();

    const opened = await generateElchiBagLabel({
      qrCodeToken: "0a1b2c3d4e5f60718293a4b5",
      regionName: "<b>Toshkent</b>",
      orderCount: 12,
      date: Date.parse("2026-12-08T13:00:00Z"),
    });

    expect(opened).toBe(true);
    const html = written.join("");
    expect(html).toContain("ELCHI");
    // Beepost klienti — boshqa loyiha (Rizo) nomi yorliqqa tushmasin.
    expect(html).toContain("BEEPOST qopi");
    expect(html).not.toMatch(/rizo/i);
    expect(html).toContain("12 ta posilka");
    expect(html).toContain("93A4B5");
    expect(html).toContain("&lt;b&gt;Toshkent&lt;/b&gt;");
    expect(html).not.toContain("<b>Toshkent</b>");
    // @page — faqat eni va bo'yi («… landscape» bilan brauzer uni tashlab yuboradi)
    expect(html).toContain("@page { size: 100mm 60mm; margin: 0; }");
    expect(html).not.toMatch(/size:\s*100mm 60mm landscape/);
  });

  it("token bo'sh yoki oyna to'silgan — `false`", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    expect(await generateElchiBagLabel({ qrCodeToken: "  " })).toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(
      await generateElchiBagLabel({ qrCodeToken: "0a1b2c3d4e5f60718293a4b5" }),
    ).toBe(false);
  });
});
