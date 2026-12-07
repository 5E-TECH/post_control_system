import { Trash2, Loader2, Phone, User } from "../../../../shared/ui/icons";
import { memo, useEffect, useState, type FC } from "react";
import TableSkeleton from "../../../orders/components/ordersTabelSkeleton/ordersTableSkeleton";
import { useTranslation } from "react-i18next";
import { Pagination, Switch, type PaginationProps } from "antd";
import { useParamsHook } from "../../../../shared/hooks/useParams";
import { useDispatch } from "react-redux";
import { setUserFilter } from "../../../../shared/lib/features/user-filters";
import { useNavigate } from "react-router-dom";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import ConfirmPopup from "../../../../shared/components/confirmPopup";
import { EmptyState, TABLE, TONE_SOFT, cx } from "../../../../shared/ui/bp";

/**
 * Planshet va tor kompyuter (< 1280): «TELEFON» ustuni yashirin, raqam ism
 * ostida (dizayn «UsersAllTab» — 6 ustun sig'maydi). `index.css` dagi
 * `@media (max-width: 900px)` qoidasi jadvalni kartaga aylantiradi (th
 * yashiriladi, td grid bo'ladi) — shu yerda `!` bilan oddiy jadval
 * ko'rinishi qaytariladi (Buyurtmalar ro'yxatidagidek).
 */
const MD_ROW = "max-xl:border-b-0!";
const MD_TH = "max-xl:table-cell! max-xl:px-3";
const MD_TD = "max-xl:table-cell! max-xl:border-b-0! max-xl:px-3! max-xl:py-2.5!";
const XL_ONLY = "max-xl:hidden!";

/** Okean sahifalash: «Jami: N ta» sahifalar bilan birga markazda. */
const PAGINATION_CLS =
  "cursor-pointer tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center";

/** Rol va holat yorliqlari: jadvalda 24 px, telefon kartasida 22 px. */
const PILL =
  "inline-flex h-6 items-center whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold";
const PILL_SM =
  "inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-bp-pill px-[9px] text-xs font-semibold";
const OK_SOFT = "bg-bp-ok-soft text-bp-ok";
const BAD_SOFT = "bg-bp-bad-soft text-bp-bad";

/** «O'chirish» (faqat ikonka): jadvalda 32, telefonda 40 px. */
const TRASH_BTN =
  "bp-focus flex cursor-pointer items-center justify-center text-bp-faint transition-colors hover:bg-bp-bad-soft hover:text-bp-danger disabled:cursor-not-allowed disabled:bg-transparent disabled:text-bp-dis-fg";

interface Props {
  data: any[];
  isLoading: boolean;
  total?: number;
}

const UsersTableComp: FC<Props> = ({ data, isLoading, total = 1 }) => {
  const { t } = useTranslation("users");

  const { getParam, setParam, removeParam } = useParamsHook();
  const page = Number(getParam("page") || 1);
  const limit = Number(getParam("limit") || 10);

  const onChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    if (newPage === 1) {
      removeParam("page");
    } else {
      setParam("page", newPage);
    }

    if (newLimit === 10) {
      removeParam("limit");
    } else {
      setParam("limit", newLimit);
    }
  };

  const dispatch = useDispatch();
  useEffect(() => {
    dispatch(setUserFilter({ name: "page", value: Number(page) }));
    dispatch(setUserFilter({ name: "limit", value: Number(limit) }));
  }, [page, limit]);

  const navigate = useNavigate();

  const { handleSuccess, handleApiError } = useApiNotification();
  const { updateUser, removeUser } = useUser();

  const onChangeChecked = (checked: boolean, user: any) => {
    const id = user?.id;
    const role = user?.role;
    const status = checked ? "active" : "inactive";

    updateUser.mutate(
      { role, id, data: { status } },
      {
        onSuccess: () =>
          handleSuccess(`Foydalanuvchini holati muvaffaqiyatli yangilandi`),
        onError: (err) =>
          handleApiError(err, `Foydalanuvchini holatini yangilashda xatolik`),
      }
    );
  };

  const [popup, setPopup] = useState(false);
  const [deleteItem, setDeleteItem] = useState<any>(null);

  const confirmDelete = () => {
    if (!deleteItem?.id) return;
    removeUser.mutate(deleteItem.id, {
      onSuccess: () => {
        handleSuccess(`Foydalanuvchi muvaffaqiyatli o'chirildi`);
        setPopup(false);
      },
      onError: (err) =>
        handleApiError(err, "Foydalanuvchini o'chirishda xatolik"),
    });
  };

  const formatPhoneNumber = (phone: string) => {
    if (!phone) return "";
    return phone
      .replace(/\D/g, "")
      .replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, "+$1 $2 $3 $4 $5");
  };

  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      superadmin:
        TONE_SOFT.red,
      admin:
        TONE_SOFT.violet,
      registrator:
        TONE_SOFT.blue,
      market:
        TONE_SOFT.emerald,
      courier:
        TONE_SOFT.amber,
    };
    return (
      colors[role] ||
      TONE_SOFT.zinc
    );
  };

  if (isLoading) {
    // Skelet `<tbody>` qaytaradi — jadval ichida. 900 px qoidasi kataklarni
    // kartaga aylantirmasin; telefonda faqat ikki ustun.
    return (
      <div className="max-xl:[&_td]:table-cell! max-xl:[&_tr]:border-b! max-xl:[&_tr]:border-bp-border! max-md:[&_td:nth-child(n+3)]:hidden!">
        <table className="w-full border-collapse">
          <TableSkeleton rows={10} columns={5} />
        </table>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={<User />}
        title="Foydalanuvchilar topilmadi"
        description="Hozircha hech qanday foydalanuvchi yo'q"
        className="max-md:px-5 max-md:py-12 md:py-16"
      />
    );
  }

  return (
    <div>
      {/* Desktop Table (planshet / tor kompyuterda telefon ism ostida) */}
      <div className={cx("hidden md:block", TABLE.wrap)}>
        <table className={TABLE.table}>
          <thead>
            <tr className={cx(TABLE.headRow, MD_ROW)}>
              <th className={cx(TABLE.th, "w-14 max-xl:table-cell! max-xl:w-6 max-xl:pl-4 max-xl:pr-1")}>
                #
              </th>
              <th className={cx(TABLE.th, MD_TH)}>
                {t("NAME")}
                <span className="xl:hidden"> / {t("PHONE")}</span>
              </th>
              <th className={cx(TABLE.th, XL_ONLY)}>
                {t("PHONE")}
              </th>
              <th className={cx(TABLE.th, MD_TH)}>
                {t("ROLE")}
              </th>
              <th className={cx(TABLE.th, MD_TH)}>
                {t("STATUS")}
              </th>
              <th className={cx(TABLE.th, "w-32 text-center", MD_TH, "max-xl:w-auto max-xl:pr-4")}>
                {t("ACTION")}
              </th>
            </tr>
          </thead>
          <tbody className="text-bp-text">
            {data?.map((user: any, inx: number) => (
              <tr
                key={user?.id}
                onClick={() => navigate(`/user-profile/${user?.id}`)}
                className={cx(TABLE.row, "cursor-pointer", MD_ROW)}
              >
                <td className={cx(TABLE.td, "whitespace-nowrap max-xl:table-cell! max-xl:border-b-0! max-xl:py-2.5! max-xl:pl-4! max-xl:pr-1!")}>
                  <span className="text-sm text-bp-faint tabular-nums">
                    {(page - 1) * limit + inx + 1}
                  </span>
                </td>
                <td className={cx(TABLE.td, MD_TD)}>
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-bp-brand-soft text-bp-brand-ink">
                      <User className="size-4" />
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="max-w-[220px] truncate text-sm font-semibold text-bp-text max-xl:max-w-none">
                        {user?.name}
                      </span>
                      {/* Planshet: telefon ism ostida (ustuni yashirin) */}
                      <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-bp-muted tabular-nums xl:hidden">
                        <Phone className="size-[13px] shrink-0 text-bp-faint" />
                        {formatPhoneNumber(user?.phone_number)}
                      </span>
                    </div>
                  </div>
                </td>
                <td className={cx(TABLE.td, XL_ONLY)}>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <Phone className="size-[15px] shrink-0 text-bp-faint" />
                    <span className="text-sm text-bp-muted tabular-nums">
                      {formatPhoneNumber(user?.phone_number)}
                    </span>
                  </div>
                </td>
                <td className={cx(TABLE.td, MD_TD)}>
                  <span
                    className={`${PILL} ${getRoleBadgeColor(user?.role)}`}
                  >
                    {t(user?.role)}
                  </span>
                </td>
                <td className={cx(TABLE.td, MD_TD)}>
                  <span
                    className={`${PILL} ${
                      user?.status === "active"
                        ? OK_SOFT
                        : BAD_SOFT
                    }`}
                  >
                    {t(user?.status)}
                  </span>
                </td>
                <td className={cx(TABLE.td, "text-center whitespace-nowrap", MD_TD, "max-xl:pr-4!")}>
                  <div
                    className="inline-flex items-center gap-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Switch
                      size="small"
                      className={`${
                        user?.status === "active"
                          ? "bg-green-500!"
                          : "bg-red-500!"
                      }`}
                      checked={user?.status === "active"}
                      onChange={(checked) => onChangeChecked(checked, user)}
                    />
                    <button
                      onClick={() => {
                        setDeleteItem(user);
                        setPopup(true);
                      }}
                      disabled={removeUser.isPending}
                      className={cx(TRASH_BTN, "size-8 rounded-bp-seg")}
                    >
                      {removeUser.isPending && deleteItem?.id === user.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Trash2 className="size-4" />
                      )}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-bp-border md:hidden">
        {data?.map((user: any) => (
          <div
            key={user?.id}
            onClick={() => navigate(`/user-profile/${user?.id}`)}
            className="cursor-pointer p-3.5 transition-colors hover:bg-bp-row-hover active:bg-bp-row-sel"
          >
            <div className="flex items-start gap-3">
              {/* Avatar */}
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bp-brand-soft text-bp-brand-ink">
                <User className="size-[18px]" />
              </div>

              {/* Content */}
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="m-0 truncate text-[15px] font-bold text-bp-text">
                      {user?.name}
                    </p>
                    <p className="m-0 flex items-center gap-1.5 text-[13px] text-bp-muted tabular-nums">
                      <Phone className="size-3.5 shrink-0 text-bp-faint" />
                      {formatPhoneNumber(user?.phone_number)}
                    </p>
                  </div>
                  <span
                    className={`${PILL_SM} ${
                      user?.status === "active"
                        ? OK_SOFT
                        : BAD_SOFT
                    }`}
                  >
                    {t(user?.status)}
                  </span>
                </div>

                {/* Bottom Row */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`${PILL} ${getRoleBadgeColor(user?.role)}`}
                  >
                    {t(user?.role)}
                  </span>

                  <div
                    className="flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Switch
                      className={`${
                        user?.status === "active"
                          ? "bg-green-500!"
                          : "bg-red-500!"
                      }`}
                      checked={user?.status === "active"}
                      onChange={(checked) => onChangeChecked(checked, user)}
                    />
                    <button
                      onClick={() => {
                        setDeleteItem(user);
                        setPopup(true);
                      }}
                      disabled={removeUser.isPending}
                      className={cx(TRASH_BTN, "size-10 rounded-bp-ctl")}
                    >
                      {removeUser.isPending && deleteItem?.id === user.id ? (
                        <Loader2 className="size-[18px] animate-spin" />
                      ) : (
                        <Trash2 className="size-[18px]" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Pagination */}
      {total && total > 0 && (
        <div className="flex flex-col items-center gap-2.5 border-t border-bp-border px-3 py-3.5 sm:flex-row sm:justify-center md:px-5">
          <span className="text-sm text-bp-muted tabular-nums sm:hidden">
            Jami: <b className="text-bp-text">{total}</b> ta
          </span>
          <Pagination
            showSizeChanger
            current={page}
            total={total}
            pageSize={limit}
            onChange={onChange}
            size="small"
            responsive
            className={PAGINATION_CLS}
            showTotal={(total) => (
              <span className="hidden text-sm text-bp-muted tabular-nums sm:inline">
                Jami: <b className="text-bp-text">{total}</b> ta
              </span>
            )}
          />
        </div>
      )}

      {/* Delete Confirmation Popup */}
      <ConfirmPopup
        isShow={popup}
        title={`"${deleteItem?.name}" foydalanuvchini o'chirishni tasdiqlaysizmi?`}
        description="Bu amalni ortga qaytarib bo'lmaydi."
        confirmText="Ha, o'chir"
        cancelText="Bekor qilish"
        onConfirm={confirmDelete}
        onCancel={() => setPopup(false)}
      />
    </div>
  );
};

export default memo(UsersTableComp);
