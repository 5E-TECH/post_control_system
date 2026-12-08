import { memo, useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ChevronLeft,
  TrendingUp,
  TrendingDown,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Loader2,
  Eye,
  EyeOff,
  Store,
  CircleMinus,
  CirclePlus,
  Search,
  X,
  Download,
  CreditCard,
} from "../../../../shared/ui/icons";
import { Select, DatePicker, Pagination, message } from "antd";
import TextArea from "antd/es/input/TextArea";
import dayjs from "dayjs";
import type { AxiosError } from "axios";
import { useCashBox } from "../../../../shared/api/hooks/useCashbox";
import { useMarket } from "../../../../shared/api/hooks/useMarket/useMarket";
import { SELECT_POPUP_CLS } from "../../../../shared/ui/select-styles";
import Popup from "../../../../shared/ui/Popup";
import { Button, Card, TONE_SOFT } from "../../../../shared/ui/bp";
import CustomCalendar from "../../../../shared/components/customDate";
import {
  blobErrorMessage,
  downloadFile,
} from "../../../../shared/helpers/download-file";

const { RangePicker } = DatePicker;

const KIND = {
  income: { label: "Kirim", pos: true },
  expense: { label: "Chiqim", pos: false },
  transfer_in: { label: "O'tkazma (kirim)", pos: true },
  transfer_out: { label: "O'tkazma (chiqim)", pos: false },
  convert_in: { label: "Naqddan", pos: true },
  convert_out: { label: "Naqdga", pos: false },
} as const;

const fmt = (n: number) => Number(n || 0).toLocaleString("uz-UZ");
const parseAmount = (s: string) => Number(String(s).replace(/\D/g, "")) || 0;
const apiMsg = (e: unknown, fallback: string) => {
  const err = e as AxiosError<{ message?: string; error?: string }>;
  return (
    err?.response?.data?.message || err?.response?.data?.error || fallback
  );
};

const formatDate = (ts: number) => {
  const d = new Date(Number(ts));
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  const time = d.toLocaleTimeString("uz-UZ", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (d.toDateString() === today.toDateString())
    return { primary: time, secondary: "Bugun" };
  if (d.toDateString() === y.toDateString())
    return { primary: time, secondary: "Kecha" };
  return { primary: d.toLocaleDateString("uz-UZ"), secondary: time };
};

type ModalType = null | "market" | "spend" | "fill";

const CardDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { getCardLedger, createPaymentMarket, cashboxSpand, cashboxFill } =
    useCashBox();
  const { getMarkets } = useMarket();

  // ===== Sana oralig'i filtri + sahifalash =====
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Sana faqat ikkala chegara ham tanlangandagina serverga yuboriladi
  // (backend ledger filtri fromDate + toDate juftligini talab qiladi).
  const ledgerParams: {
    fromDate?: string;
    toDate?: string;
    page: number;
    limit: number;
  } = { page, limit: 50 };
  if (from && to) {
    ledgerParams.fromDate = from;
    ledgerParams.toDate = to;
  }

  const setRange = (nextFrom: string, nextTo: string) => {
    setFrom(nextFrom);
    setTo(nextTo);
    setPage(1);
  };

  const { data, isFetching, refetch } = getCardLedger(
    id || null,
    ledgerParams,
    !!id,
  );
  const [show, setShow] = useState(true);

  const card = data?.data?.card;
  const rows: any[] = data?.data?.rows || [];
  const s = data?.data?.summary || {};
  const pagination = data?.data?.pagination || {
    total: rows.length,
    page: 1,
    limit: 50,
    totalPages: 1,
  };

  // Excel eksport — joriy sana oralig'ini hurmat qiladi. Sana tanlanmasa —
  // kartaning butun tarixi eksport qilinadi.
  const handleExportExcel = async () => {
    if (!id) return;
    try {
      setIsExporting(true);

      const safeName = (card?.name || "karta").replace(/\s+/g, "_");
      const periodPart =
        from && to ? (from === to ? from : `${from}-${to}`) : "umumiy";

      // ⚠️ Xom `fetch` emas — axios. 401 da avtomatik refresh ishlaydi.
      await downloadFile(
        `cashbox/cards/${id}/ledger/export`,
        from && to ? { fromDate: from, toDate: to } : undefined,
        `karta-${safeName}-${periodPart}.xlsx`,
      );

      message.success("Excel fayl yuklandi!");
    } catch (e) {
      // ⚠️ Blob javobida `e.response.data.message` HAR DOIM undefined —
      // xato tanasi ham Blob bo'ladi. Helper uni matnga o'girib o'qiydi.
      message.error(await blobErrorMessage(e, "Excel yuklab olishda xatolik!"));
    } finally {
      setIsExporting(false);
    }
  };
  const totalIn =
    (s.real_income || 0) + (s.transfer_in || 0) + (s.convert_in || 0);
  const totalOut =
    (s.real_expense || 0) + (s.transfer_out || 0) + (s.convert_out || 0);

  // ===== Amallar (shu karta ichidan) =====
  const [modal, setModal] = useState<ModalType>(null);
  const [amount, setAmount] = useState("");
  const [comment, setComment] = useState("");
  const [market, setMarket] = useState<string | undefined>();
  const [marketSearch, setMarketSearch] = useState("");

  const { data: marketData } = getMarkets(modal === "market", {
    search: marketSearch,
    limit: 0,
  });

  const closeModal = () => {
    setModal(null);
    setAmount("");
    setComment("");
    setMarket(undefined);
    setMarketSearch("");
  };

  const onDone = (msg: string) => {
    message.success(msg);
    closeModal();
    refetch();
  };
  const onErr = (e: unknown) => message.error(apiMsg(e, "Xatolik yuz berdi"));

  const handleMarketPay = () => {
    const amt = parseAmount(amount);
    if (!market || amt <= 0) return;
    createPaymentMarket.mutate(
      {
        market_id: market,
        amount: amt,
        payment_method: "click",
        payment_date: new Date().toISOString(),
        comment,
        card_id: id,
      },
      { onSuccess: () => onDone("Marketga to'landi"), onError: onErr },
    );
  };

  const handleSpend = () => {
    const amt = parseAmount(amount);
    if (amt <= 0 || !comment.trim()) return;
    cashboxSpand.mutate(
      { data: { amount: amt, type: "click", comment, card_id: id } },
      { onSuccess: () => onDone("Chiqim bajarildi"), onError: onErr },
    );
  };

  const handleFill = () => {
    const amt = parseAmount(amount);
    if (amt <= 0 || !comment.trim()) return;
    cashboxFill.mutate(
      { data: { amount: amt, type: "click", comment, card_id: id } },
      { onSuccess: () => onDone("Kartaga qo'shildi"), onError: onErr },
    );
  };

  const busy =
    createPaymentMarket.isPending ||
    cashboxSpand.isPending ||
    cashboxFill.isPending;

  return (
    <div className="flex w-full flex-col gap-4 px-4 pb-6 pt-[18px] text-bp-text sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text"
        >
          <ChevronLeft className="size-[18px]" />
        </button>
        <span aria-hidden="true" className="bp-primary flex size-11 shrink-0 items-center justify-center rounded-[10px] max-md:size-[38px]">
          <CreditCard className="size-[22px] max-md:size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="m-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text max-md:text-xl">
            Virtual karta
          </h1>
          <p className="m-0 text-[13px] text-bp-muted">
            Asosiy kassa emas — alohida karta hisobi
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-4 md:gap-5 lg:gap-6">
        {/* LEFT — virtual karta */}
        <div className="flex w-full min-w-0 flex-col gap-4 md:gap-5 lg:w-auto lg:flex-[0_1_420px]">
          {/* Virtual karta vizuali — asosiy kassadan farqli ko'rinish */}
          <div className="bp-hero relative w-full overflow-hidden rounded-bp-card shadow-bp-brand">
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute -right-10 -top-10 size-[190px] rounded-full bg-white/10" />
              <div className="absolute bottom-0 left-1/3 size-40 translate-y-1/2 rounded-full bg-white/[0.08]" />
            </div>
            <div className="relative flex min-h-[210px] flex-col justify-between gap-4 p-[18px] md:px-6 md:py-[22px]">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 items-center rounded-md bg-white/20 px-2 text-xs font-bold uppercase tracking-[0.1em]">
                    Virtual karta
                  </span>
                  {card?.is_default && (
                    <span className="flex h-6 items-center rounded-md bg-yellow-400/30 px-2 text-xs font-bold text-yellow-100">
                      ★ Asosiy
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setShow((p) => !p)}
                  className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-white/15 text-white transition-colors hover:bg-white/25 max-md:size-10"
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              <div className="flex flex-col gap-3.5">
                {/* Chip */}
                <div className="h-8 w-11 rounded-md bg-gradient-to-br from-yellow-200/85 to-yellow-400/85" />
                <p className="m-0 text-lg font-semibold tracking-[0.02em]">
                  {card?.name || "Karta"}
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <p className="m-0 text-xs text-white/70">Joriy balans</p>
                <p className="bp-num m-0 text-[30px] font-bold leading-tight tracking-[-0.02em] max-md:text-[28px]">
                  {show ? `${fmt(Number(card?.balance || 0))} UZS` : "●●●●●● UZS"}
                </p>
              </div>
            </div>
          </div>

          {/* Amallar — shu kartadan turib (karta avtomatik tanlangan) */}
          <Card className="flex flex-col gap-4 px-5 py-[18px] max-md:p-3.5">
            <p className="m-0 text-xs text-bp-muted">
              Shu karta orqali amallar (har safar karta tanlash shart emas):
            </p>
            <div className="flex flex-wrap items-start gap-6 max-md:grid max-md:grid-cols-3 max-md:gap-2">
              <button
                onClick={() => setModal("market")}
                className="bp-focus group flex min-w-[72px] cursor-pointer flex-col items-center gap-2 rounded-bp-in max-md:min-h-20"
              >
                <div className={`flex size-[52px] items-center justify-center rounded-full transition-transform group-hover:scale-105 ${TONE_SOFT.blue}`}>
                  <Store size={22} className="size-[22px]" />
                </div>
                <span className="whitespace-nowrap text-center text-xs font-semibold leading-tight text-bp-muted">
                  Marketga to'lash
                </span>
              </button>

              <button
                onClick={() => setModal("spend")}
                className="bp-focus group flex min-w-[72px] cursor-pointer flex-col items-center gap-2 rounded-bp-in max-md:min-h-20"
              >
                <div className={`flex size-[52px] items-center justify-center rounded-full transition-transform group-hover:scale-105 ${TONE_SOFT.red}`}>
                  <CircleMinus size={22} className="size-[22px]" />
                </div>
                <span className="whitespace-nowrap text-center text-xs font-semibold leading-tight text-bp-muted">
                  Sarflash
                </span>
              </button>

              <button
                onClick={() => setModal("fill")}
                className="bp-focus group flex min-w-[72px] cursor-pointer flex-col items-center gap-2 rounded-bp-in max-md:min-h-20"
              >
                <div className={`flex size-[52px] items-center justify-center rounded-full transition-transform group-hover:scale-105 ${TONE_SOFT.green}`}>
                  <CirclePlus size={22} className="size-[22px]" />
                </div>
                <span className="whitespace-nowrap text-center text-xs font-semibold leading-tight text-bp-muted">
                  Kartaga qo'shish
                </span>
              </button>
            </div>
          </Card>
        </div>

        {/* RIGHT — kirim/chiqim + tarix */}
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-4">
          <div className="grid grid-cols-2 gap-4 max-md:gap-2.5">
            <Card className="flex min-w-0 flex-col gap-3 px-5 py-[18px] max-md:gap-2 max-md:p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex min-w-0 items-center gap-2.5 max-md:gap-2">
                  <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-ok-soft text-bp-ok max-md:size-8">
                    <ArrowDownLeft className="size-[18px] max-md:size-4" />
                  </div>
                  <p className="m-0 text-[13px] font-semibold capitalize text-bp-muted">kirim</p>
                </div>
                <TrendingUp className="size-[18px] text-bp-ok max-md:size-4" />
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 max-md:flex-col max-md:gap-0.5">
                <p className="bp-num m-0 whitespace-nowrap text-[26px] font-bold leading-tight tracking-[-0.02em] text-bp-ok max-md:text-lg">+{fmt(totalIn)}</p>
                <p className="m-0 text-[13px] font-medium text-bp-muted max-md:text-xs">UZS</p>
              </div>
            </Card>
            <Card className="flex min-w-0 flex-col gap-3 px-5 py-[18px] max-md:gap-2 max-md:p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex min-w-0 items-center gap-2.5 max-md:gap-2">
                  <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-bad-soft text-bp-bad max-md:size-8">
                    <ArrowUpRight className="size-[18px] max-md:size-4" />
                  </div>
                  <p className="m-0 text-[13px] font-semibold capitalize text-bp-muted">chiqim</p>
                </div>
                <TrendingDown className="size-[18px] text-bp-bad max-md:size-4" />
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 max-md:flex-col max-md:gap-0.5">
                <p className="bp-num m-0 whitespace-nowrap text-[26px] font-bold leading-tight tracking-[-0.02em] text-bp-bad max-md:text-lg">−{fmt(totalOut)}</p>
                <p className="m-0 text-[13px] font-medium text-bp-muted max-md:text-xs">UZS</p>
              </div>
            </Card>
          </div>

          {/* Sana oralig'i filtri */}
          <Card className="flex flex-col gap-3 px-5 py-4 max-md:p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink max-md:size-8">
                  <Clock size={16} className="size-[18px] max-md:size-4" />
                </div>
                <div className="flex min-w-0 flex-col">
                  {from === "" ? (
                    <>
                      <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text max-md:text-[15px]">
                        Butun tarix
                      </h3>
                      <p className="m-0 text-xs text-bp-muted">
                        Barcha harakatlar (sana tanlanmagan)
                      </p>
                    </>
                  ) : from === to ? (
                    <>
                      <h3 className="bp-num m-0 text-base font-bold tracking-[-0.02em] text-bp-text max-md:text-[15px]">
                        {from}
                      </h3>
                      <p className="m-0 text-xs text-bp-muted">
                        Bir kunlik harakatlar
                      </p>
                    </>
                  ) : (
                    <>
                      <h3 className="bp-num m-0 text-base font-bold tracking-[-0.02em] text-bp-text max-md:text-[15px]">
                        {from} — {to}
                      </h3>
                      <p className="m-0 text-xs text-bp-muted">
                        Oraliq harakatlari
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                {isMobile ? (
                  <CustomCalendar
                    from={from ? dayjs(from) : null}
                    to={to ? dayjs(to) : null}
                    setFrom={(date: any) =>
                      setRange(date.format("YYYY-MM-DD"), to)
                    }
                    setTo={(date: any) =>
                      setRange(from, date.format("YYYY-MM-DD"))
                    }
                  />
                ) : (
                  <RangePicker
                    value={[from ? dayjs(from) : null, to ? dayjs(to) : null]}
                    onChange={(dates) => {
                      setRange(
                        dates?.[0] ? dates[0].format("YYYY-MM-DD") : "",
                        dates?.[1] ? dates[1].format("YYYY-MM-DD") : "",
                      );
                    }}
                    placeholder={["Boshlanish sanasi", "Tugash sanasi"]}
                    format="YYYY-MM-DD"
                    size="large"
                    className="w-full"
                  />
                )}
              </div>
              {(from || to) && (
                <button
                  onClick={() => setRange("", "")}
                  title="Sanani tozalash"
                  className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-danger-line bg-bp-card text-bp-danger transition-colors hover:border-bp-danger hover:bg-bp-danger-soft-hover max-md:size-11"
                >
                  <X size={18} />
                </button>
              )}
              <Button
                variant="secondary"
                onClick={handleExportExcel}
                disabled={isExporting}
                title={
                  from
                    ? `Excel — ${from}${to && to !== from ? ` — ${to}` : ""}`
                    : "Excel — butun tarix"
                }
                className="shrink-0 max-md:size-11 max-md:px-0"
              >
                {isExporting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Download size={16} className="text-bp-ok" />
                )}
                <span className="max-md:sr-only">Excel</span>
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bp-border px-5 py-4 max-md:flex-col max-md:items-start max-md:gap-1.5 max-md:p-3.5">
              <h2 className="m-0 flex items-center gap-3 text-base font-bold tracking-[-0.02em] text-bp-text max-md:gap-2.5 max-md:text-[15px]">
                <span className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink max-md:size-8">
                  <Clock className="size-[18px] max-md:size-4" />
                </span>
                Karta tarixi
              </h2>
              <span className="text-xs text-bp-muted max-md:text-[13px]">
                Joriy balans: <b className="bp-num font-bold text-bp-text">{fmt(Number(card?.balance || 0))} UZS</b>
              </span>
            </div>

            {isFetching ? (
              <div className="flex justify-center py-16">
                <Loader2 className="size-6 animate-spin text-bp-brand" />
              </div>
            ) : rows.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-14 text-center">
                <div className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
                  <Clock size={28} className="size-7" />
                </div>
                <p className="m-0 text-base font-bold text-bp-text">
                  {from || to
                    ? "Tanlangan davr uchun harakat topilmadi"
                    : "Hali harakat yo'q"}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-bp-border md:max-h-[640px] md:overflow-y-auto">
                {rows.map((r) => {
                  const cfg = KIND[r.kind as keyof typeof KIND] || {
                    label: r.kind,
                    pos: true,
                  };
                  const dateInfo = formatDate(Number(r.created_at));
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3.5 px-5 py-3 max-md:items-start max-md:gap-3 max-md:px-3.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5 max-md:items-start max-md:gap-3">
                        <div
                          className={`flex size-[42px] shrink-0 items-center justify-center rounded-[10px] max-md:size-10 ${
                            cfg.pos
                              ? "bg-bp-ok-soft text-bp-ok"
                              : "bg-bp-bad-soft text-bp-bad"
                          }`}
                        >
                          {cfg.pos ? (
                            <TrendingUp className="size-5 max-md:size-[18px]" />
                          ) : (
                            <TrendingDown className="size-5 max-md:size-[18px]" />
                          )}
                        </div>
                        <div className="flex min-w-0 flex-col gap-1">
                          <p className="m-0 flex min-w-0 items-center gap-2 text-[13px] font-semibold text-bp-muted max-md:flex-col max-md:items-start max-md:gap-1">
                            <span
                              className={`inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold max-md:h-[22px] ${
                                cfg.pos
                                  ? "bg-bp-ok-soft text-bp-ok"
                                  : "bg-bp-bad-soft text-bp-bad"
                              }`}
                            >
                              {cfg.label}
                            </span>
                            {r.counterparty && (
                              <span className="min-w-0 truncate max-md:whitespace-normal max-md:[overflow-wrap:anywhere]">
                                {r.counterparty}
                              </span>
                            )}
                          </p>
                          <p className="m-0 truncate text-xs text-bp-faint max-md:whitespace-normal max-md:leading-snug max-md:[overflow-wrap:anywhere]">
                            {r.created_by_name || "—"}
                            {r.comment ? ` · ${r.comment}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-[3px] whitespace-nowrap text-right">
                        <p
                          className={`bp-num m-0 text-sm font-bold ${
                            cfg.pos
                              ? "text-bp-ok"
                              : "text-bp-bad"
                          }`}
                        >
                          {cfg.pos ? "+" : "−"}
                          {fmt(r.amount)}
                          <span className="ml-1 text-xs font-medium">so'm</span>
                        </p>
                        <span className="bp-num text-xs text-bp-muted">
                          Qoldiq: {fmt(r.balance_after || 0)}
                        </span>
                        <p className="bp-num m-0 text-xs text-bp-faint">
                          {dateInfo.primary} · {dateInfo.secondary}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Sahifalash — bir necha kun/hafta oldingi harakatlarni ko'rish */}
            {pagination.total > pagination.limit && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-bp-border px-5 py-3 max-md:justify-center max-md:px-3.5">
                <span className="bp-num text-xs text-bp-muted">
                  Jami {Number(pagination.total).toLocaleString("uz-UZ")} ta
                  harakat
                </span>
                <Pagination
                  current={pagination.page}
                  total={pagination.total}
                  pageSize={pagination.limit}
                  showSizeChanger={false}
                  size="small"
                  onChange={(p) => setPage(p)}
                  className="tabular-nums [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white!"
                />
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* ===== Marketga to'lash (asosiy kassa dizayni) ===== */}
      <Popup isShow={modal === "market"} onClose={closeModal} sheetOnPhone>
        <div className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-bp-card text-bp-text shadow-bp-pop md:max-h-[90vh] md:w-[480px] md:rounded-2xl md:border md:border-bp-border">
          <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-9 shrink-0 rounded-full bg-bp-border md:hidden" />
          <div className="shrink-0 border-b border-bp-border px-4 py-3 md:px-6 md:pb-4 md:pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <div className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] max-md:size-9 ${TONE_SOFT.blue}`}>
                  <Store size={24} className="size-[18px]" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">Marketga to'lash</h2>
                  <p className="m-0 text-[13px] text-bp-muted">{card?.name} kartasidan</p>
                </div>
              </div>
              <button
                onClick={closeModal}
                className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text max-md:size-10"
              >
                <X size={20} className="size-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                Market <span className="text-bp-danger">*</span>
              </label>
              <Select
                size="large"
                showSearch
                filterOption={false}
                onSearch={setMarketSearch}
                value={market}
                onChange={setMarket}
                placeholder="Marketni tanlang"
                className="w-full max-md:h-12! max-md:[&_.ant-select-selection-search-input]:h-full!"
                popupClassName={SELECT_POPUP_CLS}
                suffixIcon={<Search className="size-4 text-bp-faint" />}
                options={(marketData?.data?.data || []).map((m: any) => ({
                  value: m.id,
                  label: m.name,
                }))}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                Summa <span className="text-bp-danger">*</span>
              </label>
              <div className="relative">
                <input
                  value={amount}
                  onChange={(e) => setAmount(fmt(parseAmount(e.target.value)))}
                  placeholder="0"
                  className="bp-num h-11 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-3.5 pr-14 text-[15px] font-semibold text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-12 max-md:text-base"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-bp-faint">
                  UZS
                </span>
              </div>
              <p className="m-0 mt-1.5 text-xs text-bp-muted">
                Karta balansi: {fmt(Number(card?.balance || 0))} UZS
              </p>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                Izoh
              </label>
              <TextArea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Izoh..."
                autoSize={{ minRows: 2, maxRows: 4 }}
                className="rounded-bp-ctl! px-3.5! py-2.5! max-md:text-base!"
              />
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2.5 border-t border-bp-border px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 md:flex md:justify-end md:bg-bp-strip md:px-6 md:py-4">
            <Button
              variant="secondary"
              onClick={closeModal}
              className="max-md:h-12"
            >
              Bekor qilish
            </Button>
            <Button
              variant="primary"
              onClick={handleMarketPay}
              disabled={busy || !market || parseAmount(amount) <= 0}
              className="max-md:h-12"
            >
              {busy ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Yuklanmoqda...</span>
                </>
              ) : (
                <>
                  <Store size={18} />
                  <span>To'lash</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>

      {/* ===== Sarflash (chiqim) ===== */}
      <Popup isShow={modal === "spend"} onClose={closeModal} sheetOnPhone>
        <div className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-bp-card text-bp-text shadow-bp-pop md:max-h-[90vh] md:w-[480px] md:rounded-2xl md:border md:border-bp-border">
          <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-9 shrink-0 rounded-full bg-bp-border md:hidden" />
          <div className="shrink-0 border-b border-bp-border px-4 py-3 md:px-6 md:pb-4 md:pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <div className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] max-md:size-9 ${TONE_SOFT.red}`}>
                  <CircleMinus size={24} className="size-[18px]" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">Kartadan sarflash</h2>
                  <p className="m-0 text-[13px] text-bp-muted">{card?.name} — chiqim</p>
                </div>
              </div>
              <button
                onClick={closeModal}
                className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text max-md:size-10"
              >
                <X size={20} className="size-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                Summa <span className="text-bp-danger">*</span>
              </label>
              <div className="relative">
                <input
                  value={amount}
                  onChange={(e) => setAmount(fmt(parseAmount(e.target.value)))}
                  placeholder="0"
                  className="bp-num h-11 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-3.5 pr-14 text-[15px] font-semibold text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-12 max-md:text-base"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-bp-faint">
                  UZS
                </span>
              </div>
              <p className="m-0 mt-1.5 text-xs text-bp-muted">
                Karta balansi: {fmt(Number(card?.balance || 0))} UZS
              </p>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                Izoh <span className="text-bp-danger">*</span>
              </label>
              <TextArea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Chiqim sababi (majburiy)"
                autoSize={{ minRows: 2, maxRows: 4 }}
                className="rounded-bp-ctl! px-3.5! py-2.5! max-md:text-base!"
              />
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2.5 border-t border-bp-border px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 md:flex md:justify-end md:bg-bp-strip md:px-6 md:py-4">
            <Button
              variant="secondary"
              onClick={closeModal}
              className="max-md:h-12"
            >
              Bekor qilish
            </Button>
            <Button
              variant="primary"
              onClick={handleSpend}
              disabled={busy || parseAmount(amount) <= 0 || !comment.trim()}
              className="max-md:h-12"
            >
              {busy ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Yuklanmoqda...</span>
                </>
              ) : (
                <>
                  <CircleMinus size={18} />
                  <span>Chiqim qilish</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>

      {/* ===== Kartaga qo'shish (kirim) ===== */}
      <Popup isShow={modal === "fill"} onClose={closeModal} sheetOnPhone>
        <div className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-bp-card text-bp-text shadow-bp-pop md:max-h-[90vh] md:w-[480px] md:rounded-2xl md:border md:border-bp-border">
          <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-9 shrink-0 rounded-full bg-bp-border md:hidden" />
          <div className="shrink-0 border-b border-bp-border px-4 py-3 md:px-6 md:pb-4 md:pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <div className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] max-md:size-9 ${TONE_SOFT.green}`}>
                  <CirclePlus size={24} className="size-[18px]" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">Kartaga qo'shish</h2>
                  <p className="m-0 text-[13px] text-bp-muted">{card?.name} — kirim</p>
                </div>
              </div>
              <button
                onClick={closeModal}
                className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text max-md:size-10"
              >
                <X size={20} className="size-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                Summa <span className="text-bp-danger">*</span>
              </label>
              <div className="relative">
                <input
                  value={amount}
                  onChange={(e) => setAmount(fmt(parseAmount(e.target.value)))}
                  placeholder="0"
                  className="bp-num h-11 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-3.5 pr-14 text-[15px] font-semibold text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-12 max-md:text-base"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-bp-faint">
                  UZS
                </span>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-bp-text">
                Izoh <span className="text-bp-danger">*</span>
              </label>
              <TextArea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Kirim sababi (majburiy)"
                autoSize={{ minRows: 2, maxRows: 4 }}
                className="rounded-bp-ctl! px-3.5! py-2.5! max-md:text-base!"
              />
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2.5 border-t border-bp-border px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 md:flex md:justify-end md:bg-bp-strip md:px-6 md:py-4">
            <Button
              variant="secondary"
              onClick={closeModal}
              className="max-md:h-12"
            >
              Bekor qilish
            </Button>
            <Button
              variant="primary"
              onClick={handleFill}
              disabled={busy || parseAmount(amount) <= 0 || !comment.trim()}
              className="max-md:h-12"
            >
              {busy ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Yuklanmoqda...</span>
                </>
              ) : (
                <>
                  <CirclePlus size={18} />
                  <span>Qo'shish</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>
    </div>
  );
};

export default memo(CardDetail);
