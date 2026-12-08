import { act, render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * MARKET RUXSATI SKANIDA OVOZ (2026-12-08).
 *
 * Bekor pochtani marketga topshirish sahifasida market QR'i o'qilganda
 * ovoz chiqmasdi — posilka skanerlarida beep bor, ruxsat skanida yo'q edi.
 * Xodim skaner o'qidimi-yo'qmi bilish uchun ekranga qarashi kerak edi.
 */

const m = vi.hoisted(() => ({
  playScanSuccess: vi.fn(),
  playScanError: vi.fn(),
  scanMutate: vi.fn(),
  qrOpts: null as null | {
    enabled: boolean;
    onMarketToken: (token: string) => void;
    onForeignToken?: (token: string) => void;
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "uz" } }),
}));

// Sahifa rolni redux'dan o'qiydi («Hammasini topshirish» — superadmin).
vi.mock("react-redux", () => ({
  useSelector: (sel: (s: unknown) => unknown) =>
    sel({ roleSlice: { role: "registrator" } }),
}));

vi.mock("../../../../../shared/helpers/scanSound", () => ({
  playScanSuccess: m.playScanSuccess,
  playScanError: m.playScanError,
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
  useMarketQrScanner: (opts: NonNullable<typeof m.qrOpts>) => {
    m.qrOpts = opts;
  },
}));

vi.mock("../../../../../shared/hooks/useManifestScanner", () => ({
  useManifestScanner: () => ({
    visualFeedback: { show: false, type: "success" },
  }),
}));

vi.mock("../../../../../shared/api/hooks/useMarketHandover", async (orig) => {
  const idle = () => ({ mutate: vi.fn(), isPending: false, isError: false });
  return {
    ...(await orig<object>()),
    releaseHandoverBeacon: vi.fn(),
    useMarketHandover: () => ({
      getAllAwaitingOrders: () => ({
        data: { orders: [], total: 0 },
        isLoading: false,
        refetch: vi.fn(),
      }),
      resolveAwaitingByToken: vi.fn(),
      scan: { mutate: m.scanMutate, isPending: false, isError: false },
      heartbeat: idle(),
      complete: idle(),
      finish: idle(),
      offlineHandover: idle(),
      adminHandoverAll: idle(),
    }),
  };
});

import HandoverSession from "./HandoverSession";

const AUTH = {
  session_id: "s-1",
  market_id: "m-1",
  authorization_token: "MRA-abc",
  expires_at: Date.now() + 600_000,
  remaining_seconds: 600,
  heartbeat_interval_seconds: 30,
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/awaiting-market/m-1"]}>
      <Routes>
        <Route path="/awaiting-market/:marketId" element={<HandoverSession />} />
      </Routes>
    </MemoryRouter>,
  );

type MutateOpts = {
  onSuccess?: (res: unknown) => void;
  onError?: (err: unknown) => void;
};

describe("HandoverSession — market QR skanida ovoz", () => {
  beforeEach(() => {
    m.qrOpts = null;
  });

  it("ruxsat ochilsa — muvaffaqiyat ovozi", () => {
    m.scanMutate.mockImplementation((_body: unknown, opts: MutateOpts) =>
      opts.onSuccess?.(AUTH),
    );
    renderPage();

    act(() => m.qrOpts!.onMarketToken("mrc-abc"));

    expect(m.scanMutate).toHaveBeenCalledTimes(1);
    expect(m.playScanSuccess).toHaveBeenCalledTimes(1);
    expect(m.playScanError).not.toHaveBeenCalled();
  });

  it("server rad etsa (muddati o'tgan, ishlatilgan QR) — xato ovozi", () => {
    m.scanMutate.mockImplementation((_body: unknown, opts: MutateOpts) =>
      opts.onError?.(new Error("Ruxsat muddati tugagan")),
    );
    renderPage();

    act(() => m.qrOpts!.onMarketToken("mrc-old"));

    expect(m.playScanError).toHaveBeenCalledTimes(1);
    expect(m.playScanSuccess).not.toHaveBeenCalled();
  });

  it("market QR'i emas (posilka QR'i) — xato ovozi, serverga yuborilmaydi", () => {
    renderPage();

    act(() => m.qrOpts!.onForeignToken?.("parcel-123"));

    expect(m.playScanError).toHaveBeenCalledTimes(1);
    expect(m.scanMutate).not.toHaveBeenCalled();
  });
});
