import { memo, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Select, message } from "antd";
import {
  ArrowLeft,
  HandCoins,
  DollarSign,
  FileText,
  ArrowRight,
  Loader2,
  Banknote,
  CreditCard,
} from "../../shared/ui/icons";
import { useCashBox } from "../../shared/api/hooks/useCashbox";
import { useInvestorAdmin } from "../../shared/api/hooks/useInvestorAdmin";
import { formatMoney } from "../investor/components/format";
import { Button, FIELD, cx } from "../../shared/ui/bp";

/**
 * «Okean» ko'rinish bo'laklari (dizayn «PayInvestor» / «…Tab» / «…Mob»):
 * maydon 44 px (telefonda 48 px / 16 px shrift), yorliq 13/600.
 */
const LABEL = "mb-1.5 block text-[13px] font-semibold text-bp-text";
const ICON = "pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint";
const SELECT =
  "w-full md:text-sm! md:[&_.ant-select-selection-search-input]:text-sm! max-md:h-12! max-md:[&_.ant-select-selection-search-input]:h-full!";
const STAT =
  "flex flex-col gap-1 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 shadow-bp-card md:px-5 md:py-4";

const CashboxPayInvestor = () => {
  const { t } = useTranslation(["investor"]);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preId = params.get("investorId") || undefined;

  const { payInvestor } = useCashBox();
  const { getInvestors, getInvestorSummary } = useInvestorAdmin();
  const { data: listRes, isLoading: listLoading } = getInvestors();
  const investors = Array.isArray(listRes?.data) ? listRes.data : [];

  const [investorId, setInvestorId] = useState<string | undefined>(preId);
  useEffect(() => {
    if (preId) setInvestorId(preId);
  }, [preId]);

  const { data: sumRes } = getInvestorSummary(investorId);
  const s = sumRes?.data ?? {};

  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"cash" | "click">("cash");
  const [comment, setComment] = useState("");

  const amountNum = Number(amount.replace(/\s/g, "")) || 0;
  const onAmount = (v: string) =>
    setAmount(v.replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, " "));

  const submit = () => {
    if (!investorId) return message.error(t("selectInvestor", "Investorni tanlang"));
    if (amountNum <= 0) return message.error(t("enterAmount", "Miqdorni kiriting"));
    payInvestor.mutate(
      { investor_id: investorId, amount: amountNum, type, comment: comment || undefined },
      {
        onSuccess: () => {
          message.success(t("investorPaid", "Investorga to'landi"));
          navigate(-1);
        },
        onError: (e: any) =>
          message.error(e?.response?.data?.message || t("error", "Xatolik yuz berdi")),
      },
    );
  };

  const field = cx(FIELD, "w-full pl-10 max-md:h-12 max-md:text-base md:h-11");

  return (
    <div className="px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="flex max-w-[960px] flex-col gap-4 lg:gap-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:bg-bp-strip hover:text-bp-text">
            <ArrowLeft className="size-5" />
          </button>
          <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px] md:size-11">
            <HandCoins className="size-5 md:size-[22px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-xl font-bold leading-tight tracking-[-0.02em] text-bp-text md:text-[22px]">
              {t("payInvestorTitle", "Kassadan investorga to'lash")}
            </h1>
            <p className="m-0 text-[13px] text-bp-muted">
              {t("payInvestorDesc", "Foyda taqsimoti — kassadan yechiladi va ledgerga yoziladi")}
            </p>
          </div>
        </div>

        <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-5 lg:gap-5">
          {/* Forma */}
          <div className="flex flex-col gap-4 rounded-bp-card border border-bp-border bg-bp-card px-3.5 py-4 shadow-bp-card md:gap-[18px] md:px-6 md:py-[22px] lg:col-span-3">
            <div>
              <label className={LABEL}>
                {t("investor", "Investor")} <span className="text-bp-danger">*</span>
              </label>
              <Select
                className={SELECT}
                size="large"
                loading={listLoading}
                placeholder={t("selectInvestor", "Investorni tanlang")}
                value={investorId}
                onChange={setInvestorId}
                showSearch
                optionFilterProp="label"
                options={investors.map((i: any) => ({ value: i.id, label: `${i.name} (${i.phone_number})` }))}
              />
            </div>

            <div>
              <label className={LABEL}>
                {t("amountUzs", "Miqdor (so'm)")} <span className="text-bp-danger">*</span>
              </label>
              <div className="relative">
                <DollarSign className={ICON} />
                <input type="text" inputMode="numeric" value={amount} onChange={(e) => onAmount(e.target.value)} className={field} placeholder="5 000 000" />
              </div>
              {amountNum > 0 && <p className="mb-0 mt-1.5 text-xs text-bp-faint tabular-nums">{formatMoney(amountNum)}</p>}
            </div>

            <div>
              <label className={LABEL}>
                {t("paymentMethod", "To'lov usuli")}
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1">
                <button type="button" onClick={() => setType("cash")}
                  className={`bp-focus flex h-10 cursor-pointer items-center justify-center gap-2 rounded-bp-seg text-sm font-semibold transition md:h-[38px] ${type === "cash" ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg" : "text-bp-muted hover:text-bp-text"}`}>
                  <Banknote className="size-4" /> {t("cash", "Naqd")}
                </button>
                <button type="button" onClick={() => setType("click")}
                  className={`bp-focus flex h-10 cursor-pointer items-center justify-center gap-2 rounded-bp-seg text-sm font-semibold transition md:h-[38px] ${type === "click" ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg" : "text-bp-muted hover:text-bp-text"}`}>
                  <CreditCard className="size-4" /> {t("card", "Karta")}
                </button>
              </div>
            </div>

            <div>
              <label className={LABEL}>{t("note", "Izoh")}</label>
              <div className="relative">
                <FileText className={ICON} />
                <input type="text" value={comment} onChange={(e) => setComment(e.target.value)} className={field} placeholder={t("note", "Izoh")} />
              </div>
            </div>

            <Button variant="primary" size="lg" onClick={submit} disabled={payInvestor.isPending}
              className="mt-1 w-full">
              {payInvestor.isPending ? (
                <><Loader2 className="animate-spin" /> {t("saving", "Saqlanmoqda...")}</>
              ) : (
                <>{t("pay", "To'lash")} <ArrowRight /></>
              )}
            </Button>
          </div>

          {/* Kontekst */}
          <div className="flex flex-col gap-3 lg:col-span-2">
            {investorId ? (
              <>
                <div className="flex flex-col gap-1 rounded-bp-card bg-gradient-to-br from-emerald-700 to-green-700 px-4 py-3.5 text-white md:px-5 md:py-[18px]">
                  <p className="m-0 text-xs text-white/90">{t("undistributed", "Taqsimlanmagan qoldiq")}</p>
                  <p className="m-0 text-[26px] font-bold leading-tight tracking-[-0.02em] tabular-nums">{formatMoney(s.undistributed)}</p>
                </div>
                <div className={STAT}>
                  <p className="m-0 text-xs text-bp-muted">{t("accruedShare", "Hisoblangan foyda")}</p>
                  <p className="m-0 text-lg font-bold tabular-nums text-bp-text">{formatMoney(s.accruedProfitShare)}</p>
                </div>
                <div className={STAT}>
                  <p className="m-0 text-xs text-bp-muted">{t("totalDistributions", "Jami to'langan")}</p>
                  <p className="m-0 text-lg font-bold tabular-nums text-bp-text">{formatMoney(s.distributionsPaid)}</p>
                </div>
                <div className="rounded-bp-in bg-bp-warn-soft px-4 py-3.5">
                  <p className="m-0 text-xs leading-normal text-bp-warn">
                    {t("payInvestorNote", "Kassadan yechiladi (naqd/karta) va investor ledgeriga taqsimot sifatida yoziladi. Sof foydani kamaytirmaydi.")}
                  </p>
                </div>
              </>
            ) : (
              <div className="rounded-bp-card border border-bp-border bg-bp-card p-4 text-sm text-bp-faint shadow-bp-card">
                {t("selectInvestor", "Investorni tanlang")}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(CashboxPayInvestor);
