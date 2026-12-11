import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ElchiShipmentMoney } from "./ElchiShipmentMoney";

/**
 * Staging (2026-12-11): sotilgan buyurtmada «140,000 → 0» chiqardi — o'ng
 * tomonda Elchi'ning `cod_collected` (marketga to'langan, oddiy sotuvda 0)
 * turardi. Endi mijozdan yig'ilgan naqd ko'rsatiladi.
 */
const digits = (s: string | null) => String(s ?? "").replace(/\D/g, "");

describe("ElchiShipmentMoney", () => {
  it("sotilgan: mijozdan yig'ilgan ko'rinadi, marketga to'langan 0 emas", () => {
    render(
      <ElchiShipmentMoney
        row={{
          cod_amount_sent: "140000.00",
          cod_collected_reported: "0.00",
          collected_from_customer_reported: "140000.00",
        }}
      />,
    );
    expect(digits(screen.getByTestId("elchi-collected").textContent)).toBe(
      "140000",
    );
  });

  it("Elchi hali bermagan (yoki eski server) — «—», 0 emas", () => {
    render(
      <ElchiShipmentMoney
        row={{ cod_amount_sent: "140000.00", cod_collected_reported: "0.00" }}
      />,
    );
    expect(screen.getByTestId("elchi-collected").textContent).toBe("—");
  });
});
