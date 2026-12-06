import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button, CardHeader, PageHeader, Segmented, StatCard } from ".";

describe("«Okean» dizayn komponentlari", () => {
  it("PageHeader sarlavhani h1, izohni matn sifatida chiqaradi", () => {
    render(<PageHeader icon={<svg />} title="To'lovlar" subtitle="Kassa va to'lovlarni boshqarish" />);
    expect(screen.getByRole("heading", { level: 1, name: "To'lovlar" })).toBeInTheDocument();
    expect(screen.getByText("Kassa va to'lovlarni boshqarish")).toBeInTheDocument();
  });

  it("CardHeader sarlavhasi h2", () => {
    render(<CardHeader title="Saralash" />);
    expect(screen.getByRole("heading", { level: 2, name: "Saralash" })).toBeInTheDocument();
  });

  it("Button sukut bo'yicha formani jo'natmaydi (type=button)", () => {
    render(<Button>Tozalash</Button>);
    expect(screen.getByRole("button", { name: "Tozalash" })).toHaveAttribute("type", "button");
  });

  it("Segmented (tabs) tanlanganini aria-selected bilan bildiradi va tanlovni qaytaradi", async () => {
    const onChange = vi.fn();
    render(
      <Segmented
        mode="tabs"
        ariaLabel="Buyurtma turi"
        value="m"
        onChange={onChange}
        options={[
          { value: "m", label: "Marketlar", count: 8 },
          { value: "x", label: "Tashqi buyurtmalar" },
        ]}
      />,
    );
    expect(screen.getByRole("tab", { name: /Marketlar/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Tashqi buyurtmalar" })).toHaveAttribute("aria-selected", "false");
    await userEvent.click(screen.getByRole("tab", { name: "Tashqi buyurtmalar" }));
    expect(onChange).toHaveBeenCalledWith("x");
  });

  it("Segmented (toggle) aria-pressed ishlatadi", () => {
    render(
      <Segmented
        ariaLabel="Davr"
        value="daily"
        onChange={() => {}}
        options={[
          { value: "daily", label: "Kunlik" },
          { value: "weekly", label: "Haftalik" },
        ]}
      />,
    );
    expect(screen.getByRole("button", { name: "Kunlik" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Haftalik" })).toHaveAttribute("aria-pressed", "false");
  });

  it("StatCard qiymat, birlik va yorliqni ko'rsatadi", () => {
    render(<StatCard icon={<svg />} tone="green" label="Sotilgan" value="96" badge="75.0%" />);
    expect(screen.getByText("Sotilgan")).toBeInTheDocument();
    expect(screen.getByText("96")).toBeInTheDocument();
    expect(screen.getByText("75.0%")).toBeInTheDocument();
  });
});
