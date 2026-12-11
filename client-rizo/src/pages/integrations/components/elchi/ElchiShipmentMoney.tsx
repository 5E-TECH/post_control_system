import { Tooltip } from "antd";
import type { ElchiShipmentRow } from "../../../../shared/api/hooks/useElchiAdmin";

const money = (v: unknown) =>
  `${Math.round(Number(v ?? 0)).toLocaleString("uz-UZ")}`;

export const ELCHI_MONEY_COLUMN_TITLE = "Pul (jo'natilgan → mijozdan yig'ilgan)";

/**
 * Jo'natmalar ro'yxatidagi pul katakchasi: jo'natilgan → MIJOZDAN yig'ilgan.
 *
 * ⚠️ NEGA (2026-12-11, staging). Ilgari o'ng tomonda Elchi'ning
 * `cod_collected` maydoni turardi — Elchi u yerga marketga TO'LANGAN
 * summani (`paid_amount`) soladi va oddiy sotuvda u 0. Sotilgan buyurtmada
 * «140,000 → 0» chiqib, pul yig'ilmagandek ko'rinardi. Endi kuryer mijozdan
 * olgan naqd (`collected_from_customer`) ko'rsatiladi; marketga to'langani
 * izohda alohida nom bilan qoladi. Faqat ko'rsatish — hisob-kitobga tegmaydi.
 */
export const ElchiShipmentMoney = ({
  row,
}: {
  row: Pick<
    ElchiShipmentRow,
    "cod_amount_sent" | "cod_collected_reported" | "collected_from_customer_reported"
  >;
}) => {
  const collected = row.collected_from_customer_reported ?? null;
  const paid = row.cod_collected_reported;
  return (
    <Tooltip
      title={
        <div className="text-xs leading-relaxed">
          <div>Jo'natilgan: {money(row.cod_amount_sent)}</div>
          <div>
            Mijozdan yig'ilgan:{" "}
            {collected == null ? "Elchi hali bermagan" : money(collected)}
          </div>
          {paid != null && <div>Elchi marketga to'lagan: {money(paid)}</div>}
        </div>
      }
    >
      <div className="text-sm whitespace-nowrap tabular-nums">
        <span>{money(row.cod_amount_sent)}</span>
        <span className="text-bp-faint"> → </span>
        <span
          data-testid="elchi-collected"
          className={
            collected == null ? "text-bp-faint" : "font-semibold text-bp-text"
          }
        >
          {collected == null ? "—" : money(collected)}
        </span>
      </div>
    </Tooltip>
  );
};
