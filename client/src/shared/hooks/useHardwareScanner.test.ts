import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useHardwareScanner } from "./useHardwareScanner";

/**
 * «QR skaner» sahifasidagi APPARAT skaner: ombordagi kompyuterda kamera
 * yo'q — qaytgan posilkani ochishning yagona yo'li shu.
 */
function scanText(text: string, target?: HTMLElement) {
  const el = target ?? window;
  for (const ch of text) {
    el.dispatchEvent(new KeyboardEvent("keypress", { key: ch, bubbles: true }));
  }
  el.dispatchEvent(
    new KeyboardEvent("keypress", { key: "Enter", bubbles: true }),
  );
}

describe("useHardwareScanner", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("skanerlangan tokenni beradi", () => {
    const onToken = vi.fn();
    renderHook(() => useHardwareScanner({ enabled: true, onToken }));

    scanText("a1b2c3d4e5f6a1b2c3d4e5f6");

    expect(onToken).toHaveBeenCalledTimes(1);
    expect(onToken).toHaveBeenCalledWith("a1b2c3d4e5f6a1b2c3d4e5f6");
  });

  it("Caps Lock bilan kelgan token kichik harfga tushadi", () => {
    const onToken = vi.fn();
    renderHook(() => useHardwareScanner({ enabled: true, onToken }));

    scanText("A1B2C3D4E5F6A1B2C3D4E5F6");

    expect(onToken).toHaveBeenCalledWith("a1b2c3d4e5f6a1b2c3d4e5f6");
  });

  it("QR URL bo'lsa oxirgi segment olinadi", () => {
    const onToken = vi.fn();
    renderHook(() => useHardwareScanner({ enabled: true, onToken }));

    scanText("https://example.uz/admin/scan/abc123");

    expect(onToken).toHaveBeenCalledWith("abc123");
  });

  it("o'chiq bo'lsa tinglamaydi", () => {
    const onToken = vi.fn();
    renderHook(() => useHardwareScanner({ enabled: false, onToken }));

    scanText("abc123");

    expect(onToken).not.toHaveBeenCalled();
  });

  it("matn maydoniga yozilayotgan belgilar skan emas", () => {
    const onToken = vi.fn();
    renderHook(() => useHardwareScanner({ enabled: true, onToken }));
    const input = document.createElement("input");
    input.type = "text";
    document.body.appendChild(input);

    scanText("abc123", input);

    expect(onToken).not.toHaveBeenCalled();
  });

  it("bo'sh Enter hech narsa qilmaydi", () => {
    const onToken = vi.fn();
    renderHook(() => useHardwareScanner({ enabled: true, onToken }));

    scanText("");

    expect(onToken).not.toHaveBeenCalled();
  });
});
