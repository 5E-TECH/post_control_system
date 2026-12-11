import { BaseEntity } from 'src/common/database/BaseEntity';
import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { OrderEntity } from './order.entity';
// MUHIM: null-SAQLOVCHI transformer (`bigintTransformer`), `bigintTransformerNonNull`
// EMAS. nonNull variant null → 0 yozadi va bu "IS NOT NULL" filtrlarini buzadi —
// LDG'da aynan shu tuzoq `mismatch_at` ustunida har shipmentni "nomuvofiq" deb
// ko'rsatgan edi. Shu xatoni takrorlamaymiz.
import { bigintTransformer } from 'src/common/database/bigint.transformer';

/**
 * Elchi'dagi posilkaning bizning buyurtma bilan bog'lanishi.
 * Har buyurtma uchun ko'pi bilan bitta yozuv (`order_id` unique).
 */
@Entity('elchi_shipment')
@Unique('UQ_ELCHI_SHIPMENT_ORDER', ['order_id'])
@Index('IDX_ELCHI_SHIPMENT_REMOTE_ID', ['elchi_shipment_id'])
@Index('IDX_ELCHI_SHIPMENT_STATUS', ['elchi_status'])
@Index('IDX_ELCHI_SHIPMENT_LAST_SYNCED', ['last_synced_at'])
export class ElchiShipmentEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  order_id: string;

  /**
   * Oxirgi jo'natish urinishidagi pochta id'si. Buyurtma qaytarilib qayta
   * jo'natilsa yangi post bilan keladi — post farqi "yangi urinish" belgisi.
   */
  @Column({ type: 'uuid', nullable: true })
  post_id: string | null;

  /**
   * Elchi tomonidagi posilka id'si (`POST /partner/shipments` javobidagi
   * `shipment_id`). Elchi'da bu bigint, bizda VARCHAR sifatida saqlanadi —
   * keyingi chaqiruvlar (`GET /partner/shipments/:id`, `.../cancel`) aynan shu
   * id bilan ishlaydi, `external_order_id` bilan EMAS.
   */
  @Column({ type: 'varchar', nullable: true })
  elchi_shipment_id: string | null;

  /**
   * Elchi posilkani YARATGANDA olgan qop (`batch_ref` — pochta id'si).
   *
   * ⚠️ Qayta jo'natishda TOZALANMAYDI (`post_id` dan farqi shu). Elchi
   * `external_order_id` bo'yicha idempotent: ikkinchi pochtada mavjud
   * posilkani eski qopi bilan qaytaradi. Idempotent javobda bu qiymat yangi
   * qopdan farq qilsa — nomuvofiqlik (koordinator review SF12). NULL —
   * noma'lum yoki qopsiz yaratilgan.
   */
  @Column({ type: 'varchar', nullable: true })
  elchi_batch_ref: string | null;

  /**
   * QISMAN SOTUVDAN QOLGAN QISM (Elchi E6). Qolgan qism Elchi'da alohida
   * bekor posilka bo'ladi va Rizo'da bola buyurtma (`parent_order_id`) bilan
   * kuzatiladi — bu ustun ASL posilka qatorining `id`'si. NULL — oddiy
   * (biz jo'natgan) posilka.
   *
   * Bunday qatorlar jo'natilgan posilka emas: «Jo'natilgan» va «pul
   * ma'lumoti kelmagan» sanoqlariga kirmaydi, solishtiruv (`GET`) ularni
   * so'ramaydi — Elchi Partner API qolgan qism id'sini bilmaydi.
   */
  @Column({ type: 'uuid', nullable: true })
  remainder_of_shipment_id: string | null;

  /** Elchi bergan QR token (kuzatuv/solishtirish uchun). */
  @Column({ type: 'varchar', nullable: true })
  qr_code_token: string | null;

  /** Elchi'ning oxirgi qayd etilgan statusi (ularning `Order_status` qiymati). */
  @Column({ type: 'varchar', nullable: true })
  elchi_status: string | null;

  @Column({
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  elchi_status_changed_at: number | null;

  // ===== PUL =====

  /**
   * Biz Elchi'ga "shu summani yig'" deb aytgan qiymat (`cod_amount`).
   * Solishtirish uchun saqlanadi.
   */
  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  cod_amount_sent: string;

  /**
   * Elchi webhookida qaytgan summa.
   *
   * ⚠️ DIQQAT (M2). Elchi buni "yig'ilgan pul" deb ataydi, lekin amalda u
   * O'ZINING TARIFINI AYIRGANDAN KEYINGI summa (`total_price − marketTariff`),
   * ya'ni market balansiga tushadigan NET qiymat — kuryer mijozdan olgan
   * GROSS pul EMAS. Shu bois `cod_amount_sent` bilan ayirmasi Elchi tarifiga
   * teng bo'lishi kutiladi. Hisob-kitob paneli aynan shuni ko'rsatadi va
   * pilotning asosiy tekshiruvi shu (qabul mezoni №12).
   */
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  cod_collected_reported: string | null;

  /**
   * HAQIQIY yig'ilgan naqd — Elchi `collected_from_customer` da yuboradi.
   *
   * ⚠️ NEGA YANGI USTUN KERAK BO'LDI (audit M2). Yuqoridagi
   * `cod_collected_reported` nomi YOLG'ON: Elchi u yerga `order.paid_amount`
   * ni soladi, ya'ni market qarzining avto-to'langan qismini, va oddiy
   * sotuvda u 0. Biz esa uni "Elchi yig'gan pul" deb panelda ko'rsatardik —
   * shuning uchun "Elchi bizga qarz" MANFIY, "Elchi ushlagan" esa tarif
   * o'rniga BUTUN COD chiqardi.
   *
   * ⚠️ `null` MA'NOLI: Elchi bu maydonni hali yubormagan (eski posilka) yoki
   * buyurtma hali sotilmagan. 0 ga aylantirilmaydi.
   */
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  collected_from_customer_reported: string | null;

  /**
   * Elchi ushlab qolgan tarif — `elchi_fee` maydonidan.
   *
   * Ilgari bu qiymat AYIRMA bilan taxmin qilinardi (`jo'natilgan − yig'ilgan`)
   * va yig'ilgan 0 bo'lgani uchun butun COD chiqardi. Endi Elchi tarifning
   * SOTUVDA ISHLATILGAN snapshotini o'zi aytadi.
   */
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  elchi_fee_reported: string | null;

  /**
   * KURYER HAQQI (extra_cost) — Elchi sotuvda yozgan qo'shimcha xarajat.
   *
   * Asosiy kassaga TEGMAYDI: marketdan yechilib kuryerga beriladi. Hisob-kitobda
   * "Elchi bizga qarz" dan AYIRILADI — chunki yig'ilgan naqdning bu qismi
   * kuryerga extra_cost sifatida ketadi, market ushlab qoladi (ShM3oBjJ).
   */
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  extra_cost_reported: string | null;

  /**
   * QO'SHIMCHA XARAJATNING RIZO'DA HAL QILINGAN QISMI (pul-1, 2026-12-09).
   *
   * Ega qarori: Elchi bekor/sotuvda yozgan qo'shimcha xarajatni SOTUVCHI
   * to'laydi. Elchi `extra_cost` ni YAKUNIY jami summa sifatida yuboradi
   * (`sold` / `cancelled` / qaytish webhooki, GET). Rizo shu ustunda
   * sotuvchidan allaqachon yechilgan (yoki chegaradan oshib operatorga
   * topshirilgan) summani saqlaydi va faqat FARQNI yechadi — takror yoki
   * tartibsiz kelgan hodisa ikki marta yechmaydi.
   *
   * NULL — eski qator (bu ustundan oldin qo'llangan): avtomatik yechilmaydi,
   * aks holda reliz paytida o'tgan bekorlar uchun jimgina pul ko'chardi.
   *
   * ⚠️ `update: false` (koordinator review, blocker): `save()` va
   * `repo.update()` bu ustunni YOZMAYDI. Faqat xom SQL bilan, pul yozilgan
   * tranzaksiyaning o'zida yoziladi — Elchi amali (`recordExtraCostSettled`)
   * va farqni yechishdagi shartli `claim`. Sabab: hodisa boshida o'qilgan
   * eski qiymat keyingi to'liq `save()` da qayta yozilib, farq sotuvchidan
   * ikkinchi marta yechilardi.
   */
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    nullable: true,
    update: false,
  })
  extra_cost_settled: string | null;

  // ===== JO'NATISH HOLATI =====

  @Column({ type: 'int', default: 0 })
  send_attempts: number;

  @Column({ type: 'text', nullable: true })
  last_error: string | null;

  /** Idempotentlik uchun oxirgi so'rov kaliti (Elchi tomonda `external_order_id`). */
  @Column({ type: 'varchar', nullable: true })
  last_request_id: string | null;

  // ===== NOMUVOFIQLIK =====

  /**
   * Elchi terminal status yubordi-yu, bizda buyurtma boshqa terminal holatda
   * edi (masalan Elchi "yetkazildi", bizda allaqachon "bekor qilingan").
   * Bu real biznes nomuvofiqligi — admin panel shu maydon orqali topadi.
   */
  @Column({
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  mismatch_at: number | null;

  @Column({ type: 'text', nullable: true })
  mismatch_reason: string | null;

  /**
   * QO'LLANMAGAN TERMINAL AMAL (holat-1 / pul-7 / qaytish-8, 2026-12-09).
   *
   * `elchi_status` Elchi'dan kelgan ZAHOTI yoziladi (`closed` ma'nosi oldingi
   * statusga bog'liq — uni yo'qotmaslik kerak). Lekin Rizo amali
   * (`sell` / `cancel` / `return` / `rollback`) yiqilsa, status allaqachon
   * yangi bo'lib qolardi va solishtiruv «o'zgarmagan» deb qayta urinmasdi.
   *
   * Amal boshlanishidan OLDIN shu ustunga yoziladi va faqat aniq natijadan
   * (qo'llandi / kerak emas / nomuvofiqlik) keyin tozalanadi. Bo'sh bo'lmasa
   * solishtiruv posilkani (terminal statusda bo'lsa ham) qayta oladi va shu
   * amalni yana bajaradi.
   */
  @Column({ type: 'varchar', length: 16, nullable: true })
  elchi_pending_action: string | null;

  /**
   * Solishtiruvchi CRON bu posilkani Elchi bilan oxirgi marta tekshirgan vaqt.
   * Status o'zgarmasa ham yangilanadi — shu orqali CRON eng eski tekshirilganini
   * birinchi olib, hamma posilkani navbatma-navbat qamrab oladi va hech biri
   * "qolib ketmaydi".
   */
  @Column({
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  last_synced_at: number | null;

  @ManyToOne(() => OrderEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: OrderEntity;
}
