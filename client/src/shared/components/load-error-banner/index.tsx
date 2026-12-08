import { memo } from "react";

/**
 * MA'LUMOT YUKLANMADI — OGOHLANTIRISH.
 *
 * ⚠️ 2026-12-03 audit (client-12): kassa va balans sahifalari so'rov xatosini
 * ko'rsatmasdi — balans jimgina "0 so'm" bo'lib ko'rinardi, kassir yoki
 * kuryer buni haqiqiy qoldiq deb o'ylab adashardi. Endi xato aniq aytiladi
 * va qayta yuklash tugmasi beriladi.
 */
const LoadErrorBanner = ({
  show,
  onRetry,
  what = "Kassa ma'lumoti",
}: {
  show: boolean;
  onRetry: () => void;
  what?: string;
}) => {
  if (!show) return null;
  return (
    <div
      role="alert"
      className="max-w-screen-2xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-300"
    >
      <span>
        {what} yuklanmadi — ko'rsatilgan summalar haqiqiy emas. Internetni
        tekshiring va qayta yuklang.
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700"
      >
        Qayta yuklash
      </button>
    </div>
  );
};

export default memo(LoadErrorBanner);
