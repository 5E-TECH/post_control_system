import React, { useState, useRef, useEffect } from "react";
import UsersStatistics from "./components/users-statistics";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import {
  resetUserFilter,
  setUserFilter,
  type IUserFilter,
} from "../../shared/lib/features/user-filters";
import type { RootState } from "../../app/store";
import {
  Users as UsersIcon,
  Search,
  Filter,
  Plus,
  RotateCcw,
  ChevronDown,
} from "../../shared/ui/icons";
import { buildAdminPath } from "../../shared/const";
import { useParamsHook } from "../../shared/hooks/useParams";
import {
  Button,
  Card,
  FIELD,
  IconTile,
  PageHeader,
  cx,
} from "../../shared/ui/bp";

/**
 * Filtr maydonlari (dizayn «UsersAll»): 40 px, telefonda 44 px. Qiymat
 * tanlangan yoki ro'yxat ochiq bo'lsa — chegara focus + halqa.
 */
const DD_BTN =
  "bp-focus flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-left text-sm transition hover:border-bp-line-hover max-md:h-11 max-md:px-3";
const DD_ON = "border-bp-focus! shadow-bp-ring";
const DD_MENU =
  "absolute z-20 mt-1.5 flex w-full flex-col gap-0.5 rounded-bp-in border border-bp-line bg-bp-card p-1.5 shadow-bp-pop";
const DD_OPT =
  "flex min-h-9 cursor-pointer items-center rounded-bp-seg px-3 py-1.5 text-sm transition-colors max-md:min-h-11";

const Users = () => {
  const { t } = useTranslation("users");
  const { pathname } = useLocation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const form = useSelector((state: RootState) => state.setUserFilter);

  const { getParam, setParam, removeParam } = useParamsHook();
  const [searchValue, setSearchValue] = useState(getParam("search") || "");

  // Dropdown states
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const roleDropdownRef = useRef<HTMLDivElement>(null);
  const statusDropdownRef = useRef<HTMLDivElement>(null);

  // Click outside handler
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        roleDropdownRef.current &&
        !roleDropdownRef.current.contains(event.target as Node)
      ) {
        setRoleDropdownOpen(false);
      }
      if (
        statusDropdownRef.current &&
        !statusDropdownRef.current.contains(event.target as Node)
      ) {
        setStatusDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Sync search from URL params to Redux on mount
  useEffect(() => {
    const searchParam = getParam("search");
    if (searchParam) {
      dispatch(setUserFilter({ name: "search", value: searchParam }));
    }
  }, []);

  const isChecked = pathname.startsWith(
    buildAdminPath("all-users/create-user")
  );

  if (isChecked) return <Outlet />;

  // Ro'yxat serverdagi `user` / `user/except-market` qaytaradigan rollar bilan
  // bir xil bo'lishi kerak (logist va operator ilgari filtrda yo'q edi).
  const roles = [
    "superadmin",
    "admin",
    "registrator",
    "logist",
    "market",
    "operator",
    "courier",
    "investor",
  ];
  const status = ["active", "inactive"];

  const handleFilterChange = (name: keyof IUserFilter, value: string) => {
    dispatch(setUserFilter({ name, value }));
  };

  const handleClear = () => {
    dispatch(resetUserFilter());
    setSearchValue("");
    removeParam("search");
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchValue(value);
    dispatch(setUserFilter({ name: "search", value: value || null }));
    if (value) {
      setParam("search", value);
    } else {
      removeParam("search");
    }
  };

  const hasFilters = form.role || form.status || searchValue;

  return (
    <div className="px-4 pb-6 pt-[18px] md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="flex flex-col gap-4 lg:gap-5">
        {/* Header — telefonda tugma sarlavha ostida, to'liq kenglikda */}
        <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
          <PageHeader
            icon={<UsersIcon />}
            title={t("title")}
            subtitle="Foydalanuvchilarni boshqarish"
          />

          <Button
            variant="primary"
            onClick={() => navigate(buildAdminPath("all-users/create-user"))}
            className="max-md:h-12 max-md:w-full max-md:text-[15px] max-md:[&_svg]:size-[18px]"
          >
            <Plus />
            <span>{t("addNewUser")}</span>
            <span className="hidden">Qo'shish</span>
          </Button>
        </div>

        {/* Statistics */}
        <UsersStatistics />

        {/* Filters Card — telefonda: sarlavha + «Tozalash» bir qatorda,
            ostida qidiruv, keyin ikki ustunda rol va holat */}
        <Card className="relative z-[2] flex flex-col gap-3.5 p-3.5 max-md:grid max-md:grid-cols-2 max-md:gap-x-2 max-md:gap-y-2.5 md:px-5 md:pb-[18px] md:pt-4">
          {/* Filter Header */}
          <div className="flex min-w-0 items-center gap-2.5 max-md:order-1">
            <IconTile icon={<Filter />} size="sm" />
            <span className="text-[15px] font-bold tracking-[-0.01em] text-bp-text">
              {t("filters")}
            </span>
          </div>

          {/* Filter Controls */}
          <div className="grid grid-cols-2 gap-3 max-md:contents lg:grid-cols-4">
            {/* Role Filter */}
            <div className="relative min-w-0 max-md:order-4" ref={roleDropdownRef}>
              <button
                onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
                className={cx(DD_BTN, (form.role || roleDropdownOpen) && DD_ON)}
              >
                <span className={form.role ? "truncate text-bp-text" : "truncate text-bp-faint"}>
                  {form.role ? t(form.role) : t("selectRole")}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-bp-faint transition-transform ${roleDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>
              {roleDropdownOpen && (
                <div className={DD_MENU}>
                  <div
                    onClick={() => {
                      handleFilterChange("role", "");
                      setRoleDropdownOpen(false);
                    }}
                    className={cx(DD_OPT, "text-bp-muted hover:bg-bp-row-hover")}
                  >
                    {t("selectRole")}
                  </div>
                  {roles.map((role) => (
                    <div
                      key={role}
                      onClick={() => {
                        handleFilterChange("role", role);
                        setRoleDropdownOpen(false);
                      }}
                      className={`${DD_OPT} ${
                        form.role === role
                          ? "bg-bp-brand-soft font-semibold text-bp-brand-ink"
                          : "text-bp-text hover:bg-bp-row-hover"
                      }`}
                    >
                      {t(role)}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Status Filter */}
            <div className="relative min-w-0 max-md:order-5" ref={statusDropdownRef}>
              <button
                onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
                className={cx(DD_BTN, (form.status || statusDropdownOpen) && DD_ON)}
              >
                <span className={form.status ? "truncate text-bp-text" : "truncate text-bp-faint"}>
                  {form.status ? t(form.status) : t("selectStatus")}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-bp-faint transition-transform ${statusDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>
              {statusDropdownOpen && (
                <div className={DD_MENU}>
                  <div
                    onClick={() => {
                      handleFilterChange("status", "");
                      setStatusDropdownOpen(false);
                    }}
                    className={cx(DD_OPT, "text-bp-muted hover:bg-bp-row-hover")}
                  >
                    {t("selectStatus")}
                  </div>
                  {status.map((s) => (
                    <div
                      key={s}
                      onClick={() => {
                        handleFilterChange("status", s);
                        setStatusDropdownOpen(false);
                      }}
                      className={`${DD_OPT} ${
                        form.status === s
                          ? "bg-bp-brand-soft font-semibold text-bp-brand-ink"
                          : "text-bp-text hover:bg-bp-row-hover"
                      }`}
                    >
                      {t(s)}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Search Input */}
            <div className="relative max-md:order-3 max-md:col-span-2">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
              <input
                value={searchValue}
                onChange={handleSearchChange}
                className={cx(FIELD, "w-full pl-10 max-md:h-11 max-md:text-base")}
                type="text"
                placeholder={`${t("searchUser")}...`}
              />
            </div>

            {/* Clear Button — faqat filtr bo'lsa faol (chegarali qizil) */}
            <Button
              variant="danger"
              onClick={handleClear}
              disabled={!hasFilters}
              className="w-full max-md:order-2 max-md:w-auto max-md:justify-self-end max-md:px-3"
            >
              <RotateCcw />
              {t("clear")}
            </Button>
          </div>
        </Card>

        {/* Users Table Container */}
        <Card className="overflow-hidden">
          <Outlet />
        </Card>
      </div>
    </div>
  );
};

export default React.memo(Users);
