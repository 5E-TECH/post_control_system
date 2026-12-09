import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { TelegramBotView } from "../../../shared/lib/telegramBotStatus";

/**
 * «Sozlamalar → Telegram botlar» sahifasi: holat ko'rinadi, guruhga qo'shish
 * havolasi bor, token faqat oxirgi 4 belgi bilan, bo'sh token yuborilmaydi.
 */

const view = (over: Partial<TelegramBotView>): TelegramBotView => ({
  kind: "notify",
  label: "Guruh xabarnoma boti",
  is_enabled: true,
  token_set: true,
  token_source: "env",
  token_last4: "ab12",
  env_token_set: true,
  bots_enabled_env: true,
  status: "running",
  username: "beepost_test_bot",
  bot_id: 7000000001,
  first_name: "Beepost",
  started_at: 1_764_000_000_000,
  error_kind: null,
  error_status: null,
  last_error: null,
  error_at: null,
  last_check: null,
  retry_at: null,
  bot_url: "https://t.me/beepost_test_bot",
  add_to_group_url: "https://t.me/beepost_test_bot?startgroup=beepost",
  web_app_url: null,
  updated_at: null,
  ...over,
});

const BOTS: TelegramBotView[] = [
  view({}),
  view({
    kind: "order",
    label: "Buyurtma boti",
    token_source: "db",
    token_last4: "zz99",
    status: "error",
    error_kind: "token_rejected",
    error_status: 401,
    last_error: "401: Unauthorized",
    username: "beepost_order_bot",
    bot_url: "https://t.me/beepost_order_bot",
    add_to_group_url: null,
    web_app_url: "https://beepost.uz/admin/bot",
  }),
];

const mutateAsync = vi.fn();

vi.mock("../../../shared/api/hooks/useTelegramBots", () => ({
  useTelegramBots: () => ({
    bots: { data: BOTS, isLoading: false, isError: false, isFetching: false, refetch: vi.fn() },
    update: { mutateAsync, isPending: false },
    restart: { mutateAsync: vi.fn(), isPending: false },
    check: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

import TelegramBotsSettings from "./index";

beforeEach(() => {
  mutateAsync.mockReset();
});

describe("Telegram botlar sahifasi", () => {
  it("ikkala bot holati, token oxirgi 4 belgisi va guruh havolasi ko'rinadi", () => {
    render(<TelegramBotsSettings />);
    expect(screen.getByText("Guruh xabarnoma boti")).toBeInTheDocument();
    expect(screen.getByText("Buyurtma boti")).toBeInTheDocument();
    expect(screen.getByText("Ishlayapti")).toBeInTheDocument();
    expect(screen.getByText("Xato")).toBeInTheDocument();
    expect(screen.getByText(/kiritilgan …ab12/)).toBeInTheDocument();
    expect(screen.getByText(/kiritilgan …zz99/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("https://t.me/beepost_test_bot?startgroup=beepost")).toBeInTheDocument();
    // Token rad etilgan — keyingi qadam aytiladi.
    expect(screen.getByText(/Telegram tokenni rad etdi/)).toBeInTheDocument();
  });

  it("yangi token kiritilsa faqat token yuboriladi; bo'sh token — Saqlash o'chiq", async () => {
    mutateAsync.mockResolvedValue({ ...BOTS[0], bot_changed: false });
    render(<TelegramBotsSettings />);
    const saveButtons = screen.getAllByRole("button", { name: "Saqlash" });
    expect(saveButtons[0]).toBeDisabled();

    const inputs = screen.getAllByPlaceholderText(/bo'sh qoldirsangiz eski token saqlanadi/);
    fireEvent.change(inputs[0], { target: { value: "  7000000001:AAnewTokenValue  " } });
    fireEvent.click(saveButtons[0]);

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        kind: "notify",
        payload: { token: "7000000001:AAnewTokenValue" },
      }),
    );
  });
});
