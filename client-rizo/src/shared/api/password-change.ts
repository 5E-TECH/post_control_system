/**
 * Birinchi kirishda parolni majburiy almashtirish
 * (server: `FEATURE_FORCE_PASSWORD_CHANGE`, `password-change.util.ts`).
 *
 * Parolni admin (market, bot) qo'ygan foydalanuvchining parol sessiyasida
 * server profil, `PATCH user/self` va chiqishdan boshqa hamma so'rovga
 * 403 `{ code: "PASSWORD_CHANGE_REQUIRED" }` qaytaradi. Klient buni
 * `profile.must_change_password` dan biladi; sessiya davomida admin
 * parolni reset qilsa — interceptor shu hodisani yuboradi va `Auth`
 * «Yangi parol o'rnating» ekranini ochadi.
 */
export const PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";
export const PASSWORD_CHANGE_EVENT = "bp:password-change-required";

export const isPasswordChangeRequired = (status?: number, data?: unknown) =>
  status === 403 &&
  (data as { code?: unknown } | undefined)?.code === PASSWORD_CHANGE_REQUIRED;

export const notifyPasswordChangeRequired = () => {
  window.dispatchEvent(new Event(PASSWORD_CHANGE_EVENT));
};
