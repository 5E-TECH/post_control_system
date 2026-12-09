/**
 * POSILKA YORLIG'IDAGI QR QIYMATI — yagona manba.
 *
 * Bir qiymat uch joyda ishlatiladi va ular AYNAN bir xil bo'lishi shart:
 *   1. Chop etilgan yorliq (printer.service — termal chek va PDF);
 *   2. Elchi'ga `label_token` (elchi-shipment.service) — Elchi uni
 *      buyurtmaning `qr_code_token` i qilib saqlaydi va Elchi operatori
 *      posilkani bittalab skanerlaganda AYNAN shu qiymatni izlaydi;
 *   3. Bizning skanerlarimiz (`normalizeQrToken`).
 *
 * Elchi skanerlashda Rizo serveriga so'rov yubormaydi — faqat oldindan
 * olgan ma'lumot bilan ishlaydi. Shu bois yorliqdagi QR bilan Elchi'ga
 * yuborilgan token farq qilsa, posilka Elchi'da «topilmadi» bo'ladi.
 */
export function orderLabelQrValue(order: {
  qr_code_token?: string | null;
}): string {
  return String(order?.qr_code_token ?? '').trim();
}
