import { Fragment, memo, useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Pagination, type PaginationProps } from "antd";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Warehouse,
} from "../../shared/ui/icons";
import {
  useMarketHandover,
  type ConsentSession,
} from "../../shared/api/hooks/useMarketHandover";
import { useApiNotification } from "../../shared/hooks/useApiNotification";
import { useDebouncedValue } from "../../shared/hooks/useDebouncedValue";
import { formatPhone } from "../../shared/helpers/formatPhone";
import SearchInput from "../../shared/components/search-input";
import { summarizeProducts } from "../../shared/lib/orderProducts";
import {
  formatMoment,
  returnAgeTone,
} from "../../shared/lib/returnStage";
import ReplacementBadge from "../../shared/components/replacement-badge";
import {
  EmptyState,
  PageHeader,
  TABLE,
  TONE_SOFT,
  cx,
} from "../../shared/ui/bp";
import ConsentModal from "./ConsentModal";
import BatchList from "../handovers/BatchList";

const PAGE_SIZE = 20;

const money = (n?: number | null) =>
  `${Number(n ?? 0).toLocaleString("uz-UZ")} so'm`;

/**
 * «Okean» ko'rinish bo'laklari (dizayn «MkReturns»): holat yorlig'i 22 px
 * pill, jadval katagi gorizontal 10 px, statistika kartasi.
 */
const CHIP =
  "inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold";
const TH = "h-10 whitespace-nowrap px-2.5 font-semibold";
const TD = "px-2.5 py-3";
const STAT =
  "flex min-w-0 flex-col gap-1 rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card md:px-[18px] md:py-4";
const STAT_LABEL = "text-xs uppercase tracking-[0.08em] text-bp-muted";
const STAT_VALUE =
  "whitespace-nowrap text-[22px] font-bold tracking-[-0.02em] tabular-nums text-bp-text md:text-2xl";

/**
 * Planshet (768–1023): jadval 5 ustun — telefon mijoz ostida; mahsulot,
 * sanalar va izoh qator ostidagi ikkinchi satrda (dizayn «MkReturnsTab»).
 * `index.css` dagi eski `@media (max-width: 900px)` qoidasi jadvalni
 * kartaga aylantiradi (th yashiriladi, td grid bo'ladi) — shu yerda `!`
 * bilan oddiy jadval ko'rinishi qaytariladi.
 */
const MD_ROW = "max-lg:border-b-0!";
const MD_TH = "max-lg:table-cell!";
const MD_TD =
  "max-lg:table-cell! max-lg:border-b-0! max-lg:px-2.5! max-lg:py-3!";
const MD_TD_DETAIL =
  "max-lg:table-cell! max-lg:border-b-0! max-lg:px-2.5! max-lg:pb-3! max-lg:pt-0!";
const LG_ONLY = "max-lg:hidden!";

/**
 * Yosh bo'yicha rang — market "qancha vaqt bizda turgan"ini KO'Z BILAN
 * ko'rishi kerak. Sinflar LITERAL (Tailwind shablondan sinf yasamaydi).
 */
const TableRowSkeleton = () => (
  <tr className={cx("animate-pulse border-t border-bp-border", MD_ROW)}>
    {[...Array(9)].map((_, i) => (
      <td
        key={i}
        className={cx(TD, "h-14", [2, 4, 6, 8].includes(i) ? LG_ONLY : MD_TD)}
      >
        <div className="h-3.5 w-full rounded-md bg-bp-skel" />
      </td>
    ))}
  </tr>
);

const MobileCardSkeleton = () => (
  <div className="flex animate-pulse flex-col gap-2.5 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 shadow-bp-card">
    <div className="flex items-center justify-between">
      <div className="h-4 w-32 rounded-md bg-bp-skel" />
      <div className="h-4 w-20 rounded-md bg-bp-skel" />
    </div>
    <div className="flex gap-1.5">
      <div className="h-[22px] w-28 rounded-bp-pill bg-bp-skel" />
      <div className="h-[22px] w-14 rounded-bp-pill bg-bp-skel" />
    </div>
    <div className="grid grid-cols-2 gap-2">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-3 rounded-md bg-bp-skel" />
      ))}
    </div>
  </div>
);

/**
 * MARKET — MARKAZDA TURGAN QAYTARISHLAR.
 *
 * ⚠️ TELEFON BIRINCHI. Market QR'ni amalda TELEFONDAN ko'rsatadi — shuning
 * uchun telefonda karta ro'yxati (`md:hidden`), asosiy tugma butun
 * kenglikda va yuqorida, telefon raqami `tel:` havolasi. Planshet va
 * kompyuterda «Okean» jadvali (`hidden md:block`; planshetda ixcham).
 *
 * ⚠️ NEGA BU SAHIFA BOR. Avval bekor qilingan posilka markaz uni qabul
 * qilgan zahoti "yopilgan" bo'lib ketardi va market HECH NARSANI
 * tasdiqlamasdi — mol omborda turgan bo'lsa ham.
 */
function MarketReturns() {
  const { t } = useTranslation("marketReturns");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 400);
  const [modalOpen, setModalOpen] = useState(false);
  /**
   * TAB: markazda kutayotganlar yoki MEN OLGANLARIM.
   *
   * ⚠️ Alohida sahifa EMAS, tab: market uchun bu ikkisi BITTA ish —
   * «nima kutyapti» va «nima oldim». Ikki menyu bandi qo'shsak
   * telefonda (7 ta ikonka) joy yetmasdi.
   *
   * ⚠️ HOLAT URL DA, `useState` da EMAS. Partiya ichiga kirib
   * «Orqaga» bosilganda komponent QAYTA MOUNT bo'ladi va mahalliy
   * holat boshlang'ich qiymatga qaytardi — ya'ni «Olganlarim» dan
   * kirgan odam «Markazda» tabiga tushib qolardi. URL da bo'lsa
   * brauzer uni tarix bilan birga tiklaydi.
   *
   * ⚠️ `replace: true` — tab almashtirish tarixga YANGI yozuv
   * qo'shmaydi, aks holda «Orqaga» avval tabni qaytarib, keyingina
   * sahifadan chiqardi.
   */
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: "awaiting" | "history" =
    searchParams.get("tab") === "history" ? "history" : "awaiting";
  const setTab = useCallback(
    (next: "awaiting" | "history") => {
      const params = new URLSearchParams(searchParams);
      if (next === "awaiting") params.delete("tab");
      else params.set("tab", next);
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams],
  );
  const [session, setSession] = useState<ConsentSession | null>(null);

  const { getMyReturns, getMyReturnCounts, getConsentStatus, createConsent } =
    useMarketHandover();
  const { handleApiError } = useApiNotification();

  const params = useMemo(
    () => ({
      page,
      limit,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    }),
    [page, limit, debouncedSearch],
  );

  const { data, isLoading, isFetching, refetch } = getMyReturns(params);
  const { data: counts } = getMyReturnCounts();
  /**
   * RUXSAT HOLATI — faqat modal ochiq bo'lganda so'raladi.
   *
   * ⚠️ QR BIR MARTALIK: xodim skanerlashi bilan o'ladi. Polling bo'lmasa
   * market yaroqsiz QR'ni ko'rsatib turardi.
   */
  const { data: consentStatus } = getConsentStatus(modalOpen);

  const requestConsent = useCallback(() => {
    setModalOpen(true);
    createConsent.mutate(undefined, {
      onSuccess: (res) => setSession(res),
      onError: (err) => {
        setModalOpen(false);
        handleApiError(err, t("toastConsentFailed"));
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setSession(null);
    // Topshirilgan posilkalar ro'yxatdan chiqsin (sonlar ham yangilanadi).
    void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const orders = data?.orders ?? [];
  const total = Number(data?.total ?? 0);
  const awaiting = Number(counts?.awaiting ?? 0);
  const oldestDays = Number(counts?.oldest_age_days ?? 0);
  const emptyText = debouncedSearch.trim()
    ? t("emptySearch")
    : t("emptyMarket");

  const onChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    setPage(newPage);
    if (newLimit && newLimit !== limit) setLimit(newLimit);
  };

  const deliverLabel = (where?: string | null) =>
    where === "center" ? t("deliverCenter") : t("deliverAddress");

  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* ─────── Sarlavha ─────── */}
      <PageHeader
        icon={<Warehouse />}
        title={t("marketTitle")}
        subtitle={t("marketSubtitle")}
      />

      {/* ─────── Tablar ─────── */}
      <div className="flex gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1">
        {(["awaiting", "history"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            // ⚠️ `whitespace-nowrap` — uzun nom ikkinchi qatorga tushib,
            // tab paneli qalinlashib ketardi.
            className={`bp-focus flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-3.5 text-sm font-semibold transition md:h-[38px] ${
              tab === key
                ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                : "text-bp-muted hover:text-bp-text"
            }`}
          >
            {key === "awaiting" ? t("tabAwaiting") : t("tabHistory")}
            {key === "awaiting" && awaiting > 0 && (
              <span className={cx("inline-flex h-5 min-w-5 items-center justify-center rounded-bp-pill px-1.5 text-xs font-semibold tabular-nums", TONE_SOFT.amber)}>
                {awaiting}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "history" ? (
        <BatchList mode="market" />
      ) : (
      <>
      {/*
        ASOSIY AMAL — telefonda BUTUN KENGLIKDA va yuqorida.
        ⚠️ Market shu tugmani bosib QR'ni xodimga ko'rsatadi; u ro'yxatning
        pastida yoki kichik bo'lsa, odam uni telefonda izlab yurardi.
      */}
      <Button
        type="primary"
        size="large"
        block
        className="h-12! text-[15px]! font-semibold! enabled:shadow-bp-brand! md:h-10! md:w-auto! md:self-start md:text-sm!"
        icon={<ShieldCheck className="size-4 max-md:size-[18px]" />}
        disabled={awaiting === 0}
        loading={createConsent.isPending && modalOpen}
        onClick={requestConsent}
      >
        {t("consentCta")}
      </Button>

      {/* ─────── Xulosa ─────── */}
      {/* ⚠️ Uchinchi «Qanday olinadi» plitkasi OLIB TASHLANDI: ko'rsatma
          har kirganda takrorlanib, asosiy raqamlarni pastga surardi. */}
      <div className="grid grid-cols-2 gap-2.5 md:gap-4">
        <div className={STAT}>
          <div className={STAT_LABEL}>
            {t("statAtCenter")}
          </div>
          <div className={STAT_VALUE}>
            {t("pcs", { count: awaiting })}
          </div>
        </div>
        <div className={STAT}>
          <div className={STAT_LABEL}>
            {t("statOldest")}
          </div>
          <div className="flex items-center gap-2">
            <span className={STAT_VALUE}>
              {t("days", { count: oldestDays })}
            </span>
            {oldestDays >= 7 && (
              <AlertTriangle className="size-5 shrink-0 text-bp-danger" />
            )}
          </div>
        </div>
      </div>

      {/* ─────── Qidiruv ─────── */}
      <div className="flex items-center gap-2">
        <SearchInput
          className="min-w-0 flex-1 md:max-w-[380px]"
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          // Debounce 400ms — spinner kutish BORLIGINI ko'rsatadi, aks holda
          // yozib bo'lgach ro'yxat «qotgan» ko'rinadi.
          loading={isFetching && search !== debouncedSearch}
          placeholder={t("searchOrders")}
        />
        <button
          type="button"
          aria-label={t("refresh")}
          title={t("refresh")}
          onClick={() => void refetch()}
          className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg max-md:size-12"
        >
          <RefreshCw
            className={`size-4 max-md:size-[18px] ${isFetching ? "animate-spin" : ""}`}
          />
        </button>
      </div>

      {/* ─────── Mobil: karta ro'yxati ─────── */}
      <div className="flex flex-col gap-2.5 md:hidden">
        {isLoading ? (
          [...Array(4)].map((_, i) => <MobileCardSkeleton key={i} />)
        ) : orders.length === 0 ? (
          <div className="rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
            <EmptyState icon={<Warehouse />} title={emptyText} className="py-12!" />
          </div>
        ) : (
          orders.map((o) => (
            <div
              key={o.id}
              className="flex flex-col gap-2 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 text-bp-text shadow-bp-card"
            >
              {/* ISM birinchi, yorliq raqami ostida — market posilkani
                  raqamdan emas, MIJOZdan eslaydi. */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="truncate text-base font-bold text-bp-text">
                    {o.customer_name || "—"}
                  </div>
                  <div className="text-xs tabular-nums text-bp-muted">
                    #{o.order_number}
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap pt-px text-base font-bold tabular-nums text-bp-text">
                  {money(o.total_price)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className={cx(CHIP, TONE_SOFT.sky)}>
                  {t("statAtCenter")}
                </span>
                <span
                  className={`${CHIP} tabular-nums ${returnAgeTone(o.age_days)}`}
                  title={t("ageHint")}
                >
                  {t("days", { count: o.age_days })}
                </span>
                <ReplacementBadge order={o} />
                {o.escalated && (
                  <span className={cx(CHIP, TONE_SOFT.red)}>
                    <AlertTriangle className="size-3 shrink-0" />
                    {t("overdue")}
                  </span>
                )}
              </div>

              {/* ⚠️ TELEFON KATTA va bosiladigan: market mijozga aynan shu
                  yerdan qo'ng'iroq qiladi, kichik shrift xato o'qiladi. */}
              {o.customer_phone && (
                <div className="border-t border-bp-border pt-1.5">
                  <a
                    href={`tel:${o.customer_phone}`}
                    className="inline-flex min-h-11 items-center gap-2 text-lg font-bold tabular-nums text-bp-brand-ink"
                  >
                    <Phone className="size-4 shrink-0 text-bp-ok" />
                    {formatPhone(o.customer_phone)}
                  </a>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-bp-muted">
                {(o.region_name || o.district_name) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                    {[o.region_name, o.district_name]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                )}
                {o.where_deliver && (
                  <span>
                    {deliverLabel(o.where_deliver)}
                  </span>
                )}
                <span className="tabular-nums text-bp-faint">
                  {t("pcs", { count: Number(o.product_quantity ?? 0) })}
                </span>
              </div>

              {/* MAHSULOT — market nima olib ketishini oldindan biladi. */}
              {(() => {
                const p = summarizeProducts(o.items, o.product_quantity);
                return (
                  <div
                    className="flex flex-wrap items-center gap-1.5 text-[13px] text-bp-text"
                    title={p.nameless ? t("noProductName") : p.fullText}
                  >
                    {p.nameless ? (
                      <span className="text-bp-muted">
                        {t("pcs", { count: p.totalQuantity })}
                      </span>
                    ) : (
                      p.visible.map((it) => (
                        <span
                          key={it.name}
                          className="min-w-0 max-w-full truncate rounded-bp-seg bg-bp-sub px-2.5 py-1"
                        >
                          {it.name}{" "}
                          <span className="text-xs text-bp-muted">
                            x{it.quantity}
                          </span>
                        </span>
                      ))
                    )}
                    {p.hiddenCount > 0 && (
                      <span className="px-1.5 text-xs text-bp-muted">
                        {t("moreProducts", { count: p.hiddenCount })}
                      </span>
                    )}
                  </div>
                );
              })()}

              <div className="flex flex-col gap-0.5 text-xs tabular-nums text-bp-muted">
                <span title={t("centerReceivedHint")}>
                  {t("colReceived")}: {formatMoment(o.center_received_at)}
                </span>
                <span>
                  {t("colCreated")}: {formatMoment(o.created_at)}
                </span>
                {o.comment && (
                  <p
                    className="m-0 line-clamp-2 italic"
                    title={o.comment}
                  >
                    «{o.comment}»
                  </p>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* ─────── Desktop: jadval ─────── */}
      <div className="hidden overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card md:block">
        <div className={TABLE.wrap}>
          <table className={TABLE.table}>
            <thead>
              <tr className={cx(TABLE.headRow, MD_ROW)}>
                <th className={cx(TH, "w-11", MD_TH)}>
                  {t("colIndex")}
                </th>
                <th className={cx(TH, MD_TH)}>
                  {t("colCustomer")}
                </th>
                <th className={cx(TH, LG_ONLY)}>
                  {t("colPhone")}
                </th>
                <th className={cx(TH, MD_TH)}>
                  {t("colAddress")}
                </th>
                <th
                  className={cx(TH, LG_ONLY)}
                  title={t("productsHint")}
                >
                  {t("colProduct")}
                </th>
                <th className={cx(TH, "text-right", MD_TH)}>
                  {t("colPrice")}
                </th>
                <th className={cx(TH, LG_ONLY)}>
                  {t("colReceived")}
                </th>
                <th className={cx(TH, MD_TH)}>
                  {t("colStage")}
                </th>
                <th className={cx(TH, LG_ONLY)}>
                  {t("colCreated")}
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                [...Array(8)].map((_, i) => <TableRowSkeleton key={i} />)
              ) : orders.length === 0 ? (
                <tr className={cx("border-t border-bp-border", MD_ROW)}>
                  <td colSpan={9} className={MD_TD}>
                    <EmptyState icon={<Warehouse />} title={emptyText} className="py-12!" />
                  </td>
                </tr>
              ) : (
                orders.map((o, index) => (
                  <Fragment key={o.id}>
                  <tr
                    className={cx(TABLE.row, "align-top", MD_ROW)}
                  >
                    {/* Tartib raqami — buyurtma raqami EMAS (u ism ostida). */}
                    <td className={cx(TD, "tabular-nums text-bp-faint!", MD_TD)}>
                      {(page - 1) * limit + index + 1}
                    </td>
                    <td className={cx(TD, MD_TD)}>
                      <div className="flex min-w-0 flex-col items-start gap-0.5">
                        <span className="block whitespace-nowrap font-semibold text-bp-text">
                          {o.customer_name || "—"}
                        </span>
                        {/* Yorliq raqami ism OSTIDA — xodim ikkisini birga
                            o'qiydi, alohida ustun esa jadvalni cho'zardi. */}
                        <span className="text-xs tabular-nums text-bp-muted">
                          #{o.order_number}
                        </span>
                        {/* Planshet: TELEFON ustuni yo'q — raqam ism ostida. */}
                        {o.customer_phone && (
                          <a
                            href={`tel:${o.customer_phone}`}
                            className="whitespace-nowrap text-[15px] font-semibold tabular-nums text-bp-brand-ink hover:underline lg:hidden"
                          >
                            {formatPhone(o.customer_phone)}
                          </a>
                        )}
                        <ReplacementBadge order={o} className="mt-0.5" />
                      </div>
                    </td>
                    {/* Telefon KATTA: market mijozga qo'ng'iroq qilish uchun
                        ekrandan o'qiydi, kichik shriftda xato o'qiladi. */}
                    <td className={cx(TD, "whitespace-nowrap", LG_ONLY)}>
                      {o.customer_phone ? (
                        <a
                          href={`tel:${o.customer_phone}`}
                          className="text-base font-semibold tabular-nums text-bp-brand-ink hover:underline"
                        >
                          {formatPhone(o.customer_phone)}
                        </a>
                      ) : (
                        <span className="text-bp-faint">—</span>
                      )}
                    </td>
                    <td className={cx(TD, MD_TD)}>
                      <div className="text-[13px] font-semibold text-bp-text">
                        {o.region_name || "—"}
                      </div>
                      <div className="text-xs text-bp-muted">
                        {o.district_name || "—"}
                      </div>
                      <div className="text-xs text-bp-faint">
                        {deliverLabel(o.where_deliver)}
                      </div>
                    </td>
                    {/* MAHSULOT — market nima olib ketishini oldindan biladi. */}
                    <td className={cx(TD, "max-w-[180px]", LG_ONLY)}>
                      {(() => {
                        const p = summarizeProducts(o.items, o.product_quantity);
                        if (p.nameless) {
                          return (
                            <span
                              className="text-bp-faint"
                              title={t("noProductName")}
                            >
                              {t("pcs", { count: p.totalQuantity })}
                            </span>
                          );
                        }
                        return (
                          <div className="flex min-w-0 flex-col gap-0.5" title={p.fullText}>
                            {p.visible.map((it) => (
                              <div
                                key={it.name}
                                className="truncate text-[13px] text-bp-text"
                              >
                                {it.name}
                                <span className="ml-1 text-xs text-bp-muted">
                                  x{it.quantity}
                                </span>
                              </div>
                            ))}
                            {p.hiddenCount > 0 && (
                              <div className="text-xs text-bp-muted">
                                {t("moreProducts", { count: p.hiddenCount })}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className={cx(TD, TABLE.num, MD_TD)}>
                      <div className="font-bold text-bp-text">{money(o.total_price)}</div>
                      <div className="text-xs text-bp-faint">
                        {t("pcs", { count: Number(o.product_quantity ?? 0) })}
                      </div>
                    </td>
                    <td className={cx(TD, "whitespace-nowrap text-[13px] tabular-nums text-bp-muted", LG_ONLY)}>
                      {formatMoment(o.center_received_at)}
                    </td>
                    <td className={cx(TD, MD_TD)}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={cx(CHIP, TONE_SOFT.sky)}>
                          {t("statAtCenter")}
                        </span>
                        <span
                          className={`${CHIP} tabular-nums ${returnAgeTone(o.age_days)}`}
                          title={t("ageHint")}
                        >
                          {t("days", { count: o.age_days })}
                        </span>
                        {o.escalated && (
                          <span className={cx(CHIP, TONE_SOFT.red)}>
                            <AlertTriangle className="size-3 shrink-0" />
                            {t("overdue")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={cx(TD, "max-w-[160px] text-xs text-bp-muted", LG_ONLY)}>
                      <div className="whitespace-nowrap tabular-nums">
                        {formatMoment(o.created_at)}
                      </div>
                      {o.comment && (
                        <div className="line-clamp-2 italic leading-snug" title={o.comment}>
                          «{o.comment}»
                        </div>
                      )}
                    </td>
                  </tr>
                  {/* Planshet: yashirilgan ustunlar (mahsulot, sanalar,
                      izoh) yo'qolmasin — qator ostidagi ikkinchi satrda. */}
                  <tr className={cx("align-top lg:hidden", MD_ROW)}>
                    <td className={MD_TD_DETAIL} />
                    <td colSpan={4} className={cx("px-2.5 pb-3", MD_TD_DETAIL)}>
                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-bp-muted">
                        {(() => {
                          const p = summarizeProducts(o.items, o.product_quantity);
                          return (
                            <span
                              className="inline-flex flex-wrap items-center gap-1.5"
                              title={p.nameless ? t("noProductName") : p.fullText}
                            >
                              {p.nameless
                                ? t("pcs", { count: p.totalQuantity })
                                : p.visible.map((it) => (
                                    <span
                                      key={it.name}
                                      className="rounded-bp-seg bg-bp-sub px-2 py-0.5 text-bp-text"
                                    >
                                      {it.name}{" "}
                                      <span className="text-bp-muted">
                                        x{it.quantity}
                                      </span>
                                    </span>
                                  ))}
                              {p.hiddenCount > 0 && (
                                <span>
                                  {t("moreProducts", { count: p.hiddenCount })}
                                </span>
                              )}
                            </span>
                          );
                        })()}
                        <span
                          className="whitespace-nowrap tabular-nums"
                          title={t("centerReceivedHint")}
                        >
                          {t("colReceived")}: {formatMoment(o.center_received_at)}
                        </span>
                        <span className="whitespace-nowrap tabular-nums">
                          {t("colCreated")}: {formatMoment(o.created_at)}
                        </span>
                        {o.comment && (
                          <i title={o.comment}>«{o.comment}»</i>
                        )}
                      </div>
                    </td>
                  </tr>
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─────── Sahifalash ─────── */}
      {total > 0 && (
        <div className="flex justify-center py-1.5">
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

      </>
      )}

      <ConsentModal
        open={modalOpen}
        onClose={closeModal}
        session={session}
        loading={createConsent.isPending}
        onRegenerate={requestConsent}
        status={consentStatus ?? null}
      />
    </div>
  );
}

export default memo(MarketReturns);
