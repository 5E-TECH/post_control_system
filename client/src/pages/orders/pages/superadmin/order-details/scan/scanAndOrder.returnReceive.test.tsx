import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * QAYTGAN POSILKANI OMBORGA QABUL QILISH — SKANER SAHIFASI (2026-12-11).
 *
 * Staging sinovida topildi: Elchi qaytargan posilka Rizo omborida qabul
 * qilinmay qolardi. U bekor qilingan pochtaga kirmaydi, skaner sahifasi esa
 * faqat ma'lumot ko'rsatardi — 1-bosqichni bajaradigan tugma yo'q edi.
 */

const m = vi.hoisted(() => ({
  role: "registrator" as string | null,
  order: null as Record<string, unknown> | null,
  get: vi.fn(),
  receiveMutate: vi.fn(),
  handleSuccess: vi.fn(),
  handleApiError: vi.fn(),
}));

vi.mock("react-redux", () => ({
  useSelector: (sel: (s: unknown) => unknown) =>
    sel({ roleSlice: { role: m.role }, authSlice: { token: "t" } }),
}));

vi.mock("../../../../../../shared/api", () => ({
  api: { get: m.get },
}));

vi.mock("../../../../../../shared/hooks/useApiNotification", () => ({
  useApiNotification: () => ({
    handleSuccess: m.handleSuccess,
    handleApiError: m.handleApiError,
    handleWarning: vi.fn(),
  }),
}));

vi.mock("../../../../../../shared/api/hooks/useOrder", () => {
  const idle = { mutate: vi.fn(), isPending: false };
  return {
    useOrder: () => ({
      sellOrder: idle,
      cancelOrder: idle,
      partlySellOrder: idle,
      courierReceiveOrderByScanerById: idle,
      rollbackOrder: idle,
      joinPostRefusalProduct: idle,
      receivePostByScan: idle,
      receiveOrderByScanerById: { mutate: m.receiveMutate, isPending: false },
    }),
  };
});

import ScanAndOrder from "./scanAndOrder";

const TOKEN = "a1b2c3d4e5f6a1b2c3d4e5f6";

const elchiReturn = (over: Record<string, unknown> = {}) => ({
  id: "order-1",
  order_number: 100014,
  qr_code_token: TOKEN,
  status: "cancelled (sent)",
  user_id: "market-7",
  canceled_post_id: null,
  center_received_at: null,
  market_handover_at: null,
  customer: { name: "Test Mijoz", phone_number: "+998900000011" },
  items: [],
  total_price: 110_000,
  ...over,
});

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/start", `/scan/${TOKEN}`]} initialIndex={1}>
      <Routes>
        <Route path="/start" element={<div>skaner</div>} />
        <Route path="/scan/:token" element={<ScanAndOrder />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ScanAndOrder — qaytgan posilkani omborga qabul qilish", () => {
  beforeEach(() => {
    m.role = "registrator";
    m.get.mockReset();
    m.receiveMutate.mockReset();
    m.handleSuccess.mockReset();
    m.handleApiError.mockReset();
    m.order = elchiReturn();
    m.get.mockImplementation(async () => ({ data: { data: m.order } }));
  });

  it("pochtasiz qaytgan posilka: tugma posilka marketi bilan qabul qiladi", async () => {
    renderPage();

    const btn = await screen.findByRole("button", {
      name: /Omborga qabul qilish/,
    });
    expect(m.get).toHaveBeenCalledWith(`order/qr-code/${TOKEN}`);
    // Bosqich yorlig'i xom «cancelled (sent)» emas.
    expect(screen.getByText("Kuryerda")).toBeInTheDocument();

    fireEvent.click(btn);

    expect(m.receiveMutate).toHaveBeenCalledTimes(1);
    expect(m.receiveMutate.mock.calls[0][0]).toEqual({
      id: TOKEN,
      data: { marketId: "market-7" },
    });

    // Muvaffaqiyat → xabar va skanerga qaytish.
    m.receiveMutate.mock.calls[0][1].onSuccess();
    expect(m.handleSuccess).toHaveBeenCalled();
    expect(await screen.findByText("skaner")).toBeInTheDocument();
  });

  it("xatoda sahifada qoladi va xatoni ko'rsatadi", async () => {
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: /Omborga qabul qilish/ }),
    );

    const err = new Error("x");
    m.receiveMutate.mock.calls[0][1].onError(err);

    expect(m.handleApiError).toHaveBeenCalledWith(err, expect.any(String));
    expect(
      screen.getByRole("button", { name: /Omborga qabul qilish/ }),
    ).toBeInTheDocument();
  });

  it("sarlavhada ichki id emas, buyurtma raqami chiqadi (e2e topilmasi)", async () => {
    renderPage();

    expect(await screen.findByText("#100014")).toBeInTheDocument();
    expect(screen.queryByText("#order-1")).not.toBeInTheDocument();
  });

  it.each([
    ["received", "Qabul qilingan"],
    ["new", "Yangi"],
    ["closed", "Yopilgan"],
  ])("«%s» holati xom kalit emas, nomi bilan chiqadi (e2e topilmasi)", async (status, label) => {
    m.order = elchiReturn({ status });
    renderPage();

    expect(await screen.findByText(label)).toBeInTheDocument();
    expect(screen.queryByText(status)).not.toBeInTheDocument();
  });

  it("kuryerga tugma chiqmaydi", async () => {
    m.role = "courier";
    renderPage();

    expect(await screen.findByText("Kuryerda")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Omborga qabul qilish/ }),
    ).not.toBeInTheDocument();
  });

  it("bekor qilingan pochta ichidagi posilka — tugma yo'q", async () => {
    m.order = elchiReturn({ canceled_post_id: "post-1" });
    renderPage();

    expect(await screen.findByText("Kuryerda")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Omborga qabul qilish/ }),
    ).not.toBeInTheDocument();
  });

  it("allaqachon omborda — topshirish ko'rsatmasi, tugma yo'q", async () => {
    m.order = elchiReturn({ center_received_at: 1_760_000_000_000 });
    renderPage();

    expect(await screen.findByText("Markazda")).toBeInTheDocument();
    expect(screen.getByText(/Market kutilmoqda/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Omborga qabul qilish/ }),
    ).not.toBeInTheDocument();
  });
});
