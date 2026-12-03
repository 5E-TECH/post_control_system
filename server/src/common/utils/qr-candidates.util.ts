import { ConflictException } from '@nestjs/common';

/**
 * BIR XIL QR KODLI BUYURTMALARDAN TO'G'RISINI TANLASH.
 *
 * ⚠️ NEGA KERAK (2026-12-03 audit, data-4). `order.qr_code_token` NOYOB
 * EMAS (ataylab: tashqi sayt va marketplace buyurtmalarida token — hamkorning
 * o'z QR qiymati; ikki hamkor bir xil raqam ishlatishi, katta-kichik harf
 * farqi kichik harfga keltirilganda birlashishi mumkin). Skan qidiruvlari
 * esa `findOne` bilan IXTIYORIY bitta qatorni olardi: kuryer o'z posilkasini
 * "sizga tegishli emas" deb qabul qila olmas, admin skan sahifasida esa
 * boshqa do'konning buyurtmasi ochilib qolishi mumkin edi.
 *
 * Endi: barcha nomzodlar olinadi, chaqiruvchiga eng mosi (`rank` — kichigi
 * yaxshiroq) tanlanadi. Eng yaxshi darajada bittadan ko'p qolsa — taxmin
 * qilinmaydi, 409 bilan buyurtma raqamlari ko'rsatiladi.
 */

/** Bir so'rovda ko'rib chiqiladigan nomzodlar soni (to'qnashuv kam uchraydi). */
export const QR_CANDIDATE_LIMIT = 10;

export function pickQrCandidate<T extends { order_number?: number | null }>(
  candidates: T[],
  rank: (candidate: T) => number,
  options: {
    /** Shu darajadan yomonroq guruhda tenglik bo'lsa ham xato bermasin. */
    tieAllowedFromRank?: number;
  } = {},
): T | null {
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];

  const ranked = candidates.map((c) => ({ c, r: rank(c) }));
  const best = Math.min(...ranked.map((x) => x.r));
  const top = ranked.filter((x) => x.r === best).map((x) => x.c);
  if (top.length === 1) return top[0];

  if (
    options.tieAllowedFromRank !== undefined &&
    best >= options.tieAllowedFromRank
  ) {
    return top[0];
  }

  const numbers = top
    .map((o) => (o.order_number != null ? `#${o.order_number}` : null))
    .filter(Boolean)
    .join(', ');
  throw new ConflictException(
    `Bu QR kod bir nechta buyurtmada bor${numbers ? ` (${numbers})` : ''}. ` +
      "Buyurtmani raqami bo'yicha qidiring.",
  );
}
