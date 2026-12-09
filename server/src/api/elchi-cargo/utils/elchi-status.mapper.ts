import { Order_status } from 'src/common/enums';

/**
 * Elchi statusi → bizning `Order_status` moslamasi.
 *
 * Ikki tizimning enum'lari deyarli bir xil (umumiy ajdoddan), shu bois moslash
 * qariyb bittama-bitta. Elchi'da ikkita QO'SHIMCHA holat bor:
 *   - `waiting_customer`    — kuryer yetkaza olmadi, mijoz kutmoqda (TERMINAL EMAS)
 *   - `returned_to_market`  — posilka egasiga qaytarildi (TERMINAL)
 *
 * Elchi qiymatlari (`libs/common/enums`): created · new · received ·
 * on the road · waiting · waiting_customer · sold · cancelled ·
 * returned_to_market · paid · partly_paid · cancelled (sent) · closed
 */

/**
 * Terminal status kelganda ishga tushadigan biznes oqimi.
 *
 * `reopen` — Elchi o'z BEKORINI qayta ochdi (`cancelled` → `waiting`,
 * qaytish-3): Rizo'da bekor qilingan buyurtma WAITING ga qaytadi
 * (ega qarori 2026-12-09: «Avtomatik qo'llasin»).
 */
export type ElchiTerminalAction =
  | 'sell'
  | 'cancel'
  | 'return'
  | 'rollback'
  | 'reopen';

export interface ElchiStatusMapping {
  /** Bizda qaysi holatga o'tadi. */
  order_status: Order_status;
  /** Boshqa o'zgarish kutilmaydi. */
  is_terminal: boolean;
  /**
   * `sell`     → `markDeliveredByElchi` (kassaga pul tushadi)
   * `cancel`   → `markCancelledByElchi`
   * `return`   → `markReturnedByElchi` (posilka qaytish yo'lida)
   * `rollback` → `markRolledBackByElchi` (Elchi o'z sotuvini bekor qildi)
   * `null`     → faqat status yangilanadi.
   */
  terminal_action: ElchiTerminalAction | null;
}

/** Elchi status qiymatini normallashtiradi (kichik harf, bo'shliqlar siqilgan). */
export function normalizeElchiStatus(status: string): string {
  return String(status ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

const MAPPING: Record<string, ElchiStatusMapping> = {
  // Elchi buyurtmani qabul qildi, lekin hali kuryerga bermadi. Bizda buyurtma
  // "yo'lda" — ya'ni bizdan chiqib ketgan.
  created: {
    order_status: Order_status.ON_THE_ROAD,
    is_terminal: false,
    terminal_action: null,
  },
  new: {
    order_status: Order_status.ON_THE_ROAD,
    is_terminal: false,
    terminal_action: null,
  },
  received: {
    order_status: Order_status.ON_THE_ROAD,
    is_terminal: false,
    terminal_action: null,
  },
  // Elchi ichida kuryerga berilgan / yetkazish jarayonida. Bizda "kutilmoqda" —
  // sotuv oqimi shu holatdan boshlanadi.
  'on the road': {
    order_status: Order_status.WAITING,
    is_terminal: false,
    terminal_action: null,
  },
  /**
   * ⚠️ `waiting` IKKI XIL MA'NODA keladi va shu bois terminal amal
   * SHARTLI bajariladi:
   *
   *   OLDINGA — kuryer pochtani qabul qildi, sotuv kutilmoqda (oddiy oqim);
   *   ORQAGA  — Elchi sotilgan buyurtmani qaytardi (rollback).
   *
   * Statusning o'zi ikkisini ajratmaydi, shuning uchun ajratish
   * `markRolledBackByElchi` ichida: faqat BIZDA sotilgan bo'lsa qaytariladi,
   * aks holda `skipped`. Ilgari bu yerda `null` turgani uchun rollback
   * UMUMAN qo'llanmasdi va pul kassada qolib ketardi (qabul mezoni №5).
   */
  waiting: {
    order_status: Order_status.WAITING,
    is_terminal: false,
    terminal_action: 'rollback',
  },
  // G4: kuryer yetkaza olmadi (mijoz javob bermadi/keyinga qoldirdi).
  // TERMINAL EMAS — buyurtma hamon kutmoqda, Elchi qayta urinadi.
  waiting_customer: {
    order_status: Order_status.WAITING,
    is_terminal: false,
    terminal_action: null,
  },
  sold: {
    order_status: Order_status.SOLD,
    is_terminal: true,
    terminal_action: 'sell',
  },
  // Elchi tomonda pul qismlab olingan/to'langan holatlar. Bizda sotuv oqimi
  // ishga tushadi; qisman summa `cod_collected` orqali ko'rinadi.
  paid: {
    order_status: Order_status.SOLD,
    is_terminal: true,
    terminal_action: 'sell',
  },
  partly_paid: {
    order_status: Order_status.SOLD,
    is_terminal: true,
    terminal_action: 'sell',
  },
  cancelled: {
    order_status: Order_status.CANCELLED,
    is_terminal: true,
    terminal_action: 'cancel',
  },
  // Bekor qilinib pochtaga qo'shildi — posilka bizga QAYTISH yo'lida.
  'cancelled (sent)': {
    order_status: Order_status.CANCELLED_SENT,
    is_terminal: true,
    terminal_action: 'return',
  },
  // G4: posilka market egasiga qaytarildi. Biz uchun bu ham "qaytish" —
  // posilka jismonan bizga keladi va skanerdan o'tishi kerak.
  returned_to_market: {
    order_status: Order_status.CANCELLED_SENT,
    is_terminal: true,
    terminal_action: 'return',
  },
};

/**
 * `closed` — Elchi'da IKKI XIL MA'NODA keladi (Elchi status mashinasi:
 * SOLD/PAID/PARTLY_PAID → CLOSED ham, CANCELLED/CANCELLED_SENT → CLOSED ham
 * mumkin):
 *
 *   • sotuvdan keyin — Elchi #893 ga ko'ra `closed` = tashqi yetkazib
 *     beruvchi posilkani sotuvchiga qaytargan; bu sotuvga zid. Mapper
 *     `null` beradi (sotuv avtomatik QAYTARILMAYDI), webhook servisi
 *     `FEATURE_ELCHI_AUTO_REVERSAL` bilan nomuvofiqlik yozadi;
 *   • bekor qilingan posilka marketga topshirildi — bu QAYTISH. Elchi
 *     webhookda `returned_to_market` yuboradi, lekin `GET` `closed`
 *     qaytaradi. Ilgari mapper `closed`ni umuman tanimasdi: webhook
 *     yo'qolsa reconcile buni ko'rib ham buyurtmani CANCELLED da
 *     qoldirardi va posilka skanerdan o'tmasdi.
 *
 * Statusning o'zi ikkisini ajratmaydi, shuning uchun posilkaning OLDINGI
 * Elchi statusiga qaraymiz: sotuv oilasidan kelgan bo'lsa — tegmaymiz,
 * aks holda — qaytish (`markReturnedByElchi`; u sotilgan buyurtmani
 * baribir qaytarmaydi, faqat nomuvofiqlik deb belgilaydi).
 */
const CLOSED_AS_RETURN: ElchiStatusMapping = {
  order_status: Order_status.CANCELLED_SENT,
  is_terminal: true,
  terminal_action: 'return',
};

/**
 * Sotuvdan keyingi rollback (`isElchiSaleRollback`). `waiting` o'zi ham shu
 * amalga ega; `on the road` / `waiting_customer` / ... esa faqat sotuvdan
 * KEYIN kelsa — oddiy oqimda ular oraliq status.
 */
const SALE_ROLLBACK: ElchiStatusMapping = {
  order_status: Order_status.WAITING,
  is_terminal: false,
  terminal_action: 'rollback',
};

/**
 * BEKORNI QAYTA OCHISH (qaytish-3). Elchi kuryeri adashib bekor qilib, so'ng
 * rollback bilan `waiting` ga qaytaradi — oddiy `waiting` (rollback) amali
 * faqat SOTUVNI qaytaradi, shu bois Rizo'da buyurtma bekorligicha qolardi.
 */
const CANCEL_REOPEN: ElchiStatusMapping = {
  order_status: Order_status.WAITING,
  is_terminal: false,
  terminal_action: 'reopen',
};

/** Sotuv oilasi — bulardan keyingi `closed` hisob-kitob yopilishi. */
const SALE_STATUSES = new Set(['sold', 'paid', 'partly_paid']);

/**
 * Bekor/qaytish oilasi — Elchi sotuvni shu holatlarga qaytarsa (holat-3 A,
 * qaytish-4) Rizo avval sotuvni qaytaradi, keyin bekor/qaytishni qo'llaydi.
 */
const CANCEL_FAMILY_STATUSES = new Set([
  'cancelled',
  'cancelled (sent)',
  'returned_to_market',
]);

/**
 * SOTUV BO'LMAGAN statuslar — bularda Elchi'da mijozdan yig'ilgan pul ham,
 * Elchi tarifi ham YO'Q.
 *
 * ⚠️ Pul maydonlari shu statuslarda NULL ga tozalanadi, payloadda nima
 * kelishidan qat'i nazar. Sabab: Elchi rollback webhookida (sold → waiting)
 * pul maydonlarini ESKI (sotuvdagi) qiymat bilan yuboradi. Ilgari bu
 * qiymat yozilib qolardi va hisob-kitob paneli qaytarilgan posilkani
 * "Elchi yig'gan" deb sanardi — soxta qarz.
 *
 * `closed` va noma'lum statuslar bu ro'yxatda YO'Q: ularda pul maydonlari
 * odatdagidek (payload bo'yicha) yoziladi.
 */
const NO_SALE_STATUSES = new Set([
  'created',
  'new',
  'received',
  'on the road',
  'waiting',
  'waiting_customer',
  'cancelled',
  'cancelled (sent)',
  'returned_to_market',
]);

/**
 * Sotuvdan keyin kelsa ROLLBACK bo'ladigan statuslar — sotuv ham, bekor ham
 * bo'lmagan har qanday holat (holat-2, 2026-12-09).
 *
 * Ilgari rollback faqat aynan `waiting` bo'lsa tanilardi. Lekin Elchi sotuvni
 * qaytargach posilka darhol yana yo'lga chiqishi mumkin (`waiting` →
 * `on the road`). Solishtiruv (15 daqiqa) oraliq `waiting` ni ko'rmay, faqat
 * `on the road` ni ko'radi — va buyurtma Rizo'da SOLD qolib, pul kassada
 * turardi.
 *
 * `cancelled*` / `returned_to_market` bu ro'yxatda YO'Q: «sotuvdan bekorga»
 * o'tish rollback emas, alohida — `isElchiSaleReversal` (holat-3 A, ega
 * qarori 2026-12-09: tasdiqlansa avtomatik). `closed` ham yo'q — sotuvdan
 * keyin u hisob-kitob yopilishi.
 */
const ROLLBACK_TARGET_STATUSES = new Set([
  'created',
  'new',
  'received',
  'on the road',
  'waiting',
  'waiting_customer',
]);

/** Elchi sotuv oilasidagi status (`sold` / `paid` / `partly_paid`). */
export function isElchiSaleStatus(status?: string | null): boolean {
  return SALE_STATUSES.has(normalizeElchiStatus(status ?? ''));
}

/** Sotuvdan keyin kelsa rollback deb qaraladigan status. */
export function isElchiRollbackTarget(status?: string | null): boolean {
  return ROLLBACK_TARGET_STATUSES.has(normalizeElchiStatus(status ?? ''));
}

/**
 * SOTUV ROLLBACKI — sotuv oilasidagi posilkaga sotuv/bekor bo'lmagan status
 * keldi (`waiting`, `on the road`, `waiting_customer`, ...).
 *
 * Elchi rollback'ni alohida belgisiz yuboradi va webhooklar tartibi
 * kafolatlanmagan. Shuning uchun bunday o'tish pul kassadan chiqishidan OLDIN
 * Elchi'dan qayta tasdiqlanadi (`ElchiWebhookService.applyStatusUpdate`).
 */
export function isElchiSaleRollback(
  status: string,
  previousStatus?: string | null,
): boolean {
  return isElchiRollbackTarget(status) && isElchiSaleStatus(previousStatus);
}

export function isElchiCancelFamily(status?: string | null): boolean {
  return CANCEL_FAMILY_STATUSES.has(normalizeElchiStatus(status ?? ''));
}

/**
 * ELCHI SOTUVNI BEKORGA QAYTARDI (holat-3 A, qaytish-4): oldingi status sotuv
 * oilasida, yangisi bekor/qaytish oilasida.
 */
export function isElchiSaleReversal(
  status: string,
  previousStatus?: string | null,
): boolean {
  return isElchiCancelFamily(status) && isElchiSaleStatus(previousStatus);
}

/**
 * Qayta ochilishi mumkin bo'lgan bekor holatlari: `cancelled` (Elchi #893
 * §6.5.2) va `closed` — Elchi administratori `closed` ni ham `waiting` ga
 * qaytarishi mumkin. Posilka jismonan qaytgan bo'lsa Rizo baribir ochmaydi
 * (`OrderService.markCancelReopenedByElchi` sharti) — faqat nomuvofiqlik.
 */
const REOPENABLE_STATUSES = new Set(['cancelled', 'closed']);

/**
 * ELCHI BEKORNI QAYTA OCHDI (holat-3 B, qaytish-3): oldingi status
 * `cancelled` yoki `closed`, yangisi rollback maqsadi (`waiting` ...) yoki
 * to'g'ridan-to'g'ri sotuv (oraliq `waiting` hodisasi yo'qolgan bo'lsa).
 */
export function isElchiCancelReopen(
  status: string,
  previousStatus?: string | null,
): boolean {
  if (!REOPENABLE_STATUSES.has(normalizeElchiStatus(previousStatus ?? '')))
    return false;
  return isElchiRollbackTarget(status) || isElchiSaleStatus(status);
}

export function elchiStatusHasNoSale(status: string): boolean {
  return NO_SALE_STATUSES.has(normalizeElchiStatus(status));
}

/**
 * MODUL INVARIANTI — Elchi hech qachon buyurtmani `CLOSED` ("Yopilgan") qila
 * OLMAYDI. `CLOSED` faqat BIZNING skaner oqimimizdan qo'yiladi: posilka
 * jismonan qaytib kelib skanerdan o'tgandagina yopiladi.
 *
 * LDG'da aynan shu xato yuz bergan: `RETURNED` statusi to'g'ridan-to'g'ri
 * `CLOSED` ga xaritalanib, hali qaytib kelmagan posilkalar yopilgan deb
 * belgilangan edi. Shu bois bu tekshiruv modul YUKLANISHIDA ishlaydi — kimdir
 * mappingga `CLOSED` qo'shsa, ilova darhol yiqiladi va xato prodga yetib
 * bormaydi.
 */
for (const [status, mapping] of [
  ...Object.entries(MAPPING),
  ['closed', CLOSED_AS_RETURN] as const,
]) {
  if (mapping.order_status === Order_status.CLOSED) {
    throw new Error(
      `Elchi status mapping xato: "${status}" → CLOSED taqiqlangan ` +
        `(CLOSED faqat skaner oqimidan qo'yiladi)`,
    );
  }
}

/**
 * Bu Rizo holatlarida Elchi qo'shimcha xarajati sotuvchidan yechiladi
 * (pul-1): bekor/qaytish yoki sotuv bo'lgan. Ochiq buyurtmada yechilmaydi —
 * bekor yoki sotuv amalining o'zi yechadi.
 */
const ORDER_EXTRA_COST_CHARGEABLE = new Set<string>([
  Order_status.CANCELLED,
  Order_status.CANCELLED_SENT,
  Order_status.CLOSED,
  Order_status.SOLD,
  Order_status.PAID,
  Order_status.PARTLY_PAID,
]);

export function isOrderElchiExtraCostChargeable(
  orderStatus: string | null | undefined,
): boolean {
  return ORDER_EXTRA_COST_CHARGEABLE.has(String(orderStatus ?? ''));
}

/** `FEATURE_ELCHI_AUTO_REVERSAL` — chaqiruvchi flagni beradi (mapper toza). */
export interface ElchiAutoReversalOption {
  autoReversal?: boolean;
}

/**
 * Elchi statusini bizning moslamaga o'giradi.
 *
 * `previousStatus` — posilkaning shu yangilanishdan OLDINGI Elchi statusi.
 * Faqat `closed` uchun kerak (yuqoridagi izoh).
 *
 * `null` — noma'lum yoki ATAYLAB e'tiborga olinmaydigan status (masalan
 * sotuvdan keyingi `closed`). Bunday holatda `skipped` deb qayd etiladi va
 * buyurtma TEGILMAYDI.
 *
 * `opts.autoReversal` — `FEATURE_ELCHI_AUTO_REVERSAL` (sukut o'chiq):
 * bekordan keyingi `waiting` — bekorni ochish (`reopen`). O'chiq bo'lsa
 * avvalgidek oddiy `waiting` xaritasi.
 */
export function mapElchiStatus(
  status: string,
  previousStatus?: string | null,
  opts: ElchiAutoReversalOption = {},
): ElchiStatusMapping | null {
  const key = normalizeElchiStatus(status);
  if (key === 'closed') {
    const prev = normalizeElchiStatus(previousStatus ?? '');
    return SALE_STATUSES.has(prev) ? null : CLOSED_AS_RETURN;
  }
  if (isElchiSaleRollback(key, previousStatus)) return SALE_ROLLBACK;
  if (
    opts.autoReversal &&
    REOPENABLE_STATUSES.has(normalizeElchiStatus(previousStatus ?? '')) &&
    isElchiRollbackTarget(key)
  ) {
    return CANCEL_REOPEN;
  }
  return MAPPING[key] ?? null;
}

/** Rizo buyurtmasi hali Elchi natijasini kutayotgan (sotilmagan/bekor emas). */
const ORDER_PRE_TERMINAL = new Set<string>([
  Order_status.CREATED,
  Order_status.NEW,
  Order_status.RECEIVED,
  Order_status.ON_THE_ROAD,
  Order_status.WAITING,
]);

/** Rizo'da sotilgan (pul kassada). */
const ORDER_SOLD_FAMILY = new Set<string>([
  Order_status.SOLD,
  Order_status.PAID,
  Order_status.PARTLY_PAID,
]);

/**
 * ELCHI HOLATI VA RIZO BUYURTMASI AJRALGANMI (holat-1 / pul-7 / qaytish-8).
 *
 * Solishtiruv (reconcile) status teng bo'lsa ham shuni tekshiradi: Elchi
 * natijasi Rizo buyurtmasiga hali qo'llanmagan bo'lsa — qaysi amalni qayta
 * bajarish kerakligini qaytaradi, aks holda `null`.
 *
 *   • Elchi sotgan (`sold`/`paid`/`partly_paid`), Rizo'da hali kutilmoqda
 *     yoki BEKOR (Elchi bekorni qayta ochib sotgan) → `sell`;
 *   • Elchi bekor qilgan (`cancelled`), Rizo'da kutilmoqda yoki SOTILGAN
 *     (Elchi sotuvni bekorga qaytargan) → `cancel`;
 *   • Elchi qaytargan (`cancelled (sent)`/`returned_to_market`), Rizo'da
 *     kutilmoqda, bekor yoki sotilgan → `return`;
 *   • Elchi'da sotuv yo'q (rollback), Rizo'da sotilgan → `rollback`,
 *     Rizo'da bekor → `reopen`.
 *
 * Ega qarori (2026-12-09, holat-3/qaytish-3): Elchi'ning sotuvni bekorga
 * qaytarishi va bekorni qayta ochishi Rizo'da AVTOMATIK qo'llanadi — faqat
 * `opts.autoReversal` (`FEATURE_ELCHI_AUTO_REVERSAL`) bilan. O'chiq bo'lsa
 * (sukut, Beepost) to'qnashuvlar avvalgidek `null`: faqat «oldinga»
 * qo'llanmay qolgan amallar. Xavfsizlik shartlari (posilka jismonan qaytgan
 * bo'lsa qayta ochilmaydi) OrderService amalining o'zida. `closed` yo'q:
 * uning ma'nosi oldingi statusga bog'liq, teng status ustida uni bilib
 * bo'lmaydi.
 */
export function elchiReapplyAction(
  elchiStatus: string | null | undefined,
  orderStatus: string | null | undefined,
  opts: ElchiAutoReversalOption = {},
): ElchiTerminalAction | null {
  const key = normalizeElchiStatus(elchiStatus ?? '');
  const order = String(orderStatus ?? '');
  if (!key || !order) return null;
  const orderCancelled = order === String(Order_status.CANCELLED);
  const auto = !!opts.autoReversal;
  const sold = ORDER_SOLD_FAMILY.has(order);
  if (SALE_STATUSES.has(key)) {
    return ORDER_PRE_TERMINAL.has(order) || (auto && orderCancelled)
      ? 'sell'
      : null;
  }
  if (key === 'cancelled') {
    return ORDER_PRE_TERMINAL.has(order) || (auto && sold) ? 'cancel' : null;
  }
  if (key === 'cancelled (sent)' || key === 'returned_to_market') {
    return ORDER_PRE_TERMINAL.has(order) || orderCancelled || (auto && sold)
      ? 'return'
      : null;
  }
  if (ROLLBACK_TARGET_STATUSES.has(key)) {
    if (sold) return 'rollback';
    if (auto && orderCancelled) return 'reopen';
    return null;
  }
  return null;
}

/** Buyurtma tarixida ko'rsatish uchun o'zbekcha nom. */
const LABELS: Record<string, string> = {
  created: 'Yaratildi',
  new: 'Yangi',
  received: 'Qabul qilindi',
  'on the road': "Yo'lda",
  waiting: 'Kutilmoqda',
  waiting_customer: 'Mijoz kutilmoqda',
  sold: 'Sotildi',
  paid: "To'landi",
  partly_paid: "Qisman to'landi",
  cancelled: 'Bekor qilindi',
  'cancelled (sent)': 'Bekor (yuborilgan)',
  returned_to_market: 'Marketga qaytarildi',
  closed: 'Yopilgan',
};

export function elchiStatusLabel(status: string): string {
  const key = normalizeElchiStatus(status);
  return LABELS[key] ?? status;
}
