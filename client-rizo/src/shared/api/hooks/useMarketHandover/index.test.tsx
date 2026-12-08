import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("../..", () => ({ api: apiMock }));

const { AWAITING_MAX_LOADED, AWAITING_PAGE_SIZE, useMarketHandover } =
  await import(".");

const setup = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
};

const ids = (from: number, n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `o-${from + i}` }));

/** Server sahifasi: `successRes({ orders, page, limit, total })`. */
const page = (orders: { id: string }[], total: number) => ({
  data: { data: { orders, page: 1, limit: AWAITING_PAGE_SIZE, total } },
});

afterEach(() => {
  vi.clearAllMocks();
});

/**
 * PRODUCTION NUQSONI (2026-12-08): 422 ta posilkali marketda ekran faqat
 * 200 tasini ko'rsatardi. Endi navbat sahifama-sahifa to'liq yig'iladi.
 */
describe("getAllAwaitingOrders", () => {
  it("422 ta: uch sahifani ketma-ket yig'adi", async () => {
    apiMock.get
      .mockResolvedValueOnce(page(ids(0, 200), 422))
      .mockResolvedValueOnce(page(ids(200, 200), 422))
      .mockResolvedValueOnce(page(ids(400, 22), 422));
    const { wrapper } = setup();
    const { result } = renderHook(
      () => useMarketHandover().getAllAwaitingOrders("m-1"),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.orders).toHaveLength(422);
    expect(result.current.data?.total).toBe(422);
    expect(apiMock.get.mock.calls.map((c) => c[1].params)).toEqual([
      { page: 1, limit: 200 },
      { page: 2, limit: 200 },
      { page: 3, limit: 200 },
    ]);
    expect(apiMock.get.mock.calls[0][0]).toBe("market-handover/awaiting/m-1");
  });

  it("sahifalar orasida qator siljisa — takror qo'shilmaydi", async () => {
    apiMock.get
      .mockResolvedValueOnce(page(ids(0, 200), 250))
      // Boshqa xodim bittasini topshirdi: 199-qator ikkinchi sahifada ham.
      .mockResolvedValueOnce(page(ids(199, 50), 249));
    const { wrapper } = setup();
    const { result } = renderHook(
      () => useMarketHandover().getAllAwaitingOrders("m-1"),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const got = result.current.data!.orders.map((o) => o.id);
    expect(new Set(got).size).toBe(got.length);
    expect(got).toHaveLength(249);
  });

  it("juda katta navbat: 1000 tadan keyin to'xtaydi, `total` esa haqiqiy son", async () => {
    let n = 0;
    apiMock.get.mockImplementation(() => {
      const res = page(ids(n, 200), 5000);
      n += 200;
      return Promise.resolve(res);
    });
    const { wrapper } = setup();
    const { result } = renderHook(
      () => useMarketHandover().getAllAwaitingOrders("m-1"),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.orders).toHaveLength(AWAITING_MAX_LOADED);
    expect(result.current.data?.total).toBe(5000);
    expect(apiMock.get).toHaveBeenCalledTimes(
      AWAITING_MAX_LOADED / AWAITING_PAGE_SIZE,
    );
  });
});

describe("adminHandoverAll", () => {
  it("superadmin endpointiga yuboradi va navbatni yangilaydi", async () => {
    apiMock.post.mockResolvedValue({
      data: { data: { handed_over: 3, order_ids: [], session_id: "s" } },
    });
    const { client, wrapper } = setup();
    const spy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useMarketHandover().adminHandoverAll, {
      wrapper,
    });

    await act(() =>
      result.current.mutateAsync({
        market_id: "m-1",
        reason: "Boshqa sabab",
        comment: "Dalolatnoma #12",
        expected_count: 3,
      }),
    );

    expect(apiMock.post).toHaveBeenCalledWith(
      "market-handover/admin/handover-all",
      {
        market_id: "m-1",
        reason: "Boshqa sabab",
        comment: "Dalolatnoma #12",
        expected_count: 3,
      },
    );
    expect(spy).toHaveBeenCalledWith({ queryKey: ["market-handover"] });
  });
});
