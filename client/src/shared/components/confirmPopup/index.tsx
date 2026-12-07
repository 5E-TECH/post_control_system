import { useId, type FC } from "react";
import Popup from "../../ui/Popup";
import { Button, cx } from "../../ui/bp";

interface IConfirmPopupProps {
  isShow: boolean;
  title?: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  /**
   * Tasdiqlash tugmasining rangi (masalan, Okean asosiy rangi yoki yashil).
   * Berilmasa — qaytarib bo'lmaydigan amal uchun to'la qizil tugma.
   */
  confirmClassName?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Tugma o'lchami va shakli — rang `confirmClassName` dan keladi. */
const CONFIRM_BASE =
  "bp-focus inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-ctl px-4 text-sm font-semibold transition-colors";

/**
 * «Okean» tasdiqlash oynasi (dizayn tizimi → «Oynalar»): sarlavha, izoh,
 * pastda ikki tugma — chapda «Bekor qilish», o'ngda amal. Telefonda
 * pastdan chiqadigan varaqa.
 */
const ConfirmPopup: FC<IConfirmPopupProps> = ({
  isShow,
  title = "Tasdiqlaysizmi?",
  description = "Bu amalni ortga qaytarib bo‘lmaydi.",
  confirmText = "Ha",
  cancelText = "Bekor qilish",
  confirmClassName,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();

  return (
    <Popup isShow={isShow} onClose={onCancel} sheetOnPhone>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full rounded-t-[24px] border border-bp-border bg-bp-card px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-7 text-center text-bp-text shadow-bp-pop md:w-[400px] md:rounded-bp-card md:p-6"
      >
        <h2 id={titleId} className="m-0 text-lg font-bold tracking-[-0.01em]">
          {title}
        </h2>
        {description && (
          <p className="mb-0 mt-2 text-sm text-bp-muted">{description}</p>
        )}

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={onCancel} className="max-md:h-12">
            {cancelText}
          </Button>
          {confirmClassName ? (
            <button
              onClick={onConfirm}
              type="button"
              className={cx(CONFIRM_BASE, "max-md:h-12", confirmClassName)}
            >
              {confirmText}
            </button>
          ) : (
            <Button variant="danger-solid" onClick={onConfirm} className="max-md:h-12">
              {confirmText}
            </Button>
          )}
        </div>
      </div>
    </Popup>
  );
};

export default ConfirmPopup;
