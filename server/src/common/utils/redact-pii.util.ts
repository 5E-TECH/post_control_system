/**
 * JURNALGA YOZISHDAN OLDIN MIJOZ MA'LUMOTINI YASHIRISH.
 *
 * ⚠️ 2026-12-03 audit (integrations-13 / ops-13): LDG 422 xatosida yuborilgan
 * so'rovning to'liq tanasi (qabul qiluvchining ismi, telefoni, manzili) va
 * webhook ma'lumoti jurnalga yozilardi. Jurnal fayllari bazadan ko'ra
 * kamroq himoyalangan va uzoqroq saqlanadi.
 *
 * Tuzilma (kalitlar, sonlar, holatlar) saqlanadi — 422 dagi qaysi maydon
 * noto'g'ri ekanini topish uchun shu yetarli; shaxsiy qiymatlar `***` ga
 * almashtiriladi.
 */
const PII_KEY =
  /(name|phone|tel|address|street|house|apartment|landmark|comment|note|passport|email)/i;

export function redactPii(value: unknown, depth = 0): unknown {
  if (depth > 8 || value == null) return value;
  if (Array.isArray(value)) return value.map((v) => redactPii(v, depth + 1));
  if (typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] =
      PII_KEY.test(k) && v != null && typeof v !== 'object'
        ? '***'
        : redactPii(v, depth + 1);
  }
  return out;
}

/** `JSON.stringify(redactPii(x))` — jurnal satri uchun qisqa yozuv. */
export function redactedJson(value: unknown, maxChars?: number): string {
  const text = JSON.stringify(redactPii(value)) ?? '';
  return maxChars ? text.slice(0, maxChars) : text;
}
