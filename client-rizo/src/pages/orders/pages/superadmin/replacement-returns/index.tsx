import { memo, useState } from "react";
import {
  Repeat,
  Loader2,
  Phone,
  User,
  Package,
  CheckCircle2,
  PackageCheck,
  Clock,
  Truck,
  ChevronLeft,
  ChevronRight,
} from "../../../../../shared/ui/icons";
import {
  Button,
  Card,
  EmptyState,
  IconTile,
  PageHeader,
  Segmented,
  TONE_SOFT,
} from "../../../../../shared/ui/bp";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import ConfirmPopup from "../../../../../shared/components/confirmPopup";

type StateFilter = "" | "pending" | "collected" | "returned";

const STATE_TABS: { key: StateFilter; label: string }[] = [
  { key: "", label: "Hammasi" },
  { key: "pending", label: "Kutilmoqda" },
  { key: "collected", label: "Olingan" },
  { key: "returned", label: "Qaytarildi" },
];

const formatDate = (ts?: number | null) => {
  if (!ts) return "—";
  try {
    return new Date(Number(ts)).toLocaleDateString("uz-UZ", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "—";
  }
};

const formatPhone = (phone?: string) => {
  if (!phone) return "—";
  return phone
    .replace(/\D/g, "")
    .replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, "+$1 $2 $3 $4 $5");
};

// replacement_state → ko'rinish
const stateChip = (state?: string) => {
  switch (state) {
    case "old_collected":
      return {
        label: "Olingan — marketga ketmoqda",
        cls: "bg-bp-warn-soft text-bp-warn",
        icon: <Truck className="w-3 h-3" />,
      };
    case "old_returned":
      return {
        label: "Marketga qaytarildi",
        cls: TONE_SOFT.emerald,
        icon: <PackageCheck className="w-3 h-3" />,
      };
    default:
      return {
        label: "Kutilmoqda — kuryer olishi kerak",
        cls: TONE_SOFT.zinc,
        icon: <Clock className="w-3 h-3" />,
      };
  }
};

const LIMIT = 20;

const ReplacementReturns = () => {
  const [stateFilter, setStateFilter] = useState<StateFilter>("");
  const [page, setPage] = useState(1);
  const [confirmId, setConfirmId] = useState<{
    id: string;
    order_number: number;
  } | null>(null);

  const { getReplacementReturns, confirmOldReturned } = useOrder();
  const { handleSuccess, handleApiError } = useApiNotification();

  const { data, isLoading } = getReplacementReturns({
    state: stateFilter || undefined,
    page,
    limit: LIMIT,
  });

  const items: any[] = data?.data?.data || [];
  const total: number = data?.data?.total || 0;
  const totalPages: number = data?.data?.totalPages || 1;

  const handleConfirmReturned = () => {
    if (!confirmId) return;
    confirmOldReturned.mutate(confirmId.id, {
      onSuccess: () => {
        handleSuccess(
          `Eski buyurtma #${confirmId.order_number} marketga qaytarildi deb belgilandi`
        );
        setConfirmId(null);
      },
      onError: (err: any) => {
        handleApiError(err, "Qaytarishni tasdiqlashda xatolik");
        setConfirmId(null);
      },
    });
  };

  const switchTab = (key: StateFilter) => {
    setStateFilter(key);
    setPage(1);
  };

  return (
    <div className="space-y-4 overflow-y-auto h-full pb-4">
      {/* Header */}
      <PageHeader
        icon={<Repeat />}
        title="Qaytarilayotgan mahsulotlar (almashtirish)"
        subtitle={
          <>Jami {total} ta — eski mahsulotlar marketga qaytarilishi kerak</>
        }
      />

      {/* State Tabs */}
      <div className="flex">
        <Segmented
          mode="tabs"
          ariaLabel="Holat bo'yicha"
          options={STATE_TABS.map((tab) => ({ value: tab.key, label: tab.label }))}
          value={stateFilter}
          onChange={switchTab}
          className="max-md:grid max-md:w-full max-md:grid-cols-2 max-md:[&>button]:h-10 max-md:[&>button]:justify-center"
        />
      </div>

      {/* List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-10 h-10 animate-spin text-bp-brand" />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Repeat />}
            title="Qaytarilayotgan mahsulot yo'q"
            description="Hozircha almashtirish bo'yicha qaytariladigan mahsulot yo'q"
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((order: any) => {
            const chip = stateChip(order.replacement_state);
            // Qo'lda topshirish faqat ZAXIRA: eski buyurtma bekor pochtaga
            // tushmagan bo'lsa (canceled_post_id yo'q). Odatda qabul avtomatik.
            const canConfirm =
              order.replacement_state === "old_collected" &&
              !order.canceled_post_id;
            return (
              <Card
                key={order.id}
                className="flex flex-col overflow-hidden"
              >
                {/* Almashtirish header */}
                <div className="px-4 py-2.5 bg-bp-strip border-b border-bp-border flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 text-[13px] font-bold text-bp-warn">
                    <Repeat className="size-4 shrink-0" />
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 whitespace-nowrap">
                      ALMASHTIRISH — eski #{order.order_number}
                      {order.replacement_new_order?.order_number && (
                        <span className="font-medium opacity-80">
                          → yangi #{order.replacement_new_order.order_number}
                        </span>
                      )}
                    </span>
                  </span>
                  <span
                    className={`inline-flex h-[26px] items-center gap-1 whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold [&_svg]:size-[13px] ${chip.cls}`}
                  >
                    {chip.icon}
                    {chip.label}
                  </span>
                </div>

                {/* Body */}
                <div className="flex flex-1 flex-col gap-2.5 px-4 pt-3.5 pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <IconTile icon={<User />} tone="neutral" size="sm" />
                      <span className="font-semibold text-bp-text truncate">
                        {order.customer?.name || "Noma'lum"}
                      </span>
                    </div>
                    <span className="font-bold text-bp-text whitespace-nowrap tabular-nums">
                      {(order.total_price || 0).toLocaleString()} so'm
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-bp-muted">
                    <span className="flex items-center gap-1 tabular-nums">
                      <Phone className="w-3 h-3" />
                      {formatPhone(order.customer?.phone_number)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Package className="w-3 h-3" />
                      {(order.items || [])
                        .map(
                          (i: any) =>
                            `${i.product?.name ?? "—"} x${i.quantity ?? 1}`
                        )
                        .join(", ") || "—"}
                    </span>
                    {order.old_product_collected_at && (
                      <span className="text-bp-faint">
                        Olingan: {formatDate(order.old_product_collected_at)}
                      </span>
                    )}
                    {order.old_product_returned_at && (
                      <span className="text-bp-ok">
                        Qaytarildi: {formatDate(order.old_product_returned_at)}
                        {order.old_returned_by_name
                          ? ` (qabul: ${order.old_returned_by_name})`
                          : ""}
                      </span>
                    )}
                    {order.market?.name && (
                      <span className="text-bp-faint">
                        Market: {order.market.name}
                      </span>
                    )}
                  </div>

                  {/* Eski mahsulot bekor pochtada — qabul kutilmoqda (avtomatik) */}
                  {order.replacement_state === "old_collected" &&
                    order.canceled_post_id && (
                      <div className="flex items-center gap-1.5 text-xs text-bp-warn">
                        <Truck className="w-3.5 h-3.5 shrink-0" />
                        Bekor pochtada — markazda qabul qilinishi kutilmoqda
                      </div>
                    )}

                  {/* Zaxira: pochtaga tushmagan eski buyurtmani qo'lda topshirish */}
                  {canConfirm && (
                    <Button
                      variant="primary"
                      onClick={() =>
                        setConfirmId({
                          id: order.id,
                          order_number: order.order_number,
                        })
                      }
                      className="self-start max-md:h-12 max-md:self-stretch max-md:text-[15px]"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Marketga topshirildi (qo'lda)
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2.5 pt-2 tabular-nums">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="bp-focus size-9 rounded-bp-ctl flex items-center justify-center border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip disabled:cursor-not-allowed disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg cursor-pointer max-md:size-11"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm text-bp-muted">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="bp-focus size-9 rounded-bp-ctl flex items-center justify-center border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip disabled:cursor-not-allowed disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg cursor-pointer max-md:size-11"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <ConfirmPopup
        isShow={!!confirmId}
        title={`Eski #${confirmId?.order_number} mahsuloti marketga topshirildimi?`}
        description="Mahsulot marketga jismonan qaytarib berilganini tasdiqlang. Bu moliyaga ta'sir qilmaydi (eski sotuv puli o'zgarmaydi)."
        confirmText="Ha, topshirildi"
        cancelText="Bekor qilish"
        confirmClassName="bp-primary h-10 px-4 rounded-bp-ctl font-semibold shadow-bp-brand hover:bg-bp-primary-hover cursor-pointer"
        onConfirm={handleConfirmReturned}
        onCancel={() => setConfirmId(null)}
      />
    </div>
  );
};

export default memo(ReplacementReturns);
