import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { ElchiConfigEntity } from 'src/core/entity/elchi-config.entity';
import { ElchiShipmentEntity } from 'src/core/entity/elchi-shipment.entity';
import { OrderEntity } from 'src/core/entity/order.entity';
import { UserEntity } from 'src/core/entity/users.entity';
import { Where_deliver } from 'src/common/enums';
import { ElchiApiService } from './elchi-api.service';
import { isElchiCancelExtraCostEnabled } from './utils/elchi-flags';
import { ElchiWebhookService } from './elchi-webhook.service';
import {
  elchiReapplyAction,
  elchiStatusHasNoSale,
  isOrderElchiExtraCostChargeable,
  normalizeElchiStatus,
  type ElchiTerminalAction,
} from './utils/elchi-status.mapper';
import { ElchiShipmentStatusResponse } from './dto/elchi-api.dto';
import { elchiPayloadFromRemote } from './utils/elchi-remote-payload';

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

/**
 * Bizdagi pul snapshoti Elchi'dagi KUTILGAN qiymatdan farq qiladimi.
 *
 * `expected`:
 *   • `undefined` → Elchi maydonni bermadi, solishtirilmaydi;
 *   • `null`      → Elchi'da summa yo'q (bizda ham bo'sh bo'lishi kerak);
 *   • son         → tiyingacha teng bo'lishi kerak (DB'da `numeric(…,2)`).
 * Son bo'lmagan axlat qiymat solishtirilmaydi.
 */
export function moneyDiffers(
  local: string | number | null | undefined,
  expected: unknown,
): boolean {
  if (expected === undefined) return false;
  let want: string | null;
  if (expected === null) {
    want = null;
  } else {
    const n = Number(expected);
    if (!Number.isFinite(n)) return false;
    want = n.toFixed(2);
  }
  const have = local == null ? null : Number(local).toFixed(2);
  return have !== want;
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
            'AND COALESCE(s.extra_cost_reported, 0) > s.extra_cost_settled))',
          { terminal: TERMINAL_ELCHI_STATUSES },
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
  ): Promise<'applied' | 'unchanged' | 'mismatch'> {
    const remote =
      prefetched ?? (await this.api.getShipment(shipment.elchi_shipment_id!));
    const remoteStatus = String(remote?.status ?? '').trim();

    if (!remoteStatus) {
      await this.touchSynced(shipment.id);
      return 'unchanged';
    }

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
      return 'unchanged';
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
     */
    const moneyIssue = await this.verifyMoney(shipment, remote);
    if (moneyIssue) {
      await this.flagMismatch(shipment.id, moneyIssue);
      this.logger.error(
        `ELCHI PUL NOMUVOFIQLIGI: order=${shipment.order_id} — ${moneyIssue}`,
      );
      return 'mismatch';
    }

    if (outcome.note && /nomuvofiq/i.test(outcome.message)) return 'mismatch';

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
   *   B) Tarif: Elchi ushlab qolgan summa (`total_price − to_be_paid`) bizdagi
   *      vakil-kuryer tarifi bilan teng bo'lsin.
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
      select: ['id', 'order_number', 'total_price', 'where_deliver'],
    });
    if (!order) return null;

    const sent = Number(shipment.cod_amount_sent ?? 0);

    /**
     * --- A) Bizning daftarimiz Elchi narxini AKS ETTIRADIMI ---
     *
     * ⚠️ Solishtiruv `cod_amount_sent` (jo'natishda yuborilgan summa) bilan
     * EMAS, buyurtmaning HOZIRGI narxi bilan. Sababi: Elchi narxni
     * o'zgartirsa (500 000 -> 450 000) biz endi uni QABUL QILAMIZ va
     * `total_price`ni yangilaymiz. Eski summa bilan solishtirsak, har bir
     * qabul qilingan o'zgarish SOXTA nomuvofiqlik bo'lib chiqardi.
     *
     * Ya'ni bu tekshiruv endi boshqa savolga javob beradi: narx o'zgarishi
     * bizda QO'LLANDIMI? Qo'llanmagan bo'lsa (masalan buyurtma allaqachon
     * sotilgan edi va narx yangilanmadi) — farq qoladi va belgilanadi.
     */
    const bookedPrice = Number(order.total_price ?? 0);
    const remoteTotal = Number(remote.total_price ?? NaN);
    if (
      Number.isFinite(remoteTotal) &&
      Math.abs(remoteTotal - bookedPrice) > 0.01
    ) {
      return (
        `narx farqi: bizda ${bookedPrice}, Elchi'da ${remoteTotal} ` +
        `(#${order.order_number}, jo'natishda ${sent} edi) — narx ` +
        `o'zgarishi qo'llanmagan`
      );
    }

    // --- B) Tarif tengmi ---
    const remoteOwed = Number(remote.cod_amount ?? NaN);
    if (!Number.isFinite(remoteOwed)) return null;

    // Tarif farqini HOZIRGI narx ustida hisoblaymiz: narx o'zgarishi
    // qabul qilingandan keyin kassaga aynan shu narx bo'yicha yozilgan.
    const base = Number.isFinite(remoteTotal) ? remoteTotal : bookedPrice;
    const elchiKept = base - remoteOwed;

    const expectedTariff = await this.expectedElchiTariff(order.where_deliver);
    if (expectedTariff == null) return null;

    if (Math.abs(elchiKept - expectedTariff) > 0.01) {
      return (
        `tarif farqi: Elchi ${elchiKept} ushlab qoldi, bizda tarif ` +
        `${expectedTariff} (#${order.order_number}) — kuryer kassasiga ` +
        `${base - expectedTariff} yozilgan, Elchi ${remoteOwed} qarzdor`
      );
    }

    return null;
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
  private async flagMismatch(
    shipmentId: string,
    reason: string,
  ): Promise<void> {
    await this.shipmentRepo.update(
      { id: shipmentId },
      { mismatch_at: Date.now(), mismatch_reason: reason },
    );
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
