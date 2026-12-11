import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

/**
 * [pul-8] Qo'lda va avtomatik (webhook) to'lov yozuvi ikki marta sanalmasin:
 * ro'yxatda manba va «takror bo'lishi mumkin» belgisi ko'rinadi, qo'lda
 * kiritishdan oldin o'xshash yozuv bo'lsa tasdiq so'raladi.
 */

const T = Date.parse("2026-12-05T10:00:00.000Z");

const SETTLEMENT = {
  period: {
    from: T - 86_400_000,
    to: T + 86_400_000,
    cod_sent: 0,
    cod_collected: 0,
    paid_by_elchi: 1_000_000,
    dispatched_count: 0,
    collected_count: 0,
    elchi_fee: 0,
  },
  overall: {
    cod_sent: 0,
    cod_collected: 0,
    paid_by_elchi: 1_000_000,
    debt: 0,
    elchi_fee: 0,
    extra_cost: 15_000,
    unreported_count: 0,
  },
  payments: [
    {
      id: "a",
      amount: 500_000,
      paid_at: T,
      note: "Elchi avto (webhook)",
      created_by: null,
      created_at: T,
      source: "auto",
      possible_duplicate: false,
    },
    {
      id: "m",
      amount: 500_000,
      paid_at: T,
      note: "bank",
      created_by: "u1",
      created_at: T,
      source: "manual",
      possible_duplicate: true,
    },
  ],
};

const addMutate = vi.fn();
const findSimilar = vi.fn();

vi.mock("../../../../shared/api/hooks/useElchiAdmin", () => ({
  useElchiAdmin: () => ({
    useSettlement: () => ({
      data: SETTLEMENT,
      isLoading: false,
      refetch: vi.fn(),
    }),
    addPayment: { mutateAsync: addMutate, isPending: false },
    deletePayment: { mutateAsync: vi.fn(), isPending: false },
    findSimilarPayments: findSimilar,
  }),
}));

import ElchiSettlementTab from "./ElchiSettlementTab";

// ⚠️ `getByRole` antd jadvali + modal bilan juda sekin (har chaqiruvda
// accessibility daraxti hisoblanadi) — matn/selektor so'rovlari ishlatiladi.
const openAndFill = async (amount: string) => {
  fireEvent.click(screen.getByText("Elchi'dan olingan to'lov"));
  await screen.findByText("Elchi to'lovlari avtomatik yoziladi");
  const input = document.querySelector(
    ".ant-modal .ant-input-number-input",
  ) as HTMLInputElement;
  fireEvent.change(input, { target: { value: amount } });
  fireEvent.click(screen.getByText("Saqlash"));
};

beforeEach(() => {
  addMutate.mockReset().mockResolvedValue({});
  findSimilar.mockReset();
});

describe("Elchi hisob-kitob — to'lov manbai (pul-8)", () => {
  it("ro'yxatda avto/qo'lda manba va takror belgisi ko'rinadi", () => {
    render(<ElchiSettlementTab />);
    expect(screen.getByText("Avto (Elchi webhook)")).toBeInTheDocument();
    expect(screen.getByText("Qo'lda")).toBeInTheDocument();
    expect(screen.getByText("Takror bo'lishi mumkin")).toBeInTheDocument();
  });

  it("o'xshash yozuv yo'q -> to'g'ridan-to'g'ri saqlanadi (oynada ogohlantirish bor)", async () => {
    findSimilar.mockResolvedValue([]);
    render(<ElchiSettlementTab />);
    await openAndFill("300000");

    expect(
      screen.getByText("Elchi to'lovlari avtomatik yoziladi"),
    ).toBeInTheDocument();
    await waitFor(() => expect(addMutate).toHaveBeenCalledTimes(1));
    expect(findSimilar).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 300000 }),
    );
    expect(addMutate.mock.calls[0][0]).toMatchObject({ amount: 300000 });
  });

  it("o'xshash AVTO yozuv bor -> tasdiqsiz saqlanmaydi, tasdiqlansa saqlanadi", async () => {
    findSimilar.mockResolvedValue([
      { id: "a", amount: 500000, paid_at: T, note: null, source: "auto" },
    ]);
    render(<ElchiSettlementTab />);
    await openAndFill("500000");

    const okBtn = await screen.findByText("Ha, baribir qo'shish");
    expect(
      screen.getAllByText(/o'xshash to'lov allaqachon bor/).length,
    ).toBeGreaterThan(0);
    expect(addMutate).not.toHaveBeenCalled();

    fireEvent.click(okBtn);
    await waitFor(() => expect(addMutate).toHaveBeenCalledTimes(1));
  });

  it("SF8: o'xshash to'lov qidirilayotganda «Saqlash» band — ikkinchi bosish yozmaydi", async () => {
    let release: (v: unknown[]) => void = () => {};
    findSimilar.mockReturnValue(
      new Promise((r) => {
        release = r;
      }),
    );
    render(<ElchiSettlementTab />);
    await openAndFill("300000");

    // Qidiruv hali tugamagan — tugma band, qayta bosish e'tiborsiz.
    await waitFor(() =>
      expect(
        document.querySelector(".ant-modal .ant-btn-primary.ant-btn-loading"),
      ).not.toBeNull(),
    );
    fireEvent.click(screen.getByText("Saqlash"));
    expect(findSimilar).toHaveBeenCalledTimes(1);

    release([]);
    await waitFor(() => expect(addMutate).toHaveBeenCalledTimes(1));
    expect(findSimilar).toHaveBeenCalledTimes(1);
  });
});

describe("Elchi hisob-kitob — qoldiq kataklari", () => {
  it("qarzdan ayirilgan qo'shimcha xarajat alohida katakda ko'rinadi (e2e, 2026-12-11)", () => {
    render(<ElchiSettlementTab />);
    const title = screen.getByText("Elchi ushlagan (qo'shimcha xarajat)");
    const tile = title.closest(".ant-statistic") as HTMLElement;
    expect(tile).not.toBeNull();
    expect(tile.textContent).toContain(`${(15_000).toLocaleString("uz-UZ")} so'm`);
  });
});
