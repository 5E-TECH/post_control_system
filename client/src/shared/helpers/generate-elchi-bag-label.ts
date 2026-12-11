import QRCode from "qrcode";

/**
 * ELCHI QOP YORLIG'I — Elchi'ga topshiriladigan pochta (qop) ustiga.
 *
 * Elchi operatori «Kiruvchi posilkalar» ekranida shu QR'ni BIR MARTA
 * skanerlaydi va qopdagi barcha posilka qabul qilinadi
 * (`docs/integrations/17-elchi-qop-topshirish.md`).
 *
 * ⚠️ QR QIYMATI — PREFIKSSIZ pochta tokeni (`post.qr_code_token`). Aynan shu
 * qiymat Elchi'ga `batch_label_token` bo'lib yuboriladi
 * (`elchi-shipment.service.ts`), Elchi esa tokenni faqat `trim` qilib aniq
 * solishtiradi. Kuryer chekidagi `post_<token>` Elchi'da TOPILMAYDI — shu
 * sabab kuryer chekini bu yerda ishlatib bo'lmaydi.
 */
export interface ElchiBagLabelData {
  qrCodeToken: string;
  regionName?: string;
  orderCount?: number;
  date?: string | number;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(timestamp: string | number): string {
  const d = new Date(Number(timestamp) || Date.now());
  return d.toLocaleDateString("uz-UZ", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Yorliqda QR qiymati aynan shu — Elchi'ga yuborilgani bilan bir xil. */
export function elchiBagQrValue(qrCodeToken: string): string {
  return String(qrCodeToken ?? "").trim();
}

/**
 * Yorliqni chop etish oynasida ochadi.
 *
 * @returns `false` — token yo'q yoki brauzer yangi oynani to'sdi (chaqiruvchi
 * operatorga aytishi kerak: yorliqsiz qopni Elchi bitta skan bilan ololmaydi).
 */
export async function generateElchiBagLabel(
  data: ElchiBagLabelData,
): Promise<boolean> {
  const qrValue = elchiBagQrValue(data.qrCodeToken);
  if (!qrValue) return false;

  // `margin: 4` — standart quiet zone (kuryer chekidagi izohga qarang).
  const qrDataUrl = await QRCode.toDataURL(qrValue, { width: 320, margin: 4 });
  // ⚠️ `document.write` — matnlar tozalanmasa admin brauzerida kod ishlaydi.
  const regionName = escapeHtml(data.regionName || "—");
  const date = escapeHtml(formatDate(data.date ?? Date.now()));
  // QR o'qilmasa operator qo'lda solishtirishi uchun tokenning oxiri.
  const shortToken = escapeHtml(qrValue.slice(-6).toUpperCase());
  const count = Number(data.orderCount) || 0;

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Elchi qop yorlig'i - ${regionName}</title>
<style>
  /* size — faqat eni va bo'yi («… landscape» bilan yozuv noto'g'ri: brauzer
     uni e'tiborsiz qoldirib, A4/Letter qog'oziga chiqarardi). */
  @page { size: 100mm 60mm; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: Arial, Helvetica, sans-serif;
    width: 100mm;
    height: 60mm;
    margin: 0 auto;
    background: #fff;
    color: #000;
    overflow: hidden;
  }
  .label {
    width: 100mm;
    height: 60mm;
    border: 0.5px solid #000;
    padding: 2mm 3mm;
    display: flex;
    gap: 3mm;
    align-items: center;
  }
  .qr-box { flex-shrink: 0; display: flex; flex-direction: column; align-items: center; }
  .qr-img { width: 44mm; height: 44mm; }
  .qr-code { font-size: 9pt; font-weight: 900; letter-spacing: 2px; margin-top: 0.5mm; }
  .info { flex: 1; display: flex; flex-direction: column; gap: 1.5mm; min-width: 0; }
  .brand { font-size: 18pt; font-weight: 900; letter-spacing: 2px; line-height: 1; }
  .sub { font-size: 7.5pt; font-weight: 700; color: #333; }
  .divider { border-top: 1px dashed #aaa; }
  .row { display: flex; flex-direction: column; }
  .row-label { font-size: 7pt; color: #666; }
  .row-value { font-size: 13pt; font-weight: 900; overflow-wrap: break-word; }
  .row-value.count { font-size: 16pt; }
  .hint { font-size: 6.5pt; color: #444; line-height: 1.2; }
  @media print {
    body { width: 100mm; height: 60mm; }
    .label { border: none; }
  }
</style>
</head>
<body>
  <div class="label">
    <div class="qr-box">
      <img class="qr-img" src="${qrDataUrl}" alt="QR" />
      <div class="qr-code">${shortToken}</div>
    </div>
    <div class="info">
      <div class="brand">ELCHI</div>
      <div class="sub">BEEPOST qopi · ${date}</div>
      <div class="divider"></div>
      <div class="row">
        <span class="row-label">Viloyat</span>
        <span class="row-value">${regionName}</span>
      </div>
      <div class="row">
        <span class="row-label">Qopda</span>
        <span class="row-value count">${count} ta posilka</span>
      </div>
      <div class="hint">Elchi: «Kiruvchi posilkalar» — QR'ni bir marta skanerlang, butun qop qabul qilinadi</div>
    </div>
  </div>
  <script>window.onload = function() { window.print(); }</script>
</body>
</html>`;

  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}
