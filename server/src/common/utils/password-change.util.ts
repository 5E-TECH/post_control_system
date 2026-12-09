import { ForbiddenException, SetMetadata } from '@nestjs/common';
import config from 'src/config';
import { JwtPayload } from './types/user.type';

/**
 * BIRINCHI KIRISHDA PAROLNI MAJBURIY ALMASHTIRISH
 * (`FEATURE_FORCE_PASSWORD_CHANGE`, ega 2026-12-09 — Rizo).
 *
 * ── QOIDA ───────────────────────────────────────────────────────────────
 *
 * Parolni foydalanuvchining O'ZI emas, boshqa odam qo'ysa (admin yaratdi
 * yoki almashtirdi, market operator ochdi, bot vaqtinchalik parol berdi),
 * bu parolni kamida yana bir kishi biladi. Shuning uchun
 * `users.must_change_password = true` bo'ladi va shu parol bilan ochilgan
 * sessiya foydalanuvchi o'z parolini qo'ymaguncha faqat oq ro'yxatdagi
 * endpointlarni (`@AllowPendingPasswordChange()`) chaqira oladi.
 *
 * ── TELEGRAM SESSIYASI ISTISNO ─────────────────────────────────────────
 *
 * `loginTelegram` / bot kirishi parol ishlatmaydi: shaxs Telegram imzosi
 * bilan isbotlanadi, ya'ni admin bilgan parol bu yo'lda hech narsa bermaydi.
 * Bloklansa, yangi market/operator Telegram'da buyurtma bera olmay qolardi.
 * Bunday token `via: 'telegram'` bilan belgilanadi va guard uni o'tkazadi.
 *
 * ⚠️ `POST /user/telegram/link` oq ro'yxatga KIRITILMAGAN — aks holda
 * vaqtinchalik parolni bilgan odam O'Z Telegram'ini bog'lab, keyin
 * Telegram orqali (istisno yo'li) to'liq kirib olardi.
 */

export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED';
export const PASSWORD_CHANGE_REQUIRED_MESSAGE =
  "Davom etish uchun avval yangi parol o'rnating";

export const ALLOW_PENDING_PASSWORD_CHANGE_KEY = 'allowPendingPasswordChange';

/**
 * Parol almashtirilishi kutilayotgan sessiyaga ham ochiq endpoint:
 * profil, `PATCH /user/self`, chiqish. Boshqa joyga QO'YMANG.
 */
export const AllowPendingPasswordChange = () =>
  SetMetadata(ALLOW_PENDING_PASSWORD_CHANGE_KEY, true);

/** Flag har chaqiruvda o'qiladi — testlar almashtira oladi. */
export function isForcePasswordChangeEnabled(): boolean {
  return config.FEATURE_FORCE_PASSWORD_CHANGE === true;
}

/**
 * Parol yozilayotgan qatorga qo'shiladigan maydon.
 *
 * `actorId` — parolni kim qo'ymoqda; `targetId` — kimning paroli (yangi
 * foydalanuvchida hali yo'q). Admin O'Z parolini admin formasi orqali
 * almashtirsa (`actorId === targetId`) talab yoqilmaydi.
 *
 * Flag o'chiq bo'lsa bo'sh obyekt: ustunga UMUMAN tegilmaydi.
 */
export function mustChangePasswordFields(
  actorId: string | undefined,
  targetId?: string,
): { must_change_password?: boolean } {
  if (!isForcePasswordChangeEnabled()) return {};
  return { must_change_password: !actorId || actorId !== targetId };
}

/** Shu sessiya parol almashtirish kutilgani uchun cheklanganmi. */
export function isPasswordChangePending(
  mustChangePassword: boolean | null | undefined,
  payload?: Pick<JwtPayload, 'via'> | null,
): boolean {
  return (
    isForcePasswordChangeEnabled() &&
    mustChangePassword === true &&
    payload?.via !== 'telegram'
  );
}

export function passwordChangeRequiredError(): ForbiddenException {
  return new ForbiddenException({
    statusCode: 403,
    code: PASSWORD_CHANGE_REQUIRED,
    message: PASSWORD_CHANGE_REQUIRED_MESSAGE,
  });
}
