import { ElchiShipmentStatusResponse } from '../dto/elchi-api.dto';
import { ElchiWebhookPayload } from '../dto/elchi-webhook.dto';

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
  };
}
