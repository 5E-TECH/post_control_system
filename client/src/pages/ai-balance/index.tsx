import { memo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Spin } from "antd";
import {
  Bot,
  Wallet,
  Tag as TagIcon,
  Power,
  ArrowDownCircle,
  ArrowUpCircle,
  RotateCcw,
  Info,
  List,
} from "../../shared/ui/icons";
import { api } from "../../shared/api";
import {
  Card,
  EmptyState,
  PageHeader,
  TABLE,
  TONE_SOFT,
  cx,
} from "../../shared/ui/bp";

const som = (n?: number | null) =>
  (Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");

const formatDateTime = (ts?: number | null) => {
  if (!ts) return "—";
  const d = new Date(Number(ts));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}`;
};

interface AiState {
  enabled: boolean;
  balance: number;
  price: number;
}
interface AiTx {
  id: string;
  type: "topup" | "usage" | "refund";
  amount: number;
  balance_after: number;
  note: string | null;
  created_at: number;
}

const txMeta = {
  topup: {
    label: "To'ldirildi",
    sign: "+",
    icon: ArrowUpCircle,
    cls: "text-green-600! dark:text-green-300!",
    badge: TONE_SOFT.green,
  },
  usage: {
    label: "Ishlatildi",
    sign: "−",
    icon: ArrowDownCircle,
    cls: "text-red-600! dark:text-red-300!",
    badge: TONE_SOFT.red,
  },
  refund: {
    label: "Qaytarildi",
    sign: "+",
    icon: RotateCcw,
    cls: "text-sky-600! dark:text-sky-300!",
    badge: TONE_SOFT.sky,
  },
} as const;

/*
 * «Okean» (dizayn «MkAiBalance»): kompyuterda 3 karta yonma-yon, planshet
 * va telefonda balans kartasi to'liq enli, qolgan ikkitasi ostida.
 * Tarix: telefonda (< 768) kartalar ro'yxati, planshet/kompyuterda jadval.
 * `index.css` dagi `@media (max-width: 900px)` qoidasi jadvalni kartaga
 * aylantiradi (th yashiriladi, td grid bo'ladi, rang/shrift majburlanadi) —
 * 768–1023 da `!` bilan oddiy jadval qaytariladi; td rang/shrifti ham `!`.
 */
const TYPE_PILL =
  "inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold [&_svg]:size-3.5";
const MD_ROW = "max-lg:border-b-0!";
const MD_TH = "max-lg:table-cell! max-lg:px-3";
const MD_TD = "max-lg:table-cell! max-lg:border-b-0! max-lg:px-3! max-lg:py-2!";

const MarketAiBalance = () => {
  const stateQ = useQuery({
    queryKey: ["ai-balance-me"],
    queryFn: () =>
      api.get("ai-balance/me").then((r) => r.data.data as AiState | null),
  });
  const historyQ = useQuery({
    queryKey: ["ai-balance-me-history"],
    queryFn: () =>
      api
        .get("ai-balance/me/history", { params: { limit: 100 } })
        .then((r) => (r.data.data as AiTx[]) || []),
  });

  const s = stateQ.data;
  const history = Array.isArray(historyQ.data) ? historyQ.data : [];

  return (
    <div className="min-h-full text-bp-text">
      <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
        {/* Header */}
        <PageHeader
          icon={<Bot />}
          title="AI balansi"
          subtitle="AI orqali buyurtma yaratish uchun balans va sarflar tarixi"
        />

        {stateQ.isLoading ? (
          <div className="py-16 text-center">
            <Spin />
          </div>
        ) : (
          <>
            {/* Balance cards */}
            <div className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-3">
              <div className="bp-hero col-span-2 flex flex-col gap-2 rounded-bp-card p-5 text-white shadow-bp-brand lg:col-span-1">
                <div className="flex items-center gap-2 text-[13px] text-white/80">
                  <Wallet className="size-4" /> Joriy balans
                </div>
                <div className="text-[30px] font-bold leading-tight tracking-[-0.02em] tabular-nums">
                  {som(s?.balance)}{" "}
                  <span className="text-[17px] font-medium text-white/75">
                    so'm
                  </span>
                </div>
              </div>

              <Card className="flex min-w-0 flex-col gap-2 p-3.5 md:p-5">
                <div className="flex items-center gap-1.5 text-[13px] text-bp-muted md:gap-2">
                  <TagIcon className="size-4 shrink-0" /> Bir buyurtma narxi
                </div>
                <div className="text-2xl font-bold tracking-[-0.02em] tabular-nums">
                  {som(s?.price)}{" "}
                  <span className="text-[13px] font-medium text-bp-faint">so'm</span>
                </div>
              </Card>

              <Card className="flex min-w-0 flex-col gap-2.5 p-3.5 md:p-5">
                <div className="flex items-center gap-1.5 text-[13px] text-bp-muted md:gap-2">
                  <Power className="size-4 shrink-0" /> Holat
                </div>
                <span
                  className={`inline-flex h-7 items-center self-start whitespace-nowrap rounded-bp-pill px-3 text-[13px] font-semibold ${
                    s?.enabled
                      ? "bg-bp-ok-soft text-bp-ok"
                      : "bg-bp-sub text-bp-muted"
                  }`}
                >
                  {s?.enabled ? "AI yoqilgan" : "AI o'chirilgan"}
                </span>
              </Card>
            </div>

            {/* Info note */}
            <div className={cx("flex items-start gap-2.5 rounded-bp-in px-3.5 py-3 text-[13px] leading-normal", TONE_SOFT.sky)}>
              <Info className="mt-px size-4 shrink-0" />
              <span>
                Har yaratilgan buyurtmadan{" "}
                <b>{som(s?.price)} so'm</b> yechiladi. Balansni to'ldirish uchun
                administrator bilan bog'laning.
              </span>
            </div>

            {/* History */}
            <div className="flex flex-col gap-3">
              <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                Sarflar tarixi
              </h2>
              {historyQ.isLoading ? (
                <div className="py-10 text-center">
                  <Spin />
                </div>
              ) : history.length === 0 ? (
                <Card>
                  <EmptyState icon={<List />} title="Hali harakat yo'q" className="py-12" />
                </Card>
              ) : (
                <Card className="overflow-hidden">
                  {/* Telefon (< 768) — kartalar ro'yxati, jadvaldagi ma'lumot */}
                  <div className="md:hidden">
                    {history.map((tx) => {
                      const m = txMeta[tx.type] ?? txMeta.usage;
                      const Icon = m.icon;
                      return (
                        <div
                          key={tx.id}
                          className="flex flex-col gap-1.5 border-t border-bp-border px-3.5 py-3 first:border-t-0"
                        >
                          <div className="flex items-center gap-2">
                            <span className={cx(TYPE_PILL, m.badge)}>
                              <Icon />
                              {m.label}
                            </span>
                            <b className={cx("ml-auto text-[15px] tabular-nums", m.cls)}>
                              {m.sign}
                              {som(tx.amount)}
                            </b>
                          </div>
                          <div className="flex justify-between gap-2.5 text-xs text-bp-muted tabular-nums">
                            <span>{formatDateTime(tx.created_at)}</span>
                            <span>Qoldiq: {som(tx.balance_after)}</span>
                          </div>
                          <div className="text-[13px] text-bp-muted">
                            {tx.note || "—"}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Planshet va kompyuter — jadval */}
                  <div className={cx(TABLE.wrap, "hidden md:block")}>
                    <table className={cx(TABLE.table, "lg:min-w-[760px]")}>
                      <thead>
                        <tr className={cx(TABLE.headRow, MD_ROW)}>
                          <th className={cx(TABLE.th, MD_TH)}>
                            Sana
                          </th>
                          <th className={cx(TABLE.th, MD_TH)}>
                            Turi
                          </th>
                          <th className={cx(TABLE.th, "text-right", MD_TH)}>
                            Miqdor
                          </th>
                          <th className={cx(TABLE.th, "text-right", MD_TH)}>
                            Qoldiq
                          </th>
                          <th className={cx(TABLE.th, MD_TH)}>
                            Izoh
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.map((tx) => {
                          const m = txMeta[tx.type] ?? txMeta.usage;
                          const Icon = m.icon;
                          return (
                            <tr
                              key={tx.id}
                              className={cx(TABLE.row, MD_ROW)}
                            >
                              <td className={cx(TABLE.td, "whitespace-nowrap text-[13px]! text-bp-muted! tabular-nums", MD_TD)}>
                                {formatDateTime(tx.created_at)}
                              </td>
                              <td className={cx(TABLE.td, MD_TD)}>
                                <span
                                  className={cx(TYPE_PILL, m.badge)}
                                >
                                  <Icon />
                                  {m.label}
                                </span>
                              </td>
                              <td
                                className={cx(TABLE.td, TABLE.num, "text-sm! font-bold", m.cls, MD_TD)}
                              >
                                {m.sign}
                                {som(tx.amount)}
                              </td>
                              <td className={cx(TABLE.td, TABLE.num, "text-[13px]! text-bp-muted!", MD_TD)}>
                                {som(tx.balance_after)}
                              </td>
                              <td className={cx(TABLE.td, "text-[13px]! text-bp-muted! max-lg:min-w-[140px] lg:max-w-[260px] lg:truncate", MD_TD)}>
                                {tx.note || "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default memo(MarketAiBalance);
