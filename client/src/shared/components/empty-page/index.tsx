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
        className="w-[180px] h-[180px] object-contain mb-4"
      />
      <p className="text-gray-500 dark:text-gray-300 text-lg">{t("noData")}</p>
    </div>
  );
};

export default memo(EmptyPage);
