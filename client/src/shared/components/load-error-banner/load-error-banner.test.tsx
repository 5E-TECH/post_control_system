import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LoadErrorBanner from ".";

/**
 * 2026-12-03 audit (client-12): kassa sahifalarida so'rov xatosi ko'rsatilmas,
 * balans jimgina "0 so'm" bo'lib ko'rinardi.
 */
describe("LoadErrorBanner", () => {
  it("xato bo'lmasa hech narsa ko'rsatmaydi", () => {
    const { container } = render(<LoadErrorBanner show={false} onRetry={() => {}} />);
    expect(container.textContent).toBe("");
  });

  it("xatoda ogohlantirish va qayta yuklash tugmasi chiqadi", () => {
    const onRetry = vi.fn();
    render(<LoadErrorBanner show onRetry={onRetry} />);
    expect(screen.getByRole("alert").textContent).toContain("haqiqiy emas");
    fireEvent.click(screen.getByRole("button", { name: "Qayta yuklash" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
