import { Button, Spin, message, Statistic, Tooltip } from "antd";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  PlugZap,
  Clock,
  Webhook,
  Truck,
  ShieldAlert,
  RefreshCcwDot,
} from "../../../shared/ui/icons";
import { useLdgAdmin } from "../../../shared/api/hooks/useLdgAdmin";
import { Pill, cx } from "../../../shared/ui/bp";

/** «Okean» ichki bloki (kartaning ichidagi karta): cardIn + inBorder, r 10. */
const PANEL = "overflow-hidden rounded-bp-in border border-bp-border bg-bp-card-2";
const PANEL_HEAD =
  "m-0 flex items-center gap-2 border-b border-bp-border px-4 py-3 text-sm font-bold text-bp-text [&_svg]:size-4";
/** Statistik plitka va antd Statistic'ning dizayn o'lchamlari (12 / 22 bold). */
const TILE =
  "flex flex-col gap-1.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3.5 py-3";
const STAT =
  "[&_.ant-statistic-title]:mb-1! [&_.ant-statistic-title]:text-xs! [&_.ant-statistic-title]:text-bp-muted! [&_.ant-statistic-content]:text-[22px]! [&_.ant-statistic-content]:font-bold! [&_.ant-statistic-content]:tabular-nums";
const OK = "[&_.ant-statistic-content]:text-bp-ok!";
const WARN = "[&_.ant-statistic-content]:text-bp-warn!";
const BAD = "[&_.ant-statistic-content]:text-bp-bad!";
/** Banner tugmalari: 36 px, telefonda 44 px va to'liq kenglik. */
const ACTION_BTN = "h-9! max-md:h-11! max-md:w-full";

const ChecklistItem = ({
  ok,
  label,
  hint,
}: {
  ok: boolean;
  label: string;
  hint?: string;
}) => (
  <div className="flex items-center gap-2 py-1.5 text-[13px]">
    {ok ? (
      <CheckCircle2 className="size-4 shrink-0 text-bp-ok" />
    ) : (
      <XCircle className="size-4 shrink-0 text-bp-bad" />
    )}
    <span
      className={
        ok
          ? "text-bp-text"
          : "font-semibold text-bp-bad"
      }
    >
      {label}
    </span>
    {hint && <span className="text-xs text-bp-faint">— {hint}</span>}
  </div>
);

export const LdgDashboardTab = () => {
  const { getHealth, testConnection, reconcileAll } = useLdgAdmin();
  const { data: health, isLoading, refetch, isRefetching } = getHealth();

  const handleTest = async () => {
    try {
      const result = await testConnection.mutateAsync();
      if (result.success) {
        message.success(result.message);
      } else {
        message.error(`Ulanish muvaffaqiyatsiz: ${result.message}`);
      }
    } catch {
      message.error("Test so'rovida xatolik");
    }
  };

  const handleReconcile = async () => {
    try {
      const r = await reconcileAll.mutateAsync();
      message.success(
        `Tenglashtirildi: ${r.checked} tekshirildi, ${r.applied} yangilandi, ${r.unchanged} o'zgarmagan, ${r.errors} xato`,
      );
      refetch();
    } catch {
      message.error("Tenglashtirishda xatolik");
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spin size="large" />
      </div>
    );
  }

  if (!health) {
    return (
      <div
        role="alert"
        className="flex items-center gap-3 rounded-bp-in bg-bp-bad-soft px-4 py-3.5 text-sm font-semibold text-bp-bad shadow-[inset_3px_0_0_var(--bp-danger)]"
      >
        <AlertCircle className="size-[18px] shrink-0" />
        Holat ma'lumotini olishda xatolik
      </div>
    );
  }

  const c = health.checklist;
  const lastWebhook = health.webhooks.last_received_at
    ? new Date(health.webhooks.last_received_at).toLocaleString("uz-UZ")
    : "—";

  return (
    <div className="flex flex-col gap-4">
      {/* Tayyorlik banneri */}
      <div
        role="alert"
        className={cx(
          "flex flex-wrap items-start gap-3 rounded-bp-in px-4 py-3.5",
          health.ready ? "bg-bp-ok-soft" : "bg-bp-warn-soft",
        )}
      >
        <span
          className={cx(
            "mt-px flex shrink-0 [&_svg]:size-[18px]",
            health.ready ? "text-bp-ok" : "text-bp-warn",
          )}
        >
          {health.ready ? <CheckCircle2 /> : <AlertTriangle />}
        </span>
        <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-2">
          <b
            className={cx(
              "text-sm font-bold",
              health.ready ? "text-bp-ok" : "text-bp-warn",
            )}
          >
            {health.ready
              ? "LDG integratsiyasi to'liq sozlangan"
              : "Sozlash to'liq emas — quyidagi checklistni tugating"}
          </b>
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone={c.is_active ? "green" : "neutral"}>
              {c.is_active ? "Faol" : "Faol emas"}
            </Pill>
            <Pill tone={c.is_sandbox ? "orange" : "blue"}>
              {c.is_sandbox ? "Sandbox rejim" : "Production"}
            </Pill>
            {health.courier_name && (
              <Pill tone="violet">Kuryer: {health.courier_name}</Pill>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 max-md:w-full max-md:flex-col">
          <Button
            icon={<PlugZap className="w-4 h-4" />}
            type="primary"
            loading={testConnection.isPending}
            onClick={handleTest}
            className={ACTION_BTN}
          >
            Test ulanish
          </Button>
          <Tooltip title="Barcha faol jo'natmalar statusini LDG'dan tortib olib yangilaydi (webhook o'tkazib yuborilgan bo'lsa ham)">
            <Button
              icon={<RefreshCcwDot className="w-4 h-4" />}
              loading={reconcileAll.isPending}
              onClick={handleReconcile}
              className={ACTION_BTN}
            >
              LDG bilan tenglashtirish
            </Button>
          </Tooltip>
          <Button
            icon={<RefreshCw className="w-4 h-4" />}
            loading={isRefetching}
            onClick={() => refetch()}
            className={ACTION_BTN}
          >
            Yangilash
          </Button>
        </div>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-2">
        {/* Setup checklist */}
        <section className={PANEL}>
          <h3 className={PANEL_HEAD}>
            <ShieldAlert /> Sozlash checklisti
          </h3>
          <div className="px-4 pb-3 pt-2">
            <ChecklistItem ok={c.api_key_set} label="API kalit kiritilgan" />
            <ChecklistItem ok={c.tenant_domain_set} label="Tenant domain kiritilgan" />
            <ChecklistItem ok={c.webhook_secret_set} label="Webhook secret kiritilgan" />
            <ChecklistItem ok={c.courier_set} label="LDG vakil-kuryer biriktirilgan" />
            <ChecklistItem ok={c.sender_complete} label="Yuboruvchi (sender) to'liq" />
            <ChecklistItem
              ok={c.is_active}
              label="Integratsiya faol"
              hint={c.is_active ? undefined : "oxirida yoqing"}
            />
          </div>
        </section>

        {/* Server vaqti + oxirgi webhook */}
        <section className={PANEL}>
          <h3 className={PANEL_HEAD}>
            <Clock /> Holat
          </h3>
          <div className="flex flex-col gap-3 px-4 py-3.5 text-[13px]">
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
              <span className="text-bp-muted">Server vaqti (UTC):</span>
              <span className="font-mono text-[13px] text-bp-text">{health.server_time}</span>
            </div>
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
              <Tooltip title="Agar bu vaqt haqiqiy vaqtdan 5 daqiqadan ko'p farq qilsa, webhook imzo tekshiruvi 'timestamp eskirgan' xatosini beradi">
                <span className="cursor-help text-bp-muted underline decoration-dotted underline-offset-2">
                  Oxirgi webhook:
                </span>
              </Tooltip>
              <span className="font-mono text-[13px] text-bp-text">{lastWebhook}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-bp-muted">Webhook signature xatolari:</span>
              <Pill tone={health.webhooks.invalid_signature > 0 ? "red" : "green"}>
                {health.webhooks.invalid_signature}
              </Pill>
            </div>
          </div>
        </section>
      </div>

      {/* Statistika — kompyuterda 5, planshetda 3, telefonda 2 ustun */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-5">
        <div className={TILE}>
          <Statistic
            className={STAT}
            title={
              <span className="flex items-center gap-1.5">
                <Truck className="size-3.5" /> Jami jo'natma
              </span>
            }
            value={health.shipments.total}
          />
        </div>
        <div className={TILE}>
          <Statistic
            className={cx(STAT, OK)}
            title="Yetkazilgan"
            value={health.shipments.delivered}
          />
        </div>
        <div className={TILE}>
          <Statistic
            className={cx(STAT, health.shipments.pending > 0 && WARN)}
            title="Yuborilmagan (pending)"
            value={health.shipments.pending}
          />
        </div>
        <div className={TILE}>
          <Statistic
            className={cx(STAT, health.shipments.with_error > 0 && BAD)}
            title="Xatoli jo'natma"
            value={health.shipments.with_error}
          />
        </div>
        <div
          className={cx(
            TILE,
            "max-md:col-span-2",
            health.shipments.mismatch > 0
              ? "border-2! border-bp-danger! bg-bp-bad-soft!"
              : "",
          )}
        >
          <Statistic
            className={cx(
              STAT,
              health.shipments.mismatch > 0 &&
                `${BAD} [&_.ant-statistic-content]:font-extrabold!`,
            )}
            title={
              <span className="flex items-center gap-1.5 font-semibold">
                ⚠️ Mismatch
              </span>
            }
            value={health.shipments.mismatch}
          />
          {health.shipments.mismatch > 0 && (
            <div className="text-xs text-bp-bad">
              LDG ↔ status to'qnashishi — tekshirish kerak!
            </div>
          )}
        </div>
      </div>

      <section className={PANEL}>
        <h3 className={PANEL_HEAD}>
          <Webhook /> Webhook statistikasi
        </h3>
        <div className="grid grid-cols-3 gap-x-2.5 gap-y-3 px-4 py-3.5 lg:grid-cols-5">
          <Statistic className={STAT} title="Jami" value={health.webhooks.total} />
          <Statistic
            className={cx(STAT, OK)}
            title="Success"
            value={health.webhooks.success}
          />
          <Statistic
            className={cx(STAT, health.webhooks.skipped > 0 && WARN)}
            title="Skipped"
            value={health.webhooks.skipped}
          />
          <Statistic
            className={cx(STAT, health.webhooks.invalid_signature > 0 && BAD)}
            title="Invalid signature"
            value={health.webhooks.invalid_signature}
          />
          <Statistic
            className={cx(STAT, health.webhooks.failed > 0 && BAD)}
            title="Failed"
            value={health.webhooks.failed}
          />
        </div>
      </section>
    </div>
  );
};
