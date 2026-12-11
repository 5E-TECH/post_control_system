import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const api = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
vi.mock("../../components/notification-provider", () => ({
  useNotificationApi: () => api,
}));

import { useApiNotification } from "./index";

/**
 * Xato obyektisiz chaqiruv (`handleApiError(null, ...)`) — muammo shu
 * ekranda: brauzer yangi oynani to'sdi, buyurtma tanlanmagan va h.k.
 * Avval ostiga «Serverda nosozlik» qo'shilardi — server bilan bog'liq
 * bo'lmagan xatoda foydalanuvchini adashtirardi (2026-12-11).
 */
describe("useApiNotification.handleApiError", () => {
  beforeEach(() => {
    api.error.mockClear();
  });

  it.each([null, undefined])(
    "xato obyekti %s — «Serverda nosozlik» qo'shilmaydi",
    (err) => {
      const { result } = renderHook(() => useApiNotification());
      result.current.handleApiError(
        err,
        "Brauzer yangi oynani to'sdi — qop yorlig'i ochilmadi",
      );

      expect(api.error).toHaveBeenCalledTimes(1);
      const arg = api.error.mock.calls[0][0];
      expect(arg.message).toBe(
        "Brauzer yangi oynani to'sdi — qop yorlig'i ochilmadi",
      );
      expect(arg.description).toBeUndefined();
    },
  );

  it("xato obyektisiz, lekin izoh berilgan — o'sha izoh chiqadi", () => {
    const { result } = renderHook(() => useApiNotification());
    result.current.handleApiError(null, "Chek chiqmadi", "Qayta urinib ko'ring");

    expect(api.error.mock.calls[0][0].description).toBe("Qayta urinib ko'ring");
  });

  it("server xatosi, xabarsiz — avvalgidek «Serverda nosozlik»", () => {
    const { result } = renderHook(() => useApiNotification());
    result.current.handleApiError(
      { response: { status: 500, data: {} } },
      "Saqlab bo'lmadi",
    );

    expect(api.error.mock.calls[0][0].description).toBe(
      "Serverda nosozlik, keyinroq urinib ko'ring.",
    );
  });

  it("server o'z xabarini bersa — o'sha xabar chiqadi", () => {
    const { result } = renderHook(() => useApiNotification());
    result.current.handleApiError(
      { response: { status: 409, data: { message: "Raqam band" } } },
      "Saqlab bo'lmadi",
    );

    expect(api.error.mock.calls[0][0].description).toBe("Raqam band");
  });
});
