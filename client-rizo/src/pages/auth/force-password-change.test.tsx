import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import authSlice, { setToken } from "../../shared/lib/features/login/authSlice";
import roleSlice from "../../shared/lib/features/roleSlice";
import { PASSWORD_CHANGE_EVENT } from "../../shared/api/password-change";

/**
 * BIRINCHI KIRISHDA PAROLNI MAJBURIY ALMASHTIRISH (Rizo).
 *
 * Profil `must_change_password: true` qaytarsa, `Auth` hech qaysi sahifani
 * (Outlet) ko'rsatmaydi — faqat «Yangi parol o'rnating» ekrani. Parol
 * saqlangach sahifa ochiladi. Sessiya davomida server 403
 * `PASSWORD_CHANGE_REQUIRED` qaytarsa (admin parolni reset qildi), ekran
 * yana chiqadi.
 */

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
}));
vi.mock("../../shared/api", () => ({ api: apiMock }));

const { default: Auth } = await import(".");

const profile = (over: Record<string, unknown> = {}) => ({
  data: {
    data: {
      id: "u-1",
      name: "Kuryer",
      role: "courier",
      must_change_password: false,
      ...over,
    },
  },
});

function renderAuth() {
  const store = configureStore({ reducer: { authSlice, roleSlice } });
  store.dispatch(setToken({ access_token: "tok" }));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <Provider store={store}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route path="/" element={<Auth />}>
              <Route index element={<p>Bosh sahifa</p>} />
            </Route>
            <Route path="*" element={<p>Boshqa yo'l</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>,
  );
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("Auth — parolni majburiy almashtirish", () => {
  beforeEach(() => {
    apiMock.get.mockReset();
    apiMock.patch.mockReset();
    apiMock.post.mockReset();
  });
  afterEach(() => localStorage.clear());

  it("bayroq bo'lsa sahifa ochilmaydi — faqat «Yangi parol o'rnating»", async () => {
    apiMock.get.mockResolvedValue(profile({ must_change_password: true }));
    renderAuth();

    expect(await screen.findByText("Yangi parol o'rnating")).toBeInTheDocument();
    expect(screen.queryByText("Bosh sahifa")).not.toBeInTheDocument();
  });

  it("yangi parol saqlangach sahifa ochiladi", async () => {
    apiMock.get.mockResolvedValue(profile({ must_change_password: true }));
    apiMock.patch.mockResolvedValue({ data: { data: {} } });
    renderAuth();
    await screen.findByText("Yangi parol o'rnating");

    fill("Hozirgi parol", "admin-bergan");
    fill("Yangi parol", "o-zimniki");
    fill("Yangi parolni takrorlang", "o-zimniki");
    fireEvent.click(screen.getByRole("button", { name: /Parolni saqlash/ }));

    expect(await screen.findByText("Bosh sahifa")).toBeInTheDocument();
    expect(apiMock.patch).toHaveBeenCalledWith("user/self", {
      current_password: "admin-bergan",
      password: "o-zimniki",
    });
  });

  it("server rad etsa (joriy parol noto'g'ri) ekran qoladi", async () => {
    apiMock.get.mockResolvedValue(profile({ must_change_password: true }));
    apiMock.patch.mockRejectedValue({
      response: { status: 400, data: { message: "Joriy parol noto'g'ri" } },
    });
    renderAuth();
    await screen.findByText("Yangi parol o'rnating");

    fill("Hozirgi parol", "xato");
    fill("Yangi parol", "o-zimniki");
    fill("Yangi parolni takrorlang", "o-zimniki");
    fireEvent.click(screen.getByRole("button", { name: /Parolni saqlash/ }));

    expect(await screen.findByText("Joriy parol noto'g'ri")).toBeInTheDocument();
    expect(screen.queryByText("Bosh sahifa")).not.toBeInTheDocument();
  });

  it("admin bergan parolni qayta kiritish — forma o'zi rad etadi", async () => {
    apiMock.get.mockResolvedValue(profile({ must_change_password: true }));
    renderAuth();
    await screen.findByText("Yangi parol o'rnating");

    fill("Hozirgi parol", "admin-bergan");
    fill("Yangi parol", "admin-bergan");
    fill("Yangi parolni takrorlang", "admin-bergan");
    fireEvent.click(screen.getByRole("button", { name: /Parolni saqlash/ }));

    expect(
      await screen.findByText("Yangi parol hozirgisidan farq qilishi kerak"),
    ).toBeInTheDocument();
    expect(apiMock.patch).not.toHaveBeenCalled();
  });

  it("bayroqsiz foydalanuvchi to'g'ridan-to'g'ri sahifaga o'tadi", async () => {
    apiMock.get.mockResolvedValue(profile());
    renderAuth();
    expect(await screen.findByText("Bosh sahifa")).toBeInTheDocument();
    expect(screen.queryByText("Yangi parol o'rnating")).not.toBeInTheDocument();
  });

  it("sessiya davomida admin parolni reset qilsa (403) ekran yana chiqadi", async () => {
    apiMock.get.mockResolvedValue(profile());
    renderAuth();
    await screen.findByText("Bosh sahifa");

    // Interceptor 403 PASSWORD_CHANGE_REQUIRED ni ko'rib shu hodisani yuboradi.
    act(() => {
      window.dispatchEvent(new Event(PASSWORD_CHANGE_EVENT));
    });

    await waitFor(() =>
      expect(screen.getByText("Yangi parol o'rnating")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Bosh sahifa")).not.toBeInTheDocument();
  });
});
