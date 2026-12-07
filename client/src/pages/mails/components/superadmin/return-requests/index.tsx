import { memo, useState } from "react";
import { usePost } from "../../../../../shared/api/hooks/usePost";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import {
  RotateCcw,
  Check,
  X,
  Loader2,
  Phone,
  MapPin,
  User,
  Truck,
  Home,
  CheckSquare,
  Square,
} from "../../../../../shared/ui/icons";
import ConfirmPopup from "../../../../../shared/components/confirmPopup";
import { Button, IconTile, TONE_SOFT } from "../../../../../shared/ui/bp";

const ReturnRequests = () => {
  const { getReturnRequests, approveReturnRequests, rejectReturnRequests } =
    usePost();
  const { data, isLoading } = getReturnRequests();
  const { handleSuccess, handleApiError } = useApiNotification();

  // Har bir kuryer guruhi uchun alohida tanlangan buyurtmalar
  const [selectedByGroup, setSelectedByGroup] = useState<
    Record<number, string[]>
  >({});
  const [confirmAction, setConfirmAction] = useState<{
    type: "approve" | "reject";
    groupIdx: number;
  } | null>(null);

  const groups = data?.data?.groups || [];
  const total = data?.data?.total || 0;

  const getSelectedIds = (gIdx: number) => selectedByGroup[gIdx] || [];

  const toggleSelect = (gIdx: number, id: string) => {
    setSelectedByGroup((prev) => {
      const current = prev[gIdx] || [];
      return {
        ...prev,
        [gIdx]: current.includes(id)
          ? current.filter((i) => i !== id)
          : [...current, id],
      };
    });
  };

  const toggleSelectAllInGroup = (gIdx: number, orderIds: string[]) => {
    setSelectedByGroup((prev) => {
      const current = prev[gIdx] || [];
      return {
        ...prev,
        [gIdx]: current.length === orderIds.length ? [] : [...orderIds],
      };
    });
  };

  const handleApprove = () => {
    if (!confirmAction) return;
    const ids = getSelectedIds(confirmAction.groupIdx);
    if (ids.length === 0) return;
    approveReturnRequests.mutate(
      { order_ids: ids },
      {
        onSuccess: () => {
          handleSuccess(`${ids.length} ta buyurtma pochtaga qaytarildi`);
          setSelectedByGroup((prev) => {
            const next = { ...prev };
            delete next[confirmAction.groupIdx];
            return next;
          });
          setConfirmAction(null);
        },
        onError: (err: any) =>
          handleApiError(err, "Tasdiqlashda xatolik yuz berdi"),
      }
    );
  };

  const handleReject = () => {
    if (!confirmAction) return;
    const ids = getSelectedIds(confirmAction.groupIdx);
    if (ids.length === 0) return;
    rejectReturnRequests.mutate(
      { order_ids: ids },
      {
        onSuccess: () => {
          handleSuccess(
            `${ids.length} ta so'rov rad etildi — buyurtmalar kuryerda qoldi`
          );
          setSelectedByGroup((prev) => {
            const next = { ...prev };
            delete next[confirmAction.groupIdx];
            return next;
          });
          setConfirmAction(null);
        },
        onError: (err: any) =>
          handleApiError(err, "Rad etishda xatolik yuz berdi"),
      }
    );
  };

  const formatPhone = (phone: string) => {
    if (!phone) return "";
    return phone
      .replace(/\D/g, "")
      .replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, "+$1 $2 $3 $4 $5");
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="size-9 animate-spin text-bp-brand-ink" />
      </div>
    );
  }

  if (total === 0) {
    return (
      <div className="flex flex-col items-center gap-2.5 rounded-bp-card border border-bp-border bg-bp-card px-5 py-10 text-center shadow-bp-card md:px-6 md:py-14">
        <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
          <RotateCcw className="size-7" />
        </span>
        <h3 className="m-0 text-base font-bold text-bp-text">
          Qaytarish so'rovlari yo'q
        </h3>
        <p className="m-0 max-w-md leading-normal text-bp-muted">
          Hozircha kurierlardan qaytarish so'rovi kelmagan
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Umumiy statistika */}
      <div className="flex items-center gap-3.5 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 text-bp-text shadow-bp-card md:px-5 md:py-4">
        <IconTile icon={<RotateCcw />} tone="amber" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="m-0 text-[15px] font-bold tracking-[-0.01em] text-bp-text">
            Jami qaytarish so'rovlari
          </h3>
          <p className="m-0 text-[13px] text-bp-muted tabular-nums">
            {groups.length} ta kuryer, {total} ta buyurtma
          </p>
        </div>
      </div>

      {/* Courier Groups — har biri alohida boshqariladi */}
      {groups.map((group: any, gIdx: number) => {
        const groupOrderIds: string[] = group.orders.map((o: any) => o.id);
        const selected = getSelectedIds(gIdx);

        return (
          <div
            key={gIdx}
            className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card"
          >
            {/* Courier Header */}
            <div className="flex items-center justify-between border-b border-bp-border bg-bp-strip px-4 py-3.5 md:px-5 md:py-4">
              <div className="flex min-w-0 items-center gap-3">
                <IconTile icon={<Truck />} tone="amber" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h3 className="m-0 truncate text-[15px] font-bold tracking-[-0.01em] text-bp-text">
                    {group.courier?.name || "Noma'lum kuryer"}
                  </h3>
                  <p className="m-0 text-xs text-bp-muted">
                    {group.orders.length} ta buyurtma qaytarish so'rovi
                  </p>
                </div>
              </div>
            </div>

            {/* Orders */}
            <div className="flex flex-col gap-2 px-3 py-3 md:px-4">
              {group.orders.map((order: any) => {
                const isSelected = selected.includes(order.id);
                return (
                  <div
                    key={order.id}
                    onClick={() => toggleSelect(gIdx, order.id)}
                    className={`cursor-pointer rounded-bp-in border px-3 py-3 transition-colors md:px-3.5 ${
                      isSelected
                        ? "border-amber-600 bg-amber-100 dark:border-amber-300 dark:bg-amber-500/15"
                        : "border-bp-border bg-bp-card-2 hover:border-bp-line-hover"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Checkbox */}
                      <div className="flex-shrink-0">
                        {isSelected ? (
                          <CheckSquare className="size-5 text-amber-600 dark:text-amber-300" />
                        ) : (
                          <Square className="size-5 text-bp-faint" />
                        )}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        {/* Customer + Price */}
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <User className="size-4 flex-shrink-0 text-bp-faint" />
                            <span className="truncate font-semibold text-bp-text">
                              {order.customer?.name || "Noma'lum"}
                            </span>
                          </div>
                          <span className="whitespace-nowrap font-bold text-bp-text tabular-nums">
                            {(order.total_price || 0).toLocaleString()}{" "}
                            <span className="text-xs font-medium text-bp-muted">so'm</span>
                          </span>
                        </div>

                        {/* Info Row */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-bp-muted">
                          <span className="flex items-center gap-1.5 tabular-nums">
                            <Phone className="size-3 shrink-0" />
                            {formatPhone(order.customer?.phone_number)}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <MapPin className="size-3 shrink-0" />
                            {order.district?.region?.name || "-"},{" "}
                            {order.district?.name || "-"}
                          </span>
                          <span
                            className={`inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold ${
                              order.where_deliver === "address"
                                ? TONE_SOFT.orange
                                : TONE_SOFT.blue
                            }`}
                          >
                            {order.where_deliver === "address" ? (
                              <Home className="size-3" />
                            ) : (
                              <Truck className="size-3" />
                            )}
                            {order.where_deliver === "address"
                              ? "Uyga"
                              : "Markazga"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Per-courier actions — telefonda tugmalar 2 ustun, to'liq eni */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-bp-border px-4 py-3">
              <button
                onClick={() => toggleSelectAllInGroup(gIdx, groupOrderIds)}
                className="bp-focus flex min-h-11 cursor-pointer items-center gap-2.5 rounded-bp-seg text-[13px] text-bp-muted transition-colors hover:text-bp-text md:min-h-8"
              >
                {selected.length === groupOrderIds.length ? (
                  <CheckSquare className="size-5 text-amber-600 dark:text-amber-300" />
                ) : (
                  <Square className="size-5 text-bp-faint" />
                )}
                {selected.length > 0
                  ? `${selected.length} / ${groupOrderIds.length} tanlangan`
                  : "Barchasini tanlash"}
              </button>
              <div className="grid flex-[1_1_100%] grid-cols-2 gap-2 md:flex md:flex-none md:items-center">
                <Button
                  variant="primary"
                  onClick={() =>
                    selected.length > 0 &&
                    setConfirmAction({ type: "approve", groupIdx: gIdx })
                  }
                  disabled={selected.length === 0}
                  className="h-11! md:h-9!"
                >
                  <Check className="w-4 h-4" />
                  Tasdiqlash
                </Button>
                <Button
                  variant="danger"
                  onClick={() =>
                    selected.length > 0 &&
                    setConfirmAction({ type: "reject", groupIdx: gIdx })
                  }
                  disabled={selected.length === 0}
                  className="h-11! md:h-9!"
                >
                  <X className="w-4 h-4" />
                  Rad etish
                </Button>
              </div>
            </div>
          </div>
        );
      })}

      {/* Confirm Popup */}
      <ConfirmPopup
        isShow={confirmAction?.type === "approve"}
        title={`${confirmAction ? getSelectedIds(confirmAction.groupIdx).length : 0} ta buyurtmani pochtaga qaytarishni tasdiqlaysizmi?`}
        description="Tanlangan buyurtmalar kuryer hisobidan olinib pochtaga qaytariladi."
        confirmText="Ha, tasdiqlash"
        cancelText="Bekor qilish"
        confirmClassName="bp-primary shadow-bp-brand hover:bg-bp-primary-hover"
        onConfirm={handleApprove}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmPopup
        isShow={confirmAction?.type === "reject"}
        title={`${confirmAction ? getSelectedIds(confirmAction.groupIdx).length : 0} ta qaytarish so'rovini rad etasizmi?`}
        description="Buyurtmalar kuryerda qolib ketadi va oddiy buyurtma sifatida ko'rinadi."
        confirmText="Ha, rad etish"
        cancelText="Bekor qilish"
        confirmClassName="bg-bp-danger-fill text-white hover:bg-bp-danger-hover"
        onConfirm={handleReject}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};

export default memo(ReturnRequests);
