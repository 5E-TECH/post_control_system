import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ElchiShipmentRow } from "../../../../shared/api/hooks/useElchiAdmin";

/**
 * [qaytish-1] Mijoz bekor qilganda «Elchi'da bekor qilish» — boshqaruv
 * Elchi'da qoladi va qaytgan posilka skanerdan o'tadi. Tugma faqat Elchi
 * boshqaruvidagi, Elchi'da yaratilgan va hali yakunlanmagan buyurtmada.
 */

const row = (over: Partial<ElchiShipmentRow>): ElchiShipmentRow => ({
  id: "s-1",
  order_id: "o-1",
  post_id: null,
  elchi_shipment_id: "9001",
  elchi_status: "waiting",
  elchi_status_changed_at: null,
  last_synced_at: null,
  send_attempts: 1,
  last_error: null,
  mismatch_at: null,
  mismatch_reason: null,
  cod_amount_sent: "250000",
  cod_collected_reported: null,
  created_at: 1_765_000_000_000,
  order_number: 501,
  order_status: "waiting",
  order_total_price: 250000,
  control_owner: "elchi",
  customer_name: "Ali",
  customer_phone: "+998901234567",
  district_name: null,
  region_name: null,
  market_name: "Do'kon",
  ...over,
});

let ROWS: ElchiShipmentRow[] = [];
const cancelMutate = vi.fn();
const mutation = () => ({ mutateAsync: vi.fn(), isPending: false });

vi.mock("../../../../shared/api/hooks/useElchiAdmin", () => ({
  useElchiAdmin: () => ({
    useStats: () => ({ data: undefined }),
    useShipments: () => ({
      data: { data: ROWS, page: 1, limit: 20, total: ROWS.length },
      isLoading: false,
      refetch: vi.fn(),
      isRefetching: false,
    }),
    redispatch: mutation(),
    syncOne: mutation(),
    resolveMismatch: mutation(),
    reclaimControl: mutation(),
    cancelInElchi: {
      mutateAsync: cancelMutate,
      isPending: false,
      variables: undefined,
    },
  }),
}));

import { ElchiShipmentsTab } from "./ElchiShipmentsTab";

// `getByRole` antd jadvalida juda sekin — label/matn so'rovlari ishlatiladi.
const cancelButtons = () =>
  document.querySelectorAll('button[aria-label="Elchi\'da bekor qilish"]');

beforeEach(() => {
  cancelMutate.mockReset().mockResolvedValue({ elchi_cancelled: true });
});

describe("Elchi jo'natmalari — Elchi'da bekor qilish (qaytish-1)", () => {
  it("tugma faqat Elchi boshqaruvidagi, yaratilgan va yakunlanmagan buyurtmada", () => {
    ROWS = [
      row({ id: "a", order_id: "o-a" }),
      row({ id: "b", order_id: "o-b", control_owner: null }),
      row({ id: "c", order_id: "o-c", elchi_shipment_id: null }),
      row({ id: "d", order_id: "o-d", order_status: "sold" }),
      row({ id: "e", order_id: "o-e", order_status: "cancelled (sent)" }),
    ];
    render(<ElchiShipmentsTab />);
    expect(cancelButtons()).toHaveLength(1);
  });

  it("tasdiqlangach cancel-in-elchi chaqiriladi (reclaim emas)", async () => {
    ROWS = [row({})];
    render(<ElchiShipmentsTab />);

    fireEvent.click(cancelButtons()[0]);
    expect(
      await screen.findByText(/Boshqaruv Elchi'da qoladi/),
    ).toBeInTheDocument();
    expect(cancelMutate).not.toHaveBeenCalled();

    const ok = document.querySelector(
      ".ant-modal-confirm .ant-btn-dangerous",
    ) as HTMLButtonElement;
    fireEvent.click(ok);
    await waitFor(() => expect(cancelMutate).toHaveBeenCalledWith("o-1"));
  });

  it("Elchi allaqachon bekor qilgan bo'lsa (idempotent) — shuni aytadi", async () => {
    cancelMutate.mockResolvedValue({
      elchi_cancelled: true,
      elchi_status: "returned_to_market",
      idempotent: true,
    });
    ROWS = [row({})];
    render(<ElchiShipmentsTab />);

    fireEvent.click(cancelButtons()[0]);
    await screen.findByText(/Boshqaruv Elchi'da qoladi/);
    fireEvent.click(
      document.querySelector(
        ".ant-modal-confirm .ant-btn-dangerous",
      ) as HTMLButtonElement,
    );

    expect(
      await screen.findByText(
        /allaqachon bekor qilingan \(returned_to_market\)/,
      ),
    ).toBeInTheDocument();
  });

  it("SF6: tugma faqat Elchi «new» / «waiting» holatida faol, boshqasida o'chiq", () => {
    ROWS = [
      row({ id: "a", order_id: "o-a", elchi_status: "new" }),
      row({ id: "b", order_id: "o-b", elchi_status: "waiting" }),
      row({ id: "c", order_id: "o-c", elchi_status: "received" }),
      row({ id: "d", order_id: "o-d", elchi_status: "on the road" }),
      row({ id: "e", order_id: "o-e", elchi_status: null }),
    ];
    render(<ElchiShipmentsTab />);

    const btns = Array.from(cancelButtons()) as HTMLButtonElement[];
    expect(btns).toHaveLength(5);
    expect(btns.map((b) => b.disabled)).toEqual([
      false,
      false,
      true,
      true,
      true,
    ]);
  });

  it("SF7: Elchi'da «new» — oyna boshqaruv Rizo'ga qaytishini aytadi, javob shuni tasdiqlaydi", async () => {
    cancelMutate.mockResolvedValue({
      elchi_cancelled: true,
      elchi_status: "cancelled",
      control_returned: true,
    });
    ROWS = [row({ elchi_status: "new" })];
    render(<ElchiShipmentsTab />);

    fireEvent.click(cancelButtons()[0]);
    expect(
      await screen.findByText(/boshqaruv\s+Rizo'ga qaytadi/),
    ).toBeInTheDocument();
    fireEvent.click(
      document.querySelector(
        ".ant-modal-confirm .ant-btn-dangerous",
      ) as HTMLButtonElement,
    );

    expect(
      await screen.findByText(/boshqaruv Rizo'ga qaytdi/),
    ).toBeInTheDocument();
  });
});
