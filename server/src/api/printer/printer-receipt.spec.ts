import { Where_deliver } from 'src/common/enums';

/**
 * CHEK — brend belgisi va maket.
 *
 * Rizo serverida (`BRAND_NAME=Rizo`) chekda Rizo «Marka bloki» chiqadi,
 * BeePost'da — avvalgi belgi va `BEEPOST` yozuvi. Brend modul yuklanganda
 * o'qiladi, shu sabab har holat `jest.isolateModules` ichida.
 */

const ORDER = {
  id: 'o-1',
  order_number: 10482,
  total_price: 285000,
  created_at: String(Date.parse('2026-12-10T20:30:00Z')),
  where_deliver: Where_deliver.ADDRESS,
  qr_code_token: '9f3c2a7be41d4c0a8e6b52d1',
  comment: 'Kechqurun',
  operator: null,
  operator_phone: '998901234567',
  secondary_operator_phone: '998935557788',
  replacement_of_order_id: 'o-old',
  replacementOf: {
    order_number: 1039977,
    created_at: String(Date.parse('2026-12-02T09:00:00Z')),
  },
  customer: {
    name: 'Abdullayev Jasurbek',
    phone_number: '998971112233',
    extra_number: null,
    address: 'Chilonzor 9-kvartal',
    district: {
      name: 'Chilonzor tumani',
      assignedToRegion: { name: 'Toshkent shahri' },
    },
  },
  market: { name: 'Olcha Market' },
  items: [
    { quantity: 1, product: { name: 'Redmi Note 13 Pro 8/256' } },
    { quantity: 2, product: { name: "G'ilof" } },
  ],
};

/**
 * Test muhitida DejaVu bo'lmasligi mumkin — PDF uchun standart shriftga
 * almashtiramiz (`pdfkit` shu izolyatsiya ichidagi nusxasi).
 */
function useStandardFonts() {
  const PDFDocument = require('pdfkit');
  const orig = PDFDocument.prototype.registerFont;
  PDFDocument.prototype.registerFont = function (name: string, src: string) {
    const std = String(src).includes('Bold') ? 'Helvetica-Bold' : 'Helvetica';
    return orig.call(this, name, std);
  };
}

function loadService(brand: string) {
  let Svc: any;
  const prev = process.env.BRAND_NAME;
  process.env.BRAND_NAME = brand;
  jest.isolateModules(() => {
    useStandardFonts();
    Svc = require('./printer.service').PrinterService;
  });
  process.env.BRAND_NAME = prev;
  const qb: Record<string, jest.Mock> = {};
  for (const m of ['leftJoinAndSelect', 'where', 'andWhere'])
    qb[m] = jest.fn(() => qb);
  qb.getMany = jest.fn().mockResolvedValue([ORDER]);
  return new Svc({ createQueryBuilder: jest.fn(() => qb) });
}

async function html(brand: string): Promise<string> {
  const res = await loadService(brand).generateReceiptHtml({
    orderIds: ['o-1'],
  });
  return res.html as string;
}

describe('generateReceiptHtml() — brend va maket', () => {
  it("Rizo: «Marka bloki» logosi, BeePost belgisi va yozuvi yo'q", async () => {
    const h = await html('Rizo');
    expect(h).toContain('class="brand-wordmark"');
    expect(h).not.toContain('class="logo-svg"');
    expect(h).not.toContain('BEEPOST');
    expect(h).toContain('<title>Rizo - Chek (1 ta)</title>');
  });

  it('BeePost: avvalgi belgi va BEEPOST yozuvi saqlanadi', async () => {
    const h = await html('BeePost');
    expect(h).toContain('class="logo-svg"');
    expect(h).toContain('<span class="brand-text">BEEPOST</span>');
    expect(h).not.toContain('class="brand-wordmark"');
  });

  it("summa, Toshkent sanasi, mahsulot soni, operatorsiz jo'natuvchi", async () => {
    const h = await html('Rizo');
    expect(h).toContain('285\u00A0000\u00A0so&#39;m');
    expect(h).toContain('11.12.2026'); // UTC 20:30 = Toshkent ertasi 01:30
    expect(h).toContain('Redmi Note 13 Pro 8/256\u00A0×1');
    expect(h).toContain('<b>Olcha Market</b></span>'); // `/ -` yo'q
    expect(h).toContain(
      '<b>+998 (90) 123-45-67</b><span class="sep">·</span><b>+998 (93) 555-77-88</b>',
    );
    expect(h).toContain(
      'eski #1039977 (02.12.2026) mahsuloti MIJOZDAN OLINIB MARKETGA QAYTARILSIN',
    );
    // QR — vektor (SVG), rasm emas
    expect(h).toMatch(/class="qr" alt="QR" src="data:image\/svg\+xml;base64,/);
  });
});

describe('generateThermalReceiptPdf() — 100×60 mm', () => {
  it('har buyurtmaga bitta 100×60 mm sahifa (Rizo va BeePost)', async () => {
    for (const brand of ['Rizo', 'BeePost']) {
      const buf: Buffer = await loadService(brand).generateThermalReceiptPdf({
        orderIds: ['o-1'],
      });
      const pdf = buf.toString('latin1');
      expect(pdf.startsWith('%PDF')).toBe(true);
      expect(pdf.match(/\/Type \/Page\b/g)?.length).toBe(1);
      expect(pdf).toMatch(/\/MediaBox \[0 0 283\.46\d* 170\.07\d*\]/);
    }
  });
});
