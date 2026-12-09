import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { DatePicker, message } from "antd";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  PieChart,
  HandCoins,
  MinusCircle,
  TrendingUp,
  Plus,
  CalendarDays,
} from "../../../../shared/ui/icons";
import { useInvestorAdmin } from "../../../../shared/api/hooks/useInvestorAdmin";
import type { RootState } from "../../../../app/store";
import { formatMoney, formatMoneyShort, formatNumber } from "../../../investor/components/format";
import { TONE_SOFT, cx } from "../../../../shared/ui/bp";

/* «Okean» bo'laklari (faqat klasslar). */
const CARD = "rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card";
const ACT = "bp-focus flex min-h-11 cursor-pointer items-center gap-2 rounded-bp-ctl border px-3.5 py-1.5 text-left text-[13px] font-semibold transition-[filter] hover:brightness-95 md:min-h-10 [&_svg]:shrink-0";
const ACT_TONE = (tone: keyof typeof TONE_SOFT) => cx(ACT, "border-transparent", TONE_SOFT[tone]);
/*
 * index.css (≤ 900 px) hamma table/th/td ni kartaga aylantiradi. Bu yerda
 * jadval faqat planshet/kompyuterda (≥ 768) ko'rinadi, telefonda o'z
 * kartalari bor — shu sabab 768–900 oralig'ida qoida bekor qilinadi.
 */
const MD_TR = "max-lg:border-b-0!";
const MD_TH = "max-lg:table-cell!";
const MD_TD = "max-lg:table-cell! max-lg:border-b-0! max-lg:text-sm!";
const TH = cx("py-2.5 pr-2 font-semibold", MD_TH);
const TH_END = cx("py-2.5 text-right font-semibold", MD_TH);
const TD = cx("py-[9px]! pr-2! pl-0!", MD_TD);
const TD_END = cx("py-[9px]! px-0! text-right", MD_TD);
const LTH = cx("h-10 px-4 font-semibold md:px-5", MD_TH);
const LTD = cx("px-4! py-[11px]! md:px-5!", MD_TD);
const TABLE_HEAD = "bg-bp-head text-left text-xs uppercase tracking-[0.02em] text-bp-head-ink";
const PAGE_BTN = "bp-focus flex size-11 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-lg text-bp-text transition-colors hover:border-bp-line-hover disabled:cursor-not-allowed disabled:text-bp-faint disabled:opacity-50 md:size-8 md:rounded-bp-seg md:text-sm";

const fmtDate = (ms?: number) =>
  !ms
    ? "—"
    : new Date(Number(ms)).toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric" });

const InvestorEquityPanel = ({ investorUserId }: { investorUserId: string }) => {
  const { t } = useTranslation(["investor"]);
  const navigate = useNavigate();
  const role = useSelector((s: RootState) => s.roleSlice.role);
  const isSuper = role === "superadmin";

  const {
    getInvestorSummary,
    getInvestorLedger,
    getInvestorDaily,
    getPendingBasis,
    proposeBasis,
  } = useInvestorAdmin();

  const { data: sumRes } = getInvestorSummary(investorUserId);
  const s = sumRes?.data ?? {};
  const { data: pendRes } = getPendingBasis(investorUserId);
  const pending = pendRes?.data;

  const proposeBasisChange = (basis: "net" | "gross") => {
    proposeBasis.mutate(
      { id: investorUserId, basis },
      {
        onSuccess: () => message.success(t("basisProposed", "Taklif yuborildi — investor tasdig'i kutilmoqda")),
        onError: (e: any) => message.error(e?.response?.data?.message || t("error", "Xatolik")),
      }
    );
  };

  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const { data: dailyRes, isLoading: dailyLoading } = getInvestorDaily(investorUserId, {
    startDate: from,
    endDate: to,
  });
  const daily = dailyRes?.data ?? {};
  const days: any[] = Array.isArray(daily.days) ? daily.days : [];
  const dailyTotals = daily.totals ?? { postProfit: 0, investorShare: 0 };

  const [page, setPage] = useState(1);
  const { data: ledRes } = getInvestorLedger(investorUserId, { page, limit: 10 });
  const led = ledRes?.data ?? {};
  const items = Array.isArray(led.items) ? led.items : [];
  const totalPages = Math.max(1, Math.ceil((led.total ?? 0) / (led.limit ?? 10)));

  const go = (action: string) => navigate(`/investor-equity/${investorUserId}/${action}`);

  const typeLabel: Record<string, string> = {
    capital: t("typeCapital", "Kapital"),
    capital_withdrawal: t("typeCapitalWithdrawal", "Kapital qaytarish"),
    distribution: t("typeDistribution", "Taqsimot"),
    stake: t("typeStake", "Ulush o'zgarishi"),
  };
  const chartData = days.map((d) => ({ label: d.label, investor: d.investorShare, post: d.postProfit }));

  return (
    <div className="flex flex-col gap-3 text-bp-text md:gap-4">
      {/* Header + basis */}
      <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <div className="flex items-center gap-2.5">
          <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.rose)}>
            <TrendingUp className="size-[18px]" />
          </div>
          <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
            {t("equityTitle", "Investor equity boshqaruvi")}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-bp-muted">{t("profitBasis", "Foyda asosi")}:</span>
          <span className="inline-flex h-[26px] items-center rounded-bp-seg bg-bp-sub px-2.5 text-xs font-semibold text-bp-text">
            {(s.profitBasis ?? "net") === "net" ? t("basisNet", "Sof foyda") : t("basisGross", "Yalpi marja")}
          </span>
          {pending ? (
            <span className="rounded-bp-seg bg-bp-warn-soft px-2.5 py-1 text-xs font-semibold text-bp-warn">
              ⏳ {pending.requested_basis === "net" ? t("basisNet", "Sof foyda") : t("basisGross", "Yalpi marja")} — {t("awaitingInvestor", "investor tasdig'i kutilmoqda")}
            </span>
          ) : isSuper ? (
            <button
              onClick={() => proposeBasisChange((s.profitBasis ?? "net") === "net" ? "gross" : "net")}
              className={cx("bp-focus h-10 cursor-pointer rounded-bp-seg px-3 text-[13px] font-semibold transition-[filter] hover:brightness-95 md:h-8", TONE_SOFT.violet)}
            >
              {t("proposeBasisChange", "O'zgartirishni taklif qilish")}
            </button>
          ) : null}
        </div>
      </div>

      {/* Hero summary */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <div className="bp-hero flex flex-col gap-1 rounded-bp-card px-4 py-4 shadow-bp-brand md:col-span-2 md:px-5 md:py-[18px] lg:col-span-1">
          <div className="flex items-center gap-2 text-[13px] text-white/85"><PieChart className="size-[15px]" />{t("ownership", "Ulush")}</div>
          <p className="m-0 text-[30px] font-extrabold leading-tight tracking-[-0.02em] text-white tabular-nums">{s.ownershipPct ?? 0}%</p>
          <p className="m-0 text-[13px] text-white/80">{t("capitalInvested", "Sof kapital")}: {formatMoney(s.capitalInvested)}</p>
        </div>
        <div className={cx(CARD, "flex flex-col gap-1 px-4 py-4 md:px-5 md:py-[18px]")}>
          <p className="m-0 text-xs text-bp-muted">{t("accruedShare", "Hisoblangan foyda")}</p>
          <p className="m-0 text-[22px] font-bold leading-tight text-bp-ok tabular-nums">{formatMoney(s.accruedProfitShare)}</p>
          <p className="m-0 text-xs text-bp-faint">{t("accruedRoi", "ROI")}: {s.accruedRoiPct != null ? `${s.accruedRoiPct}%` : "—"}</p>
        </div>
        <div className={cx(CARD, "flex flex-col gap-1 px-4 py-4 md:px-5 md:py-[18px]")}>
          <p className="m-0 text-xs text-bp-muted">{t("undistributed", "Taqsimlanmagan qoldiq")}</p>
          <p className="m-0 text-[22px] font-bold leading-tight text-bp-text tabular-nums">{formatMoney(s.undistributed)}</p>
          <p className="m-0 text-xs text-bp-faint">{t("totalDistributions", "To'langan")}: {formatMoney(s.distributionsPaid)}</p>
        </div>
      </div>

      {/* Amal tugmalari — alohida sahifaga o'tadi */}
      <div className="grid grid-cols-1 gap-2 md:flex md:flex-wrap">
        {isSuper && (
          <button onClick={() => go("capital")} className={ACT_TONE("blue")}>
            <Plus className="size-4" /> {t("recordCapital", "Kapital kiritish")}
          </button>
        )}
        {isSuper && (
          <button onClick={() => go("ownership")} className={ACT_TONE("emerald")}>
            <PieChart className="size-4" /> {t("setOwnership", "Ulush o'rnatish")}
          </button>
        )}
        <button onClick={() => navigate(`/cashbox/pay-investor?investorId=${investorUserId}`)} className={ACT_TONE("amber")}>
          <HandCoins className="size-4" /> {t("payFromCashbox", "Taqsimot to'lash (kassadan)")}
        </button>
        <button onClick={() => go("distribution")} className={cx(ACT, "border-amber-500 bg-bp-card text-amber-700 dark:border-amber-400 dark:text-amber-300")} title={t("recordPastDistributionHint", "Avval/tashqi to'langan summani qayd etadi — kassaga tegmaydi")}>
          <HandCoins className="size-4" /> {t("recordPastDistribution", "Avval to'langanni qayd etish")}
        </button>
        {isSuper && (
          <button onClick={() => go("withdrawal")} className={ACT_TONE("rose")}>
            <MinusCircle className="size-4" /> {t("recordWithdrawal", "Kapital qaytarish")}
          </button>
        )}
      </div>

      {/* Kunlik foyda breakdown */}
      <div className={cx(CARD, "flex flex-col gap-3 p-4 md:gap-3.5 md:px-5 md:py-[18px]")}>
        <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="size-4 text-bp-brand-ink" />
            <h4 className="m-0 text-[15px] font-bold text-bp-text">{t("dailyTitle", "Kunlik foyda")}</h4>
          </div>
          <DatePicker.RangePicker
            size="small"
            onChange={(dates) => {
              setFrom(dates?.[0] ? dates[0].format("YYYY-MM-DD") : undefined);
              setTo(dates?.[1] ? dates[1].format("YYYY-MM-DD") : undefined);
            }}
            className="h-11 rounded-bp-ctl! px-3! max-md:w-full md:h-9 [&_.ant-picker-separator]:text-bp-faint! [&_.ant-picker-suffix]:text-bp-faint!"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1 rounded-bp-in border border-bp-border bg-bp-strip px-3.5 py-3">
            <p className="m-0 text-xs text-bp-muted">{t("postProfit", "Pochta foydasi")} ({t("total", "jami")})</p>
            <p className="m-0 text-[15px] font-bold text-bp-text tabular-nums">{formatMoney(dailyTotals.postProfit)}</p>
          </div>
          <div className="flex flex-col gap-1 rounded-bp-in bg-bp-ok-soft px-3.5 py-3">
            <p className="m-0 text-xs text-bp-muted">{t("investorShare", "Investor foydasi")} ({t("total", "jami")})</p>
            <p className="m-0 text-[15px] font-bold text-bp-ok tabular-nums">{formatMoney(dailyTotals.investorShare)}</p>
          </div>
        </div>

        {chartData.length > 0 && (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#8884aa22" />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#9ca3af" />
              <YAxis tickFormatter={(v) => formatMoneyShort(v)} tick={{ fontSize: 12 }} stroke="#9ca3af" width={48} />
              <Tooltip formatter={(v: any, n: string) => [formatMoney(v), n === "investor" ? t("investorShare", "Investor foydasi") : t("postProfit", "Pochta foydasi")]}
                contentStyle={{ borderRadius: 10, border: "none", background: "#0E2A3E", color: "#fff", fontSize: 12 }} />
              <Bar dataKey="post" fill="#0E749055" radius={[3, 3, 0, 0]} />
              <Bar dataKey="investor" fill="#10b981" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}

        {dailyLoading ? (
          <p className="m-0 py-4 text-center text-sm text-bp-faint">…</p>
        ) : days.length === 0 ? (
          <p className="m-0 py-4 text-center text-sm text-bp-faint">{t("noData", "Ma'lumot yo'q")}</p>
        ) : (
          <div className="max-h-72 overflow-x-auto overflow-y-auto border-t border-bp-border">
            <table className="w-full border-collapse text-sm tabular-nums max-md:hidden">
              <thead className="sticky top-0 bg-bp-card">
                <tr className={cx("text-left text-xs uppercase tracking-[0.02em] text-bp-head-ink", MD_TR)}>
                  <th className={TH}>{t("date", "Sana")}</th>
                  <th className={TH}>{t("orders", "Buyurtma")}</th>
                  <th className={TH}>{t("postProfit", "Pochta foydasi")}</th>
                  <th className={TH}>{t("ownership", "Ulush")}</th>
                  <th className={TH_END}>{t("investorShare", "Investor foydasi")}</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.date} className={cx("border-t border-bp-border", MD_TR)}>
                    <td className={cx(TD, "text-bp-muted!")}>{d.date}</td>
                    <td className={cx(TD, "text-bp-muted!")}>{formatNumber(d.ordersCount)}</td>
                    <td className={cx(TD, "text-bp-text!")}>{formatMoney(d.postProfit)}</td>
                    <td className={cx(TD, "text-bp-muted!")}>{d.ownershipPct}%</td>
                    <td className={cx(TD_END, "font-semibold text-bp-ok!")}>{formatMoney(d.investorShare)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Telefon: o'sha kunlar qatorlarda (dizayn «UserProfileInvestorMob») */}
            <div className="flex flex-col md:hidden">
              {days.map((d) => (
                <div key={d.date} className="flex items-center justify-between gap-2.5 border-t border-bp-border py-2.5 tabular-nums first:border-t-0">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="m-0 text-sm font-bold text-bp-text">{d.date}</p>
                    <p className="m-0 text-xs text-bp-muted">
                      {t("orders", "Buyurtma")}: {formatNumber(d.ordersCount)} · {t("ownership", "Ulush")}: {d.ownershipPct}%
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5">
                    <p className="m-0 text-sm font-bold text-bp-ok">{formatMoney(d.investorShare)}</p>
                    <p className="m-0 text-xs text-bp-muted">{formatMoney(d.postProfit)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Ledger tarixi */}
      {items.length > 0 && (
        <div className={cx(CARD, "overflow-hidden")}>
          <h4 className="m-0 border-b border-bp-border px-4 py-3.5 text-[15px] font-bold text-bp-text md:px-5 md:py-4">{t("ledgerHistory", "Ledger tarixi")}</h4>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm tabular-nums max-md:hidden">
              <thead>
                <tr className={cx(TABLE_HEAD, MD_TR)}>
                  <th className={LTH}>{t("date", "Sana")}</th>
                  <th className={LTH}>{t("type", "Tur")}</th>
                  <th className={LTH}>{t("amount", "Miqdor")}</th>
                  <th className={LTH}>{t("note", "Izoh")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((e: any, i: number) => (
                  <tr key={`${i}-${e.type}-${e.occurred_at}`} className={cx("border-t border-bp-border", MD_TR)}>
                    <td className={cx(LTD, "text-bp-muted!")}>{fmtDate(e.occurred_at)}</td>
                    <td className={LTD}><span className="inline-flex h-[22px] items-center whitespace-nowrap rounded-bp-pill bg-bp-sub px-2.5 text-xs font-semibold text-bp-muted">{typeLabel[e.type] ?? e.type}</span></td>
                    <td className={cx(LTD, "font-semibold text-bp-text!")}>{e.type === "stake" && e.ownershipBps != null ? `${(e.ownershipBps / 100).toFixed(2)}%` : formatMoney(e.amount)}</td>
                    <td className={cx(LTD, "text-bp-muted!")}>{e.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Telefon: o'sha yozuvlar kartalarda (dizayn «UserProfileInvestorMob») */}
            <div className="flex flex-col md:hidden">
              {items.map((e: (typeof items)[number], i: number) => (
                <div key={`${i}-${e.type}-${e.occurred_at}`} className="flex flex-col gap-1.5 border-t border-bp-border px-4 py-3 tabular-nums first:border-t-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-[22px] items-center whitespace-nowrap rounded-bp-pill bg-bp-sub px-2.5 text-xs font-semibold text-bp-muted">{typeLabel[e.type] ?? e.type}</span>
                    <b className="text-[15px] text-bp-text">{e.type === "stake" && e.ownershipBps != null ? `${(e.ownershipBps / 100).toFixed(2)}%` : formatMoney(e.amount)}</b>
                  </div>
                  <div className="flex justify-between gap-2 text-[13px] text-bp-muted">
                    <span className="min-w-0">{e.note || "—"}</span>
                    <span className="shrink-0">{fmtDate(e.occurred_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 border-t border-bp-border px-4 py-3 text-[13px] md:justify-end md:gap-2 md:px-5">
              <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className={PAGE_BTN}>‹</button>
              <span className="text-bp-muted tabular-nums">{page} / {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className={PAGE_BTN}>›</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default memo(InvestorEquityPanel);
