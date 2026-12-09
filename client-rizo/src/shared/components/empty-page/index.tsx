import { memo } from "react";
import { useTranslation } from "react-i18next";
import noDataImg from "../../assets/logo.svg";

const EmptyPage = () => {
  // `dashboard.noData` — uchala tilda bor ("Ma'lumot topilmadi").
  // Avval inglizcha "No data found" qotib yozilgan edi.
  const { t } = useTranslation("dashboard");
  return (
    <div className="flex flex-col justify-center items-center w-full h-full">
      <img
        src={noDataImg}
        alt=""
        className="mb-3 size-16 rounded-full bg-bp-brand-soft object-contain p-4"
      />
      <p className="m-0 text-base font-bold text-bp-text">{t("noData")}</p>
    </div>
  );
};

export default memo(EmptyPage);
