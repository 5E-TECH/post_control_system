import { memo, type FC, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  onClose?: () => void;
  isShow?: boolean;
  /**
   * Telefonda (< 768) markazda emas, pastdan chiqadigan varaqa bo'lib
   * turadi (dizayn tizimi → «Oynalar»). Ichidagi blok kengligini o'zi
   * to'liq qiladi — faqat shunga tayyorlangan oynalar yoqadi.
   */
  sheetOnPhone?: boolean;
}

const Popup: FC<Props> = ({ children, onClose, isShow = false, sheetOnPhone = false }) => {
  if (!isShow) return null;

  return (
    <>
      <div
        onClick={onClose}
        className="fixed top-0 left-0 w-full h-screen bg-bp-scrim z-100"
      ></div>

      <div
        className={
          sheetOnPhone
            ? "z-101 fixed inset-x-0 bottom-0 md:inset-x-auto md:bottom-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2"
            : "z-101 fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
        }
      >
        {children}
      </div>
    </>
  );
};

export default memo(Popup);
