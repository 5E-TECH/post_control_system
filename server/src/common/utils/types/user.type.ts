import { Status } from 'src/common/enums';

export interface JwtPayload {
  id: string;
  role: string;
  status: Status;
  /**
   * Sessiya qaysi yo'l bilan ochilgan. `telegram` — parolsiz Telegram
   * kirishi (`loginTelegram`, bot). Yo'q — telefon + parol (yoki refresh).
   * Parolni majburiy almashtirish faqat parol sessiyasiga qo'llanadi
   * (`password-change.util.ts`).
   */
  via?: 'telegram';
}
