import { memo } from "react";
import { useTranslation } from "react-i18next";
import { Info, Layers, TrendingDown, TrendingUp, Undo2, Wallet } from "../../../shared/ui/icons";
import { useCourierPenaltyAdmin } from "../../../shared/api/hooks/useCourierPenalty";
import { formatSum } from "../../../shared/lib/deadlineTone";
import { TabError, TabLoading } from "../components/TabState";

/**
 * YIG'INDI — «yoqilsa nima bo'ladi» ekrani.
 *
 * ⚠️ YOQISH QARORINI AYNAN SHU EKRAN HAL QILADI. Shuning uchun u
 * raqamlarni ko'rsatib qo'ya qolmaydi, ularni O'QIYDI ham: `capped_count`
 * yuqori bo'lsa, bitta tekis qoida yetarli emas va kechikish darajalari
 * kerak degan xulosa ochiq yoziladi.
 *
 * ⚠️ IKKI QATLAM BIRINCHI O'RINDA, ARALASH SON PASTDA. Ilgari eng
 * tepada «Shtraf 122 000» turardi — bu HAQIQIY va SINOV qatlamlarining
 * yig'indisi edi, pastda esa «Haqiqiy 20 000» yozilardi. Admin ikki sonni
 * bir-biriga to'g'rilay olmasdi va ikkalasiga ham ishonmay qo'yardi.
 * Endi birinchi qatorda kassa bilan solishtiriladigan son turadi,
 * aralash hisob esa ochiq «ikki qatlam birga» yorlig'i bilan pastda.
 */

const LayerCard = ({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone: "real" | "test";
}) => (
  <div
    className={`flex flex-col gap-1.5 rounded-bp-card border px-[18px] py-4 ${
      tone === "real"
        ? "border-bp-danger-line bg-bp-bad-soft"
        : "border-bp-warn bg-bp-warn-soft"
    }`}
  >
    <div
      className={`flex items-center gap-2 text-xs font-bold uppercase tracking-[0.04em] ${
        tone === "real"
          ? "text-bp-bad"
          : "text-bp-warn"
      }`}
    >
      {icon}
      {label}
    </div>
    <div
      className={`text-[28px] font-extrabold tracking-[-0.02em] tabular-nums md:text-[30px] ${
        tone === "real"
          ? "text-bp-bad"
          : "text-bp-warn"
      }`}
    >
      {value}
    </div>
    <p className="m-0 text-xs text-bp-muted">{hint}</p>
  </div>
);

const MiniStat = ({
  icon,
  label,
  value,
  sub,
  tone = "neutral",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone?: "neutral" | "bad" | "good";
}) => {
  const palette = {
    neutral: "text-bp-text",
    bad: "text-bp-bad",
    good: "text-bp-ok",
  }[tone];
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 shadow-bp-card">
      <div className="flex items-center gap-1.5 text-xs text-bp-muted">
        {icon}
        {label}
      </div>
      <div className={`text-xl font-bold tabular-nums ${palette}`}>{value}</div>
      {sub && (
        <div className="text-xs text-bp-faint">
          {sub}
        </div>
      )}
    </div>
  );
};

const SummaryTab = () => {
  const { t } = useTranslation("penalty");
  const { getSummary } = useCourierPenaltyAdmin();
  const { data, isLoading, isError, refetch } = getSummary();

  if (isError) return <TabError onRetry={() => refetch()} />;
  if (isLoading || !data) return <TabLoading />;

  /**
   * Pol qanchalik tez-tez ishlaganini ulushda ko'rsatamiz — yalang'och
   * son («12 ta») o'z-o'zidan hech narsa aytmaydi.
   */
  const cappedShare =
    data.penalty.count > 0
      ? Math.round((data.capped_count / data.penalty.count) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* ─── Qaror uchun ikki son ─── */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <LayerCard
          tone="real"
          icon={<Wallet className="size-3.5" />}
          label={t("summary.layerReal")}
          value={`${formatSum(data.real.net)} ${t("currency")}`}
          hint={t("summary.layerRealHint", { count: data.real.count })}
        />
        <LayerCard
          tone="test"
          icon={<Layers className="size-3.5" />}
          label={t("summary.layerShadow")}
          value={`${formatSum(data.shadow.net)} ${t("currency")}`}
          hint={t("summary.layerShadowHint", { count: data.shadow.count })}
        />
      </div>

      {/* ─── Tafsilot: ikki qatlam BIRGA ─── */}
      <div>
        <p className="mb-2.5 mt-0 flex items-center gap-2 text-[13px] font-semibold text-bp-muted">
          <Layers className="size-4" />
          {t("summary.breakdownTitle")}
        </p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MiniStat
            icon={<TrendingUp className="size-3.5" />}
            label={t("summary.penalty")}
            value={formatSum(data.penalty.sum)}
            sub={t("summary.entries", { count: data.penalty.count })}
            tone="bad"
          />
          <MiniStat
            icon={<TrendingDown className="size-3.5" />}
            label={t("summary.bonus")}
            value={formatSum(data.bonus.sum)}
            sub={t("summary.entries", { count: data.bonus.count })}
            tone="good"
          />
          <MiniStat
            icon={<Undo2 className="size-3.5" />}
            label={t("summary.waived")}
            value={formatSum(data.waiver.sum)}
            sub={t("summary.entries", { count: data.waiver.count })}
          />
          <MiniStat
            icon={<Info className="size-3.5" />}
            label={t("summary.couriersLabel")}
            value={String(data.couriers)}
            sub={t("summary.shadowEntries", { count: data.shadow_count })}
          />
        </div>
      </div>

      {/* ─── Xulosa, nafaqat raqam ─── */}
      <div
        className={`flex flex-col gap-1 rounded-bp-card border px-4 py-3.5 ${
          cappedShare > 50
            ? "border-bp-warn bg-bp-warn-soft"
            : "border-bp-border bg-bp-card shadow-bp-card"
        }`}
      >
        <div className="text-sm font-bold text-bp-text">
          {t("summary.cappedTitle", {
            count: data.capped_count,
            share: cappedShare,
          })}
        </div>
        <div className="text-[13px] leading-normal text-bp-muted">
          {cappedShare > 50 ? t("summary.cappedHigh") : t("summary.cappedLow")}
        </div>
      </div>
    </div>
  );
};

export default memo(SummaryTab);
