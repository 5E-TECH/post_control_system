import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ExpenseCategory } from "../../../shared/api/hooks/useExpenseCategories";

/**
 * «Sozlamalar → Xarajat kategoriyalari»: standart kategoriyalar qulflangan
 * (tahrirlash/o'chirish tugmasi yo'q), superadmin qo'shganlari tahrirlanadi;
 * server flagi o'chiq bo'lsa qo'shish yo'q, ogohlantirish chiqadi.
 */

const CATS: ExpenseCategory[] = [
  { id: "c-1", name: "Yoqilg'i", description: "Benzin, gaz, dizel", sort_order: 1, is_default: true },
  { id: "c-2", name: "Kuryerlar formasi", description: null, sort_order: 18, is_default: false },
];

const state = { enabled: true };
const createMutate = vi.fn();
const updateMutate = vi.fn();
const removeMutate = vi.fn();

vi.mock("../../../shared/api/hooks/useExpenseCategories", () => ({
  useExpenseCategories: () => ({
    enabled: state.enabled,
    categories: state.enabled ? CATS : [],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    create: { mutateAsync: createMutate, isPending: false },
    update: { mutateAsync: updateMutate, isPending: false },
    remove: { mutateAsync: removeMutate, isPending: false, variables: undefined },
  }),
}));

import ExpenseCategoriesSettings from "./index";

beforeEach(() => {
  state.enabled = true;
  createMutate.mockReset().mockResolvedValue({});
  updateMutate.mockReset().mockResolvedValue({});
  removeMutate.mockReset().mockResolvedValue({});
});

describe("Xarajat kategoriyalari sozlamasi", () => {
  it("standart kategoriya qulflangan, qo'shilgani tahrirlanadi", () => {
    render(<ExpenseCategoriesSettings />);
    expect(screen.getByText("Yoqilg'i")).toBeTruthy();
    expect(screen.getByText("Standart")).toBeTruthy();
    expect(screen.queryByLabelText("Yoqilg'i — tahrirlash")).toBeNull();
    expect(screen.queryByLabelText("Yoqilg'i — o'chirish")).toBeNull();
    expect(screen.getByLabelText("Kuryerlar formasi — tahrirlash")).toBeTruthy();
    expect(screen.getByLabelText("Kuryerlar formasi — o'chirish")).toBeTruthy();
  });

  it("yangi kategoriya: nom kesilib yuboriladi", async () => {
    render(<ExpenseCategoriesSettings />);
    fireEvent.click(screen.getByText("Kategoriya qo'shish"));
    const save = screen.getByText("Saqlash").closest("button")!;
    expect(save.disabled).toBe(true); // nom bo'sh
    fireEvent.change(screen.getByLabelText(/Nomi/), { target: { value: "  Ijara  " } });
    fireEvent.click(save);
    await waitFor(() =>
      expect(createMutate).toHaveBeenCalledWith({ name: "Ijara", description: "" }),
    );
  });

  it("tahrirlash: mavjud qiymatlar bilan ochiladi va id bilan saqlanadi", async () => {
    render(<ExpenseCategoriesSettings />);
    fireEvent.click(screen.getByLabelText("Kuryerlar formasi — tahrirlash"));
    const name = screen.getByLabelText(/Nomi/) as HTMLInputElement;
    expect(name.value).toBe("Kuryerlar formasi");
    fireEvent.change(name, { target: { value: "Forma" } });
    fireEvent.click(screen.getByText("Saqlash"));
    await waitFor(() =>
      expect(updateMutate).toHaveBeenCalledWith({
        id: "c-2",
        data: { name: "Forma", description: "" },
      }),
    );
  });

  it("server flagi o'chiq: qo'shish yo'q, ogohlantirish bor", () => {
    state.enabled = false;
    render(<ExpenseCategoriesSettings />);
    expect(screen.getByText("Bu serverda yoqilmagan")).toBeTruthy();
    expect(screen.queryByText("Kategoriya qo'shish")).toBeNull();
  });
});
