import { memo } from "react";
import { Button } from "../../ui/bp";
import { AlertCircle, RefreshCw } from "../../ui/icons";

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
      className="max-w-screen-2xl mx-auto mb-4 flex flex-col gap-2.5 rounded-bp-in border border-bp-danger-line bg-bp-bad-soft px-3.5 py-3 text-sm leading-[1.45] text-bp-bad md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3 md:px-4"
    >
      <span className="flex min-w-0 items-start gap-2 md:flex-1">
        <AlertCircle className="mt-px size-[18px] shrink-0" />
        <span>
          {what} yuklanmadi — ko'rsatilgan summalar haqiqiy emas. Internetni
          tekshiring va qayta yuklang.
        </span>
      </span>
      <Button
        variant="danger-solid"
        onClick={onRetry}
        className="max-md:h-11 max-md:w-full"
      >
        <RefreshCw />
        Qayta yuklash
      </Button>
    </div>
  );
};

export default memo(LoadErrorBanner);
