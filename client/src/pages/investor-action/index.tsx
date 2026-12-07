import { memo, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { DatePicker, Modal, message } from "antd";
import type { Dayjs } from "dayjs";
import {
  ArrowLeft,
  DollarSign,
  Percent,
  HandCoins,
  MinusCircle,
  PieChart,
  Calendar,
  FileText,
  ArrowRight,
  Loader2,
} from "../../shared/ui/icons";
import { useInvestorAdmin } from "../../shared/api/hooks/useInvestorAdmin";
import type { RootState } from "../../app/store";
import { formatMoney } from "../investor/components/format";
import { Button, FIELD, cx } from "../../shared/ui/bp";

/**
 * «Okean» ko'rinish bo'laklari (dizayn «InvestorAction» va «…Ownership /
 * …Distribution / …Withdrawal», «…Tab», «…Mob»): maydon 44 px (telefonda
 * 48 px / 16 px shrift), yorliq 13/600; sarlavha belgisi va «Saqlash»
 * tugmasi hamma amalda bir xil asosiy rangda.
 */
const LABEL = "mb-1.5 block text-[13px] font-semibold text-bp-text";
const ICON = "pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint";
const STAT =
  "flex flex-col gap-1 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 shadow-bp-card md:px-5 md:py-4";

type ActionKey = "capital" | "ownership" | "distribution" | "withdrawal";

const ACTIONS: Record<
  ActionKey,
  {
    icon: React.ElementType;
    superOnly: boolean;
    kind: "amount" | "ownership";
  }
> = {
  capital: {
    icon: DollarSign,
    superOnly: true,
    kind: "amount",
  },
  ownership: {
    icon: PieChart,
    superOnly: true,
    kind: "ownership",
  },
  distribution: {
    icon: HandCoins,
    superOnly: false,
    kind: "amount",
  },
  withdrawal: {
    icon: MinusCircle,
    superOnly: true,
    kind: "amount",
  },
};

const InvestorAction = () => {
  const { t } = useTranslation(["investor"]);
  const { id = "", action = "" } = useParams();
  const navigate = useNavigate();
  const role = useSelector((s: RootState) => s.roleSlice.role);
  const isSuper = role === "superadmin";

  const {
    getInvestorSummary,
    recordCapital,
    setOwnership,
    recordDistribution,
    recordWithdrawal,
  } = useInvestorAdmin();
  const { data: sumRes } = getInvestorSummary(id);
  const s = sumRes?.data ?? {};

  const meta = ACTIONS[action as ActionKey];
  const backTo = `/user-profile/${id}`;

  // Noto'g'ri action yoki ruxsat yo'q → orqaga.
  // Eslatma: bu sahifadagi "distribution" — SOF LEDGER yozuvi (kassaga TEGMAYDI):
  // avval yoki kassadan tashqari to'langan summani qayd etish uchun. Kassadan
  // real to'lov alohida sahifada (/cashbox/pay-investor).
  useEffect(() => {
    if (!meta) navigate(backTo, { replace: true });
    else if (meta.superOnly && !isSuper) navigate(backTo, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, isSuper]);

  const [amount, setAmount] = useState("");
  const [ownershipPct, setOwnershipPct] = useState("");
  const [basis, setBasis] = useState<"net" | "gross">("gross");
  const [date, setDate] = useState<Dayjs | null>(null);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (meta?.kind === "ownership" && s.ownershipPct != null) {
      setOwnershipPct(String(s.ownershipPct));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ownershipPct]);

  if (!meta) return null;

  const titles: Record<ActionKey, string> = {
    capital: t("recordCapital", "Kapital kiritish"),
    ownership: t("setOwnership", "Ulush o'rnatish"),
    distribution: t("recordPastDistribution", "Avval to'langanni qayd etish"),
    withdrawal: t("recordWithdrawal", "Kapital qaytarish"),
  };
  const descriptions: Record<ActionKey, string> = {
    capital: t("capitalDesc", "Investor tikkan kapitalni kiriting"),
    ownership: t("ownershipDesc", "Egalik ulushi va foyda asosini belgilang"),
    distribution: t("distributionLedgerDesc", "Avval yoki kassadan tashqari to'langan foydani yozing — kassaga ta'sir qilmaydi"),
    withdrawal: t("withdrawalHint", "Tikkan asosiy puldan qaytarish (dividend emas)"),
  };
  const Icon = meta.icon;

  const onAmount = (v: string) => setAmount(v.replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, " "));
  const amountNum = Number(amount.replace(/\s/g, "")) || 0;

  const err = (e: any) => {
    message.error(e?.response?.data?.message || t("error", "Xatolik yuz berdi"));
    setLoading(false);
  };
  const done = (key: string) => () => {
    message.success(t(key, "Bajarildi"));
    navigate(backTo);
  };

  const submit = () => {
    const dateMs = date?.valueOf();
    const noteVal = note || undefined;
    if (meta.kind === "ownership") {
      /**
       * ⚠️ 2026-12-03 audit (client-10): bo'sh maydon yoki vergulli son
       * ("2,5") `Number('') === 0` bo'lib, investor ulushi jimgina 0% ga
       * tushardi. Endi vergul nuqtaga almashtiriladi, bo'sh qiymat rad
       * etiladi, 0% esa alohida tasdiq bilan saqlanadi.
       */
      const raw = String(ownershipPct ?? "").trim().replace(",", ".");
      if (raw === "")
        return message.error(t("ownershipRequired", "Ulushni kiriting"));
      const pct = Number(raw);
      if (Number.isNaN(pct) || pct < 0 || pct > 100)
        return message.error(t("ownershipRange", "Ulush 0..100 oralig'ida"));
      const saveOwnership = () => {
        setLoading(true);
        // Basis bu yerda o'zgarmaydi (joriy saqlanadi) — u faqat investor tasdig'i orqali.
        setOwnership.mutate(
          {
            id,
            body: {
              ownership_bps: Math.round(pct * 100),
              effective_from: dateMs,
              note: noteVal,
              // Asosni FAQAT dastlabki o'rnatishда yuboramiz; mavjud investorда
              // asos o'zgarishi investor tasdig'i orqali (backend himoyalaydi).
              ...(s.hasOpenStake ? {} : { profit_basis: basis }),
            },
          },
          { onSuccess: done("ownershipSet"), onError: err },
        );
      };
      if (pct === 0) {
        Modal.confirm({
          title: t("ownershipZeroTitle", "Ulush 0% bo'ladi"),
          content: t(
            "ownershipZeroText",
            "Investorning ulushi 0% qilib qo'yiladi va u keyingi foyda taqsimotida ishtirok etmaydi. Davom etasizmi?",
          ),
          okText: t("yes", "Ha"),
          cancelText: t("no", "Yo'q"),
          onOk: saveOwnership,
        });
        return;
      }
      saveOwnership();
      return;
    }
    if (amountNum <= 0) return message.error(t("enterAmount", "Miqdorni kiriting"));
    setLoading(true);
    if (action === "capital")
      recordCapital.mutate({ id, body: { amount: amountNum, contributed_at: dateMs, note: noteVal } }, { onSuccess: done("capitalRecorded"), onError: err });
    else if (action === "distribution")
      recordDistribution.mutate({ id, body: { amount: amountNum, distributed_at: dateMs, note: noteVal } }, { onSuccess: done("distributionRecorded"), onError: err });
    else if (action === "withdrawal")
      recordWithdrawal.mutate({ id, body: { amount: amountNum, withdrawn_at: dateMs, note: noteVal } }, { onSuccess: done("withdrawalRecorded"), onError: err });
  };

  const field = cx(FIELD, "w-full pl-10 max-md:h-12 max-md:text-base md:h-11");

  return (
    <div className="px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="flex max-w-[960px] flex-col gap-4 lg:gap-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(backTo)}
            className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:bg-bp-strip hover:text-bp-text"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px] md:size-11">
            <Icon className="size-5 md:size-[22px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-xl font-bold leading-tight tracking-[-0.02em] text-bp-text md:text-[22px]">
              {titles[action as ActionKey]}
            </h1>
            <p className="m-0 text-[13px] text-bp-muted">
              {descriptions[action as ActionKey]}
            </p>
          </div>
        </div>

        <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-5 lg:gap-5">
          {/* Forma (chap) */}
          <div className="flex flex-col gap-4 rounded-bp-card border border-bp-border bg-bp-card px-3.5 py-4 shadow-bp-card md:gap-[18px] md:px-6 md:py-[22px] lg:col-span-3">
          {action === "distribution" && (
            <div className="rounded-bp-in bg-bp-warn-soft px-3.5 py-3 text-[13px] leading-normal text-bp-warn">
              {t(
                "distributionLedgerWarn",
                "Bu — hisob-kitob yozuvi: investor AVVAL (kassadan tashqari) olgan pulni qayd etadi. Kassa balansiga ta'sir qilmaydi. Kassadan real to'lov uchun \"Taqsimot to'lash (kassadan)\" tugmasidan foydalaning.",
              )}
            </div>
          )}
          {meta.kind === "ownership" ? (
            <>
              <div>
                <label className={LABEL}>
                  {t("ownershipPct", "Ulush (%)")} <span className="text-bp-danger">*</span>
                </label>
                <div className="relative">
                  <Percent className={ICON} />
                  <input type="text" inputMode="decimal" value={ownershipPct}
                    onChange={(e) => setOwnershipPct(e.target.value.replace(/[^\d.,]/g, ""))}
                    className={field} placeholder="5" />
                </div>
              </div>
              {!s.hasOpenStake ? (
                <div>
                  <label className={LABEL}>
                    {t("profitBasis", "Foyda asosi")} <span className="text-bp-danger">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1">
                    <button
                      type="button"
                      onClick={() => setBasis("gross")}
                      className={`bp-focus h-10 cursor-pointer rounded-bp-seg text-sm font-semibold transition md:h-[38px] ${basis === "gross" ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg" : "text-bp-muted hover:text-bp-text"}`}
                    >
                      {t("basisGross", "Yalpi marja")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBasis("net")}
                      className={`bp-focus h-10 cursor-pointer rounded-bp-seg text-sm font-semibold transition md:h-[38px] ${basis === "net" ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg" : "text-bp-muted hover:text-bp-text"}`}
                    >
                      {t("basisNet", "Sof foyda")}
                    </button>
                  </div>
                  <p className="mb-0 mt-1.5 text-xs text-bp-faint">
                    {basis === "gross"
                      ? t("basisGrossHint", "Ulush% × pochta foydasi (xarajat ayrilmaydi)")
                      : t("basisNetHint", "Ulush% × (pochta foydasi − xarajatlar)")}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-1 rounded-bp-in border border-bp-border bg-bp-strip px-3.5 py-3">
                  <p className="m-0 text-xs text-bp-muted">{t("profitBasis", "Foyda asosi")}</p>
                  <p className="m-0 text-sm font-bold text-bp-text">
                    {(s.profitBasis ?? "net") === "net" ? t("basisNet", "Sof foyda") : t("basisGross", "Yalpi marja")}
                  </p>
                  <p className="m-0 text-xs leading-normal text-bp-faint">
                    {t("basisConsentNote", "Foyda asosini o'zgartirish faqat investor tasdig'i orqali (bu sahifada o'zgarmaydi)")}
                  </p>
                </div>
              )}
            </>
          ) : (
            <div>
              <label className={LABEL}>
                {t("amountUzs", "Miqdor (so'm)")} <span className="text-bp-danger">*</span>
              </label>
              <div className="relative">
                <DollarSign className={ICON} />
                <input type="text" inputMode="numeric" value={amount}
                  onChange={(e) => onAmount(e.target.value)} className={field} placeholder="100 000 000" />
              </div>
              {amountNum > 0 && (
                <p className="mb-0 mt-1.5 text-xs text-bp-faint tabular-nums">{formatMoney(amountNum)}</p>
              )}
            </div>
          )}

          {/* Sana */}
          <div>
            <label className={LABEL}>
              {t("date", "Sana")} <span className="font-normal text-bp-faint">({t("optional", "ixtiyoriy")})</span>
            </label>
            <div className="relative">
              <Calendar className={cx(ICON, "z-10")} />
              <DatePicker value={date} onChange={setDate} format="DD-MM-YYYY"
                placeholder={t("selectDate", "Sanani tanlang")}
                className="h-12 w-full rounded-bp-ctl! pl-10! md:h-11 max-md:[&_.ant-picker-input>input]:text-base!" />
            </div>
            <p className="mb-0 mt-1.5 text-xs text-bp-faint">
              {t("startDateHint", "O'tmish sanani kiriting — tizim o'sha kundan hisoblaydi")}
            </p>
          </div>

          {/* Izoh */}
          <div>
            <label className={LABEL}>
              {t("note", "Izoh")}
            </label>
            <div className="relative">
              <FileText className={ICON} />
              <input type="text" value={note} onChange={(e) => setNote(e.target.value)}
                className={field} placeholder={t("note", "Izoh")} />
            </div>
          </div>

          {/* Submit */}
          <Button variant="primary" size="lg" onClick={submit} disabled={loading}
            className="mt-1 w-full">
            {loading ? (
              <><Loader2 className="animate-spin" /> {t("saving", "Saqlanmoqda...")}</>
            ) : (
              <>{t("save", "Saqlash")} <ArrowRight /></>
            )}
          </Button>
          </div>

          {/* Kontekst (o'ng) */}
          <div className="flex flex-col gap-3 lg:col-span-2">
            <div className="bp-hero flex flex-col gap-1 rounded-bp-card px-4 py-3.5 shadow-bp-brand md:px-5 md:py-[18px]">
              <p className="m-0 text-xs text-white/85">{t("ownership", "Ulush")}</p>
              <p className="m-0 text-[32px] font-extrabold leading-tight tracking-[-0.02em] tabular-nums">{s.ownershipPct ?? 0}%</p>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <div className={STAT}>
                <p className="m-0 text-xs text-bp-muted">{t("capitalInvested", "Sof kapital")}</p>
                <p className="m-0 text-lg font-bold tabular-nums text-bp-text">{formatMoney(s.capitalInvested)}</p>
              </div>
              <div className={STAT}>
                <p className="m-0 text-xs text-bp-muted">{t("accruedShare", "Hisoblangan foyda")}</p>
                <p className="m-0 text-lg font-bold tabular-nums text-bp-ok">{formatMoney(s.accruedProfitShare)}</p>
              </div>
              <div className={STAT}>
                <p className="m-0 text-xs text-bp-muted">{t("profitBasis", "Foyda asosi")}</p>
                <p className="m-0 text-sm font-semibold text-bp-text">
                  {(s.profitBasis ?? "net") === "net" ? t("basisNet", "Sof foyda") : t("basisGross", "Yalpi marja")}
                </p>
              </div>
            </div>
            <div className="rounded-bp-in bg-bp-info-soft px-4 py-3.5">
              <p className="m-0 text-[13px] leading-normal text-bp-info">{descriptions[action as ActionKey]}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(InvestorAction);
