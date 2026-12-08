import { memo } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import {
  ArrowLeft,
  UserPlus,
  Shield,
  ClipboardList,
  Truck,
  Store,
  HeadphonesIcon,
  TrendingUp,
} from "../../shared/ui/icons";
import { TONE_SOFT, cx } from "../../shared/ui/bp";

/**
 * «Okean» ko'rinish (dizayn «CreateAdmin…CreateInvestor», «…Tab», «…Mob»):
 * kompyuterda rol kartalari 2 ustun + forma yonma-yon; planshetda bitta
 * ustun, rollar 3 ustun; telefonda rollar 3 ustun, kichik kartalar.
 */
const CARD =
  "rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card";

const roleIcons: Record<string, React.ElementType> = {
  admin: Shield,
  registrator: ClipboardList,
  courier: Truck,
  market: Store,
  logist: HeadphonesIcon,
  investor: TrendingUp,
};

// Rol belgisi foni va rangi (tanlanmagan kartada). Tanlangan karta — asosiy rang.
const roleColors: Record<string, string> = {
  admin: TONE_SOFT.violet,
  registrator: TONE_SOFT.blue,
  courier: TONE_SOFT.amber,
  market: TONE_SOFT.emerald,
  logist: TONE_SOFT.teal,
  investor: TONE_SOFT.rose,
};

const CreateUser = () => {
  const { t } = useTranslation("users");
  const navigate = useNavigate();
  // Investor yaratish — faqat superadmin ko'radi.
  const role =
    useSelector((s: RootState) => s.roleSlice.role) ||
    localStorage.getItem("role") ||
    "";

  const roles = [
    { key: "admin", path: "", label: t("admin") },
    { key: "registrator", path: "registrator", label: t("registrator") },
    { key: "courier", path: "courier", label: t("courier") },
    { key: "market", path: "market", label: t("market") },
    { key: "logist", path: "logist", label: "Logist" },
    ...(role === "superadmin"
      ? [{ key: "investor", path: "investor", label: t("investor", "Investor") }]
      : []),
  ];

  return (
    <div className="px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="flex flex-col gap-4 lg:gap-5">
        {/* Header */}
        <div className="flex items-center gap-3 lg:gap-3.5">
          <button
            onClick={() => navigate(-1)}
            className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:bg-bp-strip hover:text-bp-text"
          >
            <ArrowLeft className="size-[18px]" />
          </button>
          <div className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px] md:size-11">
            <UserPlus className="size-5 md:size-[22px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-xl font-bold leading-tight tracking-[-0.02em] text-bp-text md:text-[22px]">
              {t("selectUserRole")}
            </h1>
            <p className="m-0 text-[13px] text-bp-muted">
              Yangi foydalanuvchi turini tanlang
            </p>
          </div>
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-5">
          {/* Left Side - Role Selection */}
          <div className={cx(CARD, "flex flex-col gap-3 p-3.5 md:gap-4 md:px-[22px] md:pb-[22px] md:pt-5")}>
            <h2 className="m-0 text-[15px] font-bold tracking-[-0.01em] text-bp-text">
              Foydalanuvchi turi
            </h2>
            <div className="grid grid-cols-3 gap-2 md:gap-3 lg:grid-cols-2">
              {roles.map((role) => {
                const Icon = roleIcons[role.key];
                const colors = roleColors[role.key];
                return (
                  <NavLink
                    key={role.key}
                    end={role.path === ""}
                    to={role.path}
                    className="bp-focus block rounded-bp-in md:rounded-bp-card"
                  >
                    {({ isActive }) => (
                      <div
                        className={cx(
                          "relative flex min-h-[84px] cursor-pointer flex-col justify-center rounded-bp-in border px-1.5 py-2.5 transition-all md:min-h-0 md:rounded-bp-card md:px-2.5 md:py-3.5 lg:px-3 lg:py-5",
                          isActive
                            ? "bp-primary border-transparent shadow-bp-brand"
                            : "border-bp-line bg-bp-card hover:border-bp-line-hover hover:shadow-bp-hover",
                        )}
                      >
                        <div className="flex flex-col items-center gap-2 text-center md:gap-2.5">
                          <div
                            className={cx(
                              "flex size-9 items-center justify-center rounded-[10px] md:size-12",
                              isActive ? "bg-white/20 text-white" : colors,
                            )}
                          >
                            <Icon className="size-[18px] md:size-[22px]" />
                          </div>
                          <span
                            className={`text-[13px] font-semibold md:text-sm ${isActive ? "text-white" : "text-bp-text"}`}
                          >
                            {role.label}
                          </span>
                        </div>
                      </div>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>

          {/* Right Side - Form */}
          <div className={cx(CARD, "p-4 md:px-6 md:pb-6 md:pt-[22px]")}>
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(CreateUser);
