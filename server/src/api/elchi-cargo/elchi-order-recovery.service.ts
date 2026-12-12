import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, QueryRunner, Repository } from 'typeorm';
import { ElchiConfigEntity } from 'src/core/entity/elchi-config.entity';
import { ElchiShipmentEntity } from 'src/core/entity/elchi-shipment.entity';
import { OrderEntity } from 'src/core/entity/order.entity';
import { Order_status } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { OrderService } from '../order/order.service';
import { ElchiShipmentService } from './elchi-shipment.service';
import {
  isElchiCancelFamily,
  normalizeElchiStatus,
} from './utils/elchi-status.mapper';
import { isElchiControlled } from './utils/elchi-order-edit';

/** Elchi'da yopilgan posilka — bekor / qaytish oilasi yoki `closed`. */
function isClosedInElchi(status: string | null): boolean {
  return !!status && (isElchiCancelFamily(status) || status === 'closed');
}

/**
 * ELCHI'GA TOPSHIRILMAGAN BUYURTMANI RIZO'DA YOPISH (staging 2-topilma,
 * 2026-12-11).
 *
 * «Elchi'da bekor qilish» `new` posilkada boshqaruvni Rizo'ga qaytaradi —
 * posilka Elchi'ga hali topshirilmagan. Lekin buyurtma Elchi virtual
 * vakil-kuryerining pochtasida «Yo'lda» qoladi: uni faqat kuryer roli bekor
 * qila olardi, admin panelida esa bekor qilish yoki omborga qaytarish amali
 * yo'q edi. Elchi umuman yaratmagan posilka (`last_error`) va «Boshqaruvni
 * qaytarib olish»dan keyin ham xuddi shu holat.
 *
 * Ikki amal (admin / superadmin):
 *  - **Omborga qaytarish** — buyurtma viloyatning yangi pochtasiga
 *    «Qabul qilingan» bo'lib qaytadi (tuzatib qayta jo'natish uchun);
 *  - **Bekor qilish** — mijoz voz kechdi: bekor, posilka omborda skaner
 *    bilan qabul qilinib marketga qaytadi.
 *
 * Xavfsizlik: Elchi'da posilka bo'lsa uning holati GET bilan o'qiladi va
 * faqat yopilgan (bekor / qaytgan) bo'lsa ruxsat — aks holda buyurtma ikki
 * tizimda bir vaqtda faol bo'lib qolardi. Amal jo'natish bilan parallel
 * ketmaydi (`runExclusive`).
 */
@Injectable()
export class ElchiOrderRecoveryService {
  constructor(
    @InjectRepository(ElchiConfigEntity)
    private readonly configRepo: Repository<ElchiConfigEntity>,
    @InjectRepository(ElchiShipmentEntity)
    private readonly shipmentRepo: Repository<ElchiShipmentEntity>,
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    private readonly shipmentService: ElchiShipmentService,
    private readonly orderService: OrderService,
  ) {}

  /**
   * Buyurtmani Rizo'da yopish mumkinmi — Elchi tomonidan. Rizo holati
   * (`control_owner`, status, vakil-kuryer pochtasi) `OrderService` da qulf
   * ostida yana tekshiriladi; bu yerda aniq xabar uchun oldindan.
   */
  async assertClosableInRizo(orderId: string): Promise<{
    elchiCourierUserId: string;
    shipment: ElchiShipmentEntity | null;
    elchiStatus: string | null;
    /** Buyurtma hozir turgan (Elchi kuryeriga jo'natilgan) pochta. */
    postId: string | null;
  }> {
    const config = await this.configRepo.findOne({
      where: {},
      order: { created_at: 'ASC' },
    });
    const elchiCourierUserId = config?.elchi_courier_user_id ?? null;
    if (!elchiCourierUserId) {
      throw new BadRequestException('Elchi vakil-kuryeri biriktirilmagan');
    }

    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      relations: ['post'],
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
        `Buyurtma holati «${order.status}» — bu amal faqat Elchi kuryeridagi ` +
          "yo'ldagi buyurtma uchun",
      );
    }
    if (order.post?.courier_id !== elchiCourierUserId) {
      throw new BadRequestException(
        "Buyurtma Elchi kuryeri pochtasida emas — bu amal faqat Elchi'ga " +
          'topshirilmagan buyurtma uchun',
      );
    }

    const shipment = await this.shipmentRepo.findOne({
      where: { order_id: orderId },
    });
    let elchiStatus: string | null = null;
    if (shipment?.elchi_shipment_id) {
      // Bizdagi nusxa eskirgan bo'lishi mumkin — Elchi'ning o'zidan o'qiymiz.
      const live = await this.shipmentService.readElchiStatus(
        shipment.elchi_shipment_id,
      );
      elchiStatus =
        live ?? (normalizeElchiStatus(String(shipment.elchi_status ?? '')) || null);
      if (!isClosedInElchi(elchiStatus)) {
        throw new ConflictException(
          `Elchi'da posilka №${shipment.elchi_shipment_id} hali faol (holat ` +
            `«${elchiStatus ?? "noma'lum"}») — avval uni Elchi'da bekor ` +
            "qiling, aks holda buyurtma ikki tizimda bir vaqtda faol bo'ladi",
        );
      }
    }
    return {
      elchiCourierUserId,
      shipment,
      elchiStatus,
      postId: order.post_id ?? null,
    };
  }

  /**
   * Elchi'da posilka YARATILMAGAN bo'lsa uning qatori o'chiriladi (Rizo
   * commit'i bilan birga): Elchi'da hech narsa yo'q, qator esa «Xato»
   * ro'yxatida abadiy osilib qolardi. Bekor qilingan Elchi posilkasining
   * qatori QOLADI — qayta jo'natishda darvoza uni ko'rishi kerak (Elchi
   * eski posilkani qaytaradi).
   */
  private dropUnsentShipmentRow(
    shipment: ElchiShipmentEntity | null,
  ): ((queryRunner: QueryRunner) => Promise<void>) | undefined {
    if (!shipment || shipment.elchi_shipment_id) return undefined;
    return async (queryRunner: QueryRunner) => {
      await queryRunner.manager.delete(ElchiShipmentEntity, {
        id: shipment.id,
        elchi_shipment_id: IsNull(),
      });
    };
  }

  /** Omborga qaytarish — buyurtma «Qabul qilingan», yangi pochtada. */
  async returnToWarehouse(orderId: string, actor: JwtPayload) {
    return this.shipmentService.runExclusive(orderId, async () => {
      const { elchiCourierUserId, shipment, postId } =
        await this.assertClosableInRizo(orderId);
      const res = await this.orderService.returnElchiUndeliveredToWarehouse(
        orderId,
        elchiCourierUserId,
        actor,
        { inTransaction: this.dropUnsentShipmentRow(shipment) },
      );
      // Buyurtma qopdan chiqdi — Elchi'dagi qop hajmi kamayadi.
      this.shipmentService.scheduleBatchResync(postId);
      return res;
    });
  }

  /** Bekor qilish — omborda, skanerdan keyin marketga qaytadi. */
  async cancel(orderId: string, actor: JwtPayload) {
    return this.shipmentService.runExclusive(orderId, async () => {
      const { elchiCourierUserId, shipment, postId } =
        await this.assertClosableInRizo(orderId);
      const res = await this.orderService.cancelElchiUndelivered(
        orderId,
        elchiCourierUserId,
        actor,
        { inTransaction: this.dropUnsentShipmentRow(shipment) },
      );
      // Buyurtma qopdan chiqdi — Elchi'dagi qop hajmi kamayadi.
      this.shipmentService.scheduleBatchResync(postId);
      return res;
    });
  }
}
