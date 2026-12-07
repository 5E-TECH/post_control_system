import { memo } from "react";
import { Modal } from "antd";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  FileSignature,
  MapPin,
  Package,
  Phone,
  QrCode,
  ScanLine,
  User,
  Warehouse,
} from "../../shared/ui/icons";
import { IconTile } from "../../shared/ui/bp";
import type {
  HandoverBatchDetail,
  HandoverBatchOrder,
} from "../../shared/api/hooks/useMarketHandover";
import { formatPhone } from "../../shared/helpers/formatPhone";
import { formatMoment } from "../../shared/lib/returnStage";
import ReplacementBadge from "../../shared/components/replacement-badge";

const money = (n: number | null | undefined) =>
  `${Number(n || 0).toLocaleString()} so'm`;

/** Sessiya darajasidagi rejim yorlig'i. */
const MODE_KEY: Record<string, string> = {
  market_web: "modeMarketWeb",
  offline_signed: "modeOfflineSigned",
  admin_override: "modeAdminOverride",
  partner_auto: "modePartnerAuto",
};

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-px border-b border-bp-border py-1.5 text-[13px] last:border-0 md:grid md:grid-cols-[180px_minmax(0,1fr)] md:gap-3 md:py-[9px]">
      <span className="text-xs text-bp-muted md:text-[13px]">
        {label}
      </span>
      <span className="min-w-0 font-semibold text-bp-text">
        {children}
      </span>
    </div>
  );
}

interface Props {
  order: HandoverBatchOrder | null;
  session: HandoverBatchDetail["session"] | undefined;
  onClose: () => void;
}

/**
 * POSILKA DALILI — partiya ichidagi qator bosilganda.
 *
 * ⚠️ NEGA KERAK. Ro'yxat qatoriga hammasi sig'maydi, lekin bahs
 * chiqqanda aynan shu savollarga javob kerak bo'ladi: posilka QANDAY
 * topshirildi (yorliq skanerlandimi, qo'lda belgilandimi, offline akt
 * bilanmi), KIM topshirdi va KIM markazga qabul qilgan edi.
 *
 * ⚠️ IKKI DARAJALI FAKT. `mode` — SESSIYA darajasida (market QR'i /
 * offline akt / admin qarori). `override_reason` — POSILKA darajasida:
 * sessiya market QR'i bilan ochilgan bo'lsa ham ayrim posilkalar
 * yorliqsiz o'tgan bo'lishi mumkin. Ikkisi ALOHIDA ko'rsatiladi,
 * chunki «market tasdiqladi, lekin yorliq o'qilmadi» — haqiqiy va
 * nazorat qilinishi kerak bo'lgan holat.
 */
function OrderEvidenceModal({ order, session, onClose }: Props) {
  const { t } = useTranslation("marketReturns");
  if (!order) return null;

  const manual = Boolean(order.market_handover_override_reason);
  const offline = session?.channel === "offline";
  const items = order.items ?? [];

  return (
    <Modal
      open
      onCancel={onClose}
      footer={null}
      width={560}
      styles={{ content: { padding: "20px 24px" } }}
      title={
        <span className="flex items-center gap-3 border-b border-bp-border pb-4 text-lg font-bold tracking-[-0.01em] text-bp-text">
          <IconTile icon={<Package />} tone="gradient" />
          {t("orderDetailTitle")}
        </span>
      }
    >
      {/* ─────── Qanday topshirildi — ENG MUHIM FAKT, tepada ─────── */}
      <div
        className={`mb-3 mt-2 flex flex-col gap-2 rounded-bp-in border px-3.5 py-3 ${
          manual || offline
            ? "border-amber-600 bg-bp-warn-soft dark:border-amber-300"
            : "border-green-600 bg-bp-ok-soft dark:border-green-300"
        }`}
      >
        <div className={`text-xs font-bold uppercase tracking-[0.04em] ${
          manual || offline ? "text-bp-warn" : "text-bp-ok"
        }`}>
          {t("wayLabel")}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {manual ? (
            <span className="inline-flex h-[26px] items-center gap-1 whitespace-nowrap rounded-bp-pill bg-orange-100 px-2.5 text-xs font-semibold text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
              <AlertTriangle className="size-3 shrink-0" />
              {t("wayManual")}
            </span>
          ) : (
            <span className="inline-flex h-[26px] items-center gap-1 whitespace-nowrap rounded-bp-pill bg-green-100 px-2.5 text-xs font-semibold text-green-700 dark:bg-green-500/15 dark:text-green-300">
              <ScanLine className="size-3 shrink-0" />
              {t("wayScanned")}
            </span>
          )}
          {/* Sabab — xodim YOPIQ ro'yxatdan tanlagan matn. */}
          {manual && (
            <span className="text-[13px] font-semibold text-bp-text">
              {order.market_handover_override_reason}
            </span>
          )}
        </div>
        <div className={`inline-flex items-center gap-1.5 text-[13px] ${
          manual || offline ? "text-bp-warn" : "text-bp-ok"
        }`}>
          {offline ? (
            <FileSignature className="size-3.5 shrink-0" />
          ) : (
            <QrCode className="size-3.5 shrink-0" />
          )}
          {t(
            MODE_KEY[String(order.market_handover_mode ?? "")] ??
              "modeMarketWeb",
          )}
        </div>
      </div>

      <Row label={t("colOrder")}>
        <span className="font-semibold tabular-nums">#{order.order_number}</span>
        <ReplacementBadge order={order} className="ml-2" />
      </Row>

      <Row label={t("colCustomer")}>{order.customer_name || "—"}</Row>

      <Row label={t("colPhone")}>
        {order.customer_phone ? (
          <a
            href={`tel:${order.customer_phone}`}
            className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-bp-brand-ink no-underline hover:text-bp-link-hover"
          >
            <Phone className="size-3.5 shrink-0 text-bp-ok" />
            {formatPhone(order.customer_phone)}
          </a>
        ) : (
          "—"
        )}
      </Row>

      <Row label={t("colAddress")}>
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-3.5 shrink-0 text-bp-faint" />
          {[order.region_name, order.district_name].filter(Boolean).join(", ") ||
            "—"}
        </span>
      </Row>

      <Row label={t("productsLabel")}>
        {items.length ? (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {items.map((it) => (
              <li key={it.name} className="truncate">
                {it.name}
                <span className="ml-1 text-xs font-medium text-bp-muted">
                  x{it.quantity}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          // Marketplace buyurtmalarida `order_item` yaratilmaydi.
          <span className="font-medium text-bp-faint">
            {t("pcs", { count: Number(order.product_quantity ?? 0) })}
          </span>
        )}
      </Row>

      <Row label={t("colPrice")}>
        <span className="font-semibold tabular-nums">
          {money(order.total_price)}
        </span>
      </Row>

      <Row label={t("centerReceivedBy")}>
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Warehouse className="size-3.5 shrink-0 text-sky-600 dark:text-sky-300" />
          <span className="font-medium tabular-nums text-bp-muted">
            {formatMoment(order.center_received_at)}
          </span>
          {order.center_received_by_name && (
            <span className="inline-flex items-center gap-1 text-bp-text">
              <User className="size-3 shrink-0 text-bp-faint" />
              {order.center_received_by_name}
            </span>
          )}
        </span>
      </Row>

      <Row label={t("handedBy")}>
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className="font-medium tabular-nums text-bp-muted">
            {formatMoment(order.market_handover_at)}
          </span>
          {order.market_handover_by_name && (
            <span className="inline-flex items-center gap-1 text-bp-text">
              <User className="size-3 shrink-0 text-bp-faint" />
              {order.market_handover_by_name}
            </span>
          )}
        </span>
      </Row>

      {session?.opened_by_name && (
        <Row label={t("sessionOpenedBy")}>{session.opened_by_name}</Row>
      )}

      {/* Offline akt — vakil dalili SESSIYA darajasida saqlanadi. */}
      {offline && (
        <Row label={t("representative")}>
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">
              {session?.representative_name || "—"}
            </span>
            {session?.representative_phone && (
              <span className="font-medium tabular-nums text-bp-muted">
                {formatPhone(session.representative_phone)}
              </span>
            )}
            {session?.override_reason && (
              <span className="font-medium italic text-bp-muted">
                «{session.override_reason}»
              </span>
            )}
          </span>
        </Row>
      )}

      {order.comment && (
        <Row label={t("orderComment")}>
          <span className="font-medium italic">«{order.comment}»</span>
        </Row>
      )}
    </Modal>
  );
}

export default memo(OrderEvidenceModal);
