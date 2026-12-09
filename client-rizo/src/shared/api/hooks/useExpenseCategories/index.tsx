import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../..";

/**
 * Qo'lda chiqim kategoriyalari (`GET/POST/PATCH/DELETE cashbox/expense-categories`).
 *
 * Server `enabled` bilan flag holatini aytadi (`FEATURE_EXPENSE_CATEGORIES`):
 * o'chiq bo'lsa ro'yxat bo'sh keladi va ekranlar kategoriyani umuman
 * ko'rsatmaydi — chiqim avvalgidek ishlaydi.
 */
export interface ExpenseCategory {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  /** Standart kategoriya — tahrirlab ham, o'chirib ham bo'lmaydi. */
  is_default: boolean;
}

export const expenseCategoriesKey = "expense-categories";

/** Hisobot filtrida kategoriyasiz (eski) chiqimlar kaliti — server bilan bir xil. */
export const EXPENSE_CATEGORY_NONE = "none";
export const UNCATEGORIZED_EXPENSE_LABEL = "Kategoriyasiz";

export const useExpenseCategories = (opts?: { enabled?: boolean }) => {
  const client = useQueryClient();
  const invalidate = () =>
    client.invalidateQueries({ queryKey: [expenseCategoriesKey] });

  const query = useQuery({
    queryKey: [expenseCategoriesKey],
    queryFn: () =>
      api
        .get("cashbox/expense-categories")
        .then(
          (res) =>
            res.data?.data as { enabled: boolean; items: ExpenseCategory[] },
        ),
    enabled: opts?.enabled ?? true,
    // Ro'yxat kam o'zgaradi — har popup ochilganda qayta so'ralmasin.
    staleTime: 5 * 60 * 1000,
  });

  const create = useMutation({
    mutationFn: (data: { name: string; description?: string }) =>
      api.post("cashbox/expense-categories", data),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { name?: string; description?: string };
    }) => api.patch(`cashbox/expense-categories/${id}`, data),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`cashbox/expense-categories/${id}`),
    onSuccess: invalidate,
  });

  return {
    /** Flag yoqiqmi (server aytadi). Yuklanguncha `false`. */
    enabled: query.data?.enabled === true,
    categories: query.data?.items ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    create,
    update,
    remove,
  };
};
