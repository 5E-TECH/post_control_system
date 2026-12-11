import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HotBalance as HotData } from "../../shared/api/hooks/useDashboardHot";

/**
 * HOT BALANS (ega, 2026-12-06): Dashboard ochilishi bilan market, kuryer va
 * admin «hozir qancha pul/mahsulot qayerda» ni ko'rsin.
 */

const m = vi.hoisted(() => ({
  enabledArg: undefined as boolean | undefined,
  result: {} as {
    data?: unknown;
    isLoading?: boolean;
    isError?: boolean;
    dataUpdatedAt?: number;
  },
}));

vi.mock("../../shared/api/hooks/useDashboardHot", () => ({
  useDashboardHot: (enabled: boolean) => {
    m.enabledArg = enabled;
    return { isLoading: false, isError: false, dataUpdatedAt: 0, ...m.result };
  },
}));

import HotBalance from "./HotBalance";

const show = (role: string, data?: HotData) => {
  m.result = { data };
  return render(<HotBalance role={role} />);
};

describe("HotBalance", () => {
  beforeEach(() => {
    m.enabledArg = undefined;
    m.result = {};
  });

  it("admin: aylanma, to'lanadigan, kuryerdagi naqd va kechagiga nisbatan daromad", () => {
    show("superadmin", {
      role: "admin",
      mainCashbox: 0,
      inCirculation: { count: 312, amount: 48_620_000 },
      soldToday: { count: 96, amount: 12_380_000 },
      payableToMarkets: { count: 34, amount: 18_450_000 },
      cashAtCouriers: { count: 19, amount: 7_820_000 },
      marginToday: 2_840_000,
      marginYesterday: 2_526_000,
      marginChangePct: 12.4,
    });

    expect(m.enabledArg).toBe(true);
    expect(screen.getByText("Hot balans")).toBeInTheDocument();
    expect(screen.getByText("48 620 000")).toBeInTheDocument();
    expect(screen.getByText("312 ta buyurtma yo'lda")).toBeInTheDocument();
    expect(screen.getByText("34 ta marketga")).toBeInTheDocument();
    expect(
      screen.getByText("19 ta kuryer topshirishi kerak"),
    ).toBeInTheDocument();
    expect(screen.getByText("↑ 12,4% kechagidan")).toBeInTheDocument();
  });

  it("admin: kecha daromad 0 bo'lsa foiz o'rniga kechagi summa", () => {
    show("admin", {
      role: "admin",
      mainCashbox: 0,
      inCirculation: { count: 0, amount: 0 },
      soldToday: { count: 0, amount: 0 },
      payableToMarkets: { count: 0, amount: 0 },
      cashAtCouriers: { count: 0, amount: 0 },
      marginToday: 15_000,
      marginYesterday: 0,
      marginChangePct: null,
    });
    expect(screen.getByText("Kecha: 0 UZS")).toBeInTheDocument();
  });

  it("market: yetkazishsiz summa, olish mumkin; qarz bo'lsa ko'rsatiladi", () => {
    show("market", {
      role: "market",
      inTransit: { count: 38, amount: 6_240_000 },
      handedToday: { count: 14, amount: 2_150_000 },
      soldToday: { count: 21, amount: 3_180_000 },
      available: 0,
      debt: 45_000,
    });

    expect(screen.getByText(/Yetkazishsiz summa/)).toBeInTheDocument();
    expect(screen.getByText("2 150 000")).toBeInTheDocument();
    expect(
      screen.getByText("14 ta buyurtma · hali sotilmagan"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("21 ta buyurtmani kuryerlar sotdi"),
    ).toBeInTheDocument();
    expect(screen.getByText("Qarzingiz: 45 000 UZS")).toBeInTheDocument();
  });

  it("kuryer: qo'limdagi naqd katta raqam bilan", () => {
    show("courier", {
      role: "courier",
      inHand: { count: 18, amount: 4_210_000 },
      soldToday: { count: 12, amount: 1_240_000 },
      earnedToday: 180_000,
      cashOnHand: 3_480_000,
    });

    expect(
      screen.getByText("Qo'limdagi naqd · markazga topshirish kerak"),
    ).toBeInTheDocument();
    expect(screen.getByText("3 480 000")).toBeInTheDocument();
    expect(screen.getByText("180 000")).toBeInTheDocument();
    expect(screen.getByText("18 ta buyurtma")).toBeInTheDocument();
  });

  /**
   * Summa ma'nosiga qarab rang (ega, 2026-12-11): yashil — tushum/daromad,
   * qizil — to'lanadigan yoki qarz, sariq — yig'ib olinadigan, havorang —
   * ma'lumot.
   */
  const toneOf = (text: string) =>
    screen.getByText(text).closest("[data-tone]")?.getAttribute("data-tone");

  it("ranglar: admin summalari ma'nosiga qarab", () => {
    show("admin", {
      role: "admin",
      mainCashbox: 0,
      inCirculation: { count: 312, amount: 48_620_000 },
      soldToday: { count: 96, amount: 12_380_000 },
      payableToMarkets: { count: 34, amount: 18_450_000 },
      cashAtCouriers: { count: 19, amount: 7_820_000 },
      marginToday: 2_840_000,
      marginYesterday: 2_526_000,
      marginChangePct: 12.4,
    });
    expect(toneOf("48 620 000")).toBe("info");
    expect(toneOf("12 380 000")).toBe("good");
    expect(toneOf("18 450 000")).toBe("bad");
    expect(toneOf("7 820 000")).toBe("warn");
    expect(toneOf("2 840 000")).toBe("good");
  });

  it("ranglar: manfiy daromad qizil", () => {
    show("admin", {
      role: "admin",
      mainCashbox: 0,
      inCirculation: { count: 0, amount: 0 },
      soldToday: { count: 0, amount: 0 },
      payableToMarkets: { count: 0, amount: 0 },
      cashAtCouriers: { count: 0, amount: 0 },
      marginToday: -50_000,
      marginYesterday: 10_000,
      marginChangePct: -600,
    });
    expect(toneOf("-50 000")).toBe("bad");
  });

  it("ranglar: market qarzi bo'lsa qizil, bo'lmasa yashil", () => {
    const base = {
      role: "market" as const,
      inTransit: { count: 38, amount: 6_240_000 },
      handedToday: { count: 14, amount: 2_150_000 },
      soldToday: { count: 21, amount: 3_180_000 },
    };
    const { unmount } = show("market", { ...base, available: 0, debt: 45_000 });
    expect(toneOf("2 150 000")).toBe("info");
    expect(toneOf("6 240 000")).toBe("warn");
    expect(toneOf("3 180 000")).toBe("good");
    expect(toneOf("0")).toBe("bad");
    unmount();

    show("market", { ...base, available: 900_000, debt: 0 });
    expect(toneOf("900 000")).toBe("good");
  });

  it("ranglar: kuryer qo'lidagi naqd sariq, topgani yashil", () => {
    show("courier", {
      role: "courier",
      inHand: { count: 18, amount: 4_210_000 },
      soldToday: { count: 12, amount: 1_240_000 },
      earnedToday: 180_000,
      cashOnHand: 3_480_000,
    });
    expect(toneOf("3 480 000")).toBe("warn");
    expect(toneOf("1 240 000")).toBe("good");
    expect(toneOf("180 000")).toBe("good");
    expect(toneOf("4 210 000")).toBe("info");
  });

  it("registrator/logist/operator — so'rov yuborilmaydi, karta yo'q", () => {
    for (const role of ["registrator", "logist", "operator", ""]) {
      const { container, unmount } = show(role);
      expect(m.enabledArg).toBe(false);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });

  it("server xatosida karta ko'rinmaydi (sahifa ishlashda davom etadi)", () => {
    m.result = { isError: true };
    const { container } = render(<HotBalance role="admin" />);
    expect(container).toBeEmptyDOMElement();
  });
});
