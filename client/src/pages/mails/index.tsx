import React from "react";
import ChooseMail from "./components/choose-mail";
import { Outlet } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import { Mail } from "../../shared/ui/icons";
import { PageHeader } from "../../shared/ui/bp";
import { useTranslation } from "react-i18next";

const Mails = () => {
  const { t } = useTranslation("mails");
  const role = useSelector((state: RootState) => state.roleSlice.role);

  const isCourier = role === "courier";
  const isSuperadmin = role === "superadmin" || role === "admin" || role === "registrator" || role === "logist";

  if (!isCourier && !isSuperadmin) return null;

  /**
   * «Okean»: sahifa asosiy karta ichida tabiiy oqimda (ichki skroll yo'q) —
   * sarlavha, tablar va tarkib birga aylanadi (dizayn «CoreMails»).
   * Kuryer tablari (`/courier-mails`) ham shu qobiqda — ularning
   * `h-full` ildizlari bu yerda oddiy balandlikka tushadi.
   */
  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* Header */}
      <PageHeader
        icon={<Mail />}
        title={t("title") || "Pochtalar"}
        subtitle={isCourier ? "Sizga tayinlangan pochtalar" : "Viloyatlar bo'yicha pochtalar"}
      />

      {/* Tabs */}
      <div>
        {/* Haqiqiy rol uzatiladi: avval har bir xodimga "superadmin"
            berilardi va registrator/logist «Qaytarish» tabini ko'rib,
            RequireRole bloklagan sahifaga tushardi. */}
        <ChooseMail role={role ?? ""} />
      </div>

      {/* Content */}
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
};

export default React.memo(Mails);
