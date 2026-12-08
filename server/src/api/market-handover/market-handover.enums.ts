/**
 * BEKOR QAYTARISHNI MARKETGA TOPSHIRISH — sessiya va rejim qiymatlari.
 *
 * Alohida faylda, chunki `src/core/entity/market-return-handover-session.entity.ts`
 * ham import qiladi (entity → modul enum yo'nalishi marketplace moduli bilan
 * ayni: marketplace-scan-session.entity.ts → marketplace.enums.ts).
 */

/**
 * Sessiya holati.
 *
 *   PENDING — market QR/PIN yaratdi, xodim hali skanerlamagan.
 *   ACTIVE  — xodim skanerladi; 10 daqiqalik topshirish oynasi OCHIQ.
 *   CLOSED  — yakunlandi, sahifadan chiqildi, heartbeat uzildi yoki
 *             muddati tugadi. Yopilgan sessiya BOSHQA ishlatilmaydi.
 */
export enum MarketHandoverSessionStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  CLOSED = 'closed',
}

/** Sessiya qaysi yo'l bilan ochilgan. */
export enum MarketHandoverChannel {
  /** Market o'z kabinetida QR/PIN ko'rsatdi. */
  WEB = 'web',
  /** Market panelga kira olmadi — vakil akti bilan topshirildi. */
  OFFLINE = 'offline',
}

/** Sessiya NEGA yopilgani (audit + nosozlikni tushunish uchun). */
export enum MarketHandoverCloseReason {
  /** Xodim «Yakunlash» bosdi. */
  FINISHED = 'finished',
  /** Xodim topshirish sahifasidan chiqdi (release chaqirig'i). */
  LEFT_PAGE = 'left_page',
  /** Heartbeat uzildi — brauzer qulashi / tarmoq yo'qolishi. */
  HEARTBEAT_LOST = 'heartbeat_lost',
  /** 10 daqiqalik oyna tugadi. */
  EXPIRED = 'expired',
  /** Market yangi QR so'radi — eski PENDING sessiya bekor qilindi. */
  SUPERSEDED = 'superseded',
  /** PIN urinishlari chegarasidan oshdi — sessiya bloklandi. */
  PIN_BLOCKED = 'pin_blocked',
  /** Offline akt bilan bir martalik yopilgan sessiya. */
  OFFLINE_ACT = 'offline_act',
  /** Superadmin marketning BARCHA kutayotgan posilkasini bir martada yopdi. */
  ADMIN_BULK = 'admin_bulk',
}

/**
 * Buyurtma QANDAY ruxsat bilan marketga topshirilgani
 * (`order.market_handover_mode`).
 *
 * ⚠️ Hisobotda market tasdig'i bilan yopilgan va CHETLAB O'TILGAN
 * holatlarni ajratish uchun kerak. `null` + status CLOSED = legacy qator
 * (oqim joriy etilishidan oldin yopilgan — unga soxta dalil yozilmaydi).
 */
export enum MarketHandoverMode {
  /** Market o'z kabinetida QR/PIN ko'rsatdi — eng ishonchli yo'l. */
  MARKET_WEB = 'market_web',
  /** Market vakili jismonan keldi, akt imzolandi (ism+telefon+sabab). */
  OFFLINE_SIGNED = 'offline_signed',
  /** Admin qaroriga ko'ra yopildi (sabab majburiy). */
  ADMIN_OVERRIDE = 'admin_override',
  /** Marketplace vakil-market: panelga kirmaydi, hamkorga signal yuboriladi. */
  PARTNER_AUTO = 'partner_auto',
}

/** Market QR'i / PIN'i amal qiladigan vaqt — 2 daqiqa. */
export const MARKET_HANDOVER_QR_TTL_MS = 2 * 60 * 1000;

/**
 * Skan qilingandan keyingi topshirish oynasi — posilkalar SONIGA qarab.
 *
 * Elchi'da bu 5 daqiqa va sessiya BIR MARTALIK. Rizo hajmida (market bir
 * kelganda 100–200 posilka olib ketadi) bu yetmaydi: xodim yarmini
 * topshirib qolib ketardi. Shuning uchun oyna ichida partiya-partiya
 * topshirishga ruxsat berildi.
 *
 * Avval oyna doim 10 daqiqa edi — 20 ta posilkaga yetardi, 150 tasiga esa
 * yo'q: xodim yarmida to'xtab, marketdan yangi QR so'rardi. Endi oyna
 * skan paytida marketning KUTAYOTGAN posilkalari soniga qarab hisoblanadi:
 *
 *   oyna = 5 daqiqa (tayyorgarlik) + har posilkaga 15 s,
 *          butun daqiqagacha yuqoriga yaxlitlanadi, 10–60 daqiqa oralig'ida.
 *
 *   ≤ 20 ta → 10 daq · 40 ta → 15 daq · 100 ta → 30 daq · ≥ 220 ta → 60 daq
 *
 * Uzun oyna xavfsiz: ruxsat sahifaga bog'langan, sahifa yopilsa heartbeat
 * to'xtaydi va sessiya 60 s da o'ladi (`MARKET_HANDOVER_HEARTBEAT_GRACE_MS`).
 */
export const MARKET_HANDOVER_AUTH_BASE_MS = 5 * 60 * 1000;
/** Har bir kutayotgan posilka uchun qo'shiladigan vaqt. */
export const MARKET_HANDOVER_AUTH_PER_ORDER_MS = 15 * 1000;
/** Eng qisqa oyna — avvalgi doimiy 10 daqiqa (kichik partiya qisqarmaydi). */
export const MARKET_HANDOVER_AUTH_MIN_MS = 10 * 60 * 1000;
/** Eng uzun oyna — 60 daqiqa. */
export const MARKET_HANDOVER_AUTH_MAX_MS = 60 * 60 * 1000;

/** Kutayotgan posilkalar soniga qarab topshirish oynasi (ms). */
export function handoverAuthTtlMs(awaitingCount: number): number {
  const count =
    Number.isFinite(awaitingCount) && awaitingCount > 0
      ? Math.floor(awaitingCount)
      : 0;
  const raw =
    MARKET_HANDOVER_AUTH_BASE_MS + count * MARKET_HANDOVER_AUTH_PER_ORDER_MS;
  const minutes = Math.ceil(raw / 60_000) * 60_000;
  return Math.min(
    MARKET_HANDOVER_AUTH_MAX_MS,
    Math.max(MARKET_HANDOVER_AUTH_MIN_MS, minutes),
  );
}

/**
 * Heartbeat yo'qolishiga beriladigan muhlat — 60 s.
 *
 * Ruxsat topshirish SAHIFASIGA bog'langan: sahifadan chiqilsa `release`
 * chaqirig'i sessiyani yopadi. Lekin brauzer qulasa yoki tarmoq uzilsa
 * `release` KELMAYDI — shuning uchun sahifa har 30 s da `heartbeat` yuboradi
 * va bu muhlatdan uzoq jim qolgan sessiya o'lik hisoblanadi.
 */
export const MARKET_HANDOVER_HEARTBEAT_GRACE_MS = 60 * 1000;

/** Sahifa heartbeat yuborish davri (client uchun; javobda qaytariladi). */
export const MARKET_HANDOVER_HEARTBEAT_INTERVAL_MS = 30 * 1000;

/** PIN'ni topishga urinishlar chegarasi — keyin sessiya yopiladi. */
export const MARKET_HANDOVER_PIN_MAX_ATTEMPTS = 5;

/**
 * Shikastlangan posilka yorlig'i uchun YOPIQ sabab ro'yxati.
 *
 * Market QR'i bilan ochilgan sessiya ICHIDA, posilkaning o'z QR'i
 * o'qilmasa — xodim uni qo'lda belgilaydi. Bu market ruxsatini EMAS,
 * faqat posilka yorlig'ini chetlab o'tadi.
 *
 * ⚠️ Ro'yxat YOPIQ (`@IsIn`) — erkin matn bo'lsa "sabab" maydoni
 * ma'nosini yo'qotadi va hisobotda guruhlab bo'lmaydi. Client AYNAN shu
 * qiymatlarni yuboradi (tarjima qilingan yorliqni EMAS).
 */
export const MARKET_HANDOVER_MANUAL_REASONS = [
  'QR yirtilgan',
  "QR o'qilmayapti",
  "Yorliq yo'qolgan",
  'QR namlangan yoki xiralashgan',
] as const;

export const MARKET_HANDOVER_MANUAL_REASON_MAX_LENGTH = 80;

/**
 * SUPERADMIN: marketning HAMMA kutayotgan posilkasini bir martada topshirish
 * sababi — YOPIQ ro'yxat, hamma posilkaga BIR XIL yoziladi.
 *
 * ⚠️ NEGA KERAK. 2026-10-05 dan beri markaz qabul qilgan bekor posilka
 * avtomatik yopilmaydi — market ruxsati yoki offline akt bilan topshirilishi
 * shart. O'tish davrida ombordan marketga QO'LDA berilgan, lekin tizimga
 * yozilmagan yuzlab posilka «Markazda» qolib ketdi (prod, 2026-12-08: bitta
 * marketda 422 ta, 40 kunlik). Ularni bittalab skanerlash imkonsiz.
 *
 * Qiymatlar `order.market_handover_override_reason` (varchar 64) ga AYNAN
 * shu holda yoziladi — klient faqat ko'rinadigan yorlig'ini tarjima qiladi
 * (`MANUAL_OVERRIDE_REASONS` dagi naqsh).
 */
export const ADMIN_BULK_HANDOVER_REASONS = [
  'Avval qaytarilgan, tizimga yozilmagan',
  "Market vakili olib ketdi, QR/PIN yo'q",
  'Market bilan kelishuv (dalolatnoma)',
  'Boshqa sabab',
] as const;

export type AdminBulkHandoverReason =
  (typeof ADMIN_BULK_HANDOVER_REASONS)[number];

/** «Boshqa sabab» tanlansa izoh MAJBURIY. */
export const ADMIN_BULK_REASON_OTHER: AdminBulkHandoverReason = 'Boshqa sabab';
