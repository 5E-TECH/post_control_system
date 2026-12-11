import { BadRequestException, Injectable } from '@nestjs/common';
import { catchError } from 'src/infrastructure/lib/response';
import { CreatePrinterDto } from './dto/create-printer.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { OrderEntity } from 'src/core/entity/order.entity';
import { OrderRepository } from 'src/core/repository/order.repository';
import { Roles, Where_deliver } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { UserEntity } from 'src/core/entity/users.entity';
import * as QRCode from 'qrcode';
import { orderLabelQrValue } from 'src/common/utils/order-label-qr.util';
import { BRAND_MARK, BRAND_NAME, BRAND_UPPER } from 'src/config/brand';
import {
  brandBlockHtml,
  drawBeepostMark,
  drawRizoWordmark,
} from './brand-marks';
import {
  formatReceiptDate,
  formatReceiptMoney,
  formatReceiptPhone,
  formatReceiptProducts,
  formatRegionName,
} from './receipt-format';

const PDFDocument = require('pdfkit');

/**
 * HTML maxsus belgilarini zararsizlantiradi.
 *
 * ⚠️ Chek HTML'i klientda `window.open('')` + `document.write(html)` bilan
 * ochiladi — bu oyna SAYT MANZILIDA ishlaydi. Avval mijoz ismi, izoh,
 * manzil, operator, do'kon va mahsulot nomlari HTML'ga tozalanmasdan
 * qo'yilardi: do'kon izohga `<img src=x onerror=...>` yozsa, admin chekni
 * chop etganda shu kod admin brauzerida ishga tushib, uning kirish kalitini
 * o'g'irlardi (audit integrations-2 / client-2).
 *
 * Qoida: foydalanuvchi yoki tashqi tizimdan keladigan HAR BIR qiymat
 * shablonga faqat `escapeHtml()` orqali qo'yiladi.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Chekdagi qiymatlar — HTML va termal PDF uchun BITTA manba (oddiy matn,
 * HTML'ga faqat `escapeHtml` bilan qo'yiladi).
 */
interface ReceiptValues {
  customerName: string;
  customerPhone: string;
  extraNumber: string;
  /** `Viloyat Tuman` */
  place: string;
  address: string;
  comment: string;
  market: string;
  /** Bo'sh — operator yo'q (avval `/ -` chiqardi). */
  operator: string;
  contactPhones: string[];
  price: string;
  deliver: 'UYGACHA' | 'MARKAZGA';
  date: string;
  orderNumber: string;
  qrValue: string;
  products: string;
  /** Almashtirish (kafolat-swap) — eski buyurtma `#raqam (sana)`. */
  replacement: { oldNo: string; oldDate: string } | null;
}

/** Termal PDF — 1 mm = 2.83465 pt. */
const MM = 2.83465;

@Injectable()
export class PrinterService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: OrderRepository,
  ) {}

  /**
   * ⚠️ Do'kon va operator faqat O'Z do'konining buyurtmalarini chop etadi.
   * Avval chek/yorliq istalgan buyurtma id'si bilan chiqarilardi — boshqa
   * do'kon mijozining ismi, telefoni va manzili bilan (audit security-6).
   * `null` — cheklov yo'q (admin, registrator).
   */
  private async printScopeMarketId(user?: JwtPayload): Promise<string | null> {
    if (!user) return null;
    if (user.role === Roles.MARKET) return user.id;
    if (user.role === Roles.OPERATOR) {
      const op = await this.orderRepo.manager.findOne(UserEntity, {
        where: { id: user.id },
        select: ['id', 'market_id'],
      });
      // Do'konsiz operator hech narsa chop eta olmaydi.
      return op?.market_id ?? '00000000-0000-0000-0000-000000000000';
    }
    return null;
  }

  private async fetchOrdersForPrint(orderIds: string[], user?: JwtPayload) {
    const marketId = await this.printScopeMarketId(user);
    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('customer.district', 'district')
      .leftJoinAndSelect('district.assignedToRegion', 'assignedToRegion')
      .leftJoinAndSelect('assignedToRegion.logist', 'logist')
      .leftJoinAndSelect('order.market', 'market')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('items.product', 'product')
      // Almashtirish (kafolat-swap): chek bannerida ESKI buyurtma #raqam + sanasi
      // ko'rsatish uchun eski buyurtmani ham yuklaymiz.
      .leftJoinAndSelect('order.replacementOf', 'replacementOf')
      .where('order.id IN (:...ids)', { ids: orderIds });
    if (marketId) {
      qb.andWhere('order.user_id = :marketId', { marketId });
    }
    return qb.getMany();
  }

  private receiptValues(order: OrderEntity): ReceiptValues {
    const o: any = order;
    const region = formatRegionName(
      o.customer?.district?.assignedToRegion?.name,
    );
    const district = o.customer?.district?.name ?? 'N/A';
    // "Muammo bo'lsa:" qatori — qaysi raqamlar mavjud bo'lsa shular chiqariladi
    const contactPhones = [o.operator_phone, o.secondary_operator_phone]
      .filter(Boolean)
      .map((p: string) => formatReceiptPhone(p));
    const ro = o.replacementOf;
    return {
      customerName: o.customer?.name ?? 'N/A',
      customerPhone: formatReceiptPhone(o.customer?.phone_number ?? ''),
      extraNumber: o.customer?.extra_number
        ? formatReceiptPhone(o.customer.extra_number)
        : '',
      place: [region, district].filter(Boolean).join(' '),
      address: o.customer?.address || '-',
      comment: o.comment || '-',
      market: o.market?.name ?? 'N/A',
      operator: String(o.operator ?? '').trim(),
      contactPhones,
      price: formatReceiptMoney(o.total_price),
      deliver:
        o.where_deliver === Where_deliver.ADDRESS ? 'UYGACHA' : 'MARKAZGA',
      date: formatReceiptDate(o.created_at),
      orderNumber: o.order_number != null ? `#${o.order_number}` : '',
      qrValue: orderLabelQrValue(o),
      products: formatReceiptProducts(o.items) || '-',
      replacement: o.replacement_of_order_id
        ? {
            oldNo: ro?.order_number != null ? `#${ro.order_number}` : '',
            oldDate: ro?.created_at ? formatReceiptDate(ro.created_at) : '',
          }
        : null,
    };
  }

  /** Ism uzunligiga qarab shrift (HTML) — to'liq ism sig'sin. */
  private nameFitClass(name: string): string {
    const len = name.length;
    if (len > 38) return ' fit-2';
    if (len > 28) return ' fit-1';
    return '';
  }

  async generateReceiptHtml(
    ordersInfoDto: CreatePrinterDto,
    user?: JwtPayload,
  ) {
    try {
      const { orderIds } = ordersInfoDto;
      if (!orderIds || orderIds.length === 0) {
        throw new BadRequestException('No orders provided');
      }

      const orders = await this.fetchOrdersForPrint(orderIds, user);
      if (!orders.length) {
        throw new BadRequestException('Hech qanday buyurtma topilmadi');
      }

      const brandHtml = brandBlockHtml(BRAND_MARK, escapeHtml(BRAND_UPPER));
      const receipts: string[] = [];

      for (const order of orders) {
        const v = this.receiptValues(order);
        // ⚠️ Pastdagi barcha matnlar HTML'ga qo'yiladi — `escapeHtml` SHART.
        const e = escapeHtml;

        // Almashtirish (kafolat-swap) banneri — chekning eng tepasida, ko'zga
        // tashlanadigan qilib: kuryer ESKI mahsulotni olib marketga qaytarishi
        // SHART. Faqat almashtirish buyurtmasida chiqadi.
        const replaceBannerHtml = v.replacement
          ? `<div class="replace-banner">ALMASHTIRISH — eski ${e(v.replacement.oldNo)}${v.replacement.oldDate ? ` (${e(v.replacement.oldDate)})` : ''} mahsuloti MIJOZDAN OLINIB MARKETGA QAYTARILSIN</div>`
          : '';

        // QR — vektor (SVG): har qanday printerda modullar aniq chiqadi.
        // Avval 140 px rasm 17 mm ga cho'zilib, chetlari xira bosilardi.
        let qrImg = '';
        if (v.qrValue) {
          try {
            const svg = await QRCode.toString(v.qrValue, {
              type: 'svg',
              margin: 0,
              errorCorrectionLevel: 'M',
            });
            qrImg = `<img class="qr" alt="QR" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"/>`;
          } catch {}
        }

        const phoneHtml = v.extraNumber
          ? `${e(v.customerPhone)}<span class="extra">${e(v.extraNumber)}</span>`
          : e(v.customerPhone);
        const contactHtml = v.contactPhones.length
          ? v.contactPhones
              .map((p) => `<b>${e(p)}</b>`)
              .join('<span class="sep">·</span>')
          : '-';
        // Yuqori qism baland bo'ladigan chek (banner, 2-raqam, uzun ism yoki
        // manzil) — pastki qatorlarga joy kam: mo'ljal va izoh 1 qatorga,
        // mahsulot ro'yxati 2 qatorda qoladi (yarim kesilgan qator chiqmasin).
        const tight =
          !!v.replacement ||
          !!v.extraNumber ||
          v.customerName.length > 38 ||
          v.place.length > 40;
        const senderHtml = `<b>${e(v.market)}</b>${v.operator ? `<span class="op"> · ${e(v.operator)}</span>` : ''}`;

        receipts.push(`
          <div class="cell">
            <div class="receipt${v.replacement ? ' has-banner' : ''}${tight ? ' tight' : ''}">
              ${replaceBannerHtml}
              <div class="zone-a">
                <div class="left-panel">
                  <div class="brand-row">${brandHtml}</div>
                  <div class="qr-row">
                    ${v.orderNumber ? `<span class="order-no-v">${e(v.orderNumber)}</span>` : ''}
                    ${qrImg}
                  </div>
                  <div class="date-text">${e(v.date)}</div>
                </div>
                <div class="right-panel">
                  <div class="a-row"><span class="lbl">F.I.O</span><span class="val val-name clamp-2${this.nameFitClass(v.customerName)}">${e(v.customerName)}</span></div>
                  <div class="a-row"><span class="lbl">Telefon</span><span class="val val-phone">${phoneHtml}</span></div>
                  <div class="a-row"><span class="lbl">Manzil</span><span class="val val-manzil clamp-2">${e(v.place)}</span></div>
                  <div class="a-row"><span class="lbl">Jami</span><span class="val val-price"><b>${e(v.price)}</b><span class="deliver-badge">${v.deliver}</span></span></div>
                  <div class="a-row a-row-last"><span class="lbl">Jo'natuvchi</span><span class="val val-sender">${senderHtml}</span></div>
                </div>
              </div>
              <div class="zone-b">
                <div class="b-row b-grow b-prod"><span class="lbl">Mahsulot</span><span class="val-b clamp-2">${e(v.products)}</span></div>
                <div class="b-row b-grow"><span class="lbl">Mo'ljal</span><span class="val-b clamp-2">${e(v.address)}</span></div>
                <div class="b-row b-grow"><span class="lbl">Izoh</span><span class="val-b clamp-2">${e(v.comment)}</span></div>
                <div class="b-row b-row-last"><span class="lbl lbl-wide">Muammo bo'lsa</span><span class="val-b val-contact">${contactHtml}</span></div>
              </div>
            </div>
          </div>
        `);
      }

      // A4: 210mm x 297mm, margins 3mm => usable 204mm x 291mm
      // 2 columns x 6 rows = 12 receipts per page
      // Each cell: ~102mm x ~48.5mm
      const COLS = 2;
      const ROWS_PER_PAGE = 6;
      const PER_PAGE = COLS * ROWS_PER_PAGE;

      const pages: string[] = [];
      for (let p = 0; p < receipts.length; p += PER_PAGE) {
        const pageReceipts = receipts.slice(p, p + PER_PAGE);
        const rows: string[] = [];
        for (let r = 0; r < ROWS_PER_PAGE; r++) {
          const idx = r * COLS;
          const left = pageReceipts[idx] || '<div class="cell empty"></div>';
          const right =
            pageReceipts[idx + 1] || '<div class="cell empty"></div>';
          rows.push(`<div class="grid-row">${left}${right}</div>`);
        }
        pages.push(`<div class="page">${rows.join('\n')}</div>`);
      }

      const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(BRAND_NAME)} - Chek (${orders.length} ta)</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  @page{size:A4;margin:3mm}
  html,body{margin:0;padding:0;background:#eee;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:Arial,'Segoe UI',Helvetica,sans-serif;font-size:8px;color:#000}

  .page{
    width:204mm;height:291mm;
    margin:0 auto;background:#fff;
    display:flex;flex-direction:column;
    page-break-after:always;
    overflow:hidden;
  }
  .page:last-child{page-break-after:auto}

  .grid-row{
    display:flex;width:100%;
    flex:1;min-height:0;
    border-bottom:1px dashed #bbb;
  }
  .grid-row:last-child{border-bottom:none}

  .cell{
    width:50%;height:100%;min-width:0;
    padding:2mm 1.5mm;
    border-right:1px dashed #bbb;
  }
  .cell:last-child{border-right:none}
  .cell.empty{border:none}

  /* ===== CHEK ===== */
  .receipt{
    width:100%;height:100%;
    border:0.8px solid #000;border-radius:1.6mm;
    display:flex;flex-direction:column;
    overflow:hidden;
  }

  .replace-banner{
    background:#000;color:#fff;
    font-size:7.5px;font-weight:bold;
    text-align:center;
    padding:1.5px 4px;line-height:1.2;
    letter-spacing:0.2px;
    flex-shrink:0;
  }

  .zone-a{
    display:flex;flex:0 0 auto;
    border-bottom:0.8px solid #000;
  }

  .left-panel{
    width:24mm;flex-shrink:0;
    border-right:0.6px solid #000;
    padding:2px 2px 2px;
    display:flex;flex-direction:column;
    align-items:center;justify-content:space-between;
    gap:2px;
  }
  .brand-row{display:flex;align-items:center;justify-content:center;gap:2px}
  .brand-wordmark{height:4.2mm;width:auto;display:block}
  .logo-svg{width:12px;height:9px;flex-shrink:0}
  .brand-text{font-size:9px;font-weight:bold;letter-spacing:0.3px}
  /* QR panel o'rtasida; buyurtma raqami — chapdagi bo'sh joy o'rtasida */
  .qr-row{align-self:stretch;display:grid;grid-template-columns:1fr auto 1fr;align-items:center}
  .qr{grid-row:1;grid-column:2;width:16.5mm;height:16.5mm;display:block}
  .has-banner .qr{width:14mm;height:14mm}
  .order-no-v{grid-row:1;grid-column:1;justify-self:center;writing-mode:vertical-rl;transform:rotate(180deg);font-size:10.5px;font-weight:bold;letter-spacing:0.4px;line-height:1;white-space:nowrap}
  .date-text{font-size:8.5px;font-weight:bold;letter-spacing:0.2px}

  .right-panel{flex:1;min-width:0;display:flex;flex-direction:column}
  .a-row{
    flex:1 1 auto;min-height:0;
    display:flex;align-items:center;
    border-bottom:0.5px solid #aaa;
    padding:1.5px 0;
    position:relative;
  }
  /* Yorliq | qiymat ustun chizig'i — qatorning to'liq bo'yi bo'ylab */
  .a-row::before,.b-row::before{
    content:'';position:absolute;top:0;bottom:0;left:15mm;
    border-left:0.5px solid #000;
  }
  .b-row-last::before{left:19mm}
  .a-row-last{border-bottom:none}

  .lbl{
    width:15mm;flex-shrink:0;
    font-size:6px;font-weight:bold;
    text-transform:uppercase;letter-spacing:0.3px;
    padding:0 3px;
    white-space:nowrap;color:#000;
  }
  .lbl-wide{width:19mm}
  .val{
    flex:1;min-width:0;
    font-size:9px;line-height:1.2;
    padding:0 3px 0 4px;
    overflow:hidden;
  }
  .clamp-2{
    display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;
    overflow:hidden;white-space:normal;overflow-wrap:anywhere;
  }
  .val-name{font-size:10px;font-weight:bold;line-height:1.15}
  .val-name.fit-1{font-size:8.5px}
  .val-name.fit-2{font-size:7.5px}
  .val-phone{font-size:9.5px;font-weight:bold;white-space:nowrap;text-overflow:ellipsis}
  .val-phone .extra{display:block;font-size:8px;font-weight:bold}
  .val-manzil{font-size:9px}
  .val-price{font-size:10.5px;white-space:nowrap;display:flex;align-items:center}
  .deliver-badge{
    font-size:6.5px;font-weight:bold;letter-spacing:0.4px;
    background:#000;color:#fff;
    padding:1px 4px;border-radius:2px;
    margin-left:5px;
  }
  .val-sender{font-size:8.5px;white-space:nowrap;text-overflow:ellipsis}
  .val-sender .op{font-size:7.5px}

  .zone-b{flex:1;min-height:0;display:flex;flex-direction:column}
  .b-row{
    display:flex;align-items:safe center;
    border-bottom:0.5px solid #aaa;
    padding:1px 0;
    overflow:hidden;
    position:relative;
  }
  .b-grow{flex:1 1 0;min-height:0}
  .b-prod{flex-grow:1.4}
  .tight .b-prod{flex-grow:1.8}
  .tight .b-grow:not(.b-prod) .clamp-2{-webkit-line-clamp:1}
  .b-row-last{flex:0 0 auto;border-bottom:none;border-top:0.6px solid #000;padding:2px 0}
  .val-b{
    flex:1;min-width:0;
    font-size:7.5px;line-height:1.15;
    padding:0 3px 0 4px;
  }
  .val-contact{font-size:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .val-contact .sep{margin:0 5px}

  @media print{
    html,body{background:#fff!important;margin:0!important;padding:0!important}
    .page{margin:0!important;box-shadow:none}
    .grid-row{border-color:#ccc!important}
    .cell{border-color:#ccc!important}
  }
  @media screen{
    .page{box-shadow:0 2px 8px rgba(0,0,0,0.15);margin:5mm auto}
  }
</style>
</head>
<body>
${pages.join('\n')}
<script>window.onload=function(){window.print();}</script>
</body>
</html>`;

      return { success: true, html };
    } catch (error) {
      return catchError(error);
    }
  }

  /**
   * Gainscha GS-2408D (203 DPI) — 100mm(en) x 60mm(bo'y) etiketka
   *
   * PDF o'lchami AYNAN fizik etiketka o'lchamiga mos: 100mm x 60mm (landscape).
   * MUHIM: Printer driver sozlamalarida qog'oz o'lchami 100x60mm bo'lishi kerak,
   * va "Auto-rotate" o'chirilgan bo'lishi kerak.
   */
  async generateThermalReceiptPdf(
    ordersInfoDto: CreatePrinterDto,
    user?: JwtPayload,
  ): Promise<Buffer> {
    const { orderIds } = ordersInfoDto;
    if (!orderIds || orderIds.length === 0) {
      throw new BadRequestException('No orders provided');
    }

    const orders = await this.fetchOrdersForPrint(orderIds, user);
    if (!orders.length) {
      throw new BadRequestException('Hech qanday buyurtma topilmadi');
    }

    // Landscape PDF — fizik etiketka o'lchamiga mos: 100mm(en) x 60mm(bo'y)
    const PAGE_W = 100 * MM; // 283.46pt
    const PAGE_H = 60 * MM; // 170.08pt

    const doc = new PDFDocument({
      size: [PAGE_W, PAGE_H],
      margin: 0,
      autoFirstPage: false,
      bufferPages: true,
    });

    // DejaVu Sans — Kirill (ruscha) harflarni qo'llab-quvvatlaydi
    const FONT_DIR = '/usr/share/fonts/truetype/dejavu';
    doc.registerFont('Sans', `${FONT_DIR}/DejaVuSans.ttf`);
    doc.registerFont('Sans-Bold', `${FONT_DIR}/DejaVuSans-Bold.ttf`);

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));

    for (const order of orders) {
      doc.addPage({ size: [PAGE_W, PAGE_H], margin: 0 });
      this.drawThermalReceipt(doc, this.receiptValues(order), PAGE_W, PAGE_H);
    }

    doc.end();

    return new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });
  }

  /**
   * Bitta 100×60 mm chek. Qator balandliklari matnga qarab hisoblanadi:
   * avval qatorlar qat'iy edi — almashtirish banneri qo'shilganda
   * «Jo'natuvchi» qatori ~2 pt bo'lib qolib, do'kon nomi va sana pastki
   * jadval ustiga chiqib ketardi; mahsulot, mo'ljal va izoh esa doim bir
   * qatorga kesilardi (5 ta mahsulotdan faqat birinchisi ko'rinardi).
   *
   * Hammasi faqat qora: termal printer kulrangni nuqtalab bosadi.
   */
  private drawThermalReceipt(
    doc: any,
    v: ReceiptValues,
    PAGE_W: number,
    PAGE_H: number,
  ): void {
    const R = 'Sans';
    const B = 'Sans-Bold';
    const M = 2 * MM; // tashqi chet
    const FULL_W = PAGE_W - 2 * M;
    const PADX = 3;
    const PADY = 2;
    const FRAME = 0.8;
    const RULE = 0.45;
    const LBL_FS = 5.6;
    const LBL_SP = 0.25;

    const lineH = (font: string, size: number) =>
      doc.font(font).fontSize(size).currentLineHeight(true);
    const textW = (s: string, font: string, size: number, sp = 0) =>
      doc.font(font).fontSize(size).widthOfString(s, { characterSpacing: sp });
    const linesFor = (s: string, font: string, size: number, width: number) => {
      doc.font(font).fontSize(size);
      const h = doc.heightOfString(s, { width, lineGap: 0 });
      return Math.max(1, Math.round(h / doc.currentLineHeight(true)));
    };
    /** Bir qatorga sig'dirish — kerak bo'lsa oxiri «…» bilan qisqartiriladi. */
    const fitOne = (s: string, font: string, size: number, maxW: number) => {
      if (textW(s, font, size) <= maxW) return s;
      let lo = 0;
      let hi = s.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (textW(s.slice(0, mid).trimEnd() + '…', font, size) <= maxW)
          lo = mid;
        else hi = mid - 1;
      }
      return s.slice(0, lo).trimEnd() + '…';
    };
    const label = (s: string, x: number, y: number) => {
      doc.font(B).fontSize(LBL_FS).fillColor('#000');
      doc.text(s, x, y, { lineBreak: false, characterSpacing: LBL_SP });
    };
    const hRule = (x1: number, x2: number, y: number, w = RULE) => {
      doc.lineWidth(w).moveTo(x1, y).lineTo(x2, y).stroke('#000');
    };

    // ====== ALMASHTIRISH BANNERI (tepada — qora fon, oq qalin matn) ======
    let tableTop = M;
    if (v.replacement) {
      const old = `${v.replacement.oldNo}${v.replacement.oldDate ? ` (${v.replacement.oldDate})` : ''}`;
      const text = `ALMASHTIRISH — eski ${old} MARKETGA QAYTARILSIN`;
      // Matn to'liq sig'guncha kichraytiriladi — avval «QAYTARILSIN» kesilib,
      // kuryerga «eski #… MARKETGA» degan chala buyruq qolardi.
      let fs = 7;
      while (fs > 4.5 && textW(text, B, fs) > FULL_W - 8) fs -= 0.25;
      const bh = fs + 5.5;
      doc.roundedRect(M, M, FULL_W, bh, 2).fill('#000');
      doc.font(B).fontSize(fs).fillColor('#fff');
      doc.text(text, M + 4, M + (bh - doc.currentLineHeight()) / 2, {
        width: FULL_W - 8,
        align: 'center',
        lineBreak: false,
      });
      doc.fillColor('#000');
      tableTop = M + bh + 2;
    }
    const tableBot = PAGE_H - M;
    const tableH = tableBot - tableTop;

    // ====== CHAP PANEL o'lchamlari (logo + QR + sana) ======
    const LEFT_W = 28 * MM; // avvalgidek
    const RIGHT_X = M + LEFT_W;
    const RIGHT_W = FULL_W - LEFT_W;
    const qrSize = (v.replacement ? 16.5 : 18) * MM;
    const logoH = BRAND_MARK === 'rizo' ? 15.5 : 11;
    const DATE_FS = 8.5;
    const dateLh = lineH(B, DATE_FS);
    const leftNeed = 4 + logoH + 4 + qrSize + 3 + dateLh + 3;

    // ====== ZONA A — o'ng jadval qatorlari ======
    const aLabels = ['F.I.O', 'TELEFON', 'MANZIL', 'JAMI', "JO'NATUVCHI"];
    const aLabelW =
      Math.max(...aLabels.map((l) => textW(l, B, LBL_FS, LBL_SP))) + 2 * PADX;
    // Yorliq | qiymat ustun chizig'i — qiymat chiziqdan PADX keyin boshlanadi.
    const aColX = RIGHT_X + aLabelW;
    const aValX = aColX + PADX;
    const aValW = RIGHT_X + RIGHT_W - aValX - PADX;

    // Ism — to'liq ko'rinsin: avval kichraytiriladi, keyin 2 qator.
    let nameFs = 9.5;
    while (nameFs > 7.5 && textW(v.customerName, B, nameFs) > aValW)
      nameFs -= 0.25;
    let nameLines = Math.min(2, linesFor(v.customerName, B, nameFs, aValW));
    const PHONE_FS = 9;
    const phoneText = v.extraNumber
      ? `${v.customerPhone}\n${v.extraNumber}`
      : v.customerPhone;
    const phoneLines = v.extraNumber ? 2 : 1;
    const PLACE_FS = 8.5;
    let placeLines = Math.min(2, linesFor(v.place, R, PLACE_FS, aValW));
    const PRICE_FS = 10.5;
    const SENDER_FS = 8;
    const OP_FS = 7;

    const aRowsH = () => [
      nameLines * lineH(B, nameFs) + 2 * PADY,
      phoneLines * lineH(B, PHONE_FS) + 2 * PADY,
      placeLines * lineH(R, PLACE_FS) + 2 * PADY,
      lineH(B, PRICE_FS) + 2 * PADY,
      lineH(B, SENDER_FS) + 2 * PADY,
    ];

    // ====== ZONA B — mahsulot, mo'ljal, izoh, muammo bo'lsa ======
    const B_FS = 7.5;
    const B_PADY = 1.6;
    const bLh = lineH(R, B_FS);
    const CONTACT_FS = 7.5;
    const contactH = lineH(B, CONTACT_FS) + 2 * B_PADY;
    const bRowH = (lines: number) => lines * bLh + 2 * B_PADY;
    const zbMin = 3 * bRowH(1) + contactH;

    let aH = aRowsH();
    // Zona A pastki jadvalni siqib qo'ymasin: avval ism va manzil 1 qatorga.
    if (
      Math.max(
        leftNeed,
        aH.reduce((s, h) => s + h, 0),
      ) >
      tableH - zbMin
    ) {
      nameLines = 1;
      placeLines = 1;
      while (nameFs > 7 && textW(v.customerName, B, nameFs) > aValW)
        nameFs -= 0.25;
      aH = aRowsH();
    }
    const aSum = aH.reduce((s, h) => s + h, 0);
    const zoneAH = Math.min(tableH - zbMin, Math.max(leftNeed, aSum));
    const aExtra = Math.max(0, zoneAH - aSum) / aH.length;
    const zoneBY = tableTop + zoneAH;
    const zoneBH = tableBot - zoneBY;

    const bLabels = ['MAHSULOT', "MO'LJAL", 'IZOH'];
    const bLabelW =
      Math.max(...bLabels.map((l) => textW(l, B, LBL_FS, LBL_SP))) + 2 * PADX;
    const bColX = M + bLabelW;
    const bValX = bColX + PADX;
    const bValW = M + FULL_W - bValX - PADX;
    const bTexts = [v.products, v.address, v.comment];
    const caps = [3, 2, 2];
    const need = bTexts.map((t, i) =>
      Math.min(caps[i], linesFor(t, R, B_FS, bValW)),
    );
    const bTotal = () => need.reduce((s, n) => s + bRowH(n), 0) + contactH;
    // Joy yetmasa — avval izoh, keyin mo'ljal, oxirida mahsulot qisqaradi.
    for (const i of [2, 1, 0, 0]) {
      if (bTotal() <= zoneBH) break;
      if (need[i] > 1) need[i] -= 1;
    }
    const bExtra = Math.max(0, zoneBH - bTotal()) / 3;

    // ====== RAMKA va chiziqlar ======
    doc
      .lineWidth(FRAME)
      .roundedRect(M, tableTop, FULL_W, tableH, 2.5)
      .stroke('#000');
    doc
      .lineWidth(0.6)
      .moveTo(RIGHT_X, tableTop)
      .lineTo(RIGHT_X, zoneBY)
      .stroke('#000');
    hRule(M, M + FULL_W, zoneBY, FRAME);
    const vRule = (x: number, y1: number, y2: number) => {
      doc.lineWidth(RULE).moveTo(x, y1).lineTo(x, y2).stroke('#000');
    };
    vRule(aColX, tableTop, zoneBY);

    // ====== CHAP PANEL ======
    const logoY = tableTop + 4;
    if (BRAND_MARK === 'rizo') {
      const lw = (logoH * 99) / 48;
      drawRizoWordmark(doc, M + (LEFT_W - lw) / 2, logoY, logoH);
    } else {
      // Avvalgi BeePost belgisi + nom (o'zgarmagan)
      const markW = 29 * 0.5;
      let brandFs = 11;
      while (
        brandFs > 7 &&
        markW + 3 + textW(BRAND_UPPER, B, brandFs) > LEFT_W - 6
      )
        brandFs -= 0.25;
      const brandW = textW(BRAND_UPPER, B, brandFs);
      const sx = M + (LEFT_W - (markW + 3 + brandW)) / 2;
      drawBeepostMark(doc, sx, logoY);
      doc.font(B).fontSize(brandFs).fillColor('#000');
      doc.text(BRAND_UPPER, sx + markW + 3, logoY + (logoH - brandFs) / 2, {
        lineBreak: false,
      });
    }

    // Sana — pastda, markazda
    const dateY = zoneBY - 3 - dateLh;
    doc.font(B).fontSize(DATE_FS).fillColor('#000');
    doc.text(v.date, M, dateY, {
      width: LEFT_W,
      align: 'center',
      lineBreak: false,
    });

    // QR (vektor) + buyurtma raqami chapida vertikal — logo va sana orasida.
    // Avval 180 px rasm 20 mm ga cho'zilardi: modul chetlari printer
    // drayverida xiralashib, nuqtalab bosilardi.
    const qrTop = logoY + logoH + (dateY - (logoY + logoH) - qrSize) / 2;
    const NO_FS = 8.5;
    // QR panelning o'rtasida (avvalgidek); raqam — chapdagi bo'sh joy o'rtasida.
    const qrX = M + (LEFT_W - qrSize) / 2;
    if (v.qrValue) {
      try {
        const qr = (QRCode as any).create(v.qrValue, {
          errorCorrectionLevel: 'M',
        });
        const n: number = qr.modules.size;
        const ms = qrSize / n;
        const eps = 0.05; // qo'shni modullar orasida oq tirqish qolmasin
        for (let r = 0; r < n; r++) {
          let c = 0;
          while (c < n) {
            if (qr.modules.get(r, c)) {
              const s = c;
              while (c < n && qr.modules.get(r, c)) c++;
              doc.rect(
                qrX + s * ms,
                qrTop + r * ms,
                (c - s) * ms + eps,
                ms + eps,
              );
            } else c++;
          }
        }
        doc.fill('#000');
      } catch {}
    }
    if (v.orderNumber) {
      doc.save();
      doc.font(B).fontSize(NO_FS);
      const tw = doc.widthOfString(v.orderNumber);
      const th = doc.currentLineHeight();
      const cx = M + (qrX - M) / 2;
      const cy = qrTop + qrSize / 2;
      doc.rotate(-90, { origin: [cx, cy] });
      doc.text(v.orderNumber, cx - tw / 2, cy - th / 2, { lineBreak: false });
      doc.restore();
    }

    // ====== O'NG PANEL — Zona A ======
    let y = tableTop;
    const rowBlock = (rowH: number, blockH: number) => y + (rowH - blockH) / 2;
    const labelAt = (s: string, blockTop: number, firstLh: number) =>
      label(
        s,
        RIGHT_X + PADX,
        blockTop + (firstLh - lineH(B, LBL_FS)) / 2 + 0.3,
      );

    // F.I.O
    {
      const h = aH[0] + aExtra;
      const lh = lineH(B, nameFs);
      const top = rowBlock(h, nameLines * lh);
      labelAt(aLabels[0], top, lh);
      doc.font(B).fontSize(nameFs);
      doc.text(
        nameLines === 1
          ? fitOne(v.customerName, B, nameFs, aValW)
          : v.customerName,
        aValX,
        top,
        {
          width: aValW,
          height: nameLines * lh + 0.5,
          ellipsis: true,
          lineGap: 0,
        },
      );
      y += h;
      hRule(RIGHT_X, M + FULL_W, y);
    }
    // TELEFON
    {
      const h = aH[1] + aExtra;
      const lh = lineH(B, PHONE_FS);
      const top = rowBlock(h, phoneLines * lh);
      labelAt(aLabels[1], top, lh);
      doc.font(B).fontSize(PHONE_FS);
      doc.text(phoneText, aValX, top, {
        width: aValW,
        height: phoneLines * lh + 0.5,
        ellipsis: true,
        lineGap: 0,
      });
      y += h;
      hRule(RIGHT_X, M + FULL_W, y);
    }
    // MANZIL
    {
      const h = aH[2] + aExtra;
      const lh = lineH(R, PLACE_FS);
      const top = rowBlock(h, placeLines * lh);
      labelAt(aLabels[2], top, lh);
      doc.font(R).fontSize(PLACE_FS);
      doc.text(
        placeLines === 1 ? fitOne(v.place, R, PLACE_FS, aValW) : v.place,
        aValX,
        top,
        {
          width: aValW,
          height: placeLines * lh + 0.5,
          ellipsis: true,
          lineGap: 0,
        },
      );
      y += h;
      hRule(RIGHT_X, M + FULL_W, y);
    }
    // JAMI — summa + yetkazish turi (qora yorliq)
    {
      const h = aH[3] + aExtra;
      const BADGE_FS = 6;
      const bw = textW(v.deliver, B, BADGE_FS, 0.3) + 6;
      // Katta summa yorliq bilan birga sig'sin (yorliq ramkaga tegmasin).
      let priceFs = PRICE_FS;
      while (priceFs > 8 && textW(v.price, B, priceFs) + 5 + bw > aValW)
        priceFs -= 0.25;
      const lh = lineH(B, priceFs);
      const top = rowBlock(h, lh);
      labelAt(aLabels[3], top, lh);
      doc.font(B).fontSize(priceFs).fillColor('#000');
      doc.text(v.price, aValX, top, { lineBreak: false });
      const pw = textW(v.price, B, priceFs);
      const bh = lineH(B, BADGE_FS) + 2;
      const bx = aValX + pw + 5;
      const by = top + (lh - bh) / 2;
      doc.roundedRect(bx, by, bw, bh, 1.5).fill('#000');
      doc.font(B).fontSize(BADGE_FS).fillColor('#fff');
      doc.text(v.deliver, bx + 3, by + 1.1, {
        lineBreak: false,
        characterSpacing: 0.3,
      });
      doc.fillColor('#000');
      y += h;
      hRule(RIGHT_X, M + FULL_W, y);
    }
    // JO'NATUVCHI — do'kon (qalin) · operator
    {
      const h = zoneBY - y;
      let s = 1;
      const op = v.operator ? ` · ${v.operator}` : '';
      while (
        s > 0.8 &&
        textW(v.market, B, SENDER_FS * s) + (op ? textW(op, R, OP_FS * s) : 0) >
          aValW
      )
        s -= 0.05;
      const lh = lineH(B, SENDER_FS * s);
      const top = y + (h - lh) / 2;
      labelAt(aLabels[4], top, lh);
      // Do'kon nomi ustun: operatorga kamida 30% (yoki o'zi qisqaroq bo'lsa shuncha).
      const opMin = op ? Math.min(textW(op, R, OP_FS * s), aValW * 0.3) : 0;
      const market = fitOne(v.market, B, SENDER_FS * s, aValW - opMin);
      const mw = textW(market, B, SENDER_FS * s);
      doc
        .font(B)
        .fontSize(SENDER_FS * s)
        .fillColor('#000');
      doc.text(market, aValX, top, { lineBreak: false });
      if (op) {
        const opFit = fitOne(op, R, OP_FS * s, aValW - mw);
        doc.font(R).fontSize(OP_FS * s);
        doc.text(
          opFit,
          aValX + mw,
          top + (lh - lineH(R, OP_FS * s)) / 2 + 0.6,
          {
            lineBreak: false,
          },
        );
      }
    }

    // ====== ZONA B ======
    y = zoneBY;
    for (let i = 0; i < 3; i++) {
      const h = bRowH(need[i]) + bExtra;
      const top = y + (h - need[i] * bLh) / 2;
      label(bLabels[i], M + PADX, top + (bLh - lineH(B, LBL_FS)) / 2 + 0.3);
      doc.font(R).fontSize(B_FS).fillColor('#000');
      const t = need[i] === 1 ? fitOne(bTexts[i], R, B_FS, bValW) : bTexts[i];
      doc.text(t, bValX, top, {
        width: bValW,
        height: need[i] * bLh + 0.5,
        ellipsis: true,
        lineGap: 0,
      });
      vRule(bColX, y, y + h);
      y += h;
      hRule(M, M + FULL_W, y, i === 2 ? 0.6 : RULE);
    }
    // MUAMMO BO'LSA — market operator raqamlari
    {
      const lbl = "MUAMMO BO'LSA";
      const lw = textW(lbl, B, LBL_FS, LBL_SP) + 2 * PADX;
      const lh = lineH(B, CONTACT_FS);
      const top = y + (tableBot - y - lh) / 2;
      label(lbl, M + PADX, top + (lh - lineH(B, LBL_FS)) / 2 + 0.3);
      vRule(M + lw, y, tableBot);
      const contact = v.contactPhones.length
        ? v.contactPhones.join('   ·   ')
        : '-';
      doc.font(B).fontSize(CONTACT_FS).fillColor('#000');
      doc.text(
        fitOne(contact, B, CONTACT_FS, FULL_W - lw - 2 * PADX),
        M + lw + PADX,
        top,
        {
          lineBreak: false,
        },
      );
    }
  }
}
