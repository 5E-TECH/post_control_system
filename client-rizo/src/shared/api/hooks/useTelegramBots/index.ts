import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../..";
import {
  isTransitional,
  type TelegramBotKind,
  type TelegramBotView,
  type UpdateTelegramBotPayload,
} from "../../../lib/telegramBotStatus";

const TELEGRAM_BOTS_KEY = "telegram-bots";

/** Javob qobig'ini himoyalangan ochish (`{data}` bo'lishi ham, bo'lmasligi ham mumkin). */
const unwrap = <T>(raw: unknown): T => ((raw as { data?: T })?.data ?? raw) as T;

/**
 * Telegram botlar (FAQAT SUPERADMIN): holat, token almashtirish,
 * yoqish/o'chirish, qayta ishga tushirish, getMe tekshiruvi.
 */
export const useTelegramBots = () => {
  const client = useQueryClient();

  const bots = useQuery({
    queryKey: [TELEGRAM_BOTS_KEY],
    queryFn: () =>
      api.get("telegram-bots").then((res) => unwrap<TelegramBotView[]>(res.data) ?? []),
    // Ishga tushish / to'xtash / qayta urinish paytida holat tez o'zgaradi.
    refetchInterval: (query) =>
      (query.state.data ?? []).some(isTransitional) ? 3_000 : 30_000,
  });

  /** Bitta bot javobini ro'yxatga yozib qo'yadi (qayta so'rovsiz darhol ko'rinsin). */
  const putOne = (view: TelegramBotView) => {
    client.setQueryData<TelegramBotView[]>([TELEGRAM_BOTS_KEY], (old) =>
      (old ?? []).map((b) => (b.kind === view.kind ? view : b)),
    );
  };

  const update = useMutation({
    mutationFn: ({ kind, payload }: { kind: TelegramBotKind; payload: UpdateTelegramBotPayload }) =>
      api
        .patch(`telegram-bots/${kind}`, payload)
        .then((res) => unwrap<TelegramBotView & { bot_changed: boolean }>(res.data)),
    onSuccess: putOne,
  });

  const restart = useMutation({
    mutationFn: (kind: TelegramBotKind) =>
      api.post(`telegram-bots/${kind}/restart`).then((res) => unwrap<TelegramBotView>(res.data)),
    onSuccess: putOne,
  });

  const check = useMutation({
    mutationFn: (kind: TelegramBotKind) =>
      api.post(`telegram-bots/${kind}/check`).then((res) => unwrap<TelegramBotView>(res.data)),
    onSuccess: putOne,
  });

  return { bots, update, restart, check };
};
