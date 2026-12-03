import { BaseEntity } from 'src/common/database/BaseEntity';
import { Check, Column, Entity } from 'typeorm';

/**
 * Telegram bot sozlamasi — har bot turi (`notify` | `order`) uchun BITTA qator.
 *
 * Superadmin «Sozlamalar → Telegram botlar» sahifasidan tokenni almashtiradi
 * va botni yoqadi/o'chiradi — serverga kirib `.env` ni o'zgartirish va qayta
 * deploy qilish shart emas.
 *
 * ORQAGA MOSLIK: qator yo'q yoki `token` bo'sh bo'lsa env (`BOT_TOKEN`,
 * `ORDER_BOT_TOKEN`) ishlatiladi; qator yo'q bo'lsa bot YOQILGAN hisoblanadi.
 * Ya'ni hech narsa sozlanmagan prod avvalgidek ishlayveradi.
 *
 * ⚠️ `token` HECH QACHON brauzerga qaytmaydi — faqat `token_set` va oxirgi
 * 4 belgi (`TelegramBotsService.toPublic`). LDG/Elchi kalitlari kabi oddiy
 * matn sifatida saqlanadi (server `.env` idagi bilan bir xil himoya darajasi).
 */
@Entity('telegram_bot_settings')
@Check('CHK_TELEGRAM_BOT_SETTINGS_KIND', `"kind" IN ('notify', 'order')`)
export class TelegramBotSettingEntity extends BaseEntity {
  /** `notify` — guruh xabarnoma boti, `order` — buyurtma boti. */
  @Column({ type: 'varchar', length: 32, unique: true })
  kind: string;

  /** Platformadan kiritilgan token; `null` → env tokeni ishlatiladi. */
  @Column({ type: 'text', nullable: true })
  token: string | null;

  /** `false` — bot xabar qabul qilmaydi va yubormaydi. */
  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;
}
