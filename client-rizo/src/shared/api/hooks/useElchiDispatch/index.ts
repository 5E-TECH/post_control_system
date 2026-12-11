import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../..";

/**
 * Elchi'ga jo'natish bilan bog'liq UI so'rovlari (pochta ekrani uchun).
 *
 * Ikki savolga javob beradi:
 *   1. jo'natishdan OLDIN — qaysi buyurtmalar darvozadan o'tmaydi?
 *   2. jo'natishdan KEYIN — nechtasi Elchi'ga haqiqatan yetdi?
 */

/** Bizning tizimda Elchi'ni ifodalovchi virtual kuryer belgisi. */
export const ELCHI_PROVIDER = "elchi";

export interface ElchiGateBlockedItem {
  order_id: string;
  /** Ko'rsatish uchun tayyor yorliq — `#100428` yoki UUID boshi. */
  label: string;
  district_name: string;
}

/** Mijoz ismi/telefoni Elchi talabiga mos emas (qop-3). */
export interface ElchiGateInvalidCustomer {
  order_id: string;
  label: string;
  /** Operator o'qiydigan sabab — masalan «mijoz telefoni noto'g'ri (90-123)». */
  reason: string;
}

export interface ElchiGatePreview {
  total: number;
  allowed: number;
  blocked: ElchiGateBlockedItem[];
  /** Eski server bu maydonni bermaydi — bo'lmasa bo'sh deb olinadi. */
  invalid_customers?: ElchiGateInvalidCustomer[];
  /**
   * Yorliq QR'i Elchi `label_token` formatiga mos emas (SF9) — Elchi
   * posilkani umuman yaratmaydi. Eski serverda yo'q.
   */
  invalid_labels?: ElchiGateInvalidCustomer[];
  /**
   * Elchi'da avvalgi posilkasi `new` dan boshqa holatda (masalan bekor
   * qilingan) — Elchi uni qayta yaratmaydi. Eski serverda yo'q.
   */
  previous_shipments?: ElchiGateInvalidCustomer[];
}

/**
 * Darvozadan o'tmaydigan buyurtmalar soni — tuman, mijoz ma'lumoti YOKI
 * yorliq QR'i (koordinator review SF9, SF10). Noyob buyurtmalar sanaladi:
 * bitta buyurtmada ikki muammo bo'lsa ham bir marta (server `allowed` bilan
 * bir xil hisob). Eski server yangi maydonlarni bermasa — bo'sh deb olinadi.
 */
export const elchiGateBlockedCount = (
  preview?: ElchiGatePreview | null,
): number => {
  if (!preview) return 0;
  const ids = new Set<string>();
  for (const item of [
    ...(preview.blocked ?? []),
    ...(preview.invalid_customers ?? []),
    ...(preview.invalid_labels ?? []),
    ...(preview.previous_shipments ?? []),
  ]) {
    ids.add(item.order_id);
  }
  return ids.size;
};

export interface ElchiDispatchStatus {
  total: number;
  /** Elchi'ga yetgan (posilka id'si olingan). */
  delivered: number;
  /** Xato bilan yetmagan (`last_error` bor) — qayta jo'natish kerak. */
  failed: number;
  /**
   * Navbatda — qator pochta bilan birga yaratilgan, hali urinilmagan
   * (qabul-1). Eski server bermaydi.
   */
  pending?: number;
  items: Array<{
    order_id: string;
    elchi_shipment_id: string | null;
    last_error: string | null;
    send_attempts: number;
    /**
     * Faqat YETMAGAN buyurtmada (eski server bermaydi) — operator uni
     * raqami bilan taniydi va mijoz ma'lumotini shu oynada tuzatadi.
     */
    order_number?: number | null;
    order_status?: string | null;
    control_owner?: string | null;
    customer_name?: string | null;
    customer_phone?: string | null;
    address?: string | null;
  }>;
}

/** Elchi'ga yetmagan buyurtmaning tuzatiladigan ma'lumoti (1-topilma). */
export interface ElchiCustomerFix {
  client_name?: string;
  client_phone_number?: string;
  address?: string;
}

const unwrap = <T,>(raw: unknown): T =>
  ((raw as { data?: T })?.data ?? raw) as T;

export const useElchiDispatch = () => {
  /**
   * DARVOZA OLDINDAN TEKSHIRUVI.
   *
   * Nega mutation (query emas): u tanlangan buyurtmalar ro'yxatiga bog'liq va
   * operator tanlovni o'zgartirgan sayin qayta chaqiriladi — avtomatik
   * keshlanadigan query bu yerda chalg'ituvchi bo'lardi.
   *
   * Xato TASHLAMAYDI — natija shunchaki ro'yxat.
   */
  const previewGate = useMutation({
    mutationFn: (orderIds: string[]) =>
      api
        .post("elchi/gate/preview", { order_ids: orderIds })
        .then((res) => unwrap<ElchiGatePreview>(res.data)),
  });

  /**
   * Pochta bo'yicha jo'natish holati.
   *
   * Dispatch fon rejimida ketadi (pochta jo'natish tranzaksiyasini
   * bloklamaslik uchun) — ya'ni "jo'natildi" xabari Elchi'ga YETGANINI
   * bildirmaydi. Bu so'rov jimgina yo'qolgan buyurtmani ko'rsatadi.
   *
   * ⚠️ `total` — Elchi'ga URINIB KO'RILGAN buyurtmalar soni, jo'natilganlar
   * soni EMAS: yozuv API javobidan KEYIN saqlanadi, ya'ni ro'yxat asta
   * to'ladi. Shu bois kutilgan son (`expected`) tashqaridan beriladi.
   */
  const useDispatchStatus = (postId?: string, expected?: number) =>
    useQuery({
      queryKey: ["elchi-dispatch-status", postId],
      queryFn: () =>
        api
          .get(`elchi/posts/${postId}/dispatch-status`)
          .then((res) => unwrap<ElchiDispatchStatus>(res.data)),
      enabled: Boolean(postId),
      refetchInterval: (query) => {
        const data = query.state.data as ElchiDispatchStatus | undefined;
        if (!data) return 2000;
        if (!expected) return false;
        // Hammasi hal bo'ldi (yetdi yoki xato berdi) — to'xtaymiz.
        if (data.delivered + data.failed >= expected) return false;
        /**
         * Yuqori chegara. Ba'zi xatolar (sozlama yo'q, tuman moslanmagan)
         * yozuv YARATILMASDAN oldin otiladi — u holda buyurtma ro'yxatda
         * umuman paydo bo'lmaydi va shartsiz so'rov CHEKSIZ aylanardi.
         * Taxminan bir daqiqadan keyin to'xtab, qo'lda yangilashga qoldiramiz.
         */
        if (query.state.dataUpdateCount > 30) return false;
        return 2000;
      },
    });

  /**
   * Yetmagan buyurtmani QAYTA jo'natish.
   *
   * Idempotent: Elchi tomonda posilka allaqachon bo'lsa yangisi ochilmaydi
   * (`external_order_id` kaliti bo'yicha), shu bois tugmani bir necha marta
   * bosish xavfsiz.
   */
  const retryDispatch = useMutation({
    mutationFn: (orderId: string) =>
      api
        .post(`elchi/orders/${orderId}/dispatch-retry`)
        .then((res) => res.data),
  });

  /**
   * Elchi rad etgan (posilka yaratilmagan) buyurtmaning mijoz ma'lumoti va
   * manzilini tuzatish (1-topilma). Buyurtma «Yo'lda», lekin Elchi uni
   * ko'rmaydi — server faqat shu holatda ruxsat beradi; Elchi'da posilka
   * bo'lsa rad etadi va sababini aytadi. Tumanni bu yerda o'zgartirib
   * bo'lmaydi (pochta Elchi kuryerida).
   */
  const fixCustomer = useMutation({
    mutationFn: ({ orderId, data }: { orderId: string; data: ElchiCustomerFix }) =>
      api.patch(`order/${orderId}/address`, data).then((res) => res.data),
  });

  return { previewGate, useDispatchStatus, retryDispatch, fixCustomer };
};
