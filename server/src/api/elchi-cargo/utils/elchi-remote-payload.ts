import {
  ElchiRemainderSnapshot,
  ElchiShipmentStatusResponse,
} from '../dto/elchi-api.dto';
import { ElchiWebhookPayload } from '../dto/elchi-webhook.dto';

/**
 * `ElchiRemainderService.ELCHI_REMAINDER_EVENT` bilan bir xil. Bu yerda
 * alohida — util xizmat faylini (va uning DI zanjirini) import qilmasin.
 */
const ELCHI_REMAINDER_EVENT = 'shipment.remainder_status_changed';

/**
 * Solishtiruv vaqtni RIZO soati bilan yozadi, webhook esa ELCHI soati bilan
 * keladi. Rizo soati bir necha soniya oldinda bo'lsa, so'rovdan KEYIN bo'lgan
 * haqiqiy o'zgarish webhooki «eskirgan» deb tashlanardi — qolgan qism
 * `cancelled` dan chiqqach asl posilka so'rovi to'xtaydi va uni hech kim
 * tuzatmasdi. Zaxira shu farqni yopadi; teskari xavf (so'rovdan oldingi
 * 10 soniyadagi eski webhook kechikib kelsa qo'llanishi) keyingi
 * solishtiruvda tuzaladi.
 */
export const ELCHI_RECONCILE_CLOCK_MARGIN_MS = 10_000;

/**
 * Elchi'dan `GET` bilan olingan joriy holatni `applyStatusUpdate` qabul
 * qiladigan payload shakliga o'giradi.
 *
 * Solishtiruv (reconcile) va webhookdagi «rollback + qayta sotuv» yo'li
 * AYNI o'girishdan foydalanadi — ikki yo'l ajralib ketmasligi uchun.
 */
export function elchiPayloadFromRemote(
  shipment: { order_id: string; elchi_shipment_id?: string | null },
  remote: ElchiShipmentStatusResponse,
): ElchiWebhookPayload {
  return {
    event: 'shipment.status_changed',
    external_order_id: shipment.order_id,
    shipment_id: shipment.elchi_shipment_id ?? undefined,
    status: String(remote?.status ?? '').trim(),
    /**
     * `cod_collected` — Elchi marketga ALLAQACHON TO'LAB BERGAN qismi
     * (`paid_amount`). Oddiy sotuvda 0 bo'ladi; hisob-kitob (settlement)
     * uchun qayd etiladi.
     *
     * ⚠️ U "kuryer mijozdan yiqqan pul" EMAS. Pul solishtiruvi shu maydonga
     * tayanmaydi (`ElchiReconcileService.verifyMoney`).
     */
    cod_collected: Number.isFinite(Number(remote?.cod_collected))
      ? Number(remote?.cod_collected)
      : undefined,
    /**
     * HAQIQIY PUL MAYDONLARI (audit M2) — WEBHOOK BILAN AYNI.
     *
     * Rizo hamkorida `webhook_url` bo'sh bo'lsa status ma'lumoti FAQAT
     * solishtiruv orqali keladi — maydonlar bu yerda ham uzatilmasa
     * hisob-kitob paneli abadiy bo'sh qolardi.
     *
     * `null` SAQLANADI, `undefined` ga aylantirilmaydi: 0 va `null`
     * boshqa ma'noda (0 = naqd yig'ilmadi, null = hali hisoblanmagan).
     */
    collected_from_customer:
      remote?.collected_from_customer === null
        ? null
        : Number.isFinite(Number(remote?.collected_from_customer))
          ? Number(remote?.collected_from_customer)
          : undefined,
    elchi_fee:
      remote?.elchi_fee === null
        ? null
        : Number.isFinite(Number(remote?.elchi_fee))
          ? Number(remote?.elchi_fee)
          : undefined,
    // Elchi yakuniy narxni o'zgartirgan bo'lsa, sotishdan OLDIN bizda ham
    // qo'llanadi — aks holda kassaga eski narx bo'yicha xato summa tushardi.
    total_price: Number.isFinite(Number(remote?.total_price))
      ? Number(remote?.total_price)
      : undefined,
    extra_cost: Number.isFinite(Number(remote?.extra_cost))
      ? Number(remote?.extra_cost)
      : undefined,
    ...partialSaleFromRemote(remote),
  };
}

/**
 * QISMAN SOTUV (Elchi #918) — `GET` javobidagi qisman sotuv maydonlari
 * webhook sotuv hodisasidagi shaklda uzatiladi: `applyStatusUpdate` sotuvni
 * webhook bilan AYNI yo'l bilan qo'llaydi (qolgan qism bolasi, asl summa,
 * «narx pasaydi» nomuvofiqligi YO'Q).
 *
 * `remaining_items` / `remaining_total_price` javobda BARCHA qolgan qismlar
 * bo'yicha keladi. Bola `remaining_shipment_id` bo'yicha ochiladi, shuning
 * uchun `remainders[]` da shu id topilsa — AYNAN uning mahsulotlari, summasi
 * va yorlig'i olinadi (aks holda bir nechta qolgan qismning mahsulotlari
 * bitta bolaga yozilardi). Topilmasa — yuqori darajadagi qiymatlar.
 */
function partialSaleFromRemote(
  remote: ElchiShipmentStatusResponse,
): Partial<ElchiWebhookPayload> {
  if (remote?.partial_sale !== true) return {};
  const remainingId = String(remote.remaining_shipment_id ?? '').trim();
  const own = remainingId
    ? (remote.remainders ?? []).find(
        (r) => String(r?.remaining_shipment_id ?? '').trim() === remainingId,
      )
    : undefined;
  return {
    partial_sale: true,
    original_total_price: finiteOrNull(remote.original_total_price),
    sold_items: Array.isArray(remote.sold_items) ? remote.sold_items : [],
    remaining_shipment_id: remainingId || null,
    remaining_items: Array.isArray(own?.remaining_items)
      ? own.remaining_items
      : Array.isArray(remote.remaining_items)
        ? remote.remaining_items
        : [],
    remaining_total_price:
      own && finiteOrNull(own.total_price) !== null
        ? finiteOrNull(own.total_price)
        : finiteOrNull(remote.remaining_total_price),
    remaining_qr_code_token: own?.remaining_qr_code_token ?? null,
  };
}

/**
 * `remainders[]` elementini `shipment.remainder_status_changed` hodisasiga
 * o'giradi — webhook bilan AYNI yo'l (`ElchiRemainderService`) qo'llaydi.
 *
 * `occurred_at` — Elchi'dan holat OLINGAN payt (soat farqi zaxirasi
 * ayirilgan, `ELCHI_RECONCILE_CLOCK_MARGIN_MS`): undan keyin kelgan webhook
 * qo'llanadi, ancha oldingisi (eskirgan) e'tiborsiz.
 */
export function elchiRemainderPayloadFromRemote(
  shipment: { order_id: string; elchi_shipment_id?: string | null },
  remainder: ElchiRemainderSnapshot,
  fetchedAt: number,
): ElchiWebhookPayload {
  return {
    event: ELCHI_REMAINDER_EVENT,
    external_order_id: shipment.order_id,
    shipment_id: shipment.elchi_shipment_id ?? undefined,
    status: String(remainder?.status ?? '').trim(),
    remaining_shipment_id: String(remainder.remaining_shipment_id).trim(),
    total_price: finiteOrNull(remainder.total_price) ?? undefined,
    // `null` — «xarajat yo'q» (bola qatoridagi summa tozalanadi); kelmasa
    // tegilmaydi.
    extra_cost:
      remainder.extra_cost === undefined
        ? undefined
        : finiteOrNull(remainder.extra_cost),
    remaining_items: Array.isArray(remainder.remaining_items)
      ? remainder.remaining_items
      : [],
    remaining_qr_code_token: remainder.remaining_qr_code_token ?? null,
    ...(remainder.parent_shipment_id != null &&
    String(remainder.parent_shipment_id).trim()
      ? { parent_shipment_id: String(remainder.parent_shipment_id).trim() }
      : {}),
    occurred_at: new Date(
      fetchedAt - ELCHI_RECONCILE_CLOCK_MARGIN_MS,
    ).toISOString(),
  };
}

function finiteOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
