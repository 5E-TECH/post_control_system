import { Where_deliver } from 'src/common/enums';

/**
 * ELCHI PUL SHARTLARI — narx va tarif solishtiruvi (pul-2, 2026-12-09).
 *
 * Bitta sof funksiya: solishtiruv (reconcile, `GET` javobi) ham, webhook
 * yo'li ham AYNI qoidadan foydalanadi. Ilgari tekshiruv faqat solishtiruvda
 * va faqat status o'zgarganda ishlardi — webhook sozlangach `sold` / `paid`
 * webhookdan kelib, solishtiruv statusni teng ko'rar va tekshiruvgacha
 * umuman yetmasdi. Tarif farqi har sotuvda jimgina to'planardi.
 */
export interface ElchiMoneyFacts {
  /** Operatorga ko'rinadigan buyurtma raqami. */
  orderNumber: number | string;
  /** Bizdagi HOZIRGI narx (`order.total_price` — narx o'zgarishi qabul qilingan). */
  bookedPrice: number;
  /** Jo'natishda Elchi'ga yuborilgan summa (`cod_amount_sent`) — faqat xabar uchun. */
  sentPrice?: number | null;
  /** Elchi'dagi yakuniy narx (`total_price`). */
  remoteTotal?: number | null;
  /**
   * Elchi sotuvda ushlab qolgan tarif (`elchi_fee`, sotuv snapshoti).
   *
   * ASOSIY o'lchov. Ilgari tarif `total_price − to_be_paid` dan
   * hisoblanardi — bu tarifdan arzon sotuvda (Elchi `to_be_paid = 0`
   * qiladi) va onlayn to'langan sotuvda SOXTA «tarif farqi» berardi.
   */
  elchiFee?: number | null;
  /**
   * Kuryer mijozdan yig'gan naqd (`collected_from_customer`). Faqat
   * «pul ma'lumoti yo'q» belgisi uchun: `undefined` — maydon yuborilmagan
   * (eski Elchi), `null` — Elchi aniq «hisoblanmagan» dedi.
   */
  collectedFromCustomer?: number | null;
  /**
   * Elchi bizga qarz (`to_be_paid`). Faqat ZAXIRA: `elchi_fee` kelmasa
   * (eski Elchi versiyasi) tarif `narx − to_be_paid` dan hisoblanadi.
   */
  remoteOwed?: number | null;
  /**
   * Bizdagi tarif: sotuvda kuryer kassasiga aynan shu ayirilgan
   * (`order.courier_tariff`), bo'lmasa vakil-kuryerning joriy tarifi.
   * `null` — tekshiruv o'tkaziladi (soxta nomuvofiqlikdan jim qolish yaxshi).
   */
  expectedTariff?: number | null;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Nomuvofiqlik matni yoki `null` (hammasi joyida / tekshirib bo'lmaydi). */
export function elchiMoneyIssue(facts: ElchiMoneyFacts): string | null {
  const booked = Number(facts.bookedPrice ?? 0);
  const remoteTotal = num(facts.remoteTotal);
  const sent = num(facts.sentPrice) ?? 0;

  // --- A) Bizning daftarimiz Elchi narxini AKS ETTIRADIMI ---
  const priceIssue =
    remoteTotal != null && Math.abs(remoteTotal - booked) > 0.01
      ? `narx farqi: bizda ${booked}, Elchi'da ${remoteTotal} ` +
        `(#${facts.orderNumber}, jo'natishda ${sent} edi) — narx ` +
        `o'zgarishi qo'llanmagan`
      : null;

  /**
   * --- PUL MA'LUMOTI YO'Q (Elchi #893, 2026-12-09) ---
   * Elchi posilkani tashqi yetkazib beruvchiga bergan bo'lsa, sotuv kassa
   * yozuvlarisiz keladi: `collected_from_customer` va `elchi_fee` — `null`
   * (bu yo'lda webhook ham yo'q, faqat solishtiruv). Sotuv odatdagidek
   * qo'llanadi, lekin «0 yig'ildi» deb o'qilmaydi — operator ko'rishi kerak.
   * Ikkalasi ham ANIQ `null` bo'lsagina: yuborilmagan maydon (eski Elchi)
   * bu emas.
   */
  if (facts.collectedFromCustomer === null && facts.elchiFee === null) {
    const missing =
      `pul ma'lumoti yo'q: Elchi sotuvni yig'ilgan summa va tarifsiz berdi ` +
      `(#${facts.orderNumber}) — tashqi yetkazib beruvchi orqali bo'lishi ` +
      `mumkin, yig'ilgan pulni Elchi bilan qo'lda tekshiring`;
    return priceIssue ? `${priceIssue}; ${missing}` : missing;
  }
  if (priceIssue) return priceIssue;

  // --- B) Tarif tengmi ---
  const expected = num(facts.expectedTariff);
  if (expected == null) return null;

  const base = remoteTotal ?? booked;
  const fee = num(facts.elchiFee);
  if (fee != null) {
    if (Math.abs(fee - expected) <= 0.01) return null;
    return (
      `tarif farqi: Elchi ${fee} tarif oldi, bizda tarif ${expected} ` +
      `(#${facts.orderNumber}) — har sotuvda ${Math.abs(fee - expected)} ` +
      `so'm farq`
    );
  }

  const owed = num(facts.remoteOwed);
  if (owed == null) return null;
  const kept = base - owed;
  if (Math.abs(kept - expected) <= 0.01) return null;
  return (
    `tarif farqi: Elchi ${kept} ushlab qoldi, bizda tarif ` +
    `${expected} (#${facts.orderNumber}) — kuryer kassasiga ` +
    `${base - expected} yozilgan, Elchi ${owed} qarzdor`
  );
}

/**
 * Bizdagi tarif: sotuvda yozilgan `order.courier_tariff` (kuryer kassasiga
 * aynan shu ayirilgan), bo'lmasa vakil-kuryerning yetkazish turi bo'yicha
 * joriy tarifi.
 */
export function elchiExpectedTariff(
  order: { courier_tariff?: number | null; where_deliver?: string | null },
  courier: { tariff_home?: number | null; tariff_center?: number | null } | null,
): number | null {
  const booked = num(order.courier_tariff);
  if (booked != null) return booked;
  if (!courier) return null;
  return num(
    order.where_deliver === Where_deliver.CENTER
      ? courier.tariff_center
      : courier.tariff_home,
  );
}
