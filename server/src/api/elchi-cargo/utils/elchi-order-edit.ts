import { Order_status } from 'src/common/enums';

/**
 * ELCHI'GA JO'NATILGAN BUYURTMANI TAHRIRLASH QOIDALARI (staging E2E B7 va
 * 1-topilma, 2026-12-11).
 *
 * Elchi posilka yaratilganda buyurtmaning nusxasini o'zida saqlaydi:
 * mijoz ismi va telefoni, manzil, tuman, yetkazish turi, narx (COD),
 * mahsulotlar va izoh (`elchi-shipment.service.ts`, `createShipment`
 * chaqirig'i). Rizo'dagi keyingi o'zgarish Elchi'ga BORMAYDI: Elchi kuryeri
 * eski telefonga qo'ng'iroq qilib, eski narxni yig'adi. Ilgari tahrirlash
 * bloklanmasdi va operator «saqlandi» deb o'ylardi (B7).
 *
 * Ikki holat:
 *  - `control_owner = 'elchi'` — posilka Elchi'da bor: Elchi saqlagan
 *    maydonlarni tahrirlash RAD etiladi, sababi aytiladi.
 *  - Posilka Elchi'da hali YARATILMAGAN (Elchi rad etgan — `last_error`):
 *    buyurtma «Yo'lda», lekin Elchi uni ko'rmaydi. Mijoz ma'lumoti va
 *    manzilni tuzatib qayta jo'natish mumkin bo'lishi kerak (1-topilma).
 */

/** Elchi'ga yuboriladigan buyurtma maydonlari va ularning o'qiladigan nomi. */
export const ELCHI_HELD_ORDER_FIELDS: Record<string, string> = {
  client_name: 'mijoz ismi',
  client_phone_number: 'mijoz telefoni',
  address: 'manzil',
  district_id: 'tuman',
  where_deliver: 'yetkazish turi',
  total_price: 'narx',
  order_item_info: 'mahsulotlar',
  comment: 'izoh',
};

/**
 * Buyurtmaning O'ZIDA turgan maydonlar — qiymati o'zgarmagan bo'lsa (UI
 * formani to'liq yuborganda) tahrir deb sanalmaydi. Mijoz ismi/telefoni
 * va mahsulotlar boshqa jadvalda: ular uchun maydon kelgani yetarli.
 */
const ORDER_SCALAR_FIELDS = new Set([
  'address',
  'district_id',
  'where_deliver',
  'total_price',
  'comment',
]);

export interface ElchiEditableOrder {
  control_owner?: string | null;
  status?: Order_status | string | null;
  post_id?: string | null;
}

/** Buyurtma Elchi boshqaruvidami (posilka Elchi'da yaratilgan). */
export function isElchiControlled(
  order: { control_owner?: string | null } | null | undefined,
): boolean {
  return String(order?.control_owner ?? '').trim() === 'elchi';
}

const sameValue = (a: unknown, b: unknown): boolean => {
  if (a == null && b == null) return true;
  if (typeof a === 'number' || typeof b === 'number') {
    return Number(a) === Number(b);
  }
  return String(a ?? '').trim() === String(b ?? '').trim();
};

/**
 * DTO'da Elchi saqlagan maydonlardan qaysilari HAQIQATAN o'zgaryapti —
 * o'qiladigan nomlar ro'yxati (bo'sh — o'zgarish yo'q yoki faqat Rizo'ning
 * ichki maydonlari, masalan tariflar).
 */
export function elchiHeldFieldsTouched(
  order: Record<string, unknown>,
  dto: Record<string, unknown> | null | undefined,
): string[] {
  if (!dto) return [];
  const touched: string[] = [];
  for (const [field, label] of Object.entries(ELCHI_HELD_ORDER_FIELDS)) {
    const next = dto[field];
    if (next === undefined || next === null) continue;
    if (ORDER_SCALAR_FIELDS.has(field)) {
      if (sameValue(next, order[field])) continue;
    } else if (Array.isArray(next) ? next.length === 0 : next === '') {
      continue;
    }
    touched.push(label);
  }
  return touched;
}

/** Elchi boshqaruvidagi buyurtmani tahrirlash rad etilganda — sabab. */
export function elchiEditLockedMessage(
  orderNumber: number | string | null | undefined,
  fields: string[],
): string {
  const label = orderNumber != null ? `#${orderNumber}` : '';
  const what = fields.length ? fields.join(', ') : "buyurtma ma'lumoti";
  return (
    `Buyurtma ${label} Elchi'ga topshirilgan — ${what} Elchi'da saqlangan ` +
    `va bu yerdagi o'zgarish Elchi'ga bormaydi. O'zgartirish kerak bo'lsa ` +
    `Elchi operatori bilan bog'laning yoki buyurtmani avval Elchi'da ` +
    `bekor qiling.`
  ).replace(/\s+/g, ' ');
}

export interface ElchiShipmentLike {
  post_id?: string | null;
  elchi_shipment_id?: string | null;
  last_error?: string | null;
}

/**
 * Elchi'GA YETMAGAN buyurtma — mijoz ma'lumoti va manzilini tuzatib qayta
 * jo'natish mumkin (1-topilma).
 *
 * Shartlar: boshqaruv Rizo'da; buyurtma «Yo'lda» (Elchi vakil-kuryeri
 * pochtasida); Elchi posilka yaratmagan va sababini aytgan (`last_error`);
 * xato aynan hozirgi pochtaga tegishli (eski urinish emas).
 *
 * `last_error` siz qator — hali navbatda (yuborilmoqda): tahrir poygaga
 * olib kelardi (eski ma'lumot yetib borishi mumkin), shuning uchun ruxsat
 * yo'q.
 */
export function isElchiUndispatchedEditable(
  order: ElchiEditableOrder | null | undefined,
  shipment: ElchiShipmentLike | null | undefined,
): boolean {
  if (!order || !shipment) return false;
  if (isElchiControlled(order)) return false;
  if (order.status !== Order_status.ON_THE_ROAD) return false;
  if (String(shipment.elchi_shipment_id ?? '').trim()) return false;
  if (!String(shipment.last_error ?? '').trim()) return false;
  return (shipment.post_id ?? null) === (order.post_id ?? null);
}
