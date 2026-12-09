import { memo, type FC } from "react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router-dom";

interface Props {
  role: string;
}

const ChooseMail: FC<Props> = ({ role }) => {
  const { t } = useTranslation("mails");

  // «Qaytarish» faqat superadmin/admin uchun — `routes.tsx` dagi
  // `RequireRole` bilan bir xil. Registrator va logist qolgan uch tabni ko'radi.
  const canSeeReturnRequests = role === "superadmin" || role === "admin";
  const isStaff = canSeeReturnRequests || role === "registrator" || role === "logist";

  const links =
    isStaff
      ? [
          { to: "/mails", label: t("todayMails"), color: "emerald" },
          ...(canSeeReturnRequests
            ? [{ to: "/mails/return-requests", label: t("returnRequests"), color: "amber" }]
            : []),
          { to: "/mails/refused", label: t("refusedMails"), color: "red" },
          { to: "/mails/old", label: t("oldMails"), color: "blue" },
        ]
      : role === "courier"
        ? [
            { to: "/courier-mails", label: t("newMails"), color: "emerald" },
            { to: "/courier-mails/refused", label: t("refusedMails"), color: "red" },
            { to: "/courier-mails/old", label: t("oldMails"), color: "blue" },
          ]
        : [];

  // «Okean»: tab turi rangli nuqta bilan ajratiladi (matn doim bor).
  const dotClasses: Record<string, string> = {
    emerald: "bg-emerald-600 dark:bg-emerald-300",
    amber: "bg-amber-600 dark:bg-amber-300",
    red: "bg-red-600 dark:bg-red-300",
    blue: "bg-blue-600 dark:bg-blue-300",
  };

  /**
   * Segment ko'rinishidagi tablar (dizayn «CoreMails»): kompyuterda
   * tarkibicha eni, planshetda to'liq eni bir qatorda, telefonda
   * sig'masa 2 qatorga o'raladi (gorizontal skroll yo'q), bosish maydoni 44.
   */
  return (
    <div className="flex w-full flex-wrap gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 lg:w-fit">
      {links.map((link) => {
        const dot = dotClasses[link.color];

        return (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === "/mails" || link.to === "/courier-mails"}
            className={({ isActive }) =>
              `bp-focus flex h-11 flex-[1_1_auto] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-seg px-2.5 text-[13px] font-semibold transition md:h-9 md:gap-2 md:px-3 md:text-sm lg:flex-none lg:px-4 ${
                isActive
                  ? "bg-bp-seg-on text-bp-text shadow-bp-seg"
                  : "text-bp-muted hover:text-bp-text"
              }`
            }
          >
            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dot}`} />
            <span>{link.label}</span>
          </NavLink>
        );
      })}
    </div>
  );
};

export default memo(ChooseMail);
