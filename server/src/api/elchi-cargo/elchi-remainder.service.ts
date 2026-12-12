import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Order_status } from 'src/common/enums';
import { ElchiConfigEntity } from 'src/core/entity/elchi-config.entity';
import { ElchiShipmentEntity } from 'src/core/entity/elchi-shipment.entity';
import { OrderEntity } from 'src/core/entity/order.entity';
import { OrderItemEntity } from 'src/core/entity/order-item.entity';
import { generateCustomToken } from 'src/infrastructure/lib/qr-token/qr.token';
import { normalizeQrToken } from 'src/infrastructure/lib/qr-token/normalize';
import { OrderService } from '../order/order.service';
import {
  ElchiRemainderItem,
  ElchiWebhookPayload,
  ElchiWebhookStatus,
} from './dto/elchi-webhook.dto';
import {
  isElchiCancelFamily,
  isElchiSaleStatus,
  normalizeElchiStatus,
} from './utils/elchi-status.mapper';
import { mentionsElchiShipment } from './utils/elchi-mismatch-text';

/**
 * Elchi qisman sotuvdan qolgan qism hodisasi (E6, Elchi-Backend PR #916,
 * `MARKETPLACE_API.md` §6.5.4).
 */
export const ELCHI_REMAINDER_EVENT = 'shipment.remainder_status_changed';

/** Qolgan qism (bola posilka) ma'lumoti — sotuv yoki qolgan qism hodisasidan. */
export interface ElchiRemainderSource {
  remainingShipmentId: string;
  items: ElchiRemainderItem[];
  totalPrice: number;
  qrToken: string | null;
  /** Bola posilkaning boshlang'ich Elchi statusi. */
  status: string;
  occurredAt: number | null;
}

export interface ElchiRemainderResult {
  status: ElchiWebhookStatus;
  message: string;
  note?: string;
  /** Bola posilka (qo'shimcha xarajat farqini yechish uchun). */
  child?: ElchiShipmentEntity | null;
}

/** Ota buyurtma mahsuloti — mos keladigan qolgan qism qatori uchun. */
interface ParentItemLike {
  productId: string;
  quantity: number | string;
  product?: { name?: string | null } | null;
}

const qtyOf = (q: unknown) => Math.max(0, Math.trunc(Number(q) || 0));
const nameKey = (v: string | null | undefined) =>
  String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

/**
 * Qolgan qism qatorlarini ota buyurtma mahsulotlariga moslaydi.
 *
 * `external_product_id` — biz Elchi'ga yuborgan mahsulot UUID'i (§5.2);
 * Elchi uni bilmasa `null` yuboradi — unda NOMI bo'yicha (faqat bitta mos
 * mahsulot bo'lsa; ikkitasi bo'lsa qaysi biri ekanini taxmin qilmaymiz).
 * Ota buyurtmada bundan ko'p dona yo'q bo'lsa — ortig'i moslanmagan.
 */
export function matchRemainderItems(
  parentItems: ParentItemLike[],
  items: ElchiRemainderItem[],
): {
  matched: Array<{ productId: string; quantity: number }>;
  unmatched: string[];
} {
  const left = new Map<string, number>();
  for (const it of parentItems) {
    left.set(it.productId, (left.get(it.productId) ?? 0) + qtyOf(it.quantity));
  }
  const matched = new Map<string, number>();
  const unmatched: string[] = [];

  for (const item of items ?? []) {
    const qty = qtyOf(item?.quantity);
    if (!qty) continue;
    const label = String(item?.name ?? item?.external_product_id ?? '?');
    const byId = item?.external_product_id
      ? parentItems.find((p) => p.productId === item.external_product_id)
      : undefined;
    let target = byId;
    if (!target && item?.name) {
      const same = parentItems.filter(
        (p) => nameKey(p.product?.name) === nameKey(item.name),
      );
      const ids = new Set(same.map((p) => p.productId));
      if (ids.size === 1) target = same[0];
    }
    if (!target) {
      unmatched.push(`${label} × ${qty}`);
      continue;
    }
    const available = left.get(target.productId) ?? 0;
    const take = Math.min(qty, available);
    if (take > 0) {
      left.set(target.productId, available - take);
      matched.set(
        target.productId,
        (matched.get(target.productId) ?? 0) + take,
      );
    }
    if (take < qty) unmatched.push(`${label} × ${qty - take}`);
  }

  return {
    matched: [...matched].map(([productId, quantity]) => ({
      productId,
      quantity,
    })),
    unmatched,
  };
}

/**
 * QISMAN SOTUVDAN QOLGAN QISM — RIZO'DA BOLA BUYURTMA (E6).
 *
 * Elchi qisman sotuvda qolgan mahsulotlarni alohida bekor posilka qiladi
 * (masalan №558 → qolgani №561) va uni marketga qaytaradi. Ilgari Rizo bu
 * haqda bilmasdi: sotuv kamroq summaga o'tardi, posilkaga «qisman sotuv
 * ehtimoli» nomuvofiqligi qo'yilardi va qaytayotgan mahsulot kuzatilmasdi.
 *
 * Endi Rizo'ning O'Z qisman sotuvidagidek (`OrderService.partlySold`):
 *   • qolgan mahsulotlar ota buyurtmadan ayiriladi va ular bilan BEKOR
 *     (CANCELLED) bola buyurtma ochiladi (`parent_order_id`), summasi —
 *     qolgan qism narxi, `to_be_paid` 0;
 *   • bola buyurtmaning QR kodi — Elchi yorlig'idagi `CANCEL-…` token: ombor
 *     qaytgan qopni oddiy skaner bilan topadi va qabul qiladi;
 *   • bolaga o'z `elchi_shipment` qatori (Elchi id = `remaining_shipment_id`)
 *     — keyingi hodisalar shu orqali qo'llanadi: «cancelled (sent)» /
 *     «returned_to_market» → CANCELLED_SENT (markazga qabul kutilmoqda);
 *   • Elchi sotuvni qaytarsa, Rizo'ning rollbacki (`mergePartialChildrenBack`)
 *     hali CANCELLED bo'lgan bolani ota buyurtmaga qayta qo'shadi — Elchi'ning
 *     `merged` hodisasi bilan bir xil qoida (qaytish pochtasidagisi qo'shilmaydi).
 *
 * Bola posilka Elchi Partner API'da so'ralmaydi (`GET` 404 beradi) — shu bois
 * solishtiruvdan chiqarilgan (`elchi-reconcile.service.ts`), tasdiq GET'i ham
 * yo'q: Elchi'ning qolgan qism hodisalari to'g'ridan-to'g'ri, eskirganlik
 * (`occurred_at`) tekshiruvi bilan qo'llanadi. Pul harakatlari (qolgan qismni
 * alohida sotish) avtomatik qo'llanmaydi — nomuvofiqlik bo'lib, qo'lda.
 */
@Injectable()
export class ElchiRemainderService {
  private readonly logger = new Logger(ElchiRemainderService.name);

  constructor(
    @InjectRepository(ElchiShipmentEntity)
    private readonly shipmentRepo: Repository<ElchiShipmentEntity>,
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    private readonly orderService: OrderService,
  ) {}

  /** Qisman sotuv hodisasidagi qolgan qism (bo'lmasa — `null`). */
  static fromSale(payload: ElchiWebhookPayload): ElchiRemainderSource | null {
    if (payload.partial_sale !== true) return null;
    const id = String(payload.remaining_shipment_id ?? '').trim();
    const items = Array.isArray(payload.remaining_items)
      ? payload.remaining_items
      : [];
    if (!id || !items.some((i) => qtyOf(i?.quantity) > 0)) return null;
    return {
      remainingShipmentId: id,
      items,
      totalPrice: Math.max(0, Number(payload.remaining_total_price ?? 0) || 0),
      qrToken: payload.remaining_qr_code_token ?? null,
      // Birinchi qolgan qism hodisasi — `cancelled` (Elchi kontrakti).
      status: 'cancelled',
      occurredAt: parseOccurredAt(payload.occurred_at),
    };
  }

  /**
   * Bola posilkani topadi yoki ochadi (idempotent: Elchi id bo'yicha; ota
   * buyurtma qulfi ostida qayta tekshiriladi — parallel sotuv va qolgan qism
   * hodisasi ikkita bola ochmaydi).
   */
  async ensureRemainder(
    parent: ElchiShipmentEntity,
    src: ElchiRemainderSource,
  ): Promise<{
    child: ElchiShipmentEntity | null;
    created: boolean;
    issue: string | null;
  }> {
    const existing = await this.shipmentRepo.findOne({
      where: { elchi_shipment_id: src.remainingShipmentId },
    });
    if (existing) return { child: existing, created: false, issue: null };

    return this.orderRepo.manager.transaction(async (m) => {
      const parentOrder = await m.findOne(OrderEntity, {
        where: { id: parent.order_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!parentOrder) {
        return {
          child: null,
          created: false,
          issue: 'Qolgan qism: asl buyurtma topilmadi',
        };
      }
      const again = await m.findOne(ElchiShipmentEntity, {
        where: { elchi_shipment_id: src.remainingShipmentId },
      });
      if (again) return { child: again, created: false, issue: null };

      const parentItems = await m.find(OrderItemEntity, {
        where: { orderId: parentOrder.id },
        relations: ['product'],
      });
      const { matched, unmatched } = matchRemainderItems(
        parentItems,
        src.items,
      );

      // Ota buyurtmadan qolgan mahsulot ayiriladi (`partlySold` dagidek —
      // qator o'chirilmaydi, soni kamayadi; rollback uni qaytaradi).
      let movedQty = 0;
      for (const mv of matched) {
        let need = mv.quantity;
        for (const it of parentItems) {
          if (it.productId !== mv.productId || need <= 0) continue;
          const take = Math.min(qtyOf(it.quantity), need);
          if (take <= 0) continue;
          it.quantity = qtyOf(it.quantity) - take;
          need -= take;
          await m.update(
            OrderItemEntity,
            { id: it.id },
            { quantity: it.quantity },
          );
        }
        movedQty += mv.quantity - need;
      }
      if (movedQty > 0) {
        await m.update(
          OrderEntity,
          { id: parentOrder.id },
          {
            product_quantity: Math.max(
              0,
              qtyOf(parentOrder.product_quantity) - movedQty,
            ),
          },
        );
      }

      const token = normalizeQrToken(src.qrToken) || generateCustomToken();
      const child = await m.save(
        m.create(OrderEntity, {
          user_id: parentOrder.user_id,
          customer_id: parentOrder.customer_id,
          comment:
            `Elchi qisman sotuvidan qolgan mahsulotlar (Elchi #${src.remainingShipmentId}` +
            `, asl buyurtma #${parentOrder.order_number ?? parentOrder.id})`,
          total_price: src.totalPrice,
          to_be_paid: 0,
          where_deliver: parentOrder.where_deliver,
          status: Order_status.CANCELLED,
          cancelled_at: Date.now(),
          qr_code_token: token,
          parent_order_id: parentOrder.id,
          product_quantity: movedQty,
          post_id: parentOrder.post_id,
          district_id: parentOrder.district_id,
          address: parentOrder.address,
          // Ota buyurtma kabi Elchi nazoratida: Rizo'da qo'lda sotib/bekor
          // qilib bo'lmaydi, holatini Elchi hodisalari yuritadi.
          control_owner: parentOrder.control_owner,
        }),
      );
      for (const mv of matched) {
        await m.save(
          m.create(OrderItemEntity, {
            productId: mv.productId,
            quantity: mv.quantity,
            orderId: child.id,
          }),
        );
      }

      const childShipment = await m.save(
        m.create(ElchiShipmentEntity, {
          order_id: child.id,
          remainder_of_shipment_id: parent.id,
          post_id: parent.post_id,
          elchi_shipment_id: src.remainingShipmentId,
          qr_code_token: src.qrToken,
          elchi_status: src.status,
          elchi_status_changed_at: src.occurredAt ?? Date.now(),
          // COD yo'q: qolgan qism pul olib kelmaydi, «Jo'natilgan COD» ga
          // ikkinchi marta qo'shilmasin.
          cod_amount_sent: '0',
          // Bekor xarajati farqini keyin yechish uchun boshlang'ich nuqta.
          extra_cost_settled: '0.00',
          last_synced_at: Date.now(),
        }),
      );

      const issue = unmatched.length
        ? `Elchi qolgan qismidagi mahsulot Rizo buyurtmasida topilmadi: ` +
          `${unmatched.join(', ')} — qo'lda tekshiring`
        : null;
      this.logger.log(
        `Elchi qolgan qism: order=${parentOrder.id} bola=${child.id} ` +
          `elchi=${src.remainingShipmentId} dona=${movedQty}`,
      );
      return { child: childShipment, created: true, issue };
    });
  }

  /** `shipment.remainder_status_changed` hodisasi. */
  async applyRemainderEvent(
    config: Pick<ElchiConfigEntity, 'elchi_courier_user_id'>,
    payload: ElchiWebhookPayload,
  ): Promise<ElchiRemainderResult> {
    const remainingId = String(payload.remaining_shipment_id ?? '').trim();
    if (!remainingId) {
      return {
        status: 'skipped',
        message:
          "Qolgan qism hodisasi: remaining_shipment_id yo'q — e'tiborsiz",
      };
    }
    const parent = await this.findParent(payload);
    if (!parent) {
      return {
        status: 'skipped',
        message: "Qolgan qism hodisasi: asl posilka topilmadi — e'tiborsiz",
        note: `order_id=${payload.external_order_id ?? '-'} shipment_id=${
          payload.shipment_id ?? '-'
        } qolgan=${remainingId}`,
      };
    }

    const rawStatus = String(payload.status ?? '').trim();
    const status = normalizeElchiStatus(rawStatus);
    const occurredAt = parseOccurredAt(payload.occurred_at);
    const label = `Qolgan qism (Elchi #${remainingId})`;

    let child = await this.shipmentRepo.findOne({
      where: { elchi_shipment_id: remainingId },
    });
    if (!child) {
      if (status === 'merged') {
        return {
          status: 'skipped',
          message: `${label} Rizo'da ochilmagan edi — qo'shilish qayd etilmadi`,
        };
      }
      // NABIRA HIMOYASI — `nestedRemainderReason` izohiga qarang.
      const nested = await this.nestedRemainderReason(
        parent,
        payload,
        remainingId,
      );
      if (nested) {
        // Solishtiruv shu nabirani allaqachon yozgan bo'lsa — takrorlanmaydi.
        await this.flagMismatch(parent, nested, remainingId);
        // 200 — Elchi qayta urmasin; holat qo'lda hal qilinadi.
        return { status: 'success', message: `Nomuvofiqlik: ${nested}` };
      }
      const ensured = await this.ensureRemainder(parent, {
        remainingShipmentId: remainingId,
        items: Array.isArray(payload.remaining_items)
          ? payload.remaining_items
          : [],
        totalPrice: Math.max(0, Number(payload.total_price ?? 0) || 0),
        qrToken: payload.remaining_qr_code_token ?? null,
        status: rawStatus || 'cancelled',
        occurredAt,
      });
      if (!ensured.child) {
        return {
          status: 'skipped',
          message: `${label}: ${ensured.issue ?? "ochib bo'lmadi"}`,
        };
      }
      child = ensured.child;
      if (ensured.issue) await this.flagMismatch(parent, ensured.issue);
    }

    // Elchi yorlig'idagi QR keyin kelgan bo'lsa (bola sotuv hodisasidan
    // ochilgan) — bola buyurtma QR'i ham shunga almashtiriladi: ombor qaytgan
    // qopdagi `CANCEL-…` yorliqni skanerlaydi. Markazga qabul qilingach
    // tegilmaydi. Eskirganlik tekshiruvidan OLDIN: QR holat emas — sotuv
    // bilan birga kelgan birinchi `cancelled` eskirgan deb o'tkazilsa ham
    // yorliq yozilishi shart.
    const elchiToken = String(payload.remaining_qr_code_token ?? '').trim();
    if (elchiToken && child.qr_code_token !== elchiToken) {
      child.qr_code_token = elchiToken;
      await this.shipmentRepo.update(
        { id: child.id },
        { qr_code_token: elchiToken },
      );
      await this.orderRepo.update(
        { id: child.order_id, center_received_at: IsNull() },
        { qr_code_token: normalizeQrToken(elchiToken) },
      );
    }

    // Eskirgan hodisa — qo'llanmaydi (Elchi tartibni kafolatlamaydi).
    const lastChangedAt = Number(child.elchi_status_changed_at ?? NaN);
    if (
      occurredAt != null &&
      Number.isFinite(lastChangedAt) &&
      occurredAt < lastChangedAt
    ) {
      return {
        status: 'skipped',
        message: `${label}: eskirgan hodisa — qo'llanmadi`,
        note: `status=${rawStatus || '-'} oxirgi=${child.elchi_status ?? '-'}`,
      };
    }

    child.elchi_status = rawStatus || child.elchi_status;
    child.elchi_status_changed_at = occurredAt ?? Date.now();
    child.last_synced_at = Date.now();
    if (payload.extra_cost === null) {
      child.extra_cost_reported = null;
    } else if (
      payload.extra_cost !== undefined &&
      Number.isFinite(Number(payload.extra_cost))
    ) {
      child.extra_cost_reported = Number(payload.extra_cost).toFixed(2);
    }
    await this.shipmentRepo.save(child);

    // Soft-delete qilingan bola (`mergePartialChildrenBack`) bu yerda topilmaydi.
    const childOrder = await this.orderRepo.findOne({
      where: { id: child.order_id },
    });

    if (status === 'merged') {
      if (!childOrder) {
        return {
          status: 'success',
          message: `${label} asl posilkaga qo'shildi (Rizo'da ham birlashtirilgan)`,
          child,
        };
      }
      const parentOrder = await this.orderRepo.findOne({
        where: { id: parent.order_id },
        select: ['id', 'status'],
      });
      if (parentOrder && isElchiSaleStatus(parentOrder.status)) {
        // Asl posilkaning rollbacki hali kelmagan — u kelganda Rizo bolani
        // shu signal bo'yicha qo'shadi (`OrderService.elchiUnmergedChildren`).
        return {
          status: 'success',
          message: `${label} asl posilkaga qo'shildi — asl buyurtma rollbacki kutilmoqda`,
          child,
        };
      }
      // Signal rollbackdan KEYIN keldi: rollback bolani ajratgan — endi qo'shiladi.
      const late = await this.orderService.mergeDetachedElchiChild(
        childOrder.id,
      );
      if (late.merged) {
        return {
          status: 'success',
          message: `${label} asl posilkaga qo'shildi — Rizo'da ham asl buyurtmaga qo'shildi`,
          child,
        };
      }
      const reason =
        `Elchi qolgan qismni (Elchi #${remainingId}) asl posilkaga qo'shdi, ` +
        `Rizo'da esa bola buyurtma #${childOrder.order_number ?? childOrder.id} ` +
        `(${childOrder.status}) alohida qoldi (${late.reason}) — qo'lda tekshiring`;
      await this.flagMismatch(child, reason);
      return { status: 'success', message: `Nomuvofiqlik: ${reason}`, child };
    }

    if (!childOrder) {
      const reason =
        `Rizo'da qolgan qism (Elchi #${remainingId}) asl buyurtmaga qo'shilgan, ` +
        `Elchi esa uni «${rawStatus}» deb yubordi — qo'lda tekshiring`;
      await this.flagMismatch(child, reason);
      return { status: 'success', message: `Nomuvofiqlik: ${reason}`, child };
    }

    if (status === 'cancelled') {
      return {
        status: 'success',
        message: `${label}: bekor — qaytish kutilmoqda`,
        child,
      };
    }

    if (isElchiCancelFamily(status) || status === 'closed') {
      // `cancelled (sent)` / `returned_to_market` — posilka bizga qaytmoqda.
      if (!config.elchi_courier_user_id) {
        return {
          status: 'failed',
          message: `${label}: Elchi vakil-kuryeri biriktirilmagan`,
          child,
        };
      }
      const res = await this.orderService.markReturnedByElchi(
        childOrder.id,
        config.elchi_courier_user_id,
      );
      if (res.kind === 'mismatch') {
        await this.flagMismatch(child, res.reason);
        return {
          status: 'success',
          message: `Nomuvofiqlik: ${res.reason}`,
          child,
        };
      }
      return {
        status: 'success',
        message:
          res.kind === 'applied'
            ? `${label}: qaytish yo'lida — markazga qabul kutilmoqda`
            : `${label}: ${res.reason}`,
        child,
      };
    }

    // `waiting` / `sold` / ... — Elchi qolgan qismni qayta ochib alohida
    // sotmoqda (QO'SHIMCHA sotuv). Pul harakati avtomatik qo'llanmaydi.
    const reason =
      `Elchi qolgan qismni (Elchi #${remainingId}) «${rawStatus}» qildi — ` +
      `bu qo'shimcha sotuv/qayta ochish, Rizo avtomatik qo'llamaydi, qo'lda tekshiring`;
    await this.flagMismatch(child, reason);
    return { status: 'success', message: `Nomuvofiqlik: ${reason}`, child };
  }

  /**
   * ⚠️ NABIRA HIMOYASI — Rizo'da hali yo'q qolgan qism ASL posilkaning
   * to'g'ridan-to'g'ri bolasimi?
   *
   * Elchi qolgan qismning o'zini qisman sotsa, undan yana qolgan qism
   * (nabira) ajraladi. Uning hodisasida `external_order_id` ASL buyurtmaniki
   * bo'ladi, `ensureRemainder` esa mahsulotni ASL buyurtmadan ayiradi —
   * nabira ochilsa asl buyurtmaning SOTILGAN mahsuloti noto'g'ri kamayardi.
   * Qolgan qismning qayta sotuvi Rizo'da baribir qo'lda hal qilinadi, shuning
   * uchun nabira ham ochilmaydi: sabab (nomuvofiqlik) qaytadi.
   *
   * 1. Elchi `parent_shipment_id` bersa — shu hal qiladi.
   * 2. Bermasa (eski Elchi):
   *    - hodisadagi `shipment_id` asl posilkaniki emas;
   *    - asl buyurtmaning TIRIK (qo'shilmagan, ajratilmagan) bolasi allaqachon
   *      bor — bitta sotuvdan bitta to'g'ridan-to'g'ri bola chiqadi, yangi
   *      sotuv esa rollbackdan keyin bo'ladi (rollback bolalarni qo'shadi yoki
   *      ajratadi);
   *    - asl buyurtmaning biror qolgan qismi Elchi'da qayta ochilgan/sotilgan.
   *    Shulardan biri bo'lsa — ochilmaydi (ehtiyot: qo'lda tekshiriladi).
   */
  private async nestedRemainderReason(
    parent: ElchiShipmentEntity,
    payload: ElchiWebhookPayload,
    remainingId: string,
  ): Promise<string | null> {
    const rootId = String(parent.elchi_shipment_id ?? '').trim();
    const head = `Elchi qolgan qismi (Elchi #${remainingId}) `;
    const tail =
      ` — Rizo uni asl buyurtmadan ochmadi (asl buyurtmaning sotilgan ` +
      `mahsuloti noto'g'ri kamaymasin), qo'lda tekshiring`;

    const declared = String(payload.parent_shipment_id ?? '').trim();
    if (declared) {
      if (!rootId || declared === rootId) return null;
      return `${head}asl posilkadan emas, Elchi #${declared} qolgan qismidan ajralgan${tail}`;
    }

    const eventShipment = String(payload.shipment_id ?? '').trim();
    if (eventShipment && rootId && eventShipment !== rootId) {
      return `${head}boshqa posilkaga (Elchi #${eventShipment}) tegishli${tail}`;
    }

    const siblings = await this.shipmentRepo.find({
      where: { remainder_of_shipment_id: parent.id },
      select: ['id', 'order_id', 'elchi_shipment_id', 'elchi_status'],
    });
    if (!siblings.length) return null;

    const reopened = siblings.find((s) => !remainderAtRest(s.elchi_status));
    if (reopened) {
      return (
        `${head}qaysi posilkadan ajralgani noma'lum: asl buyurtmaning ` +
        `boshqa qolgan qismi (Elchi #${reopened.elchi_shipment_id}) Elchi'da ` +
        `«${reopened.elchi_status}» holatida${tail}`
      );
    }

    // Soft-delete qilingan (qo'shilgan) bolalar `find` da chiqmaydi.
    const live = await this.orderRepo.find({
      where: {
        id: In(siblings.map((s) => s.order_id)),
        partial_detached_at: IsNull(),
      },
      select: ['id', 'order_number'],
    });
    if (live.length) {
      const known = siblings.find((s) => s.order_id === live[0].id);
      return (
        `${head}qaysi posilkadan ajralgani noma'lum: shu sotuvning qolgan ` +
        `qismi (Elchi #${known?.elchi_shipment_id ?? '-'}, Rizo ` +
        `#${live[0].order_number ?? live[0].id}) allaqachon bor${tail}`
      );
    }
    return null;
  }

  private async findParent(
    payload: ElchiWebhookPayload,
  ): Promise<ElchiShipmentEntity | null> {
    const orderId = String(payload.external_order_id ?? '').trim();
    const remoteId =
      payload.shipment_id != null ? String(payload.shipment_id).trim() : '';
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        orderId,
      );
    let parent = isUuid
      ? await this.shipmentRepo.findOne({ where: { order_id: orderId } })
      : null;
    if (!parent && remoteId) {
      parent = await this.shipmentRepo.findOne({
        where: { elchi_shipment_id: remoteId },
      });
    }
    return parent;
  }

  /**
   * `aboutElchiId` — sabab shu Elchi posilkasi haqida bo'lsa: matnda u
   * allaqachon tilga olingan bo'lsa (boshqa yo'l, masalan solishtiruv,
   * yozgan) qayta yozilmaydi.
   */
  private async flagMismatch(
    shipment: ElchiShipmentEntity,
    reason: string,
    aboutElchiId?: string,
  ): Promise<void> {
    const prev = String(shipment.mismatch_reason ?? '').trim();
    if (prev.includes(reason)) return;
    if (aboutElchiId && mentionsElchiShipment(prev, aboutElchiId)) return;
    shipment.mismatch_at = Date.now();
    shipment.mismatch_reason = prev ? `${prev} | ${reason}` : reason;
    await this.shipmentRepo.update(
      { id: shipment.id },
      {
        mismatch_at: shipment.mismatch_at,
        mismatch_reason: shipment.mismatch_reason,
      },
    );
    this.logger.warn(`ELCHI qolgan qism nomuvofiqlik: ${reason}`);
  }
}

/**
 * Qolgan qism «tinch» holatdami: bekor / qaytishda / qaytgan / qo'shilgan
 * (yoki holati hali noma'lum). Boshqa har qanday holat — Elchi uni qayta
 * ochgan yoki sotgan.
 */
function remainderAtRest(status?: string | null): boolean {
  const s = normalizeElchiStatus(String(status ?? ''));
  return !s || isElchiCancelFamily(s) || s === 'closed' || s === 'merged';
}

function parseOccurredAt(raw?: string | null): number | null {
  if (!raw) return null;
  const t = Date.parse(String(raw));
  return Number.isFinite(t) ? t : null;
}
