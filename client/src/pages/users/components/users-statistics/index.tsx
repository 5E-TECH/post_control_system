import { memo } from "react";
import { NavLink } from "react-router-dom";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import { useTranslation } from "react-i18next";
import { buildAdminPath } from "../../../../shared/const";
import { Users, Store, Briefcase } from "../../../../shared/ui/icons";
import { TONE_SOFT } from "../../../../shared/ui/bp";

/**
 * Tanlangan bo'lim kartasi — chegara focus + halqa (dizayn «UsersAll»).
 * Telefonda: son va belgi tepada, nom pastda; birinchi karta to'liq kenglikda.
 * Planshetda belgi tepada, kompyuterda o'ngda.
 */
const CARD_ON = "border-bp-focus shadow-bp-ring";
const CARD_OFF =
  "border-bp-border shadow-bp-card hover:border-bp-line-hover hover:shadow-bp-hover";

const UsersStatistics = () => {
  const { t } = useTranslation("users");
  const { getUser } = useUser();
  const { data: allUsers } = getUser({ limit: 0 });

  const markets = Array.isArray(allUsers?.data?.data)
    ? allUsers?.data?.data?.filter((user: any) => user.role === "market")
    : [];

  const users = Array.isArray(allUsers?.data?.data)
    ? allUsers?.data?.data?.filter((user: any) => user.role !== "market")
    : [];

  const stats = [
    {
      label: t("allUsers"),
      value: allUsers?.data?.total || 0,
      icon: Users,
      color: "purple",
      path: "",
    },
    {
      label: t("markets"),
      value: markets?.length || 0,
      icon: Store,
      color: "emerald",
      path: buildAdminPath("all-users/markets"),
    },
    {
      label: t("employees"),
      value: users?.length || 0,
      icon: Briefcase,
      color: "blue",
      path: buildAdminPath("all-users/users"),
    },
  ];

  const getColorClasses = (color: string, isActive: boolean) => {
    const colors: Record<string, { bg: string; icon: string; border: string }> = {
      purple: {
        bg: TONE_SOFT.violet,
        icon: "",
        border: isActive ? CARD_ON : CARD_OFF,
      },
      emerald: {
        bg: TONE_SOFT.emerald,
        icon: "",
        border: isActive ? CARD_ON : CARD_OFF,
      },
      blue: {
        bg: TONE_SOFT.blue,
        icon: "",
        border: isActive ? CARD_ON : CARD_OFF,
      },
    };
    return colors[color] || colors.purple;
  };

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3 lg:gap-4">
      {stats.map((stat, index) => (
        <NavLink
          key={index}
          end={stat.path === ""}
          to={stat.path}
          className="bp-focus block rounded-bp-card max-md:first:col-span-2"
        >
          {({ isActive }) => {
            const colorClasses = getColorClasses(stat.color, isActive);
            return (
              <div
                className={`h-full rounded-bp-card border bg-bp-card p-2.5 text-bp-text transition-all max-md:min-h-[84px] md:px-5 md:py-[18px] ${colorClasses.border}`}
              >
                <div className="grid h-full grid-cols-[minmax(0,1fr)_auto] content-between items-center gap-1.5 md:flex md:flex-col-reverse md:items-start md:justify-end md:gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="contents md:flex md:w-full md:min-w-0 md:flex-col md:gap-1 lg:flex-1">
                    <p className="order-3 col-span-2 m-0 truncate text-xs font-semibold leading-tight text-bp-muted md:order-none md:text-[13px] md:font-medium">
                      {stat.label}
                    </p>
                    <p className="order-1 m-0 text-xl font-bold leading-tight tracking-[-0.02em] tabular-nums text-bp-text md:order-none md:text-[28px]">
                      {stat.value}
                    </p>
                  </div>
                  <div
                    className={`order-2 flex size-7 shrink-0 items-center justify-center rounded-bp-seg md:order-none md:size-12 md:rounded-bp-in ${colorClasses.bg}`}
                  >
                    <stat.icon className={`size-4 md:size-[22px] ${colorClasses.icon}`} />
                  </div>
                </div>
              </div>
            );
          }}
        </NavLink>
      ))}
    </div>
  );
};

export default memo(UsersStatistics);
