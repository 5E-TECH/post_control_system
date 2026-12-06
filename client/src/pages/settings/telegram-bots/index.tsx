import { useState, type ReactNode } from "react";
import { Alert, Button, Input, Modal, Popconfirm, Spin, Switch, Tag, Tooltip, message } from "antd";
import dayjs from "dayjs";
import {
  Bot,
  Copy,
  ExternalLink,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Stethoscope,
  Users,
} from "../../../shared/ui/icons";
import { useTelegramBots } from "../../../shared/api/hooks/useTelegramBots";
import {
  buildUpdatePayload,
  canRestart,
  errorText,
  statusLook,
  TOKEN_SOURCE_TEXT,
  type TelegramBotView,
} from "../../../shared/lib/telegramBotStatus";

/**
 * «Sozlamalar → Telegram botlar» (FAQAT SUPERADMIN).
 *
 * Har bot uchun: token kiritish/almashtirish, yoqish/o'chirish, holat
 * (getMe: nomi/username, ishlayaptimi, oxirgi xato) va «Qayta ishga
 * tushirish». Bot serverni qayta deploy qilmasdan yangi token bilan
 * ishga tushadi.
 *
 * Token HECH QACHON ko'rinmaydi: server faqat «kiritilgan» belgisi va oxirgi
 * 4 belgini qaytaradi. Bo'sh qoldirilgan maydon — eski token saqlanadi.
 */

const DESCRIPTIONS: Record<TelegramBotView["kind"], string> = {
  notify:
    "Marketlar uni o'z Telegram guruhiga qo'shadi va platformadagi guruh tokenini yuborib ulaydi. Buyurtma bekor qilinishi va boshqa xabarnomalar shu guruhlarga boradi.",
  order:
    "Marketlar shu bot orqali buyurtma yaratadi (WebApp tugmasi). Telegram orqali platformaga kirish ham shu bot tokeni bilan tekshiriladi.",
};

const formatTime = (ms: number | null | undefined) => (ms ? dayjs(ms).format("DD.MM.YYYY HH:mm:ss") : "—");

const errorMessage = (err: unknown, fallback: string) => {
  const msg = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(", ");
  return typeof msg === "string" && msg ? msg : fallback;
};

const copy = (text: string) => {
  navigator.clipboard
    ?.writeText(text)
    .then(() => message.success("Nusxa olindi"))
    .catch(() => message.error("Nusxa olib bo'lmadi"));
};

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col sm:flex-row sm:items-start gap-0.5 sm:gap-3 py-1.5">
    <div className="sm:w-40 flex-shrink-0 text-xs font-medium text-gray-500 dark:text-gray-400 pt-0.5">{label}</div>
    <div className="min-w-0 flex-1 text-sm text-gray-800 dark:text-gray-100 break-words">{children}</div>
  </div>
);

function BotCard({ bot }: { bot: TelegramBotView }) {
  const { update, restart, check } = useTelegramBots();
  const [token, setToken] = useState("");
  const look = statusLook(bot.status);
  const isBusy = update.isPending || restart.isPending;

  const onSaveToken = async () => {
    const payload = buildUpdatePayload(bot, { token });
    if (!payload) {
      message.info("Yangi token kiritilmadi — eski token saqlanib qoldi");
      return;
    }
    try {
      const res = await update.mutateAsync({ kind: bot.kind, payload });
      setToken("");
      if (res.status === "running") {
        message.success(`Token saqlandi, bot ishga tushdi${res.username ? ` (@${res.username})` : ""}`);
      } else {
        message.warning(`Token saqlandi. Bot holati: ${statusLook(res.status).label}`);
      }
      if (res.bot_changed) {
        Modal.warning({
          title: "Boshqa botga o'tildi",
          content:
            bot.kind === "notify"
              ? "Yangi token boshqa botniki. Marketlar yangi botni o'z guruhlariga qo'shishi va guruh tokenini qayta yuborishi kerak — eski botdagi guruhlarga xabar bormaydi."
              : "Yangi token boshqa botniki. BotFather'da yangi bot uchun WebApp menyu tugmasini sozlang; marketlarga yangi bot manzilini yuboring.",
        });
      }
    } catch (err) {
      message.error(errorMessage(err, "Tokenni saqlab bo'lmadi"));
    }
  };

  const onToggle = async (next: boolean) => {
    try {
      const res = await update.mutateAsync({ kind: bot.kind, payload: { is_enabled: next } });
      if (next) message.success(`Bot yoqildi. Holat: ${statusLook(res.status).label}`);
      else message.success("Bot o'chirildi");
    } catch (err) {
      message.error(errorMessage(err, "Holatni o'zgartirib bo'lmadi"));
    }
  };

  const onRestart = async () => {
    try {
      const res = await restart.mutateAsync(bot.kind);
      if (res.status === "running") message.success("Bot qayta ishga tushdi");
      else message.warning(`Bot holati: ${statusLook(res.status).label}`);
    } catch (err) {
      message.error(errorMessage(err, "Qayta ishga tushirib bo'lmadi"));
    }
  };

  const onCheck = async () => {
    try {
      const res = await check.mutateAsync(bot.kind);
      if (res.last_check?.ok) message.success(`Token ishlayapti${res.username ? ` (@${res.username})` : ""}`);
      else if (res.last_check) message.error(errorText(res.last_check.error_kind) ?? "Tekshiruvdan o'tmadi");
      else message.warning("Token kiritilmagan");
    } catch (err) {
      message.error(errorMessage(err, "Tekshirib bo'lmadi"));
    }
  };

  const Icon = bot.kind === "notify" ? Users : Send;

  return (
    <section className="rounded-2xl border border-gray-200 dark:border-gray-700/50 bg-white dark:bg-[#0E2A3E] p-4 sm:p-5 shadow-sm">
      {/* Sarlavha */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300 flex items-center justify-center flex-shrink-0">
            <Icon className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-gray-800 dark:text-white">{bot.label}</h2>
            {bot.username ? (
              <a
                href={bot.bot_url ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-sky-600 dark:text-sky-300 hover:underline"
              >
                @{bot.username}
              </a>
            ) : (
              <span className="text-sm text-gray-400">bot nomi hali aniqlanmagan</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Tag color={look.tone} className="!m-0 !text-sm !px-2.5 !py-0.5">
            {look.label}
          </Tag>
          <Tooltip title={bot.is_enabled ? "Bot yoqilgan" : "Bot o'chirilgan"}>
            {bot.is_enabled ? (
              <Popconfirm
                title="Botni o'chirasizmi?"
                description="Bot xabar qabul qilmaydi va yubormaydi (guruh xabarnomalari ham to'xtaydi)."
                okText="O'chirish"
                cancelText="Bekor"
                okButtonProps={{ danger: true }}
                onConfirm={() => onToggle(false)}
              >
                <Switch checked loading={update.isPending} />
              </Popconfirm>
            ) : (
              <Switch checked={false} loading={update.isPending} onChange={() => onToggle(true)} />
            )}
          </Tooltip>
        </div>
      </div>

      <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">{DESCRIPTIONS[bot.kind]}</p>

      {/* Holat */}
      <div className="mt-3 rounded-xl bg-gray-50 dark:bg-[#0B2233] px-3 py-2 divide-y divide-gray-100 dark:divide-gray-700/50">
        <Row label="Token">
          {bot.token_set ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <Tag color="green" className="!m-0">
                kiritilgan{bot.token_last4 ? ` …${bot.token_last4}` : ""}
              </Tag>
              <span className="text-xs text-gray-500 dark:text-gray-400">{TOKEN_SOURCE_TEXT[bot.token_source]}</span>
            </span>
          ) : (
            <Tag color="orange" className="!m-0">
              kiritilmagan
            </Tag>
          )}
        </Row>
        {bot.first_name || bot.bot_id ? (
          <Row label="Bot">
            {bot.first_name ?? "—"}
            {bot.bot_id ? <span className="ml-2 text-xs text-gray-500">ID {bot.bot_id}</span> : null}
          </Row>
        ) : null}
        <Row label="Ishga tushgan">{formatTime(bot.started_at)}</Row>
        {bot.last_check ? (
          <Row label="Oxirgi tekshiruv">
            {bot.last_check.ok ? (
              <Tag color="green" className="!m-0">
                token ishlayapti
              </Tag>
            ) : (
              <Tag color="red" className="!m-0">
                o'tmadi
              </Tag>
            )}
            <span className="ml-2 text-xs text-gray-500">{formatTime(bot.last_check.at)}</span>
            {!bot.last_check.ok ? (
              <div className="mt-1 text-xs text-red-600 dark:text-red-300">{errorText(bot.last_check.error_kind)}</div>
            ) : null}
          </Row>
        ) : null}
        {bot.retry_at ? <Row label="Qayta urinish">{formatTime(bot.retry_at)} da avtomatik</Row> : null}
      </div>

      {bot.status === "error" && bot.error_kind ? (
        <Alert
          className="!mt-3"
          type="error"
          showIcon
          message={errorText(bot.error_kind)}
          description={
            <div className="text-xs">
              {bot.last_error ? (
                <div>
                  Texnik sabab: <code className="break-all">{bot.last_error}</code>
                </div>
              ) : null}
              <div className="text-gray-500">{formatTime(bot.error_at)}</div>
            </div>
          }
        />
      ) : null}

      {bot.status === "no_token" ? (
        <Alert
          className="!mt-3"
          type="warning"
          showIcon
          message="Token yo'q — bot ishlamayapti. BotFather bergan tokenni pastga kiriting."
        />
      ) : null}

      {/* Token almashtirish */}
      <div className="mt-4">
        <label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">
          <KeyRound className="w-4 h-4" />
          {bot.token_set ? "Tokenni almashtirish" : "Token kiritish"}
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <Input.Password
            value={token}
            onChange={(e) => setToken(e.target.value)}
            onPressEnter={onSaveToken}
            placeholder={bot.token_set ? "Yangi token (bo'sh qoldirsangiz eski token saqlanadi)" : "123456789:AA..."}
            autoComplete="new-password"
            disabled={isBusy}
          />
          <Button type="primary" onClick={onSaveToken} loading={update.isPending} disabled={!token.trim()}>
            Saqlash
          </Button>
        </div>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          Token saqlashdan oldin Telegram'da tekshiriladi. Noto'g'ri token saqlanmaydi va ishlab turgan bot to'xtamaydi.
        </p>
      </div>

      {/* Guruhga qo'shish havolasi */}
      {bot.kind === "notify" && bot.add_to_group_url ? (
        <div className="mt-4">
          <div className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1.5">Guruhga qo'shish havolasi</div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input readOnly value={bot.add_to_group_url} />
            <div className="flex gap-2">
              <Button icon={<Copy className="w-4 h-4" />} onClick={() => copy(bot.add_to_group_url!)}>
                Nusxa
              </Button>
              <Button icon={<ExternalLink className="w-4 h-4" />} href={bot.add_to_group_url} target="_blank">
                Ochish
              </Button>
            </div>
          </div>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Marketga yuboring: havola orqali bot guruhga qo'shiladi, keyin market platformadagi guruh tokenini guruhga yozadi.
          </p>
        </div>
      ) : null}

      {bot.kind === "order" && bot.web_app_url ? (
        <div className="mt-4 text-xs text-gray-500 dark:text-gray-400">
          WebApp manzili: <code className="break-all">{bot.web_app_url}</code>
        </div>
      ) : null}

      {/* Amallar */}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon={<Stethoscope className="w-4 h-4" />} onClick={onCheck} loading={check.isPending} disabled={!bot.token_set}>
          Holatni tekshirish
        </Button>
        <Popconfirm
          title="Botni qayta ishga tushirasizmi?"
          description="Bir necha soniya bot xabar qabul qilmaydi."
          okText="Ha"
          cancelText="Bekor"
          onConfirm={onRestart}
          disabled={!canRestart(bot)}
        >
          <Button icon={<RotateCcw className="w-4 h-4" />} loading={restart.isPending} disabled={!canRestart(bot)}>
            Qayta ishga tushirish
          </Button>
        </Popconfirm>
      </div>
    </section>
  );
}

export default function TelegramBotsSettings() {
  const { bots } = useTelegramBots();
  const list = bots.data ?? [];
  const envDisabled = list.length > 0 && list.every((b) => !b.bots_enabled_env);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow">
            <Bot className="w-5 h-5 text-white" />
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-gray-800 dark:text-white">Telegram botlar</h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              Token almashtirish, yoqish/o'chirish va holat — serverni qayta deploy qilmasdan
            </p>
          </div>
        </div>
        <Button icon={<RefreshCw className="w-4 h-4" />} onClick={() => bots.refetch()} loading={bots.isFetching}>
          Yangilash
        </Button>
      </div>

      <Alert
        type="info"
        showIcon
        icon={<ShieldAlert className="w-4 h-4" />}
        message="Token sizib chiqsa nima qilinadi"
        description={
          <ol className="list-decimal pl-4 text-sm space-y-0.5">
            <li>Telegram'da @BotFather → /mybots → botni tanlang → API Token → Revoke current token.</li>
            <li>Yangi tokenni shu sahifadagi tegishli botga kiriting va «Saqlash»ni bosing.</li>
            <li>Bot o'sha bot bo'lib qoladi: guruhlar va marketlar ulanishi saqlanadi, eski token esa ishlamay qoladi.</li>
          </ol>
        }
      />

      {envDisabled ? (
        <Alert
          type="warning"
          showIcon
          message="Bu serverda botlar o'chirilgan (BOTS_ENABLED=false)"
          description="Odatda lokal muhitda shunday. Sozlamalar saqlanadi va token tekshiriladi, lekin bot ishga tushmaydi va xabar yubormaydi."
        />
      ) : null}

      {bots.isLoading ? (
        <div className="flex justify-center py-16">
          <Spin />
        </div>
      ) : bots.isError ? (
        <Alert type="error" showIcon message={errorMessage(bots.error, "Botlar holatini yuklab bo'lmadi")} />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {list.map((bot) => (
            <BotCard key={bot.kind} bot={bot} />
          ))}
        </div>
      )}
    </div>
  );
}
