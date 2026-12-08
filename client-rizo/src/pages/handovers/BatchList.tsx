import { memo, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DatePicker, Pagination, type PaginationProps } from "antd";
import { useTranslation } from "react-i18next";
import dayjs, { type Dayjs } from "dayjs";
import {
  CalendarDays,
  FileSignature,
  Package,
  QrCode,
  RefreshCw,
  Store,
  User,
} from "../../shared/ui/icons";
import {
  useMarketHandover,
  type HandoverBatch,
} from "../../shared/api/hooks/useMarketHandover";
import { formatPhone } from "../../shared/helpers/formatPhone";
import SearchInput from "../../shared/components/search-input";
import { useDebouncedValue } from "../../shared/hooks/useDebouncedValue";
import { EmptyState } from "../../shared/ui/bp";

const PAGE_SIZE = 12;

const money = (n: number) => `${Number(n || 0).toLocaleString()} so'm`;

/** `1759700000000` → `06.10.2026 14:32` (qurilma mintaqasida). */
const momentOf = (ts: number) =>
  new Date(Number(ts)).toLocaleString(undefined, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const CardSkeleton = () => (
  <div className="flex animate-pulse flex-col gap-2.5 rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card">
    <div className="flex items-center gap-2.5">
      <div className="size-8 shrink-0 rounded-[10px] bg-bp-skel" />
      <div className="h-3.5 w-32 rounded-md bg-bp-skel" />
    </div>
    <div className="h-3 w-24 rounded-md bg-bp-skel" />
    <div className="grid grid-cols-2 gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-3 rounded-md bg-bp-skel" />
      ))}
    </div>
  </div>
);

interface Props {
  /**
   * `market` — o'z partiyalari (`my/handovers`), market filtri YO'Q;
   * `staff` — barcha marketlar (`handovers`), market nomi ko'rinadi.
   */
  mode: "market" | "staff";
}

/**
 * TOPSHIRILGAN QAYTARISHLAR — PARTIYA RO'YXATI.
 *
 * ⚠️ NEGA PARTIYA, YASSI RO'YXAT EMAS. Market omborga BIR keladi va
 * o'nlab posilkani BIRGA olib ketadi. Yassi buyurtma ro'yxati bu faktni
 * yo'qotadi: market «men falon kuni nima oldim?» degan savolga javob
 * topa olmaydi va bahs chiqqanda dalil ko'rsatolmaydi. Shuning uchun
 * ko'rinish «topshirilgan pochta» naqshini ko'chiradi — KARTA GRID
 * (`old-mails`), har karta bitta topshirish partiyasi.
 *
 * ⚠️ Kun yorlig'ini SERVER beradi (`day`), klient hisoblamaydi: qurilma
 * soati boshqa mintaqada bo'lsa kechqurun topshirilgan partiya ertangi
 * kunga tushib ketardi.
 */
function BatchList({ mode }: Props) {
  const navigate = useNavigate();
  const { t } = useTranslation("marketReturns");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const debouncedSearch = useDebouncedValue(search, 400);

  const { getMyHandovers, getHandovers } = useMarketHandover();

  const params = useMemo(
    () => ({
      page,
      limit,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      // ⚠️ `YYYY-MM-DD` — server uni TOSHKENT kunining boshi/oxiriga
      // keltiradi (`toUzbekistanTimestamp`), epoch yuborilmaydi.
      ...(range?.[0] ? { from: range[0].format("YYYY-MM-DD") } : {}),
      ...(range?.[1] ? { to: range[1].format("YYYY-MM-DD") } : {}),
    }),
    [page, limit, debouncedSearch, range],
  );

  const isMarket = mode === "market";
  // ⚠️ Ikkala hook ham CHAQIRILADI (React qoidasi), lekin faqat biri
  // yoqiladi — aks holda market `handovers` ga 403 so'rov yuborardi.
  const mine = getMyHandovers(params, isMarket);
  const all = getHandovers(params, !isMarket);
  const query = isMarket ? mine : all;

  /**
   * ⚠️ `useMemo` SHART: `?? []` har renderda YANGI massiv beradi va
   * pastdagi kun-guruhlash `useMemo` si har renderda qayta hisoblanardi
   * (`HandoverSession` dagi `orders` bilan ayni saboq).
   */
  const batches = useMemo(() => query.data?.batches ?? [], [query.data]);
  const total = Number(query.data?.total_batches ?? 0);

  const onChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    setPage(newPage);
    if (newLimit && newLimit !== limit) setLimit(newLimit);
  };

  /**
   * KUN BO'YICHA GURUHLASH — ekranda sana sarlavhasi bilan.
   *
   * Server allaqachon `handed_at DESC` bo'yicha saralaydi, shuning uchun
   * ketma-ket bir xil kunlarni yig'ish kifoya (qayta saralash YO'Q —
   * u sahifalash tartibini buzardi).
   */
  const days = useMemo(() => {
    const out: Array<{ day: string; items: HandoverBatch[] }> = [];
    for (const b of batches) {
      const last = out[out.length - 1];
      if (last && last.day === b.day) last.items.push(b);
      else out.push({ day: b.day, items: [b] });
    }
    return out;
  }, [batches]);

  return (
    <div className="flex flex-col gap-4 text-bp-text">
      {/* Partiya tushunchasi ravshan emas — bir qatorlik izoh qoladi. */}
      <p className="m-0 text-[13px] text-bp-muted">
        {t("historySubtitle")}
      </p>

      {/* ─────── Filtr ─────── */}
      {/*
        ⚠️ QIDIRUV MINIMAL KENGLIKKA EGA. Avval u `flex-1` edi, ya'ni
        asosi 0 — sana tanlagich o'z tabiiy kengligini talab qilgani
        uchun qidiruv qisilib, bir-ikki harf sig'adigan darajaga
        tushib qolardi. Endi `min-w` bor: joy yetmasa qator O'RALADI
        va sana tanlagich pastga tushadi, qidiruv esa o'qiladigan
        kenglikda qoladi.

        Telefonda (dizayn): qidiruv + yangilash bir qatorda, sana
        oralig'i keyingi qatorda to'liq enida (`order` bilan).
      */}
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchInput
          className="min-w-[220px] flex-1 md:max-w-[340px]"
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          loading={query.isFetching && search !== debouncedSearch}
          placeholder={isMarket ? t("searchOrders") : t("searchBatches")}
        />
        <DatePicker.RangePicker
          value={range as [Dayjs, Dayjs] | null}
          onChange={(v) => {
            setRange(v as [Dayjs | null, Dayjs | null] | null);
            setPage(1);
          }}
          format="DD.MM.YYYY"
          placeholder={[t("filterFrom"), t("filterTo")]}
          // Telefonda butun qatorni egallaydi — siqilib ketmasin.
          className="h-10 w-full min-w-[250px] max-md:order-2 md:w-auto"
          // Kelajakdagi kun tanlab bo'lmaydi — partiya hali yo'q.
          disabledDate={(d) => d && d.isAfter(dayjs(), "day")}
        />
        {/* Filtr aktiv bo'lganda tozalash — `old-mails` naqshi. */}
        {(search || range?.[0] || range?.[1]) && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setRange(null);
              setPage(1);
            }}
            className="bp-focus flex h-10 shrink-0 cursor-pointer items-center rounded-bp-ctl border border-bp-line bg-bp-card px-4 text-sm font-semibold text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip max-md:order-2"
          >
            {t("filterReset")}
          </button>
        )}
        <button
          type="button"
          aria-label={t("refresh")}
          title={t("refresh")}
          onClick={() => void query.refetch()}
          className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip max-md:order-1"
        >
          <RefreshCw
            className={`size-4 ${query.isFetching ? "animate-spin" : ""}`}
          />
        </button>
      </div>

      {/* ─────── Partiyalar ─────── */}
      {query.isLoading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
          {[...Array(8)].map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : batches.length === 0 ? (
        <div className="rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
          <EmptyState
            icon={<Package />}
            title={t("emptyHistory")}
            description={t("emptyHistoryHint")}
          />
        </div>
      ) : (
        days.map((group) => (
          <div key={group.day} className="flex flex-col gap-2.5">
            {/* Kun sarlavhasi — «istagan kuni» talabi aynan shu. */}
            <div className="flex items-center gap-2">
              <CalendarDays className="size-4 shrink-0 text-bp-brand-ink" />
              <span className="text-sm font-bold tabular-nums text-bp-text">
                {dayjs(group.day).format("DD.MM.YYYY")}
              </span>
              <span className="text-xs text-bp-muted">
                {t("parcelsCount", {
                  count: group.items.reduce((s, b) => s + b.parcel_count, 0),
                })}
              </span>
              <span className="h-px flex-1 bg-bp-border" />
            </div>

            <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
              {group.items.map((b) => (
                <button
                  key={b.session_id}
                  type="button"
                  onClick={() => navigate(`/handovers/${b.session_id}`)}
                  className="bp-focus flex cursor-pointer flex-col gap-2.5 rounded-bp-card border border-bp-border bg-bp-card p-4 text-left text-bp-text shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover active:scale-[0.99]"
                >
                  {/* Xodim ekranida MARKET nomi birinchi; market o'z
                      ekranida uni bilmaydi — vaqt birinchi bo'ladi. */}
                  {!isMarket && (
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                        <Store className="size-4" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <div className="truncate font-semibold text-bp-text">
                          {b.market_name || "—"}
                        </div>
                        <div className="truncate text-xs tabular-nums text-bp-muted">
                          {formatPhone(b.market_phone)}
                        </div>
                      </div>
                    </div>
                  )}

                  <div
                    className="text-[13px] tabular-nums text-bp-muted"
                    title={t("handedAt")}
                  >
                    {momentOf(b.handed_at)}
                  </div>

                  <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 text-[13px]">
                    <span className="font-semibold text-bp-text">
                      {t("parcelsCount", { count: b.parcel_count })}
                    </span>
                    <span className="text-right font-semibold tabular-nums text-bp-text">
                      {money(b.total_price)}
                    </span>
                    <span className="text-xs text-bp-muted">
                      {t("pcs", { count: b.item_count })}
                    </span>
                    {b.replacement_count > 0 && (
                      <span className="text-right text-xs font-semibold text-amber-800 dark:text-amber-300">
                        {t("replacementReturns", {
                          count: b.replacement_count,
                        })}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Offline akt — market tasdig'isiz topshirilgan;
                        hisobotda ham AJRATIB ko'rsatiladi. */}
                    {b.channel === "offline" ? (
                      <span
                        className="inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-bp-pill bg-amber-100 px-2 text-xs font-semibold text-amber-800 md:text-xs dark:bg-amber-500/15 dark:text-amber-300"
                        title={b.override_reason ?? undefined}
                      >
                        <FileSignature className="size-3 shrink-0" />
                        {t("channelOffline")}
                      </span>
                    ) : (
                      <span className="inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-bp-pill bg-green-100 px-2 text-xs font-semibold text-green-700 md:text-xs dark:bg-green-500/15 dark:text-green-300">
                        <QrCode className="size-3 shrink-0" />
                        {t("channelWeb")}
                      </span>
                    )}
                    {b.staff_name && (
                      <span
                        className="inline-flex items-center gap-1 text-xs text-bp-muted"
                        title={t("batchStaff")}
                      >
                        <User className="size-3 shrink-0" />
                        {b.staff_name}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))
      )}

      {total > 0 && (
        <div className="flex justify-center py-1.5">
          <Pagination
            current={page}
            pageSize={limit}
            total={total}
            onChange={onChange}
            showSizeChanger
            pageSizeOptions={["12", "24", "48"]}
            className="tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center"
          />
        </div>
      )}
    </div>
  );
}

export default memo(BatchList);
