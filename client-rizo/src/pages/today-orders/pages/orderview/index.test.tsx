import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

/**
 * Bugungi (yangi) buyurtmalar — bo'sh holatda qayerga ketiladi.
 *
 * ⚠️ Avval `total === 0` bo'lsa HAMMA uchun `navigate(-1)` edi. Market va
 * operator uchun ro'yxat sahifasi o'zi yana shu yerga yo'naltiradi —
 * natijada ro'yxat ↔ buyurtmalar orasida aylanma (redirect loop) bo'lardi.
 */
let role: { role: string; id: string | null; market_id: string | null };

vi.mock("react-redux", () => ({
  useSelector: (sel: (s: unknown) => unknown) => sel({ roleSlice: role }),
}));

const emptyQuery = {
  data: { data: { data: [], total: 0 } },
  isLoading: false,
  refetch: vi.fn(),
};

vi.mock("../../../../shared/api/hooks/useOrder", () => ({
  useOrder: () => ({
    getOrderByMarket: () => emptyQuery,
    getMarketsByMyNewOrders: () => emptyQuery,
    deleteOrders: { mutate: vi.fn(), isPending: false },
  }),
}));

vi.mock("../../../../shared/api/hooks/usePost", () => ({
  usePost: () => ({
    createPost: { mutate: vi.fn(), isPending: false },
    createBrowserPrint: { mutate: vi.fn(), isPending: false },
    createThermalPdf: { mutate: vi.fn(), isPending: false },
  }),
}));

vi.mock("../../../../shared/hooks/useApiNotification", () => ({
  useApiNotification: () => ({
    handleSuccess: vi.fn(),
    handleApiError: vi.fn(),
    handleWarning: vi.fn(),
  }),
}));

vi.mock("../../../../shared/components/global-scanner", () => ({
  useGlobalScanner: () => ({
    successCount: 0,
    errorCount: 0,
    isOnline: true,
    visualFeedback: { show: false },
    clearHistory: vi.fn(),
  }),
}));

import OrderView from "./index";

const renderAt = () =>
  render(
    // Tarixda ro'yxat sahifasi BOR — eski `navigate(-1)` aynan unga qaytardi.
    <MemoryRouter
      initialEntries={["/order/markets/new-orders", "/order/markets/new-orders/m-1"]}
      initialIndex={1}
    >
      <Routes>
        <Route
          path="/order/markets/new-orders"
          element={<div>RO'YXAT SAHIFASI</div>}
        />
        <Route path="/order/markets/new-orders/:id" element={<OrderView />} />
      </Routes>
    </MemoryRouter>,
  );

describe("OrderView — bo'sh holat", () => {
  it.each(["market", "operator"])(
    "%s bo'sh sahifada qoladi (ro'yxatga qaytarilmaydi)",
    async (r) => {
      role = { role: r, id: "m-1", market_id: "m-1" };
      renderAt();
      expect(await screen.findByText("Buyurtmalar topilmadi")).toBeInTheDocument();
      expect(screen.queryByText("RO'YXAT SAHIFASI")).not.toBeInTheDocument();
    },
  );

  it("xodim bo'sh market sahifasidan ro'yxatga qaytariladi", async () => {
    role = { role: "registrator", id: "u-1", market_id: null };
    renderAt();
    expect(await screen.findByText("RO'YXAT SAHIFASI")).toBeInTheDocument();
  });
});
