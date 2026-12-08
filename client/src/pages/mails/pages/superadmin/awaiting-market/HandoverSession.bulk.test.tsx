import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * SUPERADMIN «HAMMASINI TOPSHIRISH» va 200 TALIK CHEKLOV (2026-12-08).
 *
 * Prod'da marketda 422 ta posilka markazda turgan, ekran esa faqat 200
 * tasini ko'rsatgan. Endi navbat to'liq yuklanadi, superadmin esa butun
 * navbatni BITTA sabab bilan bir martada topshira oladi.
 */

const m = vi.hoisted(() => ({
  role: "superadmin" as string | null,
  total: 422,
  bulkMutate: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, o?: { count?: number }) =>
      o?.count !== undefined ? `${key}:${o.count}` : key,
    i18n: { language: "uz" },
  }),
}));

vi.mock("react-redux", () => ({
  useSelector: (sel: (s: unknown) => unknown) =>
    sel({ roleSlice: { role: m.role } }),
}));

vi.mock("../../../../../shared/helpers/scanSound", () => ({
  playScanSuccess: vi.fn(),
  playScanError: vi.fn(),
}));

vi.mock("../../../../../shared/hooks/useApiNotification", () => ({
  useApiNotification: () => ({
    handleApiError: vi.fn(),
    handleSuccess: vi.fn(),
    handleWarning: vi.fn(),
  }),
}));

vi.mock("../../../../../shared/hooks/useMarketQrScanner", async (orig) => ({
  ...(await orig<object>()),
  useMarketQrScanner: () => undefined,
}));

vi.mock("../../../../../shared/hooks/useManifestScanner", () => ({
  useManifestScanner: () => ({
    visualFeedback: { show: false, type: "success" },
  }),
}));

const order = (n: number) => ({
  id: `o-${n}`,
  order_number: n,
  qr_code_token: `tok-${n}`,
  total_price: 100_000,
  status: "cancelled",
  center_received_at: Date.now() - 40 * 86_400_000,
  age_days: 40,
  escalated: true,
  return_stage: "center",
  customer_name: `Mijoz ${n}`,
  customer_phone: "+998901234567",
  district_name: "Asaka",
  region_name: "Andijon",
  where_deliver: "address",
  created_at: Date.now() - 50 * 86_400_000,
  product_quantity: 1,
  items: [],
  comment: null,
  is_replacement_return: false,
  replacement_state: null,
  replacement_of_order_id: null,
  replacementOf: null,
});

vi.mock("../../../../../shared/api/hooks/useMarketHandover", async (orig) => {
  const idle = () => ({ mutate: vi.fn(), isPending: false, isError: false });
  return {
    ...(await orig<object>()),
    releaseHandoverBeacon: vi.fn(),
    useMarketHandover: () => ({
      getAllAwaitingOrders: () => ({
        data: {
          orders: m.total ? [order(1), order(2), order(3)] : [],
          total: m.total,
        },
        isLoading: false,
        refetch: vi.fn(),
      }),
      resolveAwaitingByToken: vi.fn(),
      scan: idle(),
      heartbeat: idle(),
      complete: idle(),
      finish: idle(),
      offlineHandover: idle(),
      adminHandoverAll: { mutate: m.bulkMutate, isPending: false },
    }),
  };
});

import HandoverSession from "./HandoverSession";

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/awaiting-market/m-1"]}>
      <Routes>
        <Route path="/awaiting-market/:marketId" element={<HandoverSession />} />
      </Routes>
    </MemoryRouter>,
  );

const bulkButton = () =>
  screen.queryByRole("button", { name: /bulkHandover:/ });

const openModal = () => {
  fireEvent.click(bulkButton()!);
  return screen.getByRole("dialog");
};

const pickReason = async (dialog: HTMLElement, label: string) => {
  fireEvent.mouseDown(
    dialog.querySelector(".ant-select-selector") as HTMLElement,
  );
  fireEvent.click(await screen.findByText(label));
};

const submitButton = (dialog: HTMLElement) =>
  within(dialog).getByRole("button", { name: /bulkSubmit:422/ });

describe("HandoverSession — superadmin «Hammasini topshirish»", () => {
  beforeEach(() => {
    m.role = "superadmin";
    m.total = 422;
    m.bulkMutate.mockReset();
  });

  it("superadmin bo'lmasa tugma UMUMAN ko'rinmaydi", () => {
    m.role = "registrator";
    renderPage();
    expect(bulkButton()).toBeNull();
  });

  it("superadminda tugma butun navbat sonini ko'rsatadi", () => {
    renderPage();
    expect(bulkButton()).toHaveTextContent("bulkHandover:422");
    expect(bulkButton()).toBeEnabled();
  });

  it("navbat bo'sh bo'lsa tugma o'chiq", () => {
    m.total = 0;
    renderPage();
    expect(bulkButton()).toBeDisabled();
  });

  it("ekranga sig'maganini ochiq aytadi (422 dan 3 tasi yuklangan)", () => {
    renderPage();
    expect(screen.getByText(/onScreenLimit:3/)).toBeInTheDocument();
  });

  it("sabab tanlanmaguncha yuborib bo'lmaydi; tanlansa — bitta sabab, butun son", async () => {
    renderPage();
    const dialog = openModal();
    expect(submitButton(dialog)).toBeDisabled();

    await pickReason(dialog, "bulkReasonBackfill");
    expect(submitButton(dialog)).toBeEnabled();
    fireEvent.click(submitButton(dialog));

    expect(m.bulkMutate).toHaveBeenCalledTimes(1);
    // ⚠️ Qiymat TARJIMA EMAS — server `@IsIn` bilan aynan shu matnni kutadi.
    expect(m.bulkMutate.mock.calls[0][0]).toEqual({
      market_id: "m-1",
      reason: "Avval qaytarilgan, tizimga yozilmagan",
      expected_count: 422,
    });
  });

  it("«Boshqa sabab» — izoh kamida 5 belgi bo'lmaguncha yuborilmaydi", async () => {
    renderPage();
    const dialog = openModal();
    await pickReason(dialog, "bulkReasonOther");
    expect(submitButton(dialog)).toBeDisabled();

    const comment = within(dialog).getByRole("textbox");
    fireEvent.change(comment, { target: { value: "abc" } });
    expect(submitButton(dialog)).toBeDisabled();

    fireEvent.change(comment, { target: { value: "  Dalolatnoma #12  " } });
    expect(submitButton(dialog)).toBeEnabled();
    fireEvent.click(submitButton(dialog));

    expect(m.bulkMutate.mock.calls[0][0]).toEqual({
      market_id: "m-1",
      reason: "Boshqa sabab",
      comment: "Dalolatnoma #12",
      expected_count: 422,
    });
  });
});
