import { truncatedPayload } from 'src/common/utils/webhook-payload.util';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'crypto';
import { ElchiConfigEntity } from 'src/core/entity/elchi-config.entity';
import { ElchiShipmentEntity } from 'src/core/entity/elchi-shipment.entity';
import { ElchiWebhookLogEntity } from 'src/core/entity/elchi-webhook-log.entity';
import { ElchiSettlementPaymentEntity } from 'src/core/entity/elchi-settlement-payment.entity';
import { OrderService } from '../order/order.service';
import { verifyElchiSignature } from './utils/elchi-signature.util';
import {
  elchiStatusHasNoSale,
  elchiStatusLabel,
  isElchiSaleRollback,
  mapElchiStatus,
  normalizeElchiStatus,
} from './utils/elchi-status.mapper';
import { ElchiApiService } from './elchi-api.service';
import { OrderEntity } from 'src/core/entity/order.entity';
import { UserEntity } from 'src/core/entity/users.entity';
import { Order_status } from 'src/common/enums';
import {
  elchiExpectedTariff,
  elchiMoneyIssue,
  elchiSaleMoneyRecheckNeeded,
  type ElchiSaleMoneyPrior,
} from './utils/elchi-money-check';
import {
  ElchiWebhookPayload,
  ElchiWebhookStatus,
} from './dto/elchi-webhook.dto';
import { BRAND_NAME } from 'src/config/brand';

export interface ProcessElchiWebhookArgs {
  rawBody: string;
  signatureHeader: string;
}

export interface ProcessElchiWebhookResult {
  http_status: number;
  message: string;
}

@Injectable()
export class ElchiWebhookService {
  private readonly logger = new Logger(ElchiWebhookService.name);

  constructor(
    @InjectRepository(ElchiConfigEntity)
    private readonly configRepo: Repository<ElchiConfigEntity>,
    @InjectRepository(ElchiShipmentEntity)
    private readonly shipmentRepo: Repository<ElchiShipmentEntity>,
    @InjectRepository(ElchiWebhookLogEntity)
    private readonly logRepo: Repository<ElchiWebhookLogEntity>,
    @InjectRepository(ElchiSettlementPaymentEntity)
    private readonly settlementRepo: Repository<ElchiSettlementPaymentEntity>,
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly orderService: OrderService,
    private readonly api: ElchiApiService,
  ) {}

  /**
   * Elchi webhookini qabul qiladi va ishlaydi.
   *
   * TARTIB MUHIM:
   *   1. imzo XOM tana ustidan tekshiriladi (parse qilishdan OLDIN);
   *   2. tana parse qilinadi va `event_id` olinadi;
   *   3. jurnalga insert — takror bo'lsa unique violation (`event_id` PK);
   *   4. posilka yangilanadi, status moslanadi, terminal amal bajariladi;
   *   5. jurnal yozuvi yakuniy holat bilan yangilanadi.
   *
   * HTTP javob har doim ma'noli: 401 (imzo), 200 (qabul/skip/takror).
   * Elchi 2xx bo'lmasa qayta yuboradi (outbox retry) — shu bois vaqtinchalik
   * xatoda 500 qaytarish TO'G'RI: Elchi qayta urinadi.
   */
  async process(
    args: ProcessElchiWebhookArgs,
  ): Promise<ProcessElchiWebhookResult> {
    const config = await this.configRepo.findOne({
      where: {},
      order: { created_at: 'ASC' },
    });

    if (!config) {
      this.logger.warn("Elchi webhook keldi, lekin sozlama yo'q");
      return { http_status: 200, message: "Sozlama yo'q — e'tiborsiz" };
    }

    // ===== 1. IMZO (xom tana ustidan) =====
    const verify = verifyElchiSignature(
      args.rawBody,
      args.signatureHeader,
      config.webhook_secret,
      config.webhook_secret_previous,
    );

    const payload = this.safeParse(args.rawBody);

    if (!verify.valid) {
      this.logger.warn(`Elchi webhook imzo xatosi: ${verify.reason}`);
      await this.writeLog({
        payload,
        rawBody: args.rawBody,
        signatureValid: false,
        status: 'invalid_signature',
        errorMessage: verify.reason ?? null,
      });
      return { http_status: 401, message: `Imzo xato: ${verify.reason}` };
    }
    if (verify.usedPreviousSecret) {
      this.logger.warn(
        'Elchi webhook ESKI sekret bilan tasdiqlandi — rotatsiyani yakunlang',
      );
    }

    // Master/webhook kaliti o'chirilgan bo'lsa: imzoni tasdiqladik (bu haqiqiy
    // Elchi so'rovi), lekin holatni O'ZGARTIRMAYMIZ. 200 qaytaramiz — aks holda
    // Elchi cheksiz qayta yuboradi.
    if (!config.is_active || !config.webhook_enabled) {
      await this.writeLog({
        payload,
        rawBody: args.rawBody,
        signatureValid: true,
        status: 'skipped',
        errorMessage: "integratsiya yoki webhook o'chirilgan",
      });
      return { http_status: 200, message: "O'chirilgan — e'tiborsiz" };
    }

    /**
     * SINOV WEBHOOKI (`webhook.test`).
     *
     * Elchi adminidagi "sinov yuborish" tugmasi shu hodisani yuboradi. Uning
     * maqsadi zanjirni tekshirish: manzil yetib boradimi, imzo mos keladimi.
     * Buyurtma bilan hech qanday aloqasi yo'q.
     *
     * ⚠️ Bu shoxcha IMZO TEKSHIRUVIDAN KEYIN turadi — aks holda imzosiz
     * so'rov ham "sinov" deb o'zini tanitib, javob olishi mumkin edi.
     *
     * Aniq javob qaytaramiz: ilgari bunday hodisa "posilka topilmadi"
     * deb yopilardi va operator sinov O'TDIMI yoki imzo xatoligi bordimi —
     * ajrata olmasdi.
     */
    if (String(payload.event ?? '') === 'webhook.test') {
      await this.writeLog({
        payload,
        rawBody: args.rawBody,
        signatureValid: true,
        status: 'success',
        errorMessage: null,
      });
      this.logger.log(
        `Elchi sinov webhooki qabul qilindi (event_id=${payload.event_id ?? '-'})`,
      );
      return {
        http_status: 200,
        message:
          "Sinov webhooki qabul qilindi — imzo to'g'ri, zanjir ishlayapti",
      };
    }

    // ===== 2. HODISA ID (takror himoyasi kaliti) =====
    const { eventId, synthesized } = this.resolveEventId(payload, args.rawBody);

    // ===== 3. JURNALGA INSERT — takrorni shu yerda tutamiz =====
    /**
     * ⚠️ `insert`, `save` EMAS (2026-12-03 audit, integrations-6).
     *
     * `save()` PK bo'yicha avval SELECT qiladi va qator bo'lsa UPDATE
     * qiladi — unique violation HECH QACHON chiqmasdi, ya'ni pastdagi takror
     * himoyasi umuman ishlamasdi: Elchi bir hodisani qayta yuborsa, u qayta
     * bajarilardi (rollbackdan keyin eski "sotildi" kelsa buyurtma yana
     * sotilardi). `insert()` takror kalitda xato beradi.
     */
    let logRow: ElchiWebhookLogEntity;
    try {
      logRow = this.logRepo.create({
        event_id: eventId,
        synthesized_key: synthesized,
        event_type: payload.event ?? null,
        elchi_shipment_id:
          payload.shipment_id != null ? String(payload.shipment_id) : null,
        external_order_id: payload.external_order_id ?? null,
        elchi_status: payload.status ?? null,
        signature_valid: true,
        status: 'success',
        raw_payload: payload as unknown as Record<string, unknown>,
        received_at: Date.now(),
        processed_at: null,
      });
      // `insert` ning tipi jsonb (`raw_payload`) ni chuqur qisman tur deb
      // talqin qiladi — qiymat aynan entity, shuning uchun aniq tur beramiz.
      await this.logRepo.insert(
        logRow as QueryDeepPartialEntity<ElchiWebhookLogEntity>,
      );
    } catch (error) {
      if (!this.isUniqueViolation(error)) throw error;

      // Ayni `event_id` allaqachon bor. Agar oldingi urinish MUVAFFAQIYATSIZ
      // bo'lgan bo'lsa — qayta ishlashga ruxsat beramiz (aks holda vaqtinchalik
      // xato hodisani abadiy yo'q qilardi). Aks holda — haqiqiy takror.
      //
      // ⚠️ Imzosi XATO qator ham takror hisoblanmaydi: aks holda begona
      // odam haqiqiy hodisa id'si bilan soxta so'rov yuborib, kalitni oldindan
      // egallab qo'yardi va keyin kelgan HAQIQIY hodisa "takror" deb
      // tashlab yuborilardi.
      const existing = await this.logRepo.findOne({
        where: { event_id: eventId },
      });
      if (
        existing &&
        existing.status !== 'failed' &&
        existing.signature_valid !== false
      ) {
        return { http_status: 200, message: 'Takror (allaqachon ishlangan)' };
      }
      if (existing && existing.signature_valid === false) {
        // Soxta qatorni haqiqiy hodisa ma'lumoti bilan almashtiramiz.
        await this.logRepo.update({ event_id: eventId }, {
          signature_valid: true,
          status: 'success',
          error_message: null,
          event_type: payload.event ?? null,
          elchi_shipment_id:
            payload.shipment_id != null ? String(payload.shipment_id) : null,
          external_order_id: payload.external_order_id ?? null,
          elchi_status: payload.status ?? null,
          raw_payload: payload as unknown as Record<string, unknown>,
          received_at: Date.now(),
        } as never);
      }
      logRow =
        existing ??
        this.logRepo.create({
          event_id: eventId,
          received_at: Date.now(),
        } as ElchiWebhookLogEntity);
    }

    // ===== 4. ISHLASH =====
    try {
      // Qo'llashdan OLDINGI holat — sotuvdan sotuvga o'tishda pulni qayta
      // tekshirish kerakmi (SF5).
      const prior = await this.saleMoneyPrior(payload);
      const result = await this.applyStatusUpdate(config, payload);
      // Pul shartlari — webhook yo'lida ham (pul-2). Xatosi webhookni
      // yiqitmaydi: status allaqachon qo'llandi.
      const moneyIssue = await this.verifySaleMoneySafe(config, payload, prior);
      await this.logRepo.update(
        { event_id: eventId },
        {
          status: result.status,
          error_message:
            [result.note, moneyIssue ? `pul: ${moneyIssue}` : null]
              .filter(Boolean)
              .join(' | ') || null,
          processed_at: Date.now(),
        },
      );
      return { http_status: 200, message: result.message };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Elchi webhook ishlash xatosi: ${msg}`);
      await this.logRepo.update(
        { event_id: eventId },
        {
          status: 'failed' as ElchiWebhookStatus,
          error_message: msg.slice(0, 1000),
          processed_at: Date.now(),
        },
      );
      // 500 → Elchi outboxi qayta yuboradi; jurnal `failed` bo'lgani uchun
      // takror emas deb qabul qilinadi va qayta ishlanadi.
      return { http_status: 500, message: `Ishlash xatosi: ${msg}` };
    }
  }

  // ===================== ICHKI =====================

  /**
   * HISOB-KITOB TO'LOVINI QAYD ETISH (`settlement.payment`).
   *
   * Elchi bir marketga pul to'laganda yuboradi. Biz uni `elchi_settlement_payment`
   * daftariga AVTOMATIK yozamiz — ilgari faqat qo'lda kiritilardi va unutilsa
   * "Elchi bizga qarz" raqami abadiy noto'g'ri qolardi.
   *
   * ⚠️ BU KASSA EMAS. Daftar `cashbox_history`ga tegmaydi (entity izohiga
   * qarang) — faqat solishtirish uchun. "Elchi qancha to'ladi" shu yerdan
   * yig'iladi va qarz shunga qarab kamayadi.
   *
   * IDEMPOTENT: `external_payment_id` (Elchi to'lov id'si) NOYOB. Outbox retry
   * qilsa ham ikkinchi kelish jimgina rad etiladi.
   */
  private async recordSettlementPayment(
    payload: ElchiWebhookPayload,
  ): Promise<{ status: ElchiWebhookStatus; message: string; note?: string }> {
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        status: 'failed',
        message: "settlement.payment: summa musbat bo'lishi kerak",
        note: `amount=${String(payload.amount)}`,
      };
    }

    const paidAt = Number(payload.paid_at) || Date.now();
    // Kelajak sanani rad etamiz — aks holda qarzni BUGUN yolg'on kamaytirardi
    // (qo'lda kiritishdagi ayni qoida).
    if (paidAt > Date.now() + 60_000) {
      return {
        status: 'failed',
        message: "settlement.payment: to'lov sanasi kelajakda bo'lolmaydi",
        note: `paid_at=${paidAt}`,
      };
    }

    const externalPaymentId = String(payload.payment_id ?? '').trim() || null;

    try {
      await this.settlementRepo.save(
        this.settlementRepo.create({
          amount: amount.toFixed(2),
          paid_at: paidAt,
          note: payload.note ? String(payload.note) : 'Elchi avto (webhook)',
          external_payment_id: externalPaymentId,
          created_by: null,
        }),
      );
      this.logger.log(
        `Elchi hisob-kitob to'lovi qayd etildi: ${amount} so'm ` +
          `(payment_id=${externalPaymentId ?? '-'})`,
      );
      return {
        status: 'success',
        message: `Elchi to'lovi qayd etildi: ${amount} so'm`,
      };
    } catch (error) {
      // Ayni `external_payment_id` allaqachon bor — takror, xato emas.
      if (this.isUniqueViolation(error)) {
        return {
          status: 'success',
          message: "Takror to'lov (allaqachon qayd etilgan)",
        };
      }
      throw error;
    }
  }

  /**
   * SOTUV PUL TEKSHIRUVI — WEBHOOK YO'LI (pul-2, 2026-12-09).
   *
   * Ilgari narx/tarif solishtiruvi faqat reconcile'da va faqat status
   * o'zgarganda ishlardi. Webhook sozlangach `sold` / `paid` webhookdan
   * keladi, reconcile statusni teng ko'radi, `paid` esa terminal — tekshiruv
   * amalda o'lardi. Elchi tarifi bizdagidan farq qilsa, har sotuvda kuryer
   * kassasiga ortiqcha (yoki kam) yozilib, `mismatch_at` qo'yilmasdi.
   *
   * Qoida reconcile bilan AYNI (`elchiMoneyIssue`): Elchi'ning `elchi_fee`
   * (sotuv snapshoti) bizdagi `order.courier_tariff` bilan — kuryer
   * kassasiga aynan shu ayirilgan. Faqat Rizo'da sotuv QO'LLANGAN bo'lsa
   * (aks holda tarif hali yozilmagan).
   *
   * Nomuvofiqlik bo'lsa posilkaga yoziladi; avvalgi sabab bo'lsa — ustidan
   * yozilmaydi, qo'shib qo'yiladi. Matnni qaytaradi (jurnal uchun).
   */
  async verifySaleMoney(
    config: ElchiConfigEntity,
    payload: ElchiWebhookPayload,
    /**
     * Posilkaning qo'llashdan OLDINGI holati (SF5). Sotuvdan sotuvga o'tish
     * (`sold` → `paid`) pulni o'zgartirmasa tekshirilmaydi — operator yopgan
     * nomuvofiqlik qayta ochilmasin. Berilmasa — avvalgidek tekshiriladi.
     */
    prior?: ElchiSaleMoneyPrior | null,
  ): Promise<string | null> {
    const status = normalizeElchiStatus(String(payload.status ?? ''));
    if (!['sold', 'paid', 'partly_paid'].includes(status)) return null;
    if (
      prior &&
      !elchiSaleMoneyRecheckNeeded(prior, {
        collected_from_customer: payload.collected_from_customer,
        elchi_fee: payload.elchi_fee,
      })
    ) {
      return null;
    }

    const orderId = String(payload.external_order_id ?? '').trim();
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        orderId,
      )
    ) {
      return null;
    }

    const shipment = await this.shipmentRepo.findOne({
      where: { order_id: orderId },
    });
    if (!shipment) return null;

    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      select: [
        'id',
        'order_number',
        'total_price',
        'where_deliver',
        'courier_tariff',
        'status',
      ],
    });
    if (
      !order ||
      ![
        Order_status.SOLD,
        Order_status.PAID,
        Order_status.PARTLY_PAID,
      ].includes(order.status)
    ) {
      return null;
    }

    const courier =
      order.courier_tariff == null && config.elchi_courier_user_id
        ? await this.userRepo.findOne({
            where: { id: config.elchi_courier_user_id },
            select: ['id', 'tariff_home', 'tariff_center'],
          })
        : null;

    const issue = elchiMoneyIssue({
      orderNumber: order.order_number,
      bookedPrice: Number(order.total_price ?? 0),
      sentPrice: Number(shipment.cod_amount_sent ?? 0),
      remoteTotal: payload.total_price,
      elchiFee: payload.elchi_fee,
      collectedFromCustomer: payload.collected_from_customer,
      expectedTariff: elchiExpectedTariff(order, courier),
    });
    if (!issue) return null;

    const existing = String(shipment.mismatch_reason ?? '').trim();
    if (!existing.includes(issue)) {
      await this.shipmentRepo.update(
        { id: shipment.id },
        {
          mismatch_at: Date.now(),
          mismatch_reason: existing ? `${existing} | ${issue}` : issue,
        },
      );
    }
    this.logger.error(
      `ELCHI PUL NOMUVOFIQLIGI (webhook): order=${orderId} — ${issue}`,
    );
    return issue;
  }

  /**
   * Sotuv hodisasi uchun posilkaning qo'llashdan OLDINGI holati (SF5).
   * Sotuv statusi bo'lmasa yoki o'qib bo'lmasa — `null` (tekshiruv
   * avvalgidek ishlaydi).
   */
  private async saleMoneyPrior(
    payload: ElchiWebhookPayload,
  ): Promise<ElchiSaleMoneyPrior | null> {
    const status = normalizeElchiStatus(String(payload.status ?? ''));
    if (!['sold', 'paid', 'partly_paid'].includes(status)) return null;
    const orderId = String(payload.external_order_id ?? '').trim();
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        orderId,
      )
    ) {
      return null;
    }
    try {
      const shipment = await this.shipmentRepo.findOne({
        where: { order_id: orderId },
        select: [
          'id',
          'elchi_status',
          'collected_from_customer_reported',
          'elchi_fee_reported',
        ],
      });
      // Qiymatlar NUSXA — keyingi qo'llash ayni obyektni o'zgartirmasin.
      return shipment
        ? {
            elchi_status: shipment.elchi_status,
            collected_from_customer_reported:
              shipment.collected_from_customer_reported,
            elchi_fee_reported: shipment.elchi_fee_reported,
          }
        : null;
    } catch {
      return null;
    }
  }

  /** `verifySaleMoney` — xatosi asosiy oqimni yiqitmaydi. */
  async verifySaleMoneySafe(
    config: ElchiConfigEntity,
    payload: ElchiWebhookPayload,
    prior?: ElchiSaleMoneyPrior | null,
  ): Promise<string | null> {
    try {
      return await this.verifySaleMoney(config, payload, prior);
    } catch (error) {
      this.logger.warn(
        `Elchi pul tekshiruvi bajarilmadi: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  /**
   * Elchi `occurred_at` (ISO sana) ni epoch ms ga aylantiradi (jyU65k8v).
   * Yaroqsiz yoki kelajakdagi (soat farqi oynasidan tashqari) sana rad
   * etiladi — `null` qaytariladi (chaqiruvchi hozirgi vaqtga tushadi).
   */
  /** Buyurtma boshqaruvi Elchi'dan qaytarib olinganmi (`control_owner` bo'sh). */
  private async isControlReclaimed(orderId: string): Promise<boolean> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      select: ['id', 'control_owner'],
    });
    return !!order && !String(order.control_owner ?? '').trim();
  }

  private parseOccurredAt(raw?: string): number | null {
    if (!raw) return null;
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) return null;
    if (ms > Date.now() + 5 * 60_000) return null;
    return ms;
  }

  /**
   * Statusni buyurtmaga qo'llaydi: posilkani yangilaydi, statusni moslaydi va
   * terminal amalni bajaradi.
   *
   * PUBLIC va UMUMIY — `ElchiReconcileService` ham AYNAN shu metodni chaqiradi.
   * Nega: agar solishtiruvchi o'zining alohida qo'llash mantig'iga ega bo'lsa,
   * ikki yo'l vaqt o'tib AJRALIB ketadi va bir xil status ikki xil natija
   * berishi mumkin — pul aniqligi talab qilinadigan joyda bu qabul qilinmaydi.
   *
   * `cod_collected` (= Elchi'dagi `paid_amount`) endi webhookdan HAM,
   * solishtiruvdan HAM keladi — `GET /partner/shipments/:id` javobiga alohida
   * maydon sifatida qo'shildi. Ilgari faqat webhookda bor edi va hamkorda
   * webhook ishlamasa (masalan PCS lokalda) pul ma'lumoti umuman yetib
   * bormasdi.
   *
   * ⚠️ NOMI CHALG'ITADI: bu "kuryer mijozdan yiqqan pul" EMAS. Elchi'da
   * `paid_amount` — Elchi marketga QARZINING allaqachon to'langan qismi, va
   * oddiy sotuvda 0 bo'lib qoladi. Shu bois pul NOMUVOFIQLIGI bu maydondan
   * TOPILMAYDI; u `ElchiReconcileService.verifyMoney`da tarif va narx
   * solishtiruvi orqali aniqlanadi.
   */
  async applyStatusUpdate(
    config: ElchiConfigEntity,
    payload: ElchiWebhookPayload,
    /**
     * `confirmedByElchi` — status hozirgina Elchi'ning O'ZIDAN (`GET`)
     * olingan (reconcile). Bunday holatda rollback qayta tasdiqlanmaydi.
     */
    options: { confirmedByElchi?: boolean } = {},
  ): Promise<{
    status: ElchiWebhookStatus;
    message: string;
    note?: string;
  }> {
    // HISOB-KITOB TO'LOVI — buyurtmaga bog'liq emas, alohida yo'l bilan
    // yoziladi (posilka qidirmaymiz).
    if (String(payload.event ?? '') === 'settlement.payment') {
      return this.recordSettlementPayment(payload);
    }

    const orderId = String(payload.external_order_id ?? '').trim();
    const remoteId =
      payload.shipment_id != null ? String(payload.shipment_id) : '';

    /**
     * ⚠️ UUID DARVOZASI — `order_id` ustuni `uuid` tipida.
     *
     * Elchi `external_order_id`ga ixtiyoriy satr yuborishi mumkin (yorliq,
     * smoke-test id va h.k.). UUID bo'lmagan qiymat bilan `findOne` qilsak
     * Postgres 22P02 tashlaydi -> `if (!shipment)` qo'riqchisigacha YETMAYDI
     * -> HTTP 500. Elchi outboxi 500 ni vaqtinchalik deb 4 marta uradi,
     * so'ng `permanently_failed` qilib hodisani ABADIY tashlaydi.
     *
     * Shuning uchun UUID bo'lmasa `order_id` qidiruvini o'tkazib yuboramiz va
     * `elchi_shipment_id` bo'yicha qidiramiz; u ham topilmasa `skipped` (200).
     */
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        orderId,
      );

    // Posilkani `external_order_id` (bizning UUID) bo'yicha topamiz; bo'lmasa
    // Elchi posilka id'si bilan (masalan biz jo'natishda javobni yo'qotgan
    // bo'lsak, keyin webhook orqali bog'lanadi — backfill).
    let shipment =
      orderId && isUuid
        ? await this.shipmentRepo.findOne({ where: { order_id: orderId } })
        : null;
    if (!shipment && remoteId) {
      shipment = await this.shipmentRepo.findOne({
        where: { elchi_shipment_id: remoteId },
      });
    }

    if (!shipment) {
      const ids = `order_id=${orderId || '-'} shipment_id=${remoteId || '-'}`;
      // UUID bo'lmagan `external_order_id` — jurnalda (`error_message`)
      // «topilmadi» emas, aniq sabab ko'rinsin (rKbSjqHp).
      if (orderId && !isUuid) {
        const reason = "external_order_id noto'g'ri format (UUID emas)";
        return {
          status: 'skipped',
          message: `${reason} — e'tiborsiz`,
          note: `${reason}: ${ids}`,
        };
      }
      return {
        status: 'skipped',
        message: "Posilka topilmadi — e'tiborsiz",
        note: ids,
      };
    }

    // Jo'natishda Elchi id'si bog'langanmi (backfilldan OLDIN) — pastdagi
    // "boshqaruv qaytarib olingan" tekshiruvi uchun.
    const wasLinked = !!shipment.elchi_shipment_id;

    // Backfill: jo'natishda javob yo'qolgan bo'lsa Elchi id'sini endi bog'laymiz.
    if (!shipment.elchi_shipment_id && remoteId) {
      shipment.elchi_shipment_id = remoteId;
    }

    const rawStatus = String(payload.status ?? '');
    // `closed` ma'nosi OLDINGI statusga bog'liq (mapper izohi) — ustidan
    // yozishdan oldin eslab qolamiz.
    const previousStatus = shipment.elchi_status;

    /**
     * ⚠️ ESKIRGAN HODISA — QO'LLANMAYDI (2026-12-08).
     *
     * Elchi webhooklari tartibni kafolatlamaydi (qayta urinish 1/5/15 daq).
     * Masalan `waiting` (kuryer qabul qildi) kechikib, `sold` dan KEYIN
     * kelsa, ilgari u rollback deb qo'llanib, sotilgan buyurtma kassadan
     * qaytarilardi. Endi hodisa vaqti (`occurred_at`) posilkadagi oxirgi
     * o'zgarishdan ESKI bo'lsa — faqat jurnalda qoladi.
     *
     * `occurred_at` bo'lmasa (reconcile, qo'lda qayta ishlash) tekshiruv
     * o'tkazib yuboriladi; reconcile baribir Elchi'ning joriy holatini oladi.
     */
    const occurredAt = this.parseOccurredAt(payload.occurred_at);
    const lastChangedAt = Number(shipment.elchi_status_changed_at ?? NaN);
    if (
      occurredAt != null &&
      Number.isFinite(lastChangedAt) &&
      occurredAt < lastChangedAt
    ) {
      return {
        status: 'skipped',
        message: "Eskirgan hodisa — qo'llanmadi (keyinroq o'zgarish bor)",
        note:
          `status=${rawStatus || '-'} occurred_at=${new Date(occurredAt).toISOString()} ` +
          `< oxirgi=${new Date(lastChangedAt).toISOString()} (${previousStatus ?? '-'})`,
      };
    }

    /**
     * ⚠️ SOTUV ROLLBACKI ELCHI'DAN TASDIQLANADI.
     *
     * `waiting` sotilgan posilkaga kelsa, bu kassadan pul chiqaradi
     * (`markRolledBackByElchi`). `occurred_at` yo'q yoki noto'g'ri bo'lsa
     * yuqoridagi tekshiruv ushlamaydi — shu bois Elchi'dan joriy holat
     * so'raladi va faqat u ham `waiting` bo'lsa qo'llanadi. So'rov xato
     * bersa — xato tashlanadi (webhook 500 → Elchi qayta yuboradi).
     */
    if (
      !options.confirmedByElchi &&
      shipment.elchi_shipment_id &&
      isElchiSaleRollback(rawStatus, previousStatus)
    ) {
      const remote = await this.api.getShipment(shipment.elchi_shipment_id);
      const current = normalizeElchiStatus(String(remote?.status ?? ''));
      if (current !== 'waiting') {
        return {
          status: 'skipped',
          message: `Rollback tasdiqlanmadi — Elchi'da hozir: ${current || "noma'lum"}`,
          note: `webhook=${rawStatus} oldingi=${previousStatus ?? '-'} elchi_hozir=${current || '-'}`,
        };
      }
    }
    shipment.elchi_status = rawStatus || shipment.elchi_status;
    /**
     * `occurred_at` — Elchi tomonidagi HAQIQIY o'zgarish vaqti. Webhook
     * kechiksa yoki reconcile keyinroq tutsa ham status sanasi to'g'ri
     * bo'ladi. Bo'lmasa (yoki yaroqsiz) — hozirgi vaqt (jyU65k8v).
     * `last_synced_at` esa BIZ oxirgi marta sinxronlagan vaqt — har doim
     * hozir.
     */
    shipment.elchi_status_changed_at =
      this.parseOccurredAt(payload.occurred_at) ?? Date.now();
    shipment.last_synced_at = Date.now();
    if (
      payload.cod_collected != null &&
      Number.isFinite(payload.cod_collected)
    ) {
      // Elchi marketga to'lab bergan qism (`paid_amount`). Faqat qayd etamiz —
      // hisob-kitob ekrani shu yig'indini ko'rsatadi. Nomuvofiqlik tekshiruvi
      // bu maydonga tayanmaydi (yuqoridagi izoh).
      shipment.cod_collected_reported = Number(payload.cod_collected).toFixed(
        2,
      );
    }
    /**
     * HAQIQIY PUL MAYDONLARI (audit M2).
     *
     * ⚠️ UCH HOLAT AJRATILADI (`number | null | undefined`):
     *   • son     -> yoziladi (0 ham HAQIQIY: onlayn to'langan buyurtmada
     *                kuryer naqd yig'maydi, `collected_from_customer = 0`);
     *   • `null`  -> ustunni NULL ga TOZALAYMIZ. Elchi sotuvni qaytarganda
     *                (rollback/return) `sale_collectible_amount`ni null qiladi
     *                va `GET`da `collected_from_customer: null` keladi —
     *                ilgari bu holat e'tiborsiz qolardi (eski qiymat saqlanib,
     *                panel qaytarilgan posilkani "Elchi yig'gan" deb sanardi,
     *                soxta qarz shishardi);
     *   • `undefined` -> Elchi maydonni umuman YUBORMADI, tegilmaydi.
     */
    if (elchiStatusHasNoSale(rawStatus)) {
      /**
       * SOTUV YO'Q — pul NULL (mapper: `NO_SALE_STATUSES`). Payloaddagi
       * qiymatga ISHONMAYMIZ: Elchi rollback webhookida sotuvdagi eski
       * summalarni yuboradi.
       */
      shipment.collected_from_customer_reported = null;
      shipment.elchi_fee_reported = null;
    } else {
      if (payload.collected_from_customer === null) {
        shipment.collected_from_customer_reported = null;
      } else if (
        payload.collected_from_customer !== undefined &&
        Number.isFinite(Number(payload.collected_from_customer))
      ) {
        shipment.collected_from_customer_reported = Number(
          payload.collected_from_customer,
        ).toFixed(2);
      }
      if (payload.elchi_fee === null) {
        shipment.elchi_fee_reported = null;
      } else if (
        payload.elchi_fee !== undefined &&
        Number.isFinite(Number(payload.elchi_fee))
      ) {
        shipment.elchi_fee_reported = Number(payload.elchi_fee).toFixed(2);
      }
    }
    // KURYER HAQQI (extra_cost) — hisob-kitobda qarzdan ayiriladi (ShM3oBjJ).
    // Ayni uch holat: null->tozala, undefined->tegilmaydi, son->yoz.
    if (payload.extra_cost === null) {
      shipment.extra_cost_reported = null;
    } else if (
      payload.extra_cost !== undefined &&
      Number.isFinite(Number(payload.extra_cost))
    ) {
      shipment.extra_cost_reported = Number(payload.extra_cost).toFixed(2);
    }
    await this.shipmentRepo.save(shipment);

    const mapping = mapElchiStatus(rawStatus, previousStatus);
    if (!mapping) {
      return {
        status: 'skipped',
        message: `Status e'tiborga olinmadi: ${rawStatus}`,
      };
    }

    if (!mapping.terminal_action) {
      // Oraliq status — buyurtma holatiga TEGMAYMIZ. Sabab: oraliq statuslar
      // faqat ma'lumot uchun, ularni yozish sotuv/bekor oqimlarini buzishi
      // mumkin (masalan `WAITING`ga majburan o'tkazish qaytarish oqimini
      // chalkashtiradi). Ular posilka yozuvida ko'rinadi va shu yetarli.
      return {
        status: 'success',
        message: `Oraliq status qayd etildi: ${elchiStatusLabel(rawStatus)}`,
      };
    }

    if (!shipment.order_id) {
      return { status: 'skipped', message: "Posilkada order_id yo'q" };
    }
    if (!config.elchi_courier_user_id) {
      return {
        status: 'failed',
        message: 'Elchi vakil-kuryeri biriktirilmagan',
        note: "terminal amal bajarilmadi — kuryer yo'q",
      };
    }

    /**
     * ⚠️ BOSHQARUV RIZO'GA QAYTARILGAN — ELCHI AMALI QO'LLANMAYDI.
     *
     * Operator "Boshqaruvni qaytarib olish"ni bosganda Elchi posilkasi bekor
     * qilinadi va `control_owner` bo'shatiladi. Elchi esa o'z bekorini
     * `cancelled` bo'lib qaytaradi — ilgari bu Rizo buyurtmasini ham bekor
     * qilib yuborardi, holbuki operator uni endi Rizo'da o'zi yetkazmoqchi.
     *
     * Faqat jo'natishda bog'langan posilkaga qo'llanadi: Elchi id'si webhook
     * orqali endi bog'lanayotgan (javob yo'qolgan) holatda `control_owner`
     * hali qo'yilmagan bo'ladi va bu tekshiruv uni to'smasligi kerak.
     */
    if (wasLinked && (await this.isControlReclaimed(shipment.order_id))) {
      return {
        status: 'skipped',
        message:
          "Buyurtma boshqaruvi " + BRAND_NAME + "'ga qaytarilgan — Elchi amali qo'llanmadi",
        note: `status=${rawStatus} amal=${mapping.terminal_action}`,
      };
    }

    const courierId = config.elchi_courier_user_id;
    const result =
      mapping.terminal_action === 'sell'
        ? await this.orderService.markDeliveredByElchi(
            shipment.order_id,
            courierId,
            payload.cod_collected,
            {
              totalPrice: payload.total_price,
              extraCost: payload.extra_cost,
            },
          )
        : mapping.terminal_action === 'cancel'
          ? await this.orderService.markCancelledByElchi(
              shipment.order_id,
              courierId,
            )
          : mapping.terminal_action === 'rollback'
            ? await this.orderService.markRolledBackByElchi(
                shipment.order_id,
                courierId,
              )
            : await this.orderService.markReturnedByElchi(
                shipment.order_id,
                courierId,
              );

    if (result.kind === 'mismatch') {
      // Nomuvofiqlikni posilkaga ham yozamiz — admin paneldagi "Nomuvofiqlik"
      // filtri shu maydon orqali topadi.
      shipment.mismatch_at = Date.now();
      shipment.mismatch_reason = result.reason;
      await this.shipmentRepo.save(shipment);
      return {
        status: 'success',
        message: `Nomuvofiqlik qayd etildi: ${result.reason}`,
        note: result.reason,
      };
    }

    if (result.kind === 'skipped') {
      return {
        status: 'skipped',
        message: `Amal bajarilmadi: ${result.reason}`,
        note: result.reason,
      };
    }

    return {
      status: 'success',
      message: `${elchiStatusLabel(rawStatus)} — qo'llanildi`,
    };
  }

  /**
   * Hodisa id'sini aniqlaydi.
   *
   * Elchi `event_id` yuborsa — o'shani ishlatamiz. Yubormasa (eski versiya)
   * XOM TANA hashi bo'yicha determinatsiyalangan zaxira kalit yasaymiz: ayni
   * webhookning qayta yuborilishi hamon to'siladi. Lekin bu ZAXIRA, yechim
   * emas — bir xil tanali ikki HAR XIL hodisani ajratmaydi.
   */
  private resolveEventId(
    payload: ElchiWebhookPayload,
    rawBody: string,
  ): { eventId: string; synthesized: boolean } {
    const provided = String(payload.event_id ?? '').trim();
    if (provided) return { eventId: provided, synthesized: false };

    const hash = createHash('sha256').update(rawBody, 'utf8').digest('hex');
    this.logger.warn(
      "Elchi webhookida event_id yo'q — zaxira kalit ishlatilmoqda " +
        '(takror himoyasi zaifroq)',
    );
    return { eventId: `syn_${hash.slice(0, 48)}`, synthesized: true };
  }

  /** Imzo tekshiruvidan OLDIN chaqirilishi mumkin — hech qachon tashlamaydi. */
  private safeParse(rawBody: string): ElchiWebhookPayload {
    try {
      const parsed = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object'
        ? (parsed as ElchiWebhookPayload)
        : {};
    } catch {
      return {};
    }
  }

  /** Imzo xato / o'chirilgan holatlar uchun jurnal yozuvi (best-effort). */
  private async writeLog(args: {
    payload: ElchiWebhookPayload;
    rawBody: string;
    signatureValid: boolean;
    status: ElchiWebhookStatus;
    errorMessage: string | null;
  }): Promise<void> {
    const { eventId, synthesized } = this.resolveEventId(
      args.payload,
      args.rawBody,
    );
    try {
      await this.logRepo.save(
        this.logRepo.create({
          event_id: eventId,
          synthesized_key: synthesized,
          event_type: args.payload.event ?? null,
          elchi_shipment_id:
            args.payload.shipment_id != null
              ? String(args.payload.shipment_id)
              : null,
          external_order_id: args.payload.external_order_id ?? null,
          elchi_status: args.payload.status ?? null,
          signature_valid: args.signatureValid,
          status: args.status,
          error_message: args.errorMessage,
          // ⚠️ Imzosiz so'rovning to'liq tanasi saqlanmaydi — begona odam
          // ko'p katta so'rov yuborib diskni to'ldira olardi (audit
          // integrations-5). Tashxis uchun qisqa parcha yetarli.
          raw_payload: args.signatureValid
            ? (args.payload as unknown as Record<string, unknown>)
            : truncatedPayload(args.rawBody),
          received_at: Date.now(),
          processed_at: Date.now(),
        }),
      );
    } catch (error) {
      // Takror imzo xatosi — jurnalda allaqachon bor, jimgina o'tamiz.
      if (!this.isUniqueViolation(error)) {
        this.logger.warn(
          `Elchi webhook jurnalini yozib bo'lmadi: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  /** Postgres unique violation (23505). */
  private isUniqueViolation(error: unknown): boolean {
    const e = error as { code?: string; driverError?: { code?: string } };
    return e?.code === '23505' || e?.driverError?.code === '23505';
  }
}
