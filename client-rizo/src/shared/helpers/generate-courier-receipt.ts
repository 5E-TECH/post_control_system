import QRCode from "qrcode";
import {
  escapeHtml,
  formatReceiptDateTime,
  RIZO_WORDMARK_MONO_URI,
} from "./receipt-print";

interface CourierReceiptData {
  qrCodeToken: string;
  courierName: string;
  regionName: string;
  courierPhone: string;
  orderCount?: number;
  date?: string | number;
}

function formatPhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("998") && cleaned.length === 12) {
    return `+998 (${cleaned.slice(3, 5)}) ${cleaned.slice(5, 8)}-${cleaned.slice(8, 10)}-${cleaned.slice(10, 12)}`;
  }
  return phone;
}

/** Ism uzunligiga qarab shrift — 2 qatordan oshmasin (QR pastga surilmasin). */
function nameSizeClass(name: string): string {
  if (name.length > 34) return " name-sm";
  if (name.length > 22) return " name-md";
  return "";
}

export async function generateCourierReceipt(data: CourierReceiptData): Promise<void> {
  const qrValue = `post_${data.qrCodeToken}`;
  /**
   * ⚠️ `margin: 4` — STANDART quiet zone. Avval `margin: 1` edi: QR
   * standarti chetda 4 modul bo'sh joy talab qiladi va undan kam bo'lsa
   * apparat imager bosma yorliqni rad etadi (ayni nuqson market ruxsat
   * QR'ida ham bor edi).
   */
  const qrDataUrl = await QRCode.toDataURL(qrValue, { width: 200, margin: 4 });
  const phone = escapeHtml(formatPhone(data.courierPhone));
  const courierName = escapeHtml(data.courierName);
  const regionName = escapeHtml(data.regionName);
  const date = formatReceiptDateTime(data.date ?? Date.now());

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Pochta cheki - ${regionName}</title>
<style>
  /*
   * ⚠️ size — faqat eni va bo'yi. Avval «100mm 60mm landscape» edi: bu
   * CSS'da noto'g'ri yozuv, brauzer uni butunlay e'tiborsiz qoldirib,
   * A4/Letter qog'oziga chiqarardi.
   */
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
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .receipt {
    width: 100mm;
    height: 60mm;
    border: 0.5px solid #000;
    padding: 2.5mm 3.5mm 2.5mm;
    display: flex;
    flex-direction: column;
  }
  /* Yuqori — logo + sana */
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 1.5mm;
    border-bottom: 0.8px solid #000;
    margin-bottom: 1.8mm;
  }
  .brand { height: 6.5mm; width: auto; display: block; }
  .date {
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 0.2px;
  }
  /* Kuryer ismi — eng ko'zga tashlanadigan qator, ko'pi bilan 2 qator */
  .courier-name {
    font-size: 15pt;
    font-weight: 900;
    line-height: 1.12;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .courier-name.name-md { font-size: 13pt; }
  .courier-name.name-sm { font-size: 11.5pt; }
  .courier-phone {
    font-size: 11.5pt;
    font-weight: 700;
    letter-spacing: 0.3px;
    margin-top: 0.8mm;
  }
  /* Pastki qism — QR chap, viloyat va soni o'ng */
  .bottom {
    flex: 1;
    min-height: 0;
    display: flex;
    gap: 3.5mm;
    align-items: center;
  }
  .qr-box {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .qr-img {
    width: 25mm;
    height: 25mm;
    display: block;
  }
  .scan-hint {
    font-size: 5.5pt;
    font-weight: 700;
    text-align: center;
  }
  .details {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2mm;
  }
  .detail-row {
    display: flex;
    flex-direction: column;
  }
  .detail-label {
    font-size: 6pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .detail-value {
    font-size: 13pt;
    font-weight: 900;
    line-height: 1.12;
    overflow-wrap: anywhere;
  }
  .detail-value.count {
    font-size: 16pt;
  }
  @media print {
    body { width: 100mm; height: 60mm; }
    .receipt { border: none; }
  }
</style>
</head>
<body>
  <div class="receipt">
    <div class="top">
      <img class="brand" src="${RIZO_WORDMARK_MONO_URI}" alt="RIZO" />
      <div class="date">${date}</div>
    </div>
    <div class="courier-name${nameSizeClass(data.courierName)}">${courierName}</div>
    <div class="courier-phone">${phone}</div>
    <div class="bottom">
      <div class="qr-box">
        <img class="qr-img" src="${qrDataUrl}" alt="QR" />
        <div class="scan-hint">skanerlab qabul qiling</div>
      </div>
      <div class="details">
        <div class="detail-row">
          <span class="detail-label">Viloyat</span>
          <span class="detail-value">${regionName}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Buyurtma</span>
          <span class="detail-value count">${Number(data.orderCount) || 0} ta</span>
        </div>
      </div>
    </div>
  </div>
  <script>window.onload = function() { window.print(); }</script>
</body>
</html>`;

  const printWindow = window.open("", "_blank");
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
  }
}
