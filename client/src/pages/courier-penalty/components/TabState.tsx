import { AlertCircle, Loader2, RefreshCw } from "../../../shared/ui/icons";
import { useTranslation } from "react-i18next";
import { Button } from "../../../shared/ui/bp";

/**
 * YUKLANISH / XATO / BO'SH — UCHALASI UCHUN YAGONA KO'RINISH.
 *
 * ⚠️ NEGA BU FAYL BOR. Ilgari har tab faqat `isLoading` va `!data` ni
 * ko'rardi. So'rov 403/500 bilan yiqilsa `data` undefined qolib, ekranda
 * «ma'lumot yo'q» chiqardi — Kechikkanlar tabi esa YASHIL «hammasi
 * joyida» deb yozardi, ya'ni buzilgan so'rov XUSHXABARGA aylanardi va
 * nosozlikni topib bo'lmasdi. Endi xato alohida, qizil va qayta urinish
 * tugmasi bilan ko'rsatiladi.
 */

export const TabLoading = () => (
  <div className="flex items-center justify-center gap-2 rounded-bp-card border border-bp-border bg-bp-card py-16 text-sm text-bp-muted shadow-bp-card">
    <Loader2 className="size-4 animate-spin" />
    <span>…</span>
  </div>
);

export const TabError = ({ onRetry }: { onRetry?: () => void }) => {
  const { t } = useTranslation("penalty");
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-bp-card border border-bp-danger-line bg-bp-bad-soft p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-bp-in bg-bp-card text-bp-bad">
        <AlertCircle className="size-5" />
      </span>
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
        <p className="m-0 text-[15px] font-bold text-bp-bad">
          {t("state.errorTitle")}
        </p>
        <p className="m-0 text-[13px] leading-normal text-bp-muted">
          {t("state.errorHint")}
        </p>
      </div>
      {onRetry && (
        <Button
          variant="danger"
          onClick={onRetry}
          className="max-md:h-12 max-md:w-full"
        >
          <RefreshCw />
          {t("state.retry")}
        </Button>
      )}
    </div>
  );
};

export const TabEmpty = ({
  icon,
  title,
  hint,
  tone = "neutral",
}: {
  icon: React.ReactNode;
  title: string;
  hint?: string;
  tone?: "neutral" | "good";
}) => (
  <div
    className={`flex flex-col items-center gap-2 rounded-bp-card border px-5 py-12 text-center ${
      tone === "good"
        ? "border-bp-ok bg-bp-ok-soft"
        : "border-bp-border bg-bp-card shadow-bp-card"
    }`}
  >
    <div
      className={
        tone === "good"
          ? "text-bp-ok"
          : "text-bp-faint"
      }
    >
      {icon}
    </div>
    <p
      className={`m-0 text-base font-bold ${
        tone === "good"
          ? "text-bp-ok"
          : "text-bp-text"
      }`}
    >
      {title}
    </p>
    {hint && (
      <p className="m-0 max-w-[360px] text-sm leading-normal text-bp-muted">
        {hint}
      </p>
    )}
  </div>
);
