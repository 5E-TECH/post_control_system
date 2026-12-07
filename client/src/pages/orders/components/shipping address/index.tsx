import { memo, type FC, useState, useEffect } from "react";
import { MapPin, Map, Building2, Home, Edit3, X, Save, Loader2 } from "../../../../shared/ui/icons";
import Popup from "../../../../shared/ui/Popup";
import { useOrder } from "../../../../shared/api/hooks/useOrder";
import { useDistrict } from "../../../../shared/api/hooks/useDistrict";
import { useRegion } from "../../../../shared/api/hooks/useRegion/useRegion";
import { Input, Select } from "antd";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { useTranslation } from "react-i18next";
import { Button, TONE_SOFT } from "../../../../shared/ui/bp";

interface IProps {
  address: string;
  districtId: string;
  id: string;
  isOrderAddress?: boolean; // true bo'lsa order manzilini, false bo'lsa mijoz manzilini yangilaydi
  canEdit?: boolean;
}

const ShippingAddress: FC<IProps> = ({ address, districtId, id, isOrderAddress = false, canEdit: canEditProp }) => {
  const { t } = useTranslation("orderList");
  const { role } = useSelector((state: RootState) => state.roleSlice);
  const [district, setDistrict] = useState(districtId);

  const [isShowPopup, setIsShowPopup] = useState(false);
  const [newAddress, setNewAddress] = useState(address);

  const { updateOrdersUserAddress, updateOrderAddress } = useOrder();

  const { getDistrictById } = useDistrict();
  const { data: districtData, refetch } = getDistrictById(district);

  useEffect(() => {
    refetch();
  }, [district]);

  const { getRegionsById, getRegions } = useRegion();
  const { data: regionData } = getRegions(isShowPopup);

  const [selectedRegion, setSelectedRegion] = useState<string>("");
  const [selectedDistrict, setSelectedDistrict] = useState<string>("");

  const { data: districtByRegionId, refetch: refetchDistricts } =
    getRegionsById(selectedRegion, isShowPopup);

  useEffect(() => {
    if (districtData?.data?.region?.id) {
      setSelectedRegion(districtData?.data?.region?.id);
      setSelectedDistrict(districtId);
    }
  }, [districtData, districtId]);

  useEffect(() => {
    if (selectedRegion) {
      refetchDistricts();
    }
  }, [selectedRegion, refetchDistricts]);

  useEffect(() => {
    if (isShowPopup) {
      setSelectedDistrict(districtData?.data?.id);
    }
  }, [selectedRegion, isShowPopup]);

  const handleRegionChange = (value: string) => {
    setSelectedRegion(value);
  };

  const handleDistrictChange = (value: string) => {
    setSelectedDistrict(value);
  };

  const { handleApiError, handleSuccess } = useApiNotification();
  const handleUpdate = () => {
    const dataToSend = {
      address: newAddress,
      district_id: selectedDistrict,
    };

    // isOrderAddress true bo'lsa order manzilini, aks holda mijoz manzilini yangilash
    const mutation = isOrderAddress ? updateOrderAddress : updateOrdersUserAddress;

    mutation.mutate(
      { id, data: dataToSend },
      {
        onSuccess: () => {
          setIsShowPopup(false);
          setDistrict(selectedDistrict);
          handleSuccess("Manzil muvaffaqiyatli yangilandi.");
        },
        onError: (err: any) =>
          handleApiError(err, "Manzilni yangilashda xatolik yuz berdi"),
      }
    );
  };

  // Aktiv mutationni aniqlash
  const activeMutation = isOrderAddress ? updateOrderAddress : updateOrdersUserAddress;

  // Prop berilgan bo'lsa uni ishlatamiz, aks holda eski logika
  const canEdit = canEditProp !== undefined ? canEditProp : (role !== "market" && role !== "courier");

  return (
    <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card">
      {/* Header */}
      <div className="border-b border-bp-border px-5 py-4 max-md:px-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
              <MapPin className="size-[18px]" />
            </div>
            <div className="flex min-w-0 flex-col">
              <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                {t("detail.address")}
              </h2>
              <p className="m-0 text-xs text-bp-muted">
                Yetkazib berish manzili
              </p>
            </div>
          </div>
          {canEdit && (
            <button
              onClick={() => setIsShowPopup(true)}
              className="bp-focus flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-bp-ctl bg-emerald-100 px-3.5 text-sm font-semibold text-emerald-700 transition-[filter] hover:brightness-95 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:brightness-125 md:h-9"
            >
              <Edit3 className="size-4" />
              {t("detail.edit")}
            </button>
          )}
        </div>
      </div>

      {/* Address Info */}
      <div className="flex flex-col gap-2.5 px-5 pb-5 pt-4 max-md:px-4">
        {/* Region */}
        <div className="flex items-center gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5">
          <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
            <Map className="size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="m-0 text-xs text-bp-muted md:text-[11px]">
              {t("detail.viloyat")}
            </p>
            <p className="m-0 truncate text-sm font-semibold text-bp-text">
              {districtData?.data?.region?.name || "—"}
            </p>
          </div>
        </div>

        {/* District */}
        <div className="flex items-center gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5">
          <div className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] ${TONE_SOFT.violet}`}>
            <Building2 className="size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="m-0 text-xs text-bp-muted md:text-[11px]">
              {t("detail.tuman")}
            </p>
            <p className="m-0 truncate text-sm font-semibold text-bp-text">
              {districtData?.data?.name || "—"}
            </p>
          </div>
        </div>

        {/* Full Address */}
        <div className="flex items-center gap-3 rounded-bp-in border border-bp-border bg-emerald-100 px-3 py-2.5 dark:bg-emerald-500/15">
          <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-card text-emerald-600 dark:text-emerald-300">
            <Home className="size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="m-0 text-xs text-bp-muted md:text-[11px]">
              {t("detail.manzil")}
            </p>
            <p className="m-0 break-words text-sm font-semibold text-bp-text">
              {address || "—"}
            </p>
          </div>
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
                <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <Edit3 className="size-[18px]" />
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="m-0 text-lg font-bold leading-snug tracking-[-0.02em] text-bp-text max-md:text-[17px]">
                    Manzilni tahrirlash
                  </h2>
                  <p className="m-0 text-[13px] text-bp-muted">
                    Yetkazib berish manzilini o'zgartirish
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
            {/* Region Select */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-bp-muted">
                Viloyat
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2">
                  <Map className="size-4 text-bp-faint" />
                </div>
                <Select
                  value={selectedRegion}
                  onChange={handleRegionChange}
                  placeholder="Viloyatni tanlang"
                  className="h-10 w-full max-md:h-12 [&_.ant-select-selector]:rounded-bp-ctl! [&_.ant-select-selector]:pl-10! dark:[&_.ant-select-selector]:border-bp-line! dark:[&_.ant-select-selector]:bg-bp-card!"
                >
                  {regionData?.data?.map((region: any) => (
                    <Select.Option key={region.id} value={region.id}>
                      {region.name}
                    </Select.Option>
                  ))}
                </Select>
              </div>
            </div>

            {/* District Select */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-bp-muted">
                Tuman
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2">
                  <Building2 className="size-4 text-bp-faint" />
                </div>
                <Select
                  value={selectedDistrict}
                  onChange={handleDistrictChange}
                  placeholder="Tumanni tanlang"
                  className="h-10 w-full max-md:h-12 [&_.ant-select-selector]:rounded-bp-ctl! [&_.ant-select-selector]:pl-10! dark:[&_.ant-select-selector]:border-bp-line! dark:[&_.ant-select-selector]:bg-bp-card!"
                >
                  {districtByRegionId?.data?.districts?.map((district: any) => (
                    <Select.Option key={district.id} value={district.id}>
                      {district.name}
                    </Select.Option>
                  ))}
                </Select>
              </div>
            </div>

            {/* Address Input */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-semibold text-bp-muted">
                To'liq manzil
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2">
                  <Home className="size-4 text-bp-faint" />
                </div>
                <Input
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Manzilni kiriting"
                  className="h-10 rounded-bp-ctl pl-10 max-md:h-12 max-md:text-base"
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
              Bekor qilish
            </Button>
            <Button
              variant="primary"
              onClick={handleUpdate}
              disabled={activeMutation.isPending}
              className="max-md:h-12 max-md:w-full"
            >
              {activeMutation.isPending ? (
                <>
                  <Loader2 className="animate-spin" />
                  Saqlanmoqda...
                </>
              ) : (
                <>
                  <Save />
                  Saqlash
                </>
              )}
            </Button>
          </div>
        </div>
      </Popup>
    </div>
  );
};

export default memo(ShippingAddress);
