import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { ElchiConfigEntity } from 'src/core/entity/elchi-config.entity';
import { ElchiShipmentEntity } from 'src/core/entity/elchi-shipment.entity';
import { OrderEntity } from 'src/core/entity/order.entity';
import {
  elchiMoneyIssue,
  elchiSaleMoneyRecheckNeeded,
  moneyDiffers,
  type ElchiSaleMoneyPrior,
} from './utils/elchi-money-check';
import { UserEntity } from 'src/core/entity/users.entity';
import { Order_status, Where_deliver } from 'src/common/enums';
import { ElchiApiService } from './elchi-api.service';
import { isElchiCancelExtraCostEnabled } from './utils/elchi-flags';
import { ElchiWebhookService } from './elchi-webhook.service';
import {
  elchiReapplyAction,
  elchiStatusHasNoSale,
  isElchiRollbackTarget,
  isElchiSaleStatus,
  isOrderElchiExtraCostChargeable,
  normalizeElchiStatus,
  type ElchiTerminalAction,
} from './utils/elchi-status.mapper';
import {
  ElchiRemainderSnapshot,
  ElchiShipmentStatusResponse,
} from './dto/elchi-api.dto';
import {
  ELCHI_RECONCILE_CLOCK_MARGIN_MS,
  elchiPayloadFromRemote,
  elchiRemainderPayloadFromRemote,
} from './utils/elchi-remote-payload';
import { mentionsElchiShipment } from './utils/elchi-mismatch-text';

/**
 * Elchi tomonda BOSHQA O'ZGARMAYDIGAN statuslar — bunday posilkalar
 * so'rovlardan chiqariladi (aks holda CRON abadiy ularni tekshirib yurardi).
 *
 * ⚠️ `sold` va `partly_paid` ATAYLAB YO'Q (E2E Andijon P0).
 *
 * Elchida buyurtma avval `sold`, keyin pul market kassasiga tushganda `paid`
 * bo'ladi. Agar `sold`/`partly_paid` terminal hisoblansa, webhooksiz muhitda
 * reconcile bunday posilkani BOSHQA so'ramaydi va `paid` o'tishini —
 * demak pul maydonlarini (collected_from_customer, elchi_fee) — HECH QACHON
 * ko'rmaydi. Ular pul YAKUNLANMAGAN oraliq holat, shuning uchun `paid` yoki
 * haqiqiy terminal (cancelled/closed) kelgunча qayta so'raladi. `paid`
 * kelganda posilka pul maydonlari yangilanadi (buyurtma allaqachon SOLD
 * bo'lsa ham — applyStatusUpdate avval snapshotni yozadi).
 */
export const TERMINAL_ELCHI_STATUSES = [
  'paid',
  'cancelled (sent)',
  'returned_to_market',
  'closed',
];

/**
 * ⚠️ `cancelled` ATAYLAB TERMINAL EMAS (2026-12-08).
 *
 * Elchi bekor qilingan posilkani keyin marketga topshiradi: holat
 * `cancelled` → `closed` (yoki `returned_to_market`). Bu QAYTISH — bizda
 * buyurtma CANCELLED → CANCELLED_SENT bo'lishi kerak, aks holda posilka
 * skanerdan o'tmaydi (`receiveWithScaner` faqat NEW/CANCELLED_SENT ni
 * qabul qiladi). Webhook yo'qolsa bu o'tishni FAQAT reconcile ko'radi —
 * `cancelled` terminal bo'lsa, u posilkani boshqa so'ramasdi va buyurtma
 * CANCELLED da abadiy qotib qolardi.
 */

/**
 * Elchi tomonda "yetkazilgan/sotilgan" deb hisoblanadigan statuslar.
 *
 * Pul tekshiruvi FAQAT shularda ishlaydi: tarif ayni sotuvda ushlanadi,
 * undan oldin `to_be_paid` to'liq COD ga teng bo'lib turadi.
 */
const SOLD_ELCHI_STATUSES = ['sold', 'paid', 'partly_paid'];

/**
 * Bitta tikda tekshiriladigan posilka soni.
 *
 * Holatlar `POST /partner/shipments/status` orqali 100 tadan so'raladi —
 * 300 ta posilka = 3 ta so'rov. Ilgari har biri alohida `GET` edi va tikda
 * faqat 40 ta sig'ardi: yuzlab ochiq posilkada to'liq aylanish soatlab
 * cho'zilardi, webhook yo'qolgan o'zgarish (masalan qaytish) kech ko'rinardi.
 */
const RECONCILE_BATCH = 300;

/** Elchi batch endpointining chegarasi. */
const STATUS_CHUNK = 100;

/**
 * Batch so'rov ishlamasa (eski Elchi, vaqtinchalik xato) — eski yo'l:
 * bittalab `GET`. Global navbat (600ms) sababli tikda shundan oshmaydi;
 * qolganlari tegilmaydi va keyingi tikda birinchi bo'lib olinadi.
 */
const RECONCILE_FALLBACK_LIMIT = 40;

/** Elchi `remainders[]` chegarasi (kontrakt: ≤50). */
const MAX_REMAINDERS = 50;

/** Ko'chirildi: `utils/elchi-money-check` (webhook ham ishlatadi). */
export { moneyDiffers };

/**
 * Elchi'dagi qolgan qism Rizo'dagi bola posilka qatoridan farq qiladimi:
 * holat (normalizatsiya bilan), Elchi yorlig'i yoki qo'shimcha xarajat.
 * Farq yo'q bo'lsa solishtiruv uni qayta qo'llamaydi.
 */
export function remainderSnapshotChanged(
  child: Pick<
    ElchiShipmentEntity,
    'elchi_status' | 'qr_code_token' | 'extra_cost_reported'
  >,
  remainder: ElchiRemainderSnapshot,
): boolean {
  if (
    normalizeElchiStatus(String(remainder.status ?? '')) !==
    normalizeElchiStatus(String(child.elchi_status ?? ''))
  ) {
    return true;
  }
  const token = String(remainder.remaining_qr_code_token ?? '').trim();
  if (token && token !== String(child.qr_code_token ?? '').trim()) return true;
  if (remainder.extra_cost !== undefined) {
    const remote =
      remainder.extra_cost === null
        ? null
        : Math.trunc(Number(remainder.extra_cost) || 0);
    const ours =
      child.extra_cost_reported == null
        ? null
        : Math.trunc(Number(child.extra_cost_reported) || 0);
    if ((remote ?? 0) !== (ours ?? 0)) return true;
  }
  return false;
}

export interface ElchiReconcileResult {
  checked: number;
  applied: number;
  unchanged: number;
  mismatched: number;
  failed: number;
}

/**
 * Elchi holatlarini solishtiruvchi (reconcile) xizmat.
 *
 * ⚠️ NEGA MAJBURIY, IXTIYORIY EMAS. Elchi chiquvchi webhookni outbox orqali
 * yuboradi va **4 urinishdan keyin `permanently_failed` deb belgilab, boshqa
 * HECH QACHON urinmaydi**. Ya'ni tarmoq uzilishi yoki bizning deploy oynasi
 * webhookni butunlay yo'q qilishi mumkin. Bunday buyurtma bizda abadiy
 * "kutilmoqda" holatida qolib ketardi — pul esa Elchi'da yig'ilgan bo'lardi.
 *
 * Shu bois: har 15 daqiqada ochiq posilkalarni Elchi'dan SO'RAB, holatni
 * webhook bilan AYNI mantiq orqali qo'llaydi
 * (`ElchiWebhookService.applyStatusUpdate`) — ikki yo'l ajralib ketmasligi
 * uchun.
 *
 * Aylanish kafolati: posilkalar `last_synced_at ASC NULLS FIRST` tartibida
 * olinadi va status o'zgarmasa ham bu maydon YANGILANADI. Shunda hech bir
 * posilka "qolib ketmaydi" — LDG'da 100 ta limit tufayli aynan shu muammo
 * bo'lgan.
 */
@Injectable()
export class ElchiReconcileService {
  private readonly logger = new Logger(ElchiReconcileService.name);

  /**
   * Bir vaqtda bitta aylanish. Ko'p instansiyali deployda bu himoya to'liq
   * emas, lekin qo'llash mantig'i idempotent (terminal holatlar skip qilinadi),
   * shu bois ustma-ust tik zarar keltirmaydi — faqat ortiqcha so'rov bo'ladi.
   */
  private running = false;

  constructor(
    @InjectRepository(ElchiConfigEntity)
    private readonly configRepo: Repository<ElchiConfigEntity>,
    @InjectRepository(ElchiShipmentEntity)
    private readonly shipmentRepo: Repository<ElchiShipmentEntity>,
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly api: ElchiApiService,
    private readonly webhookService: ElchiWebhookService,
  ) {}

  @Cron('0 */15 * * * *', { timeZone: 'Asia/Tashkent' })
  async scheduledReconcile(): Promise<void> {
    if (this.running) {
      this.logger.warn('Elchi solishtirish hali ishlayapti — tik o‘tkazildi');
      return;
    }
    this.running = true;
    try {
      const result = await this.reconcileBatch();
      if (result.checked > 0) {
        this.logger.log(
          `Elchi solishtirish: tekshirildi=${result.checked} ` +
            `qo'llanildi=${result.applied} o'zgarmagan=${result.unchanged} ` +
            `nomuvofiq=${result.mismatched} xato=${result.failed}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Elchi solishtirish yiqildi: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.running = false;
    }
  }

  /**
   * Bir partiya ochiq posilkani Elchi bilan solishtiradi.
   *
   * Admin panel "Elchi bilan tenglashtirish" tugmasi ham shuni chaqiradi
   * (CRON'ni kutmasdan).
   */
  async reconcileBatch(limit = RECONCILE_BATCH): Promise<ElchiReconcileResult> {
    const result: ElchiReconcileResult = {
      checked: 0,
      applied: 0,
      unchanged: 0,
      mismatched: 0,
      failed: 0,
    };

    const config = await this.configRepo.findOne({
      where: {},
      order: { created_at: 'ASC' },
    });
    // Kill-switch: master yoki solishtirish o'chirilgan bo'lsa hech narsa
    // qilmaymiz (so'rov ham yubormaymiz).
    if (!config || !config.is_active || !config.reconcile_enabled) {
      return result;
    }

    const shipments = await this.findOpenShipments(limit);
    if (!shipments.length) return result;

    let fallbackUsed = 0;
    for (let i = 0; i < shipments.length; i += STATUS_CHUNK) {
      const chunk = shipments.slice(i, i + STATUS_CHUNK);
      // So'rov YUBORILGAN payt: javob shu paytdan keyingi holatni bermaydi.
      const batchFetchedAt = Date.now();
      const batch = await this.fetchStatusBatch(chunk);

      for (const shipment of chunk) {
        let prefetched: ElchiShipmentStatusResponse | undefined;
        if (batch) {
          prefetched = batch.get(String(shipment.elchi_shipment_id));
          if (!prefetched) {
            // Elchi topmadi yoki shu posilkada vaqtinchalik xato — keyingi
            // aylanishda qayta so'raladi.
            result.checked += 1;
            result.failed += 1;
            this.logger.warn(
              `Elchi solishtirish: posilka javobda yo'q ` +
                `(order=${shipment.order_id} shipment=${shipment.elchi_shipment_id})`,
            );
            await this.touchSynced(shipment.id);
            continue;
          }
        } else if (fallbackUsed >= RECONCILE_FALLBACK_LIMIT) {
          break;
        } else {
          fallbackUsed += 1;
        }

        result.checked += 1;
        try {
          const outcome = await this.reconcileShipment(
            config,
            shipment,
            prefetched,
            prefetched ? batchFetchedAt : undefined,
          );
          if (outcome === 'applied') result.applied += 1;
          else if (outcome === 'mismatch') result.mismatched += 1;
          else result.unchanged += 1;
        } catch (error) {
          result.failed += 1;
          const msg = error instanceof Error ? error.message : String(error);
          this.logger.warn(
            `Elchi solishtirish xatosi (order=${shipment.order_id}): ${msg}`,
          );
          // Xato bo'lsa ham `last_synced_at`ni yangilaymiz — aks holda ayni
          // muammoli posilka navbatni bloklab, qolganlari tekshirilmay qolardi.
          await this.touchSynced(shipment.id);
        }
      }
    }

    config.last_reconcile_at = Date.now();
    await this.configRepo.save(config);

    return result;
  }

  /**
   * Bitta posilkani Elchi bilan solishtiradi (admin "sinxronlash" tugmasi).
   */
  async reconcileOne(orderId: string): Promise<{
    checked: boolean;
    outcome?: 'applied' | 'unchanged' | 'mismatch';
    note?: string;
  }> {
    const config = await this.configRepo.findOne({
      where: {},
      order: { created_at: 'ASC' },
    });
    if (!config) return { checked: false, note: "Sozlama yo'q" };

    const shipment = await this.shipmentRepo.findOne({
      where: { order_id: orderId },
    });
    if (!shipment?.elchi_shipment_id) {
      return { checked: false, note: "Posilka Elchi'da bog'lanmagan" };
    }

    const outcome = await this.reconcileShipment(config, shipment);
    return { checked: true, outcome };
  }

  // ===================== ICHKI =====================

  /**
   * Ochiq posilkalar: Elchi id'si bor va Elchi statusi TERMINAL emas.
   *
   * `last_synced_at ASC NULLS FIRST` — hech tekshirilmaganlar birinchi, keyin
   * eng eski tekshirilganlar. Bu aylanishni kafolatlaydi.
   */
  private async findOpenShipments(
    limit: number,
  ): Promise<ElchiShipmentEntity[]> {
    return (
      this.shipmentRepo
        .createQueryBuilder('s')
        // Faqat Elchi BOSHQARAYOTGAN buyurtmalar: boshqaruv Rizo'ga
        // qaytarilgan bo'lsa (`reclaimControl`), Elchi holati endi
        // buyurtmaga qo'llanmaydi va so'rash ham shart emas.
        .innerJoin('s.order', 'o')
        // Buyurtma holati — Elchi natijasi qo'llanganmi, tekshirish uchun
        // (`elchiReapplyAction`, holat-1).
        .addSelect(['o.id', 'o.status'])
        .where('s.elchi_shipment_id IS NOT NULL')
        // Qisman sotuvdan qolgan qism (E6): Elchi Partner API uning id'sini
        // bilmaydi (`GET` 404) — faqat webhook (`ElchiRemainderService`).
        .andWhere('s.remainder_of_shipment_id IS NULL')
        .andWhere('o.control_owner = :owner', { owner: 'elchi' })
        // NULL statusni ham olamiz: jo'natilgan-u, hali hech qanday xabar
        // kelmagan posilka — aynan eng shubhali holat.
        //
        // QO'LLANMAGAN AMAL (`elchi_pending_action`) bo'lsa terminal
        // statusdagi posilka ham olinadi: aks holda `paid` / `cancelled
        // (sent)` dan keyin yiqilgan amal hech qachon qayta urinilmasdi.
        .andWhere(
          '(s.elchi_status IS NULL OR LOWER(s.elchi_status) NOT IN (:...terminal) ' +
            'OR s.elchi_pending_action IS NOT NULL ' +
            // pul-1: yechilmay qolgan xarajat farqi (terminal bo'lsa ham).
            'OR (s.extra_cost_settled IS NOT NULL AND s.mismatch_at IS NULL ' +
            'AND COALESCE(s.extra_cost_reported, 0) > s.extra_cost_settled) ' +
            /**
             * QOLGAN QISM HALI KURYERDA (Elchi #918). Asl posilka sotilgach
             * terminal bo'ladi va boshqa so'ralmasdi — qolgan qism holati
             * (`cancelled` → `cancelled (sent)`) faqat webhook bilan kelardi.
             * U yo'qolsa bola Rizo'da `cancelled` qolib, omborda skanerda
             * qabul qilinmasdi. Bola Rizo'da hali BEKOR (qaytish kutilmoqda),
             * o'chirilmagan va nomuvofiqliksiz ekan — asl posilka so'raladi
             * (`remainders[]` uning javobida keladi).
             *
             * Qaytish yo'lidagi bola (`CANCELLED_SENT`) ham — Elchi uni hali
             * marketga topshirmagan (`returned_to_market` / `closed`) bo'lsa:
             * filial/markazda turgan qismni Elchi qayta ochib sotishi mumkin,
             * webhook yo'qolsa Rizo buni faqat shu yo'l bilan ko'radi.
             */
            'OR EXISTS (SELECT 1 FROM "elchi_shipment" rc ' +
            'INNER JOIN "order" ro ON ro."id" = rc."order_id" ' +
            'WHERE rc."remainder_of_shipment_id" = s.id ' +
            'AND rc."mismatch_at" IS NULL ' +
            'AND ro."deleted_at" IS NULL ' +
            'AND (ro."status" = :remainderOpen ' +
            'OR (ro."status" = :remainderReturning ' +
            'AND (rc."elchi_status" IS NULL ' +
            'OR LOWER(rc."elchi_status") NOT IN (:...remainderQuiet))))))',
          {
            terminal: TERMINAL_ELCHI_STATUSES,
            remainderOpen: Order_status.CANCELLED,
            remainderReturning: Order_status.CANCELLED_SENT,
            remainderQuiet: ['returned_to_market', 'closed', 'merged'],
          },
        )
        .orderBy('s.last_synced_at', 'ASC', 'NULLS FIRST')
        .limit(limit)
        .getMany()
    );
  }

  /**
   * Elchi'dan holatni so'rab, o'zgargan bo'lsa webhook bilan AYNI mantiq
   * orqali qo'llaydi.
   */
  private async reconcileShipment(
    config: ElchiConfigEntity,
    shipment: ElchiShipmentEntity,
    /** Batch so'rovdan allaqachon olingan holat (bo'lmasa — alohida `GET`). */
    prefetched?: ElchiShipmentStatusResponse,
    /**
     * Holat so'ralgan payt — qolgan qism yozuviga `occurred_at` bo'lib
     * o'tadi (undan keyin kelgan webhook ustidan yozilmasin). Partiyada
     * 100 posilka ketma-ket qo'llanadi, shuning uchun so'rov payti beriladi.
     */
    fetchedAtArg?: number,
  ): Promise<'applied' | 'unchanged' | 'mismatch'> {
    const fetchedAt = fetchedAtArg ?? Date.now();
    const remote =
      prefetched ?? (await this.api.getShipment(shipment.elchi_shipment_id!));
    const remoteStatus = String(remote?.status ?? '').trim();

    if (!remoteStatus) {
      await this.touchSynced(shipment.id);
      return 'unchanged';
    }

    /**
     * QOLGAN QISMLAR (Elchi #918) — asl posilka statusidan OLDIN: sotuv shu
     * tikda qo'llanadigan bo'lsa, bolalar o'z mahsulotlari bilan allaqachon
     * ochilgan bo'ladi (webhookda ham qolgan qism hodisasi sotuvdan oldin
     * kelishi mumkin — `ensureRemainder` idempotent).
     */
    const remainderOutcome = await this.reconcileRemainders(
      config,
      shipment,
      remote,
      fetchedAt,
    );

    // Status o'zgarmagan — odatda faqat "tekshirildi" belgisini yangilaymiz.
    //
    // ⚠️ LEKIN PUL BACKFILL (E2E Andijon P0). Pul maydonlari (collected /
    // elchi_fee) FAQAT `applyStatusUpdate` ichida yoziladi — u esa status
    // o'zgargandagina chaqiriladi. Sotilgan posilkada Elchi pul maydonini
    // KEYIN to'ldirishi mumkin (masalan `sale_collectible_amount` ustuni
    // posilka sotilgandan keyin qo'shilgan). Status o'zgarmagani uchun bu
    // qiymat HECH QACHON kelmasdi. Shuning uchun: shipmentda pul maydoni
    // BO'SH, remote esa BERGAN bo'lsa — early-return QILMAYMIZ, quyidagi
    // `applyStatusUpdate` orqali faqat pul maydonlarini backfill qilamiz
    // (status va terminal amal idempotent — allaqachon sotilgan bo'lsa skip).
    //
    // ⚠️ TESKARISI HAM (2026-12-08): bizda summa BOR, Elchi'da esa yo'q yoki
    // boshqa — masalan rollback webhooki sotuvdagi eski summani yozib
    // qoldirgan. Ilgari faqat "bizda bo'sh → Elchi'da bor" holati ko'rilardi,
    // ya'ni eski summa abadiy qolib, soxta qarz ko'rsatardi. Endi KUTILGAN
    // qiymat (sotuv bo'lmagan statusda — null) bilan solishtiriladi.
    const noSale = elchiStatusHasNoSale(remoteStatus);
    const needsMoneyBackfill =
      moneyDiffers(
        shipment.collected_from_customer_reported,
        noSale ? null : remote?.collected_from_customer,
      ) ||
      moneyDiffers(
        shipment.elchi_fee_reported,
        noSale ? null : remote?.elchi_fee,
      );

    const statusSame =
      normalizeElchiStatus(remoteStatus) ===
      normalizeElchiStatus(shipment.elchi_status ?? '');

    /**
     * ⚠️ STATUS TENG, LEKIN AMAL QO'LLANMAGAN (holat-1 / pul-7 / qaytish-8).
     *
     * `applyStatusUpdate` statusni Rizo amalidan OLDIN yozadi. Amal yiqilsa
     * (DB xatosi, vakil-kuryer yo'q) keyingi tikda status teng bo'lib,
     * ilgari bu yerda 'unchanged' qaytardi — buyurtma abadiy qotib qolardi.
     * Endi ikki belgi tekshiriladi:
     *   • `elchi_pending_action` — amal boshlangan-u, tugamagan;
     *   • `elchiReapplyAction` — belgisiz eski holat: Elchi natijasi Rizo
     *     buyurtmasiga mos emas (masalan Elchi `sold`, Rizo'da «Yo'lda»).
     *     Belgisiz faqat «oldinga» amal; sotuvni qaytarish kabi teskari
     *     yozish faqat belgi bilan (eski yoki operator yopgan tafovut pulni
     *     ikkinchi marta qaytarmasin).
     * Nomuvofiqlik allaqachon belgilangan posilka qayta urinilmaydi — u
     * qo'lda ko'riladi (har tikda takror belgilamaslik uchun).
     */
    const reapply: ElchiTerminalAction | null = statusSame
      ? ((shipment.elchi_pending_action as ElchiTerminalAction | null) ??
        (shipment.mismatch_at
          ? null
          : elchiReapplyAction(
              remoteStatus,
              await this.orderStatusOf(shipment),
            )))
      : null;

    /**
     * QO'SHIMCHA XARAJAT O'ZGARGAN (pul-1) — status teng bo'lsa ham.
     * Elchi yakuniy xarajatni status o'zgarmay yangilashi mumkin; webhook
     * yo'qolsa ham farq shu yerda sotuvchidan yechiladi
     * (`applyStatusUpdate` → `settleExtraCost`, idempotent).
     */
    const needsExtraCost = await this.extraCostNeedsSettle(shipment, remote);

    if (statusSame && !needsMoneyBackfill && !reapply && !needsExtraCost) {
      await this.touchSynced(shipment.id);
      return remainderOutcome ?? 'unchanged';
    }

    if (reapply) {
      this.logger.warn(
        `Elchi qayta qo'llash: order=${shipment.order_id} status=${remoteStatus} ` +
          `amal=${reapply} (oldingi urinish tugamagan)`,
      );
    }

    if (needsMoneyBackfill) {
      this.logger.log(
        `Elchi pul backfill: order=${shipment.order_id} status=${remoteStatus} ` +
          `(status o'zgarmadi, pul maydonlari to'ldirilyapti)`,
      );
    }

    this.logger.log(
      `Elchi solishtirish: order=${shipment.order_id} ` +
        `${shipment.elchi_status ?? '-'} -> ${remoteStatus} ` +
        `(webhook yo'qolgan bo'lishi mumkin)`,
    );

    const update = elchiPayloadFromRemote(shipment, remote);
    // Qo'llashdan OLDINGI holat — pulni qayta tekshirish kerakligi uchun.
    const prior: ElchiSaleMoneyPrior = {
      elchi_status: shipment.elchi_status,
      collected_from_customer_reported:
        shipment.collected_from_customer_reported,
      elchi_fee_reported: shipment.elchi_fee_reported,
    };
    const outcome = await this.webhookService.applyStatusUpdate(
      config,
      update,
      // Status hozirgina Elchi'ning o'zidan olindi — rollback qayta so'ralmaydi.
      // `reapplyAction` — status teng bo'lsa ham shu amal bajarilsin.
      { confirmedByElchi: true, reapplyAction: reapply ?? undefined },
    );

    await this.touchSynced(shipment.id);

    /**
     * PUL TEKSHIRUVI — aynan shu yerda, statusni bilgan PAYTDA.
     *
     * Sotilgan posilka Elchi tomonda TERMINAL bo'ladi va boshqa hech qachon
     * so'ralmaydi (`findOpenShipments` terminal statusni chiqarib tashlaydi).
     * Ya'ni tekshirish uchun BITTA imkon bor — o'sha ham hozir.
     *
     * Sotuvdan sotuvga o'tish (`sold` → `paid`) pulni o'zgartirmasa qayta
     * tekshirilmaydi (SF5): operator yopgan nomuvofiqlik qayta ochilmasin.
     */
    const moneyIssue = elchiSaleMoneyRecheckNeeded(prior, {
      collected_from_customer: update.collected_from_customer,
      elchi_fee: update.elchi_fee,
    })
      ? await this.verifyMoney(shipment, remote)
      : null;
    if (moneyIssue) {
      await this.flagMismatch(shipment.id, moneyIssue);
      this.logger.error(
        `ELCHI PUL NOMUVOFIQLIGI: order=${shipment.order_id} — ${moneyIssue}`,
      );
      return 'mismatch';
    }

    if (outcome.note && /nomuvofiq/i.test(outcome.message)) return 'mismatch';
    if (remainderOutcome === 'mismatch') return 'mismatch';

    /**
     * ⚠️ YOLG'ON 'unchanged' YO'Q (JdOAAthq).
     *
     * Bu yergacha yetdik — demak yuqoridagi erta-return (status TENG VA pul
     * backfill YO'Q) shartidan O'TDIK, ya'ni status O'ZGARDI yoki pul
     * maydonlari backfill qilindi. `applyStatusUpdate` posilkani DB'ga
     * saqladi (status/pul). Terminal amal `skipped` bo'lsa ham (masalan
     * `sold→paid`da buyurtma allaqachon SOLD → markDeliveredByElchi skip),
     * REAL o'zgarish bo'lgan — shuni 'applied' deb qaytaramiz. Ilgari bu
     * yerda `outcome.status !== 'success'` bo'lsa 'unchanged' qaytarilardi va
     * reconcile "hech narsa o'zgarmadi" deb yolg'on hisobot berardi.
     */
    return 'applied';
  }

  /**
   * QOLGAN QISMLAR (Elchi #918, `remainders[]`) — webhook yo'qolgan bo'lsa
   * ham bola buyurtma ochiladi va holati yangilanadi. Qo'llash webhook bilan
   * AYNI yo'l (`shipment.remainder_status_changed` → `ElchiRemainderService`,
   * keyin bola bekor xarajati).
   *
   * Faqat O'ZGARGAN qolgan qism qo'llanadi (holat, yorliq yoki xarajat) —
   * har tikda bir xil yozuv va nomuvofiqlik takrorlanmasin.
   *
   * ⚠️ FAIL-SOFT: ro'yxat kelmasa yoki bo'sh bo'lsa hech narsa qilinmaydi.
   * Ro'yxatda YO'Q bola o'chirilmaydi va «qo'shilgan» deb hisoblanmaydi:
   * rollbackda qo'shilgan bola Rizo'ning o'z rollbackida (asl posilka
   * `waiting`) birlashtiriladi.
   */
  private async reconcileRemainders(
    config: ElchiConfigEntity,
    shipment: ElchiShipmentEntity,
    remote: ElchiShipmentStatusResponse | null | undefined,
    fetchedAt: number,
  ): Promise<'applied' | 'mismatch' | null> {
    const list = Array.isArray(remote?.remainders) ? remote.remainders : [];
    let outcome: 'applied' | 'mismatch' | null = null;
    for (const remainder of list.slice(0, MAX_REMAINDERS)) {
      const remainingId = String(remainder?.remaining_shipment_id ?? '').trim();
      if (!remainingId || !String(remainder?.status ?? '').trim()) continue;

      const child = await this.shipmentRepo.findOne({
        where: { elchi_shipment_id: remainingId },
      });
      if (child && !remainderSnapshotChanged(child, remainder)) continue;

      /**
       * ⚠️ NABIRA HIMOYASI. Qolgan qism yozuvi ASL buyurtmadan mahsulot
       * ayiradi, shuning uchun Rizo'da yo'q qolgan qism faqat asl posilkaning
       * to'g'ridan-to'g'ri bolasi bo'lsa ochiladi; nabira (qolgan qismning
       * qisman sotuvidan qolgan qism) ota buyurtmaning sotilgan mahsulotini
       * noto'g'ri kamaytirardi — nomuvofiqlik, qo'lda tekshiriladi.
       *
       * Bolani qanday bilamiz:
       *   - Elchi `parent_shipment_id` bersa (Elchi-Backend #921) — shu
       *     hal qiladi: asl posilka id'si bo'lsa bola (webhook'i yo'qolgan
       *     oldingi sotuv bolasi ham, narx tushirib sotuvda
       *     `remaining_shipment_id` null bo'lganda ham ochiladi);
       *   - bermasa (eski Elchi) — faqat joriy sotuvning bolasi
       *     (`remaining_shipment_id`), qolgani qo'lda.
       */
      const declaredParent = String(remainder?.parent_shipment_id ?? '').trim();
      const directChild = declaredParent
        ? declaredParent === String(shipment.elchi_shipment_id ?? '').trim()
        : remainingId === String(remote?.remaining_shipment_id ?? '').trim();
      if (!child && !directChild) {
        const reason = declaredParent
          ? `Elchi'da qolgan qism (Elchi #${remainingId}, «${remainder.status}») ` +
            `asl posilkadan emas, Elchi #${declaredParent} qolgan qismidan ` +
            `ajralgan — Rizo uni asl buyurtmadan ochmadi, qo'lda tekshiring`
          : `Elchi'da qolgan qism (Elchi #${remainingId}, «${remainder.status}») ` +
            `bor, Rizo'da esa bola buyurtma yo'q va u qaysi buyurtmadan ` +
            `ajralgani noma'lum — avtomatik ochilmadi, qo'lda tekshiring`;
        // Webhook shu nabirani allaqachon yozgan bo'lsa — takrorlanmaydi.
        if (await this.flagMismatch(shipment.id, reason, remainingId)) {
          outcome = 'mismatch';
        }
        continue;
      }

      const res = await this.webhookService.applyStatusUpdate(
        config,
        elchiRemainderPayloadFromRemote(shipment, remainder, fetchedAt),
        { confirmedByElchi: true },
      );
      this.logger.log(
        `Elchi solishtirish (qolgan qism): order=${shipment.order_id} ` +
          `qolgan=${remainingId} ${child?.elchi_status ?? 'yangi'} -> ` +
          `${remainder.status}: ${res.message}`,
      );
      if (/nomuvofiq/i.test(res.message)) outcome = 'mismatch';
      else if (res.status === 'success' && outcome === null) {
        outcome = 'applied';
      }
    }
    const merged = await this.reconcileMergedRemainders(
      config,
      shipment,
      remote,
      fetchedAt,
    );
    return outcome ?? merged;
  }

  /**
   * «QO'SHILDI» SIGNALINI TIKLASH — webhook yo'qolgan rollback.
   *
   * Rollbackda Rizo Elchi qolgan qismini faqat `merged` signali bo'yicha
   * qo'shadi (`OrderService.elchiUnmergedChildren`). Webhooklar yo'qolsa
   * signal kelmaydi va kuryerdagi bola noto'g'ri ajratiladi. Shuning uchun
   * asl posilka Elchi'da rollback qilingan bo'lsa, Rizo bilgan va hali
   * kuryerdagi (`CANCELLED`) har bir qolgan qism uchun — Rizo'da asl buyurtma
   * hali sotilgan bo'lsa ajratilmagan bolalar (rollback shu tikda keladi),
   * allaqachon `WAITING` bo'lsa ajratilgan bolalar (`waiting` webhooki kelgan,
   * `merged` yo'qolgan — `mergeDetachedElchiChild` kechikib qo'shadi):
   *   - `remainders[]` kelgan va unda YO'Q — Elchi uni qo'shgan (kontrakt:
   *     qo'shilgan qolgan qism ro'yxatdan chiqadi) → `merged` qo'llanadi;
   *   - `remainders[]` da BOR — tirik, qo'shilmagan → tegilmaydi;
   *   - `remainders` maydoni umuman kelmagan — Elchi barcha qolgan qismlar
   *     qo'shilganda ham, o'qiy olmaganda ham maydonni bermaydi. Bu ikkisini
   *     ajratib bo'lmaydi, shuning uchun avvalgi qoida: kuryerdagi bola
   *     qo'shilgan deb olinadi (eng ko'p uchraydigan holat).
   *     ⚠️ Rizo'da rollback ALLAQACHON qo'llangan bo'lsa (ajratilgan bolalar)
   *     bu taxmin xavfli: avvalgi sotuvdan qolib, filial/markazda qabul
   *     qilingan qism ham `CANCELLED` va ajratilgan, Elchi esa uni hech qachon
   *     qo'shmaydi (Elchi-Backend #926). Bunda bola faqat SUMMA mos kelsa
   *     qo'shiladi: Rizo asl buyurtmasi + bola = Elchi asl posilkasi.
   *     (Elchi partner GET qolgan qismni alohida qaytarmaydi — 404.)
   */
  private async reconcileMergedRemainders(
    config: ElchiConfigEntity,
    shipment: ElchiShipmentEntity,
    remote: ElchiShipmentStatusResponse | null | undefined,
    fetchedAt: number,
  ): Promise<'applied' | null> {
    if (!isElchiRollbackTarget(remote?.status)) return null;
    // Elchi ro'yxatni 50 ta bilan cheklaydi — to'lgan ro'yxatda yo'q qism
    // qo'shilgan emas, shunchaki kesilgan bo'lishi mumkin: xulosa yo'q.
    if (
      Array.isArray(remote?.remainders) &&
      remote.remainders.length >= MAX_REMAINDERS
    ) {
      return null;
    }
    const rootOrder = await this.orderRepo.findOne({
      where: { id: shipment.order_id },
      select: ['id', 'status', 'total_price'],
    });
    if (!rootOrder) return null;
    const rolledBack = rootOrder.status === Order_status.WAITING;
    if (!rolledBack && !isElchiSaleStatus(rootOrder.status)) return null;

    const known = await this.shipmentRepo.find({
      where: { remainder_of_shipment_id: shipment.id },
      select: ['id', 'order_id', 'elchi_shipment_id', 'elchi_status'],
    });
    const candidates = known.filter(
      (s) =>
        String(s.elchi_shipment_id ?? '').trim() &&
        normalizeElchiStatus(s.elchi_status ?? '') !== 'merged',
    );
    if (!candidates.length) return null;

    const atCourier = await this.orderRepo.find({
      where: {
        id: In(candidates.map((s) => s.order_id)),
        status: Order_status.CANCELLED,
        partial_detached_at: rolledBack ? Not(IsNull()) : IsNull(),
      },
      select: ['id', 'total_price'],
    });
    const childTotal = new Map(
      atCourier.map((o) => [o.id, Number(o.total_price) || 0]),
    );
    const listed = Array.isArray(remote?.remainders)
      ? new Set(
          remote.remainders.map((r) =>
            String(r?.remaining_shipment_id ?? '').trim(),
          ),
        )
      : null;

    const remoteTotal = Number(remote?.total_price ?? NaN);
    let rizoTotal = Number(rootOrder.total_price) || 0;
    let outcome: 'applied' | null = null;
    for (const s of candidates) {
      const remainingId = String(s.elchi_shipment_id).trim();
      const price = childTotal.get(s.order_id);
      if (price === undefined) continue;
      if (listed?.has(remainingId)) continue;
      if (rolledBack && !listed) {
        const withChild = rizoTotal + price;
        if (
          !Number.isFinite(remoteTotal) ||
          Math.abs(withChild - remoteTotal) > 0.01
        ) {
          continue;
        }
        rizoTotal = withChild;
      }
      const res = await this.webhookService.applyStatusUpdate(
        config,
        {
          event: 'shipment.remainder_status_changed',
          external_order_id: shipment.order_id,
          shipment_id: shipment.elchi_shipment_id ?? undefined,
          status: 'merged',
          remaining_shipment_id: remainingId,
          occurred_at: new Date(
            fetchedAt - ELCHI_RECONCILE_CLOCK_MARGIN_MS,
          ).toISOString(),
        },
        { confirmedByElchi: true },
      );
      this.logger.log(
        `Elchi solishtirish (qo'shilgan qolgan qism): order=${shipment.order_id} ` +
          `qolgan=${remainingId} ${listed ? "ro'yxatda yo'q" : "ro'yxat kelmadi"}: ` +
          `${res.message}`,
      );
      if (res.status === 'success') outcome = 'applied';
    }
    return outcome;
  }

  /**
   * Elchi bilan PUL SHARTLARINI solishtiradi. Nomuvofiqlik matnini qaytaradi,
   * hammasi joyida bo'lsa `null`.
   *
   * NEGA KERAK. Bizda buyurtma sotilganda kuryer kassasiga
   * `total_price − PCS'dagi_Elchi_tarifi` yozildi. Elchi esa o'z bazasida
   * `total_price − O'ZINING_tarifi` ni bizga qarz deb yozadi. Ikki tarif
   * ajralsa (masalan Elchi narxini oshirdi, bizga aytmadi) — biz kutgan
   * summa kelmaydi va farq HAR BUYURTMADA jimgina yo'qoladi. Hech qaysi
   * ekranda ko'rinmaydi, chunki ikkala tomon ham o'zicha "to'g'ri" hisoblaydi.
   *
   * IKKI TEKSHIRUV:
   *   A) Narx: Elchi'dagi `total_price` biz yuborgan summa bilan teng bo'lsin.
   *      Farq bo'lsa kimdir Elchi tomonda narxni o'zgartirgan.
   *   B) Tarif: Elchi ushlab qolgan tarif (`elchi_fee`; bo'lmasa
   *      `total_price − to_be_paid`) bizdagi tarif bilan teng bo'lsin.
   *
   * ⚠️ Faqat SOTILGAN posilkada ishlaydi. Sotuvgacha `to_be_paid` to'liq COD
   * ga teng (tarif hali ushlanmagan), shuning uchun (B) ni qo'llash SOXTA
   * nomuvofiqlik berardi.
   */
  private async verifyMoney(
    shipment: ElchiShipmentEntity,
    remote: ElchiShipmentStatusResponse | null,
  ): Promise<string | null> {
    if (!remote) return null;
    if (
      !SOLD_ELCHI_STATUSES.includes(normalizeElchiStatus(remote.status ?? ''))
    )
      return null;

    const order = await this.orderRepo.findOne({
      where: { id: shipment.order_id },
      select: [
        'id',
        'order_number',
        'total_price',
        'where_deliver',
        'courier_tariff',
      ],
    });
    if (!order) return null;

    /**
     * A) Narx — buyurtmaning HOZIRGI narxi bilan (`cod_amount_sent` EMAS):
     * Elchi narxni o'zgartirsa biz uni QABUL QILAMIZ, eski summa bilan
     * solishtirish har qabul qilingan o'zgarishni soxta nomuvofiqlik qilardi.
     *
     * B) Tarif — Elchi'ning `elchi_fee` (sotuv snapshoti) bizdagi tarif bilan
     * (pul-2). Bizdagi tarif — sotuvda kuryer kassasiga ayirilgani
     * (`order.courier_tariff`), bo'lmasa vakil-kuryer tarifi. `elchi_fee`
     * kelmasa — eski zaxira: `narx − to_be_paid`.
     */
    const expectedTariff =
      order.courier_tariff != null
        ? Number(order.courier_tariff)
        : await this.expectedElchiTariff(order.where_deliver);

    return elchiMoneyIssue({
      orderNumber: order.order_number,
      bookedPrice: Number(order.total_price ?? 0),
      sentPrice: Number(shipment.cod_amount_sent ?? 0),
      remoteTotal: remote.total_price,
      elchiFee: remote.elchi_fee,
      collectedFromCustomer: remote.collected_from_customer,
      remoteOwed: remote.cod_amount,
      expectedTariff,
    });
  }

  /**
   * Vakil-kuryerning shu yetkazish turi uchun tarifi.
   *
   * Sotuv paytida kuryer kassasiga aynan shu tarif ayirilib yozilgan, shuning
   * uchun solishtiruv ham shunga tayanishi kerak. Kuryer yoki tarif yo'q
   * bo'lsa `null` — tekshiruv o'tkazib yuboriladi (soxta nomuvofiqlik
   * berishdan ko'ra jim qolish yaxshi).
   */
  private async expectedElchiTariff(
    whereDeliver: Where_deliver | null,
  ): Promise<number | null> {
    const config = await this.configRepo.findOne({
      where: {},
      order: { created_at: 'ASC' },
    });
    if (!config?.elchi_courier_user_id) return null;

    const courier = await this.userRepo.findOne({
      where: { id: config.elchi_courier_user_id },
      select: ['id', 'tariff_home', 'tariff_center'],
    });
    if (!courier) return null;

    const raw =
      whereDeliver === Where_deliver.CENTER
        ? courier.tariff_center
        : courier.tariff_home;
    const tariff = Number(raw ?? NaN);
    return Number.isFinite(tariff) ? tariff : null;
  }

  /** Nomuvofiqlikni posilkaga yozadi — admin paneldagi filtr shu maydonlarni o'qiydi. */
  /**
   * Nomuvofiqlikni posilkaga QO'SHADI (koordinator review SF5) — webhook
   * `appendMismatch` kabi. Ilgari sabab USTIDAN yozilardi: amal yozgan
   * nomuvofiqlik (masalan «narx pasaydi») pul tekshiruvi matni bilan
   * o'chib ketardi. Ayni matn takror qo'shilmaydi.
   */
  /**
   * `aboutElchiId` — sabab shu Elchi posilkasi haqida bo'lsa: matnda u
   * allaqachon tilga olingan bo'lsa (masalan webhook yozgan) qayta
   * yozilmaydi.
   */
  private async flagMismatch(
    shipmentId: string,
    reason: string,
    aboutElchiId?: string,
  ): Promise<boolean> {
    const fresh = await this.shipmentRepo.findOne({
      where: { id: shipmentId },
      select: ['id', 'mismatch_reason'],
    });
    const prev = String(fresh?.mismatch_reason ?? '').trim();
    if (prev.includes(reason)) return false;
    if (aboutElchiId && mentionsElchiShipment(prev, aboutElchiId)) return false;
    await this.shipmentRepo.update(
      { id: shipmentId },
      {
        mismatch_at: Date.now(),
        mismatch_reason: prev ? `${prev} | ${reason}` : reason,
      },
    );
    return true;
  }

  /**
   * "Tekshirildi" belgisini yangilaydi — status o'zgarmasa ham.
   *
   * Bu aylanishning YURAGI: aks holda tartib o'zgarmay, ayni posilkalar
   * qayta-qayta tekshirilib, boshqalari navbatga hech qachon kelmasdi.
   */
  /**
   * Bir bo'lak (≤100) posilka holatini bitta so'rovda oladi.
   * `null` — batch ishlamadi, chaqiruvchi bittalab so'rashga o'tadi.
   */
  private async fetchStatusBatch(
    chunk: ElchiShipmentEntity[],
  ): Promise<Map<string, ElchiShipmentStatusResponse> | null> {
    try {
      const res = await this.api.getShipmentsStatus(
        chunk.map((s) => String(s.elchi_shipment_id)),
      );
      return new Map(
        res.items
          .filter((item) => item?.shipment_id != null)
          .map((item) => [String(item.shipment_id), item]),
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Elchi batch holat so'rovi ishlamadi — bittalab so'raladi: ${msg}`,
      );
      return null;
    }
  }

  /**
   * Buyurtma holati: partiyada `findOpenShipments` uni JOIN bilan oladi,
   * bitta posilka sinxronida (`reconcileOne`) alohida o'qiladi.
   */
  /**
   * Xarajat farqi bormi (pul-1): Elchi'dagi `extra_cost` biz yozgandan
   * farq qiladi, yoki yozilgan-u, sotuvchidan yechilmay qolgan (webhook
   * yechishdan oldin uzilgan). Eski qatorlar (`extra_cost_settled` NULL)
   * va hali kutilayotgan buyurtma hisobga olinmaydi — aks holda ular har
   * tikda behuda qayta ishlanardi.
   */
  private async extraCostNeedsSettle(
    shipment: ElchiShipmentEntity,
    remote: { extra_cost?: number | null } | null | undefined,
  ): Promise<boolean> {
    if (!isElchiCancelExtraCostEnabled()) return false;
    if (shipment.extra_cost_settled == null) return false;
    const reported = Math.trunc(Number(shipment.extra_cost_reported ?? 0) || 0);
    const remoteExtra = remote?.extra_cost;
    if (
      remoteExtra !== undefined &&
      Math.trunc(Number(remoteExtra ?? 0) || 0) !== reported
    ) {
      return true;
    }
    if (reported <= Math.trunc(Number(shipment.extra_cost_settled) || 0)) {
      return false;
    }
    if (shipment.mismatch_at) return false;
    return isOrderElchiExtraCostChargeable(await this.orderStatusOf(shipment));
  }

  private async orderStatusOf(
    shipment: ElchiShipmentEntity,
  ): Promise<string | null> {
    const joined = (shipment as { order?: { status?: string } }).order?.status;
    if (joined) return joined;
    const order = await this.orderRepo.findOne({
      where: { id: shipment.order_id },
      select: ['id', 'status'],
    });
    return order?.status ?? null;
  }

  private async touchSynced(shipmentId: string): Promise<void> {
    await this.shipmentRepo.update(
      { id: shipmentId },
      { last_synced_at: Date.now() },
    );
  }
}
