import { config } from 'dotenv';
config();

/**
 * BREND NOMI — bitta backend ikki loyihada ishlaydi (ega, 2026-12-09):
 * BeePost (asosiy server) va Rizo (alohida server, yangi dizayn).
 *
 * Foydalanuvchiga ko'rinadigan barcha nom shu yerdan olinadi: bot
 * salomlashuvlari, chek sarlavhasi va logotip yonidagi yozuv, Carrier API
 * hujjatlari va xatolari, Elchi'da ochiladigan market akkaunti nomi.
 *
 * Sukut — `BeePost`. Rizo serverida `.env` ga `BRAND_NAME=Rizo` yoziladi.
 *
 * ⚠️ Modul yuklanganda BIR MARTA o'qiladi (Swagger dekoratorlari ham shu
 * paytda hisoblanadi) — o'zgartirgach serverni qayta ishga tushiring.
 * `docs/carrier-openapi.json` sukut nom bilan yaratiladi (drift testi).
 */
export const BRAND_NAME = String(process.env.BRAND_NAME ?? '').trim() || 'BeePost';

/** Chekdagi logotip yonidagi katta harfli yozuv (`BEEPOST` / `RIZO`). */
export const BRAND_UPPER = BRAND_NAME.toUpperCase();
