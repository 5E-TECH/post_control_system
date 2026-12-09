import { memo, useState, type FC } from "react";
import {
  FileText,
  Hash,
  Copy,
  Calendar,
  CheckCircle2,
  XCircle,
  User,
  Phone,
  Home,
  Store,
  Package,
  Truck,
  RotateCcw,
  ExternalLink,
  Eye,
  EyeOff,
} from "../../../../shared/ui/icons";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { formatPhone } from "../../../../shared/helpers/formatPhone";

interface IProps {
  order: any;
  role?: string | null;
}

const postStatusLabels: Record<string, string> = {
  new: "Yangi",
  sent: "Jo'natilgan",
  received: "Qabul qilingan",
  canceled: "Bekor qilingan",
  canceled_received: "Qaytarilgan",
};

const formatDateTime = (ts?: string | number | null) => {
  if (!ts) return "-";
  return new Date(Number(ts)).toLocaleString("uz-UZ", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const OrderMeta: FC<IProps> = ({ order, role }) => {
  const { handleSuccess } = useApiNotification();
  // Tariflar maxfiy — default yashirin (blur), bosilganda ochiladi.
  const [tariffVisible, setTariffVisible] = useState(false);

  if (!order) return null;

  const copy = (value: string, label: string) => {
    navigator.clipboard?.writeText(value);
    handleSuccess(`${label} nusxalandi`);
  };

  const whereDeliver = order?.where_deliver;

  // Rolga qarab qaysi tarif ko'rinadi:
  //  - market  → faqat pochtaga to'laydigan summasi (market_tariff)
  //  - courier → faqat oladigan summasi (courier_tariff)
  //  - admin/superadmin → ikkalasi
  const isAdmin = role === "admin" || role === "superadmin";
  const isMarket = role === "market";
  const isCourier = role === "courier";
  const showTariffRow = isAdmin || isMarket || isCourier;

  const fmt = (v: any) =>
    v != null ? `${Number(v).toLocaleString("uz-UZ")} so'm` : "Standart";

  let tariffLabel = "Tarif";
  let tariffValue = "";
  if (isAdmin) {
    tariffLabel = "Tariflar (pochta/kurier)";
    tariffValue = `${fmt(order?.market_tariff)} / ${fmt(order?.courier_tariff)}`;
  } else if (isMarket) {
    tariffLabel = "Pochta to'lovi";
    tariffValue = fmt(order?.market_tariff);
  } else if (isCourier) {
    tariffLabel = "Sizning tarifingiz";
    tariffValue = fmt(order?.courier_tariff);
  }

  // Qator: label (chap) + value (o'ng)
  const Row = ({
    icon: Icon,
    label,
    children,
  }: {
    icon: typeof Hash;
    label: string;
    children: React.ReactNode;
  }) => (
    <div className="flex min-h-[30px] items-center justify-between gap-2.5">
      <span className="flex min-w-0 items-center gap-2 text-[13px] text-bp-muted">
        <Icon className="size-[15px] shrink-0" />
        {label}
      </span>
      <span className="bp-num min-w-0 text-right text-[13px] font-semibold text-bp-text">
        {children}
      </span>
    </div>
  );

  return (
    <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card">
      {/* Header */}
      <div className="border-b border-bp-border px-5 py-4 max-md:px-4">
        <div className="flex items-center gap-3">
          <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink">
            <FileText className="size-[18px]" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
              Buyurtma ma'lumotlari
            </h3>
            <p className="m-0 text-xs text-bp-muted">
              Umumiy tafsilotlar
            </p>
          </div>
          {/* O'qiladigan raqam — nusxalanadi (qidiruv uchun) */}
          {order?.order_number != null && (
            <button
              onClick={() => copy(String(order.order_number), "Raqam")}
              className="bp-focus bp-num inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-bp-pill bg-bp-brand-soft px-2.5 text-[15px] font-bold text-bp-brand-ink transition-colors hover:bg-bp-brand-press md:h-8"
              title="Raqamni nusxalash"
            >
              #{order.order_number}
              <Copy className="size-[13px]" />
            </button>
          )}
        </div>
      </div>

      <div className="divide-y divide-bp-border px-5 pb-3.5 pt-2 max-md:px-4">
        {/* Identifikatorlar */}
        <div className="flex flex-col gap-1 py-2">
          <Row icon={Hash} label="UUID">
            <button
              onClick={() => copy(order?.id, "UUID")}
              className="bp-focus inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-bp-seg bg-bp-sub px-2.5 font-mono text-xs font-normal text-bp-text transition-colors hover:bg-bp-brand-soft md:h-[26px] md:px-2"
              title="Nusxalash"
            >
              {String(order?.id || "").slice(0, 8)}…
              <Copy className="size-3" />
            </button>
          </Row>
          {order?.external_id && (
            <Row icon={ExternalLink} label="Tashqi ID">
              <button
                onClick={() => copy(order.external_id, "Tashqi ID")}
                className="bp-focus inline-flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 break-all rounded-bp-seg bg-bp-sub px-2.5 py-1 text-left font-mono text-xs font-normal text-bp-text transition-colors hover:bg-bp-brand-soft md:min-h-[26px] md:px-2"
                title="Nusxalash"
              >
                {order.external_id}
                <Copy className="size-3 shrink-0" />
              </button>
            </Row>
          )}
        </div>

        {/* Sanalar */}
        <div className="flex flex-col gap-1 py-2">
          <Row icon={Calendar} label="Yaratilgan">
            {formatDateTime(order?.created_at)}
          </Row>
          {order?.sold_at && (
            <Row icon={CheckCircle2} label="Sotilgan">
              <span className="text-emerald-700 dark:text-emerald-300">
                {formatDateTime(order.sold_at)}
              </span>
            </Row>
          )}
          {order?.cancelled_at && (
            <Row icon={XCircle} label="Bekor qilingan">
              <span className="text-bp-bad">
                {formatDateTime(order.cancelled_at)}
              </span>
            </Row>
          )}
        </div>

        {/* Operator */}
        {(order?.operator || order?.operator_phone) && (
          <div className="flex flex-col gap-1 py-2">
            {order?.operator && (
              <Row icon={User} label="Operator">
                {order.operator}
              </Row>
            )}
            {order?.operator_phone && (
              <Row icon={Phone} label="Operator tel">
                <a
                  href={`tel:${order.operator_phone}`}
                  className="bp-focus text-bp-brand-ink hover:text-bp-link-hover hover:underline"
                >
                  {formatPhone(order.operator_phone)}
                </a>
              </Row>
            )}
            {order?.secondary_operator_phone && (
              <Row icon={Phone} label="2-operator tel">
                <a
                  href={`tel:${order.secondary_operator_phone}`}
                  className="bp-focus text-bp-brand-ink hover:text-bp-link-hover hover:underline"
                >
                  {formatPhone(order.secondary_operator_phone)}
                </a>
              </Row>
            )}
          </div>
        )}

        {/* Logistika */}
        <div className="flex flex-col gap-1 py-2">
          <Row
            icon={whereDeliver === "address" ? Home : Store}
            label="Yetkazish"
          >
            <span
              className={`inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold ${
                whereDeliver === "address"
                  ? "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300"
                  : "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
              }`}
            >
              {whereDeliver === "address" ? "Uyga" : "Markazga"}
            </span>
          </Row>
          {order?.product_quantity != null && (
            <Row icon={Package} label="Mahsulot soni">
              {order.product_quantity} dona
            </Row>
          )}
          {order?.post?.status && (
            <Row icon={Truck} label="Pochta holati">
              {postStatusLabels[order.post.status] || order.post.status}
            </Row>
          )}
          {showTariffRow && (
            <Row icon={Truck} label={tariffLabel}>
              <button
                onClick={() => setTariffVisible((v) => !v)}
                className="bp-focus group inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-bp-seg font-semibold text-bp-text md:min-h-0"
                title={tariffVisible ? "Yashirish" : "Ko'rsatish uchun bosing"}
              >
                <span
                  className={`whitespace-nowrap transition-all ${
                    tariffVisible
                      ? ""
                      : "blur-[5px] select-none group-hover:blur-[4px]"
                  }`}
                >
                  {tariffValue}
                </span>
                {tariffVisible ? (
                  <EyeOff className="size-3.5 shrink-0 text-bp-faint" />
                ) : (
                  <Eye className="size-3.5 shrink-0 text-bp-brand-ink" />
                )}
              </button>
            </Row>
          )}
        </div>

        {/* Qaytarish so'rovi */}
        {order?.return_requested && (
          <div className="pt-3">
            <div className="flex items-center gap-2 rounded-bp-in bg-bp-warn-soft px-3 py-2.5 text-bp-warn">
              <RotateCcw className="size-3.5 shrink-0" />
              <p className="m-0 text-xs">
                Kurier bu buyurtmani qaytarishni so'ragan
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default memo(OrderMeta);
