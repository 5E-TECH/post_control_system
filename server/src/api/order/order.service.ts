import {
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { RollbackOrderDto, RollbackTarget } from './dto/rollback-order.dto';
import { computeMarketSettlement } from './utils/market-settlement.util';
import { computeSellCashboxLegs } from './utils/sell-cashbox-legs.util';
import { catchError, successRes } from 'src/infrastructure/lib/response';
import { InjectRepository } from '@nestjs/typeorm';
import { OrderEntity } from 'src/core/entity/order.entity';
import { resolveOperatorAssignment } from './utils/operator-assignment.util';
import {
  isMarketUsable,
  MARKET_BLOCKED_MESSAGE,
} from 'src/common/utils/market-gate.util';
import { OrderRepository } from 'src/core/repository/order.repository';
import {
  DataSource,
  EntityManager,
  In,
  IsNull,
  Not,
  QueryRunner,
} from 'typeorm';
import { OrderItemEntity } from 'src/core/entity/order-item.entity';
import { OrderItemRepository } from 'src/core/repository/order-item.repository';
import {
  CancelReturnStage,
  Cashbox_type,
  Group_type,
  Operation_type,
  Order_status,
  OrderCreatedSource,
  Post_status,
  Replacement_state,
  Roles,
  Source_type,
  Status,
  Where_deliver,
} from 'src/common/enums';
import { cancelReturnStage } from 'src/common/utils/cancel-return.util';
import { generateCustomToken } from 'src/infrastructure/lib/qr-token/qr.token';
import { applyCashboxDelta } from 'src/common/database/cashbox-delta.util';
import { MarketplaceSyncService } from '../marketplace/marketplace-sync.service';
import {
  MarketplaceEventType,
  MarketplaceLedgerEntryType,
} from '../marketplace/marketplace.enums';
import {
  computeCancelMoney,
  computePartlyDeliveredMoney,
  computeSaleMoney,
  reverseMoney,
} from '../marketplace/utils/marketplace-money.util';
import {
  assertMarketplaceTariffNotOverridden,
  detectFeeBasisChange,
} from '../marketplace/utils/marketplace-guard.util';
import { normalizeQrToken } from 'src/infrastructure/lib/qr-token/normalize';
import {
  pickQrCandidate,
  QR_CANDIDATE_LIMIT,
} from 'src/common/utils/qr-candidates.util';
import { ProductRepository } from 'src/core/repository/product.repository';
import { ProductEntity } from 'src/core/entity/product.entity';
import { BaseService } from 'src/infrastructure/lib/baseServise';
import { SellCancelOrderDto } from './dto/sellCancel-order.dto';
import { OrdersArrayDto } from './dto/orders-array.dto';
import { BulkOrderActionDto } from './dto/bulk-order-action.dto';
import { CashEntity } from 'src/core/entity/cash-box.entity';
import { CashRepository } from 'src/core/repository/cash.box.repository';
import { generateComment } from 'src/common/utils/generate-comment';
import { orderStatusUz } from 'src/common/utils/status-label.util';
import { PartlySoldDto } from './dto/partly-sold.dto';
import { DistrictEntity } from 'src/core/entity/district.entity';
import { PostEntity } from 'src/core/entity/post.entity';
import { CashboxHistoryEntity } from 'src/core/entity/cashbox-history.entity';
import { CashboxHistoryRepository } from 'src/core/repository/cashbox-history.repository';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { UserEntity } from 'src/core/entity/users.entity';
import { UserRepository } from 'src/core/repository/user.repository';
import { OrderGateaway } from '../socket/order.gateaway';
import { PostRepository } from 'src/core/repository/post.repository';
import { MyLogger } from 'src/logger/logger.service';
import { TelegramEntity } from 'src/core/entity/telegram-market.entity';
import {
  findMarketGroup,
  findMarketGroups,
} from 'src/common/utils/telegram-group.util';
import { TelegramRepository } from 'src/core/repository/telegram-market.repository';
import { BotService } from '../bots/notify-bot/bot.service';
import { toUzbekistanTimestamp } from 'src/common/utils/date.util';
import { OrderDto } from './dto/orderId.dto';
import { CreateOrderByBotDto } from './dto/create-order-bot.dto';
import { UpdateOrderAddressDto } from './dto/update-order-address.dto';
import { OrderBotService } from '../bots/order_create-bot/order-bot.service';
import { getSafeLimit, PAGINATION } from 'src/common/constants/pagination';
import * as ExcelJS from 'exceljs';
import { Response } from 'express';
import { ExternalIntegrationService } from '../external-integration/external-integration.service';
import { FieldMapping } from 'src/core/entity/external-integration.entity';
import { IntegrationSyncService } from '../integration-sync/integration-sync.service';
import { OperatorEarningEntity } from 'src/core/entity/operator-earning.entity';
import { Commission_type, FinancialSource_type } from 'src/common/enums';
import {
  assertExtraCostWithinLimit,
  cancelExtraCostLimit,
  ExtraCostLimitException,
  sellExtraCostLimit,
} from './utils/extra-cost-limit.util';
import { resolveExtraCostPolicy } from './utils/extra-cost-policy.util';
import { ExtraCostApplierService } from '../extra-cost/extra-cost-applier.service';
import { ExtraCostRequestService } from '../extra-cost/extra-cost-request.service';
import { CourierPenaltyService } from '../courier-penalty/courier-penalty.service';
import { ExtraCostRequestEntity } from 'src/core/entity/extra-cost-request.entity';
import { ExtraCostAction } from 'src/common/enums';
import { FinancialBalanceHistoryEntity } from 'src/core/entity/financial-balance-history.entity';
import { calculateFinancialBalance } from 'src/common/utils/financial-balance.util';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { ElchiShipmentEntity } from 'src/core/entity/elchi-shipment.entity';
import {
  elchiEditLockedMessage,
  elchiHeldFieldsTouched,
  isElchiControlled,
  isElchiUndispatchedEditable,
} from '../elchi-cargo/utils/elchi-order-edit';

/**
 * LDG webhook terminal handler natijasi:
 *  - 'applied'  — biznes oqim bajarildi (sotildi/bekor qilindi/qaytarildi)
 *  - 'skipped'  — idempotent: order allaqachon kerakli holatda yoki topilmadi
 *  - 'mismatch' — LDG holati bizning order holati bilan to'qnashadi (qo'lda
 *                 tekshirilishi kerak — masalan, biz SOLD, LDG CANCELLED)
 */
export type LdgTerminalResult =
  | { kind: 'applied' }
  | { kind: 'skipped'; reason: string }
  | { kind: 'mismatch'; reason: string };

/**
 * Elchi qisman sotuvi (E6, `partial_sale: true`) — `markDeliveredByElchi` uchun.
 * `remainingShipmentId` null — narx tushirib sotuv (qaytadigan mahsulot yo'q).
 */
export interface ElchiPartialSaleInfo {
  remainingTotalPrice: number;
  remainingShipmentId: string | null;
}

/**
 * Tashqi provayder (Elchi) webhookidan kelgan terminal amal natijasi.
 * Shakli `LdgTerminalResult` bilan bir xil — ataylab alohida tur, chunki LDG
 * prod'da ishlayapti va uning turini qayta nomlash xavfli.
 */
export type ExternalTerminalResult =
  | { kind: 'applied'; extra_cost_settled?: number }
  | { kind: 'skipped'; reason: string; extra_cost_settled?: number }
  | { kind: 'mismatch'; reason: string; extra_cost_settled?: number };

/**
 * Elchi terminal amaliga qo'shimcha kontekst (holat-3, qaytish-3, pul-1).
 *
 * `extraCost` — Elchi yozgan qo'shimcha xarajat (YAKUNIY summa). Ega qarori
 * (2026-12-09): sotuvchi to'laydi — bekor qilishda `cancelOrder` ga beriladi.
 *
 * `reverseSale` / `reopenCancelled` — o'tish Elchi'dan GET bilan TASDIQLANGAN
 * (yoki solishtiruvda Elchi'ning o'zidan olingan): Rizo'dagi sotuvni qaytarib
 * bekor qilish, yoki bekorni qayta ochib sotish mumkin. Tasdiqsiz bu
 * to'qnashuvlar avvalgidek nomuvofiqlik bo'lib qoladi.
 */
export interface ElchiTerminalContext {
  extraCost?: number | null;
  reverseSale?: boolean;
  reopenCancelled?: boolean;
  /**
   * Rizo'da HAL QILINGAN Elchi xarajatini (`extra_cost_settled`) pul yozilgan
   * TRANZAKSIYANING ICHIDA saqlaydi (koordinator review, blocker).
   *
   * Ilgari summa amal tugagach alohida `save` bilan yozilardi: jarayon
   * oraliqda o'lsa yoki parallel hodisa eski qiymatni qayta yozsa, farq
   * sotuvchidan IKKINCHI marta yechilardi. Endi har bir pul harakati
   * (sotuv/bekor xarajati, rollback'dagi qaytarish) va «hal qilingan» summa
   * bitta commit'da. Berilmasa (flag o'chiq, Beepost) — hech narsa yozilmaydi.
   */
  recordExtraCostSettled?: (
    queryRunner: QueryRunner,
    settled: number,
  ) => Promise<void>;
}

/** Tranzaksiya ichida, commit'dan OLDIN chaqiriladigan ilgak. */
export type InTransactionHook = (queryRunner: QueryRunner) => Promise<void>;

/**
 * Qulf ostida buyurtma holati kutilganidan boshqa — parallel amal uni
 * allaqachon o'zgartirgan (koordinator review SF3). `HttpException` EMAS:
 * Elchi yo'li buni vaqtinchalik xato deb qayta urinadi va yangi holatdan
 * xulosa qiladi (masalan «allaqachon bekor» — o'tkazib yuboradi).
 */
export class OrderStatusRaceError extends Error {
  constructor(
    readonly orderId: string,
    readonly actual: string,
  ) {
    super(`Buyurtma holati parallel o'zgardi: ${actual} (order=${orderId})`);
    this.name = 'OrderStatusRaceError';
  }
}

/**
 * Biznes rad etishi — 4xx `HttpException` (masalan «Kassa yopilgan»).
 * `catchError` DB uzilishi/deadlock'ni 500 ga o'raydi: ular vaqtinchalik,
 * Elchi yo'li ularni nomuvofiqlik emas, qayta urinish deb biladi.
 */
function isBusinessRefusal(error: unknown): error is HttpException {
  return error instanceof HttpException && error.getStatus() < 500;
}

/** Rizo'da sotilgan (pul kassada) — Elchi sotuvni qaytarganda kutiladi. */
const ELCHI_SOLD_FAMILY: Order_status[] = [
  Order_status.SOLD,
  Order_status.PAID,
  Order_status.PARTLY_PAID,
];

@Injectable()
export class OrderService extends BaseService<CreateOrderDto, OrderEntity> {
  // In-memory cache for top markets/couriers (30 kunlik aggregation og'ir bo'lgani uchun)
  private topMarketsCache: { data: any; expireAt: number } | null = null;
  private topCouriersCache: { data: any; expireAt: number } | null = null;
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 daqiqa

  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: OrderRepository,

    @InjectRepository(OrderItemEntity)
    private readonly orderItemRepo: OrderItemRepository,

    @InjectRepository(ProductEntity)
    private readonly productRepo: ProductRepository,

    @InjectRepository(CashEntity)
    private readonly cashboxRepo: CashRepository,

    @InjectRepository(CashboxHistoryEntity)
    private readonly cashboxHistoryRepo: CashboxHistoryRepository,

    @InjectRepository(UserEntity)
    private readonly userRepo: UserRepository,

    @InjectRepository(PostEntity)
    private readonly postRepo: PostRepository,

    @InjectRepository(TelegramEntity)
    private readonly telegramRepo: TelegramRepository,

    private readonly logger: MyLogger,
    private readonly dataSource: DataSource,
    private readonly orderGateaway: OrderGateaway,
    private readonly botService: BotService,
    private readonly orderBotService: OrderBotService,
    private readonly externalIntegrationService: ExternalIntegrationService,
    private readonly integrationSyncService: IntegrationSyncService,
    private readonly activityLog: ActivityLogService,
    /**
     * ⚠️ YANGI BOG'LIQLIK — bloker B10 ga e'tibor bering.
     * `DashboardModule` `OrderService` ni O'Z provideri sifatida qayta
     * e'lon qiladi, ya'ni NestJS u yerda IKKINCHI nusxasini quradi. Shu
     * sabab `MarketplaceModule` `OrderModule` ga ham, `DashboardModule` ga
     * ham import qilingan. Qulf: `order-service-di.spec.ts`.
     */
    private readonly marketplaceSync: MarketplaceSyncService,
    // Qo'shimcha xarajatni kassaga yozuvchi YAGONA joy. Avval bu mantiq
    // sotuv/qisman sotuv/bekor qilishda uch nusxada takrorlangan edi.
    private readonly extraCostApplier: ExtraCostApplierService,
    // Kechiktirilgan xarajat so'rovlarini yaratadi/bekor qiladi.
    private readonly extraCostRequests: ExtraCostRequestService,
    /**
     * Kechikkan belgilash uchun shtraf/bonusni DAFTARGA yozadi.
     *
     * ⚠️ FAZA 1 — SOYA REJIMI: pulga TEGMAYDI. Yozuv `shadow = true`
     * bo'lib ketadi, kassa ulanishi Faza 3 da qo'shiladi.
     */
    private readonly courierPenalty: CourierPenaltyService,
  ) {
    super(orderRepo);
  }

  // Helper metod - nested field qiymatini olish (masalan: "customer.name")
  private getFieldValue(obj: any, fieldPath: string): any {
    if (!fieldPath || !obj) return undefined;
    return fieldPath.split('.').reduce((o, k) => o?.[k], obj);
  }

  /**
   * ALMASHTIRISH BEKOR BO'LSA ESKI BUYURTMANI BO'SHATISH.
   *
   * ⚠️ 2026-12-03 audit (orders-7): eski (almashtirilayotgan) buyurtmadagi
   * `is_replacement_return` faqat `true` ga o'rnatilardi, hech qachon
   * tozalanmasdi. Yangi buyurtma bekor qilinsa yoki o'chirilsa, eski
   * buyurtma "qaytarilishi kutilmoqda" ro'yxatida ABADIY qolar, uni qayta
   * almashtirib bo'lmas ("allaqachon belgilangan") va admin ham tozalay
   * olmasdi.
   *
   * Faqat eski mahsulot HALI MIJOZDAN OLINMAGAN bo'lsa (`AWAITING_OLD_PICKUP`)
   * bo'shatiladi. Kuryer uni allaqachon olgan bo'lsa (`OLD_COLLECTED`),
   * mahsulot jismonan yo'lda — uni marketga qaytarish SHART, belgi qoladi.
   */
  private async releaseReplacementIfNotCollected(
    manager: EntityManager,
    newOrder: Pick<
      OrderEntity,
      'id' | 'replacement_of_order_id' | 'replacement_state'
    >,
  ): Promise<boolean> {
    if (!newOrder.replacement_of_order_id) return false;
    if (newOrder.replacement_state !== Replacement_state.AWAITING_OLD_PICKUP) {
      return false;
    }
    const oldOrder = await manager.findOne(OrderEntity, {
      where: { id: newOrder.replacement_of_order_id },
      lock: { mode: 'pessimistic_write' },
    });
    if (
      !oldOrder ||
      !oldOrder.is_replacement_return ||
      oldOrder.replacement_state !== Replacement_state.AWAITING_OLD_PICKUP
    ) {
      return false;
    }
    oldOrder.is_replacement_return = false;
    oldOrder.replacement_state = null;
    await manager.save(oldOrder);
    return true;
  }

  /**
   * Market guruhiga Telegram xabari — tranzaksiya commit bo'lgandan KEYIN,
   * `await`SIZ. Telegram sekin yoki ishlamasa ham buyurtma oqimi kutmaydi
   * va qulflar ushlab turilmaydi; xato faqat jurnalga yoziladi.
   */
  private sendGroupNoticeAfterCommit(groupId: string | null, text: string) {
    void Promise.resolve()
      .then(() => this.botService.sendMessageToGroup(groupId, text))
      .catch((err) =>
        this.logger.warn(
          `Telegram guruh xabari yuborilmadi: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
  }

  private formatPrice(value: number | string) {
    const numeric = Number(value) || 0;
    return numeric.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  async allOrders(query: {
    status?: string | string[];
    marketId?: string;
    regionId?: string;
    courierId?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
    fetchAll?: boolean | string;
  }) {
    try {
      const page = query.page || 1;
      // Query params string sifatida keladi, shuning uchun "true" ni ham tekshiramiz
      const fetchAll =
        query.fetchAll === true || (query.fetchAll as any) === 'true';
      const limit = getSafeLimit(query.limit, fetchAll);

      const qb = this.orderRepo
        .createQueryBuilder('order')
        .leftJoinAndSelect('order.customer', 'customer')
        .leftJoinAndSelect('customer.district', 'customerDistrict')
        .leftJoinAndSelect('customerDistrict.region', 'customerRegion')
        .leftJoinAndSelect(
          'customerDistrict.assignedToRegion',
          'customerAssignedRegion',
        )
        // Order ning o'z district (yetkazib berish manzili)
        .leftJoinAndSelect('order.district', 'orderDistrict')
        .leftJoinAndSelect('orderDistrict.region', 'orderRegion')
        .leftJoinAndSelect(
          'orderDistrict.assignedToRegion',
          'orderAssignedRegion',
        )
        .leftJoinAndSelect('order.market', 'market')
        .leftJoinAndSelect('order.items', 'items')
        .leftJoinAndSelect('items.product', 'product')
        .leftJoinAndSelect('order.post', 'post')
        .leftJoinAndSelect('post.courier', 'courier')
        // Almashtirish: yangi buyurtmada eski #raqamni ko'rsatish uchun
        .leftJoinAndSelect('order.replacementOf', 'replacementOf')
        // Soft-deleted'lar TypeORM tomonidan filter qilinishi kerak,
        // lekin xavfsizlik uchun explicit ham qo'shamiz
        .andWhere('order.deleted_at IS NULL')
        .orderBy('order.created_at', 'DESC');

      // CREATED holatdagi buyurtmalar default ro'yxatda ko'rsatilmaydi
      if (!query.status) {
        qb.andWhere('order.status != :createdStatus', {
          createdStatus: Order_status.CREATED,
        });
      }

      if (query.status) {
        const statusArray = Array.isArray(query.status)
          ? query.status
          : [query.status];
        qb.andWhere('order.status IN (:...statuses)', {
          statuses: statusArray,
        });
      }

      if (query.marketId) {
        qb.andWhere('order.user_id = :marketId', { marketId: query.marketId });
      }

      if (query.regionId) {
        // Order district yoki customer district bo'yicha filter
        qb.andWhere(
          '(orderRegion.id = :regionId OR (orderDistrict.id IS NULL AND customerRegion.id = :regionId))',
          { regionId: query.regionId },
        );
      }

      if (query.courierId) {
        qb.andWhere('post.courier_id = :courierId', {
          courierId: query.courierId,
        });
      }

      if (query.search) {
        qb.andWhere(
          '(customer.name ILIKE :search OR customer.phone_number ILIKE :search OR CAST("order".order_number AS TEXT) ILIKE :search)',
          { search: `%${query.search}%` },
        );
      }

      // ✅ Sana filter qo'shildi
      let startMs: number | undefined;
      let endMs: number | undefined;

      if (query.startDate) {
        startMs = toUzbekistanTimestamp(query.startDate, false);
      }
      if (query.endDate) {
        endMs = toUzbekistanTimestamp(query.endDate, true);
      }

      if (startMs && endMs) {
        qb.andWhere('order.created_at BETWEEN :startDate AND :endDate', {
          startDate: startMs,
          endDate: endMs,
        });
      } else if (startMs) {
        qb.andWhere('order.created_at >= :startDate', { startDate: startMs });
      } else if (endMs) {
        qb.andWhere('order.created_at <= :endDate', { endDate: endMs });
      }

      // 🔢 Pagination
      const skip = (page - 1) * limit;
      qb.skip(skip).take(limit);

      const [data, total] = await qb.getManyAndCount();

      return successRes(
        {
          /**
           * Har qatorga bekor qaytarish bosqichi (hosila) qo'shiladi:
           * kuryerda / markazda / marketda. Kuryer o'z bekor qilgan
           * posilkasining markazga yetib kelganini, market esa o'z
           * qaytarishining markazda turganini SHU maydondan ko'radi —
           * `cancelled (sent)` statusi o'zi buni aytib bermaydi.
           */
          data: data.map((order) => ({
            ...order,
            return_stage: cancelReturnStage(order),
          })),
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        200,
        'All orders',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  async createOrder(
    createOrderDto: CreateOrderDto,
    user: JwtPayload,
    // Buyurtma manbasi (audit/tracking + AI dashboard). Default 'manual' (web
    // forma). AI oqimi 'ai', bot 'bot' uzatadi.
    source: OrderCreatedSource = OrderCreatedSource.MANUAL,
  ): Promise<object> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const {
        customer_id,
        order_item_info,
        total_price,
        where_deliver,
        operator,
        comment,
        district_id,
        address,
      } = createOrderDto;

      let { market_id } = createOrderDto;

      // Agar market o'zi buyurtma yaratayotgan bo'lsa, market_id ni user.id ga o'rnatish
      if (!market_id && user.role === Roles.MARKET) {
        market_id = user.id;
      }

      // Agar operator buyurtma yaratayotgan bo'lsa, market_id ni operatorning market_id sidan olish
      if (user.role === Roles.OPERATOR) {
        const operatorUser = await queryRunner.manager.findOne(UserEntity, {
          where: { id: user.id, role: Roles.OPERATOR },
        });
        if (!operatorUser || !operatorUser.market_id) {
          throw new BadRequestException('Operator marketga biriktirilmagan');
        }
        market_id = operatorUser.market_id;
        // operator field yo'q bo'lsa, operator ismini avtomatik to'ldirish
        if (!createOrderDto.operator) {
          createOrderDto.operator = operatorUser.name;
        }
      }

      // Agar market boshqa market uchun buyurtma yaratmoqchi bo'lsa, rad etish
      if (user.role === Roles.MARKET && user.id !== market_id) {
        throw new BadRequestException('Market Id is not match!');
      }

      /**
       * ⚠️ `market_id` BO'SHLIGI ALOHIDA TEKSHIRILADI.
       *
       * TypeORM `where` dagi `undefined` shartni JIMGINA TASHLAB
       * YUBORADI — ya'ni `{ id: undefined, role: MARKET }` «istalgan
       * market» degani bo'lib qoladi va `findOne` TASODIFIY marketni
       * qaytaradi. So'ng uning `add_order` va blok holati tekshiriladi
       * (BOSHQA marketning sozlamasi bo'yicha qaror), oxirida esa
       * `user_id` NULL bo'lib INSERT 500 bilan yiqiladi. Admin
       * `market_id` ni yubormasa aynan shu bo'lardi.
       */
      if (!market_id) {
        throw new BadRequestException(
          'Market tanlanmagan — `market_id` yuborilishi shart',
        );
      }

      const market = await queryRunner.manager.findOne(UserEntity, {
        where: { id: market_id, role: Roles.MARKET },
      });

      if (!market) {
        throw new NotFoundException('Market not found');
      }

      /**
       * ⚠️ MARKET DARVOZASI — `add_order` dan ALOHIDA to'siq.
       *
       * `add_order` — marketning O'Z biznes sozlamasi («hozircha qabul
       * qilmayman»), buni market o'zi yoqadi va o'chiradi. Bu esa ADMIN
       * bloki: market uni o'zi yecha olmaydi. Operator ham to'siladi —
       * u marketidan ortiq huquqqa ega emas.
       *
       * Admin va registrator ATAYLAB to'silmaydi: blokni ular qo'ygan va
       * kerak bo'lsa ongli ravishda buyurtma kirita oladi.
       */
      if (
        (user.role === Roles.MARKET || user.role === Roles.OPERATOR) &&
        !isMarketUsable(market)
      ) {
        throw new UnauthorizedException(MARKET_BLOCKED_MESSAGE);
      }

      if (
        (user.role === Roles.MARKET || user.role === Roles.OPERATOR) &&
        !market.add_order
      ) {
        throw new BadRequestException('You can not create order and product');
      }

      /**
       * ── OPERATOR BIRIKTIRISH (ixtiyoriy) ──────────────────────────────
       *
       * ⚠️ Avval bu yerda `operator_id` FAQAT yaratuvchining o'zi operator
       * bo'lsa to'lardi. Natijada market yoki admin yaratgan buyurtma
       * hech kimga bog'lanmasdi: operator komissiyasi hisoblanmasdi va
       * «qaysi operator qancha ishladi» degan savolga javob yo'q edi.
       *
       * Nomzod SHU tranzaksiya ichida o'qiladi — tekshirish bilan yozish
       * orasida operator o'chirilib qolmasin.
       */
      const operatorCandidate = createOrderDto.operator_id
        ? await queryRunner.manager.findOne(UserEntity, {
            where: { id: createOrderDto.operator_id, role: Roles.OPERATOR },
            select: ['id', 'name', 'status', 'market_id', 'is_deleted'],
          })
        : null;
      const assignment = resolveOperatorAssignment({
        creatorId: user.id,
        creatorRole: user.role as Roles,
        marketId: market.id,
        requestedOperatorId: createOrderDto.operator_id,
        candidate: operatorCandidate,
        now: Date.now(),
      });
      /**
       * Tanlangan operator ismi chekdagi YAGONA haqiqat manbai bo'ladi —
       * market erkin matnga boshqa ism yozib qo'ysa, chek bilan
       * komissiya egasi bir-biriga zid bo'lardi.
       */
      if (assignment.operator_name) {
        createOrderDto.operator = assignment.operator_name;
      }

      // Operator telefon mantiqi (require_operator_phone toggle bo'yicha):
      //  • toggle OFF                    — default ishlatiladi (mavjud bo'lsa), form'dagi input — 2-raqam
      //  • toggle ON + default bor       — default = 1-raqam, form'dagi input — ixtiyoriy 2-raqam
      //  • toggle ON + default yo'q      — form'dagi input MAJBURIY, u 1-raqam bo'ladi (2-raqam yo'q)
      //  • toggle ON + default yo'q + form'da ham yo'q → 400 xatolik
      const formInputPhone =
        createOrderDto.operator_phone?.trim() ||
        createOrderDto.secondary_operator_phone?.trim() ||
        '';
      const marketDefaultPhone = market.default_operator_phone?.trim() || '';

      let finalOperatorPhone: string | null;
      let finalSecondaryOperatorPhone: string | null;

      if (market.require_operator_phone) {
        if (marketDefaultPhone) {
          finalOperatorPhone = marketDefaultPhone;
          finalSecondaryOperatorPhone =
            formInputPhone && formInputPhone !== marketDefaultPhone
              ? formInputPhone
              : null;
        } else {
          if (!formInputPhone) {
            throw new BadRequestException(
              'Operator telefon raqami majburiy. Iltimos, market profilida default operator raqamini kiriting yoki buyurtma yaratishda raqam kiriting.',
            );
          }
          finalOperatorPhone = formInputPhone;
          finalSecondaryOperatorPhone = null;
        }
      } else {
        finalOperatorPhone = marketDefaultPhone || null;
        finalSecondaryOperatorPhone =
          formInputPhone && formInputPhone !== finalOperatorPhone
            ? formInputPhone
            : null;
      }

      const customer = await queryRunner.manager.findOne(UserEntity, {
        where: { id: customer_id, role: Roles.CUSTOMER },
      });
      if (!customer) {
        throw new NotFoundException('Customer not found');
      }

      // === ALMASHTIRISH (kafolat-swap) validatsiyasi ===
      // Bu yangi buyurtma avval yetkazilgan ESKI buyurtma o'rniga ketayotgan
      // bo'lsa: eski buyurtmani LOCK bilan yuklab, shu market+mijozga tegishli,
      // sotilgan va hali almashtirilmagan ekanini tekshiramiz. Eski buyurtmaning
      // PULIGA TEGMAYMIZ (kafolat-swap — reversal yo'q), faqat jismoniy
      // qaytarish uchun belgilaymiz.
      let replacedOrder: OrderEntity | null = null;
      if (createOrderDto.replaced_order_id) {
        replacedOrder = await queryRunner.manager.findOne(OrderEntity, {
          where: { id: createOrderDto.replaced_order_id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!replacedOrder) {
          throw new NotFoundException(
            'Almashtirilayotgan eski buyurtma topilmadi',
          );
        }
        if (replacedOrder.user_id !== market_id) {
          throw new BadRequestException(
            'Eski buyurtma boshqa marketga tegishli — almashtirish faqat shu marketning buyurtmasi bilan mumkin',
          );
        }
        // Eslatma: eski buyurtma BOSHQA mijozga tegishli bo'lishi mumkin
        // (ataylab tekshirilmaydi) — masalan mijoz boshqa raqam bilan buyurtma
        // bergan yoki almashtirish boshqa mijoz buyurtmasi o'rniga ketadi.
        // Faqat shu MARKET va yetkazilgan (sotilgan) bo'lishi shart.
        /**
         * ⚠️ CLOSED RO'YXATDAN OLIB TASHLANDI.
         *
         * CLOSED buyurtma — bekor qilinib marketga qaytarilgan posilka,
         * ya'ni mijozga HECH QACHON yetkazilmagan. Uni "kafolat almashtirish"
         * uchun tanlash mumkin bo'lsa, almashtirish oqimi sotilmagan
         * buyurtmaning pulini muzlatadi — real pul tuzog'i. Ikki bosqichli
         * topshirishda CLOSED aniq "marketga topshirildi" degani.
         */
        const DELIVERED_STATUSES: Order_status[] = [
          Order_status.SOLD,
          Order_status.PAID,
          Order_status.PARTLY_PAID,
        ];
        if (!DELIVERED_STATUSES.includes(replacedOrder.status)) {
          throw new BadRequestException(
            'Faqat yetkazib berilgan (sotilgan) buyurtmani almashtirish mumkin',
          );
        }
        if (replacedOrder.is_replacement_return) {
          throw new BadRequestException(
            'Bu buyurtma allaqachon almashtirishga belgilangan',
          );
        }
      }

      const qr_code_token = generateCustomToken();

      // Agar manzil berilmagan bo'lsa, mijozning default manzilini olish
      const orderDistrictId = district_id || customer.district_id;
      const orderAddress = address !== undefined ? address : customer.address;

      // Aniq tuman berilgan bo'lsa — mavjudligini tekshirish (aniq xato xabari
      // + mavjud bo'lmagan district_id bilan buyurtma yozib qo'ymaslik uchun)
      if (district_id) {
        const districtExists = await queryRunner.manager.findOne(
          DistrictEntity,
          { where: { id: district_id }, select: ['id'] },
        );
        if (!districtExists) {
          throw new NotFoundException('Tuman topilmadi');
        }
      }

      // ✅ Batch: Barcha productlarni bir so'rovda olish va tekshirish
      // MUHIM: faqat SHU marketning (user_id === market_id) o'chirilmagan
      // mahsulotlari qabul qilinadi — boshqa marketning mahsuloti buyurtmaga
      // tushmasligi uchun (IDOR himoyasi).
      const productIds = order_item_info.map((item) => item.product_id);
      const existingProducts = await queryRunner.manager.find(ProductEntity, {
        where: { id: In(productIds), user_id: market_id, isDeleted: false },
      });
      const existingProductIds = new Set(existingProducts.map((p) => p.id));
      for (const productId of productIds) {
        if (!existingProductIds.has(productId)) {
          throw new NotFoundException(`Product not found: ${productId}`);
        }
      }

      // product_quantity ni avvaldan hisoblash — DB ga to'g'ri saqlanishi uchun
      const product_quantity = order_item_info.reduce(
        (sum, o_item) => sum + Number(o_item.quantity),
        0,
      );

      const newOrder = queryRunner.manager.create(OrderEntity, {
        user_id: market_id,
        comment,
        operator: createOrderDto.operator,
        operator_phone: finalOperatorPhone,
        secondary_operator_phone: finalSecondaryOperatorPhone,
        operator_id: assignment.operator_id,
        operator_assigned_by: assignment.operator_assigned_by,
        operator_assigned_at: assignment.operator_assigned_at,
        operator_accepted_at: assignment.operator_accepted_at,
        total_price,
        product_quantity,
        where_deliver: where_deliver || Where_deliver.CENTER,
        status: Order_status.NEW,
        qr_code_token,
        customer_id,
        district_id: orderDistrictId,
        address: orderAddress,
        // Almashtirish bo'lsa — eskiga havola + kuryer "eskisini oldim" gate'i
        replacement_of_order_id: replacedOrder ? replacedOrder.id : null,
        replacement_state: replacedOrder
          ? Replacement_state.AWAITING_OLD_PICKUP
          : null,
        created_source: source,
      });

      await queryRunner.manager.save(newOrder);

      // Almashtirish: ESKI buyurtmani jismoniy qaytarish uchun belgilash.
      // Statusi (SOTILGAN) va PULI O'ZGARMAYDI — faqat qaytarish ro'yxatida
      // ko'rinishi va kuzatuvi uchun flag qo'yamiz.
      if (replacedOrder) {
        replacedOrder.is_replacement_return = true;
        replacedOrder.replacement_state = Replacement_state.AWAITING_OLD_PICKUP;
        await queryRunner.manager.save(replacedOrder);
      }

      // ✅ Batch: Barcha order itemlarni bir vaqtda yaratish va saqlash
      const orderItems = order_item_info.map((o_item) =>
        queryRunner.manager.create(OrderItemEntity, {
          productId: o_item.product_id,
          quantity: o_item.quantity,
          orderId: newOrder.id,
        }),
      );

      await queryRunner.manager.save(orderItems);

      await queryRunner.commitTransaction();

      // Activity log
      this.activityLog.log({
        entity_type: 'order',
        entity_id: newOrder.id,
        action: 'created',
        new_value: {
          order_number: newOrder.order_number,
          status: Order_status.NEW,
          total_price,
          customer_id,
          market_id,
          ...(replacedOrder
            ? {
                replacement_of_order_id: replacedOrder.id,
                replacement_of_order_number: replacedOrder.order_number,
              }
            : {}),
        },
        description: replacedOrder
          ? `Buyurtma #${newOrder.order_number} yaratildi (ALMASHTIRISH — eski #${replacedOrder.order_number} o'rniga) — ${total_price} so'm`
          : `Buyurtma #${newOrder.order_number} yaratildi — ${total_price} so'm`,
        user,
        metadata: { source },
      });

      return successRes(newOrder, 201, 'New order created');
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * BOT buyurtmasini guruh-tasdiqlashga yo'naltiradi (yagona, markazlashgan joy).
   * - Market'da CREATE tipidagi guruh bor bo'lsa: buyurtmani CREATED qilib
   *   guruh(lar)ga ✅/❌ tugmalar bilan yuboradi va xabar havolalarini yozadi.
   * - Guruh YO'Q yoki BARCHA yuborish muvaffaqiyatsiz bo'lsa: buyurtmani NEW ga
   *   o'tkazadi — CREATED holatida "qotib" qolmasin (operator navbatida ko'rinsin).
   * Web/platforma buyurtmalari (createOrder) BU HELPERNI CHAQIRMAYDI — ular
   * avvalgidek to'g'ridan NEW qoladi (faqat bot oqimi guruhga tushadi).
   */
  async dispatchOrderForApproval(orderId: string): Promise<'created' | 'new'> {
    const order = await this.dataSource.manager.findOne(OrderEntity, {
      where: { id: orderId },
      relations: [
        'items',
        'items.product',
        'customer',
        'customer.district',
        'customer.district.region',
      ],
    });
    if (!order) return 'new';

    const toNew = async () => {
      if (order.status !== Order_status.NEW || order.deleted_at) {
        await this.dataSource.manager.update(
          OrderEntity,
          { id: order.id },
          { status: Order_status.NEW },
        );
      }
      return 'new' as const;
    };

    /**
     * ⚠️ Bu CREATE yo'li — zaxira mantig'i BU YERDA ISHLAMAYDI (ataylab).
     * `findMarketGroups` eski (NULL) qatorlarga FAQAT `cancel` uchun
     * tushadi; sababi telegram-group.util.ts da batafsil. Qisqasi:
     * bu yerda guruh topilishi buyurtmani CREATED holatiga qo'yadi va
     * ✅ tugmasini kutadi, tugma esa qat'iy `group_type: CREATE` talab
     * qiladi — eski qator bilan buyurtma qotib qolardi.
     */
    const groups = await findMarketGroups(
      this.dataSource.manager,
      order.user_id,
      Group_type.CREATE,
    );

    // Guruh yo'q — tasdiq talab qilinmaydi, to'g'ridan NEW.
    if (!groups.length) {
      return toNew();
    }

    // Yuborishdan OLDINGI holat — yakuniy yozuv faqat shu holat o'zgarmagan
    // bo'lsagina statusni qo'yadi (pastga qarang).
    const entryStatus = order.status;
    // Guruhga yuboriladigan xabar CREATED (tasdiq kutilmoqda) holatini ko'rsatsin.
    order.status = Order_status.CREATED;
    const sendResults = await Promise.all(
      groups.map((g) =>
        this.orderBotService.sendOrderForApproval(g.group_id || null, order),
      ),
    );
    const messageRefs = sendResults
      .map((r) => r.sentMessage)
      .filter(Boolean) as { chatId: number; messageId: number }[];

    // Hech qaysi guruhga yuborib bo'lmadi (bot guruhda yo'q / group_id noto'g'ri /
    // rate-limit / tarmoq) — CREATED da qotib qolmasin, NEW ga o'tkazamiz.
    if (!messageRefs.length) {
      this.logger.log(
        `Order ${order.id}: CREATE guruh(lar)iga yuborib bo'lmadi — NEW ga o'tkazildi`,
        'OrderBot',
      );
      return toNew();
    }

    /**
     * Yuborildi — CREATED (tasdiq kutilmoqda) + xabar havolalari.
     *
     * ⚠️ Status FAQAT yuborish davomida o'zgarmagan bo'lsa qo'yiladi
     * (2026-12-03 audit, orders-12). Guruhlarga yuborish `Promise.all` bilan
     * vaqt oladi: birinchi guruhda ✅ bosilib buyurtma NEW bo'lsa-yu, keyin
     * bu yozuv uni so'zsiz CREATED ga qaytarsa, buyurtma ro'yxatlardan
     * yo'qolar, Telegram esa "tasdiqlandi" ko'rsatardi.
     */
    const createBotMessages = [
      ...(order.create_bot_messages || []),
      ...messageRefs,
    ];
    const statusSet = await this.dataSource.manager
      .createQueryBuilder()
      .update(OrderEntity)
      .set({
        status: Order_status.CREATED,
        create_bot_messages: createBotMessages,
      })
      .where('id = :id', { id: order.id })
      .andWhere('status = :entryStatus', { entryStatus })
      .execute();
    if (!statusSet.affected) {
      // Kimdir allaqachon tasdiqladi/bekor qildi — holatga tegmaymiz,
      // faqat xabar havolalarini saqlaymiz (keyingi tahrirlar uchun kerak).
      await this.dataSource.manager.update(
        OrderEntity,
        { id: order.id },
        { create_bot_messages: createBotMessages },
      );
      return 'new';
    }
    return 'created';
  }

  async createOrderByBot(dto: CreateOrderByBotDto, user: JwtPayload) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const {
        name,
        phone_number,
        district_id,
        address,
        order_item_info,
        total_price,
        where_deliver,
        comment,
        extra_number,
        operator,
      } = dto;

      this.logger.log(dto, 'Incoming DTO');

      const currentUser = await queryRunner.manager.findOne(UserEntity, {
        where: { id: user.id },
      });
      if (!currentUser) {
        throw new NotFoundException('User not found');
      }

      let marketId: string;
      if (currentUser.role === Roles.MARKET) {
        marketId = currentUser.id;
      } else if (currentUser.role === Roles.OPERATOR) {
        if (!currentUser.market_id) {
          throw new BadRequestException('Operator is not linked to any market');
        }
        marketId = currentUser.market_id;
      } else {
        throw new BadRequestException(
          'Only market or operator can create orders via bot',
        );
      }

      /**
       * ⚠️ BU YO'LDA MARKET HOLATI UMUMAN TEKSHIRILMASDI.
       *
       * `createOrderByBot` — WebApp/bot oqimi, `createOrder` dan butunlay
       * alohida. Unda na foydalanuvchining `status` i, na market qatori
       * ko'rilardi: bloklangan market ham, bloklangan operator ham
       * buyurtma yaratishda davom etardi.
       */
      if (currentUser.status === Status.INACTIVE || currentUser.is_deleted) {
        throw new UnauthorizedException('You have been blocked by superadmin');
      }
      const botMarketRow = await queryRunner.manager.findOne(UserEntity, {
        where: { id: marketId, role: Roles.MARKET },
        select: ['id', 'status', 'is_deleted'],
      });
      if (!isMarketUsable(botMarketRow)) {
        throw new UnauthorizedException(MARKET_BLOCKED_MESSAGE);
      }

      // Tuman mavjudligini tekshirish (aniq xato xabari + noto'g'ri district_id
      // bilan customer yozib qo'ymaslik uchun)
      const districtExists = await queryRunner.manager.findOne(DistrictEntity, {
        where: { id: district_id },
        select: ['id'],
      });
      if (!districtExists) {
        throw new NotFoundException('Tuman topilmadi');
      }

      // ── Dublikat himoyasi ──
      // Tugmani ikki marta bosish, qayta yuborilgan forward yoki tarmoq retry
      // bir xil buyurtmani ikki marta yozib qo'ymasligi uchun: (market + telefon)
      // bo'yicha tranzaksiya-lock bilan bir vaqtli so'rovlarni ketma-ketlashtirib,
      // yaqin vaqtdagi (narx + dona bir xil) aktiv buyurtmani qayta ishlatamiz
      // (idempotent javob — yangi dublikat yaratilmaydi).
      const dedupPhone9 = (phone_number || '').replace(/\D/g, '').slice(-9);
      await queryRunner.manager.query(
        'SELECT pg_advisory_xact_lock(hashtext($1))',
        [`order_bot_create:${marketId}:${dedupPhone9}`],
      );

      const incomingQty = order_item_info.reduce(
        (sum, o_item) => sum + Number(o_item.quantity),
        0,
      );

      // Savat imzosi: product_id → umumiy dona (tartibdan mustaqil). Faqat
      // AYNAN bir xil savat dublikat deb hisoblanadi — bir xil narx/dona
      // bo'lgan boshqa mahsulotli HAQIQIY buyurtmani bloklamaslik uchun.
      const cartSignature = (
        pairs: { productId: string; quantity: number }[],
      ): string => {
        const totals = new Map<string, number>();
        for (const p of pairs) {
          totals.set(
            p.productId,
            (totals.get(p.productId) || 0) + Number(p.quantity),
          );
        }
        return [...totals.entries()]
          .map(([pid, qty]) => `${pid}:${qty}`)
          .sort()
          .join('|');
      };
      const incomingSignature = cartSignature(
        order_item_info.map((i) => ({
          productId: i.product_id,
          quantity: Number(i.quantity),
        })),
      );

      if (dedupPhone9.length >= 9) {
        const DEDUP_WINDOW_MS = 2 * 60 * 1000; // 2 daqiqa
        const recentCandidates = await queryRunner.manager
          .createQueryBuilder(OrderEntity, 'order')
          .leftJoinAndSelect('order.customer', 'customer')
          .leftJoinAndSelect('order.items', 'items')
          .leftJoinAndSelect('items.product', 'product')
          .leftJoinAndSelect('customer.district', 'district')
          .leftJoinAndSelect('district.region', 'region')
          .where('order.user_id = :marketId', { marketId })
          .andWhere('order.deleted_at IS NULL')
          .andWhere('order.status IN (:...statuses)', {
            statuses: [
              Order_status.CREATED,
              Order_status.NEW,
              Order_status.RECEIVED,
              Order_status.ON_THE_ROAD,
              Order_status.WAITING,
            ],
          })
          .andWhere('order.total_price = :totalPrice', {
            totalPrice: total_price,
          })
          .andWhere('order.product_quantity = :incomingQty', { incomingQty })
          .andWhere('order.created_at >= :threshold', {
            threshold: Date.now() - DEDUP_WINDOW_MS,
          })
          .orderBy('order.created_at', 'DESC')
          .take(20)
          .getMany();

        // Telefon (raqamlargacha normallashtirilib, oxirgi 9 raqam) VA savat
        // imzosi AYNAN mos kelgan buyurtmagina dublikat hisoblanadi: tugmani
        // ikki marta bosish / tarmoq retry / qayta forward. Saqlangan telefon
        // formatli (bo'shliq/tire) bo'lishi mumkin — shuning uchun ikkala
        // tomon ham raqamlargacha normallashtirib solishtiriladi.
        const recentDuplicate = recentCandidates.find(
          (cand) =>
            (cand.customer?.phone_number || '').replace(/\D/g, '').slice(-9) ===
              dedupPhone9 &&
            cartSignature(
              (cand.items || []).map((it) => ({
                productId: it.productId,
                quantity: Number(it.quantity),
              })),
            ) === incomingSignature,
        );

        if (recentDuplicate) {
          await queryRunner.commitTransaction();
          this.logger.log(
            `Dublikat bot buyurtmasi bloklandi (market ${marketId}) — mavjud ${recentDuplicate.id} qaytarildi`,
            'OrderBot',
          );
          return successRes(
            recentDuplicate,
            200,
            'Bu buyurtma allaqachon yaratilgan',
          );
        }
      }

      const newCustomer = queryRunner.manager.create(UserEntity, {
        name,
        phone_number,
        district_id,
        role: Roles.CUSTOMER,
        address,
        extra_number,
      });
      await queryRunner.manager.save(newCustomer);

      const customer = await queryRunner.manager.findOne(UserEntity, {
        where: { id: newCustomer.id },
        relations: ['district', 'district.region'],
      });

      if (!customer) {
        throw new NotFoundException('Customer not found');
      }

      const qr_code_token = generateCustomToken();

      // Market default va 2-operator raqamlarini snapshot sifatida olish
      const botMarket = await queryRunner.manager.findOne(UserEntity, {
        where: { id: marketId },
      });

      const newOrder = queryRunner.manager.create(OrderEntity, {
        customer_id: customer.id,
        user_id: marketId,
        operator: operator ? operator : currentUser.name,
        operator_phone: botMarket?.default_operator_phone || null,
        secondary_operator_phone: botMarket?.secondary_operator_phone || null,
        total_price,
        where_deliver: where_deliver || Where_deliver.CENTER,
        status: Order_status.CREATED,
        qr_code_token,
        comment,
        created_source: OrderCreatedSource.BOT,
      });
      await queryRunner.manager.save(newOrder);

      // ✅ Batch: Barcha productlarni bir so'rovda olish
      // MUHIM: faqat SHU marketning (user_id === marketId) o'chirilmagan
      // mahsulotlari qabul qilinadi (IDOR himoyasi).
      const productIds = order_item_info.map((item) => item.product_id);
      const existingProducts = await queryRunner.manager.find(ProductEntity, {
        where: { id: In(productIds), user_id: marketId, isDeleted: false },
      });

      // Mavjud productlar ro'yxatini yaratish
      const existingProductIds = new Set(existingProducts.map((p) => p.id));

      // Mavjud bo'lmagan productlarni tekshirish
      for (const productId of productIds) {
        if (!existingProductIds.has(productId)) {
          throw new NotFoundException(`Product not found: ${productId}`);
        }
      }

      // ✅ Batch: Barcha order itemlarni bir vaqtda yaratish va saqlash
      let product_quantity: number = 0;
      const orderItems = order_item_info.map((o_item) => {
        product_quantity += Number(o_item.quantity);
        return queryRunner.manager.create(OrderItemEntity, {
          productId: o_item.product_id,
          quantity: o_item.quantity,
          orderId: newOrder.id,
        });
      });

      // Batch save - bitta so'rovda
      await queryRunner.manager.save(orderItems);

      Object.assign(newOrder, {
        product_quantity,
      });

      await queryRunner.manager.save(newOrder);

      const order = await queryRunner.manager.findOne(OrderEntity, {
        where: { id: newOrder.id },
        relations: [
          'items',
          'items.product',
          'customer',
          'customer.district',
          'customer.district.region',
        ],
      });

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      // Buyurtma va itemlar saqlandi — tranzaksiyani shu yerda YOPAMIZ.
      // Telegram yuborish (tashqi HTTP) tranzaksiyadan TASHQARIDA bo'lishi shart:
      // aks holda advisory lock va DB ulanishi butun Telegram round-trip davomida
      // ushlanib qoladi (sekin/uzilishda lock va connection-pool contention).
      await queryRunner.commitTransaction();

      this.activityLog.log({
        entity_type: 'order',
        entity_id: order.id,
        action: 'created',
        new_value: {
          order_number: order.order_number,
          status: Order_status.NEW,
          total_price: order.total_price,
          source: 'telegram_bot',
        },
        description: `Buyurtma #${order.order_number} Telegram bot orqali yaratildi — ${order.total_price} so'm`,
        user,
        metadata: { source: OrderCreatedSource.BOT },
      });

      // Tranzaksiyadan TASHQARIDA (lock ushlamay): guruh-tasdiqlashga yo'naltirish.
      // Yagona helper — guruh bo'lsa CREATED+yuborish, aks holda/xatoda NEW
      // (CREATED da qotib qolmaslik). Xato buyurtmani bekor qilmaydi.
      try {
        await this.dispatchOrderForApproval(order.id);
      } catch (notifyErr) {
        // Guruhga yo'naltirishda kutilmagan xato — buyurtma CREATED da qotib
        // qolmasin, NEW ga o'tkazamiz (fallback).
        this.logger.log(
          `Bot buyurtma ${order.id} guruh-yo'naltirishda xato: ${(notifyErr as Error).message} — NEW ga o'tkazildi`,
          'OrderBot',
        );
        try {
          await this.dataSource.manager.update(
            OrderEntity,
            { id: order.id },
            { status: Order_status.NEW },
          );
        } catch {
          /* ignore */
        }
      }

      return successRes(order, 201, 'New order created');
    } catch (error) {
      this.logger.log(error);
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  async haveNewOrderMarkets(search?: string) {
    try {
      const allNewOrders = await this.orderRepo.find({
        where: { status: Order_status.NEW },
      });

      if (!allNewOrders.length) {
        return successRes([], 200, 'No new orders');
      }

      const uniqueMarketIds = Array.from(
        new Set(allNewOrders.map((order) => order.user_id)),
      );

      let query = this.userRepo
        .createQueryBuilder('user')
        .where('user.id IN (:...ids)', { ids: uniqueMarketIds })
        .andWhere('user.role = :role', { role: Roles.MARKET });

      if (search) {
        query = query.andWhere(
          '(user.name ILIKE :search OR user.phone_number ILIKE :search)',
          { search: `%${search}%` },
        );
      }

      const allUniqueMarkets = await query.getMany();

      const todaysOrdersInfos = await Promise.all(
        allUniqueMarkets.map(async (market) => {
          const marketsNewOrders = await this.orderRepo.find({
            where: { status: Order_status.NEW, user_id: market.id },
          });

          const orderTotalPrice = marketsNewOrders.reduce(
            (sum, order) => sum + order.total_price,
            0,
          );

          return {
            market,
            length: marketsNewOrders.length,
            orderTotalPrice,
          };
        }),
      );

      return successRes(todaysOrdersInfos, 200, 'Markets with new orders');
    } catch (error) {
      return catchError(error);
    }
  }

  async myNewOrders(
    user: JwtPayload,
    search?: string,
    page: number = 1,
    limit: number = 10,
  ) {
    try {
      // Sahifa hajmi cheklanadi — `limit` avval cheksiz edi (audit data-6).
      page = Math.max(1, Number(page) || 1);
      limit = Math.min(Math.max(1, Number(limit) || 10), 100);
      // Operator uchun market_id ni olish
      let effectiveUserId = user.id;
      if (user.role === Roles.OPERATOR) {
        const operatorUser = await this.userRepo.findOne({
          where: { id: user.id, role: Roles.OPERATOR },
        });
        if (!operatorUser?.market_id) {
          return successRes(
            { data: [], total: 0, page, limit, totalPages: 0 },
            200,
            'No orders',
          );
        }
        effectiveUserId = operatorUser.market_id;
      }

      const query = this.orderRepo
        .createQueryBuilder('order')
        .leftJoinAndSelect('order.customer', 'customer')
        .leftJoinAndSelect('order.items', 'items')
        .leftJoinAndSelect('items.product', 'product')
        .leftJoinAndSelect('order.market', 'market')
        .leftJoinAndSelect('order.district', 'orderDistrict')
        .leftJoinAndSelect('orderDistrict.region', 'orderRegion')
        .leftJoinAndSelect('customer.district', 'district')
        .leftJoinAndSelect('district.region', 'region.name')
        .where('order.status = :status', { status: Order_status.NEW })
        .andWhere('order.user_id = :userId', { userId: effectiveUserId });

      if (search) {
        query.andWhere(
          '(customer.name ILIKE :search OR customer.phone_number ILIKE :search OR CAST("order".order_number AS TEXT) ILIKE :search)',
          { search: `%${search}%` },
        );
      }

      const [orders, total] = await query
        .orderBy('order.created_at', 'DESC')
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount();

      return successRes(
        {
          data: orders,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        200,
        'My new orders',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  /**
   * Do'kon yoki operator qaysi do'kon doirasida ishlaydi.
   * MARKET → o'zi; OPERATOR → biriktirilgan do'koni; boshqalar → `null`
   * (cheklov yo'q). Do'konsiz operator hech narsani ko'rmasligi uchun
   * mavjud bo'lmagan id qaytariladi.
   */
  private async actorMarketScope(user?: JwtPayload): Promise<string | null> {
    if (!user) return null;
    if (user.role === Roles.MARKET) return user.id;
    if (user.role === Roles.OPERATOR) {
      const op = await this.userRepo.findOne({
        where: { id: user.id },
        select: ['id', 'market_id'],
      });
      return op?.market_id ?? '00000000-0000-0000-0000-000000000000';
    }
    return null;
  }

  async newOrdersByMarketId(
    id: string,
    search?: string,
    page: number = 1,
    limit: number = 10,
    user?: JwtPayload,
  ) {
    try {
      // ⚠️ Operator faqat O'Z do'konining yangi buyurtmalarini ko'radi.
      // Avval begona do'kon id'si bilan uning mijozlari va tariflari ochilardi
      // (audit security-6 / orders-6).
      const scope = await this.actorMarketScope(user);
      if (scope && scope !== id) {
        throw new ForbiddenException("Bu do'kon sizga tegishli emas");
      }
      // Sahifa hajmi cheklanadi — `limit` avval cheksiz edi.
      page = Math.max(1, Number(page) || 1);
      limit = Math.min(Math.max(1, Number(limit) || 10), 100);
      const market = await this.userRepo.findOne({ where: { id } });
      if (!market) {
        throw new NotFoundException('Market not found');
      }

      const query = this.orderRepo
        .createQueryBuilder('order')
        .leftJoinAndSelect('order.customer', 'customer')
        .leftJoinAndSelect('order.district', 'orderDistrict')
        .leftJoinAndSelect('orderDistrict.region', 'orderRegion')
        .leftJoinAndSelect('customer.district', 'district')
        .leftJoinAndSelect('district.region', 'region')
        .leftJoinAndSelect('order.items', 'items')
        .leftJoinAndSelect('items.product', 'product')
        .where('order.user_id = :id', { id })
        .andWhere('order.status = :status', { status: Order_status.NEW });

      if (search) {
        query.andWhere(
          '(customer.name ILIKE :search OR customer.phone_number ILIKE :search OR CAST("order".order_number AS TEXT) ILIKE :search)',
          { search: `%${search}%` },
        );
      }

      const [orders, total] = await query
        .orderBy('order.created_at', 'DESC')
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount();

      return successRes(
        {
          data: orders,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
          market_tariff_home: market.tariff_home,
          market_tariff_center: market.tariff_center,
        },
        200,
        `${market.name}'s new Orders`,
      );
    } catch (error) {
      return catchError(error);
    }
  }

  async findOne(id: string, user?: JwtPayload) {
    try {
      const newOrder = await this.orderRepo.findOne({
        where: { id },
        relations: [
          'items',
          'items.product',
          'market',
          'customer',
          'post',
          'post.courier',
          'district',
          // Almashtirish: eski (almashtirilayotgan) buyurtma to'liq ma'lumoti
          'replacementOf',
          'replacementOf.items',
          'replacementOf.items.product',
          'replacementOf.customer',
        ],
      });

      if (!newOrder) {
        throw new NotFoundException('Order not found');
      }

      // Kurier faqat o'ziga biriktirilgan buyurtma detalini ko'ra oladi.
      // Admin/registrator uchun cheklov yo'q.
      if (
        user?.role === Roles.COURIER &&
        newOrder.post?.courier_id !== user.id
      ) {
        throw new ForbiddenException('Bu buyurtma sizga tegishli emas');
      }
      // ⚠️ Do'kon va operator faqat O'Z do'konining buyurtmasini ochadi.
      // Avval begona buyurtma id'si bilan mijoz, mahsulotlar va (do'kon
      // uchun) boshqa do'konning tarifi ham ko'rinardi (audit security-6).
      const marketScope = await this.actorMarketScope(user);
      if (marketScope && newOrder.user_id !== marketScope) {
        throw new ForbiddenException('Bu buyurtma sizga tegishli emas');
      }

      // Kurier tariflarini hisoblash
      let max_courier_tariff_home = 0;
      let max_courier_tariff_center = 0;
      let assigned_courier_tariff_home = 0;
      let assigned_courier_tariff_center = 0;

      // Viloyatni aniqlash: post orqali yoki district.assigned_region orqali
      let regionId: string | null = null;
      if (newOrder.post_id) {
        const post = await this.postRepo.findOne({
          where: { id: newOrder.post_id },
        });
        regionId = post?.region_id ?? null;
        // Aniq kurier tayinlangan bo'lsa, shu kurierning tarifini qaytarish
        if (post?.courier_id) {
          const courier = await this.userRepo.findOne({
            where: { id: post.courier_id },
          });
          if (courier) {
            assigned_courier_tariff_home = courier.tariff_home ?? 0;
            assigned_courier_tariff_center = courier.tariff_center ?? 0;
          }
        }
      }
      // Agar post orqali viloyat topilmasa, district.assigned_region dan olish
      if (!regionId && newOrder.district) {
        regionId = newOrder.district.assigned_region ?? null;
      }
      // Viloyatdagi kurierlarning eng yuqori tariflarini hisoblash
      if (regionId) {
        const couriersInRegion = await this.userRepo.find({
          where: { region_id: regionId, role: Roles.COURIER },
        });
        max_courier_tariff_home = Math.max(
          ...couriersInRegion.map((c) => c.tariff_home ?? 0),
          0,
        );
        max_courier_tariff_center = Math.max(
          ...couriersInRegion.map((c) => c.tariff_center ?? 0),
          0,
        );
      }

      // Tariflar maxfiy — rolga qarab tozalanadi (UI'da yashirish yetarli emas,
      // tarmoq javobida ham bo'lmasin):
      //  - market_tariff  → admin/superadmin/market ko'radi
      //  - courier_tariff (va kurier tarif yordamchi maydonlari) →
      //    admin/superadmin/courier ko'radi
      const role = user?.role;
      const isAdminLike = role === Roles.ADMIN || role === Roles.SUPERADMIN;
      const canSeeMarketTariff = isAdminLike || role === Roles.MARKET;
      const canSeeCourierTariff = isAdminLike || role === Roles.COURIER;

      const payload: Record<string, any> = {
        ...newOrder,
        max_courier_tariff_home,
        max_courier_tariff_center,
        assigned_courier_tariff_home,
        assigned_courier_tariff_center,
        /**
         * Bekor qaytarish bosqichi — HOSILA maydon (DB'da status emas).
         *
         * Kuryer, markaz xodimi va market bitta ma'noni ko'rishi uchun
         * SERVER hisoblaydi: `cancelled (sent)` statusi ikki ma'noli
         * (kuryerda / markazda) va har ekran uni o'zi hisoblab yursa
         * muqarrar drift beradi. Yagona manba:
         * `src/common/utils/cancel-return.util.ts`.
         */
        return_stage: cancelReturnStage(newOrder),
      };

      if (!canSeeMarketTariff) {
        delete payload.market_tariff;
      }
      if (!canSeeCourierTariff) {
        delete payload.courier_tariff;
        delete payload.max_courier_tariff_home;
        delete payload.max_courier_tariff_center;
        delete payload.assigned_courier_tariff_home;
        delete payload.assigned_courier_tariff_center;
      }

      /**
       * ⚠️ MARKET SEKRETLARI OLIB TASHLANADI.
       *
       * `market` munosabati butun `users` qatorini olib keladi — parol
       * hash'i va `market_tg_token` bilan birga. Buyurtma detali esa
       * kuryerga, operatorga va registratorga ochiq. `market_tg_token`
       * bilan order-botga kirib o'sha marketga YANGI OPERATOR qo'shish
       * mumkin, ya'ni bu shunchaki ma'lumot oqishi emas.
       */
      if (payload.market) {
        const { password, market_tg_token, ...safeMarket } = payload.market;
        payload.market = safeMarket;
      }

      // Almashtirish: agar bu ESKI (qaytarilayotgan) buyurtma bo'lsa — uni qaysi
      // YANGI buyurtma almashtirayotganini topib biriktiramiz (detalda havola).
      if (newOrder.is_replacement_return) {
        const replacedBy = await this.orderRepo.findOne({
          where: { replacement_of_order_id: id },
          relations: ['customer', 'items', 'items.product'],
        });
        payload.replaced_by_order = replacedBy || null;
      }

      return successRes(payload, 200, 'Order by id');
    } catch (error) {
      return catchError(error);
    }
  }

  async findByQrCode(token: string, user?: JwtPayload) {
    try {
      // ⚠️ QR token NOYOB EMAS (audit data-4) — barcha nomzodlar olinadi va
      // chaqiruvchiga mosi tanlanadi (`pickQrCandidate`).
      const candidates = await this.orderRepo.find({
        where: { qr_code_token: normalizeQrToken(token) },
        relations: [
          'customer',
          'district',
          'district.region',
          'customer.district',
          'items',
          'items.product',
        ],
        order: { created_at: 'DESC' },
        take: QR_CANDIDATE_LIMIT,
      });
      // Do'kon/operator faqat O'Z buyurtmasini ko'radi (audit security-7).
      let scoped = candidates;
      if (user?.role === Roles.MARKET || user?.role === Roles.OPERATOR) {
        let marketId = user.id;
        if (user.role === Roles.OPERATOR) {
          const op = await this.userRepo.findOne({
            where: { id: user.id },
            select: ['id', 'market_id'],
          });
          marketId = op?.market_id ?? '';
        }
        scoped = candidates.filter((o) => o.user_id === marketId);
      }
      // Hali jarayondagi buyurtma yopilgan/to'langanidan ustun; yopilganlar
      // orasida tanlov bo'lsa — eng yangisi.
      const order = pickQrCandidate(
        scoped,
        (o) =>
          o.status === Order_status.CLOSED || o.status === Order_status.PAID
            ? 1
            : 0,
        { tieAllowedFromRank: 1 },
      );
      if (!order) {
        throw new NotFoundException('Order not found');
      }
      // Tariflar maxfiy — `findOne` dagi bilan bir xil qoida.
      const role = user?.role;
      const isAdminLike = role === Roles.ADMIN || role === Roles.SUPERADMIN;
      const payload: Record<string, unknown> = { ...order };
      if (!(isAdminLike || role === Roles.MARKET)) delete payload.market_tariff;
      if (!(isAdminLike || role === Roles.COURIER)) {
        delete payload.courier_tariff;
      }
      return successRes(payload, 200, 'Order by QR code');
    } catch (error) {
      return catchError(error);
    }
  }

  async updateOrder(
    id: string,
    updateOrderDto: UpdateOrderDto,
    user?: JwtPayload,
  ): Promise<object> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const editingOrder = await queryRunner.manager.findOne(OrderEntity, {
        where: { id },
      });
      if (!editingOrder) {
        throw new NotFoundException('Order not found');
      }

      // === ELCHI: posilka Elchi'da — u saqlagan maydonlar bu yerda o'zgarmaydi (B7) ===
      //
      // Ilgari tahrir jim o'tardi (yoki umumiy inglizcha xato) va o'zgarish
      // Elchi'ga bormasdi: kuryer eski telefonga qo'ng'iroq qilib, eski
      // narxni yig'ardi. Tariflar — Rizo'ning ichki hisobi, ular ochiq.
      if (isElchiControlled(editingOrder)) {
        const touched = elchiHeldFieldsTouched(
          editingOrder as unknown as Record<string, unknown>,
          updateOrderDto as unknown as Record<string, unknown>,
        );
        if (touched.length) {
          throw new ConflictException(
            elchiEditLockedMessage(editingOrder.order_number, touched),
          );
        }
      }

      // Tahrirdan OLDINGI holat — tracking/audit logda "eski → yangi" ko'rsatish uchun.
      const beforeEdit = {
        where_deliver: editingOrder.where_deliver,
        total_price: editingOrder.total_price,
        comment: editingOrder.comment,
        address: editingOrder.address,
        district_id: editingOrder.district_id,
        market_tariff: editingOrder.market_tariff,
        courier_tariff: editingOrder.courier_tariff,
      };

      // === MARKETPLACE: kelishilgan tarifni himoyalash (bloker B8) ===
      //
      // ⚠️ `market_tariff` qo'lda o'zgartirilsa hech qayerda xato chiqmaydi:
      // `sellOrder` uni ustun ko'radi, marketplace esa hodisada o'sha
      // raqamni ko'radi va o'z daftariga yozadi. Ikki daftar MOS keladi-yu,
      // ikkalasi ham SHARTNOMADAN chetlashgan bo'ladi.
      assertMarketplaceTariffNotOverridden(editingOrder, updateOrderDto);

      // Yetkazish turi o'zgarsa — BLOKLAMAYMIZ (mijoz «uyga olib keling»
      // deyishi normal), lekin tarifni AMALDAGI shartnomadan qayta
      // muzlatamiz va marketplace'ga `parcel.fee_changed` yuboramiz.
      // Aks holda ular eski tarif bo'yicha hisoblab yuradi.
      const feeBasisChange = detectFeeBasisChange(editingOrder, updateOrderDto);
      if (feeBasisChange.changed) {
        await this.marketplaceSync.applyFeeBasisChange(queryRunner.manager, {
          order: editingOrder,
          new_where_deliver: feeBasisChange.to,
          actor: { type: user?.role ?? 'system' },
        });
      }

      // Market uchun qo'shimcha tekshiruvlar
      if (user?.role === Roles.MARKET) {
        // Faqat o'z buyurtmasini tahrirlash
        if (editingOrder.user_id !== user.id) {
          throw new BadRequestException('Bu buyurtma sizga tegishli emas');
        }
        // Market faqat NEW statusdagi buyurtmalarni tahrirlashi mumkin
        if (editingOrder.status !== Order_status.NEW) {
          throw new BadRequestException(
            'Faqat yangi buyurtmalarni tahrirlash mumkin',
          );
        }
        // add_order ruxsatini tekshirish
        const market = await queryRunner.manager.findOne(UserEntity, {
          where: { id: user.id },
        });
        if (!market?.add_order) {
          throw new BadRequestException(
            'Sizga buyurtma tahrirlash ruxsati berilmagan',
          );
        }
      }

      // Operator uchun qo'shimcha tekshiruvlar
      if (user?.role === Roles.OPERATOR) {
        const operatorUser = await queryRunner.manager.findOne(UserEntity, {
          where: { id: user.id, role: Roles.OPERATOR },
        });
        if (!operatorUser?.market_id) {
          throw new BadRequestException('Operator marketga biriktirilmagan');
        }
        // Faqat o'z marketining buyurtmasini tahrirlash
        if (editingOrder.user_id !== operatorUser.market_id) {
          throw new BadRequestException(
            'Bu buyurtma sizning marketingizga tegishli emas',
          );
        }
        // Operator faqat NEW statusdagi buyurtmalarni tahrirlashi mumkin
        if (editingOrder.status !== Order_status.NEW) {
          throw new BadRequestException(
            'Faqat yangi buyurtmalarni tahrirlash mumkin',
          );
        }
        // add_order ruxsatini tekshirish
        const market = await queryRunner.manager.findOne(UserEntity, {
          where: { id: operatorUser.market_id },
        });
        if (!market?.add_order) {
          throw new BadRequestException(
            'Marketga buyurtma tahrirlash ruxsati berilmagan',
          );
        }
      }

      if (
        editingOrder.status === Order_status.NEW ||
        editingOrder.status === Order_status.RECEIVED
      ) {
        let product_quantity = 0;

        // 🟡 1. Update order items (agar kelsa)
        if (
          updateOrderDto.order_item_info &&
          updateOrderDto.order_item_info.length > 0
        ) {
          await queryRunner.manager.delete(OrderItemEntity, {
            orderId: editingOrder.id,
          });

          for (const o_item of updateOrderDto.order_item_info) {
            // Faqat SHU buyurtma marketining (editingOrder.user_id)
            // o'chirilmagan mahsuloti qabul qilinadi (IDOR himoyasi).
            const isExistProduct = await queryRunner.manager.findOne(
              ProductEntity,
              {
                where: {
                  id: o_item.product_id,
                  user_id: editingOrder.user_id,
                  isDeleted: false,
                },
              },
            );
            if (!isExistProduct) {
              throw new NotFoundException(
                `Product not found: ${o_item.product_id}`,
              );
            }

            const newOrderItem = queryRunner.manager.create(OrderItemEntity, {
              productId: o_item.product_id,
              quantity: o_item.quantity,
              orderId: editingOrder.id,
            });
            await queryRunner.manager.save(newOrderItem);
            product_quantity += o_item.quantity;
          }

          editingOrder.product_quantity = product_quantity;
        }

        // 🟡 2. Update basic fields
        if (
          updateOrderDto.where_deliver !== undefined &&
          updateOrderDto.where_deliver !== editingOrder.where_deliver
        ) {
          editingOrder.where_deliver = updateOrderDto.where_deliver;
          // Yetkazib berish joyi o'zgarganda eski custom tariflarni tozalash
          if (updateOrderDto.market_tariff === undefined) {
            editingOrder.market_tariff = null;
          }
          if (updateOrderDto.courier_tariff === undefined) {
            editingOrder.courier_tariff = null;
          }
        }
        if (updateOrderDto.total_price !== undefined) {
          editingOrder.total_price = updateOrderDto.total_price;
        }
        if (updateOrderDto.comment !== undefined) {
          editingOrder.comment = updateOrderDto.comment;
        }
        if (updateOrderDto.address !== undefined) {
          editingOrder.address = updateOrderDto.address;
        }

        // 🟡 2.5. Mijoz ma'lumotlarini yangilash
        if (updateOrderDto.client_name || updateOrderDto.client_phone_number) {
          const customer = await queryRunner.manager.findOne(UserEntity, {
            where: { id: editingOrder.customer_id, role: Roles.CUSTOMER },
          });
          if (customer) {
            if (updateOrderDto.client_name) {
              customer.name = updateOrderDto.client_name;
            }
            if (updateOrderDto.client_phone_number) {
              customer.phone_number = updateOrderDto.client_phone_number;
            }
            await queryRunner.manager.save(customer);
          }
        }

        // 🟡 2.6. District o'zgarganda pochtani ham yangilash
        if (
          updateOrderDto.district_id &&
          updateOrderDto.district_id !== editingOrder.district_id
        ) {
          const newDistrict = await queryRunner.manager.findOne(
            DistrictEntity,
            {
              where: { id: updateOrderDto.district_id },
            },
          );
          if (!newDistrict) {
            throw new NotFoundException('District not found');
          }
          editingOrder.district_id = updateOrderDto.district_id;

          // RECEIVED buyurtma uchun: viloyat o'zgarganda pochtani ham yangilash
          if (
            editingOrder.status === Order_status.RECEIVED &&
            editingOrder.post_id
          ) {
            const oldPost = await queryRunner.manager.findOne(PostEntity, {
              where: { id: editingOrder.post_id },
            });

            if (oldPost && oldPost.region_id !== newDistrict.assigned_region) {
              // Yangi viloyat uchun NEW post topish yoki yaratish
              let newPost = await queryRunner.manager.findOne(PostEntity, {
                where: {
                  region_id: newDistrict.assigned_region,
                  status: Post_status.NEW,
                },
              });
              if (!newPost) {
                newPost = queryRunner.manager.create(PostEntity, {
                  region_id: newDistrict.assigned_region,
                  qr_code_token: generateCustomToken(),
                  post_total_price: 0,
                  order_quantity: 0,
                  status: Post_status.NEW,
                });
                await queryRunner.manager.save(newPost);
              }

              // Eski post statistikasini kamaytirish
              oldPost.post_total_price =
                Number(oldPost.post_total_price ?? 0) -
                Number(editingOrder.total_price ?? 0);
              oldPost.order_quantity = Math.max(
                Number(oldPost.order_quantity ?? 0) - 1,
                0,
              );
              await queryRunner.manager.save(oldPost);

              // Yangi post statistikasini oshirish
              newPost.post_total_price =
                Number(newPost.post_total_price ?? 0) +
                Number(editingOrder.total_price ?? 0);
              newPost.order_quantity = Number(newPost.order_quantity ?? 0) + 1;
              await queryRunner.manager.save(newPost);

              // Buyurtmaga yangi post tayinlash
              editingOrder.post_id = newPost.id;
            }
          }
        }

        // 🟡 3. Yetkazib berish tariflarini o'zgartirish (admin/superadmin/registrator)
        if (
          user?.role === Roles.ADMIN ||
          user?.role === Roles.SUPERADMIN ||
          user?.role === Roles.REGISTRATOR
        ) {
          if (
            updateOrderDto.market_tariff !== undefined ||
            updateOrderDto.courier_tariff !== undefined
          ) {
            // Market standart tarifini olish
            const market = await queryRunner.manager.findOne(UserEntity, {
              where: { id: editingOrder.user_id },
            });
            const whereDeliver =
              updateOrderDto.where_deliver ?? editingOrder.where_deliver;
            const marketStandardTariff =
              whereDeliver === Where_deliver.CENTER
                ? (market?.tariff_center ?? 0)
                : (market?.tariff_home ?? 0);

            const effectiveMarket =
              updateOrderDto.market_tariff ?? editingOrder.market_tariff;
            const effectiveCourier =
              updateOrderDto.courier_tariff ?? editingOrder.courier_tariff;

            // Pochta tarifi market standart tarifidan kam bo'lmasligi kerak
            if (
              effectiveMarket != null &&
              effectiveMarket < marketStandardTariff
            ) {
              throw new BadRequestException(
                `Pochta tarifi standart tarifdan (${marketStandardTariff.toLocaleString()} so'm) kam bo'lishi mumkin emas`,
              );
            }

            // Kurier tarifi: NEW/RECEIVED da viloyatdagi kurierlarning eng yuqori tarifidan tekshirish
            if (effectiveCourier != null) {
              // Viloyatni aniqlash: post orqali yoki district.assigned_region orqali
              let regionId: string | null = null;
              if (editingOrder.post_id) {
                const post = await queryRunner.manager.findOne(PostEntity, {
                  where: { id: editingOrder.post_id },
                });
                regionId = post?.region_id ?? null;
              }
              if (!regionId && editingOrder.district_id) {
                const district = await queryRunner.manager.findOne(
                  DistrictEntity,
                  {
                    where: { id: editingOrder.district_id },
                  },
                );
                regionId = district?.assigned_region ?? null;
              }
              if (regionId) {
                const couriersInRegion = await queryRunner.manager.find(
                  UserEntity,
                  {
                    where: { region_id: regionId, role: Roles.COURIER },
                  },
                );
                const maxCourierTariff = Math.max(
                  ...couriersInRegion.map((c) =>
                    whereDeliver === Where_deliver.CENTER
                      ? (c.tariff_center ?? 0)
                      : (c.tariff_home ?? 0),
                  ),
                  0,
                );
                if (effectiveCourier < maxCourierTariff) {
                  throw new BadRequestException(
                    `Kurier tarifi shu viloyatdagi kurierlarning tarifidan (${maxCourierTariff.toLocaleString()} so'm) kam bo'lishi mumkin emas`,
                  );
                }
              }
            }

            if (
              effectiveMarket != null &&
              effectiveCourier != null &&
              effectiveMarket < effectiveCourier
            ) {
              throw new BadRequestException(
                "Pochta tarifi kurier tarifidan kam bo'lishi mumkin emas",
              );
            }
          }
          if (updateOrderDto.market_tariff !== undefined) {
            editingOrder.market_tariff = updateOrderDto.market_tariff;
          }
          if (updateOrderDto.courier_tariff !== undefined) {
            editingOrder.courier_tariff = updateOrderDto.courier_tariff;
          }
        }

        await queryRunner.manager.save(editingOrder);

        await queryRunner.commitTransaction();
        // Tracking/audit uchun "eski → yangi" diff: faqat haqiqatan o'zgargan maydonlar.
        const afterEdit = {
          where_deliver: editingOrder.where_deliver,
          total_price: editingOrder.total_price,
          comment: editingOrder.comment,
          address: editingOrder.address,
          district_id: editingOrder.district_id,
          market_tariff: editingOrder.market_tariff,
          courier_tariff: editingOrder.courier_tariff,
        };
        const oldChanged: Record<string, any> = {};
        const newChanged: Record<string, any> = {
          order_number: editingOrder.order_number,
        };
        for (const key of Object.keys(afterEdit)) {
          if (
            JSON.stringify((beforeEdit as any)[key]) !==
            JSON.stringify((afterEdit as any)[key])
          ) {
            oldChanged[key] = (beforeEdit as any)[key];
            newChanged[key] = (afterEdit as any)[key];
          }
        }
        // Mahsulotlar o'zgartirilgan bo'lsa — alohida belgilaymiz.
        if (updateOrderDto.order_item_info !== undefined) {
          newChanged.items_changed = true;
        }
        this.activityLog.log({
          entity_type: 'order',
          entity_id: id,
          action: 'updated',
          old_value: oldChanged,
          new_value: newChanged,
          description: `Buyurtma #${editingOrder.order_number} tahrirlandi`,
          user,
        });
        return successRes(editingOrder, 200, 'Order updated');
      } else if (
        (user?.role === Roles.ADMIN ||
          user?.role === Roles.SUPERADMIN ||
          user?.role === Roles.REGISTRATOR) &&
        (updateOrderDto.market_tariff !== undefined ||
          updateOrderDto.courier_tariff !== undefined)
      ) {
        // ON_THE_ROAD, WAITING statuslarda ham tarifni o'zgartirish mumkin
        const market = await queryRunner.manager.findOne(UserEntity, {
          where: { id: editingOrder.user_id },
        });
        const whereDeliver = editingOrder.where_deliver;
        const marketStandardTariff =
          whereDeliver === Where_deliver.CENTER
            ? (market?.tariff_center ?? 0)
            : (market?.tariff_home ?? 0);

        if (updateOrderDto.market_tariff !== undefined) {
          if (updateOrderDto.market_tariff < marketStandardTariff) {
            throw new BadRequestException(
              `Pochta tarifi standart tarifdan (${marketStandardTariff.toLocaleString()} so'm) kam bo'lishi mumkin emas`,
            );
          }
          editingOrder.market_tariff = updateOrderDto.market_tariff;
        }
        if (updateOrderDto.courier_tariff !== undefined) {
          // Yo'lda bo'lsa — aniq kurierning tarifidan tekshirish
          if (editingOrder.post_id) {
            const post = await queryRunner.manager.findOne(PostEntity, {
              where: { id: editingOrder.post_id },
            });
            if (
              post?.courier_id &&
              editingOrder.status === Order_status.ON_THE_ROAD
            ) {
              // Aniq kurier tayinlangan — shu kurierning tarifidan tekshirish
              const courier = await queryRunner.manager.findOne(UserEntity, {
                where: { id: post.courier_id },
              });
              if (courier) {
                const courierTariff =
                  whereDeliver === Where_deliver.CENTER
                    ? (courier.tariff_center ?? 0)
                    : (courier.tariff_home ?? 0);
                if (updateOrderDto.courier_tariff < courierTariff) {
                  throw new BadRequestException(
                    `Kurier tarifi tayinlangan kurier tarifidan (${courierTariff.toLocaleString()} so'm) kam bo'lishi mumkin emas`,
                  );
                }
              }
            } else if (post?.region_id) {
              // Yangi yoki qabul qilingan — viloyatdagi kurierlarning eng yuqori tarifidan tekshirish
              const couriersInRegion = await queryRunner.manager.find(
                UserEntity,
                {
                  where: { region_id: post.region_id, role: Roles.COURIER },
                },
              );
              const maxCourierTariff = Math.max(
                ...couriersInRegion.map((c) =>
                  whereDeliver === Where_deliver.CENTER
                    ? (c.tariff_center ?? 0)
                    : (c.tariff_home ?? 0),
                ),
                0,
              );
              if (updateOrderDto.courier_tariff < maxCourierTariff) {
                throw new BadRequestException(
                  `Kurier tarifi shu viloyatdagi kurierlarning tarifidan (${maxCourierTariff.toLocaleString()} so'm) kam bo'lishi mumkin emas`,
                );
              }
            }
          }
          editingOrder.courier_tariff = updateOrderDto.courier_tariff;
        }
        // Pochta tarifi kurier tarifidan kam bo'lmasligi kerak
        const finalMarket = editingOrder.market_tariff;
        const finalCourier = editingOrder.courier_tariff;
        if (
          finalMarket != null &&
          finalCourier != null &&
          finalMarket < finalCourier
        ) {
          throw new BadRequestException(
            "Pochta tarifi kurier tarifidan kam bo'lishi mumkin emas",
          );
        }

        await queryRunner.manager.save(editingOrder);

        await queryRunner.commitTransaction();
        this.activityLog.log({
          entity_type: 'order',
          entity_id: id,
          action: 'updated',
          new_value: {
            order_number: editingOrder.order_number,
            market_tariff: editingOrder.market_tariff,
            courier_tariff: editingOrder.courier_tariff,
          },
          description: `Buyurtma #${editingOrder.order_number} tarifi yangilandi`,
          user,
        });
        return successRes(editingOrder, 200, 'Order tariff updated');
      } else {
        throw new BadRequestException('You can not edit this order');
      }
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  async receiveNewOrders(
    ordersArray: OrdersArrayDto,
    search?: string,
    user?: JwtPayload,
  ): Promise<object> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const { order_ids } = ordersArray;

      /**
       * ⚠️ OMMAVIY QABUL NAVBAT BILAN (2026-12-03 audit, orders-9).
       *
       * Avval NEW buyurtmalar va hududning NEW pochtasi qulfsiz o'qilib,
       * keyin hisoblagichlar "o'qi-o'zgartir-yoz" qilinardi. Tugma ikki marta
       * bosilsa yoki ikki registrator bir vaqtda qabul qilsa, ikkalasi ham
       * NEW tekshiruvidan o'tib, bo'sh "arvoh" pochta yaratar yoki
       * hisoblagichlarni ikki marta qo'shardi. Endi: (1) ommaviy qabul
       * tranzaksiya qulfi bilan ketma-ket, (2) tanlangan buyurtma qatorlari
       * qulflanadi — ikkinchi so'rov ularni endi NEW emas deb ko'radi.
       */
      await queryRunner.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        'receive_new_orders',
      ]);
      if (order_ids?.length) {
        await queryRunner.query(
          'SELECT id FROM "order" WHERE id = ANY($1::uuid[]) FOR UPDATE',
          [order_ids],
        );
      }

      // this.logger.log(`receiveNewOrders: ${order_ids}`, 'Order service');

      // 1️⃣ Faqat NEW statusdagi orderlarni olish uchun
      const qb = queryRunner.manager
        .createQueryBuilder(OrderEntity, 'order')
        .leftJoinAndSelect('order.customer', 'customer')
        .where('order.id IN (:...ids)', { ids: order_ids })
        .andWhere('order.status = :status', { status: Order_status.NEW });

      if (search) {
        qb.andWhere(
          '(customer.name ILIKE :search OR customer.phone_number ILIKE :search OR CAST("order".order_number AS TEXT) ILIKE :search)',
          { search: `%${search}%` },
        );
      }

      const newOrders = await qb.getMany();

      if (newOrders.length === 0) {
        throw new NotFoundException('No orders found!');
      }

      if (order_ids.length !== newOrders.length) {
        throw new BadRequestException(
          'Some orders are not found or not in NEW status',
        );
      }

      // 2️⃣ Kerakli customers, districts va posts
      const customerIds = newOrders.map((o) => o.customer_id);
      const customers = await queryRunner.manager.find(UserEntity, {
        where: { id: In(customerIds), role: Roles.CUSTOMER },
      });
      const customerMap = new Map(customers.map((c) => [c.id, c]));

      // Order dan yoki customer dan district_id olish (order ustunlik qiladi)
      const districtIds = newOrders
        .map((o) => {
          const customer = customerMap.get(o.customer_id);
          return o.district_id || customer?.district_id;
        })
        .filter(Boolean);

      const districts = await queryRunner.manager.find(DistrictEntity, {
        where: { id: In(districtIds) },
      });
      const districtMap = new Map(districts.map((d) => [d.id, d]));

      const regionIds = districts.map((d) => d.assigned_region);
      const existingPosts = await queryRunner.manager.find(PostEntity, {
        where: { region_id: In(regionIds), status: Post_status.NEW },
      });
      const postMap = new Map(existingPosts.map((p) => [p.region_id, p]));

      const newPosts: PostEntity[] = [];
      const postsToUpdate: PostEntity[] = [];

      // 3️⃣ Ordersni postlarga bog'lash
      for (const order of newOrders) {
        const customer = customerMap.get(order.customer_id);
        if (!customer)
          throw new NotFoundException(
            `Customer not found for order ${order.id}`,
          );

        // Order dan yoki customer dan district_id olish (order ustunlik qiladi)
        const orderDistrictId = order.district_id || customer.district_id;
        const district = districtMap.get(orderDistrictId);
        if (!district)
          throw new NotFoundException(
            `District not found for order ${order.id}`,
          );

        let post = postMap.get(district.assigned_region);

        // Yangi post yaratish kerak bo‘lsa
        if (!post) {
          post = queryRunner.manager.create(PostEntity, {
            region_id: district.assigned_region,
            qr_code_token: generateCustomToken(),
            post_total_price: 0,
            order_quantity: 0,
            status: Post_status.NEW,
          });
          await queryRunner.manager.save(post);
          newPosts.push(post);
          postMap.set(district.assigned_region, post);
        }

        // Orderni shu postga bog‘lash
        order.status = Order_status.RECEIVED;
        order.post_id = post.id;
        // this.logger.log(
        //   `order status updated: ${order.status}`,
        //   'Order service',
        // );

        // Statistikalarni vaqtincha yangilash
        post.post_total_price =
          Number(post.post_total_price ?? 0) + Number(order.total_price ?? 0);
        post.order_quantity = Number(post.order_quantity ?? 0) + 1;

        // Agar bu post oldindan mavjud bo‘lsa → keyinroq saqlash uchun update ro‘yxatiga qo‘shamiz
        if (!newPosts.includes(post) && !postsToUpdate.includes(post)) {
          postsToUpdate.push(post);
        }
      }

      // 4️⃣ Avval yangi postlarni saqlash → id generatsiya bo‘ladi
      if (newPosts.length > 0) {
        await queryRunner.manager.save(PostEntity, newPosts);
      }

      // 5️⃣ Ordersni saqlash
      await queryRunner.manager.save(OrderEntity, newOrders);

      // 6️⃣ Mavjud postlarni yangilash
      if (postsToUpdate.length > 0) {
        await queryRunner.manager.save(PostEntity, postsToUpdate);
      }

      await queryRunner.commitTransaction();

      // Har bir buyurtma uchun NEW -> RECEIVED o'tishini loglaymiz, shunda
      // buyurtma tarixida pochtaga biriktirilgani ko'rinadi (avval umuman loglanmasdi).
      for (const o of newOrders) {
        this.activityLog.log({
          entity_type: 'order',
          entity_id: o.id,
          action: 'status_change',
          old_value: { status: Order_status.NEW },
          new_value: {
            order_number: o.order_number,
            status: Order_status.RECEIVED,
            post_id: o.post_id,
          },
          description: `Buyurtma #${o.order_number} qabul qilindi (pochtaga biriktirildi)`,
          user,
          metadata: { source: 'bulk_receive' },
        });
      }

      await Promise.all(
        newOrders.map((o) => this.orderBotService.syncStatusButton(o.id)),
      );
      return successRes({}, 200, 'Orders received');
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  async receiveWithScaner(id: string, orderDto: OrderDto, user: JwtPayload) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      if (!orderDto.marketId) {
        throw new BadRequestException('Market id is required');
      }
      // Caps Lock yoki RU layout muammosini bartaraf qilamiz
      const normalizedToken = normalizeQrToken(id);
      const order = await queryRunner.manager.findOne(OrderEntity, {
        where: {
          qr_code_token: normalizedToken,
          status: In([Order_status.NEW, Order_status.CANCELLED_SENT]),
          user_id: orderDto.marketId,
        },
        // ⚠️ Qatorni QULFLAYMIZ. Avval lock yo'q edi: ikki registrator ayni
        // posilkani bir vaqtda skanerlasa ikkisi ham status filtridan o'tib,
        // keyin to'liq-entity `save()` bir-birining yozuvini bosib ketardi.
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) {
        throw new NotFoundException('Order not in correct status');
      }
      if (order.status === Order_status.CANCELLED_SENT) {
        // ⚠️ BU ENDPOINT POCHTADAN MUSTAQIL "ORQA ESHIK": filtri faqat
        // qr_code_token + status + market. Avval u bekor qilingan posilkani
        // BIR URISHDA `CLOSED` qilardi — ya'ni market ruxsati darvozasi
        // faqat `receiveCanceledPost` ga qo'yilsa, bu yo'l uni butunlay
        // chetlab o'tardi. Shuning uchun skaner ham IKKI BOSQICHLI.
        //
        // Elchi/LDG qaytarishlari (`canceled_post_id` ATAYLAB null, pochta
        // oqimiga kirmaydi) YAGONA shu yo'ldan o'tadi — shuning uchun
        // 1-bosqich ular uchun ham shu yerda ishlashi SHART.
        if (order.center_received_at == null) {
          const centerReceivedAt = Date.now();
          // Nishonli `update` — to'liq-entity `save()` EMAS: qolgan ustunlarni
          // (masalan parallel yozilgan extra_cost) bosib ketmaydi.
          await queryRunner.manager.update(
            OrderEntity,
            { id: order.id, status: Order_status.CANCELLED_SENT },
            {
              center_received_at: centerReceivedAt,
              center_received_by: user?.id ?? null,
            },
          );

          await queryRunner.commitTransaction();

          this.activityLog.log({
            entity_type: 'order',
            entity_id: order.id,
            action: 'center_received',
            old_value: { center_received_at: null },
            new_value: {
              order_number: order.order_number,
              status: Order_status.CANCELLED_SENT,
              center_received_at: centerReceivedAt,
              return_stage: CancelReturnStage.AT_CENTER,
            },
            description: `Buyurtma #${order.order_number} QR skaner orqali markazga qabul qilindi — market ruxsati kutilmoqda`,
            user,
            metadata: { source: 'scanner' },
          });

          return successRes(
            { return_stage: CancelReturnStage.AT_CENTER },
            200,
            'Markazga qabul qilindi — market ruxsati kutilmoqda',
          );
        }

        // 2-bosqich (marketga topshirish) ATAYLAB bu yerda bajarilmaydi:
        // u market ruxsat sessiyasini, partiya atomikligini va dalil
        // ustunlarini talab qiladi — hammasi `market-handover` modulida.
        // Bitta skaner urishi bilan yopib yuborish aynan tuzatilayotgan
        // nuqson edi.
        throw new BadRequestException(
          `Buyurtma #${order.order_number} allaqachon markazda. Marketga topshirish uchun «Market kutilmoqda» bo'limida market ruxsatini (QR yoki PIN) oling.`,
        );
      }
      const customer = await queryRunner.manager.findOne(UserEntity, {
        where: { id: order.customer_id, role: Roles.CUSTOMER },
        relations: ['district'],
      });

      if (!customer) {
        throw new NotFoundException('Customer not found');
      }

      // Order ning o'z district_id sini ishlatish (fallback: customer.district)
      const orderDistrict = order.district_id
        ? await queryRunner.manager.findOne(DistrictEntity, {
            where: { id: order.district_id },
          })
        : customer.district;

      if (!orderDistrict) {
        throw new NotFoundException('District not found for this order');
      }

      let newPost = await queryRunner.manager.findOne(PostEntity, {
        where: {
          region_id: orderDistrict.assigned_region,
          status: Post_status.NEW,
        },
      });
      if (!newPost) {
        newPost = queryRunner.manager.create(PostEntity, {
          region_id: orderDistrict.assigned_region,
          qr_code_token: generateCustomToken(),
          post_total_price: 0,
          order_quantity: 0,
          status: Post_status.NEW,
        });
        await queryRunner.manager.save(newPost);
      }
      order.status = Order_status.RECEIVED;
      order.post_id = newPost.id;
      await queryRunner.manager.save(order);

      newPost.post_total_price =
        Number(newPost.post_total_price) + Number(order.total_price);
      newPost.order_quantity++;
      await queryRunner.manager.save(newPost);

      await queryRunner.commitTransaction();
      await this.orderBotService.syncStatusButton(order.id);

      this.activityLog.log({
        entity_type: 'order',
        entity_id: order.id,
        action: 'status_change',
        old_value: { status: Order_status.NEW },
        new_value: {
          order_number: order.order_number,
          status: Order_status.RECEIVED,
          total_price: order.total_price,
          post_id: newPost.id,
          region_id: newPost.region_id,
        },
        description: `Buyurtma #${order.order_number} QR skaner orqali qabul qilindi — ${order.total_price} so'm`,
        user,
        metadata: { source: 'scanner' },
      });

      return successRes({}, 200, 'Order received');
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  async allMarketsOrders(
    user: JwtPayload,
    query: {
      page?: number;
      limit?: number;
      search?: string;
      status?: string | string[];
      regionId?: string;
      startDate?: string;
      endDate?: string;
      fetchAll?: boolean | string;
    },
  ) {
    try {
      const { page = 1, search, status, startDate, endDate, regionId } = query;
      const fetchAll =
        query.fetchAll === true || (query.fetchAll as any) === 'true';
      const limit = getSafeLimit(query.limit, fetchAll);

      // Operator uchun market_id ni olish
      let effectiveUserId = user.id;
      if (user.role === Roles.OPERATOR) {
        const operatorUser = await this.userRepo.findOne({
          where: { id: user.id, role: Roles.OPERATOR },
        });
        if (!operatorUser?.market_id) {
          return successRes(
            { data: [], total: 0, page, limit, totalPages: 0 },
            200,
            'No orders',
          );
        }
        effectiveUserId = operatorUser.market_id;
      }

      const qb = this.orderRepo
        .createQueryBuilder('order')
        .leftJoinAndSelect('order.customer', 'customer')
        .leftJoinAndSelect('order.district', 'orderDistrict')
        .leftJoinAndSelect('orderDistrict.region', 'orderRegion')
        .leftJoinAndSelect('customer.district', 'district')
        .leftJoinAndSelect('district.region', 'region')
        .leftJoinAndSelect('order.items', 'items')
        .leftJoinAndSelect('items.product', 'product')
        /**
         * ⚠️ QUYIDAGI TO'RT JOIN EXCEL EKSPORTI UCHUN.
         *
         * Klientdagi eksport har bir qator uchun quyidagilarni o'qiydi
         * (`order-view/index.tsx`):
         *   Viloyat — `district.assignedToRegion.name`
         *   Firma   — `market.name`
         *   Kuryer  — `post.courier.name`
         *
         * Admin yo'li (`allOrders`) bularni allaqachon join qiladi,
         * bu yo'l esa qilmasdi. Natijada market va operator yuklagan
         * faylda «Viloyat» va «Firma» BO'SH, «Kuryer» esa har qatorda
         * «-» bo'lardi — fayl yuklanardi, lekin hisobot sifatida
         * yaroqsiz edi.
         *
         * ⚠️ `assignedToRegion` — tumanning HAQIQIY biriktirilgan
         * viloyati; `region` bilan bir xil emas (LDG/marketplace
         * yo'nalishida ular farq qiladi).
         */
        .leftJoinAndSelect('order.market', 'market')
        .leftJoinAndSelect('order.post', 'post')
        /**
         * ⚠️ `leftJoin` + `addSelect`, `leftJoinAndSelect` EMAS.
         *
         * To'liq select kuryerning BUTUN yozuvini market va operatorga
         * ochib qo'yardi: tarif, komissiya, telefon, `telegram_id`,
         * `ai_balance`. Eksportga esa faqat ISM kerak
         * (`order.post.courier.name`). `fetchAll=5000` da bu minglab
         * ortiqcha maydon degani.
         */
        .leftJoin('post.courier', 'courier')
        .addSelect(['courier.id', 'courier.name'])
        .leftJoinAndSelect('orderDistrict.assignedToRegion', 'orderAssignedRegion')
        .leftJoinAndSelect('district.assignedToRegion', 'customerAssignedRegion')
        .where('order.user_id = :userId', { userId: effectiveUserId })
        .orderBy('order.created_at', 'DESC');

      if (!status) {
        qb.andWhere('order.status != :createdStatus', {
          createdStatus: Order_status.CREATED,
        });
      }

      // 🔍 Search by customer name or order ID
      if (search) {
        qb.andWhere(
          '(LOWER(customer.name) LIKE LOWER(:search) OR LOWER(customer.phone_number) LIKE :search OR CAST(order.id AS TEXT) LIKE :search)',
          { search: `%${search}%` },
        );
      }

      // 🎯 Filter by order status
      if (status) {
        const statusArray = Array.isArray(status) ? status : [status];
        qb.andWhere('order.status IN (:...statuses)', {
          statuses: statusArray,
        });
      }

      // 🌍 Filter by region
      if (regionId) {
        qb.andWhere('region.id = :regionId', { regionId });
      }

      let startMs: number | undefined;
      let endMs: number | undefined;

      if (startDate) {
        startMs = toUzbekistanTimestamp(startDate, false);
      }
      if (endDate) {
        endMs = toUzbekistanTimestamp(endDate, true);
      }

      if (startMs && endMs) {
        qb.andWhere('order.created_at BETWEEN :startDate AND :endDate', {
          startDate: startMs,
          endDate: endMs,
        });
      } else if (startMs) {
        qb.andWhere('order.created_at >= :startDate', { startDate: startMs });
      } else if (endMs) {
        qb.andWhere('order.created_at <= :endDate', { endDate: endMs });
      }

      // 📄 Pagination
      qb.skip((page - 1) * limit).take(limit);

      const [data, total] = await qb.getManyAndCount();

      return successRes(
        {
          data,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        200,
        'All market orders fetched successfully',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  /**
   * Kuryer buyurtmalari tab'lari uchun sonlar (badge):
   *  - waiting: kutilayotgan (WAITING)
   *  - cancelled: bekor qilingan (CANCELLED)
   *  - all: "Hammasi" tabidagi kabi (CREATED/NEW/RECEIVED'dan tashqari)
   * Kuryerning o'z postlari ichida sanaladi.
   */
  async allCouriersOrdersCounts(user: JwtPayload) {
    try {
      const allMyPosts = await this.postRepo.find({
        where: { courier_id: user.id },
        select: ['id'],
      });
      const allPostIds = allMyPosts.map((p) => p.id);
      if (!allPostIds.length) {
        return successRes(
          { waiting: 0, all: 0, cancelled: 0 },
          200,
          'No posts',
        );
      }
      const base = () =>
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.post_id IN (:...postIds)', { postIds: allPostIds });

      const waiting = await base()
        .andWhere('o.status = :s', { s: Order_status.WAITING })
        .getCount();
      const cancelled = await base()
        .andWhere('o.status = :s', { s: Order_status.CANCELLED })
        .getCount();
      const all = await base()
        .andWhere('o.status NOT IN (:...excluded)', {
          excluded: [
            Order_status.CREATED,
            Order_status.NEW,
            Order_status.RECEIVED,
          ],
        })
        .getCount();

      return successRes(
        { waiting, all, cancelled },
        200,
        'Courier order counts',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  async allCouriersOrders(
    user: JwtPayload,
    query: {
      status?: string | string[];
      search?: string;
      page?: number;
      limit?: number;
      startDate?: string;
      endDate?: string;
      fetchAll?: boolean | string;
      district_id?: string;
      marketId?: string;
      where_deliver?: string;
    },
  ) {
    try {
      const allMyPosts = await this.postRepo.find({
        where: { courier_id: user.id },
      });

      const allPostIds: string[] = allMyPosts.map((post) => post.id);

      // pagination params
      const page = query.page && query.page > 0 ? query.page : 1;
      const fetchAll =
        query.fetchAll === true || (query.fetchAll as any) === 'true';
      const limit = getSafeLimit(query.limit, fetchAll);

      /**
       * ⚠️ BO'SH NATIJA HAM ODATDAGI SHAKLDA QAYTADI.
       *
       * Avval bu yerda `successRes([], ...)` turardi — ya'ni posti yo'q
       * kuryer uchun javob tanasi `{data: []}` bo'lardi, normal yo'lda esa
       * `{data: {data: [...], total, page, limit, totalPages}}`. Ikki xil
       * shakl.
       *
       * Klient faqat `data.data.data` ni o'qiydi, shuning uchun bo'sh
       * holatda u `undefined` olardi va Excel eksporti buni jimgina
       * «muvaffaqiyat» deb ko'rsatardi. Endi klientda shakl tekshiruvi
       * bor — agar bu yerda eski shakl qolsa, foydalanuvchi «javob
       * kutilgan shaklda emas» degan CHALG'ITUVCHI xato olardi, holbuki
       * haqiqiy sabab shunchaki «pochta yo'q».
       */
      if (!allPostIds.length) {
        return successRes(
          { data: [], total: 0, page, limit, totalPages: 0 },
          200,
          'No posts found for this courier',
        );
      }
      const offset = (page - 1) * limit;

      const qb = this.orderRepo
        .createQueryBuilder('o')
        .leftJoinAndSelect('o.items', 'items')
        .leftJoinAndSelect('items.product', 'product')
        .leftJoinAndSelect('o.market', 'market')
        .leftJoinAndSelect('o.customer', 'customer')
        .leftJoinAndSelect('o.district', 'orderDistrict')
        .leftJoinAndSelect('orderDistrict.region', 'orderRegion')
        .leftJoinAndSelect('customer.district', 'district')
        // Almashtirish: kuryer modalida "eski #X mahsulotini ol" deb ko'rsatish
        /**
         * ⚠️ EKSPORT UCHUN. Klient «Viloyat» ustunini
         * `district.assignedToRegion.name` dan, «Kuryer» ustunini
         * `post.courier.name` dan oladi. Bu join'lar bo'lmasa kuryer
         * yuklagan faylda o'sha ikki ustun bo'sh chiqardi — market
         * yo'lida tuzatilgan, kuryer yo'lida qolib ketgan edi.
         *
         * Kuryer maydonlari CHEKLANGAN (faqat id + ism) — market
         * yo'lidagi bilan bir xil sabab.
         */
        .leftJoinAndSelect('o.post', 'post')
        .leftJoin('post.courier', 'courier')
        .addSelect(['courier.id', 'courier.name'])
        .leftJoinAndSelect('orderDistrict.assignedToRegion', 'orderAssignedRegion')
        .leftJoinAndSelect('district.assignedToRegion', 'customerAssignedRegion')
        .leftJoinAndSelect('o.replacementOf', 'replacementOf')
        .where('o.post_id IN (:...postIds)', { postIds: allPostIds })
        .orderBy('o.created_at', 'DESC')
        .skip(offset)
        .take(limit);

      // status filter
      if (query.status) {
        const statusArray = Array.isArray(query.status)
          ? query.status
          : [query.status];
        qb.andWhere('o.status IN (:...statuses)', { statuses: statusArray });
      } else {
        qb.andWhere('o.status NOT IN (:...excluded)', {
          excluded: [
            Order_status.CREATED,
            Order_status.NEW,
            Order_status.RECEIVED,
          ],
        });
      }

      // search filter
      if (query.search) {
        qb.andWhere(
          '(customer.name ILIKE :search OR customer.phone_number ILIKE :search OR CAST(o.order_number AS TEXT) ILIKE :search)',
          { search: `%${query.search}%` },
        );
      }

      // Tuman filtri (kuryer uchun)
      if (query.district_id) {
        qb.andWhere('o.district_id = :districtId', {
          districtId: query.district_id,
        });
      }

      // Market filtri (o.user_id — buyurtmani yaratgan market)
      if (query.marketId) {
        qb.andWhere('o.user_id = :marketId', { marketId: query.marketId });
      }

      // Yetkazish turi (uyga / markazga)
      if (query.where_deliver) {
        qb.andWhere('o.where_deliver = :whereDeliver', {
          whereDeliver: query.where_deliver,
        });
      }

      // ✅ Sana filter
      let startMs: number | undefined;
      let endMs: number | undefined;

      if (query.startDate) {
        startMs = toUzbekistanTimestamp(query.startDate, false);
      }
      if (query.endDate) {
        endMs = toUzbekistanTimestamp(query.endDate, true);
      }

      if (startMs && endMs) {
        qb.andWhere('o.created_at BETWEEN :startDate AND :endDate', {
          startDate: startMs,
          endDate: endMs,
        });
      } else if (startMs) {
        qb.andWhere('o.created_at >= :startDate', { startDate: startMs });
      } else if (endMs) {
        qb.andWhere('o.created_at <= :endDate', { endDate: endMs });
      }

      const [allOrders, total] = await qb.getManyAndCount();

      return successRes(
        {
          data: allOrders,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        200,
        'All my orders',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  /**
   * Buyurtma chaqiruvchi kuryerga tegishliligini tekshiradi.
   * Egalik zanjiri: order.post_id -> post.courier_id === user.id.
   * Faqat biriktirilgan kurier sotuv/bekor/partly amallarini bajara oladi
   * (istisno yo'q — boshqa kurier, hatto admin ham begona buyurtmaga teginolmaydi).
   * `manager` ochiq tranzaksiya/lock ichida ishlash uchun beriladi.
   */
  private async assertCourierOwnsOrder(
    manager: EntityManager,
    order: OrderEntity,
    user: JwtPayload,
  ): Promise<void> {
    const post = order.post_id
      ? await manager.findOne(PostEntity, {
          where: { id: order.post_id },
          select: ['id', 'courier_id'],
        })
      : null;

    // Normal holat: buyurtma posti aynan chaqiruvchi kuryerga biriktirilgan.
    if (post && post.courier_id === user.id) return;

    // LDG istisno: LDG webhook'lari virtual vakil-kuryer (external_provider='ldg')
    // nomidan sotuv/bekor qiladi. Odatda post.courier_id ham aynan shu LDG kuryer
    // bo'ladi (yuqoridagi tekshiruvdan o'tadi). Lekin LDG kuryer qayta bog'langan
    // (rebind) holatda eski buyurtmalar mos kelmasligi mumkin — shuning uchun
    // chaqiruvchi LDG vakil-kuryer bo'lsa egalik tekshiruvini o'tkazib yuboramiz.
    // Bu so'rov faqat mos kelmagan holatda bajariladi (normal oqimga ta'sir yo'q).
    const actor = await manager.findOne(UserEntity, {
      where: { id: user.id },
      select: ['id', 'external_provider'],
    });
    if (actor?.external_provider === 'ldg') return;

    // Elchi istisno: LDG bilan AYNAN bir xil arxitektura (elchi-cargo.module.ts).
    // Elchi webhook'lari virtual vakil-kuryer (external_provider='elchi') nomidan
    // sotuv/bekor qiladi. Buyurtma to'g'ridan-to'g'ri `new`dan dispatch qilinsa
    // (dispatch-retry) yoki oraliq webhook yo'qolsa, order postsiz bo'lishi mumkin
    // va yuqoridagi post-egalik tekshiruvidan o'tmaydi. Chaqiruvchi Elchi
    // vakil-kuryer bo'lsa egalikni o'tkazib yuboramiz — aks holda yetkazilgan
    // posilka (=pul) PCS'da abadiy sotilmay qolardi.
    if (actor?.external_provider === 'elchi') return;

    throw new ForbiddenException('Bu buyurtma sizga tegishli emas');
  }

  /**
   * BOSHQARUV EGASI GUARDI — buyurtma tashqi tizim nazoratida bo'lsa, Rizo
   * tomonidan holat o'zgartirishni to'sadi.
   *
   * NEGA. Tashqi provayderga (Elchi) jo'natilgan buyurtma IKKI tizimda ham
   * ko'rinadi. Ikkalasi ham mustaqil "sotildi" yozsa, pul IKKI DAFTARDA paydo
   * bo'ladi: bizning kassada bir marta, provayder balansida bir marta. Bizning
   * status guardimiz (sotish `WAITING` talab qiladi) faqat BIZ tomonni
   * himoyalaydi — provayder tomonini emas.
   *
   * Shu bois qoida: bir vaqtda FAQAT BITTA ega. `control_owner` to'ldirilgan
   * bo'lsa holat faqat provayder webhooki orqali o'zgaradi.
   *
   * ZAXIRA YO'LI: admin "boshqaruvni qaytarib olish" amalini bajaradi — u ayni
   * paytda provayder tomonidagi posilkani bekor qiladi va `control_owner`ni
   * bo'shatadi. Shundan keyin bu guard o'tkazadi.
   *
   * `bypassControlGuard` — FAQAT ichki webhook oqimi uchun. HTTP qatlamidan
   * berib bo'lmaydi: u DTO maydoni EMAS, alohida parametr.
   *
   * DIQQAT: LDG buyurtmalarida `control_owner` TO'LDIRILMAYDI — LDG prod'da
   * ishlayapti va uning xulqi o'zgarmaydi. Guard faqat yangi provayderlarga
   * (Elchi) taalluqli.
   */
  private async assertControlAllowed(
    orderId: string,
    action: string,
    options?: { bypassControlGuard?: boolean },
  ): Promise<void> {
    if (options?.bypassControlGuard) return;

    const row = await this.orderRepo.findOne({
      where: { id: orderId },
      select: ['id', 'control_owner'],
    });
    const owner = String(row?.control_owner ?? '').trim();
    if (!owner) return;

    throw new ConflictException(
      `Bu buyurtma hozir tashqi tizim (${owner}) tomonidan boshqariladi — ` +
        `"${action}" amali bloklangan. Avval "boshqaruvni qaytarib olish" ` +
        `amalini bajaring.`,
    );
  }

  /**
   * Almashtirish (kafolat-swap): eski (SOTILGAN) buyurtmani SOTUVCHI kuryerning
   * yagona BEKOR (CANCELED) postiga biriktiradi — shunda u mavjud qaytarish reli
   * orqali marketga boradi. STATUS O'ZGARMAYDI (SOLD qoladi; bekor pochta
   * ro'yxatlari canceled_post_id bo'yicha ko'rsatadi, status bo'yicha emas);
   * narx post yig'indisiga QO'SHILMAYDI (puli real sotuvda hisoblangan, qayta
   * sanalmasin); faqat order_quantity +1. Idempotent.
   */
  private async attachReplacementToCanceledPost(
    manager: EntityManager,
    courierId: string,
    oldOrder: OrderEntity,
  ): Promise<void> {
    // Idempotentlik: allaqachon aktiv CANCELED postda bo'lsa qayta biriktirmaymiz
    if (oldOrder.canceled_post_id) {
      const existing = await manager.findOne(PostEntity, {
        where: { id: oldOrder.canceled_post_id, status: Post_status.CANCELED },
        select: ['id'],
      });
      if (existing) return;
    }

    // Bitta kuryer = bitta CANCELED post invarianti (tranzaksiya-darajali lock)
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `canceled_post:${courierId}`,
    ]);

    let canceledPost = await manager.findOne(PostEntity, {
      where: { courier_id: courierId, status: Post_status.CANCELED },
    });
    if (!canceledPost) {
      const courier = await manager.findOne(UserEntity, {
        where: { id: courierId },
        select: ['id', 'region_id'],
      });
      canceledPost = manager.create(PostEntity, {
        courier_id: courierId,
        region_id: courier?.region_id,
        post_total_price: 0,
        order_quantity: 0,
        qr_code_token: generateCustomToken(),
        status: Post_status.CANCELED,
      });
      canceledPost = await manager.save(canceledPost);
    }

    oldOrder.canceled_post_id = canceledPost.id;
    // Faqat dona — narx EMAS (settled revenue qayta sanalmasin)
    canceledPost.order_quantity =
      (Number(canceledPost.order_quantity) || 0) + 1;
    await manager.save(canceledPost);
  }

  async sellOrder(
    user: JwtPayload,
    id: string,
    sellDto: SellCancelOrderDto,
    options?: {
      bypassControlGuard?: boolean;
      /** Commit'dan oldin, shu tranzaksiyada (Elchi: `extra_cost_settled`). */
      inTransaction?: InTransactionHook;
    },
  ) {
    // Tashqi tizim nazoratidagi buyurtmani Rizodan sotib bo'lmaydi (pul ikki
    // daftarda paydo bo'lishining oldini oladi). Batafsil: assertControlAllowed.
    await this.assertControlAllowed(id, 'sotish', options);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    /**
     * MARKET kassasiga yozilgan OXIRGI amal — marketplace daftari uchun.
     *
     * ⚠️ Nega shunday: `sellOrder` da to'rtta narx shoxi bor va har biri
     * market kassasiga boshqa summa yozadi. Daftar yozuvi uchun bizga AYNAN
     * qaysi summa va qaysi tarix qatori yozilgani kerak — shoxlarni
     * takrorlamaslik uchun closure o'zi eslab qoladi.
     */
    let marketCashboxWrite: {
      history_id: string;
      delta: number;
    } | null = null;

    /**
     * MARKET kassasidan HAQIQATAN yechilgan ortiqcha xarajat.
     *
     * ⚠️ NEGA ALOHIDA. Ortiqcha xarajat `updateCashbox` closure'idan EMAS,
     * `ExtraCostApplierService.applyInline` orqali yoziladi — ya'ni
     * `marketCashboxWrite` uni KO'RMAYDI. Shu sabab marketplace daftariga
     * faqat sotuv kirimi tushib, xarajat tushmasdi va
     * `SUM(daftar) == kassa balansi` invarianti aynan xarajat qadar
     * buzilardi (uchdan-uchga sinov ushladi: kassa 285 000, daftar 300 000).
     *
     * `deferred` rejimda kassaga HECH NARSA yozilmaydi — u holda bu `null`
     * qoladi va marketplace'ga ham «xarajat yechildi» deb AYTILMAYDI.
     */
    let appliedExtraCost: { amount: number; marketHistoryId: string } | null =
      null;

    const updateCashbox = async (
      cashbox: CashEntity,
      operation: Operation_type,
      amount: number,
      sourceId: string,
      sourceType: Source_type,
      comment: string,
      createdBy: string,
    ) => {
      // Balansni yangilash
      // ⚠️ ATOMIK — LOST UPDATE ga qarshi (bloker B1).
      //
      // Avval bu yerda `cashbox.balance += delta; save(cashbox)` turardi, ya'ni
      // «o'qi-o'zgartir-yoz». Ikki kuryer bitta marketning ikki BOSHQA
      // buyurtmasini bir vaqtda sotsa, ikkalasi bir xil balansni o'qib,
      // biri ikkinchisining kirimini jimgina O'CHIRIB yuborardi.
      //
      // `pessimistic_write` faqat BUYURTMA qatoriga qo'yiladi — kassa
      // `findOne` da hech qanday lock yo'q, ya'ni u himoyalanmagan edi.
      //
      // Endi balansni DB hisoblaydi va `balance_after` ham AYNAN
      // `RETURNING` dan olinadi.
      const delta = operation === Operation_type.INCOME ? amount : -amount;
      const res = await applyCashboxDelta(queryRunner.manager, {
        cashbox,
        delta,
        operation,
        source_type: sourceType,
        amount,
        source_id: sourceId,
        comment,
        created_by: createdBy,
      });
      if (cashbox.cashbox_type === Cashbox_type.FOR_MARKET) {
        marketCashboxWrite = { history_id: res.history_id, delta };
      }
      return res;
    };

    try {
      // Kechiktirilgan xarajat so'rovi (bo'lsa) — commit'dan KEYIN marketga
      // xabar yuborish uchun saqlanadi.
      let createdExtraCostRequest: ExtraCostRequestEntity | null = null;
      // Pessimistic write lock — ikki marta sotishni bloklaydi
      const order = await queryRunner.manager.findOne(OrderEntity, {
        where: { id, status: Order_status.WAITING },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order)
        throw new NotFoundException('Order not found or not in waiting status');

      // Egalik tekshiruvi: faqat buyurtma biriktirilgan kurier sotishi mumkin
      await this.assertCourierOwnsOrder(queryRunner.manager, order, user);

      // === ALMASHTIRISH (kafolat-swap) GATE ===
      // Almashtirish buyurtmasini sotish uchun kuryer ESKI mahsulotni mijozdan
      // olib, marketga qaytarish uchun olganini tasdiqlashi SHART. Tasdiq
      // (old_item_collected) bo'lmasa — sotuv RAD ETILADI (eski mahsulot
      // yo'qolib ketmasligi uchun). Bulk avto-sotuv bu flagni yubormaydi, shu
      // sababli almashtirishlar bulk'da shu yerda to'xtaydi va faqat bittalab
      // sotuv modalida (kuryer tasdig'i bilan) sotiladi.
      let replacementOldNumber: number | null = null;
      if (order.replacement_of_order_id) {
        if (sellDto.old_item_collected !== true) {
          throw new BadRequestException(
            'Bu almashtirish buyurtmasi. Avval eski mahsulotni mijozdan olib, ' +
              'marketga qaytarish uchun olganingizni tasdiqlang ("Eskisini oldim").',
          );
        }
        const collectedAt = Date.now();
        // Yangi buyurtma: gate holatini OLD_COLLECTED ga o'tkazamiz (pastdagi
        // save(order) bilan saqlanadi).
        order.replacement_state = Replacement_state.OLD_COLLECTED;
        order.old_product_collected_at = collectedAt;
        // ESKI buyurtma: jismoniy qaytarish kuzatuvi uchun belgilaymiz. Statusi
        // (SOTILGAN) va PULI O'ZGARMAYDI — kafolat-swap, reversal YO'Q.
        const oldOrderForSwap = await queryRunner.manager.findOne(OrderEntity, {
          where: { id: order.replacement_of_order_id },
          lock: { mode: 'pessimistic_write' },
        });
        if (oldOrderForSwap) {
          oldOrderForSwap.replacement_state = Replacement_state.OLD_COLLECTED;
          oldOrderForSwap.old_product_collected_at = collectedAt;
          // Eski mahsulotni SOTUVCHI kuryerning BEKOR POCHTASIga biriktiramiz —
          // shunda u qaytarish reli orqali marketga boradi. Status SOTILGAN
          // QOLADI (canceled_post_id bo'yicha ko'rinadi, status bo'yicha emas);
          // narx post yig'indisiga QO'SHILMAYDI (puli allaqachon real sotuvda).
          await this.attachReplacementToCanceledPost(
            queryRunner.manager,
            user.id,
            oldOrderForSwap,
          );
          await queryRunner.manager.save(oldOrderForSwap);
          replacementOldNumber = oldOrderForSwap.order_number;
        }
      }

      const marketId = order.user_id;
      const [market, marketCashbox, courier, courierCashbox] =
        await Promise.all([
          queryRunner.manager.findOne(UserEntity, {
            where: { id: marketId, role: Roles.MARKET },
          }),
          queryRunner.manager.findOne(CashEntity, {
            where: { cashbox_type: Cashbox_type.FOR_MARKET, user_id: marketId },
          }),
          queryRunner.manager.findOne(UserEntity, { where: { id: user.id } }),
          queryRunner.manager.findOne(CashEntity, {
            where: { cashbox_type: Cashbox_type.FOR_COURIER, user_id: user.id },
          }),
        ]);

      if (!market) throw new NotFoundException('Market not found');
      if (!marketCashbox)
        throw new NotFoundException('Market cashbox not found');
      if (!courier) throw new NotFoundException('Courier not found');
      if (!courierCashbox)
        throw new NotFoundException('Courier cashbox not found');

      /**
       * ⚠️ QARZ QARORI QULFLANGAN QATORDAN o'qiladi.
       *
       * Quyida `autoPay` aynan shu balansga qarab marketning QARZINI
       * sotuv pulidan avtomatik yopadi. Balans qulfsiz o'qilsa, bir
       * marketning ikki BOSHQA buyurtmasi bir vaqtda sotilganda ikkalasi
       * ham AYNI qarzni ko'radi va uni IKKI MARTA yopadi — market
       * to'lamagan pulini «to'langan» deb oladi.
       *
       * `FOR UPDATE` faqat MARKET kassasini qulflaydi; kuryer kassasi
       * qulflanmaydi, shuning uchun qulf tartibi bo'yicha deadlock yo'q.
       */
      const lockedRows: Array<{ balance: string }> =
        await queryRunner.manager.query(
          `SELECT "balance" FROM "cash_box" WHERE "id" = $1 FOR UPDATE`,
          [marketCashbox.id],
        );
      const marketBalanceBefore = Number(
        lockedRows?.[0]?.balance ?? marketCashbox.balance,
      );
      // Xotiradagi nusxa ham eskirmasin.
      marketCashbox.balance = marketBalanceBefore;

      // Agar admin oldindan custom tarif belgilagan bo'lsa, shuni ishlatamiz
      const marketTarif =
        order.market_tariff != null
          ? order.market_tariff
          : order.where_deliver === Where_deliver.CENTER
            ? market.tariff_center
            : market.tariff_home;

      const courierTarif =
        order.courier_tariff != null
          ? order.courier_tariff
          : order.where_deliver === Where_deliver.CENTER
            ? courier.tariff_center
            : courier.tariff_home;

      // ⚠️ `Math.trunc` SHART: kassa ustunlari `bigint`, kasrli qiymat INSERT
      // xatosi berib BUTUN sotuvni rollback qilardi (mijoz oldida yiqilgan
      // sotuv). DTO ham `@IsInt()` bilan himoyalangan — bu ikkinchi devor.
      const extraCost = sellDto.extraCost
        ? Math.trunc(Number(String(sellDto.extraCost).replace(/[^\d.-]/g, '')))
        : 0;

      // Siyosat IZOHDAN OLDIN kerak: kechiktirilgan xarajatda «pul ushlab
      // qolingan» deb yozish YOLG'ON bo'lardi — pul hali hech qayerga
      // yozilmagan va market rad etishi ham mumkin.
      const extraCostPolicy = resolveExtraCostPolicy({
        amount: extraCost,
        market,
        courier,
        // ⚠️ Marketplace buyurtmasida kechiktirish YO'Q — pul daftar bilan
        // BIR tranzaksiyada yozilishi shart (tasdiqlash yo'lida ilgak yo'q).
        isMarketplaceOrder: !!order.integration_id,
        actionType: ExtraCostAction.SELL,
      });
      const extraCostDeferred = extraCostPolicy.mode === 'deferred';

      const finalComment = generateComment(
        order.comment || '',
        sellDto.comment || '',
        // Kechiktirilganda summa izohga TUSHMAYDI — o'rniga aniq matn.
        extraCostDeferred ? 0 : extraCost,
        extraCostDeferred
          ? [
              `Qo'shimcha xarajat ${extraCost.toLocaleString('uz-UZ')} so'm — ` +
                "market tasdig'iga yuborildi",
            ]
          : [],
      );

      const price = Number(order.total_price);

      /**
       * ⚠️ YO'NALISH `narx − tarif` ISHORASIDAN HOSIL QILINADI.
       *
       * Avval to'rt shox yo'nalishni qotirib yozardi va «arzon» shox market
       * tarifini kuryer tarifidan kichik deb faraz qilardi. Kuryer tarifi
       * > narx > market tarifi bo'lganda (masalan market tarifi 0) market
       * oyog'i manfiy `EXPENSE` bo'lib, ishora darvozasi BUTUN sotuvni
       * yiqitardi. Batafsil: `sell-cashbox-legs.util.ts`.
       */
      const legs = computeSellCashboxLegs({
        price,
        marketTariff: marketTarif,
        courierTariff: courierTarif,
      });
      const legComment =
        legs.kind === 'zero'
          ? '0 so‘mlik mahsulot sotuvi'
          : legs.kind === 'below_tariff'
            ? `${price} so'mlik mahsulot sotuvi`
            : finalComment;

      // Tartib muhim: MARKET birinchi — `marketCashboxWrite` langari.
      await updateCashbox(
        marketCashbox,
        legs.market.operation,
        legs.market.amount,
        order.id,
        Source_type.SELL,
        legComment,
        courier.id,
      );
      await updateCashbox(
        courierCashbox,
        legs.courier.operation,
        legs.courier.amount,
        order.id,
        Source_type.SELL,
        legComment,
        courier.id,
      );

      const netToBePaid = legs.to_be_paid; // target summa o'zgarmaydi
      const currentPaid = Math.min(
        Math.max(Number(order.paid_amount) || 0, 0),
        netToBePaid,
      );
      const remainingBeforeDebt = netToBePaid - currentPaid;
      const debtBeforeSale =
        marketBalanceBefore < 0 ? Math.abs(marketBalanceBefore) : 0;

      const autoPay = Math.min(remainingBeforeDebt, debtBeforeSale);
      const paidAfter = Math.min(netToBePaid, currentPaid + autoPay);
      const remainingAfter = netToBePaid - paidAfter;

      Object.assign(order, {
        status:
          remainingAfter === 0 && paidAfter > 0
            ? Order_status.PAID
            : paidAfter > 0
              ? Order_status.PARTLY_PAID
              : Order_status.SOLD,
        to_be_paid: netToBePaid,
        /**
         * ⚠️ ISHORALI hisob — `to_be_paid` dan FARQLI.
         *
         * `to_be_paid` `Math.max(..., 0)` bilan qisilgan, ya'ni tarifdan
         * arzon sotuvda 0 bo'lib qoladi va market qarzi yo'qoladi.
         * `market_net` esa manfiy bo'la oladi.
         *
         * Xarajat bu yerda hali qo'shilmagan (u `save(order)` dan KEYIN,
         * `applyInline` da yoziladi) — o'sha yerda `market_net` ham ayni
         * so'rovda kamaytiriladi.
         */
        market_net: computeMarketSettlement({
          total_price: order.total_price,
          market_tariff: marketTarif,
          extra_cost_net: order.extra_cost_net,
        }),
        paid_amount: paidAfter,
        /**
         * ⚠️ `paid_amount` BILAN SINXRON. Sotuv paytida qarz avtomatik
         * qoplanishi mumkin (`autoPay`) — o'sha qoplangan qism ham
         * hisob-kitobda aks etishi shart, aks holda to'lov halqasi uni
         * QAYTA undirishga urinardi.
         */
        market_settled: paidAfter,
        comment: finalComment,
        sold_at: Date.now(),
        cancelled_at: null,
        return_requested: false,
        // Sotilgan paytdagi tariflarni saqlash (tarix uchun)
        market_tariff: marketTarif,
        courier_tariff: courierTarif,
      });

      await queryRunner.manager.save(order);

      /**
       * KECHIKKAN BELGILASH — shtraf/bonus daftariga yozuv.
       *
       * ⚠️ SOYA REJIMI: pulga TEGMAYDI. Shtraf POCHTA kuryeriga yoziladi,
       * amal qiluvchiga emas — kechikkan buyurtmani ko'pincha admin kuryer
       * nomidan belgilaydi.
       *
       * Sotuv tranzaksiyasi ICHIDA: sotuv rollback bo'lsa yozuv ham
       * yo'qolishi shart.
       */
      await this.courierPenalty.recordForOrder(queryRunner.manager, {
        order,
        markedAt: order.sold_at ?? Date.now(),
        actorId: user.id,
      });


      // === Operator earning hisoblash ===
      if (order.operator_id) {
        const operatorUser = await queryRunner.manager.findOne(UserEntity, {
          where: { id: order.operator_id },
        });
        const commVal = Number(operatorUser?.commission_value ?? 0);
        if (operatorUser?.commission_type && commVal > 0) {
          // ⚠️ Butun so'mga yaxlitlanadi (audit data-9): boshqa barcha pullar
          // butun so'mda, foiz esa 1234,56 kabi kasr berardi — operator
          // balansi hech qachon aniq 0 ga tushmasdi.
          const earningAmount: number = Math.round(
            operatorUser.commission_type === Commission_type.PERCENT
              ? (Number(order.total_price) * commVal) / 100
              : commVal,
          );

          const existing = await queryRunner.manager.findOne(
            OperatorEarningEntity,
            { where: { order_id: order.id } },
          );
          if (existing) {
            existing.amount = earningAmount;
            await queryRunner.manager.save(existing);
          } else {
            const earning = new OperatorEarningEntity();
            earning.operator_id = order.operator_id;
            earning.order_id = order.id;
            earning.market_id = order.user_id;
            earning.amount = earningAmount;
            await queryRunner.manager.save(OperatorEarningEntity, earning);
          }
        }
      }

      // === Extra cost (agar bo'lsa) ===
      if (extraCost > 0) {
        /**
         * Chegara `sellExtraCostLimit`da — sotuv, bekor qilish va qisman
         * sotuv uchun YAGONA manba (Elchi tomonidagi nusxa ham shunga mos).
         *
         * ⚠️ O'ZGARDI: ikki tarif teng bo'lganda avval TO'LIQ tarifgacha
         * ruxsat berilardi, ya'ni kuryer xizmat haqini ikki baravar qilib
         * olishi mumkin edi. Endi 50%.
         */
        const limit = sellExtraCostLimit({
          whereDeliver: order.where_deliver,
          tariffCenter: courier.tariff_center,
          tariffHome: courier.tariff_home,
        });
        assertExtraCostWithinLimit(extraCost, limit, {
          tariffCenter: Number(courier.tariff_center ?? 0),
          tariffHome: Number(courier.tariff_home ?? 0),
        });

        // ⚠️ ISBOT TEKSHIRUVI PUL HARAKATIDAN OLDIN. Bu yerda xato tashlansa
        // tranzaksiya hali hech narsa yozmagan bo'ladi; keyinroq tekshirilsa
        // "yarim bajarilgan sotuv" xavfi tug'ilardi.
        const extraCostProofs =
          await this.extraCostRequests.assertProofRequirement(
            extraCostPolicy,
            sellDto,
            courier.id,
          );

        // Bir buyurtmada bir vaqtda faqat BITTA ochiq so'rov bo'lishi mumkin
        // (`UQ_ECR_ORDER_OPEN`). Indeks oxirgi devor — u 500 beradi, bu
        // tekshiruv esa kuryerga tushunarli o'zbekcha xabar.
        if (
          extraCostPolicy.mode === 'deferred' &&
          (await this.extraCostRequests.hasOpenRequest(queryRunner, order.id))
        ) {
          throw new BadRequestException(
            "Bu buyurtmada allaqachon tasdiq kutayotgan qo'shimcha xarajat bor",
          );
        }

        let extraCostHistoryIds: {
          marketHistoryId: string;
          courierHistoryId: string;
        } | null = null;

        if (extraCostPolicy.mode === 'immediate') {
          extraCostHistoryIds = await this.extraCostApplier.applyInline(
            queryRunner,
            {
              marketCashbox,
              courierCashbox,
              orderId: order.id,
              amount: extraCost,
              comment: finalComment,
              createdBy: courier.id,
              marketId,
              courierId: courier.id,
            },
          );
          // Marketplace daftari uchun: bu ichki blokdan tashqarida kerak.
          appliedExtraCost = {
            amount: extraCost,
            marketHistoryId: extraCostHistoryIds.marketHistoryId,
          };
        }
        // `deferred` bo'lsa KASSAGA HECH NARSA YOZILMAYDI — pul faqat market
        // tasdiqlaganda harakat qiladi.

        createdExtraCostRequest = await this.extraCostRequests.record(queryRunner, {
          order,
          market,
          courier,
          policy: extraCostPolicy,
          amount: extraCost,
          actionType: ExtraCostAction.SELL,
          limitMax: limit.max,
          courierTariff: Number(courierTarif ?? 0),
          input: sellDto,
          proofs: extraCostProofs,
          historyIds: extraCostHistoryIds,
        });
      }

      // === MARKETPLACE: daftar yozuvi + chiquvchi hodisa ===
      //
      // ⚠️ AYNI TRANZAKSIYADA (bloker B3). Bugungi `queueStatusSync`
      // `commitTransaction()` DAN KEYIN, `await`siz chaqiriladi — deploy yoki
      // crash aynan o'sha lahzada bo'lsa hodisa UMUMAN tug'ilmaydi va buni
      // hech narsa sezmaydi.
      //
      // ⚠️ ORTIQCHA XARAJAT BLOKIDAN KEYIN turishi SHART. Xarajat market
      // kassasidan alohida yo'l bilan yechiladi (`applyInline`), shuning
      // uchun daftar summasi ham, hodisadagi `extra_cost` ham FAQAT shu
      // yerda to'liq ma'lum bo'ladi.
      //
      // Marketplace buyurtmasi bo'lmasa metod darhol chiqadi (so'rovsiz).
      if (this.marketplaceSync.isMarketplaceOrder(order) && marketCashboxWrite) {
        const w = marketCashboxWrite as { history_id: string; delta: number };
        // `deferred` bo'lsa pul HALI yechilmagan → 0.
        const chargedExtra = appliedExtraCost?.amount ?? 0;
        await this.marketplaceSync.recordOrderMoneyEvent(queryRunner.manager, {
          order,
          event_type: MarketplaceEventType.PARCEL_DELIVERED,
          entry_type: MarketplaceLedgerEntryType.SALE,
          // Daftar MARKET kassasidagi HAQIQIY umumiy o'zgarishni yozadi:
          // sotuv kirimi MINUS yechilgan xarajat. Shu bilan
          // `SUM(daftar) == kassa balansi` invarianti saqlanadi.
          ledger_amount: w.delta - chargedExtra,
          /**
           * ⚠️ LANGAR — MARKET kassasiga OXIRGI yozilgan qator.
           *
           * Daftar yozuvining `balance_after` i aynan shu qatordan o'qiladi
           * (`resolveBalanceAfter`). Xarajat sotuvdan KEYIN yoziladi, ya'ni
           * sotuv qatorining `balance_after` i eskirgan bo'ladi: hodisada
           * 300 000 ketardi-yu, kassada 285 000 turardi. Mock buni
           * `LEDGER_DRIFT` deb ushladi.
           */
          cashbox_history_id: appliedExtraCost?.marketHistoryId ?? w.history_id,
          money: computeSaleMoney({
            collected_from_customer: price,
            beepost_fee: marketTarif,
            extra_cost: chargedExtra,
            where_deliver: order.where_deliver,
          }),
          status: { from: Order_status.WAITING, to: 'DELIVERED' },
          actor: { type: 'courier', name: courier.name ?? null },
        });
      }

      // === MOLIYAVIY TAROZI: pochta foydasi ===
      // NET ta'sir = marketTarif - courierTarif (pochta foydasi)
      const sellProfit = marketTarif - courierTarif;
      if (sellProfit !== 0) {
        const balanceBefore = await calculateFinancialBalance(
          queryRunner.manager,
        );
        // sell profit allaqachon cashbox balanslarida aks etgan, shuning uchun balance_after = balanceBefore
        // Aslida sell paytida courier va market cashboxlar o'zgargani uchun profit allaqachon hisobga olingan
        const balanceAfter = balanceBefore;

        await queryRunner.manager.save(
          queryRunner.manager.create(FinancialBalanceHistoryEntity, {
            amount: sellProfit,
            balance_before: balanceAfter - sellProfit,
            balance_after: balanceAfter,
            source_type: FinancialSource_type.SELL_PROFIT,
            order_id: order.id,
            related_user_id: marketId,
            comment: `Buyurtma #${order.order_number} — pochta foydasi: ${sellProfit} so'm`,
            created_by: user.id,
          }),
        );
      }

      if (options?.inTransaction) await options.inTransaction(queryRunner);
      await queryRunner.commitTransaction();
      // Marketga xabar — commit'dan KEYIN, `await`SIZ. Telegram sekin yoki
      // ishlamay qolsa ham sotuv oqimi TO'XTAMASLIGI kerak.
      this.extraCostRequests.notifyMarketAboutRequest(
        createdExtraCostRequest,
        courier?.name,
      );

      // Activity log
      this.activityLog.log({
        entity_type: 'order',
        entity_id: order.id,
        action: 'sold',
        old_value: { status: Order_status.WAITING },
        new_value: {
          order_number: order.order_number,
          status: order.status,
          total_price: order.total_price,
          paid_amount: order.paid_amount,
          // Qo'shimcha xarajat AVVAL faqat bekor qilish logida bor edi.
          // Aynan shu bo'shliq "kuryerlar sababsiz xarajat yozmoqda"
          // shikoyatini TEKSHIRIB BO'LMAYDIGAN qilgan: sotuvlarda kim,
          // qachon, qancha yozgani jurnalda umuman ko'rinmasdi.
          extra_cost: extraCost || undefined,
        },
        description: `Buyurtma #${order.order_number} sotildi — ${order.total_price} so'm (${orderStatusUz(order.status)})${
          extraCost ? ` (qo'shimcha xarajat: ${extraCost} so'm)` : ''
        }`,
        user,
      });

      await this.orderBotService.syncStatusButton(order.id);

      // Tashqi integratsiya bilan sinxronlash (async, kurierga halaqit bermaydi)
      // Agar order PAID yoki PARTLY_PAID bo'lsa 'paid' action, aks holda 'sold'
      const syncAction = [Order_status.PAID, Order_status.PARTLY_PAID].includes(
        order.status,
      )
        ? 'paid'
        : 'sold';
      this.integrationSyncService.queueStatusSync(
        order.id,
        syncAction,
        Order_status.WAITING,
        order.status,
      );

      // Almashtirish (kafolat-swap): market'ni "eski mahsulot qaytmoqda" deb
      // xabardor qilamiz. Commit'dan KEYIN va try/catch ichida — Telegram xatosi
      // sotuvga ta'sir qilmaydi. Alohida RETURN guruh talab qilmaslik uchun
      // market'ning mavjud CANCEL guruhiga yuboramiz.
      if (order.replacement_of_order_id) {
        try {
          const returnGroup = await findMarketGroup(
            this.dataSource.manager,
            order.user_id,
            Group_type.CANCEL,
          );
          await this.botService.sendMessageToGroup(
            returnGroup?.group_id || null,
            `*🔄 Almashtirish — mahsulot qaytmoqda!*\n\n` +
              (replacementOldNumber != null
                ? `📦 Eski buyurtma *#${replacementOldNumber}* mahsuloti mijozdan olindi va sizga (marketga) qaytarilmoqda.\n`
                : `📦 Eski mahsulot mijozdan olindi va sizga (marketga) qaytarilmoqda.\n`) +
              `🆕 Yangi buyurtma *#${order.order_number}* mijozga topshirildi.\n` +
              `🚚 *Kuryer:* ${courier?.name || '-'}\n` +
              `📞 *Aloqa:* ${courier?.phone_number || '-'}\n`,
          );
        } catch {}
      }

      return successRes({}, 200, 'Order sold');
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  async cancelOrder(
    currentUser: JwtPayload,
    id: string,
    cancelOrderDto: SellCancelOrderDto,
    options?: {
      skipNotification?: boolean;
      bypassControlGuard?: boolean;
      /** Commit'dan oldin, shu tranzaksiyada (Elchi: `extra_cost_settled`). */
      inTransaction?: InTransactionHook;
    },
  ) {
    await this.assertControlAllowed(id, 'bekor qilish', options);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      // Kechiktirilgan xarajat so'rovi (bo'lsa) — commit'dan KEYIN marketga
      // xabar yuborish uchun saqlanadi.
      let createdExtraCostRequest: ExtraCostRequestEntity | null = null;
      // 1) Pessimistic write lock — relations'siz (PG outer join FOR UPDATE'ni qabul qilmaydi)
      const lockedOrder = await queryRunner.manager.findOne(OrderEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedOrder) {
        throw new NotFoundException('Order not found');
      }
      // 2) Relations'ni alohida yuklash (lock allaqachon olingan)
      const order = await queryRunner.manager.findOne(OrderEntity, {
        where: { id },
        relations: ['items', 'items.product', 'district', 'district.region'],
      });
      if (!order) {
        throw new NotFoundException('Order not found');
      }

      // Egalik tekshiruvi: faqat buyurtma biriktirilgan kurier bekor qila oladi
      await this.assertCourierOwnsOrder(
        queryRunner.manager,
        order,
        currentUser,
      );

      // Holat qo'riqlovchisi: allaqachon yakunlangan/moliyaviy hisoblangan
      // buyurtmani qayta bekor qilishga yo'l qo'ymaymiz. Aks holda SOLD buyurtma
      // moliyaviy reversiyasiz CANCELLED bo'lib kassa balansini buzar, yoki
      // CANCELLED_SENT buyurtma canceled_post_id'ni "osilgan" holatda qoldirardi.
      // Ruxsat etilgan boshlang'ich holatlar: CREATED/NEW/RECEIVED/ON_THE_ROAD/WAITING.
      // (LDG avto-bekor va bulk-cancel oqimlari bu holatlardan tashqarisini
      //  allaqachon o'zlari filtrlaydi — shu sababli ular buzilmaydi.)
      const NON_CANCELLABLE_STATUSES: Order_status[] = [
        Order_status.SOLD,
        Order_status.PAID,
        Order_status.PARTLY_PAID,
        Order_status.CLOSED,
        Order_status.CANCELLED,
        Order_status.CANCELLED_SENT,
      ];
      if (NON_CANCELLABLE_STATUSES.includes(order.status)) {
        throw new BadRequestException(
          `Bu holatdagi buyurtmani bekor qilib bo'lmaydi (status: ${order.status})`,
        );
      }
      const previousStatus = order.status;

      const marketId = order.user_id;
      const [market, courier] = await Promise.all([
        queryRunner.manager.findOne(UserEntity, {
          where: { id: marketId, role: Roles.MARKET },
        }),
        queryRunner.manager.findOne(UserEntity, {
          where: { id: currentUser.id },
        }),
      ]);
      if (!market) {
        throw new NotFoundException('This orders owner is not found');
      }
      if (!courier) {
        throw new NotFoundException('Courier not found');
      }

      const courierTarif =
        order.courier_tariff != null
          ? order.courier_tariff
          : order.where_deliver === Where_deliver.CENTER
            ? courier.tariff_center
            : courier.tariff_home;

      // Extra cost ni raqamga aylantirish (telefon brauzerdan kelishi mumkin bo'lgan formatlar uchun)
      // ⚠️ `Math.trunc` SHART — kassa ustunlari `bigint`, kasr INSERT xatosi.
      const extraCost = cancelOrderDto.extraCost
        ? Math.trunc(
            Number(String(cancelOrderDto.extraCost).replace(/[^\d.-]/g, '')),
          )
        : 0;

      // Siyosat IZOHDAN OLDIN — kechiktirilgan xarajatda «pul ushlab
      // qolingan» deb yozish yolg'on bo'lardi (pul hali harakat qilmagan).
      /** Qo'llangan qo'shimcha xarajat — marketplace daftari uchun. */
      let appliedExtraCost: { amount: number; marketHistoryId: string } | null =
        null;

      const extraCostPolicy = resolveExtraCostPolicy({
        amount: extraCost,
        market,
        courier,
        // ⚠️ Marketplace buyurtmasida kechiktirish YO'Q — pul daftar bilan
        // BIR tranzaksiyada yozilishi shart (tasdiqlash yo'lida ilgak yo'q).
        isMarketplaceOrder: !!order.integration_id,
        actionType: ExtraCostAction.CANCEL,
      });
      const extraCostDeferred = extraCostPolicy.mode === 'deferred';

      const finalComment = generateComment(
        order.comment,
        cancelOrderDto.comment,
        extraCostDeferred ? 0 : extraCost,
        extraCostDeferred
          ? [
              `Qo'shimcha xarajat ${extraCost.toLocaleString('uz-UZ')} so'm — ` +
                "market tasdig'iga yuborildi",
            ]
          : [],
      );

      if (extraCost > 0) {
        // Bekor qilish qoidasi SOTUVDAN boshqa va shunday qolishi kerak:
        // kuryer borib qaytdi, vaqt-yoqilg'i sarfladi, lekin yetkazmadi.
        // Shu bois maksimal = o'sha buyurtma uchun belgilangan kuryer tarifi
        // (uyga/markazga ajratilmaydi — xarajat ikkisida ham real).
        //
        // ⚠️ Chegara tekshiruvi endi YAGONA util orqali o'tadi. Avval bu yerda
        // qo'lda `if (extraCost > limit.max) throw` yozilgan edi — ya'ni
        // `assertExtraCostWithinLimit` dan AJRALIB chiqqan nusxa. Xato matni
        // saqlanadi (kuryerlar unga o'rgangan), lekin qaror bitta joydan.
        // ⚠️ Ichki blokda yozilgan qo'shimcha xarajat marketplace daftariga
        // ham tushishi kerak — shu bois natijani tashqi scope'ga chiqaramiz.
        const limit = cancelExtraCostLimit({ courierTariff: courierTarif });
        if (extraCost > limit.max) {
          // ⚠️ `courierTarif` NULL bo'lishi mumkin (kuryerga hali tarif
          // belgilanmagan). `cancelExtraCostLimit` buni xavfsiz ishlaydi,
          // lekin xato XABARIDA `null.toLocaleString()` 500 bilan qulardi —
          // ya'ni kuryer mijoz oldida turib tushunarsiz server xatosini
          // ko'rardi. Chegara bilan BIR XIL qiymatni ko'rsatamiz.
          const shown = Math.max(0, Number(courierTarif ?? 0) || 0);
          throw new ExtraCostLimitException(
            `Ortiqcha xarajat o'z xizmat haqqingizdan (${shown.toLocaleString('uz-UZ')} so'm) oshmasligi kerak. Maksimal: ${limit.max.toLocaleString('uz-UZ')} so'm`,
          );
        }
        const marketCashbox = await queryRunner.manager.findOne(CashEntity, {
          where: { cashbox_type: Cashbox_type.FOR_MARKET, user_id: marketId },
        });
        if (!marketCashbox) {
          throw new NotFoundException('Market cashbox not found');
        }
        const courierCashbox = await queryRunner.manager.findOne(CashEntity, {
          where: {
            cashbox_type: Cashbox_type.FOR_COURIER,
            user_id: currentUser.id,
          },
        });
        if (!courierCashbox) {
          throw new NotFoundException();
        }

        // ⚠️ ISBOT TEKSHIRUVI PUL HARAKATIDAN OLDIN.
        const extraCostProofs =
          await this.extraCostRequests.assertProofRequirement(
            extraCostPolicy,
            cancelOrderDto,
            currentUser.id,
          );

        if (
          extraCostDeferred &&
          (await this.extraCostRequests.hasOpenRequest(queryRunner, order.id))
        ) {
          throw new BadRequestException(
            "Bu buyurtmada allaqachon tasdiq kutayotgan qo'shimcha xarajat bor",
          );
        }

        let extraCostHistoryIds: {
          marketHistoryId: string;
          courierHistoryId: string;
        } | null = null;

        if (extraCostPolicy.mode === 'immediate') {
          extraCostHistoryIds = await this.extraCostApplier.applyInline(
            queryRunner,
            {
              marketCashbox,
              courierCashbox,
              orderId: order.id,
              amount: extraCost,
              comment: finalComment,
              createdBy: currentUser.id,
              marketId,
              courierId: currentUser.id,
            },
          );
          // Marketplace daftari uchun: bu ichki blokdan tashqarida kerak.
          appliedExtraCost = {
            amount: extraCost,
            marketHistoryId: extraCostHistoryIds.marketHistoryId,
          };
        }
        // `deferred` bo'lsa KASSAGA HECH NARSA YOZILMAYDI.

        createdExtraCostRequest = await this.extraCostRequests.record(queryRunner, {
          order,
          market,
          courier,
          policy: extraCostPolicy,
          amount: extraCost,
          actionType: ExtraCostAction.CANCEL,
          limitMax: limit.max,
          courierTariff: Number(courierTarif ?? 0),
          input: cancelOrderDto,
          proofs: extraCostProofs,
          historyIds: extraCostHistoryIds,
        });
      }

      Object.assign(order, {
        status: Order_status.CANCELLED,
        comment: finalComment,
        return_requested: false,
        cancelled_at: Date.now(),
      });
      await queryRunner.manager.save(order);
      // Almashtirish buyurtmasi bekor bo'ldi — eski buyurtma "qaytarish
      // kutilmoqda" ro'yxatida osilib qolmasin (audit orders-7).
      await this.releaseReplacementIfNotCollected(queryRunner.manager, order);

      /**
       * KECHIKKAN BELGILASH — shtraf/bonus daftariga yozuv.
       *
       * ⚠️ SOYA REJIMI: pulga TEGMAYDI. Shtraf POCHTA kuryeriga yoziladi,
       * amal qiluvchiga emas — kechikkan buyurtmani ko'pincha admin kuryer
       * nomidan belgilaydi.
       *
       * Sotuv tranzaksiyasi ICHIDA: sotuv rollback bo'lsa yozuv ham
       * yo'qolishi shart.
       */
      await this.courierPenalty.recordForOrder(queryRunner.manager, {
        order,
        markedAt: order.cancelled_at ?? Date.now(),
        actorId: currentUser.id,
      });


      // === MARKETPLACE: bekor qilish ===
      //
      // ⚠️ Qaror P4: bekorda YETKAZISH HAQQI OLINMAYDI. Faqat kuryerning
      // haqiqiy xarajati (`extra_cost`) marketplace hisobidan yechiladi
      // (qaror P6) — va u ham faqat kuryer mijoz yonigacha borgan bo'lsa.
      //
      // Shu bois ikki holat bor:
      //   · xarajat bor  → daftar yozuvi + pul hodisasi
      //   · xarajat yo'q → faqat holat hodisasi, daftarga TEGILMAYDI
      if (this.marketplaceSync.isMarketplaceOrder(order)) {
        if (appliedExtraCost) {
          await this.marketplaceSync.recordOrderMoneyEvent(
            queryRunner.manager,
            {
              order,
              event_type: MarketplaceEventType.PARCEL_CANCELLED,
              entry_type: MarketplaceLedgerEntryType.CANCEL,
              // Market kassasidan yechilgan summa — manfiy.
              ledger_amount: -appliedExtraCost.amount,
              cashbox_history_id: appliedExtraCost.marketHistoryId,
              money: computeCancelMoney({
                extra_cost: appliedExtraCost.amount,
                where_deliver: order.where_deliver,
              }),
              status: { from: previousStatus, to: 'CANCELLED' },
              actor: { type: 'courier' },
              note: cancelOrderDto?.comment ?? null,
            },
          );
        } else {
          await this.marketplaceSync.recordStatusEvent(queryRunner.manager, {
            order,
            event_type: MarketplaceEventType.PARCEL_CANCELLED,
            status: { from: previousStatus, to: 'CANCELLED' },
            actor: { type: 'courier' },
            note: cancelOrderDto?.comment ?? null,
          });
        }
      }

      // Operator earning ni o'chirish (agar sotilgan bo'lib, earning yaratilgan bo'lsa)
      if (order.operator_id) {
        const existingEarning = await queryRunner.manager.findOne(
          OperatorEarningEntity,
          { where: { order_id: order.id } },
        );
        if (existingEarning) {
          await queryRunner.manager.remove(
            OperatorEarningEntity,
            existingEarning,
          );
        }
      }

      const customer = await queryRunner.manager.findOne(UserEntity, {
        where: { id: order.customer_id },
        relations: ['district', 'district.region'],
      });

      const post = await queryRunner.manager.findOne(PostEntity, {
        where: { id: order?.post_id || '' },
        relations: ['courier'],
      });

      // ⚠️ Avval `group_type: Group_type.CANCEL || null` edi — O'LIK shart:
      // chapdagi qiymat bo'sh bo'lmagan satr, `||` hech qachon o'ngga
      // o'tmaydi. Niyat eski NULL qatorlarni qamrash edi; endi u
      // haqiqatan bajariladi (telegram-group.util.ts).
      const telegramGroup = await findMarketGroup(
        queryRunner.manager,
        marketId,
        Group_type.CANCEL,
      );

      // Bulk amalda har order uchun alohida xabar yuborilmaydi
      // ⚠️ Xabar matni SHU YERDA tayyorlanadi, yuborish esa commit'dan KEYIN
      // (pastda) — `await`siz. Avval Telegram javobi tranzaksiya ichida
      // kutilardi: buyurtma va kassa qatorlari qulfda turardi va Telegram
      // sekinlashsa har bir bekor qilish tizimni ushlab turardi (audit
      // integrations-8 / data-5).
      let cancelNotice: [string | null, string] | null = null;
      if (!options?.skipNotification) {
        cancelNotice = [
          telegramGroup?.group_id || null,
          `*❌ Buyurtma bekor qilindi!*\n\n` +
            `👤 *Mijoz:* ${customer?.name}\n` +
            `📞 *Telefon:* ${customer?.phone_number}\n` +
            `📍 *Manzil:* ${order.district?.region?.name || customer?.district?.region?.name || '-'}, ${order.district?.name || customer?.district?.name || '-'}\n\n` +
            `📦 *Buyurtmalar:*\n${order.items
              .map(
                (item, i) =>
                  `   ${i + 1}. ${item.product.name} — ${item.quantity} dona`,
              )
              .join('\n')}\n\n` +
            `💰 *Narxi:* ${this.formatPrice(order.total_price)} so'm\n` +
            `🕒 *Yaratilgan vaqti:* ${new Date(Number(order.created_at)).toLocaleString('uz-UZ')}\n\n` +
            `🚚 *Kurier:* ${post?.courier?.name || '-'}\n` +
            `📞 *Kurier bilan aloqa:* ${post?.courier?.phone_number || '-'}\n` +
            `👨‍💼 *Operator:* ${order.operator || '-'}\n\n` +
            `📝 *Izoh:* ${order.comment || '-'}\n`,
        ];
      }

      if (options?.inTransaction) await options.inTransaction(queryRunner);
      await queryRunner.commitTransaction();
      if (cancelNotice) this.sendGroupNoticeAfterCommit(...cancelNotice);
      // Marketga xabar — commit'dan KEYIN, `await`SIZ. Telegram sekin yoki
      // ishlamay qolsa ham sotuv oqimi TO'XTAMASLIGI kerak.
      this.extraCostRequests.notifyMarketAboutRequest(
        createdExtraCostRequest,
        courier?.name,
      );

      // Activity log
      this.activityLog.log({
        entity_type: 'order',
        entity_id: order.id,
        action: 'cancelled',
        old_value: { status: previousStatus },
        new_value: {
          order_number: order.order_number,
          status: Order_status.CANCELLED,
          comment: order.comment,
          extra_cost: extraCost || undefined,
        },
        description: `Buyurtma #${order.order_number} bekor qilindi — ${order.total_price} so'm${
          extraCost ? ` (qo'shimcha xarajat: ${extraCost} so'm)` : ''
        }`,
        user: currentUser,
      });

      await this.orderBotService.syncStatusButton(order.id);

      // Tashqi integratsiya bilan sinxronlash (async, kurierga halaqit bermaydi)
      this.integrationSyncService.queueStatusSync(
        order.id,
        'canceled',
        Order_status.WAITING,
        Order_status.CANCELLED,
      );

      return successRes({ id: order.id }, 200, 'Order canceled');
    } catch (error) {
      await queryRunner.rollbackTransaction();
      catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  async partlySold(
    user: JwtPayload,
    id: string,
    partlySoldDto: PartlySoldDto,
    options?: { bypassControlGuard?: boolean },
  ): Promise<object> {
    await this.assertControlAllowed(id, 'qisman sotish', options);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    /** MARKET kassasiga yozilgan oxirgi amal — marketplace daftari uchun. */
    let marketCashboxWrite: {
      history_id: string;
      delta: number;
    } | null = null;

    /**
     * MARKET kassasidan HAQIQATAN yechilgan ortiqcha xarajat.
     * `sellOrder` dagi bilan bir xil sabab: xarajat `applyInline` orqali
     * yoziladi va `marketCashboxWrite` uni ko'rmaydi.
     */
    let appliedExtraCost: { amount: number; marketHistoryId: string } | null =
      null;

    const updateCashbox = async (
      cashbox: CashEntity,
      operation: Operation_type,
      amount: number,
      sourceId: string,
      sourceType: Source_type,
      comment: string,
      createdBy: string,
    ) => {
      // ⚠️ ATOMIK — LOST UPDATE ga qarshi (bloker B1).
      //
      // Avval bu yerda `cashbox.balance += delta; save(cashbox)` turardi, ya'ni
      // «o'qi-o'zgartir-yoz». Ikki kuryer bitta marketning ikki BOSHQA
      // buyurtmasini bir vaqtda sotsa, ikkalasi bir xil balansni o'qib,
      // biri ikkinchisining kirimini jimgina O'CHIRIB yuborardi.
      //
      // `pessimistic_write` faqat BUYURTMA qatoriga qo'yiladi — kassa
      // `findOne` da hech qanday lock yo'q, ya'ni u himoyalanmagan edi.
      //
      // Endi balansni DB hisoblaydi va `balance_after` ham AYNAN
      // `RETURNING` dan olinadi.
      const delta = operation === Operation_type.INCOME ? amount : -amount;
      const res = await applyCashboxDelta(queryRunner.manager, {
        cashbox,
        delta,
        operation,
        source_type: sourceType,
        amount,
        source_id: sourceId,
        comment,
        created_by: createdBy,
      });
      if (cashbox.cashbox_type === Cashbox_type.FOR_MARKET) {
        marketCashboxWrite = { history_id: res.history_id, delta };
      }
      return res;
    };

    try {
      // Kechiktirilgan xarajat so'rovi (bo'lsa) — commit'dan KEYIN marketga
      // xabar yuborish uchun saqlanadi.
      let createdExtraCostRequest: ExtraCostRequestEntity | null = null;
      const { order_item_info, totalPrice, extraCost, comment } = partlySoldDto;

      // 1️⃣ Check order — avval lockni faqat order'ga qo'yamiz (PG FOR UPDATE outer join'ni rad etadi)
      const lockedOrder = await queryRunner.manager.findOne(OrderEntity, {
        where: { id, status: Order_status.WAITING },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedOrder)
        throw new NotFoundException('Order not found or not in Waiting status');
      // Relations'ni alohida yuklash
      const order = await queryRunner.manager.findOne(OrderEntity, {
        where: { id, status: Order_status.WAITING },
        relations: ['items', 'items.product', 'district', 'district.region'],
      });
      if (!order)
        throw new NotFoundException('Order not found or not in Waiting status');

      // Egalik tekshiruvi: faqat buyurtma biriktirilgan kurier qisman sota oladi
      await this.assertCourierOwnsOrder(queryRunner.manager, order, user);

      const customer = await queryRunner.manager.findOne(UserEntity, {
        where: { id: order.customer_id },
        relations: ['district', 'district.region'],
      });

      const post = await queryRunner.manager.findOne(PostEntity, {
        where: { id: order?.post_id || '' },
        relations: ['courier'],
      });

      const marketId = order.user_id;
      // 🔹 Eski total_price ni saqlab olamiz
      const oldTotalPrice = Number(order.total_price);

      // 2️⃣ Load items
      const oldOrderItems = await queryRunner.manager.find(OrderItemEntity, {
        where: { orderId: order.id },
      });

      // 🔹 Eski itemlarning original nusxasi
      const originalOldItems = oldOrderItems.map((i) => ({ ...i }));

      // 3️⃣ Get users & cashboxes
      const [market, marketCashbox, courier, courierCashbox] =
        await Promise.all([
          queryRunner.manager.findOne(UserEntity, {
            where: { id: order.user_id, role: Roles.MARKET },
          }),
          queryRunner.manager.findOne(CashEntity, {
            where: {
              cashbox_type: Cashbox_type.FOR_MARKET,
              user_id: order.user_id,
            },
          }),
          queryRunner.manager.findOne(UserEntity, { where: { id: user.id } }),
          queryRunner.manager.findOne(CashEntity, {
            where: { cashbox_type: Cashbox_type.FOR_COURIER, user_id: user.id },
          }),
        ]);

      if (!market) throw new NotFoundException('Market not found');
      if (!marketCashbox)
        throw new NotFoundException('Market cashbox not found');
      if (!courier) throw new NotFoundException('Courier not found');
      if (!courierCashbox)
        throw new NotFoundException('Courier cashbox not found');

      // 4️⃣ Tariffs (admin oldindan belgilagan bo'lsa, shuni ishlatamiz)
      /**
       * ⚠️ QARZ QARORI QULFLANGAN QATORDAN o'qiladi.
       *
       * Quyida `autoPay` aynan shu balansga qarab marketning QARZINI
       * sotuv pulidan avtomatik yopadi. Balans qulfsiz o'qilsa, bir
       * marketning ikki BOSHQA buyurtmasi bir vaqtda sotilganda ikkalasi
       * ham AYNI qarzni ko'radi va uni IKKI MARTA yopadi — market
       * to'lamagan pulini «to'langan» deb oladi.
       *
       * `FOR UPDATE` faqat MARKET kassasini qulflaydi; kuryer kassasi
       * qulflanmaydi, shuning uchun qulf tartibi bo'yicha deadlock yo'q.
       */
      const lockedRows: Array<{ balance: string }> =
        await queryRunner.manager.query(
          `SELECT "balance" FROM "cash_box" WHERE "id" = $1 FOR UPDATE`,
          [marketCashbox.id],
        );
      const marketBalanceBefore = Number(
        lockedRows?.[0]?.balance ?? marketCashbox.balance,
      );
      // Xotiradagi nusxa ham eskirmasin.
      marketCashbox.balance = marketBalanceBefore;

      const marketTarif =
        order.market_tariff != null
          ? order.market_tariff
          : order.where_deliver === Where_deliver.CENTER
            ? market.tariff_center
            : market.tariff_home;

      const courierTarif =
        order.courier_tariff != null
          ? order.courier_tariff
          : order.where_deliver === Where_deliver.CENTER
            ? courier.tariff_center
            : courier.tariff_home;

      /**
       * QISMAN SOTUVDA CHEGARA — ilgari UMUMAN YO'Q EDI.
       *
       * Sotuv va bekor qilishda chegara bor edi, qisman sotuvda esa kuryer
       * ISTAGAN summani yozib market kassasidan yechib olardi. Qisman sotuv —
       * sotuvning bir turi, shuning uchun AYNI qoida qo'llanadi.
       */
      assertExtraCostWithinLimit(
        Number(extraCost ?? 0),
        sellExtraCostLimit({
          whereDeliver: order.where_deliver,
          tariffCenter: courier.tariff_center,
          tariffHome: courier.tariff_home,
        }),
        {
          tariffCenter: Number(courier.tariff_center ?? 0),
          tariffHome: Number(courier.tariff_home ?? 0),
        },
      );

      // 5️⃣ Common vars
      const price = Number(totalPrice);

      const finalComment = generateComment(
        order.comment || '',
        comment || '',
        extraCost || 0,
        ['Buyurtma arzonroqqa sotildi!'],
      );

      // 🧩 Jami sonlar solishtiriladi
      //
      // ⚠️ `Number(...)` MAJBURIY. `order_item_info` da `@ValidateNested`/
      // `@Type` yo'q (`partly-sold.dto.ts`), ya'ni elementlar xom holda
      // qoladi va `quantity` satr bo'lishi mumkin. U holda `0 + "1"` = `"01"`
      // (satr ulash) bo'lib, quyidagi `totalNewQty === totalOldQty` solishtiruvi
      // HECH QACHON to'g'ri bo'lmasdi — ya'ni yashirin chegirma darvozasi
      // jimgina o'chib qolardi. Manfiy dona ham soxta "kamayish" yasab,
      // aynan shu darvozani aylanib o'tardi.
      const qtyOf = (q: unknown) => Math.max(0, Math.trunc(Number(q) || 0));
      const totalOldQty = oldOrderItems.reduce(
        (acc, i) => acc + qtyOf(i.quantity),
        0,
      );
      const totalNewQty = order_item_info.reduce(
        (acc, i) => acc + qtyOf(i.quantity),
        0,
      );

      /**
       * ═══════════ YASHIRIN CHEGIRMA (aylanma yo'l) DARVOZASI ═══════════
       *
       * MUAMMO. Kuryer mahsulot sonini O'ZGARTIRMASDAN `totalPrice` ni
       * pasaytirsa, AYNAN qo'shimcha xarajat bilan bir xil pul natijasiga
       * erishadi: market kamroq oladi, kuryer esa farqni o'zida qoldiradi.
       * Lekin bu yo'lda hech qanday himoya YO'Q EDI:
       *
       *   `partly-sold.dto.ts` da `totalPrice` uchun faqat `@Min(0)` bor,
       *   YUQORI CHEGARA yo'q; `const price = Number(totalPrice)` esa uni
       *   to'g'ridan-to'g'ri ishlatadi; dona faqat `totalNewQty < totalOldQty`
       *   bo'lsagina kamaytiriladi.
       *
       * Ya'ni qo'shimcha xarajatga isbot va tasdiq qo'yilsa-yu, bu yo'l ochiq
       * qolsa, kuryerlar birinchi haftada shu yerga o'tadi va butun ish
       * BITTA `if` bilan aylanib o'tiladi.
       *
       * QAROR. Chegara + majburiy sabab/kategoriya + isbot + alohida audit
       * izi. Pul KECHIKTIRILMAYDI: buning uchun to'liq narxni kassaga yozib,
       * keyin farqni alohida qaytarish kerak bo'lardi — bu `to_be_paid`,
       * `paid_amount`, `autoPay`, `SELL_PROFIT` va operator daromadi hisobini
       * butunlay o'zgartiradi, ya'ni jonli sotuv matematikasini buzish xavfi.
       *
       * Dona KAMAYGAN bo'lsa bu qonuniy qisman sotuv — chegara qo'llanmaydi.
       */
      /**
       * ⚠️ `>=`, `===` EMAS.
       *
       * Dona KAMAYGAN bo'lsa — bu qonuniy qisman sotuv, narx ham tushishi
       * tabiiy, darvoza ishlamaydi.
       *
       * Lekin `===` bilan cheklansak, darvozani BITTA raqam bilan o'chirib
       * qo'yish mumkin edi: kuryer mahsulot sonini 1 dan 2 ga OSHIRIB
       * yuborsa, `totalNewQty > totalOldQty` bo'lib shart bajarilmasdi va
       * narxni istagancha tushirib yuborardi. Dona oshirish hech qanday
       * ta'sir ham qilmaydi — `order_item` faqat `totalNewQty < totalOldQty`
       * shoxida yangilanadi (:3403), ya'ni bu sof darvozadan qochish usuli.
       */
      const hiddenCut =
        totalNewQty >= totalOldQty
          ? Math.max(0, Math.trunc(oldTotalPrice - price))
          : 0;

      if (hiddenCut > 0) {
        /**
         * ⚠️ DARVOZA MARKET BAYROG'IGA BOG'LIQ — mustaqil emas.
         *
         * Buni siyosat orqali o'tkazish SHART, chunki narxni pasaytirib
         * sotish loyihada ATAYLAB qo'llab-quvvatlanadigan oqim:
         * `generateComment(..., ['Buyurtma arzonroqqa sotildi!'])` (:3316).
         * Bayroq o'chiq marketlarda (bugun HAMMASI) hech narsa o'zgarmasligi
         * kerak.
         *
         * ⚠️ `sellExtraCostLimit` BU YERDA ISHLATILMAYDI. U boshqa savolga
         * javob beradi — "kuryerga yo'l xarajati uchun qancha berish mumkin".
         * Uyga yetkazishda u har qanday summani TAQIQLAYDI
         * (`extra-cost-limit.util.ts:51-58` `forbiddenReason`), ya'ni uni
         * chegirmaga qo'llash mijoz bilan narx kelishilgan HAR BIR uyga
         * yetkazishni butunlay bloklardi. Markazga yetkazishda ham chegara
         * tarif farqi (masalan 5 000 so'm) bo'lib, 300 000 so'mlik
         * buyurtmadagi 30 000 lik qonuniy chegirmani rad etardi.
         *
         * v1 da yopiladigan narsa — chegirmaning KO'RINMASLIGI: sabab
         * majburiy bo'ladi va u activity-log'da alohida maydon sifatida
         * chiqadi. Summa chegarasi tasdiqlash oqimi bilan birga keladi.
         */
        const cutPolicy = resolveExtraCostPolicy({
          amount: hiddenCut,
          market,
          courier,
          // ⚠️ Marketplace buyurtmasida kechiktirish YO'Q — pul daftar bilan
        // BIR tranzaksiyada yozilishi shart (tasdiqlash yo'lida ilgak yo'q).
        isMarketplaceOrder: !!order.integration_id,
        actionType: ExtraCostAction.PRICE_CUT,
        });

        if (cutPolicy.requireProof && (!comment || !comment.trim())) {
          throw new BadRequestException(
            "Mahsulot soni o'zgarmasdan narx pasaytirilganda sabab yozish " +
              `shart (${hiddenCut.toLocaleString('uz-UZ')} so'm chegirma)`,
          );
        }
      }

      // 6️⃣ Update items (faqat kamaygan holatda)
      if (totalNewQty < totalOldQty) {
        for (const oldItem of oldOrderItems) {
          const dtoItem = order_item_info.find(
            (i) => i.product_id === oldItem.productId,
          );
          if (!dtoItem)
            throw new NotFoundException(
              `Product not found in request: ${oldItem.productId}`,
            );

          // faqat kamaygan bo‘lsa ayiramiz
          if (dtoItem.quantity < oldItem.quantity) {
            oldItem.quantity = dtoItem.quantity;
            await queryRunner.manager.save(oldItem);
          }
        }
      }

      // 7️⃣ Cashbox logikasi — `sellOrder` bilan BIR XIL util.
      //
      // ⚠️ Yo'nalish `narx − tarif` ishorasidan hosil qilinadi. Avval bu
      // yerda `sellOrder` dagi to'rt shoxning aynan nusxasi turardi va
      // kuryer tarifi > narx > market tarifi bo'lganda market oyog'i manfiy
      // `EXPENSE` bo'lib, qisman sotuv ham yiqilardi.
      // Batafsil: `sell-cashbox-legs.util.ts`.
      const legs = computeSellCashboxLegs({
        price,
        marketTariff: marketTarif,
        courierTariff: courierTarif,
      });
      const legComment =
        legs.kind === 'zero'
          ? `0 so‘mlik mahsulot qisman sotuvi`
          : legs.kind === 'below_tariff'
            ? `${price} so‘mlik mahsulot qisman sotuvi`
            : finalComment;

      // Tartib muhim: MARKET birinchi — `marketCashboxWrite` langari.
      await updateCashbox(
        marketCashbox,
        legs.market.operation,
        legs.market.amount,
        order.id,
        Source_type.SELL,
        legComment,
        courier.id,
      );
      await updateCashbox(
        courierCashbox,
        legs.courier.operation,
        legs.courier.amount,
        order.id,
        Source_type.SELL,
        legComment,
        courier.id,
      );

      // 8️⃣ Order update
      const netToBePaid = legs.to_be_paid; // target summa o'zgarmaydi
      const currentPaid = Math.min(
        Math.max(Number(order.paid_amount) || 0, 0),
        netToBePaid,
      );
      const remainingBeforeDebt = netToBePaid - currentPaid;
      const debtBeforeSale =
        marketBalanceBefore < 0 ? Math.abs(marketBalanceBefore) : 0;

      const autoPay = Math.min(remainingBeforeDebt, debtBeforeSale);
      const paidAfter = Math.min(netToBePaid, currentPaid + autoPay);
      const remainingAfter = netToBePaid - paidAfter;

      Object.assign(order, {
        status:
          remainingAfter === 0 && paidAfter > 0
            ? Order_status.PAID
            : paidAfter > 0
              ? Order_status.PARTLY_PAID
              : Order_status.SOLD,
        to_be_paid: netToBePaid,
        /**
         * ⚠️ `sellOrder` bilan BIR XIL — qisman sotuv ham xuddi o'sha
         * 4 ta CASE nusxasiga ega. Biri tuzatilib ikkinchisi qolsa
         * tafovut qayta to'planardi.
         *
         * `total_price` bu yerda YANGI (kamaytirilgan) narx — shuning
         * uchun `price` ishlatiladi, `order.total_price` emas: u hali
         * eski qiymatda turibdi.
         */
        market_net: computeMarketSettlement({
          total_price: price,
          market_tariff: marketTarif,
          extra_cost_net: order.extra_cost_net,
        }),
        paid_amount: paidAfter,
        // ⚠️ `sellOrder` bilan bir xil sabab — sinxron qoladi.
        market_settled: paidAfter,
        total_price: price,
        // Asl summani saqlaymiz — rollback'da total_price aynan shundan tiklanadi
        // (dona kamaymay faqat narx tushgan holatda "bola" order bo'lmaydi).
        original_total_price: order.original_total_price ?? oldTotalPrice,
        comment: finalComment,
        product_quantity: totalNewQty,
        sold_at: order.sold_at ?? Date.now(),
        cancelled_at: null,
        return_requested: false,
        // Sotilgan paytdagi tariflarni saqlash (tarix uchun)
        market_tariff: order.market_tariff ?? marketTarif,
        courier_tariff: order.courier_tariff ?? courierTarif,
      });
      await queryRunner.manager.save(order);

      /**
       * KECHIKKAN BELGILASH — shtraf/bonus daftariga yozuv (qisman sotuv).
       *
       * ⚠️ `sold_at` yuqorida `order.sold_at ?? Date.now()` bilan
       * qo'yiladi, ya'ni BIRINCHI belgilash vaqti saqlanadi. Shu ataylab:
       * bir buyurtma bir necha marta qisman sotilsa, kechikish BIRINCHI
       * harakatga qarab o'lchanadi — keyingi chaqiruvlar
       * `UQ_CP_ENTRY_ORDER_REASON` indeksiga urilib jim o'tadi.
       */
      await this.courierPenalty.recordForOrder(queryRunner.manager, {
        order,
        markedAt: order.sold_at ?? Date.now(),
        actorId: user.id,
      });


      // === Operator earning hisoblash (partlySold) ===
      if (order.operator_id) {
        const operatorUserPs = await queryRunner.manager.findOne(UserEntity, {
          where: { id: order.operator_id },
        });
        const commValPs = Number(operatorUserPs?.commission_value ?? 0);
        if (operatorUserPs?.commission_type && commValPs > 0) {
          // Butun so'mga yaxlitlanadi (audit data-9).
          const earningAmount: number = Math.round(
            operatorUserPs.commission_type === Commission_type.PERCENT
              ? (Number(price) * commValPs) / 100
              : commValPs,
          );

          const existingEarning = await queryRunner.manager.findOne(
            OperatorEarningEntity,
            { where: { order_id: order.id } },
          );
          if (existingEarning) {
            existingEarning.amount = earningAmount;
            await queryRunner.manager.save(existingEarning);
          } else {
            const earning = new OperatorEarningEntity();
            earning.operator_id = order.operator_id;
            earning.order_id = order.id;
            earning.market_id = order.user_id;
            earning.amount = earningAmount;
            await queryRunner.manager.save(OperatorEarningEntity, earning);
          }
        }
      }

      // 9️⃣ Extra cost
      // ⚠️ `Math.trunc` SHART — kassa ustunlari `bigint`, kasr INSERT xatosi.
      const parsedExtraCost = extraCost
        ? Math.trunc(Number(String(extraCost).replace(/[^\d.-]/g, '')))
        : 0;

      if (parsedExtraCost > 0) {
        const extraCostPolicy = resolveExtraCostPolicy({
          amount: parsedExtraCost,
          market,
          courier,
          // ⚠️ Marketplace buyurtmasida kechiktirish YO'Q — pul daftar bilan
        // BIR tranzaksiyada yozilishi shart (tasdiqlash yo'lida ilgak yo'q).
        isMarketplaceOrder: !!order.integration_id,
        actionType: ExtraCostAction.PARTLY_SOLD,
        });

        // ⚠️ ISBOT TEKSHIRUVI PUL HARAKATIDAN OLDIN.
        const extraCostProofs =
          await this.extraCostRequests.assertProofRequirement(
            extraCostPolicy,
            partlySoldDto,
            courier.id,
          );

        if (
          extraCostPolicy.mode === 'deferred' &&
          (await this.extraCostRequests.hasOpenRequest(queryRunner, order.id))
        ) {
          throw new BadRequestException(
            "Bu buyurtmada allaqachon tasdiq kutayotgan qo'shimcha xarajat bor",
          );
        }

        let extraCostHistoryIds: {
          marketHistoryId: string;
          courierHistoryId: string;
        } | null = null;

        if (extraCostPolicy.mode === 'immediate') {
          // ⚠️ Xarajat FAQAT OTA buyurtmaga yoziladi (`order.id`). Ajralib
          // chiqadigan CANCELLED bola buyurtma hech qanday kassa yozuvi
          // olmaydi — aks holda bitta xarajat ikki marta sanalardi.
          extraCostHistoryIds = await this.extraCostApplier.applyInline(
            queryRunner,
            {
              marketCashbox,
              courierCashbox,
              orderId: order.id,
              amount: parsedExtraCost,
              comment: finalComment,
              createdBy: courier.id,
              marketId: order.user_id,
              courierId: courier.id,
            },
          );
          // Marketplace daftari uchun: bu ichki blokdan tashqarida kerak.
          appliedExtraCost = {
            amount: parsedExtraCost,
            marketHistoryId: extraCostHistoryIds.marketHistoryId,
          };
        }
        // `deferred` bo'lsa KASSAGA HECH NARSA YOZILMAYDI.

        createdExtraCostRequest = await this.extraCostRequests.record(queryRunner, {
          order,
          market,
          courier,
          policy: extraCostPolicy,
          amount: parsedExtraCost,
          actionType: ExtraCostAction.PARTLY_SOLD,
          limitMax: sellExtraCostLimit({
            whereDeliver: order.where_deliver,
            tariffCenter: courier.tariff_center,
            tariffHome: courier.tariff_home,
          }).max,
          courierTariff: Number(courierTarif ?? 0),
          input: partlySoldDto,
          proofs: extraCostProofs,
          historyIds: extraCostHistoryIds,
        });
      }

      // === MARKETPLACE: qisman sotuv ===
      //
      // ⚠️ Qaror O2: tashqariga BITTA O'ZGARTIRILGAN buyurtma ko'rinadi.
      // PCS ichida ota/bola modeli qoladi, lekin marketplace ikkinchi
      // buyurtma yaratmaydi — u `PARTLY_DELIVERED` holatiga o'tadi va
      // yetkazilgan/qaytgan summalarni oladi.
      //
      // ⚠️ Bugungi oqimda bu hodisa `completed` deb TO'LIQ ASL NARXDA
      // ketardi — ya'ni har qisman sotuv marketplace hisobini oshirib
      // yuborardi (reja §15 #20).
      if (this.marketplaceSync.isMarketplaceOrder(order) && marketCashboxWrite) {
        const w = marketCashboxWrite as { history_id: string; delta: number };
        // `deferred` bo'lsa pul HALI yechilmagan → 0.
        const chargedExtra = appliedExtraCost?.amount ?? 0;
        await this.marketplaceSync.recordOrderMoneyEvent(queryRunner.manager, {
          order,
          event_type: MarketplaceEventType.PARCEL_PARTLY_DELIVERED,
          entry_type: MarketplaceLedgerEntryType.SALE,
          // Sotuv kirimi MINUS haqiqatan yechilgan xarajat — invariant
          // `SUM(daftar) == kassa balansi` shu bilan saqlanadi.
          ledger_amount: w.delta - chargedExtra,
          /**
           * ⚠️ LANGAR — MARKET kassasiga OXIRGI yozilgan qator.
           *
           * Daftar yozuvining `balance_after` i aynan shu qatordan o'qiladi
           * (`resolveBalanceAfter`). Xarajat sotuvdan KEYIN yoziladi, ya'ni
           * sotuv qatorining `balance_after` i eskirgan bo'ladi: hodisada
           * 300 000 ketardi-yu, kassada 285 000 turardi. Mock buni
           * `LEDGER_DRIFT` deb ushladi.
           */
          cashbox_history_id: appliedExtraCost?.marketHistoryId ?? w.history_id,
          money: computePartlyDeliveredMoney({
            delivered_amount: price,
            returned_amount: Math.max(oldTotalPrice - price, 0),
            beepost_fee: marketTarif,
            extra_cost: chargedExtra,
            where_deliver: order.where_deliver,
          }),
          status: { from: Order_status.WAITING, to: 'PARTLY_DELIVERED' },
          actor: { type: 'courier' },
        });
      }

      // === MOLIYAVIY TAROZI: pochta foydasi (sellOrder bilan bir xil) ===
      // Qisman sotuv ham yetkazib berish — pochta foydasi (marketTarif −
      // courierTarif) global moliyaviy balansga yoziladi. Avval bu yo'q edi:
      // partlySold foydani yozmasdi-yu, rollback esa uni ayirardi (balans
      // nomutanosibligi). Endi sellOrder bilan to'liq simmetrik.
      const sellProfitPs = marketTarif - courierTarif;
      if (sellProfitPs !== 0) {
        const balanceBeforePs = await calculateFinancialBalance(
          queryRunner.manager,
        );
        // foyda allaqachon kassa balanslarida aks etgan → balance_after = before
        const balanceAfterPs = balanceBeforePs;
        await queryRunner.manager.save(
          queryRunner.manager.create(FinancialBalanceHistoryEntity, {
            amount: sellProfitPs,
            balance_before: balanceAfterPs - sellProfitPs,
            balance_after: balanceAfterPs,
            source_type: FinancialSource_type.SELL_PROFIT,
            order_id: order.id,
            related_user_id: marketId,
            comment: `Buyurtma #${order.order_number} — qisman sotuv pochta foydasi: ${sellProfitPs} so'm`,
            created_by: user.id,
          }),
        );
      }

      // ⚠️ Avval `group_type: Group_type.CANCEL || null` edi — O'LIK shart:
      // chapdagi qiymat bo'sh bo'lmagan satr, `||` hech qachon o'ngga
      // o'tmaydi. Niyat eski NULL qatorlarni qamrash edi; endi u
      // haqiqatan bajariladi (telegram-group.util.ts).
      const telegramGroup = await findMarketGroup(
        queryRunner.manager,
        marketId,
        Group_type.CANCEL,
      );
      // ⚠️ Telegram xabarlari shu yerda YIG'ILADI va commit'dan KEYIN
      // `await`siz yuboriladi (audit integrations-8 / data-5): avval ular
      // buyurtma va kassa qatorlari qulfda turganda kutilardi.
      const groupNotices: Array<[string | null, string]> = [];

      // 🔟 ✅ To‘g‘rilangan cancel order logikasi
      if (totalNewQty < totalOldQty) {
        const cancelledItems = originalOldItems
          .map((oldItem) => {
            const dtoItem = order_item_info.find(
              (i) => i.product_id === oldItem.productId,
            );
            if (!dtoItem) return null;
            const diff = oldItem.quantity - dtoItem.quantity;
            return diff > 0
              ? { productId: oldItem.productId, quantity: diff }
              : null;
          })
          .filter(
            (item): item is { productId: string; quantity: number } =>
              item !== null,
          );

        if (cancelledItems.length > 0) {
          const cancelledQty = cancelledItems.reduce(
            (acc, i) => acc + i.quantity,
            0,
          );

          // 🧮 Eski va yangi total_price farqi — bekor qilingan summa
          const cancelledTotalPrice = oldTotalPrice - Number(price);

          /**
           * ⚠️ SHTRAF BU YERGA ULANMAYDI — ATAYLAB.
           *
           * Bu bola buyurtma qisman sotuvning HISOB BO'LINISHI, kuryerning
           * alohida harakati EMAS: ayni posilka, ayni pochta, ayni kuryer.
           * Ota buyurtma yuqorida allaqachon `late_mark` yozuvini oldi.
           * Bu yerga ham ulansa bitta jismoniy posilka uchun shtraf IKKI
           * MARTA yozilardi (indeks ham to'smaydi — `order_id` boshqa).
           */
          const cancelledOrder = queryRunner.manager.create(OrderEntity, {
            user_id: order.user_id,
            customer_id: order.customer_id,
            comment: 'Qisman bekor qilingan mahsulotlar',
            total_price: cancelledTotalPrice, // ✅ to‘g‘ri qiymat
            to_be_paid: 0,
            where_deliver: order.where_deliver,
            status: Order_status.CANCELLED,
            cancelled_at: Date.now(),
            qr_code_token: generateCustomToken(),
            parent_order_id: id,
            product_quantity: cancelledQty,
            post_id: order.post_id,
          });
          await queryRunner.manager.save(cancelledOrder);

          for (const item of cancelledItems) {
            await queryRunner.manager.save(
              queryRunner.manager.create(OrderItemEntity, {
                productId: item.productId,
                quantity: item.quantity,
                orderId: cancelledOrder.id,
              }),
            );
          }

          const canceled = await queryRunner.manager.findOne(OrderEntity, {
            where: { id: cancelledOrder.id },
            relations: ['items', 'items.product'],
          });

          groupNotices.push([
            telegramGroup?.group_id || null,
            `*⚠️❌ Qisman bekor qilindi!*\n\n` +
              `👤 *Mijoz:* ${customer?.name}\n` +
              `📞 *Telefon:* ${customer?.phone_number}\n` +
              `📍 *Manzil:* ${order.district?.region?.name || customer?.district?.region?.name || '-'}, ${order.district?.name || customer?.district?.name || '-'}\n\n` +
              `📦 *Buyurtmalar:*\n${canceled?.items
                .map(
                  (item, i) =>
                    `   ${i + 1}. ${item.product.name} — ${item.quantity} dona`,
                )
                .join('\n')}\n\n` +
              `💰 *Narxi:* ${canceled?.total_price} so‘m\n` +
              `🕒 *Yaratilgan vaqti:* ${new Date(Number(canceled?.created_at)).toLocaleString('uz-UZ')}\n\n` +
              `🚚 *Kurier:* ${post?.courier?.name || '-'}\n` +
              `📞 *Kurier bilan aloqa:* ${post?.courier?.phone_number || '-'}\n` +
              `👨‍💼 *Operator:* ${order.operator || '-'}\n\n` +
              `📝 *Izoh:* ${canceled?.comment || '-'}\n`,
          ]);
        }
      }

      groupNotices.push([
        telegramGroup?.group_id || null,
        `*⚠️ Buyurtma arzonroq sotildi!*\n\n` +
          `👤 *Mijoz:* ${customer?.name}\n` +
          `📞 *Telefon:* ${customer?.phone_number}\n` +
          `📍 *Manzil:* ${order.district?.region?.name || customer?.district?.region?.name || '-'}, ${order.district?.name || customer?.district?.name || '-'}\n\n` +
          `📦 *Buyurtmalar:*\n${order.items
            .map(
              (item, i) =>
                `   ${i + 1}. ${item.product.name} — ${item.quantity} dona`,
            )
            .join('\n')}\n\n` +
          `💰 *Oldingi narxi:* ${oldTotalPrice} so'm\n` +
          `💰 *Sotilgan narxi:* ${order.total_price} so'm\n` +
          `🕒 *Yaratilgan vaqti:* ${new Date(Number(order.created_at)).toLocaleString('uz-UZ')}\n\n` +
          `🚚 *Kurier:* ${post?.courier?.name || '-'}\n` +
          `📞 *Kurier bilan aloqa:* ${post?.courier?.phone_number || '-'}\n` +
          `👨‍💼 *Operator:* ${order.operator || '-'}\n\n` +
          `📝 *Izoh:* ${order.comment || '-'}\n`,
      ]);

      await queryRunner.commitTransaction();
      for (const notice of groupNotices) {
        this.sendGroupNoticeAfterCommit(...notice);
      }
      // Marketga xabar — commit'dan KEYIN, `await`SIZ. Telegram sekin yoki
      // ishlamay qolsa ham sotuv oqimi TO'XTAMASLIGI kerak.
      this.extraCostRequests.notifyMarketAboutRequest(
        createdExtraCostRequest,
        courier?.name,
      );
      this.activityLog.log({
        entity_type: 'order',
        entity_id: order.id,
        action: 'partly_sold',
        old_value: { status: Order_status.WAITING },
        new_value: {
          order_number: order.order_number,
          status: order.status,
          total_price: order.total_price,
          paid_amount: order.paid_amount,
          extra_cost: parsedExtraCost || undefined,
          // Yashirin chegirma (dona o'zgarmay narx tushirilgan) — alohida
          // ko'rinishi SHART, aks holda u qo'shimcha xarajat bilan bir xil
          // pul natijasini berib, jurnalda hech qanday iz qoldirmaydi.
          hidden_price_cut: hiddenCut || undefined,
        },
        description: `Buyurtma #${order.order_number} qisman sotildi — ${order.total_price} so'm (${orderStatusUz(order.status)})${
          parsedExtraCost
            ? ` (qo'shimcha xarajat: ${parsedExtraCost} so'm)`
            : ''
        }${hiddenCut ? ` (narx pasaytirildi: ${hiddenCut} so'm)` : ''}`,
        user,
      });
      await this.orderBotService.syncStatusButton(order.id);

      // Tashqi integratsiya bilan sinxronlash (async, kurierga halaqit bermaydi).
      // PAID/PARTLY_PAID → 'paid', aks holda 'sold' (sellOrder bilan bir xil mantiq).
      const partlySyncAction = [
        Order_status.PAID,
        Order_status.PARTLY_PAID,
      ].includes(order.status)
        ? 'paid'
        : 'sold';
      this.integrationSyncService.queueStatusSync(
        order.id,
        partlySyncAction,
        Order_status.WAITING,
        order.status,
      );

      return successRes({}, 200, 'Order qisman sotildi');
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Buyurtmaga yozilgan qo'shimcha xarajatni (EXTRA_COST) berilgan kassada
   * IDEMPOTENT tarzda teskari qaytaradi.
   *
   * Eski mantiq `Math.abs(order.updated_at - history.created_at) <= 5000` vaqt
   * oynasiga tayanardi — bu deyarli hech qachon ishlamasdi (har save updated_at'ni
   * surardi), ba'zan esa noto'g'ri ishlardi. Yangi mantiq net-balansga tayanadi:
   *
   *   net = SUM(EXTRA_COST chiqim) − SUM(CORRECTION kirim)   [shu kassa, shu order]
   *
   * net > 0 bo'lsa, aynan o'sha (hali qaytarilmagan) miqdor qaytariladi va
   * CORRECTION kirim yoziladi. Takroriy rollback'da net=0 bo'lib, ikkilamchi
   * qaytarish bo'lmaydi; qayta-bekor qilingach yana qaytarish mumkin bo'ladi.
   * (cashbox_history'da CORRECTION+INCOME yozuvlari faqat shu teskari qaytarish
   *  uchun ishlatiladi — sotuv/bekor farqi reversiyasi esa CORRECTION+EXPENSE.)
   *
   * Qaytarilgan miqdorni (>= 0) qaytaradi.
   */
  private async reverseExtraCostForCashbox(
    queryRunner: QueryRunner,
    orderId: string,
    cashbox: CashEntity,
    user: JwtPayload,
    comment: string,
  ): Promise<{ net: number; history_id: string | null }> {
    const appliedRaw = await queryRunner.manager
      .createQueryBuilder(CashboxHistoryEntity, 'h')
      .select('COALESCE(SUM(h.amount), 0)', 'sum')
      .where('h.source_id = :orderId', { orderId })
      .andWhere('h.cashbox_id = :cid', { cid: cashbox.id })
      .andWhere('h.source_type = :st', { st: Source_type.EXTRA_COST })
      .andWhere('h.operation_type = :op', { op: Operation_type.EXPENSE })
      .getRawOne<{ sum: string }>();

    const reversedRaw = await queryRunner.manager
      .createQueryBuilder(CashboxHistoryEntity, 'h')
      .select('COALESCE(SUM(h.amount), 0)', 'sum')
      .where('h.source_id = :orderId', { orderId })
      .andWhere('h.cashbox_id = :cid', { cid: cashbox.id })
      .andWhere('h.source_type = :st', { st: Source_type.CORRECTION })
      .andWhere('h.operation_type = :op', { op: Operation_type.INCOME })
      .getRawOne<{ sum: string }>();

    const applied = Number(appliedRaw?.sum) || 0;
    const reversed = Number(reversedRaw?.sum) || 0;
    const net = applied - reversed;
    if (net <= 0) return { net: 0, history_id: null };

    // ⚠️ ATOMIK (bloker B1) — balansni DB hisoblaydi, `balance_after` ham
    // `RETURNING` dan olinadi.
    const res = await applyCashboxDelta(queryRunner.manager, {
      cashbox,
      delta: net,
      operation: Operation_type.INCOME,
      source_type: Source_type.CORRECTION,
      amount: net,
      source_id: orderId,
      comment,
      created_by: user.id,
    });
    /**
     * ⚠️ `extra_cost_net` BU YERDA O'ZGARTIRILMAYDI — ATAYLAB.
     *
     * Avval bu yerda xom `UPDATE "order" SET extra_cost_net = ...`
     * turardi va u ISHLAMASDI: `rollbackOrderToWaiting` oxirida
     * `save(order)` (:5140) entity'ning ESKI qiymatini ustiga yozib
     * yuborardi. Sotuv yo'lida bunday muammo yo'q, chunki u yerda
     * `save(order)` xarajat yozuvidan OLDIN bajariladi.
     *
     * Shuning uchun rollback `net` ni qaytarib oladi va `order`
     * entity'sini O'ZI tuzatadi — saqlash bitta joydan ketadi.
     */

    /**
     * ⚠️ Langar QAYTARILADI. Marketplace buyurtmasida bu pul harakati
     * yordamchi daftarda ham aks etishi SHART: aks holda kassa 0 ga
     * qaytadi-yu, daftarda `-extra_cost` abadiy qolib ketadi va
     * sotuvchining qoldig'i shu summaga kam to'lanadi.
     */
    return { net, history_id: res.history_id };
  }

  /**
   * ⚠️ ELCHI QOLGAN QISMLARI — QO'SHILISH FAQAT ELCHI SIGNALI BO'YICHA.
   *
   * Elchi sotuvni orqaga qaytarganda qolgan qismni asl posilkaga o'zi qo'shadi
   * yoki qo'shmaydi (masalan bekorlar pochtasiga solingan, lekin hali
   * jo'natilmagan qismni qo'shmaydi — Rizo'ga bu bosqichda hodisa ham
   * kelmaydi). Qaysi biri qo'shilgani faqat `merged` hodisasidan ma'lum
   * (Elchi hamkor hujjati §6.5.4). Rizo holatdan taxmin qilsa (`CANCELLED` →
   * qo'shiladi) ikki tizim ajraladi.
   *
   * Shuning uchun buyurtma Elchi boshqaruvida bo'lsa (`control_owner='elchi'`)
   * Elchi qolgan qismi (`elchi_shipment.remainder_of_shipment_id`) faqat
   * `elchi_status='merged'` bo'lsa qo'shiladi; qolganlari ajratiladi
   * (`partial_detached_at`). `merged` rollbackdan keyin kechikib kelsa
   * `mergeDetachedElchiChild` qo'shadi; webhook yo'qolsa solishtiruv
   * signalni tiklaydi (`ElchiReconcileService`).
   *
   * Boshqaruv Rizo'da bo'lsa (o'z qisman sotuvi yoki boshqaruv qaytarib
   * olingan) — avvalgi qoida: `CANCELLED` bola qo'shiladi.
   *
   * @returns qo'shilMAYDIGAN (signalsiz) Elchi bolalari id'lari.
   */
  private async elchiUnmergedChildren(
    queryRunner: QueryRunner,
    order: OrderEntity,
    candidates: OrderEntity[],
  ): Promise<Set<string>> {
    if (!candidates.length) return new Set();
    if (
      String(order.control_owner ?? '')
        .trim()
        .toLowerCase() !== 'elchi'
    ) {
      return new Set();
    }
    const rows = (await queryRunner.query(
      `SELECT order_id, elchi_status FROM elchi_shipment
        WHERE order_id = ANY($1) AND remainder_of_shipment_id IS NOT NULL`,
      [candidates.map((child) => child.id)],
    )) as Array<{ order_id: string; elchi_status: string | null }>;
    return new Set(
      (rows ?? [])
        .filter(
          (row) =>
            String(row.elchi_status ?? '')
              .trim()
              .toLowerCase() !== 'merged',
        )
        .map((row) => row.order_id),
    );
  }

  /**
   * KECHIKKAN `merged` — rollback Elchi qolgan qismini signalsiz ajratgan
   * (`partial_detached_at`), keyin Elchi uni asl posilkaga qo'shganini aytdi.
   * Bola hali kuryerda (`CANCELLED`), asl buyurtma `WAITING` bo'lsa —
   * `mergePartialChildrenBack` dagidek qo'shiladi: mahsulotlar qaytadi, narx
   * va dona qo'shiladi, bola soft-delete. Aks holda sabab qaytadi
   * (chaqiruvchi nomuvofiqlik belgilaydi).
   */
  async mergeDetachedElchiChild(
    childOrderId: string,
  ): Promise<{ merged: true } | { merged: false; reason: string }> {
    return this.dataSource.transaction(async (m) => {
      const child = await m.findOne(OrderEntity, {
        where: { id: childOrderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!child?.parent_order_id) {
        return { merged: false, reason: 'bola buyurtma topilmadi' };
      }
      if (
        child.status !== Order_status.CANCELLED ||
        child.partial_detached_at == null
      ) {
        return {
          merged: false,
          reason:
            child.status !== Order_status.CANCELLED
              ? `bola buyurtma holati: ${child.status}`
              : 'bola buyurtma ajratilmagan',
        };
      }
      const parent = await m.findOne(OrderEntity, {
        where: { id: child.parent_order_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!parent || parent.status !== Order_status.WAITING) {
        return {
          merged: false,
          reason: `asl buyurtma holati: ${parent?.status ?? 'topilmadi'}`,
        };
      }

      const parentItems = await m.find(OrderItemEntity, {
        where: { orderId: parent.id },
      });
      const childItems = await m.find(OrderItemEntity, {
        where: { orderId: child.id },
      });
      for (const ci of childItems) {
        const parentIt = parentItems.find(
          (it) => it.productId === ci.productId,
        );
        if (parentIt) {
          parentIt.quantity = Number(parentIt.quantity) + Number(ci.quantity);
          await m.save(parentIt);
        } else {
          const recreated = await m.save(
            m.create(OrderItemEntity, {
              productId: ci.productId,
              quantity: Number(ci.quantity),
              orderId: parent.id,
            }),
          );
          parentItems.push(recreated);
        }
      }
      await m.update(
        OrderEntity,
        { id: parent.id },
        {
          total_price:
            (Number(parent.total_price) || 0) +
            (Number(child.total_price) || 0),
          product_quantity:
            (Number(parent.product_quantity) || 0) +
            (Number(child.product_quantity) || 0),
        },
      );
      await m.softDelete(OrderEntity, { id: child.id });
      this.logger.log(
        `Elchi qolgan qismi kechikib qo'shildi: child=${child.id} parent=${parent.id}`,
      );
      return { merged: true };
    });
  }

  /**
   * Qisman sotilgan buyurtma rollback qilinganda undan ajratilgan "bola"
   * (CANCELLED, parent_order_id=order.id) buyurtmalarni asosiy buyurtmaga QAYTA
   * BIRLASHTIRADI — narx, dona va itemlar tiklanadi, bola order soft-delete
   * qilinadi.
   *
   * Asl narx alohida saqlanmaydi — u parent.total_price + SUM(bola.total_price)
   * orqali to'liq tiklanadi (partlySold: bola.total_price = oldTotalPrice − price).
   *
   * XAVFSIZLIK:
   *  - Faqat status hali CANCELLED bo'lgan bolalar birlashtiriladi. Agar bola
   *    allaqachon pochtaga yuborilgan (CANCELLED_SENT)/yopilgan (CLOSED) bo'lsa —
   *    tegmaymiz (boshqa oqimni buzmaslik uchun), faqat uning summasi ota
   *    buyurtmaning tiklangan narxidan ayiriladi (`partial_detached_at`).
   *  - Bola HARD delete emas, SOFT delete qilinadi (audit izi saqlanadi,
   *    barcha so'rovlardan avtomatik chiqib ketadi). Item rivojiga tegmaymiz
   *    (ularni hech bir agregatsiya order'siz sanamaydi — tekshirildi).
   *  - Qisman sotuvsiz oddiy buyurtmalarda bola bo'lmaydi → bu funksiya no-op.
   *  - Eski ma'lumotdagi bir nechta bola ham qo'llab-quvvatlanadi.
   *  - ELCHI boshqaruvidagi buyurtmada (`control_owner='elchi'`) Elchi qolgan
   *    qismi faqat Elchi uni HAQIQATAN qo'shgan bo'lsa (`merged` signali)
   *    qo'shiladi — `elchiUnmergedChildren` ga qarang.
   *
   * `order` obyektining total_price/product_quantity maydonlari shu yerda
   * o'zgartiriladi, lekin saqlash chaqiruvchidagi `save(order)` ga qoldiriladi.
   * Birlashtirilgan bolalar sonini qaytaradi.
   */
  private async mergePartialChildrenBack(
    queryRunner: QueryRunner,
    order: OrderEntity,
  ): Promise<number> {
    const cancelledChildren = await queryRunner.manager.find(OrderEntity, {
      where: {
        parent_order_id: order.id,
        status: Order_status.CANCELLED,
      },
    });
    const unmergedElchi = await this.elchiUnmergedChildren(
      queryRunner,
      order,
      cancelledChildren,
    );
    const children = cancelledChildren.filter(
      (child) => !unmergedElchi.has(child.id),
    );

    let restoredChildPrice = 0;
    let restoredQty = 0;

    // 1) Dona kamaytirilgan holat: "bola"(lar)dan itemlar va dona tiklanadi.
    if (children.length) {
      const parentItems = await queryRunner.manager.find(OrderItemEntity, {
        where: { orderId: order.id },
      });
      const parentItemByProduct = new Map<string, OrderItemEntity>();
      for (const it of parentItems) parentItemByProduct.set(it.productId, it);

      for (const child of children) {
        restoredChildPrice += Number(child.total_price) || 0;
        restoredQty += Number(child.product_quantity) || 0;

        const childItems = await queryRunner.manager.find(OrderItemEntity, {
          where: { orderId: child.id },
        });
        for (const ci of childItems) {
          const parentIt = parentItemByProduct.get(ci.productId);
          if (parentIt) {
            parentIt.quantity = Number(parentIt.quantity) + Number(ci.quantity);
            await queryRunner.manager.save(parentIt);
          } else {
            // Ehtiyot chorasi: asosiy buyurtmada bu mahsulot qolmagan bo'lsa
            const recreated = await queryRunner.manager.save(
              queryRunner.manager.create(OrderItemEntity, {
                productId: ci.productId,
                quantity: Number(ci.quantity),
                orderId: order.id,
              }),
            );
            parentItemByProduct.set(ci.productId, recreated);
          }
        }

        // Bola order'ni soft-delete qilamiz (audit saqlanadi, queries chiqaradi)
        await queryRunner.manager.softDelete(OrderEntity, { id: child.id });
      }
    }

    /**
     * 2) QO'SHILMAGAN bolalar — shu sotuvdan ajralgan, lekin endi
     *    `cancelled` emas: qaytish pochtasida / markazda (`cancelled (sent)`),
     *    sotuvchiga topshirilgan (`closed`) yoki alohida qayta ochilgan. Ular
     *    jismonan ota buyurtmada YO'Q — summasi ham unga qaytmasligi kerak.
     *
     *    ⚠️ Ilgari `original_total_price` (sotuvdan OLDINGI to'liq summa —
     *    bolalar ulushi bilan) shundayligicha tiklanardi: 3 donali 300 000 lik
     *    buyurtmadan 2 donasi (200 000) qaytib ketgan bo'lsa ham ota
     *    buyurtma 1 dona bilan 300 000 bo'lib qolardi (Elchi esa 100 000 —
     *    e2e 2026-12-12, №590). Endi ular ayiriladi.
     *
     *    `partial_detached_at` — oldingi rollbackda allaqachon ayirilganlar:
     *    keyingi siklning `original_total_price` i ularsiz yozilgan, ikkinchi
     *    marta ayirilmaydi. Soft-delete qilinganlar (`find`) kirmaydi.
     */
    const detached = [
      ...(await queryRunner.manager.find(OrderEntity, {
        where: {
          parent_order_id: order.id,
          status: Not(Order_status.CANCELLED),
          partial_detached_at: IsNull(),
        },
      })),
      // Elchi qo'shmagan (`merged` signali yo'q), Rizo'da hali kuryerdagi
      // qolgan qism — masalan bekorlar pochtasiga solingan, lekin jo'natilmagan.
      ...cancelledChildren.filter(
        (child) =>
          unmergedElchi.has(child.id) && child.partial_detached_at == null,
      ),
    ];
    const detachedPrice = detached.reduce(
      (sum, child) => sum + (Number(child.total_price) || 0),
      0,
    );
    if (detached.length) {
      await queryRunner.manager.update(
        OrderEntity,
        { id: In(detached.map((child) => child.id)) },
        { partial_detached_at: Date.now() },
      );
    }

    // 3) Narxni tiklash:
    //    - original_total_price MAVJUD bo'lsa (yangi buyurtmalar) — undan aniq
    //      tiklaymiz (qo'shilmagan bolalar ulushi ayirilib). Bu HAR IKKI
    //      holatni qoplaydi: dona kamaytirilgan ham, faqat narx tushirilgan
    //      ham ("bola"siz discount).
    //    - Aks holda (bu tuzatishdan OLDIN qisman sotilgan eski buyurtma) —
    //      faqat dona kamaytirilgan bo'lsa "bola" summasidan fallback qilamiz
    //      (u yerda qo'shilmagan bola summasi narxga hech qachon kirmagan).
    if (order.original_total_price != null) {
      order.total_price = Math.max(
        0,
        Number(order.original_total_price) - detachedPrice,
      );
    } else if (children.length) {
      order.total_price = (Number(order.total_price) || 0) + restoredChildPrice;
    }
    order.original_total_price = null;
    order.product_quantity =
      (Number(order.product_quantity) || 0) + restoredQty;

    // Tiklash bo'lganini bildirish uchun: bola soni yoki narx tiklangani.
    return children.length;
  }

  async rollbackOrderToWaiting(
    user: JwtPayload,
    id: string,
    dto?: RollbackOrderDto,
    options?: {
      bypassControlGuard?: boolean;
      /**
       * Qulf ostida kutilgan holat (Elchi, SF3). Chaqiruvchi holatni qulfsiz
       * o'qigan: parallel amal buyurtmani bekor/yopilgan qilgan bo'lsa, uni
       * «qaytarish» qayta ochib yuborardi. Mos kelmasa `OrderStatusRaceError`.
       */
      expectedStatuses?: Order_status[];
      /** Commit'dan oldin, shu tranzaksiyada (Elchi: `extra_cost_settled`). */
      inTransaction?: InTransactionHook;
    },
  ) {
    // Tashqi tizim nazoratidagi buyurtmani Rizodan orqaga qaytarib bo'lmaydi —
    // holatni provayder boshqaradi. Avval boshqaruvni qaytarib olish kerak.
    await this.assertControlAllowed(id, 'orqaga qaytarish', options);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Pessimistic write lock — relations'siz (PG outer join'da FOR UPDATE ishlamaydi)
      const lockedOrder = await queryRunner.manager.findOne(OrderEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedOrder) throw new NotFoundException('Order not found');
      if (
        options?.expectedStatuses &&
        !options.expectedStatuses.includes(lockedOrder.status)
      ) {
        throw new OrderStatusRaceError(id, lockedOrder.status);
      }
      // Relations'ni alohida yuklash
      const order = await queryRunner.manager.findOne(OrderEntity, {
        where: { id },
        relations: ['market', 'post'],
      });
      if (!order) throw new NotFoundException('Order not found');

      // Egalik tekshiruvi: kurier faqat o'ziga biriktirilgan buyurtmani
      // qaytara oladi. SUPERADMIN uchun cheklov yo'q.
      if (user.role === Roles.COURIER && order.post?.courier_id !== user.id) {
        throw new ForbiddenException('Bu buyurtma sizga tegishli emas');
      }

      if (
        user.role === Roles.COURIER &&
        ![Order_status.SOLD, Order_status.CANCELLED].includes(order.status)
      ) {
        throw new BadRequestException(
          `Rollback mumkin emas (status: ${order.status})`,
        );
      }
      const isSuperAdmin = user.role === Roles.SUPERADMIN;
      if (
        isSuperAdmin &&
        ![
          Order_status.SOLD,
          Order_status.CANCELLED,
          Order_status.CLOSED,
          Order_status.PAID,
          Order_status.PARTLY_PAID,
        ].includes(order.status)
      ) {
        throw new BadRequestException(
          `Rollback mumkin emas (status: ${order.status})`,
        );
      }

      const market = await queryRunner.manager.findOne(UserEntity, {
        where: { id: order.user_id },
      });
      if (!market) throw new NotFoundException('Market not found');

      const courier = await queryRunner.manager.findOne(UserEntity, {
        where: { id: order.post?.courier_id },
      });
      if (!courier) throw new NotFoundException('Courier not found');

      const marketCashbox = await queryRunner.manager.findOne(CashEntity, {
        where: { cashbox_type: Cashbox_type.FOR_MARKET, user_id: market.id },
      });
      if (!marketCashbox)
        throw new NotFoundException('Market cashbox not found');

      const courierCashbox = await queryRunner.manager.findOne(CashEntity, {
        where: { cashbox_type: Cashbox_type.FOR_COURIER, user_id: courier.id },
      });
      if (!courierCashbox)
        throw new NotFoundException('Courier cashbox not found');

      /**
       * Rollback'da MARKET kassasiga yozilgan teskari amal.
       *
       * ⚠️ `delta` ham saqlanadi: daftar yozuvi AYNAN kassadan yechilgan
       * summani olishi kerak. Qayta hisoblash (`total_price − tarif`)
       * bloker B5 ning o'zi — tarif o'zgargan bo'lsa boshqa raqam chiqadi.
       */
      let rollbackMarketWrite: {
        history_id: string;
        delta: number;
      } | null = null;

      /**
       * MARKET kassasiga qaytarilgan sof qo'shimcha xarajat.
       *
       * ⚠️ Uchala shoxdan (SOLD/PAID, PARTLY_PAID, CANCELLED/CLOSED)
       * faqat BITTASI ishlaydi, shuning uchun bitta o'zgaruvchi yetarli.
       * `order.extra_cost_net` shu qiymatga kamaytiriladi — pastdagi
       * yagona `save(order)` dan OLDIN.
       */
      let marketExtraReversed = 0;

      const rollbackComment = `[ROLLBACK] ${order.comment || ''}`;

      /**
       * ═══════ OCHIQ XARAJAT SO'ROVLARINI BEKOR QILISH ═══════
       *
       * ⚠️ TARTIB MUHOKAMASIZ: bu chaqiruv KASSA BLOKLARIDAN OLDIN turadi.
       *
       * Agar u `reverseExtraCostForCashbox` dan KEYIN qo'yilsa, poyga oynasi
       * ochiladi: parallel ketayotgan tasdiqlash hali commit qilinmagan
       * `EXTRA_COST` qatorlarini yozgan bo'lsa, teskari qaytarish ularni
       * KO'RMAYDI (`net = 0`), keyin void esa 0 qator o'zgartiradi — chunki
       * so'rov allaqachon `approved`. Natija: PUL YOZILGAN, LEKIN
       * QAYTARILMAGAN.
       *
       * Void avval bo'lsa, so'rov qatori shu tranzaksiyada ERTA lock'lanadi
       * va tasdiqlashning atomik darvozasi (`WHERE status='pending'`) uni
       * `void` holatida ko'rib 409 qaytaradi.
       */
      await this.extraCostRequests.voidOpenRequests(
        queryRunner,
        order.id,
        'Buyurtma orqaga qaytarildi',
      );

      /**
       * ⚠️ MUZLATILGAN TARIF USTUN (bloker B5) — `sellOrder` bilan BIR XIL
       * naqsh.
       *
       * Avval bu yerda tarif FAQAT `users` qatoridan o'qilardi, ya'ni
       * rollback sotuvdan BOSHQA summani qaytarardi va daftar ABADIY
       * siljirdi. Uchdan-uchga sinov buni aniq ko'rsatdi: 165 000 lik
       * buyurtma 50 000 tarif bilan sotilgach market tarifi o'zgartirildi
       * (999) va rollback 164 001 yechdi — 49 001 so'm yo'qoldi.
       *
       * Bu marketplace'ga XOS EMAS: oddiy market tarifi sotuv bilan
       * rollback orasida o'zgarsa ham xuddi shu siljish bo'lardi.
       */
      const marketTarif =
        order.market_tariff != null
          ? order.market_tariff
          : order.where_deliver === Where_deliver.CENTER
            ? market.tariff_center
            : market.tariff_home;

      const courierTarif =
        order.courier_tariff != null
          ? order.courier_tariff
          : order.where_deliver === Where_deliver.CENTER
            ? courier.tariff_center
            : courier.tariff_home;

      // === ROLLBACK FOR SOLD/PAID (courier or superadmin) ===
      if (
        order.status === Order_status.SOLD ||
        order.status === Order_status.PAID
      ) {
        const marketDiff = Number(order.total_price) - Number(marketTarif);
        const courierDiff = Number(order.total_price) - Number(courierTarif);

        /**
         * ⚠️ YO'NALISH `delta` DAN HOSIL QILINADI — QOTIB QOLMAYDI.
         *
         * Avval bu yerda `operation: EXPENSE` qattiq yozilgan edi, holbuki
         * `delta = -marketDiff` MUSBAT bo'lishi mumkin: `total_price`
         * tarifdan KICHIK bo'lsa (0 so'mli buyurtma — eng aniq holat)
         * rollback pulni kassaga QAYTARADI.
         *
         * `cash_box.balance` to'g'ri edi (`delta` ishorali), lekin tarix
         * qatori `expense` bo'lib yozilardi va `amount` ham
         * `cashbox-delta.util.ts` da `Math.abs` qilinardi. Yo'nalishni
         * esa HAMMA joy `operation_type` dan o'qiydi
         * (`cash-box.service.ts:1049`: `if (INCOME) income += amount;
         * else outcome += amount`). Natijada 0 so'mli buyurtmada
         * «Chiqim» sotuv + rollback = 2 × tarif bo'lib ko'rinardi va
         * foydalanuvchi «tarif ikkinchi marta ayrildi» deb hisoblardi.
         *
         * Bu 2026-09-16 (`4a525a5f`) da paydo bo'lgan: undan oldin xom
         * `amount: marketDiff` ISHORALI yozilar va jamlagich
         * `outcome += (-50000)` qilib o'zini-o'zi qoplardi.
         *
         * ⚠️ `source_type` ham `CORRECTION` dan `ROLLBACK_CORRECTION` ga
         * ko'chirildi. Sabab: `reverseExtraCostForCashbox` qaytarilgan
         * xarajatni AYNAN `CORRECTION + INCOME` yig'indisi deb hisoblaydi
         * va bu yozuv undan OLDIN bajariladi. `CORRECTION + INCOME`
         * qoldirilsa `net <= 0` bo'lib, qo'shimcha xarajat UMUMAN
         * qaytarilmasdi — bu ko'rinish emas, REAL PUL ZARARI.
         */
        const marketDelta = -marketDiff;
        const courierDelta = -courierDiff;

        // Market kassasi — teskari yozuv
        // ⚠️ ATOMIK (bloker B1)
        {
          const res = await applyCashboxDelta(queryRunner.manager, {
            cashbox: marketCashbox,
            delta: marketDelta,
            operation:
              marketDelta >= 0 ? Operation_type.INCOME : Operation_type.EXPENSE,
            source_type: Source_type.ROLLBACK_CORRECTION,
            amount: Math.abs(marketDelta),
            source_id: order.id,
            comment: rollbackComment,
            created_by: user.id,
          });
          // ⚠️ Marketplace daftari ISHORALI deltani oladi — abs EMAS.
          rollbackMarketWrite = { history_id: res.history_id, delta: marketDelta };
        }

        // Courier kassasi — teskari yozuv
        // ⚠️ ATOMIK (bloker B1)
        await applyCashboxDelta(queryRunner.manager, {
          cashbox: courierCashbox,
          delta: courierDelta,
          operation:
            courierDelta >= 0 ? Operation_type.INCOME : Operation_type.EXPENSE,
          source_type: Source_type.ROLLBACK_CORRECTION,
          amount: Math.abs(courierDelta),
          source_id: order.id,
          comment: rollbackComment,
          created_by: user.id,
        });

        // Qo'shimcha xarajat (EXTRA_COST) — IDEMPOTENT teskari qaytarish
        // (eski 5 soniyalik vaqt oynasi o'rniga net-balans bo'yicha).
        const marketBack = await this.reverseExtraCostForCashbox(
          queryRunner,
          order.id,
          marketCashbox,
          user,
          "Qo'shimcha xarajat orqaga qaytarildi",
        );
        // ⚠️ Xarajat qaytishi ham marketplace daftariga tushishi SHART.
        // Langar = MARKET kassasiga OXIRGI yozilgan qator.
        marketExtraReversed += marketBack.net;
        if (marketBack.net > 0 && rollbackMarketWrite) {
          rollbackMarketWrite = {
            history_id: marketBack.history_id ?? rollbackMarketWrite.history_id,
            delta: rollbackMarketWrite.delta + marketBack.net,
          };
        }
        await this.reverseExtraCostForCashbox(
          queryRunner,
          order.id,
          courierCashbox,
          user,
          "Qo'shimcha xarajat orqaga qaytarildi",
        );
      }

      // === ROLLBACK FOR PARTLY PAID (superadmin) ===

      if (order.status === Order_status.PARTLY_PAID && isSuperAdmin) {
        /**
         * ⚠️ SOTUVDA YOZILGAN TO'LIQ SUMMA QAYTARILADI — `paid_amount` EMAS.
         *
         * Sotuvda market kassasiga `total_price − tarif` (masalan 170 000)
         * yoziladi; to'lovda kassadan to'langan qism (masalan 100 000)
         * ayriladi. Avval rollback FAQAT `paid_amount` ni ayirardi: sotuv
         * bekor bo'lsa ham to'lanmagan 70 000 marketning hisobida qolib
         * ketardi, buyurtma qayta sotilganda esa yana 170 000 yozilardi —
         * bitta sotuv uchun marketga ortiqcha pul (2026-12-03 audit,
         * money-2). Elchi sotuvni bekor qilganda ham shu yo'l ishlaydi.
         *
         * To'g'ri natija PAID shoxi bilan bir xil: sotuv krediti to'liq
         * qaytariladi, ya'ni market faqat AYNAN o'ziga to'langan summaga
         * qarzdor bo'lib qoladi (170 000 − 100 000 − 170 000 = −100 000).
         * Qarzdan avtomatik yopilgan to'lov (`autoPay`) holatida ham shu
         * to'g'ri: qarz sotuvdan oldingi holatiga qaytadi.
         */
        const marketDiff = Number(order.total_price) - Number(marketTarif);
        const courierDiff = Math.max(
          Number(order.total_price) - Number(courierTarif),
          0,
        );

        /**
         * ⚠️ SOLD/PAID shoxi bilan BIR XIL NAQSH.
         *
         * `marketDiff` endi SOLD/PAID shoxidagi kabi `total_price − tarif`
         * (ishorali), `courierDiff` esa `Math.max(..., 0)` bilan qisilgan.
         *
         * Shunga qaramay yo'nalish baribir `delta` dan hosil qilinadi va
         * `source_type` ham `ROLLBACK_CORRECTION` ga ko'chiriladi:
         * qotirib yozilgan ishora AYNAN SOLD shoxida nuqsonga olib keldi,
         * va kelajakda bu formulalar o'zgarsa (masalan qisman to'lovga
         * qayta hisoblash qo'shilsa) xuddi shu tuzoq takrorlanardi.
         */
        const marketDelta = -marketDiff;
        const courierDelta = -courierDiff;

        // Market kassasidan sotuvda yozilgan to'liq summani ayiramiz
        // ⚠️ ATOMIK (bloker B1)
        {
          const res = await applyCashboxDelta(queryRunner.manager, {
            cashbox: marketCashbox,
            delta: marketDelta,
            operation:
              marketDelta >= 0 ? Operation_type.INCOME : Operation_type.EXPENSE,
            source_type: Source_type.ROLLBACK_CORRECTION,
            amount: Math.abs(marketDelta),
            source_id: order.id,
            comment: rollbackComment,
            created_by: user.id,
          });
          rollbackMarketWrite = { history_id: res.history_id, delta: marketDelta };
        }

        // Courier kassasidan sotishda qo'shilgan ulushni ayiramiz
        // ⚠️ ATOMIK (bloker B1)
        await applyCashboxDelta(queryRunner.manager, {
          cashbox: courierCashbox,
          delta: courierDelta,
          operation:
            courierDelta >= 0 ? Operation_type.INCOME : Operation_type.EXPENSE,
          source_type: Source_type.ROLLBACK_CORRECTION,
          amount: Math.abs(courierDelta),
          source_id: order.id,
          comment: rollbackComment,
          created_by: user.id,
        });

        // Qo'shimcha xarajat (EXTRA_COST) — IDEMPOTENT teskari qaytarish
        const marketBack = await this.reverseExtraCostForCashbox(
          queryRunner,
          order.id,
          marketCashbox,
          user,
          "Qo'shimcha xarajat orqaga qaytarildi",
        );
        // ⚠️ Xarajat qaytishi ham marketplace daftariga tushishi SHART.
        // Langar = MARKET kassasiga OXIRGI yozilgan qator.
        marketExtraReversed += marketBack.net;
        if (marketBack.net > 0 && rollbackMarketWrite) {
          rollbackMarketWrite = {
            history_id: marketBack.history_id ?? rollbackMarketWrite.history_id,
            delta: rollbackMarketWrite.delta + marketBack.net,
          };
        }
        await this.reverseExtraCostForCashbox(
          queryRunner,
          order.id,
          courierCashbox,
          user,
          "Qo'shimcha xarajat orqaga qaytarildi",
        );
      }

      // === ROLLBACK FOR CANCELLED / CLOSED ===
      // Bekor qilingan/yopilgan buyurtmaga yozilgan qo'shimcha xarajatni
      // IDEMPOTENT (net-balans) tarzda teskari qaytaramiz — har ikki kassa uchun.
      if (
        order.status === Order_status.CANCELLED ||
        order.status === Order_status.CLOSED
      ) {
        const extraReversalComment =
          "Bekor qilingan buyurtmaga yozilgan qo'shimcha xarajat orqaga qaytarildi";
        const marketBack = await this.reverseExtraCostForCashbox(
          queryRunner,
          order.id,
          marketCashbox,
          user,
          extraReversalComment,
        );
        /**
         * ⚠️ BEKORNI ROLLBACK QILISHDA daftar yozuvi SHU YERDA tug'iladi.
         *
         * Bekorda market kassasidan FAQAT xarajat yechilgan edi (qaror P4:
         * yetkazish haqqi olinmaydi) va daftarga `CANCEL -extra_cost`
         * yozilgan. Rollback pulni kassaga qaytaradi — demak daftarga ham
         * MUSBAT teskari yozuv kerak. Busiz kassa 0 ga qaytib, daftar
         * `-extra_cost` da qolardi va sotuvchi shu summaga kam olardi.
         */
        marketExtraReversed += marketBack.net;
        if (marketBack.net > 0) {
          rollbackMarketWrite = {
            history_id: marketBack.history_id as string,
            delta: marketBack.net,
          };
        }
        await this.reverseExtraCostForCashbox(
          queryRunner,
          order.id,
          courierCashbox,
          user,
          extraReversalComment,
        );
      }

      /**
       * ═══════ TASDIQLANGAN SO'ROVLARNI "TESKARI QAYTARILDI" DEB BELGILASH ═══════
       *
       * ⚠️ KASSA BLOKLARIDAN KEYIN — yuqoridagi `void` dan farqli o'laroq.
       *
       * Pulni `reverseExtraCostForCashbox` allaqachon qaytardi (net-balans
       * bo'yicha, idempotent). Bu yerda faqat SO'ROV HOLATI yangilanadi:
       * market/kuryer sahifasida u endi "tasdiqlangan" emas, "teskari
       * qaytarilgan" bo'lib ko'rinadi va hisobda turmaydi.
       *
       * Bitta chaqiruv uchala shoxni ham (SOTILGAN / QISMAN TO'LANGAN /
       * BEKOR-YOPILGAN) qamraydi, chunki u FAQAT `approved` qatorlarga
       * ta'sir qiladi — qaysi shox ishlaganidan qat'i nazar.
       */
      await this.extraCostRequests.markReversed(
        queryRunner,
        order.id,
        'Buyurtma orqaga qaytarildi — xarajat teskari qaytarildi',
      );

      // === Operator earning ni o'chirish (rollback) ===
      if (order.operator_id) {
        const existingEarning = await queryRunner.manager.findOne(
          OperatorEarningEntity,
          { where: { order_id: order.id } },
        );
        if (existingEarning) {
          await queryRunner.manager.remove(
            OperatorEarningEntity,
            existingEarning,
          );
        }
      }

      // === Qisman sotuv "bola" buyurtmalarini qayta birlashtirish ===
      // Kassa/extra_cost reversiyasi KAMAYTIRILGAN narx bo'yicha allaqachon
      // bajarildi; endi order entity'sining narxi/dona/itemlarini asl holatiga
      // tiklaymiz va ajratilgan bekor qism bola order'ni soft-delete qilamiz.
      // (Qisman sotilmagan buyurtmalarda bola yo'q → no-op.)
      const mergedChildren = await this.mergePartialChildrenBack(
        queryRunner,
        order,
      );

      // === Update order status ===
      /**
       * Buyurtma WAITING ga qaytarilib, hisob-kitob TO'LIQ tozalandimi.
       *
       * ⚠️ Pastdagi xarajat tuzatishi uchun kerak: tozalangan shoxda
       * `market_net` allaqachon 0 va u YAKUNIY qiymat. Bayroqsiz
       * qaytarilgan xarajat 0 ning ustiga qo'shilib, WAITING buyurtmada
       * «market qarzdor» bo'lib qolardi (harness aynan shuni ushladi).
       */
      let settlementReset = false;
      const previousStatus = order.status;
      const targetStatus = dto?.target_status || RollbackTarget.WAITING;

      // Umumiy maydonlarni tozalash
      if (
        isSuperAdmin &&
        [Order_status.PAID, Order_status.PARTLY_PAID].includes(order.status)
      ) {
        order.paid_amount = 0;
        // ⚠️ Hisob-kitob ham tozalanadi — `paid_amount` bilan sinxron.
        order.market_settled = 0;
        order.sold_at = null;
      } else {
        order.sold_at = null;
        order.to_be_paid = 0;
        /**
         * ⚠️ `to_be_paid` BILAN BIRGA tozalanadi — 2-bosqichda xatti-harakat
         * o'zgarmasligi uchun aynan o'sha naqsh saqlanadi.
         *
         * Yuqoridagi shox (superadmin + PAID/PARTLY_PAID) `to_be_paid` ni
         * ATAYLAB tozalamaydi — bu assimetriya oldindan mavjud va uni
         * shu yerda tuzatish xatti-harakatni o'zgartirardi. U 3-bosqichda,
         * to'lov halqasi bilan birga ko'rib chiqiladi.
         */
        order.market_net = 0;
        order.market_settled = 0;
        settlementReset = true;
      }

      if (targetStatus === RollbackTarget.WAITING) {
        /**
         * ⚠️ SHTRAF FAQAT SHU SHOXDA TESKARI QAYTARILADI.
         *
         * Rollbackning uchta nishoni bor va ular bir xil EMAS:
         *
         *   WAITING        — sotuv butunlay bekor qilinadi, buyurtma
         *                    yana kuryer ustida. Shtraf ham qaytariladi:
         *                    aks holda bajarilmagan sotuv uchun kuryerda
         *                    qarz qolib ketardi.
         *   CANCELLED      — buyurtma TERMINAL va kech belgilangan holida
         *   CANCELLED_SENT   qoladi. Bekor yo'li ham shtraf yozadi, ya'ni
         *                    bu ikki shoxda shtraf QOLISHI kerak. Teskari
         *                    qaytarilsa, rollback shtrafdan qutulish yo'li
         *                    bo'lib qolardi — admin «bekorga qaytaraman»
         *                    deb jazoni bekor qilardi.
         *
         * Asl daftar qatori o'chirilmaydi, ustiga teskari qator yoziladi
         * — batafsil `reverseForOrder` izohida.
         */
        await this.courierPenalty.reverseForOrder(queryRunner.manager, {
          orderId: order.id,
          reason: 'sale_rolled_back',
          actorId: user.id,
        });

        order.status = Order_status.WAITING;
        order.cancelled_at = null;
        // ⚠️ Bekor pochtasidan AJRATILADI. Avval havola qolib ketardi: WAITING
        // buyurtma hamon bekor pochta manifestida turar va markazda "qabul
        // qilindi" deb belgilanishi mumkin edi. Pochta sanoqlari qabul
        // paytida qayta hisoblanadi (receiveCanceledPost).
        order.canceled_post_id = null;
      } else if (targetStatus === RollbackTarget.CANCELLED) {
        order.status = Order_status.CANCELLED;
        order.cancelled_at = Date.now();
        // Yuqoridagi bilan ayni sabab: CANCELLED — "kuryerda", pochtada emas.
        order.canceled_post_id = null;
      } else if (targetStatus === RollbackTarget.CANCELLED_SENT) {
        // Buyurtmani cancelled pochtaga qo'shish
        if (!order.post?.courier_id) {
          throw new BadRequestException(
            "Bu buyurtmaga kurier tayinlanmagan, pochtaga qo'shib bo'lmaydi",
          );
        }
        const assignedCourier = await queryRunner.manager.findOne(UserEntity, {
          where: { id: order.post.courier_id },
        });
        if (!assignedCourier) {
          throw new BadRequestException('Kurier topilmadi');
        }

        // ⚠️ KURYER BO'YICHA ADVISORY LOCK — `attachOrdersToCanceledPost`
        // (post.service.ts) bilan AYNI kalit. Busiz bu shox "bir kuryer =
        // bitta CANCELED pochta" invariantini buzardi: parallel ikki rollback
        // (yoki rollback + kuryerning `post/cancel` chaqirig'i) bir kuryerga
        // IKKI bekor pochta yaratib qo'yardi.
        await queryRunner.manager.query(
          'SELECT pg_advisory_xact_lock(hashtext($1))',
          [`canceled_post:${assignedCourier.id}`],
        );

        // Shu kurier uchun mavjud cancelled pochta bor-yo'qligini tekshirish
        let canceledPost = await queryRunner.manager.findOne(PostEntity, {
          where: {
            courier_id: assignedCourier.id,
            status: Post_status.CANCELED,
          },
        });

        if (canceledPost) {
          // Mavjud pochtaga qo'shish
          canceledPost.order_quantity = (canceledPost.order_quantity || 0) + 1;
          canceledPost.post_total_price =
            Number(canceledPost.post_total_price || 0) +
            Number(order.total_price);
          await queryRunner.manager.save(canceledPost);
        } else {
          // Yangi cancelled pochta yaratish
          canceledPost = queryRunner.manager.create(PostEntity, {
            courier_id: assignedCourier.id,
            region_id: assignedCourier.region_id,
            post_total_price: Number(order.total_price),
            order_quantity: 1,
            status: Post_status.CANCELED,
            qr_code_token: `CANCEL-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
          });
          await queryRunner.manager.save(canceledPost);
        }

        order.canceled_post_id = canceledPost.id;
        order.status = Order_status.CANCELLED_SENT;
        order.cancelled_at = Date.now();
      }

      /**
       * ⚠️ SOF XARAJATNI KAMAYTIRISH — `save(order)` DAN OLDIN.
       *
       * Qaytarilgan xarajat buyurtmadan ham ayrilishi shart, aks holda
       * `extra_cost_net` abadiy o'sib boradi va market bilan hisob-kitob
       * xarajat qadar noto'g'ri chiqadi.
       *
       * `Math.max(0, ...)` — eski ma'lumotda kassa tarixida xarajat bor,
       * lekin `extra_cost_net` yozilmagan buyurtmalar bor (ustun
       * 2026-06 dan beri mavjud, unga hech qachon yozilmagan). Ularda
       * ayirish manfiyga tushib ketardi.
       */
      if (marketExtraReversed > 0) {
        const before = Number(order.extra_cost_net || 0);
        order.extra_cost_net = Math.max(0, before - marketExtraReversed);
        /**
         * ⚠️ `market_net` AYNAN shuncha oshadi: xarajat qaytarilsa market
         * olishi kerak bo'lgan summa ortadi. `Math.max` tufayli haqiqiy
         * ayirma `marketExtraReversed` dan kichik bo'lishi mumkin
         * (eski ma'lumotda `extra_cost_net` yozilmagan) — shuning uchun
         * AYNAN qo'llanilgan farq ishlatiladi.
         */
        if (!settlementReset) {
          order.market_net =
            Number(order.market_net || 0) + (before - order.extra_cost_net);
        }
      }

      /**
       * ⚠️ BEKOR QAYTARISH DALILLARI TOZALANADI.
       *
       * Rollback buyurtmani faol oqimga qaytaradi. Agar `center_received_at`
       * yoki `market_handover_*` qolib ketsa, buyurtma "markazda" / "marketga
       * topshirilgan" bo'lib ko'rinadi va QAYTA bekor qilinganda ikkinchi
       * darvozani (market ruxsatini) butunlay chetlab o'tadi —
       * `cancelReturnStage()` `market_handover_at` ni hammasidan ustun ko'radi.
       */
      order.center_received_at = null;
      order.center_received_by = null;
      order.market_handover_at = null;
      order.market_handover_by = null;
      order.market_handover_mode = null;
      order.market_handover_session_id = null;
      order.handover_notified_at = null;
      order.handover_escalated_at = null;

      await queryRunner.manager.save(order);

      /**
       * ⚠️ TERMINAL NISHONDA SHTRAF QAYD ETILADI — QOCHISH YO'LINI YOPADI.
       *
       * `CANCELLED` va `CANCELLED_SENT` — buyurtma TERMINAL holatga
       * o'tadi, ya'ni bu BELGILASH: `cancelled_at` aynan shu yerda
       * qo'yiladi. Ilgari bu ikki shox shtraf moduliga umuman ulanmagan
       * edi va yuqoridagi izoh «shtraf QOLISHI kerak» deb taxmin
       * qilardi — lekin birinchi belgilash MUHLAT ICHIDA bo'lsa daftarda
       * hech qanday qator yo'q (`recordForOrder` 0 summada null
       * qaytaradi). Natijada:
       *
       *   1-kuni «Sotildi» (muhlat ichida, shtraf yo'q)
       *   → 30 kun ushlab turiladi
       *   → `rollback` + `target_status: cancelled`
       *   → TERMINAL, lekin shtraf 0.
       *
       * Ya'ni bu yo'l halol yo'ldan (30-kuni «Bekor» bosish) ARZON edi.
       * Endi terminal nishon ham odatdagi belgilash kabi qayd etiladi.
       *
       * Allaqachon TIRIK shtraf bo'lsa, `UQ_CP_ENTRY_ORDER_REASON` uni
       * to'sadi va chaqiruv jim o'tadi — ya'ni ikki marta jazo YO'Q,
       * mavjud shtraf esa yuqoridagi izoh talab qilganidek JOYIDA qoladi.
       */
      if (
        (targetStatus === RollbackTarget.CANCELLED ||
          targetStatus === RollbackTarget.CANCELLED_SENT) &&
        /**
         * ⚠️ ALMASHTIRILAYOTGAN ESKI BUYURTMA ISTISNO.
         *
         * Kafolat-swapda eski buyurtma SOTILGAN holatda qoladi va faqat
         * bayroq oladi (`is_replacement_return`) — ya'ni kuryer uni O'Z
         * VAQTIDA yopgan, sotuv haqiqatan bo'lgan. Agar oylar o'tib
         * o'sha sotuv bekor qilinsa, langar hamon DASTLABKI jo'natish
         * bo'lgani uchun bu yerda to'liq tarif shtrafi yozilardi —
         * kuryerning aybi bo'lmagan holat uchun.
         *
         * Qochish yo'li ochilmaydi: bayroq buyurtmaga faqat ALMASHTIRISH
         * buyurtmasi yaratilganda qo'yiladi (`order.service.ts` —
         * `replacedOrder.is_replacement_return = true`), kuryer uni o'zi
         * qo'ya olmaydi.
         */
        !order.is_replacement_return
      ) {
        await this.courierPenalty.recordForOrder(queryRunner.manager, {
          order,
          markedAt: order.cancelled_at ?? Date.now(),
          actorId: user.id,
        });
      }

      // === MARKETPLACE: ortga qaytarish ===
      //
      // ⚠️ Summa QAYTA HISOBLANMAYDI — kassadan aynan qancha yechilgan
      // bo'lsa, daftarga ham o'sha tushadi va asl yozuvga bog'lanadi.
      // Bloker B5: rollback tariflarni JORIY qatordan o'qiydi, ya'ni tarif
      // o'zgargandan keyin qayta hisoblash asl sotuvdan BOSHQA summa
      // berardi va daftar abadiy siljirdi.
      if (this.marketplaceSync.isMarketplaceOrder(order) && rollbackMarketWrite) {
        const w = rollbackMarketWrite as { history_id: string; delta: number };
        await this.marketplaceSync.recordReversal(queryRunner.manager, {
          order,
          event_type: MarketplaceEventType.PARCEL_ROLLED_BACK,
          // ⚠️ Kassadan AYNAN yechilgan summa. Qayta hisoblanmaydi.
          ledger_amount: w.delta,
          cashbox_history_id: w.history_id,
          status: { from: previousStatus, to: 'OUT_FOR_DELIVERY' },
          actor: { type: 'operator' },
        });
      }

      // === MOLIYAVIY TAROZI: rollback uchun teskari yozuv ===
      // Faqat shu buyurtma uchun SELL_PROFIT yozuvi MAVJUD bo'lsa teskari
      // qaytaramiz (simmetriya). Aks holda — masalan bu tuzatishdan OLDIN qisman
      // sotilgan eski buyurtma (unda SELL_PROFIT yozilmagan) — balansdan ortiqcha
      // ayirib yubormaymiz. Bu eski ma'lumotlarni xavfsiz qiladi.
      const existingSellProfit = await queryRunner.manager.findOne(
        FinancialBalanceHistoryEntity,
        {
          where: {
            order_id: order.id,
            source_type: FinancialSource_type.SELL_PROFIT,
          },
        },
      );
      const rollbackProfit = -(marketTarif - courierTarif);
      if (
        rollbackProfit !== 0 &&
        existingSellProfit &&
        [
          Order_status.SOLD,
          Order_status.PAID,
          Order_status.PARTLY_PAID,
        ].includes(previousStatus)
      ) {
        const balanceAfter = await calculateFinancialBalance(
          queryRunner.manager,
        );
        await queryRunner.manager.save(
          queryRunner.manager.create(FinancialBalanceHistoryEntity, {
            amount: rollbackProfit,
            balance_before: balanceAfter - rollbackProfit,
            balance_after: balanceAfter,
            source_type: FinancialSource_type.CORRECTION,
            order_id: order.id,
            related_user_id: market.id,
            comment: `[ROLLBACK] Buyurtma #${order.order_number} — pochta foydasi qaytarildi`,
            created_by: user.id,
          }),
        );
      }

      if (options?.inTransaction) await options.inTransaction(queryRunner);
      await queryRunner.commitTransaction();
      await this.orderBotService.syncStatusButton(order.id);

      // Activity log
      this.activityLog.log({
        entity_type: 'order',
        entity_id: order.id,
        action: 'rollback',
        old_value: { status: previousStatus },
        new_value: { order_number: order.order_number, status: order.status },
        description: `Buyurtma #${order.order_number} orqaga qaytarildi: ${orderStatusUz(
          previousStatus,
        )} → ${orderStatusUz(order.status)}${
          mergedChildren > 0
            ? ` (qisman sotuvdan ${mergedChildren} ta bo'lak qayta birlashtirildi)`
            : ''
        }`,
        user,
      });

      // Tashqi integratsiya bilan sinxronlash
      this.integrationSyncService.queueStatusSync(
        order.id,
        'rollback',
        previousStatus,
        order.status,
      );

      const statusMessages: Record<string, string> = {
        [RollbackTarget.WAITING]: 'Order WAITING holatiga qaytarildi',
        [RollbackTarget.CANCELLED]: 'Order CANCELLED holatiga qaytarildi',
        [RollbackTarget.CANCELLED_SENT]:
          "Order bekor qilinib pochtaga qo'shildi",
      };

      return successRes(
        {},
        200,
        statusMessages[targetStatus] || 'Order rollback qilindi',
      );
    } catch (err) {
      await queryRunner.rollbackTransaction();
      // Holat poygasi o'z turida qoladi — chaqiruvchi (Elchi) qayta urinadi.
      if (err instanceof OrderStatusRaceError) throw err;
      throw catchError(err);
    } finally {
      await queryRunner.release();
    }
  }

  async getStats(startDate?: string, endDate?: string) {
    try {
      const start = Number(startDate);
      const end = Number(endDate);

      // Bitta optimallashtirilgan SQL query - barcha statistikani oladi
      const statsQuery = await this.orderRepo
        .createQueryBuilder('o')
        .select(
          // Jami = shu davrda YARATILGAN haqiqiy buyurtmalar (market kartasi
          // bilan bir xil ta'rif): draft (CREATED) va partlySold sun'iy
          // bola-orderlari (parent_order_id) chiqarib tashlanadi.
          `COUNT(CASE WHEN o.created_at BETWEEN :start AND :end AND o.status != :createdStatus AND o.parent_order_id IS NULL THEN 1 END)`,
          'acceptedCount',
        )
        .addSelect(
          `COUNT(CASE WHEN o.cancelled_at BETWEEN :start AND :end AND o.status IN (:...cancelledStatuses) THEN 1 END)`,
          'cancelled',
        )
        .addSelect(
          `COUNT(CASE WHEN o.sold_at BETWEEN :start AND :end AND o.status IN (:...soldStatuses) THEN 1 END)`,
          'soldAndPaid',
        )
        .setParameters({
          start,
          end,
          createdStatus: Order_status.CREATED,
          // CANCELLED_SENT (bekor qilinib pochtaga yuborilgan) ham bekor
          // hisoblanadi — aks holda qaytish yo'lida statistikadan yo'qolardi.
          cancelledStatuses: [
            Order_status.CANCELLED,
            Order_status.CANCELLED_SENT,
            Order_status.CLOSED,
          ],
          soldStatuses: [
            Order_status.SOLD,
            Order_status.PAID,
            Order_status.PARTLY_PAID,
          ],
        })
        .getRawOne();

      const acceptedCount = Number(statsQuery?.acceptedCount) || 0;
      const cancelled = Number(statsQuery?.cancelled) || 0;
      const soldAndPaid = Number(statsQuery?.soldAndPaid) || 0;

      // Profit hisoblash - bitta optimallashtirilgan query
      // Saqlangan tariflarni ishlatamiz, agar mavjud bo'lmasa eski usul
      const profitQuery = await this.orderRepo
        .createQueryBuilder('o')
        .select(
          `SUM(
            CASE
              -- Agar saqlangan tariflar mavjud bo'lsa, ularni ishlatamiz
              WHEN o.market_tariff IS NOT NULL AND o.courier_tariff IS NOT NULL THEN
                COALESCE(o.market_tariff, 0) - COALESCE(o.courier_tariff, 0)
              -- Aks holda eski usul (backward compatibility)
              WHEN o.where_deliver = :addressType THEN
                COALESCE(market.tariff_home, 0) - COALESCE(courier.tariff_home, 0)
              ELSE
                COALESCE(market.tariff_center, 0) - COALESCE(courier.tariff_center, 0)
            END
          )`,
          'profit',
        )
        .leftJoin('o.market', 'market')
        .leftJoin('o.post', 'post')
        .leftJoin('post.courier', 'courier')
        .where('o.sold_at BETWEEN :start AND :end', { start, end })
        .andWhere('o.status IN (:...soldStatuses)', {
          soldStatuses: [
            Order_status.SOLD,
            Order_status.PAID,
            Order_status.PARTLY_PAID,
          ],
        })
        .setParameter('addressType', Where_deliver.ADDRESS)
        .getRawOne();

      /**
       * ── KURYER SHTRAFI FOYDAGA QO'SHILADI ──────────────────────────
       *
       * Qulflangan qaror: shtraf pochta foydasiga tushadi. Bu — foydaning
       * IKKINCHI, MUSTAQIL o'quvchisi (`getRevenueStats` dan ajralgan,
       * davr bo'yicha bitta jami). Shtraf faqat bittasiga qo'shilsa,
       * admin dashboardidagi «Foyda» investor sahifasidagi raqamdan farq
       * qilib, «qaysi biri to'g'ri» savoli tug'ilardi.
       *
       * ⚠️ ALOHIDA SO'ROV, JOIN EMAS: yuqoridagi so'rov buyurtma
       * qatorlarini jamlaydi, bitta buyurtmada esa bir nechta shtraf
       * qatori bo'lishi mumkin — JOIN marjani ko'paytirib yuborardi.
       *
       * ⚠️ SHTRAFNING O'Z SANASI bo'yicha, `sold_at` bo'yicha EMAS:
       * bekor yo'lidagi shtrafda `sold_at` umuman yo'q.
       *
       * ⚠️ Manba `financial_balance_history` — u yerga FAQAT haqiqiy pul
       * harakati tushadi, soya yozuvlari UMUMAN yozilmaydi.
       */
      const [penaltyRow] = await this.orderRepo.query(
        `SELECT COALESCE(SUM(amount), 0) AS penalty
           FROM "financial_balance_history"
          WHERE source_type = 'courier_penalty'
            AND created_at BETWEEN $1 AND $2`,
        [start, end],
      );
      const penaltyNet = Number(penaltyRow?.penalty) || 0;

      const margin = Number(profitQuery?.profit) || 0;
      const profit = margin + penaltyNet;

      return successRes(
        {
          acceptedCount,
          cancelled,
          soldAndPaid,
          profit,
          /** `profit` ICHIDA — «nega o'zgardi» savoliga javob uchun. */
          penaltyNet,
          from: start,
          to: end,
        },
        200,
        'Overall statistics',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  async getMarketStats(startDate?: string, endDate?: string) {
    try {
      const start = Number(startDate);
      const end = Number(endDate);

      // 1) totalOrders: shu davrda YARATILGAN haqiqiy buyurtmalar soni per market
      // (market kartasi bilan bir xil ta'rif): draft (CREATED) va partlySold
      // sun'iy bola-orderlari (parent_order_id) chiqarib tashlanadi.
      const totalsRaw = await this.orderRepo
        .createQueryBuilder('o')
        .select('o.user_id', 'user_id')
        .addSelect('COUNT(*)', 'total')
        .where('o.created_at BETWEEN :start AND :end', { start, end })
        .andWhere('o.user_id IS NOT NULL')
        .andWhere('o.status != :createdStatus', {
          createdStatus: Order_status.CREATED,
        })
        .andWhere('o.parent_order_id IS NULL')
        .groupBy('o.user_id')
        .getRawMany();

      // 2) soldOrders: shu davrda SOTILGAN buyurtmalar (qachon yaratilganidan qat'iy nazar)
      const statuses = [
        Order_status.SOLD,
        Order_status.PAID,
        Order_status.PARTLY_PAID,
      ];

      const soldsRaw = await this.orderRepo
        .createQueryBuilder('o')
        .select('o.user_id', 'user_id')
        .addSelect('COUNT(*)', 'sold')
        .where('o.sold_at BETWEEN :start AND :end', { start, end }) // sotilgan davr
        .andWhere('o.status IN (:...statuses)', { statuses }) // kerakli statuslar
        .andWhere('o.user_id IS NOT NULL')
        .groupBy('o.user_id')
        .getRawMany();

      // 3) Raw natijalarni Map ga aylantirish (fast lookup)
      const totalsMap = new Map<string, number>();
      totalsRaw.forEach((r) => {
        totalsMap.set(String(r.user_id), Number(r.total));
      });

      const soldsMap = new Map<string, number>();
      soldsRaw.forEach((r) => {
        soldsMap.set(String(r.user_id), Number(r.sold));
      });

      // 4) unique market id lar (yaratilgan yoki sotilgan bo'lsa)
      const uniqueMarketIds = Array.from(
        new Set([...totalsMap.keys(), ...soldsMap.keys()]),
      );

      if (uniqueMarketIds.length === 0) {
        return successRes([], 200, 'No markets found in this period');
      }

      // 5) Market ma'lumotlarini olish
      // NOTE: agar user.id UUID bo'lsa, In(...) stringlarni qabul qiladi; agar raqam bo'lsa ham ishlaydi.
      const allUniqueMarkets = await this.userRepo.find({
        where: { id: In(uniqueMarketIds), role: Roles.MARKET },
      });

      // 6) Final statistikani tayyorlash
      const marketWithOrderStats = allUniqueMarkets.map((market) => {
        const totalOrders = totalsMap.get(String(market.id)) ?? 0;
        const soldOrders = soldsMap.get(String(market.id)) ?? 0;
        const sellingRate =
          totalOrders > 0
            ? Number(((soldOrders * 100) / totalOrders).toFixed(2))
            : 0;

        return {
          market,
          totalOrders,
          soldOrders,
          sellingRate,
        };
      });
      // 7) Sort qilish (masalan: sellingRate bo‘yicha kamayish tartibida)
      marketWithOrderStats.sort((a, b) => b.sellingRate - a.sellingRate);

      return successRes(marketWithOrderStats, 200, 'Markets stats');
    } catch (error) {
      return catchError(error);
    }
  }

  async getCourierStats(startDate?: string, endDate?: string) {
    try {
      const start = Number(startDate);
      const end = Number(endDate);

      const validStatuses = [
        Order_status.SOLD,
        Order_status.PAID,
        Order_status.PARTLY_PAID,
      ];

      // 🔹 1. Tanlangan sana oralig'ida orderlar mavjud bo'lgan postlarni olish
      const recentPosts = await this.postRepo
        .createQueryBuilder('p')
        .innerJoin('p.orders', 'o')
        .where('o.updated_at BETWEEN :start AND :end', { start, end })
        .select(['p.id', 'p.courier_id'])
        .distinct(true)
        .getMany();

      if (recentPosts.length === 0) {
        return successRes([], 200, 'No couriers found in this period');
      }

      const courierMap = new Map<string, string[]>(); // courier_id -> [post_ids]
      for (const p of recentPosts) {
        if (!courierMap.has(p.courier_id)) courierMap.set(p.courier_id, []);
        courierMap.get(p.courier_id)!.push(p.id);
      }

      const courierIds = Array.from(courierMap.keys());
      const allCouriers = await this.userRepo.find({
        where: { id: In(courierIds), role: Roles.COURIER },
      });

      // 🔹 2. Shu postlarga tegishli orderlarni olish (asosiy filtr)
      const orders = await this.orderRepo
        .createQueryBuilder('o')
        .where('o.post_id IN (:...postIds)', {
          postIds: recentPosts.map((p) => p.id),
        })
        .andWhere('o.updated_at BETWEEN :start AND :end', { start, end })
        .select(['o.id', 'o.status', 'o.post_id', 'o.sold_at', 'o.created_at'])
        .getMany();

      // 🔹 3. Natijani kuryerlar bo‘yicha guruhlash
      const statsByCourier: Record<number, { total: number; sold: number }> =
        {};

      for (const order of orders) {
        const post = recentPosts.find((p) => p.id === order.post_id);
        if (!post) continue;
        const courierId = post.courier_id;
        if (!statsByCourier[courierId])
          statsByCourier[courierId] = { total: 0, sold: 0 };

        statsByCourier[courierId].total++;
        if (
          validStatuses.includes(order.status) &&
          order.sold_at && // ✅ null emasligini tekshiradi
          order.sold_at >= start &&
          order.sold_at <= end
        ) {
          statsByCourier[courierId].sold++;
        }
      }

      // 🔹 4. Yakuniy natija tuzish
      const courierWithStats = allCouriers.map((courier) => {
        const stats = statsByCourier[courier.id] ?? { total: 0, sold: 0 };
        const successRate =
          stats.total > 0
            ? Number(((stats.sold * 100) / stats.total).toFixed(2))
            : 0;

        return {
          courier,
          totalOrders: stats.total,
          soldOrders: stats.sold,
          successRate,
        };
      });

      courierWithStats.sort((a, b) => b.successRate - a.successRate);

      return successRes(courierWithStats, 200, 'Couriers stats(sorted)');
    } catch (error) {
      return catchError(error);
    }
  }

  async getTopMarkets(limit = 10) {
    try {
      const now = Date.now();
      if (this.topMarketsCache && this.topMarketsCache.expireAt > now) {
        return this.topMarketsCache.data;
      }

      const lastMonth = now - 30 * 24 * 60 * 60 * 1000;

      const result = await this.orderRepo.query(
        `
        SELECT
          u.id as market_id,
          u.name as market_name,
          COUNT(o.id) as total_orders,
          SUM(CASE WHEN o.status IN ('sold', 'paid', 'partly_paid') THEN 1 ELSE 0 END) as successful_orders,
          ROUND(
            (SUM(CASE WHEN o.status IN ('sold', 'paid', 'partly_paid') THEN 1 ELSE 0 END)::decimal
            / NULLIF(COUNT(o.id), 0)) * 100, 2
          ) as success_rate
        FROM "order" o
        INNER JOIN "users" u ON u.id = o.user_id
        WHERE u.role = 'market'
          AND o.created_at >= $1
        GROUP BY u.id
        HAVING COUNT(o.id) >= 30
        ORDER BY success_rate DESC NULLS LAST
        LIMIT $2
        `,
        [lastMonth, limit],
      );

      const response = successRes(result, 200, 'Top Markets (last 30 days)');

      // Cache saqlash
      this.topMarketsCache = {
        data: response,
        expireAt: now + this.CACHE_TTL,
      };

      return response;
    } catch (error) {
      return catchError(error);
    }
  }

  async getTopOperatorsByMarket(user: JwtPayload, limit = 10) {
    try {
      // Market_id ni aniqlash
      let marketId = user.id;
      if (user.role === Roles.OPERATOR) {
        const operatorUser = await this.userRepo.findOne({
          where: { id: user.id, role: Roles.OPERATOR },
        });
        if (operatorUser?.market_id) {
          marketId = operatorUser.market_id;
        }
      }

      const lastMonth = Date.now() - 30 * 24 * 60 * 60 * 1000;

      const result = await this.orderRepo.query(
        `
        SELECT
          u.id as operator_id,
          u.name as operator_name,
          COUNT(o.id) as total_orders,
          SUM(CASE WHEN o.status IN ('sold', 'paid', 'partly_paid') THEN 1 ELSE 0 END) as successful_orders,
          ROUND(
            (SUM(CASE WHEN o.status IN ('sold', 'paid', 'partly_paid') THEN 1 ELSE 0 END)::decimal
            / NULLIF(COUNT(o.id), 0)) * 100, 2
          ) as success_rate
        FROM "order" o
        INNER JOIN "users" u ON u.id = o.operator_id
        WHERE u.role = 'operator'
          AND u.market_id = $1
          AND o.created_at >= $2
        GROUP BY u.id, u.name
        ORDER BY success_rate DESC NULLS LAST
        LIMIT $3
        `,
        [marketId, lastMonth, limit],
      );

      return successRes(result, 200, 'Top Operators (last 30 days)');
    } catch (error) {
      return catchError(error);
    }
  }

  async getTopCouriers(limit = 10) {
    try {
      const now = Date.now();
      if (this.topCouriersCache && this.topCouriersCache.expireAt > now) {
        return this.topCouriersCache.data;
      }

      const lastMonth = now - 30 * 24 * 60 * 60 * 1000;

      const result = await this.orderRepo.query(
        `
        SELECT
          u.id as courier_id,
          u.name as courier_name,
          COUNT(o.id) as total_orders,
          SUM(CASE WHEN o.status IN ('sold', 'paid', 'partly_paid') THEN 1 ELSE 0 END) as successful_orders,
          ROUND(
            (SUM(CASE WHEN o.status IN ('sold', 'paid', 'partly_paid') THEN 1 ELSE 0 END)::decimal
            / NULLIF(COUNT(o.id), 0)) * 100, 2
          ) as success_rate
        FROM "order" o
        INNER JOIN "post" p ON p.id = o.post_id
        INNER JOIN "users" u ON u.id = p.courier_id
        WHERE u.role = 'courier'
          AND o.created_at >= $1
        GROUP BY u.id
        HAVING COUNT(o.id) >= 30
        ORDER BY success_rate DESC NULLS LAST
        LIMIT $2
        `,
        [lastMonth, limit],
      );

      const response = successRes(result, 200, 'Top Couriers (last 30 days)');

      // Cache saqlash
      this.topCouriersCache = {
        data: response,
        expireAt: now + this.CACHE_TTL,
      };

      return response;
    } catch (error) {
      return catchError(error);
    }
  }

  // Daromad statistikasi - kunlik, haftalik, oylik, yillik
  async getRevenueStats(
    period: 'daily' | 'weekly' | 'monthly' | 'yearly' = 'daily',
    startDate?: string,
    endDate?: string,
  ) {
    try {
      const UZB_OFFSET_MS = 5 * 60 * 60 * 1000; // UTC+5 (Toshkent vaqti)
      const now = Date.now();
      let start: number;
      let end: number;
      let groupFormat: string;
      let labelFormat: string;

      // Default oraliqlar - Toshkent vaqti bo'yicha
      if (startDate && endDate) {
        // String formatdagi sana keladi (YYYY-MM-DD), Toshkent vaqtiga o'giramiz
        const [startYear, startMonth, startDay] = startDate
          .split('-')
          .map(Number);
        const [endYear, endMonth, endDay] = endDate.split('-').map(Number);

        // Toshkent vaqtida 00:00:00 va 23:59:59 ni UTC ga o'girish
        start =
          Date.UTC(startYear, startMonth - 1, startDay, 0, 0, 0, 0) -
          UZB_OFFSET_MS;
        end =
          Date.UTC(endYear, endMonth - 1, endDay, 23, 59, 59, 999) -
          UZB_OFFSET_MS;
      } else {
        // Toshkent vaqtida hozirgi kunning oxirini olish
        const uzNowMs = now + UZB_OFFSET_MS;
        const uzNow = new Date(uzNowMs);
        const todayYear = uzNow.getUTCFullYear();
        const todayMonth = uzNow.getUTCMonth();
        const todayDay = uzNow.getUTCDate();

        // Bugungi kunning oxiri (23:59:59) Toshkent vaqtida
        end =
          Date.UTC(todayYear, todayMonth, todayDay, 23, 59, 59, 999) -
          UZB_OFFSET_MS;

        switch (period) {
          case 'daily':
            start = end - 30 * 24 * 60 * 60 * 1000; // Oxirgi 30 kun
            break;
          case 'weekly':
            start = end - 12 * 7 * 24 * 60 * 60 * 1000; // Oxirgi 12 hafta
            break;
          case 'monthly':
            start = end - 12 * 30 * 24 * 60 * 60 * 1000; // Oxirgi 12 oy
            break;
          case 'yearly':
            start = end - 5 * 365 * 24 * 60 * 60 * 1000; // Oxirgi 5 yil
            break;
        }
      }

      // SQL formatlar - Toshkent vaqti zonasi bilan (UTC+5)
      // PostgreSQL da timestamp ni Toshkent vaqtiga o'girish
      // MUHIM: bitta AT TIME ZONE — timestamptz'ni to'g'ridan-to'g'ri Toshkent
      // kalendar kuniga o'giradi (session TZ'ga bog'liq EMAS). Ilgari qo'shaloq
      // "AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tashkent'" siljishni bekor qilib,
      // UTC kuni bo'yicha bucketlar edi (production UTC session'da xato edi).
      const tzConvert =
        "TO_TIMESTAMP(o.sold_at / 1000) AT TIME ZONE 'Asia/Tashkent'";

      switch (period) {
        case 'daily':
          groupFormat = `TO_CHAR(${tzConvert}, 'YYYY-MM-DD')`;
          labelFormat = 'DD.MM';
          break;
        case 'weekly':
          groupFormat = `TO_CHAR(${tzConvert}, 'IYYY-IW')`;
          labelFormat = 'WW';
          break;
        case 'monthly':
          groupFormat = `TO_CHAR(${tzConvert}, 'YYYY-MM')`;
          labelFormat = 'MM.YYYY';
          break;
        case 'yearly':
          groupFormat = `TO_CHAR(${tzConvert}, 'YYYY')`;
          labelFormat = 'YYYY';
          break;
      }

      const result = await this.orderRepo.query(
        `
        SELECT
          ${groupFormat} as period,
          TO_CHAR(TO_TIMESTAMP(MIN(o.sold_at) / 1000) AT TIME ZONE 'Asia/Tashkent', '${labelFormat}') as label,
          COUNT(o.id) as orders_count,
          COALESCE(SUM(
            CASE
              -- Agar saqlangan tariflar mavjud bo'lsa, ularni ishlatamiz
              WHEN o.market_tariff IS NOT NULL AND o.courier_tariff IS NOT NULL THEN
                COALESCE(o.market_tariff, 0) - COALESCE(o.courier_tariff, 0)
              -- Aks holda eski usul (backward compatibility)
              WHEN o.where_deliver = 'address' THEN
                COALESCE(m.tariff_home, 0) - COALESCE(c.tariff_home, 0)
              ELSE
                COALESCE(m.tariff_center, 0) - COALESCE(c.tariff_center, 0)
            END
          ), 0) as revenue
        FROM "order" o
        LEFT JOIN "users" m ON m.id = o.user_id
        LEFT JOIN "post" p ON p.id = o.post_id
        LEFT JOIN "users" c ON c.id = p.courier_id
        WHERE o.status IN ('sold', 'paid', 'partly_paid')
          AND o.sold_at >= $1
          AND o.sold_at <= $2
          AND o.sold_at IS NOT NULL
        GROUP BY ${groupFormat}
        ORDER BY period ASC
        `,
        [start, end],
      );

      /**
       * ── KURYER SHTRAFI — POCHTA FOYDASINING BIR QISMI ──────────────
       *
       * Qulflangan qaror: shtraf pochta foydasiga tushadi va investor
       * ulushiga ham ta'sir qiladi. Bu SQL esa investor hisobining
       * YALPI-MARJA MANBAI (`investor-ledger.service.ts` uni
       * `getRevenueStats('daily', …)` deb chaqiradi va har kun uchun
       * `(revenue − opex) × bps` hisoblaydi), shuning uchun shtraf
       * AYNAN shu yerga qo'shilishi kerak.
       *
       * ⚠️ NEGA ALOHIDA SO'ROV, `LEFT JOIN` EMAS.
       *
       * Yuqoridagi so'rov buyurtma qatorlarini `GROUP BY` bilan
       * jamlaydi. Bitta buyurtmada esa bir nechta shtraf qatori
       * bo'lishi mumkin (shtraf + uni bekor qilish). JOIN qilinsa
       * o'sha buyurtmaning MARJASI ham shtraf qatorlari soniga
       * KO'PAYIB ketardi — ya'ni foyda jimgina shishib chiqardi.
       *
       * ⚠️ NEGA `financial_balance_history`, `courier_penalty_entry` EMAS.
       *
       * FBH qatori FAQAT haqiqiy pul harakatida yoziladi; soya
       * rejimidagi yozuvlar u yerga UMUMAN tushmaydi. Ya'ni «soyani
       * chiqarib tashlash» filtrini qo'lda yozish kerak emas va uni
       * unutib qo'yish xavfi yo'q. `amount` ishorali: musbat = shtraf
       * (foyda oshadi), manfiy = bonus yoki bekor qilish (kamayadi).
       *
       * ⚠️ NEGA SHTRAFNING O'Z SANASI, `sold_at` EMAS.
       *
       * Ikki sabab: (1) shtraf BEKOR yo'lida ham yoziladi, bekor
       * buyurtmada esa `sold_at` YO'Q — u jimgina tushib qolardi;
       * (2) bekor qilish qatori asl shtrafdan kunlar keyin tug'iladi va
       * `sold_at` ga bog'lansa YOPILGAN kunning investor ulushini
       * retroaktiv o'zgartirardi.
       */
      const penaltyTz =
        "TO_TIMESTAMP(h.created_at / 1000) AT TIME ZONE 'Asia/Tashkent'";
      const penaltyGroup = groupFormat.replace(tzConvert, penaltyTz);

      const penaltyRows = await this.orderRepo.query(
        `
        SELECT
          ${penaltyGroup} as period,
          TO_CHAR(
            TO_TIMESTAMP(MIN(h.created_at) / 1000) AT TIME ZONE 'Asia/Tashkent',
            '${labelFormat}'
          ) as label,
          COALESCE(SUM(h.amount), 0) as penalty
        FROM "financial_balance_history" h
        WHERE h.source_type = 'courier_penalty'
          AND h.created_at >= $1
          AND h.created_at <= $2
        GROUP BY ${penaltyGroup}
        `,
        [start, end],
      );

      /**
       * ⚠️ SHTRAFLI, LEKIN SOTUVSIZ KUN YO'QOLMASLIGI KERAK.
       *
       * `investor-ledger.service.ts` kunlar to'plamini `series ∪ opex ∪
       * distribution` dan yasaydi. Agar shtraf shu seriyaga
       * qo'shilmasa, sotuv bo'lmagan kundagi shtraf (bekor yo'li yoki
       * dam olish kuni) hech qaysi kunga tushmay, investor hisobidan
       * butunlay yo'qolardi. Shuning uchun birlashtirish — oddiy
       * qo'shish emas, IKKI TOMONLAMA (union).
       */
      const byPeriod = new Map<
        string,
        { period: string; label: string; ordersCount: number; revenue: number; penalty: number }
      >();

      for (const item of result as any[]) {
        byPeriod.set(String(item.period), {
          period: String(item.period),
          label: item.label,
          ordersCount: Number(item.orders_count) || 0,
          revenue: Number(item.revenue) || 0,
          penalty: 0,
        });
      }

      for (const row of penaltyRows as any[]) {
        const key = String(row.period);
        const penalty = Number(row.penalty) || 0;
        const existing = byPeriod.get(key);
        if (existing) {
          existing.penalty = penalty;
          existing.revenue += penalty;
        } else {
          byPeriod.set(key, {
            period: key,
            // Sotuvsiz kunda `MIN(o.sold_at)` yo'q — yorliq shtraf
            // yozuvining sanasidan olinadi.
            label: row.label ?? key,
            ordersCount: 0,
            revenue: penalty,
            penalty,
          });
        }
      }

      const formattedResult = [...byPeriod.values()].sort((a, b) =>
        a.period < b.period ? -1 : a.period > b.period ? 1 : 0,
      );

      // Jami daromad — shtraf allaqachon `revenue` ichida.
      const totalRevenue = formattedResult.reduce(
        (sum: number, item: any) => sum + item.revenue,
        0,
      );
      const totalOrders = formattedResult.reduce(
        (sum: number, item: any) => sum + item.ordersCount,
        0,
      );
      /** Shaffoflik uchun alohida ham ko'rsatiladi. */
      const totalPenalty = formattedResult.reduce(
        (sum: number, item: any) => sum + item.penalty,
        0,
      );

      return successRes(
        {
          data: formattedResult,
          summary: {
            totalRevenue,
            totalOrders,
            /**
             * `totalRevenue` ICHIDA. Alohida chiqariladi, chunki
             * «daromad nega o'zgardi» savoliga javob kerak bo'ladi.
             */
            totalPenalty,
            avgRevenue:
              formattedResult.length > 0
                ? Math.round(totalRevenue / formattedResult.length)
                : 0,
          },
        },
        200,
        `Revenue stats (${period})`,
      );
    } catch (error) {
      return catchError(error);
    }
  }

  async courierStat(user: JwtPayload, startDate?: string, endDate?: string) {
    try {
      const start = Number(startDate);
      const end = Number(endDate);

      const validStatuses = [
        Order_status.SOLD,
        Order_status.PAID,
        Order_status.PARTLY_PAID,
      ];

      // Courier ma'lumotlarini olish (tarifflar uchun - fallback)
      const courier = await this.userRepo.findOne({ where: { id: user.id } });
      const tariffHome = Number(courier?.tariff_home ?? 0);
      const tariffCenter = Number(courier?.tariff_center ?? 0);

      // Statistikani olish (profit alohida hisoblanadi)
      const statsResult = await this.orderRepo
        .createQueryBuilder('o')
        // Jami = harakat (davrda sotilgan YOKI bekor qilingan) — harakat modeli
        .select(
          `COUNT(CASE WHEN (o.sold_at BETWEEN :start AND :end AND o.status IN (:...validStatuses)) OR (o.cancelled_at BETWEEN :start AND :end AND o.status IN (:...cancelledStatuses)) THEN 1 END)`,
          'totalOrders',
        )
        .addSelect(
          `COUNT(CASE WHEN o.sold_at BETWEEN :start AND :end AND o.status IN (:...validStatuses) THEN 1 END)`,
          'soldOrders',
        )
        .addSelect(
          `COUNT(CASE WHEN o.cancelled_at BETWEEN :start AND :end AND o.status IN (:...cancelledStatuses) THEN 1 END)`,
          'canceledOrders',
        )
        // Saqlangan tariflar bo'yicha profit (yangi buyurtmalar uchun)
        .addSelect(
          `SUM(CASE WHEN o.sold_at BETWEEN :start AND :end AND o.status IN (:...validStatuses) AND o.courier_tariff IS NOT NULL THEN o.courier_tariff ELSE 0 END)`,
          'savedTariffProfit',
        )
        // Saqlangan tarifsiz buyurtmalar soni (eski buyurtmalar uchun fallback)
        .addSelect(
          `SUM(CASE WHEN o.sold_at BETWEEN :start AND :end AND o.status IN (:...validStatuses) AND o.courier_tariff IS NULL AND o.where_deliver = :addressType THEN 1 ELSE 0 END)`,
          'oldAddressCount',
        )
        .addSelect(
          `SUM(CASE WHEN o.sold_at BETWEEN :start AND :end AND o.status IN (:...validStatuses) AND o.courier_tariff IS NULL AND o.where_deliver != :addressType THEN 1 ELSE 0 END)`,
          'oldCenterCount',
        )
        .innerJoin('o.post', 'post')
        .where('post.courier_id = :courierId', { courierId: user.id })
        .setParameters({
          start,
          end,
          validStatuses,
          // ⚠️ CANCELLED_SENT ro'yxatda YO'Q edi: kuryer bekor qilib
          // pochtaga topshirgandan keyin buyurtma uning statistikasidan
          // BUTUNLAY tushib qolardi. Yangi oqimda bu oyna kunlarga cho'ziladi
          // (market kelguncha), ya'ni kuryer KPI si jimgina pasayardi.
          cancelledStatuses: [
            Order_status.CANCELLED,
            Order_status.CANCELLED_SENT,
            Order_status.CLOSED,
          ],
          addressType: Where_deliver.ADDRESS,
        })
        .getRawOne();

      const totalOrders = Number(statsResult?.totalOrders) || 0;
      const soldOrders = Number(statsResult?.soldOrders) || 0;
      const canceledOrders = Number(statsResult?.canceledOrders) || 0;

      // Profit hisoblash - yangi va eski buyurtmalar uchun
      const savedTariffProfit = Number(statsResult?.savedTariffProfit) || 0;
      const oldAddressCount = Number(statsResult?.oldAddressCount) || 0;
      const oldCenterCount = Number(statsResult?.oldCenterCount) || 0;
      const oldOrdersProfit =
        oldAddressCount * tariffHome + oldCenterCount * tariffCenter;
      const profit = savedTariffProfit + oldOrdersProfit;

      const successRate =
        totalOrders > 0
          ? Number(((soldOrders * 100) / totalOrders).toFixed(2))
          : 0;

      return successRes(
        { totalOrders, soldOrders, canceledOrders, profit, successRate },
        200,
        'Couriers stats',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  async marketStat(user: JwtPayload, startDate?: string, endDate?: string) {
    try {
      const start = Number(startDate);
      const end = Number(endDate);

      // Operator uchun market_id ni olish
      let effectiveMarketId = user.id;
      if (user.role === Roles.OPERATOR) {
        const operatorUser = await this.userRepo.findOne({
          where: { id: user.id, role: Roles.OPERATOR },
        });
        if (operatorUser?.market_id) {
          effectiveMarketId = operatorUser.market_id;
        }
      }

      const validStatuses = [
        Order_status.SOLD,
        Order_status.PAID,
        Order_status.PARTLY_PAID,
      ];

      // Har bir ko'rsatkich O'Z sanasi bo'yicha, mustaqil sanaladi:
      //  • Jami (totalOrders)   = shu davrda YARATILGAN haqiqiy buyurtmalar
      //    (created_at). Draft (CREATED) va partlySold sun'iy bola-orderlari
      //    (parent_order_id) CHIQARIB TASHLANADI — ular market qo'ygan buyurtma
      //    emas. Bu market o'zining /orders ro'yxatida ko'radigan ta'rif bilan
      //    bir xil (status != CREATED).
      //  • Sotildi (soldOrders) = shu davrda SOTILGAN (sold_at)
      //  • Bekor (canceledOrders) = shu davrda BEKOR qilingan (cancelled_at)
      // Jami endi "sotildi + bekor" EMAS — u davrda yaratilgan buyurtmalar soni.
      const statsResult = await this.orderRepo
        .createQueryBuilder('o')
        .select(
          `COUNT(CASE WHEN o.created_at BETWEEN :start AND :end AND o.status != :createdStatus AND o.parent_order_id IS NULL THEN 1 END)`,
          'totalOrders',
        )
        .addSelect(
          `COUNT(CASE WHEN o.sold_at BETWEEN :start AND :end AND o.status IN (:...validStatuses) THEN 1 END)`,
          'soldOrders',
        )
        .addSelect(
          `COUNT(CASE WHEN o.cancelled_at BETWEEN :start AND :end AND o.status IN (:...cancelledStatuses) THEN 1 END)`,
          'canceledOrders',
        )
        .addSelect(
          `SUM(CASE WHEN o.sold_at BETWEEN :start AND :end AND o.status IN (:...validStatuses) THEN o.to_be_paid ELSE 0 END)`,
          'profit',
        )
        .where('o.user_id = :marketId', { marketId: effectiveMarketId })
        .setParameters({
          start,
          end,
          validStatuses,
          // CANCELLED_SENT (bekor qilinib pochtaga yuborilgan) ham bekor
          // hisoblanadi — aks holda qaytish yo'lida statistikadan yo'qolardi.
          cancelledStatuses: [
            Order_status.CANCELLED,
            Order_status.CANCELLED_SENT,
            Order_status.CLOSED,
          ],
          createdStatus: Order_status.CREATED,
        })
        .getRawOne();

      const totalOrders = Number(statsResult?.totalOrders) || 0;
      const soldOrders = Number(statsResult?.soldOrders) || 0;
      const canceledOrders = Number(statsResult?.canceledOrders) || 0;
      const profit = Number(statsResult?.profit) || 0;

      const successRate =
        totalOrders > 0
          ? Number(((soldOrders * 100) / totalOrders).toFixed(2))
          : 0;

      return successRes(
        {
          totalOrders,
          soldOrders,
          canceledOrders,
          profit,
          successRate,
        },
        200,
        'Market stats',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  async remove(id: string, user?: JwtPayload) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const order = await queryRunner.manager.findOne(OrderEntity, {
        where: { id },
      });
      if (!order) {
        throw new NotFoundException('Order not found');
      }

      // Market uchun qo'shimcha tekshiruvlar
      if (user?.role === Roles.MARKET) {
        // Faqat o'z buyurtmasini o'chirish
        if (order.user_id !== user.id) {
          throw new BadRequestException('Bu buyurtma sizga tegishli emas');
        }
        // Market faqat NEW statusdagi buyurtmalarni o'chirishi mumkin
        if (order.status !== Order_status.NEW) {
          throw new BadRequestException(
            "Faqat yangi buyurtmalarni o'chirish mumkin",
          );
        }
        // add_order ruxsatini tekshirish
        const market = await queryRunner.manager.findOne(UserEntity, {
          where: { id: user.id },
        });
        if (!market?.add_order) {
          throw new BadRequestException(
            "Sizga buyurtma o'chirish ruxsati berilmagan",
          );
        }
      }

      // Operator uchun qo'shimcha tekshiruvlar
      if (user?.role === Roles.OPERATOR) {
        const operatorUser = await queryRunner.manager.findOne(UserEntity, {
          where: { id: user.id, role: Roles.OPERATOR },
        });
        if (!operatorUser?.market_id) {
          throw new BadRequestException('Operator marketga biriktirilmagan');
        }
        // Faqat o'z marketining buyurtmasini o'chirish
        if (order.user_id !== operatorUser.market_id) {
          throw new BadRequestException(
            'Bu buyurtma sizning marketingizga tegishli emas',
          );
        }
        // Operator faqat NEW statusdagi buyurtmalarni o'chirishi mumkin
        if (order.status !== Order_status.NEW) {
          throw new BadRequestException(
            "Faqat yangi buyurtmalarni o'chirish mumkin",
          );
        }
        // add_order ruxsatini tekshirish
        const market = await queryRunner.manager.findOne(UserEntity, {
          where: { id: operatorUser.market_id },
        });
        if (!market?.add_order) {
          throw new BadRequestException(
            "Marketga buyurtma o'chirish ruxsati berilmagan",
          );
        }
      }

      const acceptedStatuses = [Order_status.NEW, Order_status.RECEIVED];
      if (!acceptedStatuses.includes(order.status)) {
        throw new BadRequestException('You can not delete...!!!');
      }

      // Activity log — o'chirishdan oldin yozamiz
      this.activityLog.log({
        entity_type: 'order',
        entity_id: id,
        action: 'deleted',
        old_value: {
          order_number: order.order_number,
          status: order.status,
          total_price: order.total_price,
          customer_id: order.customer_id,
        },
        description: `Buyurtma #${order.order_number} o'chirildi — ${order.total_price} so'm (${orderStatusUz(order.status)})`,
        user,
      });

      // Post ID ni olish (oddiy post yoki canceled post)
      const postId = order.post_id || order.canceled_post_id;

      // Almashtirish buyurtmasi o'chirilyapti — eski buyurtmani bo'shatamiz
      // (audit orders-7).
      await this.releaseReplacementIfNotCollected(queryRunner.manager, order);

      // Orderni soft-delete qilish (deleted_at = NOW). Fizik o'chirilmaydi —
      // moliyaviy audit va activity log uchun saqlanib qoladi.
      await queryRunner.manager.softDelete(OrderEntity, { id });

      // Agar order postga tegishli bo'lsa, postni yangilash
      if (postId) {
        const post = await queryRunner.manager.findOne(PostEntity, {
          where: { id: postId },
        });

        if (post) {
          // Aktiv orderlar (soft-deleted'siz) — post statistikasi uchun
          const remainingOrdersCount = await queryRunner.manager.count(
            OrderEntity,
            {
              where: [{ post_id: postId }, { canceled_post_id: postId }],
            },
          );
          // Hamma orderlar (soft-deleted bilan) — postni o'chirish qarori uchun
          const totalIncludingDeleted = await queryRunner.manager.count(
            OrderEntity,
            {
              where: [{ post_id: postId }, { canceled_post_id: postId }],
              withDeleted: true,
            },
          );

          if (totalIncludingDeleted === 0) {
            // Hech qanday order (soft-deleted ham) qolmagan — postni o'chirish xavfsiz
            await queryRunner.manager.delete(PostEntity, { id: postId });
          } else if (remainingOrdersCount === 0) {
            if (post.status === Post_status.NEW) {
              // Jo'natilmagan (NEW) pochtada aktiv buyurtma qolmadi — bu shunchaki
              // yig'ish "savati", uni saqlashning audit qiymati yo'q (buyurtma
              // auditi order qatori + activity_log'da turadi). O'CHIRAMIZ;
              // soft-deleted buyurtmalar FK (onDelete: SET NULL) orqali ajraladi.
              // Aks holda 0-buyurtmali bo'sh NEW pochta ro'yxatda qolib ketardi.
              await queryRunner.manager.delete(PostEntity, { id: postId });
            } else {
              // Jo'natilgan/qabul qilingan/bekor pochta — soft-deleted'lar bor,
              // audit uchun saqlanadi, faqat 0 ga tushiriladi.
              await queryRunner.manager.update(
                PostEntity,
                { id: postId },
                { order_quantity: 0, post_total_price: 0 },
              );
            }
          } else {
            // Qolgan orderlarning umumiy summasini hisoblash
            const remainingOrders = await queryRunner.manager.find(
              OrderEntity,
              {
                where: [{ post_id: postId }, { canceled_post_id: postId }],
              },
            );

            const newTotalPrice = remainingOrders.reduce(
              (sum, o) => sum + (Number(o.total_price) || 0),
              0,
            );

            // Postni yangilash
            await queryRunner.manager.update(
              PostEntity,
              { id: postId },
              {
                order_quantity: remainingOrdersCount,
                post_total_price: newTotalPrice,
              },
            );
          }
        }
      }

      await queryRunner.commitTransaction();
      return successRes({}, 200, 'Order deleted');
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Export orders to Excel with streaming (katta ma'lumotlar uchun)
   * Pagination o'rniga cursor-based streaming ishlatiladi
   */
  async exportOrdersToExcel(
    res: Response,
    filters: {
      status?: string | string[];
      marketId?: string;
      regionId?: string;
      search?: string;
      startDate?: string;
      endDate?: string;
    },
  ) {
    try {
      // Excel workbook yaratish (streaming mode)
      const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
        stream: res,
        useStyles: true,
      });

      const worksheet = workbook.addWorksheet('Orders');

      // Header row
      worksheet.columns = [
        { header: 'ID', key: 'id', width: 10 },
        { header: 'Buyurtma raqami', key: 'order_number', width: 15 },
        { header: 'Market', key: 'market', width: 20 },
        { header: 'Mijoz ismi', key: 'customer_name', width: 20 },
        { header: 'Telefon', key: 'phone', width: 15 },
        { header: 'Viloyat', key: 'region', width: 15 },
        { header: 'Tuman', key: 'district', width: 15 },
        { header: 'Manzil', key: 'address', width: 25 },
        { header: 'Jami narx', key: 'total_price', width: 15 },
        { header: "To'langan", key: 'paid_amount', width: 15 },
        { header: "To'lanishi kerak", key: 'to_be_paid', width: 15 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Yaratilgan sana', key: 'created_at', width: 20 },
        { header: 'Kuriyer', key: 'courier', width: 20 },
      ];

      // Header style
      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' },
      };

      // Response headers
      const filename = `orders_${new Date().toISOString().split('T')[0]}.xlsx`;
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filename}"`,
      );
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );

      // Cursor-based pagination bilan ma'lumotlarni olish
      const BATCH_SIZE = 500;
      let lastId: string | null = null;
      let hasMore = true;
      let rowNumber = 1;

      while (hasMore) {
        // Query builder
        const qb = this.orderRepo
          .createQueryBuilder('order')
          .leftJoinAndSelect('order.customer', 'customer')
          .leftJoinAndSelect('order.district', 'orderDistrict')
          .leftJoinAndSelect('orderDistrict.region', 'orderRegion')
          .leftJoinAndSelect('customer.district', 'district')
          .leftJoinAndSelect('district.region', 'region')
          .leftJoinAndSelect('order.market', 'market')
          .leftJoinAndSelect('order.post', 'post')
          .leftJoinAndSelect('post.courier', 'courier')
          .orderBy('order.id', 'ASC')
          .take(BATCH_SIZE);

        // Cursor
        if (lastId) {
          qb.andWhere('order.id > :lastId', { lastId });
        }

        // Filters
        if (filters.status) {
          const statusArray = Array.isArray(filters.status)
            ? filters.status
            : [filters.status];
          qb.andWhere('order.status IN (:...statuses)', {
            statuses: statusArray,
          });
        } else {
          qb.andWhere('order.status != :createdStatus', {
            createdStatus: Order_status.CREATED,
          });
        }

        if (filters.marketId) {
          qb.andWhere('order.user_id = :marketId', {
            marketId: filters.marketId,
          });
        }

        if (filters.regionId) {
          qb.andWhere(
            '(orderRegion.id = :regionId OR (orderDistrict.id IS NULL AND region.id = :regionId))',
            { regionId: filters.regionId },
          );
        }

        if (filters.search) {
          qb.andWhere(
            '(customer.name ILIKE :search OR customer.phone_number ILIKE :search OR CAST("order".order_number AS TEXT) ILIKE :search)',
            { search: `%${filters.search}%` },
          );
        }

        // Date filters
        if (filters.startDate) {
          const startMs = toUzbekistanTimestamp(filters.startDate, false);
          qb.andWhere('order.created_at >= :startDate', { startDate: startMs });
        }
        if (filters.endDate) {
          const endMs = toUzbekistanTimestamp(filters.endDate, true);
          qb.andWhere('order.created_at <= :endDate', { endDate: endMs });
        }

        const orders = await qb.getMany();

        if (orders.length === 0) {
          hasMore = false;
          break;
        }

        // Ma'lumotlarni Excel ga yozish
        for (const order of orders) {
          rowNumber++;
          const row = worksheet.addRow({
            id: rowNumber - 1,
            order_number: order.qr_code_token?.slice(-8) || '-',
            market: order.market?.name || '-',
            customer_name: order.customer?.name || '-',
            phone: order.customer?.phone_number || '-',
            region:
              order.district?.region?.name ||
              order.customer?.district?.region?.name ||
              '-',
            district:
              order.district?.name || order.customer?.district?.name || '-',
            address: order.customer?.address || '-',
            total_price: order.total_price || 0,
            paid_amount: order.paid_amount || 0,
            to_be_paid: order.to_be_paid || 0,
            status: order.status,
            created_at: order.created_at
              ? new Date(Number(order.created_at)).toLocaleString('uz-UZ')
              : '-',
            courier: order.post?.courier?.name || '-',
          });

          // Commit row (memory optimization)
          row.commit();
        }

        // Keyingi batch uchun cursor
        lastId = orders[orders.length - 1].id;

        // Agar olingan ma'lumotlar BATCH_SIZE dan kam bo'lsa, boshqa ma'lumot yo'q
        if (orders.length < BATCH_SIZE) {
          hasMore = false;
        }
      }

      // Workbook ni yopish va stream'ni tugatish
      await workbook.commit();
    } catch (error) {
      this.logger.error('Excel export error:', error);
      if (!res.headersSent) {
        res
          .status(500)
          .json({ message: 'Excel export failed', error: error.message });
      }
    }
  }

  // Buyurtma manzilini yangilash (faqat buyurtma uchun, mijozga tegmaydi)
  async updateOrderAddress(
    id: string,
    updateOrderAddressDto: UpdateOrderAddressDto,
    user?: JwtPayload,
  ): Promise<object> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const order = await queryRunner.manager.findOne(OrderEntity, {
        where: { id },
      });

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      // ELCHI: posilka Elchi'da — mijoz ma'lumoti va manzil Elchi'da
      // saqlangan, bu yerdagi o'zgarish unga bormaydi (B7). Sababi aytiladi.
      if (isElchiControlled(order)) {
        const touched = elchiHeldFieldsTouched(
          order as unknown as Record<string, unknown>,
          updateOrderAddressDto as unknown as Record<string, unknown>,
        );
        throw new ConflictException(
          elchiEditLockedMessage(order.order_number, touched),
        );
      }

      /**
       * ELCHI'GA YETMAGAN BUYURTMA (staging 1-topilma, 2026-12-11).
       *
       * Pochta Elchi vakil-kuryeriga jo'natilgach buyurtma «Yo'lda» bo'ladi.
       * Elchi posilkani rad etsa (masalan telefon xato), dispatch oynasi
       * «sababi tuzatilgach qayta jo'nating» deydi — lekin bu yerdagi
       * holat qoidasi tahrirni to'sardi va operator sababni tuzata olmasdi.
       * Endi shu holatda mijoz ismi/telefoni va manzilni tuzatish mumkin;
       * tuman emas (pochta allaqachon kuryerda, uni ko'chirib bo'lmaydi).
       */
      let elchiUndispatched = false;
      if (
        order.status !== Order_status.NEW &&
        order.status !== Order_status.RECEIVED
      ) {
        const shipment =
          order.status === Order_status.ON_THE_ROAD
            ? await queryRunner.manager.findOne(ElchiShipmentEntity, {
                where: { order_id: order.id },
              })
            : null;
        elchiUndispatched = isElchiUndispatchedEditable(order, shipment);
        if (!elchiUndispatched) {
          throw new BadRequestException(
            "Bu holatdagi buyurtma manzilini o'zgartirish mumkin emas",
          );
        }
        if (
          updateOrderAddressDto.district_id &&
          updateOrderAddressDto.district_id !== order.district_id
        ) {
          throw new BadRequestException(
            "Elchi'ga yetmagan buyurtmaning tumanini o'zgartirib bo'lmaydi — " +
              'pochta Elchi kuryerida. Tuman moslashini Elchi sozlamalarida ' +
              "tuzating yoki buyurtmani omborga qaytaring.",
          );
        }
      }

      // District mavjudligini tekshirish (Elchi holatida tuman o'zgarmaydi —
      // yuqorida tekshirildi, pochta mantiqiga tegilmaydi).
      if (updateOrderAddressDto.district_id && !elchiUndispatched) {
        const district = await queryRunner.manager.findOne(DistrictEntity, {
          where: { id: updateOrderAddressDto.district_id },
        });
        if (!district) {
          throw new NotFoundException('District not found');
        }
        order.district_id = updateOrderAddressDto.district_id;

        // RECEIVED buyurtma uchun: viloyat o'zgarganda pochtani ham yangilash
        if (order.status === Order_status.RECEIVED && order.post_id) {
          const oldPost = await queryRunner.manager.findOne(PostEntity, {
            where: { id: order.post_id },
          });

          // Yangi district ning viloyati eski post viloyatidan farq qilsa
          if (oldPost && oldPost.region_id !== district.assigned_region) {
            // Yangi viloyat uchun NEW post topish yoki yaratish
            let newPost = await queryRunner.manager.findOne(PostEntity, {
              where: {
                region_id: district.assigned_region,
                status: Post_status.NEW,
              },
            });
            if (!newPost) {
              newPost = queryRunner.manager.create(PostEntity, {
                region_id: district.assigned_region,
                qr_code_token: generateCustomToken(),
                post_total_price: 0,
                order_quantity: 0,
                status: Post_status.NEW,
              });
              await queryRunner.manager.save(newPost);
            }

            // Eski post statistikasini kamaytirish
            oldPost.post_total_price =
              Number(oldPost.post_total_price ?? 0) -
              Number(order.total_price ?? 0);
            oldPost.order_quantity = Math.max(
              Number(oldPost.order_quantity ?? 0) - 1,
              0,
            );
            await queryRunner.manager.save(oldPost);

            // Yangi post statistikasini oshirish
            newPost.post_total_price =
              Number(newPost.post_total_price ?? 0) +
              Number(order.total_price ?? 0);
            newPost.order_quantity = Number(newPost.order_quantity ?? 0) + 1;
            await queryRunner.manager.save(newPost);

            // Buyurtmaga yangi post tayinlash
            order.post_id = newPost.id;
          }
        }
      }

      if (updateOrderAddressDto.address !== undefined) {
        order.address = updateOrderAddressDto.address;
      }

      // Mijoz ma'lumotlarini yangilash
      if (
        updateOrderAddressDto.client_name ||
        updateOrderAddressDto.client_phone_number
      ) {
        const customer = await queryRunner.manager.findOne(UserEntity, {
          where: { id: order.customer_id, role: Roles.CUSTOMER },
        });
        if (customer) {
          if (updateOrderAddressDto.client_name) {
            customer.name = updateOrderAddressDto.client_name;
          }
          if (updateOrderAddressDto.client_phone_number) {
            customer.phone_number = updateOrderAddressDto.client_phone_number;
          }
          await queryRunner.manager.save(customer);
        }
      }

      await queryRunner.manager.save(order);
      await queryRunner.commitTransaction();

      this.activityLog.log({
        entity_type: 'order',
        entity_id: order.id,
        action: 'updated',
        new_value: {
          order_number: order.order_number,
          district_id: order.district_id,
          address: order.address,
        },
        description: elchiUndispatched
          ? `Buyurtma #${order.order_number} — Elchi'ga yetmagan, mijoz ` +
            `ma'lumoti/manzil tuzatildi (qayta jo'natish kerak)`
          : `Buyurtma #${order.order_number} manzili yangilandi`,
        user,
        ...(elchiUndispatched
          ? { metadata: { source: 'elchi_undispatched_fix' } }
          : {}),
      });

      return successRes(order, 200, 'Order address updated');
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Tashqi saytlardan kelgan buyurtmalarni qabul qilish (Universal)
   * Buyurtmalar to'g'ridan-to'g'ri RECEIVED holatida yaratiladi va pochtaga qo'shiladi
   * Field mapping orqali har qanday tashqi API strukturasini qo'llab-quvvatlaydi
   */
  /**
   * Tashqi buyurtma dublikat ekanligini tekshirish
   * Telefon raqami + qr_code bo'yicha bazada mavjud buyurtmani qidiradi
   */
  async checkDuplicateOrder(dto: {
    phone: string;
    qr_code: string;
    integration_id: string;
  }): Promise<object> {
    try {
      const { phone, qr_code, integration_id } = dto;

      // Integratsiya orqali market_id ni olish
      const integration =
        await this.externalIntegrationService.getIntegrationEntity(
          integration_id,
        );

      if (!integration) {
        return successRes({ isDuplicate: false }, 200, 'Integration not found');
      }

      const { market_id } = integration;

      // Telefon raqamni tozalash
      let cleanPhone = phone?.replace(/\D/g, '') || '';
      if (cleanPhone.length === 9) {
        cleanPhone = `998${cleanPhone}`;
      }

      const duplicates: any[] = [];

      // 1. qr_code (external_id) bo'yicha tekshirish - aynan shu buyurtma qayta qabul qilinayaptimi
      // MUHIM: faqat AKTIV holatlar (WAITING, ON_THE_ROAD) dublikat hisoblanadi.
      // Bekor qilingan/sotilgan/yopilgan buyurtmalar — yangi buyurtma deb qabul qilinishi kerak.
      if (qr_code) {
        const existingByQr = await this.orderRepo
          .createQueryBuilder('order')
          .leftJoinAndSelect('order.customer', 'customer')
          .leftJoinAndSelect('order.items', 'items')
          .leftJoinAndSelect('items.product', 'product')
          .where('order.user_id = :marketId', { marketId: market_id })
          .andWhere('order.deleted_at IS NULL')
          .andWhere('order.status IN (:...activeStatuses)', {
            activeStatuses: [Order_status.WAITING, Order_status.ON_THE_ROAD],
          })
          // Case-insensitive comparison — Caps Lock yoqiq paytida skanerlangan
          // QR ham mavjud buyurtmaga to'g'ri ulanishi uchun
          .andWhere(
            '(LOWER(order.external_id) = LOWER(:externalId) OR LOWER(order.qr_code_token) = LOWER(:qrCode))',
            { externalId: String(qr_code), qrCode: String(qr_code) },
          )
          .getMany();

        if (existingByQr.length > 0) {
          duplicates.push(
            ...existingByQr.map((o) => ({
              id: o.id,
              status: o.status,
              total_price: o.total_price,
              created_at: o.created_at,
              customer_name: o.customer?.name,
              customer_phone: o.customer?.phone_number,
              match_type: 'exact_qr',
              items: o.items?.map((i) => ({
                product_name: i.product?.name,
                quantity: i.quantity,
              })),
            })),
          );
        }
      }

      // 2. Telefon raqami bo'yicha shu marketdagi yangi/qabul qilingan buyurtmalarni tekshirish
      if (cleanPhone && cleanPhone.length >= 9) {
        const phonePattern = `%${cleanPhone.slice(-9)}%`;

        const existingByPhone = await this.orderRepo
          .createQueryBuilder('order')
          .leftJoinAndSelect('order.customer', 'customer')
          .leftJoinAndSelect('order.items', 'items')
          .leftJoinAndSelect('items.product', 'product')
          .where('order.user_id = :marketId', { marketId: market_id })
          .andWhere('order.deleted_at IS NULL')
          .andWhere('order.status IN (:...statuses)', {
            statuses: [
              Order_status.NEW,
              Order_status.RECEIVED,
              Order_status.ON_THE_ROAD,
            ],
          })
          .andWhere('customer.phone_number ILIKE :phone', {
            phone: phonePattern,
          })
          .andWhere(
            // Allaqachon qr bo'yicha topilganlarni takrorlamaslik
            duplicates.length > 0 ? 'order.id NOT IN (:...excludeIds)' : '1=1',
            {
              excludeIds:
                duplicates.length > 0 ? duplicates.map((d) => d.id) : [''],
            },
          )
          .orderBy('order.created_at', 'DESC')
          .take(5)
          .getMany();

        if (existingByPhone.length > 0) {
          duplicates.push(
            ...existingByPhone.map((o) => ({
              id: o.id,
              status: o.status,
              total_price: o.total_price,
              created_at: o.created_at,
              customer_name: o.customer?.name,
              customer_phone: o.customer?.phone_number,
              match_type: 'phone',
              items: o.items?.map((i) => ({
                product_name: i.product?.name,
                quantity: i.quantity,
              })),
            })),
          );
        }
      }

      return successRes(
        {
          isDuplicate: duplicates.length > 0,
          duplicates,
        },
        200,
        duplicates.length > 0
          ? `${duplicates.length} ta dublikat topildi`
          : 'Dublikat topilmadi',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  async receiveExternalOrders(
    dto: {
      integration_id: string;
      orders: any[]; // Dynamic structure based on field_mapping
    },
    user: JwtPayload,
  ): Promise<object> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const { integration_id, orders } = dto;

      if (!orders || orders.length === 0) {
        throw new BadRequestException("Buyurtmalar ro'yxati bo'sh");
      }

      // Integratsiya konfiguratsiyasini olish (entity to'g'ridan-to'g'ri)
      const integration =
        await this.externalIntegrationService.getIntegrationEntity(
          integration_id,
        );

      if (!integration) {
        throw new NotFoundException('Integratsiya topilmadi');
      }

      if (!integration.is_active) {
        throw new BadRequestException('Bu integratsiya faol emas');
      }

      const { market_id, slug: source, field_mapping } = integration;

      // Biriktirilgan marketni olish
      const market = await queryRunner.manager.findOne(UserEntity, {
        where: { id: market_id, role: Roles.MARKET },
      });

      if (!market) {
        throw new NotFoundException('Biriktirilgan market topilmadi');
      }

      // Marketning default tariff ni olish (where_deliver uchun)
      const defaultWhereDeliver = market.default_tariff || Where_deliver.CENTER;

      const createdOrders: OrderEntity[] = [];
      // Region bo'yicha post cache
      const postsByRegion: Map<string, PostEntity> = new Map();

      // OPTIMIZATION: Barcha districtlarni bir marta yuklash
      const allDistricts = await queryRunner.manager.find(DistrictEntity);
      const districtBySatoCode: Map<string, DistrictEntity> = new Map();
      for (const d of allDistricts) {
        if (d.sato_code) {
          districtBySatoCode.set(d.sato_code, d);
        }
      }
      const defaultDistrict = allDistricts[0] || null;
      if (!defaultDistrict) {
        throw new NotFoundException('Tizimda hech qanday tuman topilmadi');
      }

      // OPTIMIZATION: Customerlarni cache qilish
      const customerCache: Map<string, UserEntity> = new Map();

      // DUBLIKAT HIMOYA: Barcha external_id va qr_code'larni oldindan tekshirish
      const allExternalIds: string[] = [];
      const allQrCodes: string[] = [];
      for (const extOrder of orders) {
        const extId = this.getFieldValue(extOrder, field_mapping.id_field);
        const extQr = this.getFieldValue(extOrder, field_mapping.qr_code_field);
        if (extId) allExternalIds.push(String(extId));
        if (extQr) allQrCodes.push(String(extQr));
      }

      /**
       * ⚠️ BIR MARKET UCHUN IMPORTLAR KETMA-KET.
       *
       * Ikki operator bir vaqtda skanerlasa, ikkalasi ham "bazada yo'q"
       * deb ko'rib bitta posilkadan ikkita buyurtma yaratardi. Tranzaksiya
       * oxirigacha ushlanadigan qulf ikkinchi importni birinchisi tugashini
       * kutishga majbur qiladi — u endi yangi buyurtmani dublikat deb ko'radi.
       */
      await queryRunner.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `external_import:${market_id}`,
      ]);

      /**
       * DUBLIKAT MANTIGI: hali yo'lda yoki omborda turgan buyurtma dublikat
       * hisoblanadi. Bekor qilingan/sotilgan/yopilgan buyurtmalar — yangi
       * buyurtma sifatida qayta yaratilishi mumkin (mijoz qayta murojaat
       * qilgan bo'lishi mumkin).
       *
       * ⚠️ Avval faqat WAITING va ON_THE_ROAD tekshirilardi, import esa
       * buyurtmani RECEIVED holatida yaratadi. Ya'ni omborda turgan posilka
       * qayta skanerlansa ikkinchi buyurtma ochilardi: biri sotilib, ikkinchisi
       * «bekor» bo'lib qaytishga tushardi (2026-12-03 audit, integrations-4).
       */
      const ACTIVE_DUPLICATE_STATUSES = [
        Order_status.CREATED,
        Order_status.NEW,
        Order_status.RECEIVED,
        Order_status.WAITING,
        Order_status.ON_THE_ROAD,
      ];

      // Case-insensitive matching: Set'ga lowercase'da yozamiz, keyin
      // har bir incoming order ham lowercase'da tekshiriladi
      const existingExternalIds = new Set<string>();
      if (allExternalIds.length > 0) {
        const existingByExtId = await queryRunner.manager
          .createQueryBuilder(OrderEntity, 'order')
          .select('order.external_id')
          .where('order.user_id = :marketId', { marketId: market_id })
          .andWhere('order.deleted_at IS NULL')
          .andWhere('order.status IN (:...activeStatuses)', {
            activeStatuses: ACTIVE_DUPLICATE_STATUSES,
          })
          .andWhere('LOWER(order.external_id) IN (:...extIds)', {
            extIds: allExternalIds.map((id) => id.toLowerCase()),
          })
          .getMany();
        existingByExtId.forEach((o) =>
          existingExternalIds.add((o.external_id || '').toLowerCase()),
        );
      }

      const existingQrCodes = new Set<string>();
      if (allQrCodes.length > 0) {
        const existingByQr = await queryRunner.manager
          .createQueryBuilder(OrderEntity, 'order')
          .select('order.qr_code_token')
          .where('order.user_id = :marketId', { marketId: market_id })
          .andWhere('order.deleted_at IS NULL')
          .andWhere('order.status IN (:...activeStatuses)', {
            activeStatuses: ACTIVE_DUPLICATE_STATUSES,
          })
          .andWhere('LOWER(order.qr_code_token) IN (:...qrCodes)', {
            qrCodes: allQrCodes.map((q) => q.toLowerCase()),
          })
          .getMany();
        existingByQr.forEach((o) =>
          existingQrCodes.add((o.qr_code_token || '').toLowerCase()),
        );
      }

      const skippedOrders: string[] = [];

      for (const extOrder of orders) {
        // Field mapping orqali qiymatlarni olish
        const externalId = this.getFieldValue(extOrder, field_mapping.id_field);
        const qrCode = this.getFieldValue(
          extOrder,
          field_mapping.qr_code_field,
        );

        // DUBLIKAT TEKSHIRISH: external_id yoki qr_code allaqachon bazada bormi
        // Case-insensitive: Set lowercase'da to'ldirilgan, shuning uchun
        // tekshirish ham lowercase'da
        if (
          externalId &&
          existingExternalIds.has(String(externalId).toLowerCase())
        ) {
          skippedOrders.push(String(externalId));
          continue; // Bu buyurtma allaqachon qabul qilingan
        }
        if (qrCode && existingQrCodes.has(String(qrCode).toLowerCase())) {
          skippedOrders.push(String(qrCode));
          continue; // Bu buyurtma allaqachon qabul qilingan
        }

        const fullName = this.getFieldValue(
          extOrder,
          field_mapping.customer_name_field,
        );
        const phone = this.getFieldValue(extOrder, field_mapping.phone_field);
        const additionalPhone = this.getFieldValue(
          extOrder,
          field_mapping.extra_phone_field,
        );
        const rawDistrict = this.getFieldValue(
          extOrder,
          field_mapping.district_code_field,
        );
        const address = this.getFieldValue(
          extOrder,
          field_mapping.address_field,
        );
        const comment = this.getFieldValue(
          extOrder,
          field_mapping.comment_field,
        );
        const totalPrice = this.getFieldValue(
          extOrder,
          field_mapping.total_price_field,
        );
        const deliveryPrice = this.getFieldValue(
          extOrder,
          field_mapping.delivery_price_field,
        );
        const totalCount = this.getFieldValue(
          extOrder,
          field_mapping.total_count_field,
        );

        // SATO kod orqali district topish (OPTIMIZED - cache dan)
        const districtCode =
          rawDistrict !== undefined &&
          rawDistrict !== null &&
          rawDistrict !== 'undefined' &&
          rawDistrict !== 'null' &&
          rawDistrict !== ''
            ? String(rawDistrict)
            : '';

        let targetDistrict: DistrictEntity | null = null;

        if (districtCode) {
          // Avval to'liq SATO kod bilan cache dan qidirish
          targetDistrict = districtBySatoCode.get(districtCode) || null;

          // Agar topilmasa, partial match qilish (cache dan)
          if (!targetDistrict) {
            targetDistrict =
              allDistricts.find(
                (d) =>
                  d.sato_code?.endsWith(districtCode) ||
                  d.sato_code?.includes(districtCode),
              ) || null;
          }
        }

        // Agar district topilmasa, default district ishlatish
        if (!targetDistrict) {
          targetDistrict = defaultDistrict;
          if (districtCode) {
            this.logger.warn(
              `District topilmadi SATO kod: ${districtCode}, default ishlatilmoqda`,
            );
          }
        }

        const regionId =
          targetDistrict.assigned_region || targetDistrict.region_id;

        // Region uchun post topish yoki yaratish (cache dan)
        let post: PostEntity | undefined = postsByRegion.get(regionId);

        if (!post) {
          const foundPost = await queryRunner.manager.findOne(PostEntity, {
            where: { region_id: regionId, status: Post_status.NEW },
          });
          post = foundPost || undefined;

          if (!post) {
            post = queryRunner.manager.create(PostEntity, {
              region_id: regionId,
              qr_code_token: generateCustomToken(),
              post_total_price: 0,
              order_quantity: 0,
              status: Post_status.NEW,
            });
            await queryRunner.manager.save(post);
          }

          postsByRegion.set(regionId, post);
        }

        // Telefon raqamni olish va formatlash
        let phoneNumber =
          phone ||
          `unknown_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        // +998 prefix qo'shish (agar yo'q bo'lsa)
        if (phoneNumber && !phoneNumber.startsWith('unknown_')) {
          // Faqat raqamlarni olish
          const cleanPhone = phoneNumber.replace(/\D/g, '');
          if (cleanPhone.length === 9) {
            // 901234567 -> +998901234567
            phoneNumber = `+998${cleanPhone}`;
          } else if (cleanPhone.length === 12 && cleanPhone.startsWith('998')) {
            // 998901234567 -> +998901234567
            phoneNumber = `+${cleanPhone}`;
          } else if (!phoneNumber.startsWith('+998')) {
            // Boshqa formatlar uchun +998 qo'shish
            phoneNumber = `+998${cleanPhone.slice(-9)}`;
          }
        }

        const customerName = fullName || 'Tashqi mijoz';

        // Mijozni topish yoki yaratish (OPTIMIZED - cache dan)
        let customer = customerCache.get(phoneNumber);

        if (!customer) {
          const foundCustomer = await queryRunner.manager.findOne(UserEntity, {
            where: {
              phone_number: phoneNumber,
              role: Roles.CUSTOMER,
            },
          });

          if (foundCustomer) {
            customer = foundCustomer;
          } else {
            customer = queryRunner.manager.create(UserEntity, {
              name: customerName,
              phone_number: phoneNumber,
              role: Roles.CUSTOMER,
              district_id: targetDistrict.id,
              address: address || '',
              extra_number: additionalPhone || undefined,
            });
            await queryRunner.manager.save(customer);
          }

          customerCache.set(phoneNumber, customer);
        }

        // Narxni hisoblash: total_price + delivery_price
        const productPriceNum = Number(totalPrice) || 0;
        const deliveryPriceNum = Number(deliveryPrice) || 0;
        const finalTotalPrice = productPriceNum + deliveryPriceNum;

        // QR kod token (tashqi QR koddan foydalanish). Ichki skan qidiruvlari
        // (findByQrCode, kuryer skaneri, receiveWithScaner) kirishni
        // normalizeQrToken bilan KICHIK harfga o'tkazib, aniq tenglik bilan
        // izlaydi — shuning uchun tokenni ham shu shaklda saqlaymiz. Aks holda
        // aralash registrli tashqi QR (masalan Butsy `pc_17zVBH...`) hech qachon
        // topilmaydi.
        const qrCodeToken = qrCode
          ? normalizeQrToken(String(qrCode))
          : generateCustomToken();

        // Izoh yaratish
        const orderComment = [
          comment,
          additionalPhone ? `Qo'shimcha tel: ${additionalPhone}` : null,
        ]
          .filter(Boolean)
          .join(' | ');

        // Buyurtma yaratish - to'g'ridan-to'g'ri RECEIVED holatida
        const newOrder = queryRunner.manager.create(OrderEntity, {
          user_id: market_id,
          customer_id: customer.id,
          district_id: targetDistrict.id,
          post_id: post.id,
          total_price: finalTotalPrice,
          where_deliver: defaultWhereDeliver,
          status: Order_status.RECEIVED,
          qr_code_token: qrCodeToken,
          comment: orderComment,
          address: address || customer.address,
          operator: `external_${source}`,
          external_id: String(externalId),
          product_quantity: Number(totalCount) || 1,
        });

        await queryRunner.manager.save(newOrder);

        // Post statistikasini yangilash
        post.post_total_price =
          Number(post.post_total_price ?? 0) + finalTotalPrice;
        post.order_quantity = Number(post.order_quantity ?? 0) + 1;

        createdOrders.push(newOrder);
        // Bitta yuborish ichida bir xil posilka ikki marta kelsa (masalan,
        // ikki marta skanerlangan) — ikkinchisi ham dublikat hisoblanadi.
        if (externalId) {
          existingExternalIds.add(String(externalId).toLowerCase());
        }
        if (qrCode) {
          existingQrCodes.add(String(qrCode).toLowerCase());
        }
      }

      // Barcha postlarni saqlash
      for (const post of postsByRegion.values()) {
        await queryRunner.manager.save(post);
      }

      // Integratsiya last_sync_at ni yangilash
      await this.externalIntegrationService.updateLastSync(
        integration_id,
        createdOrders.length,
      );

      await queryRunner.commitTransaction();

      // Tashqi integratsiya orqali yaratilgan har bir buyurtmani loglaymiz —
      // ilgari bu oqim umuman audit jurnaliga yozilmasdi.
      for (const o of createdOrders) {
        this.activityLog.log({
          entity_type: 'order',
          entity_id: o.id,
          action: 'created',
          new_value: {
            order_number: o.order_number,
            status: o.status,
            total_price: o.total_price,
            source: integration.name,
            external_id: o.external_id,
          },
          description: `Buyurtma #${o.order_number} "${integration.name}" integratsiyasidan qabul qilindi — ${o.total_price} so'm`,
          user,
          metadata: {
            source: 'external_integration',
            integration: integration.name,
          },
        });
      }

      const skippedMsg =
        skippedOrders.length > 0
          ? `, ${skippedOrders.length} ta dublikat o'tkazib yuborildi`
          : '';

      return successRes(
        {
          created_orders: createdOrders.length,
          skipped_orders: skippedOrders.length,
          skipped_ids: skippedOrders,
          integration: {
            id: integration.id,
            name: integration.name,
            slug: integration.slug,
          },
          orders: createdOrders.map((o) => ({
            id: o.id,
            external_id: o.external_id,
            total_price: o.total_price,
            status: o.status,
          })),
        },
        201,
        `${createdOrders.length} ta tashqi buyurtma qabul qilindi (${integration.name})${skippedMsg}`,
      );
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  // ==================== LDG WEBHOOK ENTRY POINTS ====================

  /**
   * LDG webhook'dan `DELIVERED` statusi (terminal_action='sell') kelganda
   * chaqiriladi. LDG vakil-kuryer hisobidan mavjud `sellOrder` oqimini ishga
   * tushiradi — kassa tranzaksiyalari odatdagi kuryer sotuvi kabi yoziladi.
   *
   * Idempotent: agar order allaqachon SOLD bo'lsa, hech narsa qilmaydi.
   * Agar order ON_THE_ROAD/RECEIVED bo'lsa, avval WAITING ga o'tkazadi
   * (LDG webhook bevosita "yetkazib berildi" deganida `kuryer qabul qildi`
   * bosqichini bo'lib o'tkazib yuboramiz).
   */
  /**
   * LDG bilan status nomuvofiqligini audit jurnaliga yozadi.
   * Ilgari bunday hodisalar faqat logger.error'ga tushardi (queryalab bo'lmaydi).
   * Bu moliyaviy yaxlitlik uchun eng muhim hodisalar (LDG yetkazgan/bekor qilgan,
   * lekin bizda pul allaqachon harakatlangan).
   */
  private logLdgMismatch(
    order: { id: string; order_number?: number; status: string },
    terminalAction: string,
    reason: string,
  ): void {
    this.activityLog.log({
      entity_type: 'order',
      entity_id: order.id,
      action: 'ldg_mismatch',
      old_value: { status: order.status },
      new_value: {
        order_number: order.order_number,
        ldg_action: terminalAction,
      },
      description: `⚠️ LDG nomuvofiqligi — Buyurtma #${order.order_number}: LDG "${terminalAction}", bizda "${orderStatusUz(
        order.status,
      )}". ${reason}`,
      metadata: { source: 'ldg', terminal_action: terminalAction },
    });
  }

  async markDeliveredByLdg(
    orderId: string,
    ldgCourierUserId: string,
  ): Promise<LdgTerminalResult> {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`LDG webhook delivered: order topilmadi (${orderId})`);
      return { kind: 'skipped', reason: 'order_not_found' };
    }
    // Idempotent — webhook qayta yuborilgan yoki avval qo'lda sotilgan
    if (
      order.status === Order_status.SOLD ||
      order.status === Order_status.PAID ||
      order.status === Order_status.PARTLY_PAID
    ) {
      return { kind: 'skipped', reason: `already ${order.status}` };
    }
    // MISMATCH: LDG yetkazdi, lekin bizda buyurtma bekor qilingan/yopilgan
    // (kuryer yoki operator allaqachon "bekor qildi" deb belgilagan, ammo
    // LDG haqiqatda yetkazgan ekan — yoki status sinxron emas).
    if (
      order.status === Order_status.CANCELLED ||
      order.status === Order_status.CANCELLED_SENT ||
      order.status === Order_status.CLOSED
    ) {
      const reason = `LDG: yetkazildi, lekin bizda status=${order.status} (qo'lda tekshiring)`;
      this.logger.error(`LDG MISMATCH delivered: order=${orderId} — ${reason}`);
      this.logLdgMismatch(order, 'delivered', reason);
      return { kind: 'mismatch', reason };
    }

    // ON_THE_ROAD yoki RECEIVED bo'lsa avval WAITING ga o'tkazamiz
    if (
      order.status === Order_status.CREATED ||
      order.status === Order_status.NEW ||
      order.status === Order_status.ON_THE_ROAD ||
      order.status === Order_status.RECEIVED
    ) {
      await this.orderRepo.update(
        {
          id: orderId,
          status: In([
            Order_status.CREATED,
            Order_status.NEW,
            Order_status.ON_THE_ROAD,
            Order_status.RECEIVED,
          ]),
        },
        { status: Order_status.WAITING },
      );
    }

    const payload: JwtPayload = {
      id: ldgCourierUserId,
      role: Roles.COURIER,
      status: Status.ACTIVE,
    };

    try {
      await this.sellOrder(payload, orderId, {
        comment: 'LDG yetkazib berdi',
        extraCost: 0,
      });
      return { kind: 'applied' };
    } catch (err) {
      // sellOrder `where: status=WAITING` filtrida fail bo'lsa — race condition
      // (manual sell yoki cancel oraliqda bajarildi). Yangi statusni o'qib mismatch
      // yoki skipped sifatida qaytaramiz.
      const fresh = await this.orderRepo.findOne({ where: { id: orderId } });
      if (
        fresh?.status === Order_status.SOLD ||
        fresh?.status === Order_status.PAID ||
        fresh?.status === Order_status.PARTLY_PAID
      ) {
        return { kind: 'skipped', reason: `race: now ${fresh.status}` };
      }
      if (
        fresh?.status === Order_status.CANCELLED ||
        fresh?.status === Order_status.CANCELLED_SENT ||
        fresh?.status === Order_status.CLOSED
      ) {
        const reason = `LDG: yetkazildi (sell race), lekin bizda status=${fresh.status}`;
        this.logger.error(
          `LDG MISMATCH delivered (race): order=${orderId} — ${reason}`,
        );
        this.logLdgMismatch(fresh, 'delivered', reason);
        return { kind: 'mismatch', reason };
      }
      throw err;
    }
  }

  /**
   * LDG webhook'dan `CANCELLED` statusi (terminal_action='cancel') kelganda
   * chaqiriladi. LDG vakil-kuryer hisobidan mavjud `cancelOrder` oqimini ishga
   * tushiradi — order CANCELLED bo'ladi, market guruhiga bildirishnoma yuboriladi.
   *
   * Idempotent: order allaqachon CANCELLED/CANCELLED_SENT/CLOSED/SOLD bo'lsa, skip
   * (terminal holatni qayta o'zgartirmaymiz).
   */
  async markCancelledByLdg(
    orderId: string,
    ldgCourierUserId: string,
  ): Promise<LdgTerminalResult> {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`LDG webhook cancelled: order topilmadi (${orderId})`);
      return { kind: 'skipped', reason: 'order_not_found' };
    }
    if (
      order.status === Order_status.CANCELLED ||
      order.status === Order_status.CANCELLED_SENT ||
      order.status === Order_status.CLOSED
    ) {
      return { kind: 'skipped', reason: `already ${order.status}` };
    }
    // MISMATCH: LDG bekor qildi, lekin bizda allaqachon sotilgan/to'langan.
    // Bu real biznes muammosi: pul market'ga to'langan, lekin LDG yetkazmagan.
    if (
      order.status === Order_status.SOLD ||
      order.status === Order_status.PAID ||
      order.status === Order_status.PARTLY_PAID
    ) {
      const reason = `LDG: bekor qildi, lekin bizda status=${order.status} (pul to'langan! qo'lda tekshiring)`;
      this.logger.error(`LDG MISMATCH cancelled: order=${orderId} — ${reason}`);
      this.logLdgMismatch(order, 'cancelled', reason);
      return { kind: 'mismatch', reason };
    }

    const payload: JwtPayload = {
      id: ldgCourierUserId,
      role: Roles.COURIER,
      status: Status.ACTIVE,
    };

    // skipNotification berilmaydi — market guruhiga "bekor qilindi" xabari ketadi
    await this.cancelOrder(payload, orderId, {
      comment: 'LDG bekor qildi',
      extraCost: 0,
    });
    return { kind: 'applied' };
  }

  /**
   * LDG webhook'dan `RETURNED` statusi (terminal_action='return') kelganda
   * chaqiriladi. LDG buyurtmani BEKOR QILIB, paketni bizga QAYTARMOQDA — lekin
   * paket hali jismonan yetib kelmagan.
   *
   * MUHIM: bu yerda buyurtma CLOSED ("Yopilgan") QILINMAYDI. CLOSED ning ma'nosi
   * TORAYTIRILDI — endi u "posilka MARKETGA TOPSHIRILDI" degani va faqat
   * `market-handover` moduli (market QR/PIN ruxsati yoki offline akt) qo'yadi.
   * LDG eng ko'pi bilan buyurtmani CANCELLED_SENT ("Bekor (yuborilgan)" —
   * qaytish yo'lida) holatiga o'tkaza oladi. Keyin: paket idoraga yetib kelib
   * skanerdan o'tadi → `center_received_at` (markazda), market ruxsat beradi →
   * CLOSED. Ya'ni skaner endi YOPMAYDI, faqat markazga qabul qiladi.
   *
   * Avval (agar hali bekor qilinmagan bo'lsa) `cancelOrder` oqimidan o'tkazamiz
   * (market guruhiga bildirishnoma, tashqi integratsiya sinxron, operator daromadi
   * tozalanadi) — bu buyurtmani CANCELLED qiladi. So'ng ATOMIK ravishda
   * CANCELLED → CANCELLED_SENT ga o'tkazamiz.
   *
   * Idempotent: order allaqachon CANCELLED_SENT/CLOSED bo'lsa skip. SOLD bo'lsa
   * tegmaymiz (nizoli holat — mismatch, qo'lda tekshirilishi kerak).
   */
  async markReturnedByLdg(
    orderId: string,
    ldgCourierUserId: string,
  ): Promise<LdgTerminalResult> {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`LDG webhook returned: order topilmadi (${orderId})`);
      return { kind: 'skipped', reason: 'order_not_found' };
    }
    // Allaqachon qaytish yo'lida (CANCELLED_SENT) yoki skaner bilan yopilgan
    // (CLOSED) — qayta ishlamaymiz (idempotent). CLOSED'ni LDG teskari qaytara
    // olmaydi.
    if (
      order.status === Order_status.CLOSED ||
      order.status === Order_status.CANCELLED_SENT
    ) {
      return { kind: 'skipped', reason: `already ${order.status}` };
    }
    // MISMATCH: LDG paketni bizga qaytardi, lekin bizda allaqachon sotilgan/to'langan
    if (
      order.status === Order_status.SOLD ||
      order.status === Order_status.PAID ||
      order.status === Order_status.PARTLY_PAID
    ) {
      const reason = `LDG: qaytarib berdi, lekin bizda status=${order.status} (pul to'langan! qo'lda tekshiring)`;
      this.logger.error(`LDG MISMATCH returned: order=${orderId} — ${reason}`);
      this.logLdgMismatch(order, 'returned', reason);
      return { kind: 'mismatch', reason };
    }

    const payload: JwtPayload = {
      id: ldgCourierUserId,
      role: Roles.COURIER,
      status: Status.ACTIVE,
    };

    // Hali bekor qilinmagan bo'lsa — bekor qilish oqimini o'tkazamiz (bu buyurtmani
    // CANCELLED qiladi va moliyaviy/bildirishnoma oqimini bajaradi).
    if (order.status !== Order_status.CANCELLED) {
      await this.cancelOrder(payload, orderId, {
        comment: 'LDG bekor qilib qaytardi',
        extraCost: 0,
      });
    }

    // Yakuniy status — CANCELLED_SENT (qaytish yo'lida, skaner kutilmoqda).
    // ATOMIK + status-guard: faqat CANCELLED bo'lsa o'tkazamiz. Poyga holatida
    // (oradan kimdir statusni o'zgartirgan bo'lsa) 0 qator ta'sirlanadi → skipped.
    // canceled_post_id ATAYLAB tegilmaydi (NULL qoladi) — LDG virtual kuryeri
    // qaytarish-pochtasi oqimida qatnashmaydi; buyurtma global skaner orqali
    // yopiladi (receiveWithScaner CANCELLED_SENT'ni pochtasiz ham qabul qiladi).
    // ⚠️ `center_received_at IS NULL` ham shartda: markazga ALLAQACHON qabul
    // qilingan posilkani kechikkan/takroriy webhook ORQAGA (qaytish yo'liga)
    // qaytarib yubormasin. Skip-guard CANCELLED_SENT'ni allaqachon to'sadi,
    // bu — ikkinchi devor.
    const res = await this.orderRepo.update(
      {
        id: orderId,
        status: In([Order_status.CANCELLED]),
        center_received_at: IsNull(),
      },
      { status: Order_status.CANCELLED_SENT },
    );
    if ((res.affected ?? 0) === 0) {
      const fresh = await this.orderRepo.findOne({ where: { id: orderId } });
      return {
        kind: 'skipped',
        reason: `race: now ${fresh?.status ?? 'unknown'}`,
      };
    }

    this.activityLog.log({
      entity_type: 'order',
      entity_id: orderId,
      action: 'ldg_returned',
      old_value: { status: Order_status.CANCELLED },
      new_value: {
        order_number: order.order_number,
        status: Order_status.CANCELLED_SENT,
      },
      description: `Buyurtma #${order.order_number} — LDG bekor qilib qaytardi (qaytish yo'lida, skaner kutilmoqda)`,
      user: payload,
      metadata: { source: 'ldg', ldg_status: 'RETURNED' },
    });
    return { kind: 'applied' };
  }

  // ==================== ELCHI WEBHOOK TERMINAL AMALLARI ====================

  /**
   * Elchi nomuvofiqligini audit'ga yozadi (admin panel shu orqali topadi).
   */
  private logElchiMismatch(
    order: { id: string; order_number?: number; status: string },
    terminalAction: string,
    reason: string,
  ): void {
    this.activityLog.log({
      entity_type: 'order',
      entity_id: order.id,
      action: 'elchi_mismatch',
      old_value: { status: order.status },
      new_value: {
        order_number: order.order_number,
        elchi_action: terminalAction,
      },
      description: `⚠️ Elchi nomuvofiqligi — Buyurtma #${order.order_number}: Elchi "${terminalAction}", bizda "${orderStatusUz(
        order.status,
      )}". ${reason}`,
      metadata: { source: 'elchi', terminal_action: terminalAction },
    });
  }

  /**
   * Elchi vakil-kuryeri nomidan `JwtPayload` yasaydi.
   *
   * Bu aktyor bilan `sellOrder`/`cancelOrder` chaqiriladi — shunda pul aynan
   * Elchi virtual kuryerining kassasiga tushadi, ya'ni "Elchi bizga qancha
   * qarz" o'z-o'zidan hisoblanadi (kuryer kassasi = qarz daftari).
   */
  private elchiActor(elchiCourierUserId: string): JwtPayload {
    return {
      id: elchiCourierUserId,
      role: Roles.COURIER,
      status: Status.ACTIVE,
    } as JwtPayload;
  }

  /**
   * Elchi amali uchun `sellOrder`/`cancelOrder`/`rollbackOrderToWaiting`
   * opsiyalari: `bypassControlGuard`, qulf ostidagi kutilgan holat va —
   * chaqiruvchi bergan bo'lsa — «hal qilingan» xarajatni shu tranzaksiyada
   * yozuvchi ilgak (blocker: crash/poyga ikki marta yechmasin).
   */
  private elchiTxOptions(
    ctx: ElchiTerminalContext,
    settled: number,
    expectedStatuses?: Order_status[],
  ): {
    bypassControlGuard: true;
    expectedStatuses?: Order_status[];
    inTransaction?: InTransactionHook;
  } {
    const record = ctx.recordExtraCostSettled;
    const amount = Math.max(0, Math.trunc(Number(settled) || 0));
    return {
      bypassControlGuard: true,
      ...(expectedStatuses ? { expectedStatuses } : {}),
      ...(record
        ? { inTransaction: (qr: QueryRunner) => record(qr, amount) }
        : {}),
    };
  }

  /**
   * Elchi qisman sotuvidan qolgan qism bola buyurtmasi (E6) — bo'lsa, uning
   * summasi va Elchi id'si. Topilmasa yoki so'rov xato bersa `null` (sotuv
   * avvalgidek «qisman sotuv ehtimoli» nomuvofiqligi bilan o'tadi).
   */
  private async findElchiRemainderInfo(
    orderId: string,
  ): Promise<ElchiPartialSaleInfo | null> {
    try {
      const rows: Array<{ total_price: string; elchi_shipment_id: string }> =
        await this.dataSource.query(
          `SELECT o."total_price", s."elchi_shipment_id"
             FROM "elchi_shipment" s
             JOIN "order" o ON o."id" = s."order_id"
            WHERE o."parent_order_id" = $1
              AND o."deleted_at" IS NULL
              AND o."partial_detached_at" IS NULL
              AND s."remainder_of_shipment_id" IS NOT NULL
            ORDER BY o."created_at" DESC
            LIMIT 1`,
          [orderId],
        );
      const row = rows?.[0];
      if (!row) return null;
      return {
        remainingTotalPrice: Number(row.total_price) || 0,
        remainingShipmentId: row.elchi_shipment_id ?? null,
      };
    } catch (error) {
      this.logger.warn(
        `Elchi qolgan qism tekshirilmadi (${orderId}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  /**
   * Elchi `sold` (yoki `paid`/`partly_paid`) yubordi — sotuv oqimini ishga
   * tushiradi.
   *
   * `bypassControlGuard: true` — buyurtma `control_owner='elchi'` bo'lgani
   * uchun odatdagi guard uni bloklaydi. Webhook esa aynan shu holatni
   * o'zgartirishga HAQLI yagona yo'l.
   *
   * Idempotent: allaqachon sotilgan bo'lsa skip (webhook qayta yuborilishi
   * yoki takroriy hodisa).
   */
  /**
   * Elchi tomonidagi YAKUNIY narxni bizda ham qo'llaydi.
   *
   * Elchi kuryeri buyurtmani boshqa narxga sotishi mumkin — masalan mijoz
   * bilan kelishib 500 000 lik narsani 450 000 ga. Ilgari PCS bundan
   * BEXABAR qolardi: `sellOrder` o'zining eski narxi bilan hisoblab, kuryer
   * kassasiga 485 000 yozardi, Elchi esa faqat 435 000 qarzdor bo'lardi.
   * Farq (50 000) har buyurtmada jimgina yo'qolardi.
   *
   * Ham PASAYISH, ham KO'TARILISH qabul qilinadi.
   *
   * O'zgarish JIMGINA o'tmasligi kerak: buyurtma izohiga "qancha edi →
   * qanchaga aylandi" avtomatik yoziladi (`sellOrder` `generateComment`
   * orqali izohni buyurtmaga yozadi), shuning uchun operator buyurtmani
   * ochganda kassadagi summa nega boshqacha ekanini ko'radi.
   *
   * Qaytaradi: izohga qo'shiladigan matn (o'zgarish bo'lmasa bo'sh satr).
   */
  private async acceptElchiPriceChange(
    orderId: string,
    remoteTotalPrice?: number | null,
  ): Promise<string> {
    const remote = Number(remoteTotalPrice ?? NaN);
    // Manfiy narx — buzilgan ma'lumot, qabul qilmaymiz (0 esa haqiqiy holat:
    // oldindan to'langan posilka).
    if (!Number.isFinite(remote) || remote < 0) return '';

    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      select: ['id', 'total_price'],
    });
    if (!order) return '';

    const current = Number(order.total_price ?? 0);
    if (Math.abs(current - remote) < 0.01) return '';

    await this.orderRepo.update({ id: orderId }, { total_price: remote });

    const fmt = (v: number) => v.toLocaleString('uz-UZ');
    this.logger.warn(
      `Elchi narxni o'zgartirdi: order=${orderId} ${current} -> ${remote}`,
    );
    return `!!! Elchi narxni o'zgartirdi: ${fmt(current)} -> ${fmt(remote)} so'm`;
  }

  async markDeliveredByElchi(
    orderId: string,
    elchiCourierUserId: string,
    /**
     * Kuryer MIJOZDAN yig'ilgan summa (Elchi `collected_from_customer`) —
     * faqat izoh matni uchun, pul hisobiga ishlatilmaydi. Elchi'ning
     * `cod_collected` maydoni (marketga to'langan) bu yerga berilmaydi.
     */
    collectedFromCustomer?: number,
    /**
     * Elchi tomonidagi YAKUNIY narx va qo'shimcha xarajat.
     *
     * NEGA KERAK. Elchi kuryeri buyurtmani boshqa narxga sotishi mumkin
     * (500 000 lik narsa 450 000 ga) yoki qo'shimcha xarajat yozishi mumkin.
     * Ilgari PCS bularni BILMASDI va o'zining eski narxi bilan sotardi —
     * kassaga xato summa tushardi va farq jimgina qolib ketardi.
     */
    remote?: {
      totalPrice?: number | null;
      extraCost?: number | null;
      /**
       * Elchi QISMAN SOTUVNI aniq aytdi (E6, `partial_sale: true`). Narx
       * pasayishi endi taxmin emas: nomuvofiqlik qo'yilmaydi, qolgan qism
       * (bo'lsa) alohida bola buyurtma bo'lib kuzatiladi
       * (`ElchiRemainderService`).
       */
      partial?: ElchiPartialSaleInfo | null;
    },
    ctx: ElchiTerminalContext = {},
  ): Promise<ExternalTerminalResult> {
    let order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`Elchi webhook sold: order topilmadi (${orderId})`);
      return { kind: 'skipped', reason: 'order_not_found' };
    }

    /**
     * ELCHI BEKORNI QAYTA OCHIB SOTDI (qaytish-3, oraliq `waiting` hodisasi
     * yo'qolgan bo'lsa ham). Tasdiqlangan bo'lsa avval Rizo bekori ochiladi
     * — aks holda sotuv pastda nomuvofiqlik bo'lib, pul kassaga tushmasdi.
     */
    if (ctx.reopenCancelled && order.status === Order_status.CANCELLED) {
      const reopenIssue = await this.reopenCancelledForElchi(
        order,
        elchiCourierUserId,
        ctx,
      );
      if (reopenIssue) {
        this.logElchiMismatch(order, 'sold', reopenIssue);
        return { kind: 'mismatch', reason: reopenIssue };
      }
      order = (await this.orderRepo.findOne({ where: { id: orderId } }))!;
    }

    if (
      order.status === Order_status.SOLD ||
      order.status === Order_status.PAID ||
      order.status === Order_status.PARTLY_PAID
    ) {
      return { kind: 'skipped', reason: `already ${order.status}` };
    }

    // NOMUVOFIQLIK: Elchi yetkazdi, bizda esa bekor/yopilgan. Bu real biznes
    // to'qnashuvi — jimgina holatni o'zgartirib yuborsak pul xatosi bo'ladi.
    if (
      order.status === Order_status.CANCELLED ||
      order.status === Order_status.CANCELLED_SENT ||
      order.status === Order_status.CLOSED
    ) {
      const reason = `Elchi: yetkazildi, lekin bizda status=${order.status} (qo'lda tekshiring)`;
      this.logger.error(`ELCHI MISMATCH sold: order=${orderId} — ${reason}`);
      this.logElchiMismatch(order, 'sold', reason);
      return { kind: 'mismatch', reason };
    }

    // Sotuv oqimi `WAITING` talab qiladi. Elchi'dan `sold` kelganda buyurtma
    // bizda hali `ON_THE_ROAD`/`RECEIVED` bo'lishi mumkin (oraliq statuslar
    // webhookda yo'qolgan bo'lsa) — avval `WAITING`ga o'tkazamiz.
    if (
      order.status === Order_status.CREATED ||
      order.status === Order_status.NEW ||
      order.status === Order_status.ON_THE_ROAD ||
      order.status === Order_status.RECEIVED
    ) {
      await this.orderRepo.update(
        {
          id: orderId,
          status: In([
            Order_status.CREATED,
            Order_status.NEW,
            Order_status.ON_THE_ROAD,
            Order_status.RECEIVED,
          ]),
        },
        { status: Order_status.WAITING },
      );
    }

    /**
     * NARXNI QABUL QILISH.
     *
     * Elchi yakuniy narxni o'zgartirgan bo'lsa, sotishdan OLDIN bizda ham
     * yangilanadi — aks holda `sellOrder` eski narx bo'yicha hisoblab,
     * kassaga xato summa yozardi.
     *
     * Ham pasayish, ham ko'tarilish qabul qilinadi. O'zgarish JIMGINA
     * o'tmasligi uchun buyurtma izohiga avtomatik yoziladi: "qancha edi →
     * qanchaga aylandi". Shu bilan operator buyurtmani ochganda sababni
     * ko'radi va kassadagi summa nega boshqacha ekani tushunarli bo'ladi.
     */
    /**
     * NARX PASAYISHI = QISMAN SOTUV EHTIMOLI (vaqtinchalik chora).
     *
     * Elchi qisman sotuvda asl buyurtma narxini kamaytirib, qolgan mol uchun
     * ALOHIDA bola buyurtma ochadi — lekin PCS bola haqida hech narsa
     * bilmaydi (faqat `total_price` pasayishini ko'radi). Qolgan mol qayerda,
     * kim javobgar ekani jimgina yo'qolardi.
     *
     * E6 (Elchi-Backend PR #916): Elchi endi qisman sotuvni `partial_sale`
     * bilan aytadi va qolgan qism `shipment.remainder_status_changed` bilan
     * kuzatiladi (`ElchiRemainderService`) — bunday sotuv nomuvofiqlik EMAS.
     * Quyidagi chora faqat belgisiz (eski Elchi / solishtiruv) holat uchun.
     *
     * To'liq yechim (bola posilka hodisasi + qaytish yozuvi) katta ish.
     * Hozircha eng muhimi — JIMLIKNI yo'qotish: narx pasaysa sotuv baribir
     * o'tadi (yig'ilgan pul yoziladi), LEKIN posilkaga NOMUVOFIQLIK belgisi
     * qo'yiladi (`kind:'mismatch'`), shunda admin "Nomuvofiqlik" filtrida
     * ko'rinadi va operator qolgan molni qo'lda tekshiradi.
     */
    const originalTotal = Number(order.total_price ?? 0);
    const remoteTotal = Number(remote?.totalPrice ?? NaN);
    const priceDropped =
      Number.isFinite(remoteTotal) && remoteTotal < originalTotal - 0.01;
    /**
     * Belgisiz sotuv (solishtiruv `GET` — Elchi u yerda qisman sotuv
     * maydonlarini bermaydi), lekin qolgan qism hodisasi allaqachon kelib,
     * bola buyurtma ochilgan bo'lsa — bu ham qisman sotuv.
     */
    /**
     * ⚠️ Narx pasaymagan bo'lsa — qisman sotuv EMAS (to'liq sotuv). Elchi
     * GET javobi oldingi sotuvdan qolgan bola bor posilkada to'liq sotuvdan
     * keyin ham `partial_sale: true` + eski bola id'sini qaytaradi (Elchi
     * qaysi sotuv qaysi bolani ochganini saqlamaydi) — izohda soxta «qolgan
     * qism … bilan qaytadi» chiqmasin.
     *
     * Qayta urinish: birinchi urinish narxni allaqachon tushirgan bo'lsa
     * (`acceptElchiPriceChange` sotuvdan oldin yozadi), pasayish asl narx
     * (`original_total_price`) bo'yicha ko'rinadi.
     */
    const savedOriginal =
      order.original_total_price != null
        ? Number(order.original_total_price)
        : NaN;
    const belowSavedOriginal =
      Number.isFinite(remoteTotal) &&
      Number.isFinite(savedOriginal) &&
      remoteTotal < savedOriginal - 0.01;
    const partial =
      priceDropped || belowSavedOriginal
        ? (remote?.partial ?? (await this.findElchiRemainderInfo(orderId)))
        : null;

    /**
     * QISMAN SOTUV (E6) — asl narx saqlanadi, xuddi Rizo'ning o'z qisman
     * sotuvidagidek (`partlySold`: `original_total_price`). Elchi sotuvni
     * qaytarsa `rollbackOrderToWaiting` → `mergePartialChildrenBack` narxni
     * va bola buyurtmadagi mahsulotlarni shundan tiklaydi.
     */
    if (partial && priceDropped && order.original_total_price == null) {
      await this.orderRepo.update(
        { id: orderId },
        { original_total_price: originalTotal },
      );
    }

    const priceNote = await this.acceptElchiPriceChange(
      orderId,
      remote?.totalPrice,
    );
    const fmtSum = (v: number) => Math.round(v).toLocaleString('uz-UZ');
    const partialNote = !partial
      ? ''
      : partial.remainingShipmentId
        ? `Elchi qisman sotdi: qolgan qism (${fmtSum(
            partial.remainingTotalPrice,
          )} so'm) Elchi #${partial.remainingShipmentId} bilan qaytadi`
        : "Elchi narxni pasaytirib sotdi (mahsulot soni o'zgarmagan)";

    /**
     * Elchi yozgan qo'shimcha xarajat. Chegara ikki tizimda BIR XIL
     * (`extra-cost-limit.util.ts`), shuning uchun oddiy holatda o'tadi.
     * O'tmasa — sotuv YIQILMAYDI, xarajatsiz sotiladi va chaqiruvchi
     * nomuvofiqlikni belgilaydi (yetkazish xarajat qaydidan muhimroq).
     */
    const remoteExtra = Math.max(0, Number(remote?.extraCost ?? 0) || 0);

    const sellComment = [
      collectedFromCustomer != null &&
      Number.isFinite(Number(collectedFromCustomer))
        ? `Elchi yetkazib berdi (mijozdan yig'ilgan: ${Number(
            collectedFromCustomer,
          ).toLocaleString('uz-UZ')} so'm)`
        : 'Elchi yetkazib berdi',
      priceNote,
      partialNote,
    ]
      .filter(Boolean)
      .join(' ');

    try {
      await this.sellOrder(
        this.elchiActor(elchiCourierUserId),
        orderId,
        { comment: sellComment, extraCost: remoteExtra },
        this.elchiTxOptions(ctx, remoteExtra),
      );
      // Sotuv o'tdi. Narx PASAYGAN bo'lsa — qisman sotuv ehtimoli: posilkani
      // nomuvofiqlik deb belgilaymiz (chaqiruvchi shipment.mismatch_at qo'yadi),
      // jimgina o'tib ketmasin.
      // Elchi qisman sotuvni O'ZI aytgan bo'lsa (E6) — taxmin emas, nomuvofiqlik
      // ham emas: qolgan qism alohida kuzatiladi.
      if (priceDropped && !partial) {
        const gap = Math.round(originalTotal - remoteTotal);
        const reason =
          `Elchi narxni pasaytirdi: ${originalTotal} -> ${remoteTotal} so'm ` +
          `(qisman sotuv ehtimoli). Qolgan ~${gap} so'mlik mol kuzatilmagan — ` +
          `qo'lda tekshiring.`;
        this.logger.error(`ELCHI PARTIAL? order=${orderId} — ${reason}`);
        return { kind: 'mismatch', reason, extra_cost_settled: remoteExtra };
      }
      return { kind: 'applied', extra_cost_settled: remoteExtra };
    } catch (err) {
      /**
       * Qo'shimcha xarajat chegaradan oshgan bo'lsa, XARAJATSIZ qayta
       * urinamiz. Aks holda Elchi tomondagi bitta qoida farqi tufayli
       * buyurtma PCS'da abadiy "kutilmoqda"da qolib ketardi — yetkazilgan
       * posilka esa pul demak.
       *
       * FAQAT chegara xatosida (koordinator review): deadlock yoki boshqa
       * xatoda xarajat jimgina operatorga o'tmasin — pastda tashlanadi va
       * amal belgisi orqali qayta urinadi.
       */
      if (remoteExtra > 0 && err instanceof ExtraCostLimitException) {
        try {
          await this.sellOrder(
            this.elchiActor(elchiCourierUserId),
            orderId,
            {
              comment: `${sellComment} (Elchi xarajati ${remoteExtra} qo'llanmadi — chegaradan oshdi)`,
              extraCost: 0,
            },
            // Operatorga topshirilgan summa ham shu commit'da «hal qilingan».
            this.elchiTxOptions(ctx, remoteExtra),
          );
          return {
            kind: 'mismatch',
            reason:
              `Elchi qo'shimcha xarajat ${remoteExtra} yozdi, lekin PCS ` +
              `chegarasidan oshdi — xarajatsiz sotildi, qo'lda kiriting`,
            // Operatorga topshirildi — avtomatik qayta yechilmasin.
            extra_cost_settled: remoteExtra,
          };
        } catch {
          // Ikkinchi urinish ham yiqildi — quyidagi umumiy ishlovga tushadi.
        }
      }
      // `sellOrder` `status=WAITING` filtrida yiqilsa — poyga (oraliqda qo'lda
      // amal bajarildi). Yangi holatni o'qib xulosa qilamiz.
      const fresh = await this.orderRepo.findOne({ where: { id: orderId } });
      if (
        fresh?.status === Order_status.SOLD ||
        fresh?.status === Order_status.PAID ||
        fresh?.status === Order_status.PARTLY_PAID
      ) {
        return { kind: 'skipped', reason: `race: now ${fresh.status}` };
      }
      if (
        fresh?.status === Order_status.CANCELLED ||
        fresh?.status === Order_status.CANCELLED_SENT ||
        fresh?.status === Order_status.CLOSED
      ) {
        const reason = `Elchi: yetkazildi (poyga), lekin bizda status=${fresh.status}`;
        this.logger.error(`ELCHI MISMATCH sold (race): order=${orderId}`);
        this.logElchiMismatch(fresh, 'sold', reason);
        return { kind: 'mismatch', reason };
      }
      throw err;
    }
  }

  /**
   * Elchi `cancelled` yubordi — bekor qilish oqimini ishga tushiradi.
   * Idempotent: terminal holatni qayta o'zgartirmaymiz.
   */
  async markCancelledByElchi(
    orderId: string,
    elchiCourierUserId: string,
    ctx: ElchiTerminalContext = {},
  ): Promise<ExternalTerminalResult> {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`Elchi webhook cancelled: order topilmadi (${orderId})`);
      return { kind: 'skipped', reason: 'order_not_found' };
    }

    if (
      order.status === Order_status.CANCELLED ||
      order.status === Order_status.CANCELLED_SENT ||
      order.status === Order_status.CLOSED
    ) {
      return { kind: 'skipped', reason: `already ${order.status}` };
    }

    /**
     * Elchi bekor qildi, bizda esa SOTILGAN (pul kassada).
     *
     * Ega qarori (2026-12-09, holat-3 A / qaytish-4): Elchi sotuvni bekorga
     * qaytargan bo'lsa Rizo AVTOMATIK qo'llaydi — avval sotuv qaytariladi
     * (kassadagi sotuv yozuvlari teskari), keyin odatdagi bekor. Faqat o'tish
     * Elchi'dan TASDIQLANGAN bo'lsa (`reverseSale`); aks holda avvalgidek
     * nomuvofiqlik.
     */
    if (
      order.status === Order_status.SOLD ||
      order.status === Order_status.PAID ||
      order.status === Order_status.PARTLY_PAID
    ) {
      if (!ctx.reverseSale) {
        const reason = `Elchi: bekor qildi, lekin bizda status=${order.status} (pul kassada — qo'lda tekshiring)`;
        this.logger.error(`ELCHI MISMATCH cancelled: order=${orderId}`);
        this.logElchiMismatch(order, 'cancelled', reason);
        return { kind: 'mismatch', reason };
      }
      const reverseIssue = await this.reverseSaleForElchi(
        order,
        elchiCourierUserId,
        ctx,
      );
      if (reverseIssue) {
        this.logElchiMismatch(order, 'cancelled', reverseIssue);
        return { kind: 'mismatch', reason: reverseIssue };
      }
      order.status = Order_status.WAITING;
    }

    if (
      order.status === Order_status.CREATED ||
      order.status === Order_status.NEW ||
      order.status === Order_status.ON_THE_ROAD ||
      order.status === Order_status.RECEIVED
    ) {
      await this.orderRepo.update(
        {
          id: orderId,
          status: In([
            Order_status.CREATED,
            Order_status.NEW,
            Order_status.ON_THE_ROAD,
            Order_status.RECEIVED,
          ]),
        },
        { status: Order_status.WAITING },
      );
    }

    const cancelled = await this.cancelForElchi(
      orderId,
      elchiCourierUserId,
      'Elchi bekor qildi',
      ctx,
    );
    return cancelled.issue
      ? {
          kind: 'mismatch',
          reason: cancelled.issue,
          extra_cost_settled: cancelled.settled,
        }
      : { kind: 'applied', extra_cost_settled: cancelled.settled };
  }

  /**
   * Elchi nomidan bekor qilish — qo'shimcha xarajat bilan (pul-1).
   *
   * Ega qarori (2026-12-09): Elchi kuryeri bekorda yozgan xarajatni SOTUVCHI
   * to'laydi. `cancelOrder` uni Elchi aktori uchun DARHOL qo'llaydi (tashqi
   * provayder siyosati): sotuvchi kassasidan yechiladi, Elchi vakil-kuryeri
   * kassasiga yoziladi.
   *
   * Xarajat Rizo chegarasidan oshsa `cancelOrder` rad etadi — bekor
   * YIQILMAYDI: xarajatsiz bekor qilinadi va nomuvofiqlik qaytariladi
   * (operator qo'lda kiritadi). `settled` — Rizo'da hal qilingan summa
   * (yechilgan yoki operatorga topshirilgan), takror yechilmasligi uchun —
   * bekor bilan BIR commit'da yoziladi (`ctx.recordExtraCostSettled`).
   *
   * Zaxira FAQAT chegara xatosida (`ExtraCostLimitException`). Deadlock,
   * DB uzilishi va boshqa xatolar tashlanadi: aks holda vaqtinchalik
   * nosozlik xarajatni jimgina operatorga o'tkazib yuborardi.
   */
  private async cancelForElchi(
    orderId: string,
    elchiCourierUserId: string,
    comment: string,
    ctx: ElchiTerminalContext = {},
  ): Promise<{ settled: number; issue: string | null }> {
    const extra = Math.max(0, Math.trunc(Number(ctx.extraCost ?? 0) || 0));
    try {
      await this.cancelOrder(
        this.elchiActor(elchiCourierUserId),
        orderId,
        { comment, extraCost: extra },
        this.elchiTxOptions(ctx, extra),
      );
      return { settled: extra, issue: null };
    } catch (error) {
      if (extra <= 0 || !(error instanceof ExtraCostLimitException)) {
        throw error;
      }
      const why = error.message;
      await this.cancelOrder(
        this.elchiActor(elchiCourierUserId),
        orderId,
        {
          comment: `${comment} (Elchi xarajati ${extra} qo'llanmadi)`,
          extraCost: 0,
        },
        // Operatorga topshirilgan summa ham shu commit'da «hal qilingan».
        this.elchiTxOptions(ctx, extra),
      );
      return {
        settled: extra,
        issue:
          `Elchi bekor xarajati ${extra} so'm qo'llanmadi (${why}) — ` +
          `xarajatsiz bekor qilindi, sotuvchiga qo'lda kiriting`,
      };
    }
  }

  /**
   * Elchi tasdiqlagan SOTUV QAYTARISHI (holat-3 A, qaytish-4) — Rizo sotuvi
   * WAITING ga qaytariladi (kassadagi sotuv va xarajat yozuvlari teskari),
   * shundan keyin chaqiruvchi odatdagi bekor/qaytishni qo'llaydi.
   *
   * Mavjud `rollbackOrderToWaiting` ishlatiladi (tranzaksiya + lock +
   * idempotent teskari yozuvlar). Tizim nomidan — SUPERADMIN roli,
   * `bypassControlGuard` (buyruq tashqi tizimning o'zidan keladi).
   *
   * Biznes rad etishi (4xx `HttpException`) — nomuvofiqlik, operator
   * ko'radi. Boshqa xato (DB uzilishi, deadlock — `catchError` ularni 500
   * ga o'raydi) va holat poygasi (`OrderStatusRaceError`) — TASHLANADI:
   * webhook `elchi_pending_action` ni saqlaydi va qayta urinadi (holat-1).
   *
   * Holat QULF OSTIDA tekshiriladi (`expectedStatuses`, SF3): chaqiruvchi
   * SOLD ni qulfsiz o'qigan — parallel amal buyurtmani allaqachon bekor
   * yoki skanerdan CLOSED qilgan bo'lsa, «qaytarish» uni qayta ochardi.
   *
   * @returns xato matni yoki `null` (muvaffaqiyat).
   */
  private async reverseSaleForElchi(
    order: OrderEntity,
    elchiCourierUserId: string,
    ctx: ElchiTerminalContext = {},
  ): Promise<string | null> {
    try {
      await this.rollbackOrderToWaiting(
        { id: elchiCourierUserId, role: Roles.SUPERADMIN } as JwtPayload,
        order.id,
        { comment: 'Elchi sotuvni bekorga qaytardi (webhook)' } as never,
        // Sotuvdagi xarajat ham qaytariladi — «hal qilingan» 0, shu commit'da.
        this.elchiTxOptions(ctx, 0, ELCHI_SOLD_FAMILY),
      );
      this.logger.log(
        `Elchi sotuv qaytarildi (bekor uchun): order=${order.id}`,
      );
      return null;
    } catch (error) {
      if (!isBusinessRefusal(error)) throw error;
      const why = error.message;
      this.logger.error(`ELCHI MISMATCH sale-reversal: order=${order.id}`);
      return `Elchi sotuvni bekorga qaytardi, lekin Rizo sotuvi qaytarilmadi: ${why}`;
    }
  }

  /**
   * Elchi BEKORNI QAYTA OCHDI (holat-3 B, qaytish-3) — Rizo'da CANCELLED →
   * WAITING (`control_owner='elchi'` saqlanadi), keyingi `sold` odatdagidek
   * sotuv bo'ladi va pul kassaga tushadi.
   *
   * ⚠️ POSILKA JISMONAN QAYTGAN BO'LSA OCHILMAYDI (ega sharti): markazga
   * qabul qilingan (`center_received_at`), qaytish yo'lida (CANCELLED_SENT)
   * yoki sotuvchiga topshirilgan (CLOSED) — bunday holatda faqat
   * nomuvofiqlik, operator ko'radi.
   *
   * @returns xato/nomuvofiqlik matni yoki `null` (ochildi).
   */
  private async reopenCancelledForElchi(
    order: OrderEntity,
    elchiCourierUserId: string,
    ctx: ElchiTerminalContext = {},
  ): Promise<string | null> {
    if (
      order.status !== Order_status.CANCELLED ||
      order.center_received_at != null
    ) {
      const where =
        order.center_received_at != null
          ? 'posilka markazga qabul qilingan'
          : `bizda status=${order.status}`;
      return (
        `Elchi bekorni qayta ochdi, lekin ${where} — avtomatik qayta ` +
        `ochilmadi (posilka jismonan qaytgan bo'lishi mumkin), qo'lda tekshiring`
      );
    }
    try {
      await this.rollbackOrderToWaiting(
        { id: elchiCourierUserId, role: Roles.SUPERADMIN } as JwtPayload,
        order.id,
        { comment: 'Elchi bekorni qayta ochdi (webhook)' } as never,
        // Qulf ostida faqat CANCELLED (SF3): parallel skaner/qaytish uni
        // CANCELLED_SENT/CLOSED qilgan bo'lsa — qayta ochilmaydi. Bekordagi
        // xarajat qaytariladi — «hal qilingan» 0, shu commit'da.
        this.elchiTxOptions(ctx, 0, [Order_status.CANCELLED]),
      );
      this.logger.log(`Elchi bekori qayta ochildi: order=${order.id}`);
      return null;
    } catch (error) {
      // Vaqtinchalik xato — qayta urinish uchun tashlanadi (yuqoridagidek).
      if (!isBusinessRefusal(error)) throw error;
      const why = error.message;
      this.logger.error(`ELCHI MISMATCH reopen: order=${order.id}`);
      return `Elchi bekorni qayta ochdi, lekin Rizo'da ochilmadi: ${why}`;
    }
  }

  /**
   * Elchi BEKORNI QAYTA OCHDI (`cancelled` / `closed` → `waiting`) — `reopen`
   * amali.
   * Rizo'da hali ochiq buyurtma — hech narsa qilinmaydi (idempotent).
   */
  async markCancelReopenedByElchi(
    orderId: string,
    elchiCourierUserId: string,
    ctx: ElchiTerminalContext = {},
  ): Promise<ExternalTerminalResult> {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`Elchi webhook reopen: order topilmadi (${orderId})`);
      return { kind: 'skipped', reason: 'order_not_found' };
    }
    if (
      [
        Order_status.CREATED,
        Order_status.NEW,
        Order_status.RECEIVED,
        Order_status.ON_THE_ROAD,
        Order_status.WAITING,
      ].includes(order.status)
    ) {
      return { kind: 'skipped', reason: `already open (${order.status})` };
    }
    const issue = await this.reopenCancelledForElchi(
      order,
      elchiCourierUserId,
      ctx,
    );
    if (issue) {
      this.logElchiMismatch(order, 'reopen', issue);
      return { kind: 'mismatch', reason: issue };
    }
    // Bekordagi xarajat ham teskari qaytarildi (`rollbackOrderToWaiting`).
    return { kind: 'applied', extra_cost_settled: 0 };
  }

  /**
   * ELCHI QO'SHIMCHA XARAJATINING FARQINI YECHISH (pul-1).
   *
   * Elchi yakuniy xarajatni keyingi hodisada oshirib yuborishi mumkin
   * (masalan `cancelled` dan keyin `cancelled (sent)` yoki solishtiruv
   * GET'i). Bekor yoki sotuv allaqachon bajarilgan bo'lgani uchun
   * `cancelOrder`/`sellOrder` qayta chaqirilmaydi — farq ATOMIK yo'l bilan
   * (`ExtraCostApplierService.applyAtomic`) yoziladi: sotuvchi kassasidan
   * yechiladi, Elchi vakil-kuryeri kassasiga yoziladi.
   *
   * `claim` — shu tranzaksiya ichida chaqiruvchining idempotentlik
   * darvozasi (masalan `extra_cost_settled` ni shartli yangilash). `false`
   * qaytarsa hech narsa yozilmaydi — parallel hodisa uni allaqachon olgan.
   */
  async applyElchiExtraCost(params: {
    orderId: string;
    elchiCourierUserId: string;
    amount: number;
    comment: string;
    claim: (queryRunner: QueryRunner) => Promise<boolean>;
  }): Promise<'applied' | 'claimed'> {
    const amount = Math.trunc(Number(params.amount) || 0);
    if (amount <= 0) {
      throw new BadRequestException("Xarajat summasi musbat bo'lishi kerak");
    }
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const order = await queryRunner.manager.findOne(OrderEntity, {
        where: { id: params.orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw new NotFoundException('Order not found');

      if (!(await params.claim(queryRunner))) {
        await queryRunner.rollbackTransaction();
        return 'claimed';
      }

      const marketCashbox = await queryRunner.manager.findOne(CashEntity, {
        where: {
          cashbox_type: Cashbox_type.FOR_MARKET,
          user_id: order.user_id,
        },
      });
      const courierCashbox = await queryRunner.manager.findOne(CashEntity, {
        where: {
          cashbox_type: Cashbox_type.FOR_COURIER,
          user_id: params.elchiCourierUserId,
        },
      });
      if (!marketCashbox || !courierCashbox) {
        throw new NotFoundException(
          'Market yoki Elchi vakil-kuryeri kassasi topilmadi',
        );
      }

      await this.extraCostApplier.applyAtomic(queryRunner, {
        marketCashboxId: marketCashbox.id,
        courierCashboxId: courierCashbox.id,
        orderId: order.id,
        amount,
        comment: params.comment,
        createdBy: params.elchiCourierUserId,
        marketId: order.user_id,
        courierId: params.elchiCourierUserId,
        paymentDate: Number(order.sold_at ?? order.cancelled_at ?? 0) || null,
      });
      await queryRunner.commitTransaction();
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    } finally {
      await queryRunner.release();
    }

    void this.activityLog.log({
      entity_type: 'order',
      entity_id: params.orderId,
      action: 'elchi_extra_cost_applied',
      new_value: { amount },
      description: params.comment,
      user: this.elchiActor(params.elchiCourierUserId),
      metadata: { source: 'elchi' },
    });
    return 'applied';
  }

  /**
   * Elchi `cancelled (sent)` yoki `returned_to_market` yubordi — posilka bizga
   * QAYTISH yo'lida.
   *
   * ⚠️ MUHIM: bu holat `CLOSED` EMAS. Buyurtma faqat posilka jismonan yetib
   * kelib SKANERDAN o'tganda yopiladi. LDG'da aynan shu xato bo'lgan:
   * `RETURNED` to'g'ridan-to'g'ri `CLOSED` qilingan va hali qaytmagan
   * posilkalar yopilgan deb belgilangan edi.
   *
   * Shu bois bu yerda bekor qilish oqimi ishlaydi (natija: `CANCELLED`), keyin
   * mavjud qaytarish/skaner oqimi uni `CANCELLED_SENT` → `CLOSED` ga olib
   * boradi.
   */
  /**
   * ELCHI SOTUVNI ORQAGA QAYTARDI (rollback) — qabul mezoni №5.
   *
   * ⚠️ NIMA BUZILGAN EDI. Elchi sotilgan buyurtmani `WAITING`ga qaytarsa,
   * webhook kelardi, imzo tekshirilardi, jurnalga "success" yozilardi — va
   * SHU YERDA TO'XTARDI. `waiting` statusining `terminal_action` i `null`
   * edi, ya'ni buyurtma holatiga tegilmasdi va `mismatch_at` ham
   * qo'yilmasdi. Natija: PCS'da buyurtma SOLD qolardi, pul virtual kuryer
   * kassasida qolardi, Elchi'da esa WAITING. Hech kim bilmasdi — hujjat
   * buni R1 (pul desinxroni) deb atagan.
   *
   * ⚠️ NEGA `waiting` STATUSIGA TERMINAL AMAL QO'YISH XAVFSIZ.
   * `waiting` ODDIY OQIMDA HAM keladi (kuryer pochtani qabul qilganda).
   * Shuning uchun rollback STATUSDAN emas, O'TISHDAN aniqlanadi: faqat
   * BIZDA allaqachon sotilgan bo'lsa qaytarish bajariladi. Oldinga
   * yo'nalishdagi `waiting` — `skipped`, ya'ni hech narsa qilinmaydi.
   *
   * ⚠️ NEGA AVTOMATIK QAYTARISH. Elchi O'ZINING sotuvini bekor qiladi, va
   * bizdagi SOLD aynan o'sha sotuvdan kelgan. Ya'ni Elchi o'z holati
   * bo'yicha haqiqat manbai va taxmin qilinadigan narsa yo'q. Xuddi shu
   * sababdan (ega qarori, 2026-12-09) sotuvdan keyingi bekor/qaytish ham
   * endi avtomatik: `markCancelledByElchi` / `markReturnedByElchi` avval
   * sotuvni qaytaradi — faqat o'tish Elchi'dan TASDIQLANGAN bo'lsa.
   *
   * `bypassControlGuard` aynan shu yo'l uchun mavjud: `assertControlAllowed`
   * tashqi tizim nazoratidagi buyurtmani qaytarishni to'sadi, lekin bu
   * yerda buyruq o'sha tashqi tizimning O'ZIDAN keladi.
   */
  async markRolledBackByElchi(
    orderId: string,
    elchiCourierUserId: string,
    ctx: ElchiTerminalContext = {},
  ): Promise<ExternalTerminalResult> {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`Elchi webhook rollback: order topilmadi (${orderId})`);
      return { kind: 'skipped', reason: 'order_not_found' };
    }

    /**
     * ODDIY OQIM — hech narsa qilinmaydi. Bu eng muhim shox: busiz har bir
     * "kuryer pochtani qabul qildi" hodisasi rollback'ni ishga tushirardi.
     */
    if (
      order.status !== Order_status.SOLD &&
      order.status !== Order_status.PAID &&
      order.status !== Order_status.PARTLY_PAID
    ) {
      return { kind: 'skipped', reason: `oldinga oqim (${order.status})` };
    }

    try {
      /**
       * Tizim nomidan bajariladi (odam emas), shu bois SUPERADMIN roli:
       * kuryer roli bo'lsa egalik va status tekshiruvlari noto'g'ri
       * ishlardi. Qaytarishning o'zi tranzaksiya va pessimistik lock
       * bilan himoyalangan.
       */
      await this.rollbackOrderToWaiting(
        {
          id: elchiCourierUserId,
          role: Roles.SUPERADMIN,
        } as JwtPayload,
        orderId,
        { comment: 'Elchi sotuvni orqaga qaytardi (webhook)' } as never,
        // Qulf ostida faqat sotilgan (SF3); xarajat qaytarilgani shu commit'da.
        this.elchiTxOptions(ctx, 0, ELCHI_SOLD_FAMILY),
      );
      this.logger.log(`Elchi rollback qo'llandi: order=${orderId}`);
      // Sotuvdagi qo'shimcha xarajat ham teskari qaytarildi.
      return { kind: 'applied', extra_cost_settled: 0 };
    } catch (error) {
      // Parallel amal holatni o'zgartirgan — qayta urinishda yangi holatdan
      // xulosa qilinadi (masalan «oldinga oqim» — o'tkaziladi).
      if (error instanceof OrderStatusRaceError) throw error;
      /**
       * Qaytarish yiqilsa JIM QOLMAYMIZ — nomuvofiqlik deb belgilanadi va
       * admin panelidagi "Nomuvofiqlik" filtriga tushadi. Aks holda pul
       * kassada, Elchi'da esa WAITING bo'lib, farq jimgina qolardi.
       */
      const reason = `Elchi rollback qo'llanmadi: ${
        error instanceof Error ? error.message : String(error)
      }`;
      this.logger.error(`ELCHI MISMATCH rollback: order=${orderId}`);
      this.logElchiMismatch(order, 'rollback', reason);
      return { kind: 'mismatch', reason };
    }
  }

  async markReturnedByElchi(
    orderId: string,
    elchiCourierUserId: string,
    ctx: ElchiTerminalContext = {},
  ): Promise<ExternalTerminalResult> {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`Elchi webhook returned: order topilmadi (${orderId})`);
      return { kind: 'skipped', reason: 'order_not_found' };
    }

    /**
     * ⚠️ `CANCELLED` BU DARVOZADA EMAS — LDG BILAN SIMMETRIYA
     * (memory: pcs-elchi-ldg-simmetriya).
     *
     * NOSOZLIK: Elchi ikki terminal webhook YUBORADI — avval `cancelled`
     * (mapper: terminal_action 'cancel'), keyin `cancelled (sent)` yoki
     * `returned_to_market` (terminal_action 'return'); webhook servisida
     * shipment darajasida terminal-gate yo'q, ya'ni ikkinchisi ham
     * dispatch qilinadi. Birinchi webhook buyurtmani CANCELLED qiladi,
     * ikkinchisi esa shu darvozada SKIP bo'lib ketardi va pastdagi
     * CANCELLED → CANCELLED_SENT ko'tarishga YETIB BORMASDI. Natijada:
     *   · status CANCELLED, `canceled_post_id` NULL (Elchi virtual
     *     kuryeri qaytarish-pochtasi oqimida qatnashmaydi) →
     *     `receiveCanceledPost` uni olmaydi;
     *   · `receiveWithScaner` filtri In([NEW, CANCELLED_SENT]) → rad etadi.
     * Ya'ni jismonan omborga kelgan posilkaga `center_received_at`
     * yozilmaydi, u «Markazda — market kutilmoqda» navbatida ko'rinmaydi
     * va cron eskalatsiyasi ham ko'rmaydi.
     *
     * `markReturnedByLdg` (7505) aynan shu holatni TO'G'RI ishlaydi:
     * darvozada faqat CLOSED + CANCELLED_SENT, CANCELLED esa o'tib
     * ketib CANCELLED_SENT ga ko'tariladi.
     *
     * ⚠️ `cancelOrder` ni shartli chaqirish SHART: uning
     * `NON_CANCELLABLE_STATUSES` ro'yxatida CANCELLED ham bor (3489) va
     * ikkinchi marta chaqirilsa BadRequest tashlardi.
     */
    if (
      order.status === Order_status.CANCELLED_SENT ||
      order.status === Order_status.CLOSED
    ) {
      return { kind: 'skipped', reason: `already ${order.status}` };
    }

    // Sotilgan buyurtma — Elchi sotuvni qaytarib posilkani qaytaryapti
    // (holat-3 A). Tasdiqlangan bo'lsa avval sotuv qaytariladi.
    if (
      order.status === Order_status.SOLD ||
      order.status === Order_status.PAID ||
      order.status === Order_status.PARTLY_PAID
    ) {
      if (!ctx.reverseSale) {
        const reason = `Elchi: posilkani qaytardi, lekin bizda status=${order.status} (pul kassada — qo'lda tekshiring)`;
        this.logger.error(`ELCHI MISMATCH returned: order=${orderId}`);
        this.logElchiMismatch(order, 'returned', reason);
        return { kind: 'mismatch', reason };
      }
      const reverseIssue = await this.reverseSaleForElchi(
        order,
        elchiCourierUserId,
        ctx,
      );
      if (reverseIssue) {
        this.logElchiMismatch(order, 'returned', reverseIssue);
        return { kind: 'mismatch', reason: reverseIssue };
      }
      order.status = Order_status.WAITING;
    }

    if (
      order.status === Order_status.CREATED ||
      order.status === Order_status.NEW ||
      order.status === Order_status.ON_THE_ROAD ||
      order.status === Order_status.RECEIVED
    ) {
      await this.orderRepo.update(
        {
          id: orderId,
          status: In([
            Order_status.CREATED,
            Order_status.NEW,
            Order_status.ON_THE_ROAD,
            Order_status.RECEIVED,
          ]),
        },
        { status: Order_status.WAITING },
      );
    }

    // Allaqachon CANCELLED bo'lsa ikkinchi marta bekor qilinmaydi —
    // `cancelOrder` BadRequest tashlardi (LDG'dagi 7530 naqshi).
    let cancelled: { settled: number; issue: string | null } | null = null;
    if (order.status !== Order_status.CANCELLED) {
      cancelled = await this.cancelForElchi(
        orderId,
        elchiCourierUserId,
        'Elchi posilkani qaytardi',
        ctx,
      );
    }
    // Shu chaqiruvda bekor (xarajati bilan) bajarilgan bo'lsa — natijada
    // albatta qaytadi, aks holda farq keyin ikkinchi marta yechilardi.
    const settled =
      cancelled != null ? { extra_cost_settled: cancelled.settled } : {};

    // ⚠️ LDG BILAN SIMMETRIYA (memory: pcs-elchi-ldg-simmetriya).
    //
    // Avval bu metod `cancelOrder` dan keyin TO'XTAB qolardi, ya'ni buyurtma
    // CANCELLED da qolardi — holbuki `elchi-status.mapper.ts` uni
    // CANCELLED_SENT deb da'vo qiladi va `markReturnedByLdg` aynan shunday
    // yozadi. Natijada Elchi qaytargan posilkalar HECH QACHON yakunlanmasdi:
    //   · pochtada yo'q (canceled_post_id NULL) → `receiveCanceledPost` olmaydi;
    //   · status CANCELLED → skaner filtri (NEW | CANCELLED_SENT) ko'rmaydi.
    // Shuning uchun ular CANCELLED da oylab qotib qolardi.
    //
    // Endi LDG'dagidek ATOMIK + status-guard bilan CANCELLED_SENT ga
    // o'tkazamiz. `canceled_post_id` ATAYLAB null qoladi (Elchi virtual
    // kuryeri qaytarish-pochtasi oqimida qatnashmaydi) — posilka markazga
    // yetib kelganda skaner `center_received_at` yozadi, keyin market
    // ruxsati bilan CLOSED bo'ladi.
    const res = await this.orderRepo.update(
      {
        id: orderId,
        status: In([Order_status.CANCELLED]),
        center_received_at: IsNull(),
      },
      { status: Order_status.CANCELLED_SENT },
    );
    if ((res.affected ?? 0) === 0) {
      const fresh = await this.orderRepo.findOne({ where: { id: orderId } });
      return {
        kind: 'skipped',
        reason: `race: now ${fresh?.status ?? 'unknown'}`,
        ...settled,
      };
    }

    this.activityLog.log({
      entity_type: 'order',
      entity_id: orderId,
      action: 'elchi_returned',
      old_value: { status: Order_status.CANCELLED },
      new_value: {
        order_number: order.order_number,
        status: Order_status.CANCELLED_SENT,
      },
      description: `Buyurtma #${order.order_number} — Elchi bekor qilib qaytardi (qaytish yo'lida, markazga qabul kutilmoqda)`,
      user: this.elchiActor(elchiCourierUserId),
      metadata: { source: 'elchi', elchi_action: 'returned' },
    });

    if (cancelled?.issue) {
      return { kind: 'mismatch', reason: cancelled.issue, ...settled };
    }
    return { kind: 'applied', ...settled };
  }

  // ============ ELCHI'GA TOPSHIRILMAGAN BUYURTMA — ADMIN AMALLARI ============

  /**
   * Elchi vakil-kuryeri pochtasida turgan, lekin Elchi'da posilkasi YO'Q
   * (yaratilmagan) yoki BEKOR qilingan buyurtma — Rizo boshqaruvida
   * (staging 2-topilma, 2026-12-11).
   *
   * Qanday paydo bo'ladi: «Elchi'da bekor qilish» `new` posilkada
   * boshqaruvni Rizo'ga qaytaradi (posilka Elchi'ga topshirilmagan), Elchi
   * posilkani umuman yaratmagan (`last_error`), yoki «Boshqaruvni qaytarib
   * olish». Shundan keyin Elchi xabarlari ataylab qo'llanmaydi, buyurtma
   * esa «Yo'lda» qotadi: uni faqat kuryer roli bekor qila olardi, vakil-kuryer
   * esa virtual — hech kim u bilan kirmaydi.
   *
   * Elchi tomonidagi tekshiruv (posilka holati) `ElchiOrderRecoveryService`
   * da; bu yerda faqat Rizo holati, QULF OSTIDA qayta tekshiriladi.
   */
  private async lockUndeliveredElchiOrder(
    manager: EntityManager,
    orderId: string,
    elchiCourierUserId: string,
  ): Promise<{ order: OrderEntity; post: PostEntity }> {
    const order = await manager.findOne(OrderEntity, {
      where: { id: orderId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!order) {
      throw new NotFoundException('Buyurtma topilmadi');
    }
    if (isElchiControlled(order)) {
      throw new ConflictException(
        "Buyurtma Elchi boshqaruvida — avval «Elchi'da bekor qilish» ni " +
          "bajaring (posilka Elchi'ga topshirilmagan bo'lsa boshqaruv " +
          "Rizo'ga qaytadi)",
      );
    }
    if (
      order.status !== Order_status.ON_THE_ROAD &&
      order.status !== Order_status.WAITING
    ) {
      throw new BadRequestException(
        `Buyurtma holati «${orderStatusUz(order.status)}» — bu amal faqat ` +
          "Elchi kuryeridagi yo'ldagi buyurtma uchun",
      );
    }
    const post = order.post_id
      ? await manager.findOne(PostEntity, { where: { id: order.post_id } })
      : null;
    if (!post || post.courier_id !== elchiCourierUserId) {
      throw new BadRequestException(
        "Buyurtma Elchi kuryeri pochtasida emas — bu amal faqat Elchi'ga " +
          'topshirilmagan buyurtma uchun',
      );
    }
    return { order, post };
  }

  /**
   * OMBORGA QAYTARISH — buyurtma Elchi kuryeri pochtasidan olinib, o'z
   * viloyatining yangi pochtasiga «Qabul qilingan» bo'lib qaytadi
   * (`approveReturnRequests` bilan bir xil naqsh). Shundan keyin uni
   * tuzatib boshqa kuryer bilan yoki Elchi'ga qayta jo'natish mumkin.
   *
   * `inTransaction` — Elchi tomoni (yaratilmagan posilka qatorini o'chirish)
   * shu commit'da bajariladi.
   */
  async returnElchiUndeliveredToWarehouse(
    orderId: string,
    elchiCourierUserId: string,
    actor: JwtPayload,
    options?: { inTransaction?: InTransactionHook },
  ): Promise<{
    order_id: string;
    order_number: number | null;
    status: Order_status;
    post_id: string;
  }> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const manager = queryRunner.manager;
      const { order, post: oldPost } = await this.lockUndeliveredElchiOrder(
        manager,
        orderId,
        elchiCourierUserId,
      );
      const previousStatus = order.status;

      // Yangi pochta tumanning XIZMAT viloyati bo'yicha (newPosts() bilan bir xil).
      let regionId: string | null = null;
      if (order.district_id) {
        const district = await manager.findOne(DistrictEntity, {
          where: { id: order.district_id },
        });
        regionId = district?.assigned_region ?? null;
      }
      if (!regionId && order.customer_id) {
        const customer = await manager.findOne(UserEntity, {
          where: { id: order.customer_id },
          relations: ['district'],
        });
        regionId = customer?.district?.assigned_region ?? null;
      }
      if (!regionId) {
        throw new BadRequestException(
          "Buyurtma tumani viloyatga biriktirilmagan — omborga qaytarib bo'lmaydi",
        );
      }

      let newPost = await manager.findOne(PostEntity, {
        where: { region_id: regionId, status: Post_status.NEW },
      });
      if (!newPost) {
        newPost = await manager.save(
          manager.create(PostEntity, {
            region_id: regionId,
            qr_code_token: generateCustomToken(),
            post_total_price: 0,
            order_quantity: 0,
            status: Post_status.NEW,
          }),
        );
      }

      const price = Number(order.total_price ?? 0) || 0;
      await manager.update(
        PostEntity,
        { id: oldPost.id },
        {
          order_quantity: Math.max(0, (Number(oldPost.order_quantity) || 0) - 1),
          post_total_price: Math.max(
            0,
            (Number(oldPost.post_total_price) || 0) - price,
          ),
        },
      );
      // update() — save() yuklangan relation bilan post_id ni qaytarib yozardi.
      await manager.update(
        OrderEntity,
        { id: order.id },
        {
          status: Order_status.RECEIVED,
          post_id: newPost.id,
          return_requested: false,
        },
      );
      await manager.update(
        PostEntity,
        { id: newPost.id },
        {
          order_quantity: (Number(newPost.order_quantity) || 0) + 1,
          post_total_price: (Number(newPost.post_total_price) || 0) + price,
        },
      );

      if (options?.inTransaction) await options.inTransaction(queryRunner);
      await queryRunner.commitTransaction();

      this.activityLog.log({
        entity_type: 'order',
        entity_id: order.id,
        action: 'elchi_returned_to_warehouse',
        old_value: { status: previousStatus, post_id: oldPost.id },
        new_value: {
          order_number: order.order_number,
          status: Order_status.RECEIVED,
          post_id: newPost.id,
        },
        description:
          `Buyurtma #${order.order_number} Elchi'ga topshirilmagan — ` +
          `Elchi kuryeri pochtasidan omborga qaytarildi`,
        user: actor,
        metadata: { source: 'elchi_undelivered' },
      });

      return {
        order_id: order.id,
        order_number: order.order_number ?? null,
        status: Order_status.RECEIVED,
        post_id: newPost.id,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      catchError(error);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * BEKOR QILISH — mijoz voz kechdi. Vakil-kuryer nomidan odatdagi
   * `cancelOrder` (xarajatsiz), so'ng `CANCELLED_SENT`: posilka omborda,
   * skaner uni qabul qiladi va marketga qaytarish navbatiga tushadi
   * (`markReturnedByElchi` bilan bir xil yakun — vakil-kuryer
   * qaytarish-pochtasi oqimida qatnashmaydi).
   */
  async cancelElchiUndelivered(
    orderId: string,
    elchiCourierUserId: string,
    actor: JwtPayload,
    options?: { inTransaction?: InTransactionHook },
  ): Promise<{
    order_id: string;
    order_number: number | null;
    status: Order_status;
  }> {
    // Rizo holatini qulf ostida oldindan tekshiramiz (aniq xabar uchun);
    // `cancelOrder` o'zi ham qulf + holat + boshqaruv guardi bilan qayta
    // tekshiradi.
    await this.dataSource.transaction((manager) =>
      this.lockUndeliveredElchiOrder(manager, orderId, elchiCourierUserId),
    );

    await this.cancelOrder(
      this.elchiActor(elchiCourierUserId),
      orderId,
      { comment: "Elchi'ga topshirilmagan — admin bekor qildi", extraCost: 0 },
      options?.inTransaction ? { inTransaction: options.inTransaction } : {},
    );

    const res = await this.orderRepo.update(
      {
        id: orderId,
        status: In([Order_status.CANCELLED]),
        center_received_at: IsNull(),
      },
      { status: Order_status.CANCELLED_SENT },
    );
    const fresh = await this.orderRepo.findOne({ where: { id: orderId } });
    if ((res.affected ?? 0) === 0) {
      this.logger.warn(
        `Elchi topshirilmagan bekor: CANCELLED_SENT qo'yilmadi (order=${orderId}, ` +
          `hozir ${fresh?.status ?? 'unknown'})`,
      );
    }

    this.activityLog.log({
      entity_type: 'order',
      entity_id: orderId,
      action: 'elchi_undelivered_cancelled',
      old_value: {},
      new_value: {
        order_number: fresh?.order_number,
        status: fresh?.status,
      },
      description:
        `Buyurtma #${fresh?.order_number ?? orderId} Elchi'ga topshirilmagan — ` +
        `admin bekor qildi (omborda, marketga qaytarish kutilmoqda)`,
      user: actor,
      metadata: { source: 'elchi_undelivered' },
    });

    return {
      order_id: orderId,
      order_number: fresh?.order_number ?? null,
      status: (fresh?.status ?? Order_status.CANCELLED_SENT) as Order_status,
    };
  }

  // ==================== BULK OPERATIONS (KURIER UCHUN) ====================

  /**
   * Bulk: bir nechta buyurtmani sotildi qilish (default summalar bilan).
   * Har order o'zining alohida tranzaksiyasida ishlaydi (mavjud sellOrder qayta ishlatiladi).
   * Per-order natija qaytariladi — qisman muvaffaqiyat ham mumkin.
   */
  async bulkSellOrders(user: JwtPayload, dto: BulkOrderActionDto) {
    const successful: Array<{ id: string; total_price: number }> = [];
    const failed: Array<{ id: string; reason: string }> = [];

    // Almashtirish (kafolat-swap) buyurtmalarini bulk avto-sotuvdan ISTISNO
    // qilamiz: ular kuryerning "eskisini oldim" tasdig'ini talab qiladi, shuning
    // uchun jimgina avto-sotilib ketmasligi va eski mahsulot yo'qolmasligi uchun
    // faqat bittalab sotuv modalida sotiladi. Bu yerda oldindan ajratib, aniq
    // sabab bilan failed'ga qo'shamiz (sellOrder gate'iga tushib ketmasdan).
    const replacementIds = new Set<string>();
    if (dto.order_ids.length) {
      const rows = await this.dataSource
        .getRepository(OrderEntity)
        .createQueryBuilder('o')
        .select('o.id', 'id')
        .where('o.id IN (:...ids)', { ids: dto.order_ids })
        .andWhere('o.replacement_of_order_id IS NOT NULL')
        .getRawMany();
      rows.forEach((r: { id: string }) => replacementIds.add(r.id));
    }

    for (const orderId of dto.order_ids) {
      if (replacementIds.has(orderId)) {
        failed.push({
          id: orderId,
          reason:
            'Almashtirish buyurtmasi — eskisini olib, bittalab soting (avto-sotilmaydi)',
        });
        continue;
      }
      try {
        // Mavjud sellOrder metodini chaqiramiz (pessimistic lock + barcha logika).
        // Bulk uchun extra_cost yo'q, faqat umumiy izoh.
        const result: any = await this.sellOrder(user, orderId, {
          comment: dto.comment,
        } as any);

        if (result?.statusCode && result.statusCode >= 400) {
          failed.push({
            id: orderId,
            reason: result?.message || "Noma'lum xato",
          });
        } else {
          // sellOrder muvaffaqiyatli bo'lsa orderni qaytaradi
          const orderData = result?.data || result;
          successful.push({
            id: orderId,
            total_price: Number(orderData?.total_price ?? 0),
          });
        }
      } catch (e: any) {
        failed.push({
          id: orderId,
          reason: e?.message || 'Server xatosi',
        });
      }
    }

    const totalAmount = successful.reduce(
      (s, o) => s + (o.total_price || 0),
      0,
    );
    return successRes(
      {
        successful: successful.map((s) => s.id),
        failed,
        totalAmount,
        totalSuccess: successful.length,
        totalFailed: failed.length,
      },
      200,
      `Bulk sotuv yakunlandi: ${successful.length} muvaffaqiyatli, ${failed.length} xato`,
    );
  }

  /**
   * Almashtirish pickeri uchun ALMASHTIRIB BO'LADIGAN buyurtmalar.
   *   - q berilsa: SHU MARKET bo'ylab telefon/ism/buyurtma raqami bo'yicha
   *     qidiradi (boshqa mijoz buyurtmasini ham topadi).
   *   - q bo'lmasa, customer_id berilsa: shu mijozning shu marketdagi buyurtmalari.
   * Faqat YETKAZILGAN (sotilgan) va hali almashtirilmagan buyurtmalar. To'liq
   * detallar (sana, izoh, mahsulotlar, mijoz) qaytadi — bir xil mahsulotni
   * sana/izoh bo'yicha ajratish uchun.
   */
  async getReplaceableOrders(
    user: JwtPayload,
    query: {
      market_id?: string;
      customer_id?: string;
      q?: string;
      limit?: number;
    },
  ) {
    try {
      // Market'ni aniqlash: MARKET o'zini, OPERATOR o'z marketini, qolganlar param.
      let marketId = query.market_id;
      if (user.role === Roles.MARKET) {
        marketId = user.id;
      } else if (user.role === Roles.OPERATOR) {
        const op = await this.userRepo.findOne({
          where: { id: user.id },
          select: ['id', 'market_id'],
        });
        marketId = op?.market_id || marketId;
      }
      if (!marketId) {
        return successRes({ data: [] }, 200, 'market_id kerak');
      }

      const q = (query.q || '').trim();
      if (!q && !query.customer_id) {
        return successRes({ data: [] }, 200, 'Filtr yo‘q');
      }

      const limit = Math.min(Number(query.limit) || 30, 50);
      /**
       * ⚠️ `createOrder` DAGI RO'YXAT BILAN AYNI BO'LISHI SHART (559-563).
       *
       * CLOSED shu ro'yxatda qolib ketgan edi, validatordan esa olib
       * tashlangan — natijada picker CLOSED buyurtmani TAKLIF qilardi,
       * «Almashtirish» bosilganda esa «Faqat yetkazib berilgan
       * (sotilgan) buyurtmani almashtirish mumkin» xatosi chiqardi.
       * Foydalanuvchi boshi berk ko'chaga kirardi va sababi ko'rinmasdi.
       *
       * CLOSED — bekor zanjirining OXIRI: mahsulot mijozga yetib
       * bormagan, u MARKETGA qaytarilgan. Yetib bormagan mahsulotni
       * almashtirish ma'nosiz, shuning uchun ikki joydan ham chiqarildi.
       */
      const DELIVERED: Order_status[] = [
        Order_status.SOLD,
        Order_status.PAID,
        Order_status.PARTLY_PAID,
      ];

      const qb = this.orderRepo
        .createQueryBuilder('o')
        .leftJoinAndSelect('o.items', 'items')
        .leftJoinAndSelect('items.product', 'product')
        .leftJoinAndSelect('o.customer', 'customer')
        .where('o.user_id = :marketId', { marketId })
        .andWhere('o.deleted_at IS NULL')
        .andWhere('o.is_replacement_return = false')
        .andWhere('o.status IN (:...statuses)', { statuses: DELIVERED })
        .orderBy('o.created_at', 'DESC')
        .take(limit);

      if (q) {
        qb.andWhere(
          '(CAST(o.order_number AS TEXT) ILIKE :q OR customer.phone_number ILIKE :q OR customer.extra_number ILIKE :q OR customer.name ILIKE :q)',
          { q: `%${q}%` },
        );
      } else if (query.customer_id) {
        qb.andWhere('o.customer_id = :cid', { cid: query.customer_id });
      }

      const orders = await qb.getMany();

      const data = orders.map((o) => ({
        id: o.id,
        order_number: o.order_number,
        status: o.status,
        total_price: o.total_price,
        created_at: o.created_at,
        sold_at: o.sold_at,
        where_deliver: o.where_deliver,
        comment: o.comment,
        customer: {
          name: o.customer?.name || null,
          phone_number: o.customer?.phone_number || null,
        },
        items: (o.items || []).map((i) => ({
          product_name: i.product?.name || '—',
          quantity: i.quantity,
        })),
      }));

      return successRes({ data }, 200, 'Replaceable orders');
    } catch (error) {
      return catchError(error);
    }
  }

  /**
   * Almashtirish (kafolat-swap) QAYTISHLARI ro'yxati — ESKI buyurtmalar
   * (is_replacement_return = true). Markaz/admin qaytayotgan mahsulotlarni
   * ko'rib, marketga topshirilganini tasdiqlaydi. Eski buyurtmalar SOTILGAN
   * holatda qoladi (status emas, flag bo'yicha) — hisobotlar buzilmaydi.
   *   state: 'pending' (kutilmoqda) | 'collected' (olindi) | 'returned' (qaytarildi)
   */
  async getReplacementReturns(
    user: JwtPayload,
    query: { state?: string; page?: number; limit?: number; search?: string },
  ) {
    try {
      const page = query.page && query.page > 0 ? query.page : 1;
      const limit = getSafeLimit(query.limit, false);
      const offset = (page - 1) * limit;

      const qb = this.orderRepo
        .createQueryBuilder('o')
        .leftJoinAndSelect('o.items', 'items')
        .leftJoinAndSelect('items.product', 'product')
        .leftJoinAndSelect('o.market', 'market')
        .leftJoinAndSelect('o.customer', 'customer')
        .where('o.is_replacement_return = :flag', { flag: true })
        .andWhere('o.deleted_at IS NULL')
        .orderBy('o.old_product_returned_at', 'DESC', 'NULLS LAST')
        .addOrderBy('o.created_at', 'DESC')
        .skip(offset)
        .take(limit);

      if (query.state === 'collected') {
        qb.andWhere('o.replacement_state = :st', {
          st: Replacement_state.OLD_COLLECTED,
        });
      } else if (query.state === 'returned') {
        qb.andWhere('o.replacement_state = :st', {
          st: Replacement_state.OLD_RETURNED,
        });
      } else if (query.state === 'pending') {
        qb.andWhere('o.replacement_state = :st', {
          st: Replacement_state.AWAITING_OLD_PICKUP,
        });
      }

      if (query.search) {
        const s = `%${query.search}%`;
        qb.andWhere(
          '(CAST(o.order_number AS TEXT) ILIKE :s OR customer.name ILIKE :s OR customer.phone_number ILIKE :s)',
          { s },
        );
      }

      const [data, total] = await qb.getManyAndCount();

      // Har bir eski buyurtmaga bog'liq YANGI almashtirish buyurtmasini topamiz
      const oldIds = data.map((o) => o.id);
      const newByOld = new Map<string, OrderEntity>();
      if (oldIds.length) {
        const news = await this.orderRepo.find({
          where: { replacement_of_order_id: In(oldIds) },
          select: [
            'id',
            'order_number',
            'replacement_of_order_id',
            'replacement_state',
            'status',
            'sold_at',
          ],
        });
        news.forEach((n) => {
          if (n.replacement_of_order_id) {
            newByOld.set(n.replacement_of_order_id, n);
          }
        });
      }

      // "Marketga qabul qilgan" shaxs ismlarini biriktiramiz (audit dalili)
      const returnerIds = Array.from(
        new Set(data.map((o) => o.old_returned_by).filter(Boolean)),
      ) as string[];
      const returnerMap = new Map<string, string>();
      if (returnerIds.length) {
        const returners = await this.userRepo.find({
          where: { id: In(returnerIds) },
          select: ['id', 'name'],
        });
        returners.forEach((u) => returnerMap.set(u.id, u.name));
      }

      const items = data.map((o) => ({
        ...o,
        replacement_new_order: newByOld.get(o.id) || null,
        old_returned_by_name: o.old_returned_by
          ? returnerMap.get(o.old_returned_by) || null
          : null,
      }));

      return successRes(
        {
          data: items,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        200,
        'Replacement returns',
      );
    } catch (error) {
      return catchError(error);
    }
  }

  /**
   * Markaz/admin ESKI almashtirish mahsuloti marketga TOPSHIRILGANINI tasdiqlaydi
   * → replacement_state = OLD_RETURNED. Moliyaga TEGMAYDI (kafolat-swap, reversal
   * yo'q). Market'ga Telegram xabari yuboriladi.
   */
  async confirmOldReturned(user: JwtPayload, id: string) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const oldOrder = await queryRunner.manager.findOne(OrderEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
        relations: ['customer'],
      });
      if (!oldOrder) throw new NotFoundException('Buyurtma topilmadi');
      if (!oldOrder.is_replacement_return) {
        throw new BadRequestException('Bu buyurtma almashtirish qaytishi emas');
      }
      // Idempotent
      if (oldOrder.replacement_state === Replacement_state.OLD_RETURNED) {
        await queryRunner.commitTransaction();
        return successRes(
          oldOrder,
          200,
          'Allaqachon qaytarilgan deb belgilangan',
        );
      }

      /**
       * ⚠️ MARKET RUXSATI DARVOZASI — IKKINCHI ESHIK YOPILDI.
       *
       * Bu endpoint "eski mahsulot marketga qaytarildi" dalilini yozadi VA
       * marketga Telegram xabarini yuboradi, lekin market hech narsani
       * tasdiqlamaydi. Bekor qaytarish oqimi market ruxsati ortiga olingach
       * bu yo'l PARALLEL BYPASS bo'lib qolardi: bitta tugma bilan ruxsatsiz
       * «topshirildi» yozish mumkin edi (o'z UI sahifasi ham bor).
       *
       * Almashtirish qatorlari ham endi `market-handover` oqimidan o'tadi:
       * markazga qabul (`center_received_at`) → market QR/PIN yoki offline
       * akt → `market_handover_at` + `OLD_RETURNED`. Shuning uchun bu yerda
       * ruxsatsiz belgilash RAD ETILADI; metod faqat allaqachon topshirilgan
       * qatorni tasdiqlash/tuzatish uchun qoladi.
       */
      if (oldOrder.market_handover_at == null) {
        throw new BadRequestException(
          "Eski mahsulotni marketga topshirish uchun «Market kutilmoqda» bo'limida market ruxsatini (QR yoki PIN) oling — bu yerdan ruxsatsiz belgilab bo'lmaydi",
        );
      }

      oldOrder.replacement_state = Replacement_state.OLD_RETURNED;
      if (!oldOrder.old_product_returned_at) {
        oldOrder.old_product_returned_at = Date.now();
      }
      oldOrder.old_returned_by = user.id; // audit: qabul qilgan shaxs
      await queryRunner.manager.save(oldOrder);

      // Yangi buyurtmani ham kuzatuv izchilligi uchun OLD_RETURNED ga o'tkazamiz
      const newOrder = await queryRunner.manager.findOne(OrderEntity, {
        where: { replacement_of_order_id: id },
      });
      if (newOrder) {
        newOrder.replacement_state = Replacement_state.OLD_RETURNED;
        await queryRunner.manager.save(newOrder);
      }

      await queryRunner.commitTransaction();

      // Market Telegram xabari (commit'dan keyin — xato sotuvga ta'sir qilmaydi)
      try {
        const returnGroup = await findMarketGroup(
          this.dataSource.manager,
          oldOrder.user_id,
          Group_type.CANCEL,
        );
        await this.botService.sendMessageToGroup(
          returnGroup?.group_id || null,
          `*✅ Almashtirish — mahsulot qaytarildi!*\n\n` +
            `📦 Eski buyurtma *#${oldOrder.order_number}* mahsuloti sizga (marketga) qaytarib topshirildi.\n` +
            `👤 *Mijoz:* ${oldOrder.customer?.name || '-'}\n`,
        );
      } catch {}

      this.activityLog.log({
        entity_type: 'order',
        entity_id: oldOrder.id,
        action: 'replacement_returned',
        new_value: {
          order_number: oldOrder.order_number,
          replacement_state: Replacement_state.OLD_RETURNED,
        },
        description: `Almashtirish: eski buyurtma #${oldOrder.order_number} marketga qaytarildi`,
        user,
      });

      return successRes(oldOrder, 200, 'Marked as returned to market');
    } catch (error) {
      await queryRunner.rollbackTransaction();
      return catchError(error);
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Bulk: bir nechta buyurtmani bekor qilish.
   * Telegram xabari yuborilmaydi (skipNotification: true) — har order uchun alohida xabar
   * juda ko'p shovqin yaratardi.
   */
  async bulkCancelOrders(user: JwtPayload, dto: BulkOrderActionDto) {
    const successful: Array<{ id: string; total_price: number }> = [];
    const failed: Array<{ id: string; reason: string }> = [];

    for (const orderId of dto.order_ids) {
      try {
        const result: any = await this.cancelOrder(
          user,
          orderId,
          { comment: dto.comment } as any,
          { skipNotification: true },
        );

        if (result?.statusCode && result.statusCode >= 400) {
          failed.push({
            id: orderId,
            reason: result?.message || "Noma'lum xato",
          });
        } else {
          const orderData = result?.data || result;
          successful.push({
            id: orderId,
            total_price: Number(orderData?.total_price ?? 0),
          });
        }
      } catch (e: any) {
        failed.push({
          id: orderId,
          reason: e?.message || 'Server xatosi',
        });
      }
    }

    const totalAmount = successful.reduce(
      (s, o) => s + (o.total_price || 0),
      0,
    );
    return successRes(
      {
        successful: successful.map((s) => s.id),
        failed,
        totalAmount,
        totalSuccess: successful.length,
        totalFailed: failed.length,
      },
      200,
      `Bulk bekor qilish yakunlandi: ${successful.length} muvaffaqiyatli, ${failed.length} xato`,
    );
  }

  /**
   * QR token orqali order topish — kurier scaner paytida tezkor tekshiruv uchun.
   * Faqat asosiy ma'lumot qaytariladi (id, status, total, mijoz, tegishlilik).
   */
  async findByQrTokenForCourier(token: string, user: JwtPayload) {
    try {
      // ⚠️ QR token NOYOB EMAS (audit data-4): avval `getOne()` ixtiyoriy
      // qatorni olardi va kuryer o'z posilkasini "sizga tegishli emas" deb
      // ko'rardi. Endi kuryerning o'z (sotuvga tayyor) buyurtmasi ustun.
      const candidates = await this.orderRepo
        .createQueryBuilder('order')
        .leftJoinAndSelect('order.customer', 'customer')
        .leftJoinAndSelect('order.post', 'post')
        .where('order.qr_code_token = :token', {
          token: normalizeQrToken(token),
        })
        .orderBy('order.created_at', 'DESC')
        .take(QR_CANDIDATE_LIMIT)
        .getMany();
      const order = pickQrCandidate(
        candidates,
        (o) => {
          const mine = o.post?.courier_id === user.id;
          if (mine && o.status === Order_status.WAITING) return 0;
          return mine ? 1 : 2;
        },
        // Hammasi boshqa kuryerniki bo'lsa — baribir "sizniki emas" deyiladi.
        { tieAllowedFromRank: 2 },
      );

      if (!order) {
        throw new NotFoundException('Buyurtma topilmadi');
      }

      const belongsToCourier = order.post?.courier_id === user.id;
      return successRes(
        {
          id: order.id,
          status: order.status,
          total_price: order.total_price,
          customer_name: order.customer?.name,
          customer_phone: order.customer?.phone_number,
          belongs_to_me: belongsToCourier,
          can_act: belongsToCourier && order.status === Order_status.WAITING,
        },
        200,
        'Buyurtma topildi',
      );
    } catch (error) {
      return catchError(error);
    }
  }
}
