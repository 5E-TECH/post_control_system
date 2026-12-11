import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * «QR skaner» sahifasi APPARAT (USB) skanerni ham tinglaydi: ombordagi
 * kompyuterda kamera yo'q, qaytgan posilkani ochishning yo'li shu.
 */

const m = vi.hoisted(() => ({ role: "registrator" as string | null }));

vi.mock("react-redux", () => ({
  useSelector: (sel: (s: unknown) => unknown) =>
    sel({ roleSlice: { role: m.role } }),
}));

// Kamera komponenti jsdom'da ishlamaydi — bu testda u kerak emas.
vi.mock("@yudiel/react-qr-scanner", () => ({ Scanner: () => null }));

vi.mock("../../../../../../shared/api", () => ({
  api: { patch: vi.fn() },
}));

import ScanPage from "./scanPage";

const TOKEN = "a1b2c3d4e5f6a1b2c3d4e5f6";

function scanText(text: string) {
  for (const ch of text) {
    window.dispatchEvent(new KeyboardEvent("keypress", { key: ch }));
  }
  window.dispatchEvent(new KeyboardEvent("keypress", { key: "Enter" }));
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/scan"]}>
      <Routes>
        <Route path="/scan" element={<ScanPage />} />
        <Route path="/scan/:token" element={<div>natija sahifasi</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ScanPage — apparat skaner", () => {
  beforeEach(() => {
    m.role = "registrator";
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  });

  it("ombor xodimi USB skaner bilan o'qisa natija sahifasi ochiladi", async () => {
    renderPage();

    scanText(TOKEN.toUpperCase());

    expect(
      await screen.findByText("natija sahifasi", {}, { timeout: 2000 }),
    ).toBeInTheDocument();
  });

  it("kuryer sahifasida USB tinglovchi yoqilmaydi", async () => {
    m.role = "courier";
    renderPage();

    scanText(TOKEN);

    await new Promise((r) => setTimeout(r, 700));
    expect(screen.queryByText("natija sahifasi")).not.toBeInTheDocument();
  });
});
