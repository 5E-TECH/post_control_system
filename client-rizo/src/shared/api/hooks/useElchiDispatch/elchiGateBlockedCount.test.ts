import { describe, expect, it } from "vitest";
import { elchiGateBlockedCount } from "./index";

/**
 * Koordinator review SF9, SF10 — pochta jo'natish tugmasi darvoza
 * sanog'iga qarab o'chadi. Server tuman bilan birga mijoz ma'lumotini va
 * yorliq QR'ini ham tekshiradi; UI faqat tumanni sanasa, «hammasi o'tadi»
 * deb ko'rsatib tugmani faol qoldirardi.
 */
const item = (order_id: string) => ({ order_id, label: `#${order_id}` });

describe("elchiGateBlockedCount", () => {
  it("tuman, mijoz va yorliq muammolari birga sanaladi", () => {
    expect(
      elchiGateBlockedCount({
        total: 5,
        allowed: 2,
        blocked: [{ ...item("1"), district_name: "Chilonzor" }],
        invalid_customers: [{ ...item("2"), reason: "telefon" }],
        invalid_labels: [{ ...item("3"), reason: "QR" }],
      }),
    ).toBe(3);
  });

  it("bitta buyurtmada ikki muammo — bir marta (server `allowed` bilan bir xil)", () => {
    expect(
      elchiGateBlockedCount({
        total: 2,
        allowed: 1,
        blocked: [{ ...item("1"), district_name: "Chilonzor" }],
        invalid_customers: [{ ...item("1"), reason: "telefon" }],
        invalid_labels: [{ ...item("1"), reason: "QR" }],
      }),
    ).toBe(1);
  });

  it("faqat mijoz muammosi bo'lsa ham to'sadi (ilgari Beepost 0 ko'rsatardi)", () => {
    expect(
      elchiGateBlockedCount({
        total: 1,
        allowed: 0,
        blocked: [],
        invalid_customers: [{ ...item("2"), reason: "telefon" }],
      }),
    ).toBe(1);
  });

  it("Elchi'da avvalgi posilkasi bor buyurtma ham to'sadi", () => {
    expect(
      elchiGateBlockedCount({
        total: 2,
        allowed: 1,
        blocked: [],
        previous_shipments: [{ ...item("4"), reason: "cancelled" }],
      }),
    ).toBe(1);
  });

  it("eski server (yangi maydonlar yo'q) va bo'sh javob", () => {
    expect(elchiGateBlockedCount({ total: 1, allowed: 1, blocked: [] })).toBe(
      0,
    );
    expect(elchiGateBlockedCount(null)).toBe(0);
    expect(elchiGateBlockedCount(undefined)).toBe(0);
  });
});
