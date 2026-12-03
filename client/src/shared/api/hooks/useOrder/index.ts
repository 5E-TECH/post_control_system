import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../..";

export const order = "order";

export const useOrder = () => {
  const client = useQueryClient();

  /**
   * Sotish/bekor qilish/qaytarish kassani o'zgartiradi.
   *
   * ⚠️ 2026-12-03 audit (client-13): avval faqat `order` keshi yangilanardi —
   * kassa va statistika kartalari 2 daqiqagacha (global `staleTime`) eski
   * summani ko'rsatardi, kuryer va kassir shu eski balansga qarab pul
   * topshirardi. Endi ular ham yangilanadi.
   */
  const refreshAfterMoneyChange = () => {
    client.invalidateQueries({ queryKey: [order], refetchType: "active" });
    client.invalidateQueries({ queryKey: ["cashbox"] });
    client.invalidateQueries({ queryKey: ["chart"] });
  };

  const createOrder = useMutation({
    mutationFn: (data: any) => api.post("order", data),
    onSuccess: () => client.invalidateQueries({ queryKey: [order] }),
  });

  const createOrderBot = useMutation({
    mutationFn: (data: any) => api.post("order/telegram/bot/create", data),
    onSuccess: () => client.invalidateQueries({ queryKey: [order] }),
  });

  const sellOrder = useMutation({
    mutationFn: ({ id, data }: { id: string; data?: any }) =>
      api.post(`order/sell/${id}`, data).then((res) => res.data),
    onSuccess: refreshAfterMoneyChange,
  });

  const cancelOrder = useMutation({
    mutationFn: ({ id, data }: { id: string; data?: any }) =>
      api.post(`order/cancel/${id}`, data).then((res) => res.data),
    onSuccess: refreshAfterMoneyChange,
  });

  // Bulk operatsiyalar — kuryer ofisda kompyuter+skaner bilan ishlaydi
  const bulkSellOrders = useMutation({
    mutationFn: (data: { order_ids: string[]; comment?: string }) =>
      api.post(`order/bulk/sell`, data).then((res) => res.data),
    onSuccess: refreshAfterMoneyChange,
  });

  const bulkCancelOrders = useMutation({
    mutationFn: (data: { order_ids: string[]; comment?: string }) =>
      api.post(`order/bulk/cancel`, data).then((res) => res.data),
    onSuccess: refreshAfterMoneyChange,
  });

  // Skan paytida tezkor tekshirish
  const findOrderByQrToken = (token: string) =>
    api.get(`order/by-token/courier/${token}`).then((res) => res.data);

  const rollbackOrder = useMutation({
    mutationFn: ({
      id,
      target_status,
    }: {
      id: string;
      target_status: string;
    }) =>
      api
        .post(`order/rollback/${id}`, { target_status })
        .then((res) => res.data),
    onSuccess: refreshAfterMoneyChange,
  });

  const partlySellOrder = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      api.post(`order/partly-sell/${id}`, data).then((res) => res.data),
    onSuccess: refreshAfterMoneyChange,
  });

  const receiveOrderByScanerById = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      api.post(`order/receive/${id}`, data).then((res) => res.data),
    onSuccess: () => client.invalidateQueries({ queryKey: [order] }),
  });

  const joinPostRefusalProduct = useMutation({
    mutationFn: (data: { order_ids: string[] }) =>
      api.post("post/cancel", data).then((res) => res.data),
    onSuccess: () => client.invalidateQueries({ queryKey: [order] }),
  });

  const courierReceiveOrderByScanerById = useMutation({
    mutationFn: (id: string) =>
      api.patch(`post/receive/order/${id}`).then((res) => res.data),
    onSuccess: () => client.invalidateQueries({ queryKey: [order] }),
  });

  const getOrders = (params?: any) =>
    useQuery({
      queryKey: [order, params],
      queryFn: () => api.get("order", { params }).then((res) => res.data),
    });

  const getOrderById = (id: string | undefined, params?: any) =>
    useQuery({
      queryKey: [order, id, params],
      queryFn: () => api.get(`order/${id}`, { params }).then((res) => res.data),
      enabled: Boolean(id),
    });

  const getOrderByMarket = (marketId: string | undefined, params?: any) =>
    useQuery({
      queryKey: [order, marketId, params],
      queryFn: () =>
        api.get(`order/market/${marketId}`, { params }).then((res) => res.data),
    });

  const getOrdersByToken = (token: string) =>
    useQuery({
      queryKey: [order, token],
      queryFn: () => api.get(`order/qr-code/${token}`).then((res) => res.data),
    });

  const getMarketsByMyNewOrders = (params?: any, enabled = true) =>
    useQuery({
      // Alohida kalit: `[order, params]` ni `getOrders`/`getCourierOrders`
      // ham ishlatadi — bir xil params bilan boshqa endpoint keshini olardi.
      queryKey: [order, "my-new-orders", params],
      queryFn: () =>
        api
          .get("order/market/my-new-orders", { params })
          .then((res) => res.data),
      enabled,
    });

  // Marketning yangi (NEW) statusdagi buyurtmalarini olish
  const getMarketNewOrders = (marketId: string | undefined, enabled = true) =>
    useQuery({
      queryKey: [order, "market-new-orders", marketId],
      queryFn: () =>
        api
          .get(`order/market/${marketId}`, { params: { status: "new" } })
          .then((res) => res.data),
      enabled: Boolean(marketId) && enabled,
    });

  const getCourierOrders = (params?: any) =>
    useQuery({
      queryKey: [order, params],
      queryFn: () =>
        api.get("order/courier/orders", { params }).then((res) => {
          const orders = res.data;
          return orders;
        }),
    });

  // Kuryer tab sonlari (badge): { waiting, all, cancelled }
  const getCourierOrderCounts = (enabled = true) =>
    useQuery({
      queryKey: [order, "courier-counts"],
      queryFn: () =>
        api.get("order/courier/orders/counts").then((res) => res.data),
      enabled,
      refetchInterval: 30000,
    });

  const deleteOrders = useMutation({
    mutationFn: (id: string) =>
      api.delete(`order/${id}`).then((res) => res.data),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: [order], refetchType: "active" });
      client.invalidateQueries({ queryKey: ["post"], refetchType: "active" });
    },
  });

  const updateOrders = useMutation({
    mutationFn: ({ id, data }: { id: string | undefined; data: any }) =>
      api.patch(`order/${id}`, data).then((res) => res.data),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: [order], refetchType: "active" }),
  });

  const updateOrdersUserAddress = useMutation({
    mutationFn: ({ id, data }: { id: string | undefined; data: any }) =>
      api.patch(`user/customer/address/${id}`, data).then((res) => res.data),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: [order], refetchType: "active" }),
  });

  // Order manzilini yangilash (buyurtma uchun alohida manzil)
  const updateOrderAddress = useMutation({
    mutationFn: ({ id, data }: { id: string | undefined; data: any }) =>
      api.patch(`order/${id}/address`, data).then((res) => res.data),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: [order], refetchType: "active" }),
  });

  const updateOrdersUserPhoneAndName = useMutation({
    mutationFn: ({ id, data }: { id: string | undefined; data: any }) =>
      api.patch(`user/customer/name-phone/${id}`, data).then((res) => res.data),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: [order], refetchType: "active" }),
  });

  const receivePostByScan = useMutation({
    mutationFn: (id: string) =>
      api.patch(`post/receive/scan/${id}`).then((res) => res.data),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: [order], refetchType: "active" }),
  });

  // Tashqi buyurtmalarni qabul qilish (universal - integratsiya ID orqali)
  const receiveExternalOrders = useMutation({
    mutationFn: (data: {
      integration_id: string;
      orders: any[]; // Universal format - field mapping backend da qo'llaniladi
    }) => api.post("order/receive/external", data).then((res) => res.data),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: [order], refetchType: "active" }),
  });

  // Almashtirish pickeri: almashtirib bo'ladigan buyurtmalar (mijoz yoki qidiruv)
  const getReplaceableOrders = (params?: any, enabled = true) =>
    useQuery({
      queryKey: [order, "replaceable", params],
      queryFn: () =>
        api.get("order/replaceable", { params }).then((res) => res.data),
      enabled,
    });

  // Almashtirish (kafolat-swap) qaytishlari ro'yxati
  const getReplacementReturns = (params?: any) =>
    useQuery({
      queryKey: [order, "replacement-returns", params],
      queryFn: () =>
        api
          .get("order/replacement/returns", { params })
          .then((res) => res.data),
    });

  // Eski mahsulot marketga topshirildi (OLD_RETURNED)
  const confirmOldReturned = useMutation({
    mutationFn: (id: string) =>
      api.post(`order/replacement/${id}/returned`).then((res) => res.data),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: [order, "replacement-returns"],
        refetchType: "active",
      }),
  });

  return {
    getReplaceableOrders,
    getReplacementReturns,
    confirmOldReturned,
    createOrder,
    updateOrders,
    sellOrder,
    cancelOrder,
    rollbackOrder,
    partlySellOrder,
    receiveOrderByScanerById,
    getOrders,
    getOrderByMarket,
    getCourierOrders,
    getCourierOrderCounts,
    getMarketsByMyNewOrders,
    getMarketNewOrders,
    getOrdersByToken,
    deleteOrders,
    getOrderById,
    updateOrdersUserAddress,
    updateOrdersUserPhoneAndName,
    courierReceiveOrderByScanerById,
    joinPostRefusalProduct,
    receivePostByScan,
    createOrderBot,
    updateOrderAddress,
    receiveExternalOrders,
    bulkSellOrders,
    bulkCancelOrders,
    findOrderByQrToken,
    getOrderActivityLog: (orderId: string, enabled: boolean = true) =>
      useQuery({
        queryKey: [order, "activity-log", orderId],
        queryFn: () =>
          api.get(`activity-log/order/${orderId}`).then((res) => res.data),
        enabled,
      }),
  };
};
