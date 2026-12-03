/**
 * Integratsiyani BRAUZERGA qaytarishdan oldin maxfiy maydonlarni olib tashlaydi.
 *
 * ⚠️ Avval `GET /external-integration/active` (REGISTRATOR ham ko'radi),
 * `GET /external-integration`, `/:id`, `/slug/:slug` hamda create/update
 * javoblari hamkorning `api_key`, `api_secret` va `password` ini ochiq
 * qaytarardi (2026-12-03 audit, security-4). Omborchi yoki uning
 * kompyuteriga kirgan begona odam hamkor tizimiga kompaniya nomidan kira
 * olardi; xodim ishdan ketsa ham kalitlar uning qo'lida qolardi.
 *
 * Endi qiymat o'rniga faqat «kiritilgan / kiritilmagan» belgisi qaytadi
 * (`*_set`). Tahrirlash formasida bo'sh qoldirilgan maydon yuborilmaydi va
 * eski qiymat saqlanib qoladi. LDG/Elchi/marketplace sozlamalari ham xuddi
 * shu usulda ishlaydi.
 *
 * Ichki xizmatlar (`external-proxy`, sync worker) servisdan to'liq entity
 * oladi — bu funksiya faqat controller javobida ishlatiladi.
 */
export const INTEGRATION_HIDDEN_FIELDS = [
  'api_key',
  'api_secret',
  'password',
] as const;

type HiddenField = (typeof INTEGRATION_HIDDEN_FIELDS)[number];

export type PublicIntegration<T> = Omit<T, HiddenField> & {
  api_key_set: boolean;
  api_secret_set: boolean;
  password_set: boolean;
};

export function toPublicIntegration<
  T extends Partial<Record<HiddenField, unknown>>,
>(integration: T): PublicIntegration<T> {
  const { api_key, api_secret, password, ...rest } = integration;
  return {
    ...rest,
    api_key_set: Boolean(api_key),
    api_secret_set: Boolean(api_secret),
    password_set: Boolean(password),
  };
}

/** `successRes(...)` javobining `data` qismini (bitta yoki massiv) tozalaydi. */
export function publicIntegrationResponse<R>(res: R): R {
  const body = res as unknown as { data?: unknown };
  if (!body || typeof body !== 'object' || body.data == null) return res;
  const data = Array.isArray(body.data)
    ? body.data.map((i) => toPublicIntegration(i as object))
    : toPublicIntegration(body.data as object);
  return { ...(res as object), data } as R;
}
