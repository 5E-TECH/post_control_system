import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppErrorBoundary, { isChunkLoadError } from ".";

/**
 * 2026-12-03 audit (client-4): ErrorBoundary yo'q edi — har deploydan keyin
 * eski sahifada yangi bo'limga o'tilsa yoki render xatosi bo'lsa ekran
 * butunlay oppoq bo'lib qolardi.
 */

const Boom = ({ error }: { error: Error }) => {
  throw error;
};

describe("AppErrorBoundary", () => {
  afterEach(() => vi.restoreAllMocks());

  it("render xatosida oq ekran o'rniga tushunarli xabar va tugma chiqadi", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <AppErrorBoundary>
        <Boom error={new Error("kutilmagan")} />
      </AppErrorBoundary>,
    );
    expect(screen.getByText("Sahifani ko'rsatishda xatolik yuz berdi")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sahifani yangilash" })).toBeTruthy();
  });

  it("xato bo'lmasa bolalarni o'zgarishsiz ko'rsatadi", () => {
    render(
      <AppErrorBoundary>
        <p>salom</p>
      </AppErrorBoundary>,
    );
    expect(screen.getByText("salom")).toBeTruthy();
  });
});

describe("isChunkLoadError", () => {
  it.each([
    "Failed to fetch dynamically imported module: https://beepost.uz/admin/assets/x-abc.js",
    "Importing a module script failed.",
    "error loading dynamically imported module",
    "Loading chunk 42 failed.",
  ])("deploydan keyingi fayl xatosini taniydi: %s", (msg) => {
    expect(isChunkLoadError(new Error(msg))).toBe(true);
  });

  it("oddiy xatoni yangi versiya deb hisoblamaydi", () => {
    expect(isChunkLoadError(new Error("Cannot read properties of undefined"))).toBe(false);
  });
});
