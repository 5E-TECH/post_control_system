import { memo, useEffect, useMemo, useState } from "react";
import {
  Repeat,
  X,
  Check,
  Loader2,
  Package,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Search,
  User,
  Phone,
  Calendar,
  MessageSquare,
} from "../../../../../shared/ui/icons";
import {
  Card,
  FIELD,
  IconTile,
  TONE_SOFT,
  cx,
} from "../../../../../shared/ui/bp";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";

interface HistoryOrder {
  id: string;
  order_number: number;
  status: string;
  total_price: number;
  created_at: number;
  sold_at: number | null;
  where_deliver: string;
  comment?: string | null;
  customer?: { name?: string | null; phone_number?: string | null };
  items: { product_name: string; quantity: number }[];
}

export interface ReplacementSelection {
  id: string;
  order_number: number;
  created_at: number;
  customer_name?: string | null;
}

interface Props {
  customerId?: string;
  marketId?: string;
  value: ReplacementSelection | null;
  onChange: (sel: ReplacementSelection | null) => void;
}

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

const formatPhone = (phone?: string | null) => {
  if (!phone) return "—";
  return phone
    .replace(/\D/g, "")
    .replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, "+$1 $2 $3 $4 $5");
};

const statusLabel = (s: string) => {
  switch (s) {
    case "sold":
      return "Sotilgan";
    case "paid":
      return "To'langan";
    case "partly_paid":
      return "Qisman to'langan";
    case "closed":
      return "Yopilgan";
    default:
      return s;
  }
};

/**
 * "Almashtirish uchun" pickeri — operator yangi buyurtmani avval YETKAZILGAN
 * buyurtmaga bog'laydi (kafolat-swap).
 *  - Default: shu mijozning shu marketdagi buyurtmalari.
 *  - Qidiruv: SHU MARKET bo'ylab telefon/ism/buyurtma raqami bo'yicha — BOSHQA
 *    mijoz buyurtmasini ham topish mumkin.
 * Bir xil mahsulot bir necha marta buyurtma qilingan bo'lsa, sana/izoh bo'yicha
 * ajratish uchun to'liq detallar ko'rsatiladi.
 */
const ReplacementPicker = ({
  customerId,
  marketId,
  value,
  onChange,
}: Props) => {
  const [open, setOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const isSearching = debouncedQ.length >= 2;

  const params = useMemo(
    () =>
      isSearching
        ? { market_id: marketId, q: debouncedQ, limit: 30 }
        : { market_id: marketId, customer_id: customerId, limit: 30 },
    [isSearching, debouncedQ, marketId, customerId]
  );

  const { getReplaceableOrders } = useOrder();
  const enabled =
    (open || !!value) && !!marketId && (isSearching || !!customerId);
  const { data, isLoading } = getReplaceableOrders(params, enabled);
  const orders: HistoryOrder[] = data?.data?.data || [];

  const handleSelect = (o: HistoryOrder) => {
    onChange({
      id: o.id,
      order_number: o.order_number,
      created_at: o.created_at,
      customer_name: o.customer?.name || null,
    });
    setOpen(false);
    setSearchInput("");
  };

  return (
    <Card className="flex flex-col gap-3.5 p-4 md:p-5">
      <div className="flex items-center gap-3">
        <IconTile icon={<Repeat />} tone="amber" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text">
            Almashtirish (ixtiyoriy)
          </h3>
          <p className="m-0 text-xs text-bp-muted">
            Bu buyurtma avval yetkazilgan buyurtma o'rniga bo'lsa, eskisini
            tanlang — kuryer yangisini topshirib eskisini qaytarib oladi.
          </p>
        </div>
      </div>

      {/* Tanlangan eski buyurtma */}
      {value ? (
        <div className="flex items-center justify-between gap-3 rounded-bp-in bg-bp-warn-soft px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Check className="size-4 shrink-0 text-bp-warn" />
            <span className="truncate text-[13px] font-semibold text-bp-warn">
              Eski #{value.order_number} ({formatDate(value.created_at)})
              {value.customer_name ? ` — ${value.customer_name}` : ""}{" "}
              almashtirilmoqda
            </span>
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="bp-focus flex h-[30px] shrink-0 cursor-pointer items-center gap-1 rounded-bp-ctl px-2.5 text-xs font-semibold text-bp-danger transition-colors hover:bg-bp-bad-soft max-md:h-10"
          >
            <X className="size-3.5" />
            Bekor
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            disabled={!marketId}
            onClick={() => setOpen((p) => !p)}
            className={`bp-focus flex min-h-11 w-full items-center justify-between gap-2.5 rounded-bp-ctl px-4 text-left text-sm font-semibold transition-colors max-md:min-h-12 max-md:px-3.5 max-md:py-2.5 ${
              !marketId
                ? "cursor-not-allowed bg-bp-dis-bg text-bp-dis-fg"
                : "cursor-pointer bg-bp-warn-soft text-bp-warn hover:brightness-[0.97]"
            }`}
          >
            <span className="flex items-center gap-2">
              <Repeat className="size-4 shrink-0" />
              Almashtirish uchun — eski buyurtmani tanlash
            </span>
            {open ? (
              <ChevronUp className="size-4 shrink-0" />
            ) : (
              <ChevronDown className="size-4 shrink-0" />
            )}
          </button>

          {open && (
            <div className="flex flex-col gap-2.5">
              {/* Qidiruv — boshqa mijoz buyurtmasini ham topish uchun */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Telefon yoki buyurtma raqami bo'yicha qidirish..."
                  className={cx(FIELD, "w-full pl-10 max-md:h-12 max-md:text-base")}
                />
              </div>
              <p className="m-0 text-xs text-bp-faint">
                {isSearching
                  ? "Market bo'ylab qidiruv natijalari"
                  : "Shu mijozning oldingi buyurtmalari (boshqa mijoznikini qidirish uchun yuqorida yozing)"}
              </p>

              {isLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-sm text-bp-muted">
                  <Loader2 className="size-4 animate-spin" />
                  Yuklanmoqda...
                </div>
              ) : orders.length === 0 ? (
                <div className="flex items-center gap-2 rounded-bp-in bg-bp-sub px-3 py-3.5 text-[13px] text-bp-muted">
                  <AlertTriangle className="size-4 shrink-0" />
                  {isSearching
                    ? "Qidiruv bo'yicha yetkazilgan buyurtma topilmadi."
                    : "Bu mijozning shu marketdan yetkazilgan buyurtmasi yo'q. Boshqa mijoznikini qidiring."}
                </div>
              ) : (
                <div className="flex max-h-96 flex-col gap-2.5 overflow-y-auto pr-1">
                  {orders.map((o) => (
                    <button
                      type="button"
                      key={o.id}
                      onClick={() => handleSelect(o)}
                      className="bp-focus flex w-full cursor-pointer flex-col gap-1.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3.5 py-3 text-left text-bp-text transition-colors hover:border-bp-focus"
                    >
                      {/* Qator 1: #raqam + sana + status */}
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="flex items-center gap-2.5">
                          <span className="text-sm font-bold bp-num">
                            #{o.order_number}
                          </span>
                          <span className="flex items-center gap-1 text-xs text-bp-muted bp-num">
                            <Calendar className="size-3" />
                            {formatDate(o.created_at)}
                          </span>
                        </span>
                        <span className={cx("inline-flex h-[22px] shrink-0 items-center rounded-full px-2.5 text-xs font-semibold", TONE_SOFT.emerald)}>
                          {statusLabel(o.status)}
                        </span>
                      </div>

                      {/* Qator 2: mijoz (boshqa mijoz bo'lishi mumkin) */}
                      <div className="flex w-full flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-bp-muted">
                        <span className="flex min-w-0 items-center gap-1">
                          <User className="size-3 shrink-0" />
                          <span className="truncate">
                            {o.customer?.name || "—"}
                          </span>
                        </span>
                        <span className="flex items-center gap-1 bp-num">
                          <Phone className="size-3 shrink-0" />
                          {formatPhone(o.customer?.phone_number)}
                        </span>
                      </div>

                      {/* Qator 3: mahsulotlar + narx */}
                      <div className="flex w-full items-start justify-between gap-2">
                        <span className="flex min-w-0 items-start gap-1 text-xs text-bp-muted">
                          <Package className="mt-0.5 size-3 shrink-0" />
                          <span className="break-words">
                            {o.items
                              .map((i) => `${i.product_name} x${i.quantity}`)
                              .join(", ")}
                          </span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-xs font-bold text-bp-text bp-num">
                          {Number(o.total_price).toLocaleString()} so'm
                        </span>
                      </div>

                      {/* Qator 4: izoh (mavjud bo'lsa — ajratish uchun muhim) */}
                      {o.comment && (
                        <div className="flex w-full items-start gap-1 border-t border-bp-border pt-1.5 text-xs text-bp-warn">
                          <MessageSquare className="mt-0.5 size-3 shrink-0" />
                          <span className="break-words">{o.comment}</span>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Card>
  );
};

export default memo(ReplacementPicker);
