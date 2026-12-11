import { afterEach, describe, expect, it, vi } from "vitest";
import { generateCourierReceipt } from "./generate-courier-receipt";

/**
 * KURYER CHEKI — 100×60 mm. Uzun ism QR va buyurtma sonini etiketkadan
 * chiqarib yubormasligi kerak; `@page` o'lchami to'g'ri yozilgan bo'lsin.
 */
function mockPrintWindow() {
  const written: string[] = [];
  vi.spyOn(window, "open").mockReturnValue({
    document: { write: (h: string) => written.push(h), close: vi.fn() },
  } as unknown as Window);
  return written;
}

afterEach(() => vi.restoreAllMocks());

const BASE = {
  qrCodeToken: "7d1f0e9a2b3c4d5e6f708192",
  courierName: "Karimov Sherzod",
  regionName: "Samarqand viloyati",
  courierPhone: "998901234567",
  orderCount: 37,
};

describe("Kuryer cheki (BeePost)", () => {
  it("@page o'lchami to'g'ri, brend yozuvi o'zgarmagan", async () => {
    const written = mockPrintWindow();
    await generateCourierReceipt(BASE);
    const html = written.join("");
    expect(html).toMatch(/@page \{\s*size: 100mm 60mm;\s*margin: 0;\s*\}/);
    expect(html).not.toMatch(/size:\s*100mm 60mm landscape/);
    expect(html).toContain('<div class="brand">BEEPOST</div>');
    expect(html).toContain('<div class="courier-name">Karimov Sherzod</div>');
  });

  it("uzun ism kichikroq shriftda va 2 qatorga cheklanadi", async () => {
    const written = mockPrintWindow();
    await generateCourierReceipt({
      ...BASE,
      courierName: "Xudoyberdiyev Abdurahmon Muhammadali Xudoyberdi o'g'li",
    });
    const html = written.join("");
    expect(html).toContain('class="courier-name name-sm"');
    expect(html).toContain("-webkit-line-clamp: 2;");
  });
});
