import { afterEach, describe, expect, it, vi } from "vitest";
import QRCode from "qrcode";
import { generateCourierReceipt } from "./generate-courier-receipt";
import { formatReceiptDateTime } from "./receipt-print";

/**
 * KURYER (POCHTA) CHEKI — 100×60 mm termal etiketka.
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

const BASE = {
  qrCodeToken: "7d1f0e9a2b3c4d5e6f708192",
  courierName: "Karimov Sherzod",
  regionName: "Samarqand viloyati",
  courierPhone: "998901234567",
  orderCount: 37,
  date: new Date(2026, 11, 11, 14, 30).getTime(),
};

describe("Kuryer cheki", () => {
  it("Rizo logosi (oq-qora), sana, telefon, son; QR — `post_<token>`", async () => {
    const toDataURL = vi.spyOn(QRCode, "toDataURL");
    const written = mockPrintWindow();

    await generateCourierReceipt(BASE);

    expect(toDataURL.mock.calls[0][0]).toBe("post_7d1f0e9a2b3c4d5e6f708192");
    const html = written.join("");
    expect(html).toMatch(/<img class="brand" src="data:image\/svg\+xml/);
    expect(html).not.toContain(">RIZO</div>");
    expect(html).toContain("11.12.2026 14:30");
    expect(html).toContain("+998 (90) 123-45-67");
    expect(html).toContain("37 ta");
    expect(html).toContain("skanerlab qabul qiling");
  });

  it("@page o'lchami to'g'ri yozilgan (aks holda brauzer A4/Letter oladi)", async () => {
    const written = mockPrintWindow();
    await generateCourierReceipt(BASE);
    const html = written.join("");
    expect(html).toContain("@page { size: 100mm 60mm; margin: 0; }");
    expect(html).not.toMatch(/size:\s*100mm 60mm landscape/);
  });

  it("uzun ism kichikroq shriftda, 2 qatorga cheklanadi; matn tozalanadi", async () => {
    const written = mockPrintWindow();
    await generateCourierReceipt({
      ...BASE,
      courierName: "<b>Xudoyberdiyev Abdurahmon Muhammadali o'g'li</b>",
    });
    const html = written.join("");
    expect(html).toContain('class="courier-name name-sm"');
    expect(html).toContain("&lt;b&gt;Xudoyberdiyev");
    expect(html).not.toContain("<b>Xudoyberdiyev");
  });

  it("sana formati: dd.mm.yyyy HH:MM", () => {
    expect(formatReceiptDateTime(new Date(2026, 0, 5, 9, 7).getTime())).toBe(
      "05.01.2026 09:07",
    );
  });
});
