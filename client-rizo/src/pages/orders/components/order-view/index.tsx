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
  Package,
} from "../../../../shared/ui/icons";
import {
  EmptyState,
  IconTile,
  TABLE,
  TONE_SOFT,
  cx,
  type Tone,
} from "../../../../shared/ui/bp";

// Holat ranglari — dizayn tizimidagi yagona holat jadvali (Okean):
// «Sotilgan» indigo (violet), «Bekor qilingan (jo'natilgan)» rose.
const statusConfig: Record<string, Tone> = {
  new: "sky",
  received: "green",
  "on the road": "amber",
  waiting: "orange",
  sold: "violet",
  cancelled: "red",
  paid: "emerald",
  partly_paid: "teal",
  "cancelled (sent)": "rose",
  closed: "zinc",
};

/**
 * Planshet va tor kompyuter (< 1280): jadval 4 ustun — telefon mijoz
 * ostida, market tuman ostida, sana narx ostida (dizayn «CoreOrdersTab»).
 * `index.css` dagi eski `@media (max-width: 900px)` qoidasi jadvalni
 * kartaga aylantiradi (th yashiriladi, td grid bo'ladi) — shu yerda `!`
 * bilan oddiy jadval ko'rinishi qaytariladi.
 */
const MD_ROW = "max-xl:border-b-0!";
const MD_TH = "max-xl:table-cell! max-xl:px-3.5";
const MD_TD = "max-xl:table-cell! max-xl:border-b-0! max-xl:px-3.5! max-xl:py-2.5!";
const XL_ONLY = "max-xl:hidden!";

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
      className={cx(
        "inline-flex h-6 items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold",
        TONE_SOFT[config]
      )}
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
      className="flex cursor-pointer flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover active:scale-[0.99]"
    >
      {/* Header: Status + Order number */}
      <div className="flex items-center justify-between gap-2.5">
        <StatusBadge status={item?.status} order={item} />
        <span className="text-[13px] font-bold text-bp-brand-ink tabular-nums">
          {item?.order_number != null ? `#${item.order_number}` : `#${index + 1}`}
        </span>
      </div>

      {/* Customer info - full width */}
      <div className="flex items-center gap-3">
        <IconTile icon={<User />} />
        <div className="flex-1 min-w-0">
          <h3 className="m-0 truncate text-base font-bold text-bp-text">
            {item?.customer?.name || "Noma'lum"}
          </h3>
          <ReplacementBadge order={item} className="my-0.5" />
          <a
            href={`tel:${item?.customer?.phone_number}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 text-sm text-bp-muted tabular-nums hover:text-bp-brand-ink"
          >
            <Phone className="size-3.5 shrink-0 text-bp-ok" />
            <span>{formatPhone(item?.customer?.phone_number)}</span>
          </a>
        </div>
      </div>

      {/* Info Row */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-bp-muted">
        {/* Location */}
        <div className="flex items-center gap-1.5">
          <MapPin className="size-3.5 shrink-0 text-bp-faint" />
          <span className="text-bp-muted">
            {item?.district?.name || item?.customer?.district?.name || "-"}
          </span>
        </div>

        {/* Market */}
        <div className="flex items-center gap-1.5">
          <Store className="size-3.5 shrink-0 text-bp-faint" />
          <span className="text-bp-muted">
            {item?.market?.name || "-"}
          </span>
        </div>

        {/* Date */}
        <div className="flex items-center gap-1.5">
          <Calendar className="size-3.5 shrink-0 text-bp-faint" />
          <span className="text-bp-muted tabular-nums">
            {formatDate(item?.created_at)}
          </span>
        </div>
      </div>

      {/* Footer: Price + Delivery + Arrow */}
      <div className="flex items-center justify-between gap-3 border-t border-bp-border pt-3">
        <div className="flex min-w-0 items-center gap-3">
          {/* Price */}
          <div>
            <p className="m-0 text-xs font-semibold uppercase tracking-[0.02em] text-bp-muted">
              {t("price")}
            </p>
            <p className="m-0 whitespace-nowrap text-[15px] font-bold text-bp-text tabular-nums">
              {formatPrice(item?.total_price)}{" "}
              <span className="text-xs font-medium text-bp-muted">so'm</span>
            </p>
          </div>

          {/* Delivery type */}
          <div className="flex h-7 items-center gap-1.5 rounded-bp-seg bg-bp-sub px-2.5">
            {item?.where_deliver === "address" ? (
              <Home className="size-3.5 shrink-0 text-orange-600 dark:text-orange-300" />
            ) : (
              <Truck className="size-3.5 shrink-0 text-blue-600 dark:text-blue-300" />
            )}
            <span className="whitespace-nowrap text-xs font-semibold text-bp-muted">
              {t(`${item?.where_deliver}`)}
            </span>
          </div>
        </div>

        <ChevronRight className="size-[18px] shrink-0 text-bp-faint" />
      </div>
    </div>
  );
};

// Loading Skeleton for Mobile — karta bilan bir xil o'lcham (sahifa sakramaydi)
const MobileCardSkeleton = () => (
  <div className="flex animate-pulse flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 shadow-bp-card">
    <div className="flex items-center justify-between">
      <div className="h-6 w-[84px] rounded-bp-pill bg-bp-skel" />
      <div className="h-3.5 w-[52px] rounded-md bg-bp-skel" />
    </div>
    <div className="flex items-center gap-3">
      <div className="size-[38px] shrink-0 rounded-[10px] bg-bp-skel" />
      <div className="flex flex-1 flex-col gap-2">
        <div className="h-3.5 w-3/5 rounded-md bg-bp-skel" />
        <div className="h-3 w-[45%] rounded-md bg-bp-skel" />
      </div>
    </div>
    <div className="flex gap-4">
      <div className="h-3 w-[28%] rounded-md bg-bp-skel" />
      <div className="h-3 w-[24%] rounded-md bg-bp-skel" />
      <div className="h-3 w-[22%] rounded-md bg-bp-skel" />
    </div>
    <div className="flex items-center gap-3 border-t border-bp-border pt-3">
      <div className="h-8 w-[92px] rounded-bp-seg bg-bp-skel" />
      <div className="h-7 w-24 rounded-bp-seg bg-bp-skel" />
      <div className="ml-auto size-4 rounded bg-bp-skel" />
    </div>
  </div>
);

// Loading Skeleton for Desktop — ustunlar jadvaldagidek (planshetda 4 ta)
const TableRowSkeleton = () => (
  <tr className={cx("animate-pulse border-t border-bp-border", MD_ROW)}>
    <td className={cx(TABLE.td, XL_ONLY)}>
      <div className="h-3 w-[18px] rounded-md bg-bp-skel" />
    </td>
    <td className={cx(TABLE.td, MD_TD)}>
      <div className="flex items-center gap-2.5">
        <div className="size-8 shrink-0 rounded-bp-seg bg-bp-skel max-xl:hidden" />
        <div className="flex flex-col gap-1.5">
          <div className="h-3 w-[120px] rounded-md bg-bp-skel" />
          <div className="h-2.5 w-12 rounded-md bg-bp-skel" />
        </div>
      </div>
    </td>
    <td className={cx(TABLE.td, XL_ONLY)}>
      <div className="h-3 w-[124px] rounded-md bg-bp-skel" />
    </td>
    <td className={cx(TABLE.td, MD_TD)}>
      <div className="h-3 w-[90px] rounded-md bg-bp-skel" />
    </td>
    <td className={cx(TABLE.td, XL_ONLY)}>
      <div className="h-3 w-20 rounded-md bg-bp-skel" />
    </td>
    <td className={cx(TABLE.td, MD_TD)}>
      <div className="h-[22px] w-[84px] rounded-bp-pill bg-bp-skel" />
    </td>
    <td className={cx(TABLE.td, MD_TD)}>
      <div className="ml-auto h-3 w-[84px] rounded-md bg-bp-skel" />
    </td>
    <td className={cx(TABLE.td, XL_ONLY)}>
      <div className="h-3 w-[84px] rounded-md bg-bp-skel" />
    </td>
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
    <div className="w-full md:overflow-hidden md:rounded-bp-card md:border md:border-bp-border md:bg-bp-card md:shadow-bp-card">
      {/* Mobile View - Card Layout */}
      <div className="block md:hidden">
        <div className="flex flex-col gap-2.5">
          {isLoading ? (
            [...Array(5)].map((_, i) => <MobileCardSkeleton key={i} />)
          ) : myNewOrders.length === 0 ? (
            <div className="rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
              <EmptyState icon={<Package />} title="Buyurtmalar topilmadi" className="px-5! py-10!" />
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

      {/* Desktop View - Table Layout (planshetda 4 ustun) */}
      <div className="hidden md:block">
        <div className={TABLE.wrap}>
          <table className={cx(TABLE.table, "xl:min-w-[900px]")}>
            <thead>
              <tr className={cx(TABLE.headRow, MD_ROW)}>
                <th className={cx(TABLE.th, "w-12", XL_ONLY)}>
                  #
                </th>
                <th className={cx(TABLE.th, "min-w-[180px] max-w-[250px]", MD_TH)}>
                  {t("customer")}
                </th>
                <th className={cx(TABLE.th, "whitespace-nowrap", XL_ONLY)}>
                  {t("phone")}
                </th>
                <th className={cx(TABLE.th, "min-w-[100px]", MD_TH)}>
                  {t("district")}
                </th>
                <th className={cx(TABLE.th, "min-w-[100px]", XL_ONLY)}>
                  {t("market")}
                </th>
                <th className={cx(TABLE.th, "whitespace-nowrap", MD_TH)}>
                  {t("status")}
                </th>
                <th className={cx(TABLE.th, "text-right whitespace-nowrap", MD_TH)}>
                  {t("price")}
                </th>
                <th className={cx(TABLE.th, "whitespace-nowrap", XL_ONLY)}>
                  {t("createdAt")}
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                [...Array(10)].map((_, i) => <TableRowSkeleton key={i} />)
              ) : myNewOrders.length === 0 ? (
                <tr className={cx("border-t border-bp-border", MD_ROW)}>
                  <td colSpan={8} className="max-xl:table-cell! max-xl:border-b-0! max-xl:p-0!">
                    <EmptyState icon={<Package />} title="Buyurtmalar topilmadi" />
                  </td>
                </tr>
              ) : (
                myNewOrders.map((item: any, index: number) => (
                  <tr
                    key={item.id}
                    onClick={() => navigate(`order-detail/${item.id}`)}
                    className={cx(TABLE.row, "cursor-pointer group", MD_ROW)}
                  >
                    <td className={cx(TABLE.td, "text-bp-faint tabular-nums", XL_ONLY)}>
                      {(page - 1) * limit + index + 1}
                    </td>
                    <td className={cx(TABLE.td, "max-w-[250px]", MD_TD)}>
                      <div className="flex items-center gap-2.5">
                        <IconTile icon={<User />} size="sm" tone="neutral" className="max-xl:hidden" />
                        <div className="min-w-0">
                          <span className="font-semibold text-bp-text truncate block" title={item?.customer?.name}>
                            {item?.customer?.name}
                          </span>
                          {item?.order_number != null && (
                            <span className="text-xs font-semibold text-bp-brand-ink tabular-nums max-xl:after:mx-1 max-xl:after:font-normal max-xl:after:text-bp-muted max-xl:after:content-['·']">
                              #{item.order_number}
                            </span>
                          )}
                          {/* Planshet: telefon raqam mijoz ostida (ustuni yashirin) */}
                          <span className="whitespace-nowrap text-xs text-bp-muted tabular-nums xl:hidden">
                            {formatPhone(item?.customer?.phone_number)}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className={cx(TABLE.td, "text-bp-muted whitespace-nowrap tabular-nums", XL_ONLY)}>
                      {formatPhone(item?.customer?.phone_number)}
                    </td>
                    <td className={cx(TABLE.td, "text-bp-text", MD_TD)}>
                      <span className="block truncate text-bp-text">{item?.district?.name || item?.customer?.district?.name || "-"}</span>
                      {/* Planshet: market tuman ostida (ustuni yashirin) */}
                      <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs text-bp-muted xl:hidden">
                        <Store className="size-3 shrink-0 text-bp-faint" />
                        <span className="truncate">{item?.market?.name}</span>
                      </span>
                    </td>
                    <td className={cx(TABLE.td, "text-bp-muted", XL_ONLY)}>
                      <span className="truncate block">{item?.market?.name}</span>
                    </td>
                    <td className={cx(TABLE.td, MD_TD)}>
                      <StatusBadge status={item?.status} order={item} />
                    </td>
                    <td className={cx(TABLE.td, "text-right whitespace-nowrap tabular-nums", MD_TD)}>
                      <span className="font-semibold text-bp-text">
                        {formatPrice(item?.total_price)}
                      </span>
                      <span className="text-xs font-medium text-bp-muted ml-1">so'm</span>
                      {/* Planshet: yaratilgan vaqt narx ostida (ustuni yashirin) */}
                      <span className="flex items-center justify-end gap-1.5 text-xs text-bp-muted xl:hidden">
                        <Calendar className="size-3 shrink-0 text-bp-faint" />
                        {formatDate(item?.created_at)}
                      </span>
                    </td>
                    <td className={cx(TABLE.td, "text-bp-muted whitespace-nowrap tabular-nums", XL_ONLY)}>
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
        <div className="flex justify-center pt-5 md:border-t md:border-bp-border md:py-3.5">
          <Pagination
            showSizeChanger
            current={page}
            total={total}
            pageSize={limit}
            onChange={onChange}
            className="tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center"
          />
        </div>
      )}
    </div>
  );
};

export default memo(OrderView);
