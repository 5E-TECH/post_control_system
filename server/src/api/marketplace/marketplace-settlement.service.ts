import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { pgReturningNumber } from 'src/common/database/pg-returning.util';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { JwtPayload } from 'src/common/utils/types/user.type';
import {
  Cashbox_type,
  Operation_type,
  PaymentMethod,
  Source_type,
} from 'src/common/enums';
import { CashboxCardEntity } from 'src/core/entity/cashbox-card.entity';
import { CashEntity } from 'src/core/entity/cash-box.entity';
import { applyCashboxDelta } from 'src/common/database/cashbox-delta.util';
import { MarketplaceIntegrationEntity } from 'src/core/entity/marketplace-integration.entity';
import { MarketplaceSettlementEntity } from 'src/core/entity/marketplace-settlement.entity';
import { MarketplaceLedgerService } from './marketplace-ledger.service';
import { MarketplaceOutboxService } from './marketplace-outbox.service';
import {
  MarketplaceAggregateType,
  MarketplaceEventType,
  MarketplaceLedgerEntryType,
  MarketplaceSettlementMethod,
} from './marketplace.enums';
import { buildEventEnvelope } from './utils/marketplace-event.util';
import { MarketplaceOutboxEntity } from 'src/core/entity/marketplace-outbox.entity';

export interface SettlementInput {
  amount: number;
  method: MarketplaceSettlementMethod;
  reference?: string | null;
  note?: string | null;
}

/**
 * MARKETPLACE'GA TO'LOV (hisob-kitob) — pul halqasini YOPADI.
 *
 * ⚠️ NEGA MAVJUD `paymentsToMarket` YARAMAYDI. U to'lovni market bo'yicha
 * ENG ESKI buyurtmalardan boshlab FIFO tarqatadi va ularni `SOLD → PAID`
 * qiladi. 40 sotuvchili marketda bu degani: **A sotuvchi uchun berilgan pul
 * C, D va E sotuvchilarining buyurtmalarini «to'langan» qilib qo'yadi**.
 * Marketplace bizning `PAID` bayrog'imizga qarab to'lasa — noto'g'ri
 * odamga to'laydi. Shu bois u yo'l marketplace marketi uchun bloklangan.
 *
 * ⚠️ `settlement.paid` — marketplace uchun sotuvchiga to'lash signali
 * BERADIGAN YAGONA hodisa. Buyurtma statusi (`PAID`) EMAS: PCS'da market
 * balansi manfiy bo'lsa sotuv avtomatik eski qarzni yopadi va status `PAID`
 * bo'ladi — hech qanday pul harakat qilmagan holda.
 */
@Injectable()
export class MarketplaceSettlementService {
  private readonly logger = new Logger(MarketplaceSettlementService.name);

  constructor(
    @InjectRepository(MarketplaceIntegrationEntity)
    private readonly integrationRepo: Repository<MarketplaceIntegrationEntity>,
    @InjectRepository(MarketplaceSettlementEntity)
    private readonly settlementRepo: Repository<MarketplaceSettlementEntity>,
    private readonly dataSource: DataSource,
    private readonly ledger: MarketplaceLedgerService,
    private readonly outbox: MarketplaceOutboxService,
  ) {}

  /**
   * To'lovni amalga oshiradi.
   *
   * Bitta tranzaksiyada: asosiy kassadan chiqim → marketplace market
   * kassasidan chiqim → daftar yozuvi → `settlement.paid` hodisasi.
   */
  /**
   * Asosiy kassaning naqd yoki karta qismidan to'lov summasini ayiradi.
   *
   * Naqd → `balance_cash`. Karta / bank o'tkazmasi → asosiy (default)
   * virtual karta va `balance_card` BIRGA (invariant:
   * `SUM(karta.balance) == balance_card`, xuddi `CashBoxService.applyCardDelta`
   * dagi kabi). Ikkalasida ham yetarli pul bo'lmasa to'lov rad etiladi.
   * Asosiy kassa qatori chaqiruvchida allaqachon qulflangan bo'lishi SHART.
   */
  private async debitMainCashboxSplit(
    manager: EntityManager,
    mainCashbox: CashEntity,
    method: MarketplaceSettlementMethod,
    amount: number,
  ): Promise<{
    paymentMethod: PaymentMethod;
    cardId: string | null;
    balanceCashAfter: number;
    balanceCardAfter: number;
  }> {
    const fmt = (n: number) => Number(n || 0).toLocaleString('uz-UZ');
    if (method === MarketplaceSettlementMethod.CASH) {
      const available = Number(mainCashbox.balance_cash) || 0;
      if (available < amount) {
        throw new BadRequestException(
          `Naqd kassada yetarli mablag' yo'q! Mavjud: ${fmt(available)} so'm, So'ralgan: ${fmt(amount)} so'm`,
        );
      }
      mainCashbox.balance_cash = available - amount;
      await manager.query(
        `UPDATE "cash_box" SET "balance_cash" = "balance_cash" - $1 WHERE "id" = $2`,
        [amount, mainCashbox.id],
      );
      return {
        paymentMethod: PaymentMethod.CASH,
        cardId: null,
        balanceCashAfter: mainCashbox.balance_cash,
        balanceCardAfter: Number(mainCashbox.balance_card) || 0,
      };
    }

    const card = await manager.findOne(CashboxCardEntity, {
      where: { cashbox_id: mainCashbox.id, is_default: true },
      lock: { mode: 'pessimistic_write' },
    });
    if (!card) {
      throw new BadRequestException(
        "Asosiy karta topilmadi — karta orqali to'lab bo'lmaydi",
      );
    }
    if ((Number(card.balance) || 0) < amount) {
      throw new BadRequestException(
        `"${card.name}" kartasida yetarli mablag' yo'q! Mavjud: ${fmt(card.balance)} so'm, So'ralgan: ${fmt(amount)} so'm`,
      );
    }
    card.balance = Number(card.balance) - amount;
    await manager.save(card);
    mainCashbox.balance_card = (Number(mainCashbox.balance_card) || 0) - amount;
    await manager.query(
      `UPDATE "cash_box" SET "balance_card" = "balance_card" - $1 WHERE "id" = $2`,
      [amount, mainCashbox.id],
    );
    return {
      paymentMethod: PaymentMethod.CLICK,
      cardId: card.id,
      balanceCashAfter: Number(mainCashbox.balance_cash) || 0,
      balanceCardAfter: mainCashbox.balance_card,
    };
  }

  async pay(slug: string, input: SettlementInput, user: JwtPayload) {
    const integration = await this.integrationRepo.findOne({ where: { slug } });
    if (!integration) {
      throw new NotFoundException(`Marketplace ulanishi topilmadi: ${slug}`);
    }

    const amount = Math.trunc(Number(input.amount) || 0);
    if (amount <= 0) {
      throw new BadRequestException("To'lov summasi musbat bo'lishi shart");
    }

    /**
     * ⚠️ TAQSIMOT YO'Q — YAXLIT TO'LOV.
     *
     * Qaror (2026-09-17): marketplace bizdan pulni OLADI va o'z
     * sotuvchilariga O'ZI tarqatadi. Kim qancha ishlab topgani ularga
     * har posilka hodisasidagi `seller_id` orqali allaqachon ma'lum.
     *
     * Avval bu yerda har to'lovda sotuvchilar bo'yicha taqsimot
     * MAJBURIY edi — admin uchun bekorga ish va xato manbai, ularga
     * esa hech qanday foyda bermasdi (ular baribir o'zi tarqatadi).
     *
     * Bizda YAGONA son qoladi: market kassasi balansi = «ularga qancha
     * qarzdormiz». Daftar invarianti (`SUM(daftar) == kassa`) shu
     * yagona sonni himoya qiladi.
     */

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const mainCashbox = await qr.manager.findOne(CashEntity, {
        where: { cashbox_type: Cashbox_type.MAIN },
        // ⚠️ Qator qulfi — boshqa kassa amallari bilan parallel ishlaganda
        // summa yo'qolmasin (audit money-1).
        lock: { mode: 'pessimistic_write' },
      });
      if (!mainCashbox) throw new NotFoundException('Asosiy kassa topilmadi');

      const marketCashbox = await qr.manager.findOne(CashEntity, {
        where: {
          user_id: integration.market_id,
          cashbox_type: Cashbox_type.FOR_MARKET,
        },
      });
      if (!marketCashbox) {
        throw new NotFoundException('Marketplace marketi kassasi topilmadi');
      }

      const comment =
        input.note ??
        `«${integration.name}» marketplace bilan hisob-kitob` +
          (input.reference ? ` (${input.reference})` : '');

      // ── 1. Asosiy kassadan chiqim ──
      // ⚠️ Avval faqat umumiy `balance` kamayardi, `balance_cash` /
      // `balance_card` esa o'zgarmasdi (audit money-4): ekranda naqd yoki
      // karta puli haqiqatdagidan ko'p ko'rinar, tizim aslida yo'q naqdni
      // chiqim qilishga ruxsat berar, smena hisobotida esa sababsiz
      // «konvertatsiya» farqi chiqardi. Yetarli pul borligi ham
      // tekshirilmasdi. Endi to'lov usuliga qarab tegishli qoldiq kamayadi.
      const split = await this.debitMainCashboxSplit(
        qr.manager,
        mainCashbox,
        input.method,
        amount,
      );
      const mainWrite = await applyCashboxDelta(qr.manager, {
        cashbox: mainCashbox,
        delta: -amount,
        operation: Operation_type.EXPENSE,
        source_type: Source_type.MARKET_PAYMENT,
        amount,
        source_user_id: integration.market_id,
        comment,
        created_by: user.id,
        payment_method: split.paymentMethod,
      });
      await qr.manager.query(
        `UPDATE "cashbox_history"
            SET "card_id" = $1, "balance_after_cash" = $2, "balance_after_card" = $3
          WHERE "id" = $4`,
        [
          split.cardId,
          split.balanceCashAfter,
          split.balanceCardAfter,
          mainWrite.history_id,
        ],
      );

      // ── 2. Marketplace market kassasidan chiqim (qarz kamayadi) ──
      const marketWrite = await applyCashboxDelta(qr.manager, {
        cashbox: marketCashbox,
        delta: -amount,
        operation: Operation_type.EXPENSE,
        source_type: Source_type.MARKET_PAYMENT,
        amount,
        comment,
        created_by: user.id,
      });

      // ── 3. Hisob-kitob yozuvi ──
      const settlement = await qr.manager.save(
        qr.manager.create(MarketplaceSettlementEntity, {
          integration_id: integration.id,
          amount,
          method: input.method,
          // ⚠️ Taqsimot YO'Q — ular o'zi tarqatadi. Ustun jadvalda
          // qoladi (eski yozuvlar uchun), yangi to'lovda bo'sh.
          allocation: [],
          reference: input.reference ?? null,
          cashbox_history_id: marketWrite.history_id,
          created_by: user.id,
          paid_at: Date.now(),
          note: input.note ?? null,
        }),
      );

      /**
       * ── 4. Daftar: HAR SOTUVCHIGA ALOHIDA yozuv ──
       *
       * ⚠️ Avval bu yerda BITTA umumiy yozuv (`seller_id = null`) yozilardi.
       * Kassa invarianti saqlanardi, lekin HAR-SOTUVCHI hisobi buzilardi:
       * `balancesBySeller` `seller_id` bo'yicha guruhlaydi, ya'ni to'lov
       * `null` chelagiga tushib, to'langan sotuvchining qoldig'i
       * O'ZGARMASDI. Keyingi hisob-kitob taklifi unga YANA to'lashni
       * taklif qilardi — ikki marta to'lov. Uchdan-uchga sinov buni
       * ushladi: SLR-81 ga 780 000 to'langach qoldig'i hamon 780 000 edi.
       *
       * Yig'indi baribir `amount` ga teng (yuqorida tekshirilgan), shuning
       * uchun `SUM(daftar) == kassa` invarianti saqlanadi.
       *
       * ⚠️ Kassa qatoriga FAQAT OXIRGI yozuv bog'lanadi: `appendEntry`
       * idempotentligi `cashbox_history_id` bo'yicha ishlaydi — hammasini
       * bog'lasak, faqat BIRINCHISI yozilardi.
       */
      /**
       * BITTA daftar yozuvi, `seller_id` SIZ.
       *
       * ⚠️ Shu sabab sotuvchilar kesimi «qancha QARZDORMIZ» emas,
       * «qancha ISHLAB TOPGAN» degani bo'ladi — to'lov hech bir
       * sotuvchiga yozilmaydi, u umumiy qarzni kamaytiradi.
       * Panel buni aynan shunday nomlaydi, aks holda admin raqamni
       * «to'lanadigan» deb o'qib, ikki marta to'lab yuborardi.
       */
      const entry = await this.ledger.appendEntry(qr.manager, {
        integration_id: integration.id,
        entry_type: MarketplaceLedgerEntryType.SETTLEMENT,
        seller_id: null,
        amount: -amount,
        cashbox_history_id: marketWrite.history_id,
        note: comment,
      });

      // ── 5. Hodisa ──
      const eventId = randomUUID();
      // ⚠️ `pgReturningNumber` SHART — TypeORM `UPDATE ... RETURNING` uchun
      // `[rows, count]` tuple qaytaradi (batafsil: `pg-returning.util.ts`).
      const seqRaw = await qr.manager.query(
        `UPDATE "marketplace_integration"
            SET "next_ledger_seq" = "next_ledger_seq" + 1, "updated_at" = $2
          WHERE "id" = $1
          RETURNING "next_ledger_seq"`,
        [integration.id, Date.now()],
      );
      const seq = pgReturningNumber(
        seqRaw,
        'next_ledger_seq',
        `hisob-kitob seq (${integration.slug})`,
      );

      const payload = buildEventEnvelope({
        event_id: eventId,
        seq,
        event_type: MarketplaceEventType.SETTLEMENT_PAID,
        occurred_at: Date.now(),
        integration_slug: integration.slug,
        // Hisob-kitob posilkaga bog'liq emas — bo'sh identifikatorlar.
        parcel: {
          external_parcel_id: '',
          external_order_id: '',
          seller_id: null,
        },
        ledger: {
          entry_id: entry.id,
          seq: Number(entry.seq),
          balance_after: entry.balance_after,
        },
        actor: { type: 'admin' },
        note: comment,
      });
      // `parcel` bo'limi bu hodisada ma'nosiz — olib tashlaymiz.
      delete (payload as Record<string, unknown>).parcel;
      (payload as Record<string, unknown>).settlement = {
        settlement_id: settlement.id,
        amount,
        method: input.method,
        paid_at: settlement.paid_at,
        reference: input.reference ?? null,
      };

      await qr.manager.save(
        qr.manager.create(MarketplaceOutboxEntity, {
          integration_id: integration.id,
          event_id: eventId,
          event_type: MarketplaceEventType.SETTLEMENT_PAID,
          aggregate_type: MarketplaceAggregateType.SETTLEMENT,
          aggregate_id: settlement.id,
          seq,
          payload,
          attempts: 0,
          next_retry_at: Date.now(),
        }),
      );

      await qr.manager.update(
        MarketplaceIntegrationEntity,
        { id: integration.id },
        { last_settlement_at: Date.now(), updated_at: Date.now() },
      );

      await qr.commitTransaction();

      this.logger.log(
        `💸 hisob-kitob: ${amount.toLocaleString('uz-UZ')} so'm, ` +
          `balans ${entry.balance_after}`,
      );

      return {
        settlement_id: settlement.id,
        amount,
        balance_after: entry.balance_after,
      };
    } catch (e) {
      await qr.rollbackTransaction();
      throw e;
    } finally {
      await qr.release();
    }
  }

  /**
   * To'lov ekrani uchun taklif: har sotuvchining joriy qoldig'i.
   *
   * ⚠️ Faqat MUSBAT qoldiqlar taklif qilinadi — manfiy qoldiq (prepaid
   * posilkalar sabab) sotuvchining BIZGA qarzi, unga to'lash noto'g'ri.
   */
  async suggestAllocation(slug: string) {
    const integration = await this.integrationRepo.findOne({ where: { slug } });
    if (!integration) {
      throw new NotFoundException(`Marketplace ulanishi topilmadi: ${slug}`);
    }

    const invariant = await this.ledger.verifyInvariant(integration.id);

    /**
     * ⚠️ QARZ — MARKET KASSASIDAN, sotuvchilar yig'indisidan EMAS.
     *
     * To'lov endi yaxlit (taqsimotsiz) va daftarga `seller_id` SIZ
     * yoziladi. Ya'ni sotuvchilar kesimi «qancha QARZDORMIZ» emas,
     * «qancha ISHLAB TOPGAN» degani — undan qarzni hisoblab bo'lmaydi.
     *
     * Yagona haqiqat manbai — kassa balansi. Daftar invarianti aynan
     * shu sonni himoya qiladi.
     */
    const payable = Math.max(0, invariant.cashbox_balance);

    return {
      integration: { slug: integration.slug, name: integration.name },
      total_payable: payable,
      /**
       * ⚠️ SOTUVCHILAR RO'YXATI QAYTARILMAYDI.
       *
       * Qaror (2026-09-17): biz ularning sotuvchilarini BILMAYMIZ va
       * ular bizga faqat ID yuborishi mumkin. `SLR-77` degan qatorni
       * adminga ko'rsatish — foydasiz shovqin: u bu ID kimligini
       * bilmaydi va unga qarab hech qanday qaror qabul qila olmaydi.
       *
       * `seller_id` BACKENDDA qoladi va kerak joyda ishlatiladi:
       *   · har posilka hodisasida (sotuv, xarajat, rollback) —
       *     marketplace shundan kimga qancha berishni biladi;
       *   · kunlik `ledger.snapshot` da — ularning solishtiruvi uchun.
       *
       * Adminga esa YAGONA son kerak: ularga qancha qarzdormiz.
       */
      invariant,
    };
  }
}
