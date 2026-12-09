import { beforeAll, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import SalesChart from "./index";

/**
 * Dashboard reyting kartasi sarlavhasi ostidagi sanoq.
 *
 * ⚠️ Avval `t("topMarkets").split(" ")[1]` ishlatilardi: «Top 10 Marketlar»
 * ning 2-so'zi «10» bo'lgani uchun ekranda «10 10» chiqardi.
 */
beforeAll(() => {
  // recharts `ResponsiveContainer` jsdom'da yo'q ResizeObserver'ni so'raydi.
  if (!("ResizeObserver" in window)) {
    (window as unknown as { ResizeObserver: unknown }).ResizeObserver =
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
  }
});

const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    nomi: `Ishtirokchi ${i + 1}`,
    buyurtmalar: 10,
    sotilgan: 5,
  }));

describe("SalesChart — sarlavha osti sanog'i", () => {
  it("marketlar: «3 ta market»", () => {
    render(
      <SalesChart
        title="Marketlar"
        data={rows(3)}
        type="markets"
        showAll={false}
        setShowAll={() => {}}
      />,
    );
    expect(screen.getByText("3 ta market")).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ 10$/)).not.toBeInTheDocument();
  });

  it("kuryerlar: «10 ta kuryer»", () => {
    render(
      <SalesChart
        title="Kuryerlar"
        data={rows(10)}
        type="couriers"
        showAll={false}
        setShowAll={() => {}}
      />,
    );
    expect(screen.getByText("10 ta kuryer")).toBeInTheDocument();
  });
});
