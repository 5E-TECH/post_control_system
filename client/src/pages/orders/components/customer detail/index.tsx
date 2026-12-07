import { memo, type FC, useState } from "react";
import { useNavigate } from "react-router-dom";
import { User, Phone, Edit3, X, Save, Loader2 } from "../../../../shared/ui/icons";
import Popup from "../../../../shared/ui/Popup";
import { useOrder } from "../../../../shared/api/hooks/useOrder";
import { Input } from "antd";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { useTranslation } from "react-i18next";
import { buildAdminPath } from "../../../../shared/const";
import { formatPhone } from "../../../../shared/helpers/formatPhone";
import { Button } from "../../../../shared/ui/bp";

interface IProps {
  customer: {
    name: string;
    phone_number: string;
    id: string;
  } | null;
  canEdit?: boolean;
}

const CustomerDetail: FC<IProps> = ({ customer, canEdit: canEditProp }) => {
  const { t } = useTranslation("orderList");
  const navigate = useNavigate();
  if (!customer) return null;
  const { role } = useSelector((state: RootState) => state.roleSlice);

  const [isShowPopup, setIsShowPopup] = useState(false);
  const { updateOrdersUserPhoneAndName } = useOrder();

  const [name, setName] = useState(customer.name);
  const [phoneNumber, setPhoneNumber] = useState(customer.phone_number);

  const handleOpenPopup = (e: React.MouseEvent) => {
    e.stopPropagation();
    setName(customer.name);
    setPhoneNumber(customer.phone_number);
    setIsShowPopup(true);
  };

  const { handleApiError, handleSuccess } = useApiNotification();

  const handleSave = () => {
    const updatedCustomer = {
      name,
      phone_number: phoneNumber,
    };

    updateOrdersUserPhoneAndName.mutate(
      {
        id: customer.id,
        data: updatedCustomer,
      },
      {
        onSuccess: () => {
          setIsShowPopup(false);
          handleSuccess("Order manzili muvaffaqiyatli yangilandi");
        },
        onError: (err: any) => {
          handleApiError(err, "Malumotlarni yangilashda xatolik yuz berdi");
        },
      }
    );
  };

  const handleNavigateToCustomer = () => {
    navigate(buildAdminPath(`orders/customer/${customer.id}`));
  };

  // Prop berilgan bo'lsa uni ishlatamiz, aks holda eski logika
  const canEdit = canEditProp !== undefined ? canEditProp : (role !== "market" && role !== "courier");

  return (
    <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card">
      {/* Header */}
      <div className="border-b border-bp-border px-5 py-4 max-md:px-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
              <User className="size-[18px]" />
            </div>
            <div className="flex min-w-0 flex-col">
              <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                {t("detail.customerDetail")}
              </h2>
              <p className="m-0 text-xs text-bp-muted">
                Mijoz haqida ma'lumot
              </p>
            </div>
          </div>
          {canEdit && (
            <button
              onClick={handleOpenPopup}
              className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-blue-100 text-blue-700 transition-[filter] hover:brightness-95 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:brightness-125 md:size-9"
              title={t("detail.edit")}
            >
              <Edit3 className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* Customer Info */}
      <div className="flex flex-col gap-3.5 px-5 pb-5 pt-4 max-md:px-4">
        {/* Customer Avatar & Name - Clickable to profile */}
        <div
          onClick={handleNavigateToCustomer}
          className="group flex cursor-pointer items-center gap-3.5 rounded-bp-in border border-bp-border bg-blue-100 p-3.5 transition-[border-color,box-shadow] hover:border-bp-focus hover:shadow-bp-hover dark:bg-blue-500/15"
        >
          <div className="bp-hero flex size-[52px] shrink-0 items-center justify-center rounded-full">
            <span className="text-xl font-bold text-white">
              {customer.name?.charAt(0)?.toUpperCase() || "M"}
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h3 className="m-0 truncate text-base font-bold capitalize text-bp-text transition-colors group-hover:text-bp-brand-ink">
              {customer.name}
            </h3>
            <p className="m-0 text-xs text-bp-muted">
              Profilni ko'rish uchun bosing
            </p>
          </div>
        </div>

        {/* Contact Info */}
        <div className="flex flex-col gap-3.5">
          <h4 className="m-0 text-xs font-semibold uppercase tracking-[0.06em] text-bp-muted">
            {t("detail.customerInfo")}
          </h4>
          <a
            href={`tel:${customer.phone_number}`}
            className="bp-focus group flex items-center gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 text-bp-text transition-[border-color,box-shadow] hover:border-bp-focus hover:shadow-bp-hover"
          >
            <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-green-100 text-green-600 dark:bg-green-500/15 dark:text-green-300">
              <Phone className="size-[18px]" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="m-0 text-xs uppercase text-bp-muted md:text-[11px]">
                {t("phone")}
              </p>
              <p className="bp-num m-0 text-sm font-semibold text-bp-text">
                {formatPhone(customer.phone_number)}
              </p>
            </div>
          </a>
        </div>
      </div>

      {/* Edit Popup */}
      <Popup isShow={isShowPopup} onClose={() => setIsShowPopup(false)} sheetOnPhone>
        <div className="flex max-h-[88dvh] w-full flex-col overflow-y-auto rounded-t-3xl bg-bp-main text-bp-text shadow-bp-pop md:max-h-[calc(100dvh-48px)] md:w-[480px] md:max-w-[calc(100vw-48px)] md:rounded-2xl md:border md:border-bp-border md:bg-bp-card">
          <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden" />
          {/* Modal Header */}
          <div className="border-b border-bp-border pb-4 pl-6 pr-5 pt-5 max-md:border-0 max-md:px-4 max-md:pb-3 max-md:pt-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                  <Edit3 className="size-[18px]" />
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">
                    {t("detail.editCustomerInfo")}
                  </h2>
                  <p className="m-0 text-[13px] text-bp-muted">
                    Mijoz ma'lumotlarini tahrirlash
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsShowPopup(false)}
                className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-muted transition-colors hover:bg-bp-sub hover:text-bp-text max-md:size-10 max-md:border max-md:border-bp-line max-md:text-bp-text"
              >
                <X className="size-[18px]" />
              </button>
            </div>
          </div>

          {/* Modal Body */}
          <div className="flex flex-col gap-4 px-6 py-5 max-md:gap-3.5 max-md:px-4 max-md:pb-4 max-md:pt-1">
            {/* Name Input */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-bp-muted">
                Ism
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2">
                  <User className="size-4 text-bp-faint" />
                </div>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ismni kiriting"
                  className="h-10 rounded-bp-ctl pl-10 max-md:h-12 max-md:text-base"
                />
              </div>
            </div>

            {/* Phone Input */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-bp-muted">
                Telefon raqam
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2">
                  <Phone className="size-4 text-bp-faint" />
                </div>
                <Input
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="Telefon raqamni kiriting"
                  className="h-10 rounded-bp-ctl pl-10 tabular-nums max-md:h-12 max-md:text-base"
                />
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="mt-auto flex justify-end gap-2.5 border-t border-bp-border bg-bp-strip px-6 py-4 max-md:sticky max-md:bottom-0 max-md:grid max-md:grid-cols-2 max-md:bg-bp-main max-md:px-4 max-md:pb-[calc(16px+env(safe-area-inset-bottom,0px))] max-md:pt-3">
            <Button
              variant="secondary"
              onClick={() => setIsShowPopup(false)}
              className="max-md:h-12 max-md:w-full"
            >
              <X />
              {t("detail.cancel")}
            </Button>
            <Button
              variant="primary"
              onClick={handleSave}
              disabled={updateOrdersUserPhoneAndName.isPending}
              className="max-md:h-12 max-md:w-full"
            >
              {updateOrdersUserPhoneAndName.isPending ? (
                <>
                  <Loader2 className="animate-spin" />
                  Saqlanmoqda...
                </>
              ) : (
                <>
                  <Save />
                  {t("detail.save")}
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>
    </div>
  );
};

export default memo(CustomerDetail);
