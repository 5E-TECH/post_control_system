import { useState, type ReactNode } from "react";
import { Button, Input, Modal, Popconfirm, Spin, Switch, Tooltip, message } from "antd";
import dayjs from "dayjs";
import {
  AlertTriangle,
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
  XCircle,
} from "../../../shared/ui/icons";
import { useTelegramBots } from "../../../shared/api/hooks/useTelegramBots";
import {
  buildUpdatePayload,
  canRestart,
  errorText,
  statusLook,
  TOKEN_SOURCE_TEXT,
  type StatusTone,
  type TelegramBotView,
} from "../../../shared/lib/telegramBotStatus";
import { Pill, TONE_SOFT, cx, type Tone } from "../../../shared/ui/bp";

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

/** Bot holati yorlig'i — «Okean» ohanglari (antd Tag ranglari o'rnida). */
const STATUS_TONE: Record<StatusTone, Tone> = {
  success: "green",
  processing: "blue",
  default: "neutral",
  warning: "amber",
  error: "red",
};

/** antd Alert o'rnida «Okean» xabar bloki: och fon, belgi, sarlavha va izoh. */
const BANNER = {
  info: {
    box: "bg-blue-100 dark:bg-blue-500/15",
    icon: "text-blue-600 dark:text-blue-300",
    title: "text-blue-700 dark:text-blue-300",
  },
  warning: { box: "bg-bp-warn-soft", icon: "text-bp-warn", title: "text-bp-warn" },
  error: { box: "bg-bp-bad-soft", icon: "text-bp-bad", title: "text-bp-bad" },
} as const;

const Banner = ({
  type,
  icon,
  message: title,
  description,
}: {
  type: keyof typeof BANNER;
  icon: ReactNode;
  message: ReactNode;
  description?: ReactNode;
}) => (
  <div role="alert" className={cx("flex gap-3 rounded-bp-in px-4 py-3.5 text-bp-text", BANNER[type].box)}>
    <span className={cx("mt-px shrink-0 [&_svg]:size-[18px]", BANNER[type].icon)}>{icon}</span>
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <b className={cx("text-sm font-semibold", BANNER[type].title)}>{title}</b>
      {description ? <div className="text-[13px] leading-normal text-bp-muted">{description}</div> : null}
    </div>
  </div>
);

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[104px_minmax(0,1fr)] gap-2.5 py-[7px] md:grid-cols-[118px_minmax(0,1fr)]">
    <div className="pt-0.5 text-xs font-semibold text-bp-muted">{label}</div>
    <div className="min-w-0 break-words text-[13px] text-bp-text">{children}</div>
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
    <section className="flex flex-col gap-3.5 rounded-bp-in border border-bp-border bg-bp-card-2 p-3.5 text-bp-text md:px-[18px] md:py-4">
      {/* Sarlavha */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-bp-in", TONE_SOFT.sky)}>
            <Icon className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col">
            <h3 className="m-0 text-base font-bold text-bp-text">{bot.label}</h3>
            {bot.username ? (
              <a
                href={bot.bot_url ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="text-[13px] text-sky-700 hover:underline dark:text-sky-300"
              >
                @{bot.username}
              </a>
            ) : (
              <span className="text-[13px] text-bp-faint">bot nomi hali aniqlanmagan</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Pill tone={STATUS_TONE[look.tone]}>
            {look.label}
          </Pill>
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

      <p className="m-0 text-[13px] leading-[1.55] text-bp-muted">{DESCRIPTIONS[bot.kind]}</p>

      {/* Holat */}
      <div className="divide-y divide-bp-border rounded-bp-in bg-bp-sub px-3 py-1">
        <Row label="Token">
          {bot.token_set ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <Pill tone="green">
                kiritilgan{bot.token_last4 ? ` …${bot.token_last4}` : ""}
              </Pill>
              <span className="text-xs text-bp-muted">{TOKEN_SOURCE_TEXT[bot.token_source]}</span>
            </span>
          ) : (
            <Pill tone="orange">
              kiritilmagan
            </Pill>
          )}
        </Row>
        {bot.first_name || bot.bot_id ? (
          <Row label="Bot">
            {bot.first_name ?? "—"}
            {bot.bot_id ? <span className="ml-1.5 text-xs text-bp-muted">ID {bot.bot_id}</span> : null}
          </Row>
        ) : null}
        <Row label="Ishga tushgan">{formatTime(bot.started_at)}</Row>
        {bot.last_check ? (
          <Row label="Oxirgi tekshiruv">
            {bot.last_check.ok ? (
              <Pill tone="green">
                token ishlayapti
              </Pill>
            ) : (
              <Pill tone="red">
                o'tmadi
              </Pill>
            )}
            <span className="ml-1.5 text-xs text-bp-muted">{formatTime(bot.last_check.at)}</span>
            {!bot.last_check.ok ? (
              <div className="mt-1 text-xs text-bp-bad">{errorText(bot.last_check.error_kind)}</div>
            ) : null}
          </Row>
        ) : null}
        {bot.retry_at ? <Row label="Qayta urinish">{formatTime(bot.retry_at)} da avtomatik</Row> : null}
      </div>

      {bot.status === "error" && bot.error_kind ? (
        <Banner
          type="error"
          icon={<XCircle />}
          message={errorText(bot.error_kind)}
          description={
            <div className="flex flex-col gap-1 text-xs">
              {bot.last_error ? (
                <div>
                  Texnik sabab: <code className="break-all text-bp-text">{bot.last_error}</code>
                </div>
              ) : null}
              <div>{formatTime(bot.error_at)}</div>
            </div>
          }
        />
      ) : null}

      {bot.status === "no_token" ? (
        <Banner
          type="warning"
          icon={<AlertTriangle />}
          message="Token yo'q — bot ishlamayapti. BotFather bergan tokenni pastga kiriting."
        />
      ) : null}

      {/* Token almashtirish */}
      <div>
        <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-bp-text">
          <KeyRound className="size-[15px]" />
          {bot.token_set ? "Tokenni almashtirish" : "Token kiritish"}
        </label>
        <div className="flex flex-col gap-2 md:flex-row">
          <Input.Password
            value={token}
            onChange={(e) => setToken(e.target.value)}
            onPressEnter={onSaveToken}
            placeholder={bot.token_set ? "Yangi token (bo'sh qoldirsangiz eski token saqlanadi)" : "123456789:AA..."}
            autoComplete="new-password"
            disabled={isBusy}
            size="large"
            className="max-md:min-h-12 max-md:text-base!"
          />
          <Button
            type="primary"
            size="large"
            className="font-semibold! max-md:h-12! max-md:w-full"
            onClick={onSaveToken}
            loading={update.isPending}
            disabled={!token.trim()}
          >
            Saqlash
          </Button>
        </div>
        <p className="m-0 mt-1.5 text-xs text-bp-muted">
          Token saqlashdan oldin Telegram'da tekshiriladi. Noto'g'ri token saqlanmaydi va ishlab turgan bot to'xtamaydi.
        </p>
      </div>

      {/* Guruhga qo'shish havolasi */}
      {bot.kind === "notify" && bot.add_to_group_url ? (
        <div>
          <div className="mb-1.5 text-[13px] font-semibold text-bp-text">Guruhga qo'shish havolasi</div>
          <div className="flex flex-col gap-2 md:flex-row">
            <Input readOnly value={bot.add_to_group_url} size="large" className="max-md:min-h-12 max-md:text-base!" />
            <div className="flex gap-2">
              <Button
                size="large"
                className="font-semibold! max-md:h-11! max-md:flex-1"
                icon={<Copy className="size-[15px]" />}
                onClick={() => copy(bot.add_to_group_url!)}
              >
                Nusxa
              </Button>
              <Button
                size="large"
                className="font-semibold! max-md:h-11! max-md:flex-1"
                icon={<ExternalLink className="size-[15px]" />}
                href={bot.add_to_group_url}
                target="_blank"
              >
                Ochish
              </Button>
            </div>
          </div>
          <p className="m-0 mt-1.5 text-xs text-bp-muted">
            Marketga yuboring: havola orqali bot guruhga qo'shiladi, keyin market platformadagi guruh tokenini guruhga yozadi.
          </p>
        </div>
      ) : null}

      {bot.kind === "order" && bot.web_app_url ? (
        <div className="text-xs text-bp-muted">
          WebApp manzili: <code className="break-all text-bp-text">{bot.web_app_url}</code>
        </div>
      ) : null}

      {/* Amallar */}
      <div className="flex flex-wrap gap-2 pt-0.5 max-md:flex-col">
        <Button
          className="h-9! font-semibold! max-md:h-11! max-md:w-full"
          icon={<Stethoscope className="size-[15px]" />}
          onClick={onCheck}
          loading={check.isPending}
          disabled={!bot.token_set}
        >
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
          <Button
            className="h-9! font-semibold! max-md:h-11! max-md:w-full"
            icon={<RotateCcw className="size-[15px]" />}
            loading={restart.isPending}
            disabled={!canRestart(bot)}
          >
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
    <div className="flex flex-col gap-[18px] text-bp-text">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="bp-primary flex size-9 shrink-0 items-center justify-center rounded-bp-in md:size-10">
            <Bot className="size-[18px] md:size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="m-0 text-[17px] font-bold tracking-[-0.02em] text-bp-text md:text-lg">Telegram botlar</h2>
            <p className="m-0 text-[13px] leading-snug text-bp-muted">
              Token almashtirish, yoqish/o'chirish va holat — serverni qayta deploy qilmasdan
            </p>
          </div>
        </div>
        <Button
          size="large"
          className="font-semibold! max-md:h-11!"
          icon={<RefreshCw className="size-4" />}
          onClick={() => bots.refetch()}
          loading={bots.isFetching}
        >
          Yangilash
        </Button>
      </div>

      <Banner
        type="info"
        icon={<ShieldAlert />}
        message="Token sizib chiqsa nima qilinadi"
        description={
          <ol className="m-0 list-decimal pl-[18px] leading-relaxed">
            <li>Telegram'da @BotFather → /mybots → botni tanlang → API Token → Revoke current token.</li>
            <li>Yangi tokenni shu sahifadagi tegishli botga kiriting va «Saqlash»ni bosing.</li>
            <li>Bot o'sha bot bo'lib qoladi: guruhlar va marketlar ulanishi saqlanadi, eski token esa ishlamay qoladi.</li>
          </ol>
        }
      />

      {envDisabled ? (
        <Banner
          type="warning"
          icon={<AlertTriangle />}
          message="Bu serverda botlar o'chirilgan (BOTS_ENABLED=false)"
          description="Odatda lokal muhitda shunday. Sozlamalar saqlanadi va token tekshiriladi, lekin bot ishga tushmaydi va xabar yubormaydi."
        />
      ) : null}

      {bots.isLoading ? (
        <div className="flex justify-center py-16">
          <Spin />
        </div>
      ) : bots.isError ? (
        <Banner type="error" icon={<XCircle />} message={errorMessage(bots.error, "Botlar holatini yuklab bo'lmadi")} />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] items-start gap-3.5">
          {list.map((bot) => (
            <BotCard key={bot.kind} bot={bot} />
          ))}
        </div>
      )}
    </div>
  );
}
