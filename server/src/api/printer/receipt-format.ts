/**
 * CHEK MATNLARINI FORMATLASH — HTML (A4) va termal PDF uchun bitta manba.
 * Faqat ko'rinish: qiymatlar o'zgarmaydi.
 */

/** O'zbekistonda yozgi vaqt yo'q (1992 dan) — Toshkent doim UTC+5. */
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Bo'linmaydigan bo'shliq — summa va sana qator chetida bo'linmasin. */
const NBSP = '\u00A0';

/** `998901234567` → `+998 (90) 123-45-67`; boshqa ko'rinish — o'zgarmaydi. */
export function formatReceiptPhone(phone: string | null | undefined): string {
  const raw = String(phone ?? '');
  const cleaned = raw.replace(/\D/g, '');
  if (cleaned.startsWith('998') && cleaned.length === 12) {
    return `+998 (${cleaned.slice(3, 5)}) ${cleaned.slice(5, 8)}-${cleaned.slice(8, 10)}-${cleaned.slice(10, 12)}`;
  }
  return raw;
}

/**
 * `12450000` → `12 450 000 so'm`. Avval `12,450,000` edi: O'zbekistonda
 * vergul — kasr ajratgichi, «285,000» ni 285 so'm deb o'qish mumkin.
 */
export function formatReceiptMoney(
  amount: number | string | null | undefined,
): string {
  const num = Math.round(Number(amount) || 0);
  const sign = num < 0 ? '-' : '';
  const digits = String(Math.abs(num)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${sign}${digits}${NBSP}so'm`;
}

/**
 * Sana `dd.mm.yyyy` — TOSHKENT vaqti bo'yicha. Avval server mintaqasida
 * (`toLocaleDateString`, UTC) olinardi: 00:00–05:00 orasida yaratilgan
 * buyurtma chekida kechagi sana chiqardi; `11/12/2026` ko'rinishi esa
 * oy/kun deb ham o'qilardi.
 */
export function formatReceiptDate(
  ms: number | string | null | undefined,
): string {
  const t = Number(ms) || Date.now();
  const d = new Date(t + TASHKENT_OFFSET_MS);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getUTCFullYear()}`;
}

/** Qoraqalpog'iston Respublikasi → Qoraqalpog'iston (chekda joy tejash). */
export function formatRegionName(regionName?: string | null): string {
  if (!regionName) return '';
  if (regionName.trim().startsWith('Qoraqal')) {
    return regionName.trim().split(' ')[0];
  }
  return regionName.trim();
}

/**
 * Mahsulotlar: `Nomi ×2, Boshqasi ×1`. Avval `Nomi-2` edi — `8/256-1`
 * kabi model nomlarida son nomning bir qismiday o'qilardi.
 */
export function formatReceiptProducts(
  items:
    | Array<{
        quantity?: number | null;
        product?: { name?: string | null } | null;
      }>
    | null
    | undefined,
): string {
  return (items || [])
    .map((i) => `${i.product?.name ?? 'N/A'}${NBSP}×${i.quantity ?? 1}`)
    .join(', ');
}
