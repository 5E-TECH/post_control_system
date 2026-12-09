import config from 'src/config';

/**
 * Elchi loyiha flaglari (docs/BEEPOST-RIZO-QOIDALARI.md) — sukut o'chiq,
 * o'chiq holatda tizim avvalgidek (Beepost). Har chaqiruvda o'qiladi —
 * testlar almashtira oladi.
 */
export function isElchiAutoReversalEnabled(): boolean {
  return config.FEATURE_ELCHI_AUTO_REVERSAL === true;
}

export function isElchiCancelExtraCostEnabled(): boolean {
  return config.FEATURE_ELCHI_CANCEL_EXTRA_COST === true;
}
