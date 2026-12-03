import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

/**
 * Operator daromadlari — sana tanlanmaganda server BUTUN DAVR yig'indisini
 * qaytaradi.
 *
 * ⚠️ Avval yorliqlar «Bugun / Bugungi daromad / Bugungi to'lov» edi (aslida
 * butun davr), «Jami ishlab topildi» esa sana filtri bo'yicha kichrayardi.
 */
const earnings = {
  visible: true,
  operator: { name: "Op", commission_type: "percent", commission_value: 5 },
  // Filtr bo'yicha (bu yerda filtr yo'q — butun davr, lekin eski server
  // bilan solishtirish uchun all_* dan farqli qiymat berilgan).
  total_earned: 1000,
  total_paid: 300,
  all_earned: 5000,
  all_paid: 2000,
  balance: 3000,
  earnings: [],
  payments: [],
};

vi.mock("../../shared/api/hooks/useRegister", () => ({
  useUser: () => ({
    getMyEarnings: () => ({ data: { data: earnings }, isLoading: false }),
  }),
}));

import OperatorEarnings from "./index";

describe("OperatorEarnings — sana tanlanmaganda", () => {
  it("«Bugun» emas, «Barcha vaqt» deyiladi", () => {
    render(<OperatorEarnings />);
    expect(screen.getByText("Barcha vaqt")).toBeInTheDocument();
    expect(screen.getByText("Jami daromad")).toBeInTheDocument();
    expect(screen.getByText("Jami to'lov")).toBeInTheDocument();
    expect(screen.queryByText("Bugun")).not.toBeInTheDocument();
    expect(screen.queryByText(/Bugungi/)).not.toBeInTheDocument();
  });

  it("«Jami ishlab topildi» va «To'langan» butun davr qiymatini ko'rsatadi", () => {
    render(<OperatorEarnings />);
    const earned = screen.getByText("Jami ishlab topildi").nextElementSibling;
    expect(earned).toHaveTextContent("5 000 so'm");
    const paid = screen.getByText("To'langan").nextElementSibling;
    expect(paid).toHaveTextContent("2 000 so'm");
  });
});
