import { memo, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useOrder } from "../../../../shared/api/hooks/useOrder";
import { useDispatch, useSelector } from "react-redux";
import { Pagination, type PaginationProps } from "antd";
import { useParamsHook } from "../../../../shared/hooks/useParams";
import {
  returnStageDisplay,
  type ReturnStageSource,
} from "../../../../shared/lib/returnStage";
import { useTranslation } from "react-i18next";
import type { RootState } from "../../../../app/store";
import { exportToExcel } from "../../../../shared/helpers/export-download-excel";
import { resetDownload } from "../../../../shared/lib/features/excel-download-func/excelDownloadFunc";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { api } from "../../../../shared/api";
import { useMarket } from "../../../../shared/api/hooks/useMarket/useMarket";
import ReplacementBadge from "../../../../shared/components/replacement-badge";
import {
  User,
  Phone,
  MapPin,
  Store,
  Calendar,
  ChevronRight,
  Truck,
  Home,
  PackageSearch,
} from "../../../../shared/ui/icons";
import { EmptyState, IconTile, TABLE, cx } from "../../../../shared/ui/bp";

// Status colors with better contrast
const statusConfig: Record<
  string,
  { bg: string; text: string; darkBg: string; darkText: string }
> = {
  new: {
    bg: "bg-sky-100",
    text: "text-sky-700",
    darkBg: "dark:bg-sky-500/15",
    darkText: "dark:text-sky-300",
  },
  received: {
    bg: "bg-green-100",
    text: "text-green-700",
    darkBg: "dark:bg-green-500/15",
    darkText: "dark:text-green-300",
  },
  "on the road": {
    bg: "bg-amber-100",
    text: "text-amber-700",
    darkBg: "dark:bg-amber-500/15",
    darkText: "dark:text-amber-300",
  },
  waiting: {
    bg: "bg-orange-100",
    text: "text-orange-700",
    darkBg: "dark:bg-orange-500/15",
    darkText: "dark:text-orange-300",
  },
  sold: {
    bg: "bg-violet-100",
    text: "text-violet-700",
    darkBg: "dark:bg-violet-500/18",
    darkText: "dark:text-violet-300",
  },
  cancelled: {
    bg: "bg-red-100",
    text: "text-red-700",
    darkBg: "dark:bg-red-500/15",
    darkText: "dark:text-red-300",
  },
  paid: {
    bg: "bg-emerald-100",
    text: "text-emerald-700",
    darkBg: "dark:bg-emerald-500/15",
    darkText: "dark:text-emerald-300",
  },
  partly_paid: {
    bg: "bg-teal-100",
    text: "text-teal-700",
    darkBg: "dark:bg-teal-500/15",
    darkText: "dark:text-teal-300",
  },
  "cancelled (sent)": {
    bg: "bg-gray-100",
    text: "text-gray-700",
    darkBg: "dark:bg-gray-500/25",
    darkText: "dark:text-gray-300",
  },
  closed: {
    bg: "bg-zinc-100",
    text: "text-zinc-700",
    darkBg: "dark:bg-zinc-500/25",
    darkText: "dark:text-zinc-300",
  },
};

const statusLabels: Record<string, string> = {
  new: "Yangi",
  received: "Qabul qilingan",
  "on the road": "Yo'lda",
  waiting: "Kutilmoqda",
  sold: "Sotilgan",
  cancelled: "Bekor qilingan",
  paid: "To'langan",
  partly_paid: "Qisman to'langan",
  "cancelled (sent)": "Bekorlangan jo'natma",
  closed: "Yopilgan",
};

// Format price with spaces
const formatPrice = (price: number) => {
  return new Intl.NumberFormat("uz-UZ").format(price);
};

// Format date
const formatDate = (timestamp: number) => {
  const date = new Date(Number(timestamp));
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}.${month} ${hours}:${minutes}`;
};

// Format phone number
const formatPhone = (phone: string) => {
  if (!phone) return "";
  return phone
    .replace(/\D/g, "")
    .replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, "+$1 $2 $3 $4 $5");
};

// Status Badge Component
/**
 * ⚠️ BEKOR QAYTARISH ZANJIRI UCHUN YORLIQ ALMASHTIRILADI.
 *
 * Markazga qabul qilingan posilkaning statusi `cancelled (sent)` da QOLADI
 * (yangi `Order_status` qiymati qo'shilmadi), lekin xom yorliq «Bekor
 * (yuborilgan)» — bu YO'LDA degan ma'noni beradi va "kuryerdan olganmizmi?"
 * degan savolni tug'diradi. Shuning uchun bu qatorlarda bosqich yorlig'i
 * ko'rsatiladi: Kuryerda / Markazda / Marketga topshirildi.
 */
const StatusBadge = ({
  status,
  order,
}: {
  status: string;
  order?: ReturnStageSource;
}) => {
  const { t: st } = useTranslation("status");
  const stage = returnStageDisplay(order ?? { status });

  if (stage) {
    return (
      <span
        title={st(stage.titleKey)}
        className={`inline-flex h-6 items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold ${stage.tone}`}
      >
        {st(stage.labelKey)}
      </span>
    );
  }

  const config = statusConfig[status] || statusConfig.new;

  return (
    <span
      className={`
        inline-flex h-6 items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold
        ${config.bg} ${config.text} ${config.darkBg} ${config.darkText}
      `}
    >
      {st(`${status}`)}
    </span>
  );
};

// Mobile Order Card Component
const OrderCard = ({
  item,
  index,
  onClick,
}: {
  item: any;
  index: number;
  onClick: () => void;
}) => {
  const { t } = useTranslation("orderList");

  return (
    <div
      onClick={onClick}
      className="rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card active:scale-[0.98] transition-transform cursor-pointer"
    >
      {/* Header: Status + Order number */}
      <div className="flex items-center justify-between mb-3">
        <StatusBadge status={item?.status} order={item} />
        <span className="text-xs font-bold text-bp-brand-ink tabular-nums">
          {item?.order_number != null ? `#${item.order_number}` : `#${index + 1}`}
        </span>
      </div>

      {/* Customer info - full width */}
      <div className="flex items-center gap-3 mb-3">
        <IconTile icon={<User />} />
        <div className="flex-1 min-w-0">
          <h3 className="m-0 font-bold text-base text-bp-text">
            {item?.customer?.name || "Noma'lum"}
          </h3>
          <ReplacementBadge order={item} className="my-0.5" />
          <a
            href={`tel:${item?.customer?.phone_number}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 text-sm text-bp-muted tabular-nums hover:text-bp-brand-ink"
          >
            <Phone className="w-3.5 h-3.5 text-bp-ok flex-shrink-0" />
            <span>{formatPhone(item?.customer?.phone_number)}</span>
          </a>
        </div>
      </div>

      {/* Info Row */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3 text-sm">
        {/* Location */}
        <div className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-bp-faint flex-shrink-0" />
          <span className="text-bp-muted">
            {item?.district?.name || item?.customer?.district?.name || "-"}
          </span>
        </div>

        {/* Market */}
        <div className="flex items-center gap-1.5">
          <Store className="w-3.5 h-3.5 text-bp-faint flex-shrink-0" />
          <span className="text-bp-muted">
            {item?.market?.name || "-"}
          </span>
        </div>

        {/* Date */}
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-bp-faint flex-shrink-0" />
          <span className="text-bp-muted tabular-nums">
            {formatDate(item?.created_at)}
          </span>
        </div>
      </div>

      {/* Footer: Price + Delivery + Arrow */}
      <div className="flex items-center justify-between pt-3 border-t border-bp-border">
        <div className="flex items-center gap-4">
          {/* Price */}
          <div>
            <p className="m-0 text-xs font-semibold tracking-[0.02em] text-bp-muted">
              {t("price")}
            </p>
            <p className="m-0 font-bold text-bp-text tabular-nums">
              {formatPrice(item?.total_price)}{" "}
              <span className="text-xs font-medium text-bp-muted">so'm</span>
            </p>
          </div>

          {/* Delivery type */}
          <div className="flex items-center gap-1 px-2 py-1 rounded-bp-seg bg-bp-sub">
            {item?.where_deliver === "address" ? (
              <Home className="w-3.5 h-3.5 text-orange-500" />
            ) : (
              <Truck className="w-3.5 h-3.5 text-blue-500" />
            )}
            <span className="text-xs font-medium text-bp-muted">
              {t(`${item?.where_deliver}`)}
            </span>
          </div>
        </div>

        <ChevronRight className="w-5 h-5 text-bp-faint" />
      </div>
    </div>
  );
};

// Loading Skeleton for Mobile
const MobileCardSkeleton = () => (
  <div className="rounded-bp-card border border-bp-border bg-bp-card p-4 animate-pulse">
    <div className="flex items-start justify-between mb-3">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-bp-seg bg-bp-sub" />
        <div>
          <div className="h-4 w-24 bg-bp-sub rounded" />
          <div className="h-3 w-8 bg-bp-sub rounded mt-1" />
        </div>
      </div>
      <div className="h-6 w-16 bg-bp-sub rounded-bp-pill" />
    </div>
    <div className="grid grid-cols-2 gap-2 mb-3">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-4 bg-bp-sub rounded" />
      ))}
    </div>
    <div className="flex items-center justify-between pt-3 border-t border-bp-border">
      <div className="h-8 w-24 bg-bp-sub rounded" />
      <div className="h-5 w-5 bg-bp-sub rounded" />
    </div>
  </div>
);

// Loading Skeleton for Desktop
const TableRowSkeleton = () => (
  <tr className="animate-pulse border-t border-bp-border">
    {[...Array(8)].map((_, i) => (
      <td key={i} className={TABLE.td}>
        <div className="h-4 bg-bp-sub rounded w-full" />
      </td>
    ))}
  </tr>
);

const OrderView = () => {
  const { t } = useTranslation("orderList");
  // Bosqich yorliqlari `status` namespace'ida (uz/ru/en).
  const { t: st } = useTranslation("status");
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { getOrders } = useOrder();
  const { getMarketsAllNewOrder } = useMarket();

  const user = useSelector((state: RootState) => state.roleSlice);
  const filters = useSelector((state: RootState) => state.setFilter);
  const triggerDownload = useSelector(
    (state: RootState) => state.requestDownload
  );
  const { handleApiError, handleSuccess, handleWarning } = useApiNotification();
  const role = user.role;

  const { getParam, setParam, removeParam } = useParamsHook();
  const limit = Number(getParam("limit") || 10);

  // page state
  const [page, setPage] = useState<number>(Number(getParam("page") || 1));

  const cleanObject = (obj: Record<string, any>) =>
    Object.fromEntries(
      Object.entries(obj).filter(
        ([_, v]) => v !== "" && v !== null && v !== undefined
      )
    );

  const cleanedFilters = cleanObject(filters);

  // filter o'zgarganda sahifa 1 ga tushadi
  useEffect(() => {
    setPage(1);
    setParam("page", 1);
  }, [JSON.stringify(cleanedFilters)]);

  // page o'zgarganda URL-ni yangilaymiz
  useEffect(() => {
    page === 1 ? removeParam("page") : setParam("page", page);
  }, [page]);

  // query
  const queryParams = { page, limit, ...cleanedFilters };

  const isMarketOrOperator = role === "market" || role === "operator";

  const { data, refetch, isLoading } =
    isMarketOrOperator
      ? getMarketsAllNewOrder(queryParams)
      : getOrders(queryParams);

  useEffect(() => {
    if (isMarketOrOperator) refetch();
  }, [role]);

  const myNewOrders = Array.isArray(data?.data?.data) ? data?.data?.data : [];
  const total = data?.data?.total;

  // pagination onChange
  const onChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    setPage(newPage);
    if (newLimit !== limit) setParam("limit", newLimit);
  };

  // Excel yuklash
  useEffect(() => {
    const downloadExcel = async () => {
      try {
        const isFiltered = Object.keys(cleanedFilters).length > 0;

        /**
         * ⚠️ XOM `fetch` EMAS, AXIOS.
         *
         * Avval bu yerda xom `fetch` turardi va u `shared/api/index.ts`
         * dagi interceptordan CHETLAB o'tardi. Oqibati:
         *   · 401 da avtomatik `user/refresh` + qayta urinish ishlamasdi —
         *     sahifaning qolgan qismi (axios orqali) ishlayverar, faqat
         *     Excel tugmasi jimgina yiqilardi. «Goh ishlaydi, goh yo'q»
         *     shikoyatining sababi shu.
         *   · `X-Device-Id` va `withCredentials` ham yuborilmasdi, ya'ni
         *     audit jurnalida bu so'rov qurilmasiz ko'rinardi.
         *
         * Axios xato statusida THROW qiladi, shuning uchun alohida
         * `response.ok` tekshiruvi endi KERAK EMAS — pastdagi `catch`
         * server xabarini o'zi ko'rsatadi.
         *
         * `paramsSerializer: { indexes: null }` api instansiyasida
         * o'rnatilgan, ya'ni massiv filtri `status=sold&status=paid`
         * bo'lib ketadi (`status[0]=` emas) — backend aynan shuni kutadi.
         */
        let path = "order";
        if (user?.role === "market" || user?.role === "operator") {
          path = "order/market/all/my-orders";
        } else if (user?.role === "courier") {
          path = "order/courier/orders";
        }

        const res = await api.get(path, {
          params: { page: 1, fetchAll: true, ...cleanedFilters },
        });
        const data = res.data;

        const rows = data?.data?.data;
        if (!Array.isArray(rows)) {
          // Javob 200, lekin kutilgan shaklda emas — jim o'tkazib yubormaymiz.
          throw new Error(
            "Server javobi kutilgan shaklda emas (data.data massiv emas)"
          );
        }

        /**
         * ⚠️ «Yangi» buyurtmalar ATAYLAB tashlab yuboriladi — ular hali
         * pochtaga tushmagan. Lekin natija BO'SH bo'lsa, buni jim
         * muvaffaqiyat deb ko'rsatib bo'lmaydi: foydalanuvchi aynan
         * «Yangi» filtrida turgan bo'lishi mumkin va hamma qator
         * chiqib ketadi.
         */
        const orders = rows.filter((order: any) => order.status !== "new");
        const exportData = orders?.map((order: any, inx: number) => ({
          N: inx + 1,
          // Order district yoki customer district (fallback)
          Viloyat: order?.district?.assignedToRegion?.name || order?.customer?.district?.assignedToRegion?.name,
          Tuman: order?.district?.name || order?.customer?.district?.name,
          Firma: order?.market?.name,
          Mahsulot: order?.items
            // ⚠️ `item.product?.name` — mahsulot o'chirilgan bo'lsa join
            // `null` qaytaradi va himoyasiz `.name` BUTUN eksportni
            // yiqitardi (bitta buzuq qator 311 qatorni yo'q qilardi).
            ?.map((item: any) => item.product?.name)
            ?.filter(Boolean)
            ?.join(", "),
          /**
           * ⚠️ `Mijoz` ustuni telefon raqamидан OLDIN turishi kerak.
           *
           * Boshqa uchala buyurtma/pochta eksportida bu ustun allaqachon
           * shu tartibda edi (`export-post-orders-excel.ts:17`,
           * `mail-detail/index.tsx:428` va `:569`) — faqat buyurtmalar
           * sahifasi tushib qolgan edi, ya'ni eksportda mijoz ismi
           * umuman ko'rinmasdi.
           *
           * Kalit nomi va `|| ""` zaxirasi o'sha uchtasi bilan AYNAN
           * bir xil qoldirildi: helper ustunlarni nom bo'yicha topadi
           * (`export-download-excel.ts:38`), shuning uchun nomlar
           * ajralib ketmasligi kerak.
           */
          Mijoz: order?.customer?.name || "",
          "Telefon raqam": order?.customer?.phone_number,
          Narxi: Number((order?.total_price ?? 0) / 1000),
          Kuryer: order?.post?.courier?.name || "-",
          Holati:
            (() => {
              const stage = returnStageDisplay(order);
              return stage ? st(stage.labelKey) : statusLabels[order?.status];
            })(),
          Sana: new Date(Number(order?.created_at)).toLocaleString("uz-UZ", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          }),
        }));

        /**
         * ⚠️ MUVAFFAQIYAT XABARI ENDI SHARTLI.
         *
         * Avval `handleSuccess` `exportToExcel` dan keyin SHARTSIZ
         * chaqirilardi. Helper esa bo'sh ma'lumotda jimgina qaytadi
         * (`export-download-excel.ts:6`) — ya'ni fayl yaratilmasa ham
         * foydalanuvchi «muvaffaqiyatli export qilindi» degan yashil
         * xabarni ko'rardi. Aynan shu shikoyatga sabab bo'lgan.
         */
        if (!exportData.length) {
          handleWarning(
            "Excel yaratilmadi",
            orders.length === 0 && rows.length > 0
              ? "Tanlangan filtrda faqat «Yangi» buyurtmalar bor — ular eksportga kirmaydi."
              : "Bu filtr bo'yicha eksport qilinadigan buyurtma topilmadi."
          );
          return;
        }

        const written = exportToExcel(
          exportData,
          isFiltered ? "filterlangan_buyurtmalar" : "barcha_buyurtmalar"
        );

        if (!written) {
          handleWarning("Excel yaratilmadi", "Fayl yozilmadi.");
          return;
        }

        /**
         * ⚠️ `fetchAll=true` server tomonda 5000 qator bilan CHEKLANGAN
         * (`pagination.ts: MAX_FETCH_ALL`), `total` esa haqiqiy sonni
         * qaytaradi. Kesilganini aytmasak, moliyaviy hisobot jimgina
         * to'liqsiz chiqardi.
         */
        const total = Number(data?.data?.total ?? rows.length);
        if (total > rows.length) {
          handleWarning(
            "Fayl to'liq emas",
            `Server bir so'rovda ${rows.length} ta qator beradi, jami esa ${total} ta. ` +
              "Filtrni toraytiring (masalan sana oralig'i bo'yicha) va qismlarga bo'lib yuklang."
          );
        }

        handleSuccess(
          `${exportData.length} ta buyurtma Excelga export qilindi`
        );
      } catch (err) {
        handleApiError(err, "Excel yuklashda xatolik");
      } finally {
        dispatch(resetDownload());
      }
    };

    if (triggerDownload.triggerDownload) downloadExcel();
  }, [triggerDownload, dispatch, cleanedFilters, user?.role]);

  return (
    <div className="w-full lg:overflow-hidden lg:rounded-bp-card lg:border lg:border-bp-border lg:bg-bp-card lg:shadow-bp-card">
      {/* Mobile View - Card Layout */}
      <div className="block lg:hidden">
        <div className="space-y-3">
          {isLoading ? (
            [...Array(5)].map((_, i) => <MobileCardSkeleton key={i} />)
          ) : myNewOrders.length === 0 ? (
            <div className="rounded-bp-card border border-bp-border bg-bp-card">
              <EmptyState icon={<PackageSearch />} title="Buyurtmalar topilmadi" />
            </div>
          ) : (
            myNewOrders.map((item: any, index: number) => (
              <OrderCard
                key={item.id}
                item={item}
                index={(page - 1) * limit + index}
                onClick={() => navigate(`order-detail/${item.id}`)}
              />
            ))
          )}
        </div>
      </div>

      {/* Desktop View - Table Layout */}
      <div className="hidden lg:block">
        <div className={TABLE.wrap}>
          <table className={cx(TABLE.table, "min-w-[900px]")}>
            <thead>
              <tr className={TABLE.headRow}>
                <th className={cx(TABLE.th, "w-12")}>
                  #
                </th>
                <th className={cx(TABLE.th, "min-w-[180px] max-w-[250px]")}>
                  {t("customer")}
                </th>
                <th className={cx(TABLE.th, "whitespace-nowrap")}>
                  {t("phone")}
                </th>
                <th className={cx(TABLE.th, "min-w-[100px]")}>
                  {t("district")}
                </th>
                <th className={cx(TABLE.th, "min-w-[100px]")}>
                  {t("market")}
                </th>
                <th className={cx(TABLE.th, "whitespace-nowrap")}>
                  {t("status")}
                </th>
                <th className={cx(TABLE.th, "text-right whitespace-nowrap")}>
                  {t("price")}
                </th>
                <th className={cx(TABLE.th, "whitespace-nowrap")}>
                  {t("createdAt")}
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                [...Array(10)].map((_, i) => <TableRowSkeleton key={i} />)
              ) : myNewOrders.length === 0 ? (
                <tr className="border-t border-bp-border">
                  <td colSpan={8}>
                    <EmptyState icon={<PackageSearch />} title="Buyurtmalar topilmadi" />
                  </td>
                </tr>
              ) : (
                myNewOrders.map((item: any, index: number) => (
                  <tr
                    key={item.id}
                    onClick={() => navigate(`order-detail/${item.id}`)}
                    className={cx(TABLE.row, "cursor-pointer group")}
                  >
                    <td className={cx(TABLE.td, "text-bp-faint tabular-nums")}>
                      {(page - 1) * limit + index + 1}
                    </td>
                    <td className={cx(TABLE.td, "max-w-[250px]")}>
                      <div className="flex items-center gap-2.5">
                        <IconTile icon={<User />} size="sm" />
                        <div className="min-w-0">
                          <span className="font-semibold text-bp-text truncate block" title={item?.customer?.name}>
                            {item?.customer?.name}
                          </span>
                          {item?.order_number != null && (
                            <span className="text-xs font-semibold text-bp-brand-ink tabular-nums">
                              #{item.order_number}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className={cx(TABLE.td, "text-bp-muted whitespace-nowrap tabular-nums")}>
                      {formatPhone(item?.customer?.phone_number)}
                    </td>
                    <td className={cx(TABLE.td, "text-bp-text")}>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-bp-faint flex-shrink-0" />
                        <span className="truncate">{item?.district?.name || item?.customer?.district?.name || "-"}</span>
                      </div>
                    </td>
                    <td className={cx(TABLE.td, "text-bp-muted")}>
                      <span className="truncate block">{item?.market?.name}</span>
                    </td>
                    <td className={TABLE.td}>
                      <StatusBadge status={item?.status} order={item} />
                    </td>
                    <td className={cx(TABLE.td, "text-right whitespace-nowrap tabular-nums")}>
                      <span className="font-semibold text-bp-text">
                        {formatPrice(item?.total_price)}
                      </span>
                      <span className="text-xs font-medium text-bp-muted ml-1">so'm</span>
                    </td>
                    <td className={cx(TABLE.td, "text-bp-muted whitespace-nowrap tabular-nums")}>
                      {formatDate(item?.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {total > 0 && (
        <div className="flex justify-center pt-4 lg:border-t lg:border-bp-border lg:py-3.5">
          <Pagination
            showSizeChanger
            current={page}
            total={total}
            pageSize={limit}
            onChange={onChange}
            className="tabular-nums [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item-active]:bp-gradient! [&_.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active_a]:text-white! dark:[&_.ant-select-selector]:border-bp-line! dark:[&_.ant-select-selector]:bg-bp-card! dark:[&_.ant-select-selector]:text-bp-text! dark:[&_.ant-select-arrow]:text-bp-faint!"
          />
        </div>
      )}
    </div>
  );
};

export default memo(OrderView);
