import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Not, Repository } from 'typeorm';
import { ElchiConfigEntity } from 'src/core/entity/elchi-config.entity';
import { ElchiShipmentEntity } from 'src/core/entity/elchi-shipment.entity';
import { OrderEntity } from 'src/core/entity/order.entity';
import { UserEntity } from 'src/core/entity/users.entity';
import { Order_status, Status, Where_deliver } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { ElchiApiException, ElchiApiService } from './elchi-api.service';
import { ElchiConfigService } from './elchi-config.service';
import { elchiCustomerProblem } from './utils/elchi-phone';
import { elchiLabelTokenProblem } from './utils/elchi-label-token';
import { BRAND_NAME } from 'src/config/brand';
import { orderLabelQrValue } from 'src/common/utils/order-label-qr.util';
import { normalizeElchiStatus } from './utils/elchi-status.mapper';
import { elchiComment } from './utils/elchi-comment';
import type { ElchiCreateShipmentRequest } from './dto/elchi-api.dto';

/** Bu provayderning slug'i — `order.control_owner` va `users.external_provider`da. */
export const ELCHI_PROVIDER = 'elchi';

/**
 * Elchi avvalgi posilkani qaytardi (idempotent) va u `new` emas — Elchi
 * yangi posilka ochmaydi. Qayta urinish o'sha javobni beradi.
 */
class ElchiStaleShipmentError extends BadRequestException {}

/** Operator uchun sabab: Elchi'da avvalgi posilka bor va u `new` emas. */
function previousShipmentReason(
  elchiShipmentId: string,
  status: string,
): string {
  return (
    `Elchi'da bu buyurtmaning avvalgi posilkasi bor (№${elchiShipmentId}, ` +
    `holat «${status}») — Elchi uni qayta yaratmaydi va posilka ` +
    `yetkazilmay qoladi. Buyurtmani boshqa kuryer bilan yuboring yoki ` +
    `Elchi bilan gaplashing`
  );
}

/**
 * Yakunlangan buyurtma Elchi'ga JO'NATILMAYDI — aks holda darhol nomuvofiqlik
 * tug'iladi (Elchi yetkazishga urinadi, bizda esa allaqachon yopilgan).
 */
const ELCHI_SKIP_ORDER_STATUSES: Order_status[] = [
  Order_status.SOLD,
  Order_status.PAID,
  Order_status.PARTLY_PAID,
  Order_status.CANCELLED,
  Order_status.CANCELLED_SENT,
  Order_status.CLOSED,
];

/** Auto-retry: jo'natilmagan (elchi_shipment_id IS NULL) posilkalar uchun. */
const ELCHI_AUTO_RETRY_MAX_ATTEMPTS = 6;
const ELCHI_AUTO_RETRY_BATCH_LIMIT = 30;
const ELCHI_REDISPATCH_DELAY_MS = 300;
/**
 * Qatorsiz «yetim» buyurtmani faqat shu muddat ichida o'zgargan bo'lsa
 * avtomatik yuboramiz. Integratsiya yoqilishidan OLDIN vakil-kuryer
 * pochtasida qolib ketgan eski buyurtmalarni (ular qo'lda yuritilgan bo'lishi
 * mumkin) to'satdan Elchi'ga jo'natib yubormaslik uchun.
 */
const ELCHI_ORPHAN_WINDOW_MS = 7 * 24 * 60 * 60_000;

/**
 * Elchi kunlik qabulni yopganda qaytaradigan kod (`409`).
 *
 * Posilka YARATILMAGAN, lekin bu xato emas: `reopens_at` dan keyin ayni
 * `external_order_id` bilan qayta yuborish ishlaydi (kalit band qilinmaydi).
 */
export const ELCHI_INTAKE_CLOSED_CODE = 'ORDER_INTAKE_CLOSED';

/** Elchi bekor qilishni rad etgan kodlar (`409`, MARKETPLACE_API §5.4). */
export const ELCHI_CANCEL_REFUSAL_CODES = {
  DELIVERED: 'SHIPMENT_DELIVERED',
  NOT_CANCELLABLE: 'SHIPMENT_NOT_CANCELLABLE',
} as const;

/**
 * Elchi bekor qilishni rad etdi — operator nima qilishini aytadigan matn.
 * Boshqa xato bo'lsa `null` (chaqiruvchi umumiy matnni ishlatadi).
 */
export function elchiCancelRefusalText(error: unknown): string | null {
  if (!(error instanceof ElchiApiException)) return null;
  const status = error.elchiStatus ? `«${error.elchiStatus}»` : null;
  if (error.code === ELCHI_CANCEL_REFUSAL_CODES.DELIVERED) {
    return (
      `Posilka Elchi'da yetkazilgan${status ? ` (${status})` : ''} — bekor ` +
      `qilib bo'lmaydi. Elchi sotuvni qaytarsa, holat o'zi yangilanadi.`
    );
  }
  if (error.code === ELCHI_CANCEL_REFUSAL_CODES.NOT_CANCELLABLE) {
    return (
      `Posilka Elchi'da ${status ?? 'hozirgi'} holatida — Elchi qo'lida, ` +
      BRAND_NAME +
      ` uni bekor qila olmaydi. Elchi operatori bilan bog'laning: posilka ` +
      `yetkazilmasa odatdagi qaytish zanjiri bilan qaytadi.`
    );
  }
  return null;
}
/** `reopens_at` kelmasa yoki o'qib bo'lmasa — shuncha kutamiz. */
const ELCHI_INTAKE_FALLBACK_PAUSE_MS = 30 * 60_000;
/** Buzilgan `reopens_at` bizni cheksiz to'xtatib qo'ymasin. */
const ELCHI_INTAKE_MAX_PAUSE_MS = 72 * 60 * 60_000;
const TASHKENT_OFFSET_MS = 5 * 60 * 60_000;

/** `reopens_at` ni operator o'qiydigan Toshkent vaqtiga aylantiradi. */
function formatTashkentTime(ms: number): string {
  return `${new Date(ms + TASHKENT_OFFSET_MS)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ')} (Toshkent)`;
}

/** Operator ko'radigan xabar (`last_error` va qo'lda qayta jo'natish javobi). */
function intakeClosedMessage(untilMs: number): string {
  return (
    `Elchi bugungi qabulni yopgan — ${formatTashkentTime(untilMs)} dan ` +
    `keyin avtomatik qayta yuboriladi`
  );
}

@Injectable()
export class ElchiShipmentService {
  private readonly logger = new Logger(ElchiShipmentService.name);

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
    private readonly configService: ElchiConfigService,
    private readonly activityLog: ActivityLogService,
  ) {}

  // ===================== AUTO-RETRY (JO'NATILMAGANLAR) =====================

  /**
   * JO'NATILMAGAN POSILKALARNI QAYTA JO'NATADI (LDG naqshi bilan bir xil).
   *
   * ⚠️ NEGA KERAK (E2E integratsiya P0). `dispatchOrdersToElchi` fire-and-forget:
   * Elchi 502 qaytarsa yoki tarmoq uzilsa, posilka `elchi_shipment_id IS NULL`
   * bilan qoladi va HECH KIM qayta urinmaydi — buyurtma Rizoda "yo'lda",
   * Elchida umuman yo'q, hech qaysi tizim yetkazmaydi. reconcile ham yordam
   * bermaydi: u `elchi_shipment_id IS NOT NULL` shartiga tayanadi, ya'ni
   * umuman yaratilmagan posilkani KO'RMAYDI. LDG'da aynan shu maqsadda
   * auto-retry cron bor (`ldg-admin.service.ts:autoRetryCron`), Elchida yo'q
   * edi.
   *
   * `createShipmentForOrder` idempotent va send_attempts/last_error ni o'zi
   * boshqaradi (muvaffaqiyatda `elchi_shipment_id` to'ladi, xatoda
   * `send_attempts++` va throw) — shu bois shunchaki qayta chaqiramiz.
   */
  async autoRetryUnsentShipments(): Promise<{
    retried: number;
    success: number;
    failed: number;
  }> {
    // Eng eski qator — boshqa barcha o'qishlar bilan bir xil. Tartibsiz
    // o'qish takroriy bo'sh qatorni olib, qayta yuborishni jim o'chirardi.
    const config = await this.configRepo.findOne({
      where: {},
      order: { created_at: 'ASC' },
    });
    if (!config?.is_active || !config.elchi_courier_user_id) {
      return { retried: 0, success: 0, failed: 0 };
    }
    // Elchi qabulni yopgan — ochilguncha so'rov yubormaymiz (urinishlar
    // shu orada behuda sarflanib, posilka abadiy yaratilmay qolardi).
    if (this.intakeClosedUntilMs() !== null) {
      return { retried: 0, success: 0, failed: 0 };
    }

    /**
     * XAVFSIZLIK TO'RI — QATORSIZ YETIM BUYURTMALAR (qabul-1, 2026-12-09).
     *
     * `sendPost` endi har buyurtma uchun `elchi_shipment` qatorini pochta
     * tranzaksiyasi ichida yaratadi. Lekin undan oldin jo'natilgan (yoki
     * boshqa yo'l bilan Elchi pochtasiga tushgan) buyurtmada qator bo'lmasligi
     * mumkin: pochta Elchi kuryerida, buyurtma «Yo'lda», boshqaruv hali
     * Elchi'ga o'tmagan — va uni hech kim yubormaydi. Bunday buyurtmalar
     * `createShipmentForOrder` ga beriladi: u qatorni o'zi yaratadi, xato
     * bo'lsa `last_error` ga yozadi — shundan keyin oddiy navbatda yuradi.
     * Faqat oxirgi `ELCHI_ORPHAN_WINDOW_MS` ichida o'zgargan buyurtmalar.
     */
    const orphans = await this.orderRepo
      .createQueryBuilder('o')
      .innerJoin('o.post', 'p')
      .leftJoin(ElchiShipmentEntity, 's', 's.order_id = o.id')
      .select(['o.id'])
      .where('p.courier_id = :elchiCourier', {
        elchiCourier: config.elchi_courier_user_id,
      })
      .andWhere('o.status = :onTheRoad', {
        onTheRoad: Order_status.ON_THE_ROAD,
      })
      .andWhere('o.control_owner IS NULL')
      .andWhere('s.id IS NULL')
      /**
       * ⚠️ Oyna POCHTA vaqti bo'yicha (koordinator review SF11), buyurtmaning
       * `updated_at` i bo'yicha EMAS: buyurtmaga istalgan tegish (izoh,
       * cron, hisobot) `updated_at` ni yangilab, integratsiyadan oldin
       * qolib ketgan eski buyurtmani ham oynaga qaytarardi. Pochta kuryerga
       * biriktirilgan payt (`courier_assigned_at`, eski pochtada NULL —
       * `created_at`) esa jo'natish vaqtini aniq beradi.
       */
      .andWhere(
        'COALESCE(p.courier_assigned_at, p.created_at) > :orphanSince',
        {
          orphanSince: Date.now() - ELCHI_ORPHAN_WINDOW_MS,
        },
      )
      .orderBy('o.created_at', 'ASC')
      .limit(ELCHI_AUTO_RETRY_BATCH_LIMIT)
      .getMany();

    // ⚠️ `take(0)` TypeORM'da "cheklovsiz" degani — sig'im qolmasa so'ramaymiz.
    const capacity = ELCHI_AUTO_RETRY_BATCH_LIMIT - orphans.length;
    const shipments =
      capacity <= 0 ? [] : await this.findUnsentShipments(config, capacity);

    const orderIds = [
      ...orphans.map((order) => order.id),
      ...shipments.map((shipment) => shipment.order_id),
    ];

    let success = 0;
    let failed = 0;
    for (const orderId of orderIds) {
      /**
       * Shu buyurtmani hozir boshqa yo'l (fon jo'natish tsikli, qo'lda qayta
       * jo'natish) yuboryapti — tegmaymiz, xato ham sanamaymiz
       * (`createShipmentForOrder` dagi in-flight to'plami).
       */
      if (this.inFlightOrderIds().has(orderId)) continue;
      try {
        await this.createShipmentForOrder(orderId);
        success++;
      } catch {
        // Xato `createShipmentForOrder` ichida `last_error`/`send_attempts`
        // ga allaqachon yozildi — bu yerda jimgina keyingisiga o'tamiz.
        failed++;
      }
      await new Promise((r) => setTimeout(r, ELCHI_REDISPATCH_DELAY_MS));
    }

    if (orderIds.length > 0) {
      this.logger.log(
        `Elchi auto-retry: ${orderIds.length} ta yuborilmagan qayta urinildi ` +
          `(shundan qatorsiz ${orphans.length} ta), ${success} yuborildi, ` +
          `${failed} xato`,
      );
    }
    return { retried: orderIds.length, success, failed };
  }

  /** Elchi'ga hali yetmagan posilka qatorlari (auto-retry navbati). */
  private findUnsentShipments(
    config: ElchiConfigEntity,
    limit: number,
  ): Promise<ElchiShipmentEntity[]> {
    return (
      this.shipmentRepo
        .createQueryBuilder('s')
        .leftJoin('s.order', 'o')
        .leftJoin('o.post', 'p')
        .where('s.elchi_shipment_id IS NULL')
        /**
         * ⚠️ Faqat pochtasi HALI Elchi kuryerida turgan buyurtmalar. Pochta
         * boshqa kuryerga o'tkazilgan bo'lsa (jo'natish muvaffaqiyatsiz
         * bo'lgandan keyin), uni Elchi'ga qayta yuborish ikki kuryer bitta
         * buyurtmani yetkazishiga olib kelardi.
         */
        .andWhere('p.courier_id = :elchiCourier', {
          elchiCourier: config.elchi_courier_user_id,
        })
        .andWhere('s.send_attempts < :max', {
          max: ELCHI_AUTO_RETRY_MAX_ATTEMPTS,
        })
        // Faqat faol (yakunlanmagan) buyurtmalar — yopilganni qayta jo'natmaymiz.
        .andWhere('o.status NOT IN (:...skip)', {
          skip: ELCHI_SKIP_ORDER_STATUSES,
        })
        /**
         * Hali urinilmagan qator ham DARHOL olinadi (ilgari 15 daqiqa kutardi).
         * Fon tsikli ayni buyurtmani yuborayotgan bo'lsa, ikki marta ketmasligini
         * in-flight to'plami ta'minlaydi (`autoRetryUnsentShipments`,
         * `createShipmentForOrder`); ketma-ket ikkinchi chaqiruv esa «ayni
         * pochta uchun yuborilgan» qisqa yo'lidan qaytadi.
         */
        .orderBy('s.send_attempts', 'ASC')
        .addOrderBy('s.created_at', 'ASC')
        .take(limit)
        .getMany()
    );
  }

  /**
   * Auto-retry cron — har 2 daqiqada yuborilmagan posilkalarni qayta jo'natishga
   * urinadi (backoff: send_attempts oshgan sari kamroq ustuvor). "Tizim o'zini
   * o'zi tuzatadi" qatlami: 502/tarmoq uzilishi operator aralashuvisiz yetadi.
   */
  @Cron('30 */2 * * * *', { timeZone: 'Asia/Tashkent' })
  async autoRetryElchiCron(): Promise<void> {
    try {
      await this.autoRetryUnsentShipments();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Elchi auto-retry cron xatosi: ${msg}`);
    }
  }

  // ===================== KILL SWITCH =====================

  /**
   * Elchi'ga jo'natishning YAGONA to'sig'i. Barcha dispatch yo'llari shu
   * metoddan o'tadi (pochta jo'natish darvozasi `assertPostDispatchable`,
   * qo'lda qayta jo'natish, auto-retry) — integratsiya o'chiq bo'lsa pochta
   * Elchi kuryeriga umuman jo'natilmaydi.
   *
   * Ierarxiya: sozlama bormi → master kalit yoqilganmi → virtual kuryer
   * bloklanmaganmi.
   */
  async assertElchiDispatchEnabled(): Promise<ElchiConfigEntity> {
    const config = await this.configRepo.findOne({
      where: {},
      order: { created_at: 'ASC' },
    });
    if (!config) {
      throw new ServiceUnavailableException(
        'Elchi sozlamalari topilmadi — avval sozlamalarni kiriting',
      );
    }
    if (!config.is_active) {
      throw new ServiceUnavailableException("Elchi integratsiyasi o'chirilgan");
    }

    // Virtual kuryer bloklangan bo'lsa dispatch ham to'xtaydi — operator uchun
    // bu "tez tormoz": kuryerni bloklash butun oqimni to'xtatadi.
    if (config.elchi_courier_user_id) {
      const courier = await this.userRepo.findOne({
        where: { id: config.elchi_courier_user_id },
        select: ['id', 'status'],
      });
      if (!courier || courier.status !== Status.ACTIVE) {
        throw new ServiceUnavailableException(
          "Elchi vakil-kuryeri bloklangan — jo'natish to'xtatildi",
        );
      }
    }

    if (!config.elchi_market_id) {
      throw new ServiceUnavailableException(
        'Elchi market akkaunti sozlanmagan (elchi_market_id)',
      );
    }

    return config;
  }

  // ===================== DARVOZA =====================

  /**
   * HUDUD DARVOZASI — pochta jo'natilishidan OLDIN chaqiriladi.
   *
   * QOIDA: hammasi yoki hech biri. Pochtada bitta ruxsatsiz tuman bo'lsa BUTUN
   * pochta bloklanadi.
   *
   * NEGA QISMAN JO'NATISH YO'Q. Agar bir qismini o'tkazib yuborsak, qolganlari
   * `ON_THE_ROAD` holatida "yetim" bo'lib qoladi: pochtada turadi, lekin hech
   * qaysi tizim ularni yetkazmaydi. Tuman bo'yicha avtomatik routing 2026-06-04
   * da aynan SHU muammo tufayli olib tashlangan — takrorlamaymiz.
   *
   * Bu ROUTER emas, DARVOZA: tizim buyurtmani tumaniga qarab o'zi
   * yo'naltirmaydi, operator baribir qo'lda "Elchi" kuryerini tanlaydi. Darvoza
   * faqat ruxsatsiz tumanni BLOKLAYDI (ochiq xato bilan).
   */
  async assertDistrictsAllowedForPost(
    orders: Array<{
      id: string;
      order_number?: number | null;
      district_id?: string | null;
      district?: { name?: string } | null;
    }>,
  ): Promise<void> {
    const blocked = await this.findBlockedByGate(orders);

    if (blocked.length) {
      const labels = blocked.map(
        (item) => `${item.label} (${item.district_name})`,
      );
      throw new BadRequestException(
        `Elchi'ga jo'natish bloklandi — quyidagi buyurtmalarning tumani ` +
          `ruxsat ro'yxatida yo'q: ${labels.join(', ')}. ` +
          `Tumanlarni Elchi sozlamalarida yoqing yoki bu buyurtmalarni ` +
          `pochtadan chiqaring.`,
      );
    }
  }

  /**
   * POCHTANI ELCHI'GA JO'NATISH DARVOZASI — `sendPost` tranzaksiyasi ichida,
   * buyurtmalar `ON_THE_ROAD` bo'lishidan OLDIN (qabul-1, qop-3).
   *
   * ⚠️ NIMA BUZILGAN EDI. Pochta faqat tuman darvozasidan o'tardi. Qolgan
   * tekshiruvlar (integratsiya yoqilganmi, market sozlanganmi, mijoz ismi va
   * telefoni) commit'dan KEYIN fon rejimida, `createShipmentForOrder` ichida
   * bajarilardi. Integratsiya o'chiq yoki telefon buzuq bo'lsa ham pochta
   * jo'natilib, qop yorlig'i chiqardi — posilka esa Elchi'da yaratilmay,
   * qopda jismonan ketib qolardi («11/12»).
   *
   * QOIDA — hammasi yoki hech biri (tuman darvozasi bilan bir xil): bitta
   * buyurtma o'tmasa butun pochta jo'natilmaydi va sabablar bitta xabarda
   * ko'rsatiladi.
   */
  async assertPostDispatchable(
    courierId: string,
    orders: Array<{
      id: string;
      order_number?: number | null;
      district_id?: string | null;
      district?: { name?: string } | null;
      customer?: { name?: string | null; phone_number?: string | null } | null;
      qr_code_token?: string | null;
    }>,
  ): Promise<ElchiConfigEntity> {
    // Kill-switch, vakil-kuryer bloklanmagani va market akkaunti.
    const config = await this.assertElchiDispatchEnabled();

    /**
     * Pochta aynan sozlamadagi vakil-kuryerga biriktirilishi shart:
     * auto-retry (`p.courier_id = elchi_courier_user_id`) va Elchi
     * holatlarini qo'llash shu kuryerga tayanadi. Boshqa kuryerda yoki
     * vakil-kuryer biriktirilmagan bo'lsa, posilka yiqilganda uni hech kim
     * qayta yubormasdi.
     */
    if (!config.elchi_courier_user_id) {
      throw new ServiceUnavailableException(
        'Elchi vakil-kuryeri biriktirilmagan — avval Elchi sozlamalarida kuryerni ulang',
      );
    }
    if (config.elchi_courier_user_id !== courierId) {
      throw new BadRequestException(
        "Tanlangan kuryer Elchi sozlamalaridagi vakil-kuryer emas — Elchi'ga " +
          "faqat o'sha kuryer orqali jo'natiladi",
      );
    }

    await this.assertDistrictsAllowedForPost(orders);

    const invalid = [
      ...this.findCustomerProblems(orders),
      ...this.findLabelProblems(orders),
      ...(await this.findPreviousShipmentProblems(orders)),
    ];
    if (invalid.length) {
      throw new BadRequestException(
        `Elchi'ga jo'natish bloklandi — Elchi bu buyurtmalarni qabul ` +
          `qilmaydi: ${invalid
            .map((item) => `${item.label} (${item.reason})`)
            .join(', ')}. Mijoz ma'lumotini tuzating yoki bu buyurtmalarni ` +
          `pochtadan chiqaring.`,
      );
    }

    return config;
  }

  /**
   * ELCHI'DA AVVALGI POSILKASI BOR BUYURTMALAR (koordinator, #1148).
   *
   * ⚠️ NIMA BUZILADI. `external_order_id = order.id` va Elchi shu kalit
   * bo'yicha idempotent: Elchi'da avval BEKOR qilingan (yoki sotilgan,
   * qabul qilingan) buyurtma Rizo'da qayta ochilib yangi pochtada
   * jo'natilsa, Elchi yangi posilka ochmaydi — eskisini qaytaradi. Rizo
   * uni «yetdi» deb boshqaruvni Elchi'ga berar, solishtiruv esa eski
   * `cancelled` ni qo'llab buyurtmani yana bekor qilardi — posilka hech
   * qachon yetkazilmasdi.
   *
   * `new` — posilka Elchi'ga hali topshirilmagan, qayta jo'natish uni
   * yangilaydi (Elchi #899: yangi qop qo'llanadi). Holat noma'lum (NULL)
   * bo'lsa darvoza to'smaydi — jo'natish javobi baribir tekshiriladi.
   */
  private async findPreviousShipmentProblems(
    orders: Array<{ id: string; order_number?: number | null }>,
  ): Promise<Array<{ order_id: string; label: string; reason: string }>> {
    const ids = orders.map((order) => order.id).filter(Boolean);
    if (!ids.length) return [];
    const rows = await this.shipmentRepo.find({
      where: { order_id: In(ids) },
      select: ['order_id', 'elchi_shipment_id', 'elchi_status'],
    });
    const byOrder = new Map(rows.map((row) => [row.order_id, row]));

    const problems: Array<{ order_id: string; label: string; reason: string }> =
      [];
    for (const order of orders) {
      const row = byOrder.get(order.id);
      const status = normalizeElchiStatus(String(row?.elchi_status ?? ''));
      if (!row?.elchi_shipment_id || !status || status === 'new') continue;
      problems.push({
        order_id: order.id,
        label: order.order_number ? `#${order.order_number}` : order.id,
        reason: previousShipmentReason(row.elchi_shipment_id, status),
      });
    }
    return problems;
  }

  /**
   * Yorliq QR tokeni Elchi `label_token` formatiga mos kelmaydigan
   * buyurtmalar (koordinator review SF9, `utils/elchi-label-token.ts`).
   * Token Elchi'ga AYNAN yorliqdagi qiymat bilan ketadi (`orderLabelQrValue`).
   */
  private findLabelProblems(
    orders: Array<{
      id: string;
      order_number?: number | null;
      qr_code_token?: string | null;
    }>,
  ): Array<{ order_id: string; label: string; reason: string }> {
    const problems: Array<{ order_id: string; label: string; reason: string }> =
      [];
    for (const order of orders) {
      const reason = elchiLabelTokenProblem(orderLabelQrValue(order));
      if (reason) {
        problems.push({
          order_id: order.id,
          label: order.order_number ? `#${order.order_number}` : order.id,
          reason,
        });
      }
    }
    return problems;
  }

  /**
   * Mijoz ismi/telefoni Elchi talabiga mos kelmaydigan buyurtmalar.
   * Telefon Elchi bilan AYNAN bir xil `+998` qoidasi bilan tekshiriladi
   * (`utils/elchi-phone.ts`).
   */
  private findCustomerProblems(
    orders: Array<{
      id: string;
      order_number?: number | null;
      customer?: { name?: string | null; phone_number?: string | null } | null;
    }>,
  ): Array<{ order_id: string; label: string; reason: string }> {
    const problems: Array<{ order_id: string; label: string; reason: string }> =
      [];
    for (const order of orders) {
      const reason = elchiCustomerProblem(order.customer);
      if (reason) {
        problems.push({
          order_id: order.id,
          label: order.order_number ? `#${order.order_number}` : order.id,
          reason,
        });
      }
    }
    return problems;
  }

  /**
   * POSILKA QATORLARINI OLDINDAN YARATISH — `sendPost` tranzaksiyasi ichida
   * (qabul-1, P0).
   *
   * ⚠️ NIMA BUZILGAN EDI. Qator faqat `createShipmentForOrder` ichida,
   * fon tsiklida yaratilardi. Tsikl o'rtasida server qayta ishga tushsa
   * (deploy `systemctl restart`), qolgan buyurtmalar uchun qator hech qachon
   * paydo bo'lmasdi. Auto-retry, solishtiruv va admin ro'yxati faqat
   * qatorlardan boshlaydi — ya'ni bu posilkalar Elchi'ga abadiy yetmasdi va
   * hech qayerda ko'rinmasdi.
   *
   * Endi qator pochta bilan BIR tranzaksiyada yoziladi: pochta jo'natildi
   * degani — har buyurtmaning navbatdagi qatori bor. Fon tsikli o'lsa,
   * auto-retry ularni o'zi davom ettiradi.
   *
   * Eski qator bo'lsa (buyurtma avval boshqa pochtada jo'natilgan) — yangi
   * urinish: Elchi ma'lumoti tozalanadi va urinishlar 0 dan boshlanadi
   * (`createShipmentForOrder` ham qayta jo'natishda xuddi shunday tozalaydi).
   */
  async prepareShipmentRows(
    manager: EntityManager,
    orderIds: string[],
    postId: string,
  ): Promise<void> {
    const ids = Array.from(new Set(orderIds.filter(Boolean)));
    if (!ids.length) return;

    const existing = await manager.find(ElchiShipmentEntity, {
      where: { order_id: In(ids) },
      select: ['id', 'order_id'],
    });
    const existingOrderIds = new Set(existing.map((row) => row.order_id));

    if (existing.length) {
      await manager.update(
        ElchiShipmentEntity,
        { id: In(existing.map((row) => row.id)) },
        {
          post_id: postId,
          elchi_shipment_id: null,
          qr_code_token: null,
          elchi_status: null,
          elchi_status_changed_at: null,
          send_attempts: 0,
          last_error: null,
          /**
           * Avvalgi urinishning nomuvofiqligi (masalan «QR mos emas») yangi
           * urinishga tegishli emas — natijasiga qarab qayta belgilanadi.
           * `elchi_batch_ref` ATAYLAB qoladi: Elchi'da posilka eski qop
           * bilan turibdi (SF12).
           */
          mismatch_at: null,
          mismatch_reason: null,
          updated_at: Date.now(),
        },
      );
    }

    const fresh = ids
      .filter((id) => !existingOrderIds.has(id))
      .map((orderId) =>
        manager.create(ElchiShipmentEntity, {
          order_id: orderId,
          post_id: postId,
          send_attempts: 0,
        }),
      );
    if (fresh.length) {
      await manager.save(ElchiShipmentEntity, fresh);
    }
  }

  /**
   * Darvoza tekshiruvining O'ZAGI — ruxsat etilmagan buyurtmalar ro'yxati.
   *
   * `assertDistrictsAllowedForPost` (xato tashlaydi) va UI'ning OLDINDAN
   * tekshiruvi (`previewGate`, xato tashlamaydi) AYNI shu metodni ishlatadi —
   * ikki yo'l ajralib ketmasligi uchun. Aks holda UI "hammasi joyida" deb
   * ko'rsatib, jo'natishda xato chiqishi mumkin edi.
   */
  private async findBlockedByGate(
    orders: Array<{
      id: string;
      order_number?: number | null;
      district_id?: string | null;
      district?: { name?: string } | null;
    }>,
  ): Promise<
    Array<{ order_id: string; label: string; district_name: string }>
  > {
    const blocked: Array<{
      order_id: string;
      label: string;
      district_name: string;
    }> = [];

    for (const order of orders) {
      const districtId = String(order.district_id ?? '').trim();
      const allowed = districtId
        ? await this.configService.isDistrictAllowed(districtId)
        : false;
      if (!allowed) {
        blocked.push({
          order_id: order.id,
          label: order.order_number ? `#${order.order_number}` : order.id,
          district_name: order.district?.name ?? 'tuman belgilanmagan',
        });
      }
    }

    return blocked;
  }

  /**
   * UI uchun OLDINDAN tekshiruv — jo'natish tugmasini bosishdan OLDIN.
   *
   * Nega kerak: darvoza xatosi jo'natish paytida chiqsa, operator allaqachon
   * tugmani bosgan bo'ladi va "nega ishlamadi" deb qoladi. Oldindan ko'rsatilsa
   * u muammoli buyurtmani pochtadan chiqarib, keyin jo'natadi.
   *
   * Xato TASHLAMAYDI — bu faqat ma'lumot.
   */
  async previewGate(orderIds: string[]): Promise<{
    total: number;
    allowed: number;
    blocked: Array<{ order_id: string; label: string; district_name: string }>;
    /**
     * Mijoz ismi/telefoni Elchi talabiga mos emas (qop-3). Alohida maydon:
     * `blocked` ning shakli (tuman) o'zgarmasin — eski klient uni o'qiydi.
     */
    invalid_customers: Array<{
      order_id: string;
      label: string;
      reason: string;
    }>;
    /** Yorliq QR'i Elchi `label_token` formatiga mos emas (SF9). */
    invalid_labels: Array<{ order_id: string; label: string; reason: string }>;
    /**
     * Elchi'da avvalgi posilkasi `new` dan boshqa holatda — Elchi uni qayta
     * yaratmaydi (`findPreviousShipmentProblems`).
     */
    previous_shipments: Array<{
      order_id: string;
      label: string;
      reason: string;
    }>;
  }> {
    const ids = Array.from(new Set((orderIds ?? []).filter(Boolean)));
    if (!ids.length) {
      return {
        total: 0,
        allowed: 0,
        blocked: [],
        invalid_customers: [],
        invalid_labels: [],
        previous_shipments: [],
      };
    }

    const orders = await this.orderRepo.find({
      where: { id: In(ids) },
      select: ['id', 'order_number', 'district_id', 'qr_code_token'],
      relations: ['district', 'customer'],
    });

    const blocked = await this.findBlockedByGate(orders);
    const invalidCustomers = this.findCustomerProblems(orders);
    const invalidLabels = this.findLabelProblems(orders);
    const previousShipments = await this.findPreviousShipmentProblems(orders);
    const rejected = new Set([
      ...blocked.map((item) => item.order_id),
      ...invalidCustomers.map((item) => item.order_id),
      ...invalidLabels.map((item) => item.order_id),
      ...previousShipments.map((item) => item.order_id),
    ]);
    return {
      total: orders.length,
      allowed: orders.length - rejected.size,
      blocked,
      invalid_customers: invalidCustomers,
      invalid_labels: invalidLabels,
      previous_shipments: previousShipments,
    };
  }

  /**
   * Pochta bo'yicha jo'natish holati — UI "12/12 Elchi'ga yetdi" chizig'i uchun.
   *
   * Nega kerak: dispatch fire-and-forget ishlaydi (pochta jo'natish
   * tranzaksiyasini bloklamaslik uchun). Ya'ni operator "jo'natildi" degan
   * xabarni ko'radi-yu, Elchi'ga haqiqatan yetgan-yetmaganini BILMAYDI.
   * Bu endpoint jimgina yo'qolgan buyurtmani ko'rsatadi.
   */
  async getDispatchStatusForPost(postId: string): Promise<{
    total: number;
    delivered: number;
    /** Xato bilan yetmagan (`last_error` bor) — qayta jo'natish kerak. */
    failed: number;
    /**
     * Navbatda — qator pochta bilan birga yaratilgan, hali urinilmagan
     * (qabul-1). Ilgari qator faqat urinishdan keyin paydo bo'lardi, shu bois
     * bunday holat yo'q edi; endi u `failed` ga qo'shilmasligi kerak —
     * aks holda UI jo'natilgan zahoti hammasini «yetmagan» deb ko'rsatardi.
     */
    pending: number;
    items: Array<{
      order_id: string;
      elchi_shipment_id: string | null;
      last_error: string | null;
      send_attempts: number;
      /**
       * Faqat YETMAGAN buyurtmada — operator uni raqami bilan taniydi va
       * mijoz ma'lumotini shu oynaning o'zida tuzatadi (1-topilma).
       */
      order_number?: number | null;
      order_status?: string | null;
      control_owner?: string | null;
      customer_name?: string | null;
      customer_phone?: string | null;
      address?: string | null;
    }>;
  }> {
    const rows = await this.shipmentRepo.find({
      where: { post_id: postId },
      select: ['order_id', 'elchi_shipment_id', 'last_error', 'send_attempts'],
    });

    const failedIds = rows
      .filter((row) => !row.elchi_shipment_id && row.last_error)
      .map((row) => row.order_id);
    const failedOrders = failedIds.length
      ? await this.orderRepo.find({
          where: { id: In(failedIds) },
          relations: ['customer'],
        })
      : [];
    const byId = new Map(
      (failedOrders ?? []).map((order) => [order.id, order] as const),
    );

    const items = rows.map((row) => {
      const order = byId.get(row.order_id);
      return {
        order_id: row.order_id,
        elchi_shipment_id: row.elchi_shipment_id,
        last_error: row.last_error,
        send_attempts: row.send_attempts ?? 0,
        ...(order
          ? {
              order_number: order.order_number ?? null,
              order_status: order.status ?? null,
              control_owner: order.control_owner ?? null,
              customer_name: order.customer?.name ?? null,
              customer_phone: order.customer?.phone_number ?? null,
              address: order.address ?? null,
            }
          : {}),
      };
    });

    return {
      total: items.length,
      delivered: items.filter((item) => !!item.elchi_shipment_id).length,
      failed: items.filter((item) => !item.elchi_shipment_id && item.last_error)
        .length,
      pending: items.filter(
        (item) => !item.elchi_shipment_id && !item.last_error,
      ).length,
      items,
    };
  }

  // ===================== JO'NATISH =====================

  /**
   * Buyurtmani Elchi'ga posilka sifatida uzatadi.
   *
   * Idempotentlik ikki qatlamli:
   *   1. Bizda — ayni post uchun allaqachon yuborilgan bo'lsa qaytaramiz;
   *   2. Elchi'da — `external_order_id` (bizning UUID) bo'yicha takroriy
   *      chaqiruv yangi posilka ochmaydi, mavjudini qaytaradi.
   *
   * Muvaffaqiyatda `order.control_owner = 'elchi'` qo'yiladi — shundan keyin
   * Rizo UI'dan sotish/bekor BLOKLANADI (pul ikki daftarda paydo
   * bo'lishining oldini oladi).
   */
  /**
   * QOP HAJMI — chaqiruvchidan kelmasa POCHTADAN sanaladi.
   *
   * ⚠️ NEGA ZAXIRA KERAK. Asosiy yo'l (`dispatchOrdersToElchi`) hajmni
   * o'zi biladi va uzatadi. Lekin QAYTA JO'NATISH yo'li (`dispatch-retry`,
   * solishtiruv) bitta buyurtma bilan chaqiriladi va hajmni BILMAYDI.
   * Zaxira bo'lmasa o'sha buyurtma Elchi tomonida `batch_size = null`
   * bo'lib qolardi — ya'ni bitta qopdagi buyurtmalar HAR XIL hajm
   * ko'rsatardi va "11/12" hisobi ishonchsiz bo'lardi.
   *
   * Pochtadagi buyurtmalar soni to'g'ri zaxira: pochta Elchi kuryeriga
   * biriktirilgan bo'lsa, undagi HAMMA buyurtma Elchi'ga ketadi — Rizo
   * qopdan qaytarib olganlaridan tashqari (`countBagMembers`).
   */
  private async resolveBatchSize(
    postId: string | null | undefined,
    given?: number,
  ): Promise<number | undefined> {
    if (given && given > 0) return given;
    if (!postId) return undefined;
    const count = await this.countBagMembers(postId);
    return count > 0 ? count : undefined;
  }

  /**
   * Qopda HOZIR nechta posilka bor (Elchi'ga aytiladigan son).
   *
   * Elchi'ga yetmagan buyurtmani Rizo qopdan qaytarib oladi: «Omborga
   * qaytarish» uni boshqa pochtaga ko'chiradi, «Bekor qilish» esa
   * `cancelled (sent)` qiladi (pochtada qoladi, lekin jismonan Rizo
   * omborida). Ikkalasi ham qopda emas — sanalmaydi.
   */
  private async countBagMembers(postId: string): Promise<number> {
    return this.orderRepo.count({
      where: {
        post_id: postId,
        status: Not(In([Order_status.CANCELLED, Order_status.CANCELLED_SENT])),
      },
    });
  }

  /**
   * Qopdan buyurtma olib qolingach Elchi'dagi QOP HAJMINI yangilaydi.
   *
   * ⚠️ MUAMMO (staging e2e, 2026-12-11). Qopda 3 ta buyurtma; 2 tasi
   * Elchi'ga yetmadi va operator ularni omborga qaytardi. Elchi'ga esa
   * jo'natishda «qopda 3 ta» deyilgan edi — skaner «1/3, 2 tasi
   * yetishmaydi» deb ko'rsatib turardi va Elchi operatori yo'q posilkani
   * qidirardi.
   *
   * YECHIM. Qopda qolgan, Elchi hali QABUL QILMAGAN (`new`) posilkalar
   * yangi son bilan qayta yuboriladi. Elchi `external_order_id` bo'yicha
   * idempotent: posilka o'zgarmaydi, faqat qop hajmi yangilanadi
   * (`batch_updated`). Qabul qilingan posilkaning qopini Elchi
   * o'zgartirmaydi — u holda qop allaqachon skanerlangan, son ahamiyatsiz.
   *
   * ⚠️ Bu yerda Rizo'dagi posilka yozuviga TEGILMAYDI (holat, id, xato):
   * bu faqat ko'rsatkich — xato bo'lsa logga yoziladi, jo'natish holati
   * buzilmaydi.
   */
  async resyncBatchSize(
    postId: string,
  ): Promise<{ size: number; updated: number; failed: number }> {
    const result = { size: 0, updated: 0, failed: 0 };
    if (!postId) return result;

    let config: ElchiConfigEntity;
    try {
      config = await this.assertElchiDispatchEnabled();
    } catch {
      return result;
    }
    if (this.intakeClosedUntilMs() !== null) return result;

    result.size = await this.countBagMembers(postId);
    if (result.size <= 0) return result;

    const rows: Array<{ order_id: string; elchi_status: string | null }> =
      await this.shipmentRepo
        .createQueryBuilder('s')
        .innerJoin(OrderEntity, 'o', 'o.id = s.order_id')
        .select('s.order_id', 'order_id')
        .addSelect('s.elchi_status', 'elchi_status')
        .where('o.post_id = :postId', { postId })
        .andWhere('s.post_id = :postId', { postId })
        .andWhere('s.elchi_shipment_id IS NOT NULL')
        .andWhere('o.deleted_at IS NULL')
        .andWhere('o.status = :onRoad', { onRoad: Order_status.ON_THE_ROAD })
        .getRawMany();

    const inFlight = this.inFlightOrderIds();
    for (const row of rows) {
      const status = normalizeElchiStatus(String(row.elchi_status ?? ''));
      if (status && status !== 'new') continue;
      if (inFlight.has(row.order_id)) continue;
      inFlight.add(row.order_id);
      try {
        const outcome = await this.resendBatchFor(
          row.order_id,
          postId,
          config,
          result.size,
        );
        if (outcome === 'updated') result.updated += 1;
        if (outcome === 'failed') result.failed += 1;
      } catch (err) {
        result.failed += 1;
        this.logger.warn(
          `Elchi qop hajmi yangilanmadi (order=${row.order_id}): ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      } finally {
        inFlight.delete(row.order_id);
      }
    }
    this.logger.log(
      `Elchi qop hajmi: post=${postId} hajm=${result.size} ` +
        `yangilandi=${result.updated} xato=${result.failed}`,
    );
    return result;
  }

  /** `resyncBatchSize` ni fonda ishga tushiradi — xato chaqiruvchiga chiqmaydi. */
  scheduleBatchResync(postId: string | null | undefined): void {
    if (!postId) return;
    void this.resyncBatchSize(postId).catch((err) =>
      this.logger.warn(
        `Elchi qop hajmini yangilash xatosi (post=${postId}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      ),
    );
  }

  private async resendBatchFor(
    orderId: string,
    postId: string,
    config: ElchiConfigEntity,
    size: number,
  ): Promise<'updated' | 'unchanged' | 'failed'> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      relations: ['items', 'items.product', 'customer', 'district', 'post'],
    });
    const shipment = await this.shipmentRepo.findOne({
      where: { order_id: orderId },
    });
    const knownId = String(shipment?.elchi_shipment_id ?? '').trim();
    if (
      !order ||
      !knownId ||
      order.post_id !== postId ||
      !order.post?.courier_id ||
      (config.elchi_courier_user_id &&
        order.post.courier_id !== config.elchi_courier_user_id)
    ) {
      return 'unchanged';
    }
    const geo = await this.configService.resolveElchiGeo(
      String(order.district_id ?? ''),
    );
    if (!geo) return 'unchanged';

    const response = await this.api.createShipment(
      this.buildCreateRequest({
        order,
        config,
        geo,
        cod: Number(order.total_price ?? 0),
        labelToken: orderLabelQrValue(order),
        batchRef: String(postId),
        batchLabelToken:
          String(order.post.qr_code_token ?? '').trim() || undefined,
        batchSize: size,
      }),
    );
    const remoteId = String(response?.shipment_id ?? '').trim();
    if (remoteId !== knownId) {
      this.logger.warn(
        `Elchi qop hajmi: order=${orderId} kutilgan posilka №${knownId}, ` +
          `Elchi №${remoteId || '-'} qaytardi — o'zgartirilmadi`,
      );
      return 'failed';
    }
    if (response?.batch_mismatch === true) {
      // Posilka allaqachon qabul qilingan — qop o'zgarmaydi, bu normal.
      return 'unchanged';
    }
    return response?.batch_updated === true ? 'updated' : 'unchanged';
  }

  /**
   * Hozir Elchi'ga yuborilayotgan buyurtmalar (jarayon xotirasida).
   *
   * Fon jo'natish tsikli, auto-retry va qo'lda qayta jo'natish ayni
   * buyurtmani BIR VAQTDA yubormasligi uchun (koordinator review nit —
   * avvalgi 15 daqiqalik kutish o'rniga). Server bitta jarayon (systemd),
   * shu bois jarayon ichidagi to'plam yetarli.
   */
  private inFlightOrders?: Set<string>;

  private inFlightOrderIds(): Set<string> {
    // Spec'larda servis `Object.create` bilan yasaladi — initsializator yo'q.
    if (!this.inFlightOrders) this.inFlightOrders = new Set<string>();
    return this.inFlightOrders;
  }

  /**
   * Buyurtma bo'yicha amalni Elchi'ga jo'natish bilan PARALLEL bo'lmagan
   * holda bajaradi (auto-retry yoki «Qayta jo'natish» shu paytda ketmaydi,
   * ular ham shu to'plamni tekshiradi). Omborga qaytarish / bekor qilish
   * yuborilayotgan posilka bilan poygaga kirmasligi uchun.
   */
  async runExclusive<T>(orderId: string, fn: () => Promise<T>): Promise<T> {
    const inFlight = this.inFlightOrderIds();
    if (inFlight.has(orderId)) {
      throw new ConflictException(
        "Buyurtma hozir Elchi'ga yuborilmoqda — birozdan keyin qayta urining",
      );
    }
    inFlight.add(orderId);
    try {
      return await fn();
    } finally {
      inFlight.delete(orderId);
    }
  }

  async createShipmentForOrder(
    orderId: string,
    actor?: JwtPayload,
    /**
     * QOP (batch) ma'lumoti — bitta pochtada ketayotgan posilkalar guruhi.
     *
     * ⚠️ `batchSize` CHAQIRUVCHIDAN keladi, bu yerda sanalmaydi. Sabab:
     * jo'natish har posilka uchun alohida chaqiriladi va bu yerda "qopda
     * jami nechta" degan ma'lumot YO'Q. Chaqiruvchi (`dispatchOrdersToElchi`)
     * uni biladi — u butun ro'yxatni oladi.
     */
    batch?: { size?: number },
  ): Promise<ElchiShipmentEntity> {
    const inFlight = this.inFlightOrderIds();
    if (inFlight.has(orderId)) {
      throw new ConflictException(
        "Buyurtma hozir Elchi'ga yuborilmoqda — birozdan keyin holatini " +
          'yangilang',
      );
    }
    inFlight.add(orderId);
    try {
      return await this.sendShipmentForOrder(orderId, actor, batch);
    } finally {
      inFlight.delete(orderId);
    }
  }

  private async sendShipmentForOrder(
    orderId: string,
    actor?: JwtPayload,
    batch?: { size?: number },
  ): Promise<ElchiShipmentEntity> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      /**
       * ⚠️ `post` relationi QOP YORLIG'I uchun kerak. Elchi tomonida
       * operator qop ustidagi umumiy yorliqni skanerlaydi va butun qop
       * qabul qilinadi — busiz u 12 posilkani bittalab skanerlashga
       * majbur bo'lardi.
       */
      relations: ['items', 'items.product', 'customer', 'district', 'post'],
    });
    if (!order) {
      throw new NotFoundException(`Order topilmadi: ${orderId}`);
    }

    let shipment = await this.shipmentRepo.findOne({
      where: { order_id: orderId },
    });

    // Ayni urinish (post) uchun allaqachon yuborilgan — idempotent.
    if (
      shipment?.elchi_shipment_id &&
      shipment.post_id &&
      order.post_id &&
      shipment.post_id === order.post_id
    ) {
      return shipment;
    }

    // ===== KILL SWITCH =====
    const config = await this.assertElchiDispatchEnabled();

    /**
     * Pochta boshqa kuryerga o'tkazilgan bo'lsa — Elchi'ga jo'natilmaydi
     * (qo'lda qayta jo'natish yoki auto-retry). Aks holda buyurtmani ikki
     * kuryer yetkazardi.
     */
    if (
      config.elchi_courier_user_id &&
      order.post &&
      order.post.courier_id !== config.elchi_courier_user_id
    ) {
      if (shipment?.elchi_shipment_id) return shipment;
      throw new BadRequestException(
        "Buyurtma pochtasi Elchi kuryerida emas — Elchi'ga jo'natilmaydi",
      );
    }

    // Yakunlangan buyurtma jo'natilmaydi (nomuvofiqlik oldini olish).
    if (ELCHI_SKIP_ORDER_STATUSES.includes(order.status)) {
      if (shipment) return shipment;
      throw new BadRequestException(
        `Buyurtma yakunlangan (status=${order.status}) — Elchi'ga jo'natilmaydi`,
      );
    }

    /**
     * ⚠️ QATOR TEKSHIRUVLARDAN OLDIN (qabul-1, 2026-12-09).
     *
     * Ilgari tuman va mijoz tekshiruvi qator yaratilishidan OLDIN xato
     * tashlardi: posilka hech qayerda ko'rinmasdi, UI esa cheksiz «navbatda»
     * deb turardi. Endi qator avval yaratiladi va tekshiruv xatosi
     * `last_error` ga yoziladi — operator sababni ko'radi va tuzatib qayta
     * jo'natadi.
     */
    if (!shipment) {
      shipment = this.shipmentRepo.create({ order_id: orderId });
    }

    /**
     * Qo'lda qayta jo'natish: qatorda boshqa pochtaning Elchi posilkasi
     * turibdi va u `new` emas — Elchi uni idempotent qaytaradi, yangi
     * posilka ochmaydi (`findPreviousShipmentProblems`). So'rov
     * yuborilmaydi, qator o'zgarmaydi.
     */
    const priorStatus = normalizeElchiStatus(
      String(shipment.elchi_status ?? ''),
    );
    if (
      shipment.elchi_shipment_id &&
      shipment.post_id !== (order.post_id ?? null) &&
      priorStatus &&
      priorStatus !== 'new'
    ) {
      throw new BadRequestException(
        `Elchi posilka yaratolmaydi — ${previousShipmentReason(
          shipment.elchi_shipment_id,
          priorStatus,
        )}`,
      );
    }

    // Qayta jo'natish — eski Elchi ma'lumotini tozalaymiz, aks holda jo'natish
    // muvaffaqiyatsiz bo'lsa eskirgan `elchi_shipment_id` qolib, solishtiruvchi
    // uni noto'g'ri ishlatishi mumkin.
    shipment.post_id = order.post_id ?? null;
    shipment.elchi_shipment_id = null;
    shipment.qr_code_token = null;
    shipment.elchi_status = null;
    shipment.elchi_status_changed_at = null;

    // ===== DARVOZA (bitta buyurtma uchun) =====
    // Pochta darajasidagi tekshiruv `assertPostDispatchable`da, lekin bu
    // metod boshqa yo'llardan ham chaqiriladi (qo'lda qayta jo'natish, retry) —
    // shuning uchun darvoza YANA tekshiriladi. Ikki qatlam ataylab.
    const geo = await this.configService.resolveElchiGeo(
      String(order.district_id ?? ''),
    );
    const customerProblem =
      elchiCustomerProblem(order.customer) ??
      elchiLabelTokenProblem(orderLabelQrValue(order));
    if (!geo || customerProblem) {
      const msg = !geo
        ? `Buyurtma tumani Elchi'ga jo'natishga ruxsat etilmagan ` +
          `(${order.district?.name ?? order.district_id})`
        : `Elchi posilka yaratolmaydi — ${customerProblem}`;
      shipment.last_error = msg.slice(0, 1000);
      // Doimiy xato — urinish sanaladi: auto-retry 6 urinishdan keyin
      // to'xtaydi, operator ma'lumotni tuzatib qo'lda qayta jo'natadi.
      shipment.send_attempts = (shipment.send_attempts ?? 0) + 1;
      await this.shipmentRepo.save(shipment);
      throw new BadRequestException(msg);
    }

    /**
     * ⚠️ MIJOZ TO'LAYDIGAN SUMMA = `total_price`, `to_be_paid` EMAS.
     *
     * PCS'da `order.to_be_paid` nomi chalg'ituvchi: u mijozning qarzi EMAS,
     * balki SOTUVDAN KEYIN "biz MARKETGA qancha qarzdormiz" degani
     * (`total_price − marketTarif`, `order.service.ts` sotuv bloki). Buyurtma
     * yaratilganda esa u DB default'i bilan **0** bo'lib turadi.
     *
     * Ya'ni `to_be_paid` yuborilsa Elchi'ga har doim `cod_amount = 0` ketardi
     * va Elchi buyurtmani OLDINDAN TO'LANGAN deb hisoblab, kuryer mijozdan
     * HECH NARSA UNDIRMASDI. Kuryer aslida `total_price` yig'adi — buni sotuv
     * matematikasi ham tasdiqlaydi (`price = order.total_price`, kuryer
     * `price − courierTarif` ni topshiradi).
     */
    const cod = Number(order.total_price ?? 0);

    /**
     * QOP (batch) YORLIG'I — FAQAT HAQIQIY JO'NATILAYOTGAN POCHTA UCHUN (E2E #436).
     *
     * ⚠️ Qop yorlig'i tokeni `order.post.qr_code_token` dan olinadi. Agar
     * buyurtma QORALAMA pochtada bo'lsa (`status=new`, kuryer BIRIKTIRILMAGAN),
     * o'sha qoralamaning tokeni yuborilardi — lekin jismoniy yorliqda HAQIQIY
     * jo'natilgan pochtaning tokeni turadi. Natijada Elchi operatori qop
     * yorlig'ini skanerlaganda "topilmadi" derdi.
     *
     * Shu bois qop ma'lumoti FAQAT kuryer biriktirilgan pochta uchun
     * yuboriladi. Qoralamada — qop yuborilmaydi (posilka yakka ketadi, bu
     * xavfsizroq: noto'g'ri qop tokenidan ko'ra qopsiz yaxshi).
     */
    const dispatchedPost =
      order.post && order.post.courier_id ? order.post : null;
    const batchRef = dispatchedPost ? String(order.post_id) : undefined;
    const batchLabelToken = dispatchedPost
      ? String(dispatchedPost.qr_code_token ?? '').trim() || undefined
      : undefined;
    const batchSize = dispatchedPost
      ? await this.resolveBatchSize(order.post_id, batch?.size)
      : undefined;
    // Yorliqda chop etilgan QR bilan AYNAN bir qiymat (printer ham shuni oladi).
    const labelToken = orderLabelQrValue(order);

    try {
      /**
       * Elchi qabulni yopgan bo'lsa, so'rov YUBORILMAYDI — javob ma'lum
       * (409). Xato `catch` ga tushadi va urinish sanalmaydi; qator saqlanadi,
       * ochilgach auto-retry uni o'zi yuboradi.
       */
      const closedUntil = this.intakeClosedUntilMs();
      if (closedUntil !== null) {
        throw new ElchiApiException(
          intakeClosedMessage(closedUntil),
          409,
          ELCHI_INTAKE_CLOSED_CODE,
          new Date(closedUntil).toISOString(),
        );
      }

      const response = await this.api.createShipment(
        this.buildCreateRequest({
          order,
          config,
          geo,
          cod,
          labelToken,
          batchRef,
          batchLabelToken,
          batchSize,
        }),
      );

      const remoteId = String(response?.shipment_id ?? '').trim();
      if (!remoteId) {
        // Elchi javob berdi-yu, id chiqmadi — bu javob shakli nomuvofiqligi.
        // Jimgina null saqlab keyin dublikat yaratmaslik uchun aniq xato.
        // Takroriy urinish xavfsiz: Elchi `external_order_id` bo'yicha
        // idempotent.
        throw new Error(
          `Elchi javobida shipment_id topilmadi: ${JSON.stringify(
            response,
          ).slice(0, 300)}`,
        );
      }

      const knownBatch = shipment.elchi_batch_ref ?? null;
      const idempotent = response?.idempotent === true;
      const remoteStatus = normalizeElchiStatus(
        String(response?.order_status ?? ''),
      );
      const batchUpdated = response?.batch_updated === true;
      const batchMismatch = response?.batch_mismatch === true;
      /** Elchi #899 — qop haqida o'zi xabar beradi. */
      const elchiReportsBatch =
        response?.batch_updated !== undefined ||
        response?.batch_mismatch !== undefined;
      const remoteBatch = String(response?.batch_ref ?? '').trim() || null;
      /** Elchi posilkasi HOZIR qaysi qopda (ma'lum bo'lsa). */
      const elchiBatchNow = batchUpdated
        ? (batchRef ?? null)
        : (remoteBatch ?? knownBatch);

      /**
       * ESKI POSILKA QAYTDI (koordinator, #1148). Idempotent javob, posilka
       * `new` emas va bizning qopimizda emas — bu avvalgi jo'natishning
       * posilkasi (masalan Elchi'da bekor qilingan). Boshqaruv Elchi'ga
       * BERILMAYDI: aks holda solishtiruv eski holatni qo'llab buyurtmani
       * yana bekor qilardi va posilka yetkazilmasdi. Qator «xato» bo'lib
       * qoladi, nomuvofiqlik belgilanadi, auto-retry to'xtaydi (javob
       * baribir shu bo'ladi).
       *
       * Ayni qopda bo'lsa — javobi yo'qolgan avvalgi urinish, odatdagidek.
       */
      if (
        idempotent &&
        remoteStatus &&
        remoteStatus !== 'new' &&
        !(batchRef && elchiBatchNow === batchRef)
      ) {
        const reason = previousShipmentReason(remoteId, remoteStatus);
        this.appendMismatch(shipment, `Qayta jo'natilmadi: ${reason}`);
        this.logger.error(
          `ELCHI STALE SHIPMENT order=${order.id}: ${remoteId} ${remoteStatus}`,
        );
        throw new ElchiStaleShipmentError(
          `Elchi posilka yaratmadi — ${reason}`,
        );
      }

      shipment.elchi_shipment_id = remoteId;
      shipment.qr_code_token = response?.qr_code_token ?? null;

      /**
       * QR MOSLIGI. Elchi operatori posilkani bittalab skanerlaganda Rizo'ga
       * so'rov yubormaydi — Elchi'da saqlangan `qr_code_token` bo'yicha
       * izlaydi. Elchi bizning `label_token` o'rniga boshqa token saqlagan
       * bo'lsa (masalan posilka eski kod bilan tokensiz yaratilgan va
       * takroriy jo'natish uni qaytardi), yorliq Elchi'da «topilmadi»
       * bo'ladi. Jim o'tmasin — nomuvofiqlik deb belgilanadi.
       */
      const remoteQr = String(response?.qr_code_token ?? '').trim();
      if (labelToken && remoteQr && remoteQr !== labelToken) {
        const reason =
          `QR mos emas: yorliqda «${labelToken}», Elchi'da «${remoteQr}» — ` +
          `Elchi skaneri bu yorliqni topmaydi`;
        this.appendMismatch(shipment, reason);
        this.logger.error(`ELCHI QR MISMATCH order=${order.id}: ${reason}`);
      }

      /**
       * QOP MOSLIGI (koordinator review SF12, Elchi #899). Elchi
       * `external_order_id` bo'yicha idempotent: buyurtma boshqa pochtada
       * qayta jo'natilsa, Elchi mavjud posilkani qaytaradi.
       *
       *  - Elchi #899 `batch_updated` — posilka `new` edi, yangi qop
       *    qo'llandi: muvaffaqiyat.
       *  - Elchi #899 `batch_mismatch` — posilka allaqachon qabul qilingan
       *    (yoki Elchi timeout), qop o'zgarmadi: nomuvofiqlik, sababda
       *    Elchi'dagi joriy qop.
       *  - Eski Elchi (maydonlar yo'q) — o'zimiz solishtiramiz:
       *    `elchi_batch_ref` (Elchi posilkani yaratganda olgan qop) yangi
       *    qopdan farq qilsa nomuvofiqlik. Noma'lum bo'lsa idempotent javob
       *    ayni qop deb olinadi (javobi yo'qolgan avvalgi urinish).
       */
      if (batchMismatch) {
        const reason =
          `Qop mos emas: Elchi posilkani allaqachon qabul qilgan, qop ` +
          `o'zgarmadi (Elchi'da batch_ref «${remoteBatch ?? '-'}», ` +
          `batch_label_token «${
            String(response?.batch_label_token ?? '').trim() || '-'
          }») — yangi qop yorlig'ida u yo'q, Elchi operatori uni o'z ` +
          `yorlig'i bo'yicha alohida qabul qilsin`;
        this.appendMismatch(shipment, reason);
        this.logger.error(`ELCHI BATCH MISMATCH order=${order.id}: ${reason}`);
        shipment.elchi_batch_ref = remoteBatch ?? knownBatch;
      } else if (elchiReportsBatch) {
        shipment.elchi_batch_ref = batchUpdated
          ? (batchRef ?? null)
          : (remoteBatch ?? batchRef ?? null);
      } else if (
        idempotent &&
        batchRef &&
        knownBatch &&
        knownBatch !== batchRef
      ) {
        const reason =
          `Qop mos emas: Elchi posilkani avvalgi qop bilan qaytardi ` +
          `(pochta ${knownBatch.slice(0, 8)}), yangi qop yorlig'ida u yo'q — ` +
          `Elchi operatori uni o'z yorlig'i bo'yicha alohida qabul qilsin`;
        this.appendMismatch(shipment, reason);
        this.logger.error(`ELCHI BATCH MISMATCH order=${order.id}: ${reason}`);
      } else if (!idempotent || !knownBatch) {
        shipment.elchi_batch_ref = batchRef ?? null;
      }
      shipment.elchi_status = response?.order_status ?? null;
      shipment.cod_amount_sent = cod.toFixed(2);
      shipment.last_request_id = order.id;
      shipment.last_error = null;
      shipment.send_attempts = (shipment.send_attempts ?? 0) + 1;
      await this.shipmentRepo.save(shipment);

      // BOSHQARUV EGASI — shundan keyin Rizoda sotish/bekor bloklanadi.
      await this.orderRepo.update(
        { id: order.id },
        { control_owner: ELCHI_PROVIDER },
      );

      this.logger.log(
        `Elchi posilka yaratildi: order=${order.id} post=${order.post_id} ` +
          `shipment_id=${remoteId} idempotent=${!!response?.idempotent}`,
      );

      await this.activityLog.log({
        entity_type: 'order',
        entity_id: order.id,
        action: 'elchi_dispatched',
        new_value: {
          elchi_shipment_id: remoteId,
          cod_amount: cod,
          control_owner: ELCHI_PROVIDER,
        },
        description: `Buyurtma #${order.order_number ?? order.id} Elchi'ga jo'natildi`,
        user: actor,
      });

      return shipment;
    } catch (error) {
      const intakeNotice = this.noteIntakeClosed(error);
      const msg =
        intakeNotice ??
        (error instanceof Error ? error.message : String(error));
      shipment.last_error = msg.slice(0, 1000);
      // Qabul yopiq — urinish emas: aks holda 6 urinish ~12 daqiqada
      // tugab, posilka Elchi'da hech qachon yaratilmasdi.
      if (!intakeNotice) {
        shipment.send_attempts = (shipment.send_attempts ?? 0) + 1;
      }
      // Eski posilka qaytdi — qayta urinish o'sha javobni beradi:
      // auto-retry to'xtatiladi, operator qaror qiladi.
      if (error instanceof ElchiStaleShipmentError) {
        shipment.send_attempts = Math.max(
          shipment.send_attempts ?? 0,
          ELCHI_AUTO_RETRY_MAX_ATTEMPTS,
        );
      }
      await this.shipmentRepo.save(shipment);
      this.logger.warn(`Elchi'ga jo'natish xatosi (order=${orderId}): ${msg}`);
      // Qo'lda qayta jo'natgan operator inglizcha Elchi matni o'rniga
      // tushunarli xabarni ko'rsin.
      if (intakeNotice && error instanceof ElchiApiException) {
        throw new ElchiApiException(
          intakeNotice,
          error.getStatus(),
          error.code,
          error.reopensAt,
        );
      }
      throw error;
    }
  }

  /** Nomuvofiqlik sababini qo'shadi (takrorlamasdan, avvalgisini saqlab). */
  /**
   * Elchi'ga posilka yaratish so'rovi (`POST /partner/shipments`).
   *
   * Alohida yordamchi, chunki ayni so'rov ikki joyda kerak: odatdagi
   * jo'natish va qop hajmini yangilash (`resyncBatchSize`). Elchi
   * `external_order_id` bo'yicha idempotent — takroriy so'rov mavjud
   * posilkani qaytaradi, faqat qop ma'lumoti (hali `new` bo'lsa) yangilanadi.
   */
  private buildCreateRequest(args: {
    order: OrderEntity;
    config: ElchiConfigEntity;
    geo: { elchi_district_id: string };
    cod: number;
    labelToken: string | null | undefined;
    batchRef?: string;
    batchLabelToken?: string;
    batchSize?: number;
  }): ElchiCreateShipmentRequest {
    const {
      order,
      config,
      geo,
      cod,
      labelToken,
      batchRef,
      batchLabelToken,
      batchSize,
    } = args;
    return {
      external_order_id: order.id,
      elchi_market_id: String(config.elchi_market_id),
      customer: {
        name: order.customer.name,
        phone: order.customer.phone_number,
      },
      address: order.address ?? null,
      /**
       * ⚠️ `region_id` ATAYLAB YUBORILMAYDI (2026-12-08).
       *
       * Bizdagi `elchi_region_id` — tumanning GEOGRAFIK viloyati. Elchi
       * esa posilkani tumanning XIZMAT viloyatiga (`assigned_region`)
       * yo'naltiradi — ba'zi tumanlarni qo'shni viloyat filiali xizmat
       * qiladi. Elchi raqamli `region_id` kelsa uni so'zsiz ishlatadi va
       * `assigned_region` ni chetlab o'tadi: posilka noto'g'ri filialga
       * tushardi. Berilmasa Elchi viloyatni `district_id` dan o'zi
       * aniqlaydi (`assigned_region`, bo'lmasa geografik).
       */
      district_id: geo.elchi_district_id,
      where_deliver:
        order.where_deliver === Where_deliver.CENTER ? 'center' : 'address',
      /**
       * `external_product_id` — PCS mahsulot UUID'i.
       *
       * Elchi shu id bo'yicha o'z katalogida mahsulotni topadi; yo'q bo'lsa
       * AVTOMATIK yaratadi, bor bo'lsa qayta ishlatadi. Shu sabab bir xil
       * mahsulot Elchi'da bir marta yaratiladi va uning hisobotlarida
       * to'g'ri guruhlanadi.
       *
       * Id NOM bilan birga yuboriladi, lekin bog'lanish IDga tayanadi: nom
       * o'zgarsa (imlo tuzatildi, brend qo'shildi) Elchi tomonida YANGI
       * mahsulot paydo bo'lmasligi kerak.
       */
      items: (order.items ?? [])
        .map((item) => ({
          name: String(item.product?.name ?? '').trim(),
          quantity: Number(item.quantity ?? 1),
          external_product_id: item.product?.id
            ? String(item.product.id)
            : undefined,
        }))
        .filter((item) => item.name.length > 0 && item.quantity > 0),
      cod_amount: cod,
      // ⚠️ M3: `subtotal` ATAYLAB `cod_amount` bilan TENG yuboriladi.
      // Elchi'ning sotuv matematikasi `to_be_paid`ni O'QIMAYDI — u
      // `total_price` ustida ishlaydi. Ikki maydon farq qilsa, pul hisobi biz
      // kutgandan boshqacha chiqadi (oldindan to'langan buyurtmada esa
      // umuman xato bo'ladi).
      subtotal: cod,
      /**
       * YORLIQ TOKENI — JISMONIY YORLIQNI ELCHI TOMONIDA SKANERLASH UCHUN.
       *
       * ⚠️ NIMA BUZILGAN EDI. Bu maydon YUBORILMASDI. Oqibati: Elchi o'z
       * tasodifiy `qr_code_token` ini yaratardi, jismoniy yorliqda esa
       * BIZNING tokenimiz turardi. Elchi'ning "Kiruvchi buyurtmalar"
       * ekranida operator qopdagi yorliqni skanerlaganda, Elchi uni
       * o'zining ro'yxatida topa OLMASDI va "topilmadi" deb javob berardi.
       * Ya'ni posilkalarni skaner bilan qabul qilish UMUMAN ishlamasdi.
       *
       * Elchi `label_token` ni olsa, uni buyurtmaning `qr_code_token` i
       * sifatida saqlaydi — ya'ni bizning yorlig'imiz ularning skanerida
       * ishlaydi. Mexanizm ularda allaqachon bor edi, biz uzatmagandik.
       *
       * ⚠️ AYNI QIYMAT bo'lishi SHART: `order.qr_code_token` — PCS
       * yorlig'ida chop etiladigan token (`IDX_ORDER_QR_TOKEN` bo'yicha
       * bizning skanerimiz ham shuni izlaydi). Boshqa qiymat yuborilsa
       * muammo shunchaki ikkinchi tomonga ko'chardi.
       *
       * Elchi tomonda noyoblik tekshiriladi: token boshqa buyurtmada band
       * bo'lsa 409 qaytadi. PCS tokenlari buyurtma bo'yicha noyob, shu
       * bois bu holat faqat haqiqiy to'qnashuvda yuz beradi.
       */
      label_token: labelToken || undefined,
      /**
       * QOP — Elchi kiruvchi ekranida guruhlash va qop yorlig'ini
       * skanerlash uchun.
       *
       * `batch_ref`         — bizdagi pochta id'si (guruhlash kaliti)
       * `batch_label_token` — POCHTA ustidagi QR (bitta skan, butun qop)
       * `batch_size`        — shu qopda ketayotgan posilka soni
       *
       * ⚠️ `post.qr_code_token` — aynan bizning pochta stikerida chop
       * etiladigan token. Boshqa qiymat yuborilsa Elchi operatori
       * skanerlagan yorliq mos kelmasdi.
       */
      // Operator izohi — Elchi kuryeri yetkazishda ko'radi (TzuuOKI3).
      // Elchi 1000 belgidan uzun izohni rad etadi — `elchiComment` qisqartiradi.
      comment: elchiComment(order.comment),
      batch_ref: batchRef,
      batch_label_token: batchLabelToken,
      batch_size: batchSize,
    };
  }

  private appendMismatch(shipment: ElchiShipmentEntity, reason: string): void {
    const prev = shipment.mismatch_reason ?? '';
    shipment.mismatch_at = Date.now();
    shipment.mismatch_reason = !prev
      ? reason
      : prev.includes(reason)
        ? prev
        : `${prev} | ${reason}`;
  }

  // ===================== QABUL YOPIQ (ORDER_INTAKE_CLOSED) =====================

  /**
   * Elchi qabuli qachongacha yopiq (ms). Jarayon xotirasida — qayta ishga
   * tushgandan keyin birinchi 409 javob uni yana o'rnatadi.
   */
  private intakeClosedUntil: number | null = null;

  /** Qabul hali yopiq bo'lsa — ochilish vaqti (ms), aks holda `null`. */
  private intakeClosedUntilMs(): number | null {
    // `== null`: spec'larda servis `Object.create` bilan yasaladi va maydon
    // initsializatori ishlamaydi (`undefined`).
    if (this.intakeClosedUntil == null) return null;
    if (Date.now() >= this.intakeClosedUntil) {
      this.intakeClosedUntil = null;
      return null;
    }
    return this.intakeClosedUntil;
  }

  /**
   * Xato `ORDER_INTAKE_CLOSED` bo'lsa — kutish vaqtini eslab qoladi va
   * operator uchun xabar qaytaradi; boshqa xatoda `null`.
   */
  private noteIntakeClosed(error: unknown): string | null {
    if (
      !(error instanceof ElchiApiException) ||
      error.code !== ELCHI_INTAKE_CLOSED_CODE
    ) {
      return null;
    }
    const now = Date.now();
    const parsed = error.reopensAt ? Date.parse(error.reopensAt) : NaN;
    const until =
      Number.isFinite(parsed) && parsed > now
        ? Math.min(parsed, now + ELCHI_INTAKE_MAX_PAUSE_MS)
        : now + ELCHI_INTAKE_FALLBACK_PAUSE_MS;
    this.intakeClosedUntil = Math.max(this.intakeClosedUntil ?? 0, until);
    return intakeClosedMessage(until);
  }

  // ===================== BOSHQARUVNI QAYTARIB OLISH =====================

  /**
   * ZAXIRA YO'LI — buyurtma boshqaruvini Elchi'dan qaytarib olish.
   *
   * Qachon kerak: integratsiya buzildi, Elchi posilkani qaytardi, yoki
   * operator buyurtmani Rizoda o'zi yakunlashi kerak.
   *
   * ⚠️ Mijoz shunchaki bekor qilgan bo'lsa bu amal EMAS, `cancelInElchi`:
   * bu yerda boshqaruv bo'shatilgach Elchi'ning qaytish xabarlari ataylab
   * qo'llanmaydi va qaytgan posilka skanerdan o'tmaydi (qaytish-1).
   *
   * TARTIB MUHIM: avval Elchi tomonidagi posilka BEKOR qilinadi, keyin
   * `control_owner` bo'shatiladi. Aks holda ikki tomon bir vaqtda faol bo'lib
   * qoladi — ya'ni aynan biz oldini olmoqchi bo'lgan holat.
   *
   * Elchi posilkani bekor qila olmasa (masalan allaqachon sotilgan — 409),
   * boshqaruv QAYTARILMAYDI: bu holatda haqiqiy nomuvofiqlik bor va uni
   * jimgina bosib o'tish pul xatosiga olib keladi. Operator webhookni kutishi
   * yoki holatni qo'lda tekshirishi kerak.
   */
  async reclaimControl(
    orderId: string,
    actor?: JwtPayload,
    options?: { force?: boolean },
  ): Promise<{ reclaimed: boolean; elchi_cancelled: boolean; note?: string }> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      select: ['id', 'order_number', 'control_owner'],
    });
    if (!order) {
      throw new NotFoundException(`Order topilmadi: ${orderId}`);
    }
    if (!order.control_owner) {
      return {
        reclaimed: true,
        elchi_cancelled: false,
        note: 'Buyurtma allaqachon ' + BRAND_NAME + ' nazoratida',
      };
    }

    const shipment = await this.shipmentRepo.findOne({
      where: { order_id: orderId },
    });

    let elchiCancelled = false;
    let note: string | undefined;

    if (shipment?.elchi_shipment_id) {
      try {
        await this.api.cancelShipment(shipment.elchi_shipment_id);
        elchiCancelled = true;
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        note = `Elchi posilkasini bekor qilib bo'lmadi: ${
          elchiCancelRefusalText(error) ?? msg
        }`;

        // `force` — operator ATAYLAB boshqaruvni tortib oladi (masalan Elchi
        // API butunlay ishlamayapti). Bu holatda ikki tomon vaqtincha faol
        // bo'lib qolishi MUMKIN, shu bois nomuvofiqlik belgisi qo'yiladi.
        if (!options?.force) {
          throw new BadRequestException(
            `${note}. Elchi tomonida posilka hali faol — boshqaruv ` +
              `qaytarilmadi. Zarur bo'lsa "majburiy qaytarib olish" ` +
              `amalidan foydalaning.`,
          );
        }

        shipment.mismatch_at = Date.now();
        shipment.mismatch_reason = `Majburiy qaytarib olish: ${note}`;
        await this.shipmentRepo.save(shipment);
      }
    }

    await this.orderRepo.update({ id: orderId }, { control_owner: null });

    await this.activityLog.log({
      entity_type: 'order',
      entity_id: orderId,
      action: 'elchi_control_reclaimed',
      old_value: { control_owner: order.control_owner },
      new_value: {
        control_owner: null,
        elchi_cancelled: elchiCancelled,
        forced: !!options?.force,
      },
      description: `Buyurtma #${order.order_number ?? orderId} boshqaruvi Elchi'dan qaytarib olindi`,
      user: actor,
    });

    return { reclaimed: true, elchi_cancelled: elchiCancelled, note };
  }

  // ===================== ELCHI'DA BEKOR QILISH (BOSHQARUV QOLADI) =====================

  /**
   * MIJOZ BEKOR QILDI — posilka Elchi'da bekor qilinadi, BOSHQARUV ELCHI'DA
   * QOLADI (qaytish-1, 2026-12-09).
   *
   * ⚠️ NEGA `reclaimControl` EMAS. U Elchi posilkasini bekor qilib,
   * `control_owner` ni bo'shatadi — shundan keyin Elchi'ning `cancelled` →
   * `cancelled (sent)` → `returned_to_market` xabarlari Rizo'da ataylab
   * `skipped` bo'ladi (operator buyurtmani o'zi yakunlaydi deb). Mijoz bekor
   * qilgan oddiy holatda esa posilka Elchi omboridan Rizo'ga QAYTADI va
   * aynan shu xabarlar uni `CANCELLED_SENT` qilib skanerga ochishi kerak edi.
   * Natija: buyurtma «yo'lda»da qotar, qaytgan posilka skanerdan o'tmasdi.
   *
   * Bu amal faqat Elchi'ga bekor so'rovini yuboradi. Keyingi holatlarni
   * (bekor → qaytish → marketga topshirildi) odatdagi webhook/solishtiruv
   * qo'llaydi: Rizo'da buyurtma CANCELLED, keyin CANCELLED_SENT bo'ladi va
   * posilka kelganda skanerdan o'tadi. `reclaimControl` faqat integratsiya
   * buzilgan / operator buyurtmani o'zi yetkazadigan holat uchun qoladi.
   *
   * Elchi bekor qila olmasa (masalan posilka allaqachon sotilgan yoki
   * qabul qilingan — Elchi 409) xato operatorga aynan ko'rsatiladi, hech
   * narsa o'zgarmaydi.
   *
   * ⚠️ ELCHI'DA `new` — POSILKA HALI TOPSHIRILMAGAN (koordinator review SF7).
   * Elchi uni hali qabul qilmagan, ya'ni qaytadigan narsa yo'q: bekor
   * muvaffaqiyatli bo'lsa boshqaruv DARHOL Rizo'ga qaytadi
   * (`control_owner = null`), buyurtma Rizo'da odatdagidek bekor qilinadi va
   * qaytish kuzatilmaydi. Holat bekordan OLDIN Elchi'dan GET bilan o'qiladi
   * (bizdagi nusxa eskirgan bo'lishi mumkin); o'qib bo'lmasa — boshqaruv
   * Elchi'da qoladi (xavfsiz tomon: qaytish kuzatiladi).
   */
  async cancelInElchi(
    orderId: string,
    actor?: JwtPayload,
  ): Promise<{
    elchi_cancelled: boolean;
    elchi_status: string | null;
    idempotent?: boolean;
    control_returned?: boolean;
  }> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      select: ['id', 'order_number', 'control_owner', 'status'],
    });
    if (!order) {
      throw new NotFoundException(`Order topilmadi: ${orderId}`);
    }
    if (String(order.control_owner ?? '').trim() !== 'elchi') {
      throw new BadRequestException(
        'Buyurtma Elchi boshqaruvida emas — uni ' +
          BRAND_NAME +
          "'da odatdagidek bekor qiling",
      );
    }
    if (ELCHI_SKIP_ORDER_STATUSES.includes(order.status)) {
      throw new BadRequestException(
        `Buyurtma holati «${order.status}» — Elchi'da bekor qilib bo'lmaydi`,
      );
    }

    const shipment = await this.shipmentRepo.findOne({
      where: { order_id: orderId },
    });
    if (!shipment?.elchi_shipment_id) {
      throw new BadRequestException(
        "Posilka Elchi'da hali yaratilmagan — bekor qiladigan narsa yo'q. " +
          'Buyurtmani qaytarish uchun «Boshqaruvni qaytarib olish»dan foydalaning.',
      );
    }

    const statusBefore = await this.readElchiStatus(shipment.elchi_shipment_id);

    let response: { status?: string; idempotent?: boolean } | null;
    try {
      response = await this.api.cancelShipment(shipment.elchi_shipment_id);
    } catch (error) {
      // Elchi aniq rad etdi (409) — qayta urinilmaydi, operator nima
      // qilishini aytamiz.
      const refusal = elchiCancelRefusalText(error);
      if (refusal) {
        throw new ConflictException(
          `${refusal} Hech narsa o'zgarmadi — buyurtma Elchi boshqaruvida qoladi.`,
        );
      }
      const msg = error instanceof Error ? error.message : String(error);
      throw new BadRequestException(
        `Elchi posilkani bekor qilmadi: ${msg}. Hech narsa o'zgarmadi — ` +
          `buyurtma Elchi boshqaruvida qoladi.`,
      );
    }
    const idempotent = response?.idempotent === true;

    /**
     * Posilka Elchi'ga hali topshirilmagan (`new`) — boshqaruv Rizo'ga
     * qaytadi. Shartli UPDATE: shu orada operator boshqaruvni boshqa yo'l
     * bilan olgan bo'lsa ham xato emas.
     */
    const controlReturned = !idempotent && statusBefore === 'new';
    if (controlReturned) {
      await this.orderRepo.update(
        { id: orderId, control_owner: 'elchi' },
        { control_owner: null },
      );
    }

    await this.activityLog.log({
      entity_type: 'order',
      entity_id: orderId,
      action: 'elchi_cancel_requested',
      new_value: {
        elchi_shipment_id: shipment.elchi_shipment_id,
        elchi_status: response?.status ?? null,
        elchi_status_before: statusBefore,
        control_owner: controlReturned ? null : 'elchi',
      },
      description: idempotent
        ? `Buyurtma #${order.order_number ?? orderId} Elchi'da allaqachon ` +
          `bekor qilingan edi (${response?.status ?? '-'}) — holat sinxronlanadi`
        : controlReturned
          ? `Buyurtma #${order.order_number ?? orderId} Elchi'da bekor qilindi ` +
            `— posilka Elchi'ga topshirilmagan edi (new), boshqaruv ` +
            BRAND_NAME +
            `'ga qaytdi, qaytish kuzatilmaydi`
          : `Buyurtma #${order.order_number ?? orderId} Elchi'da bekor qilindi ` +
            `(boshqaruv Elchi'da qoldi — qaytish kuzatiladi)`,
      user: actor,
    });

    return {
      elchi_cancelled: true,
      elchi_status: response?.status ?? null,
      ...(idempotent ? { idempotent: true } : {}),
      ...(controlReturned ? { control_returned: true } : {}),
    };
  }

  /** Elchi'dagi joriy holat (normallashtirilgan); o'qib bo'lmasa `null`. */
  async readElchiStatus(
    elchiShipmentId: string,
  ): Promise<string | null> {
    try {
      const remote = await this.api.getShipment(elchiShipmentId);
      const status = normalizeElchiStatus(String(remote?.status ?? ''));
      return status || null;
    } catch (error) {
      this.logger.warn(
        `Elchi holati o'qilmadi (bekor oldidan) ${elchiShipmentId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }
}
