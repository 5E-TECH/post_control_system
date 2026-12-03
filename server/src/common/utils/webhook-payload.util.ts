/**
 * Imzosi tasdiqlanmagan so'rov uchun jurnalga yoziladigan qisqa parcha.
 * To'liq tana (5 MB gacha bo'lishi mumkin edi) saqlanmaydi.
 */
export const INVALID_PAYLOAD_PREVIEW_CHARS = 2_000;
export function truncatedPayload(rawBody: string): Record<string, unknown> {
  const text = String(rawBody ?? '');
  return {
    _truncated: text.length > INVALID_PAYLOAD_PREVIEW_CHARS,
    size: text.length,
    preview: text.slice(0, INVALID_PAYLOAD_PREVIEW_CHARS),
  };
}
