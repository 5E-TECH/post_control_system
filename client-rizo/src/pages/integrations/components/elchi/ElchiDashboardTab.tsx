import { Alert, Button, Card, Spin, Statistic, Tooltip, message } from "antd";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCcwDot,
  RefreshCw,
  ShieldAlert,
  Truck,
  Webhook,
  XCircle,
} from "../../../../shared/ui/icons";
import { Pill, cx } from "../../../../shared/ui/bp";
import { useElchiAdmin, type ElchiStats } from "../../../../shared/api/hooks/useElchiAdmin";
import { useElchiConfig, type ElchiReadiness } from "../../../../shared/api/hooks/useElchiConfig";

/** Checklist kalitlarining o'zbekcha nomlari. */
const CHECK_LABELS: Record<string, string> = {
  api_base_url: "API manzili kiritilgan",
  api_key: "API kalit kiritilgan",
  webhook_secret: "Webhook sekreti kiritilgan",
  elchi_market_id: "Elchi market akkaunti ochilgan",
  virtual_courier: "Vakil-kuryer biriktirilgan",
  districts: "Tumanlar moslangan va ruxsat berilgan",
  connection: "Ulanish ishlaydi",
  tariff: "Tarif ikki tomonda TENG",
};

/**
 * Bo'limlar — «Okean» ichki blok (cardIn, dizayn: Integratsiyalar →
 * Yetkazuvchilar; LDG paneli bilan bir xil), sarlavha 14 px.
 */
const PANEL = "!bg-bp-card-2";
const PANEL_TITLE = { title: "!text-sm" };
/** Statistika katagi — kulrang bo'lim ichida oq katak. */
const STAT_TILE = "rounded-bp-in border border-bp-border bg-bp-card !px-3.5 !py-3";
/** Banner tugmalari: 36 px, telefonda 44 px va to'liq kenglik (LDG bilan bir xil). */
const ACTION_BTN = "!h-9 max-md:!h-11 max-md:w-full";
/** Statistika qiymati rangi (antd `valueStyle` o'rniga — tokenlar). */
const VALUE = {
  ok: "[&_.ant-statistic-content]:!text-bp-ok",
  bad: "[&_.ant-statistic-content]:!text-bp-bad",
  warn: "[&_.ant-statistic-content]:!text-bp-warn",
} as const;
/** Pul qiymati uzun («12 345 678 so'm») — tor katakda 18 px. */
const MONEY = "[&_.ant-statistic-content]:!text-lg";

const ChecklistItem = ({
  ok,
  label,
  hint,
}: {
  ok: boolean;
  label: string;
  hint?: string;
}) => (
  <div className="flex items-start gap-2 py-1.5 text-[13px] leading-snug">
    {ok ? (
      <CheckCircle2 className="mt-px size-4 shrink-0 text-bp-ok" />
    ) : (
      <XCircle className="mt-px size-4 shrink-0 text-bp-bad" />
    )}
    <div className="min-w-0">
      <span
        className={
          ok
            ? "text-bp-text"
            : "font-semibold text-bp-bad"
        }
      >
        {label}
      </span>
      {hint && (
        <span className="mt-0.5 block break-words text-xs text-bp-faint">{hint}</span>
      )}
    </div>
  </div>
);

const money = (v: number) => `${Math.round(v).toLocaleString("uz-UZ")} so'm`;

/**
 * Elchi umumiy holati — tayyorlik checklisti + jonli raqamlar.
 *
 * Checklist tashqi so'rov qiladi (ping + tarif), shu bois avtomatik
 * yangilanmaydi — operator "Yangilash" bilan o'zi so'raydi.
 */
export const ElchiDashboardTab = () => {
  const { useHealth } = useElchiAdmin();
  const { reconcileAll } = useElchiConfig();
  const { data, isLoading, refetch, isRefetching } = useHealth();

  const health = (data as { data?: unknown })?.data ?? data;
  const readiness = (health as { readiness?: ElchiReadiness })?.readiness;
  const stats = (health as { stats?: ElchiStats })?.stats;

  const handleReconcile = async () => {
    try {
      const r = (await reconcileAll.mutateAsync()) as {
        checked?: number;
        applied?: number;
        unchanged?: number;
        errors?: number;
      };
      message.success(
        `Tenglashtirildi: ${r?.checked ?? 0} tekshirildi, ${
          r?.applied ?? 0
        } yangilandi, ${r?.errors ?? 0} xato`,
      );
      refetch();
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(e.response?.data?.message ?? "Tenglashtirishda xatolik");
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spin size="large" />
      </div>
    );
  }

  if (!readiness || !stats) {
    return <Alert type="error" showIcon message="Holat ma'lumotini olishda xatolik" />;
  }

  const lastWebhook = stats.webhooks.last_received_at
    ? new Date(stats.webhooks.last_received_at).toLocaleString("uz-UZ")
    : "—";

  return (
    <div className="flex flex-col gap-3.5">
      <Alert
        type={readiness.ready ? "success" : "warning"}
        showIcon
        className="max-md:[&_.ant-alert-action]:!ms-0 max-md:[&_.ant-alert-action]:!w-full"
        message={
          readiness.ready
            ? "Elchi integratsiyasi to'liq sozlangan"
            : "Sozlash to'liq emas — quyidagi checklistni tugating"
        }
        description={
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Pill tone={stats.shipments.dispatched > 0 ? "green" : "neutral"}>
              Jo'natilgan: {stats.shipments.dispatched}
            </Pill>
            {stats.shipments.failed > 0 && (
              <Pill tone="red">Xato: {stats.shipments.failed}</Pill>
            )}
            {stats.shipments.mismatch > 0 && (
              <Pill tone="orange">
                Nomuvofiqlik: {stats.shipments.mismatch}
              </Pill>
            )}
          </div>
        }
        action={
          <div className="flex flex-wrap gap-2 max-md:w-full max-md:flex-col">
            <Tooltip title="Ochiq posilkalar holatini Elchi'dan tortib olib yangilaydi (yo'qolgan webhookni tutadi)">
              <Button
                className={ACTION_BTN}
                icon={<RefreshCcwDot className="w-4 h-4" />}
                loading={reconcileAll.isPending}
                onClick={handleReconcile}
              >
                Elchi bilan tenglashtirish
              </Button>
            </Tooltip>
            <Button
              className={ACTION_BTN}
              icon={<RefreshCw className="w-4 h-4" />}
              loading={isRefetching}
              onClick={() => refetch()}
            >
              Yangilash
            </Button>
          </div>
        }
      />

      <div className="grid gap-3.5 md:grid-cols-2">
        <Card
          className={PANEL}
          classNames={PANEL_TITLE}
          title={
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" /> Tayyorlik checklisti
            </span>
          }
        >
          {readiness.checks.map((c) => (
            <ChecklistItem
              key={c.key}
              ok={c.ok}
              label={CHECK_LABELS[c.key] ?? c.key}
              hint={c.detail}
            />
          ))}
        </Card>

        <Card
          className={PANEL}
          classNames={PANEL_TITLE}
          title={
            <span className="flex items-center gap-2">
              <Clock className="w-4 h-4" /> Kunlik holat
            </span>
          }
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Statistic
              className={STAT_TILE}
              title="Jami posilka"
              value={stats.shipments.total}
              prefix={<Truck className="w-4 h-4 inline" />}
            />
            <Statistic
              className={cx(STAT_TILE, VALUE.ok)}
              title="Elchi'ga yetgan"
              value={stats.shipments.dispatched}
            />
            <Statistic
              className={cx(STAT_TILE, stats.shipments.failed > 0 && VALUE.bad)}
              title="Yetmagan (xato)"
              value={stats.shipments.failed}
            />
            <Statistic
              className={cx(STAT_TILE, stats.shipments.mismatch > 0 && VALUE.warn)}
              title="Nomuvofiqlik"
              value={stats.shipments.mismatch}
              prefix={
                stats.shipments.mismatch > 0 ? (
                  <AlertTriangle className="w-4 h-4 inline" />
                ) : undefined
              }
            />
          </div>

          <div className="mt-3.5 flex flex-col gap-2.5 border-t border-bp-border pt-3.5 text-[13px]">
            <div className="flex justify-between gap-3">
              <span className="flex items-center gap-1 text-bp-muted">
                <Webhook className="w-3.5 h-3.5" /> Oxirgi webhook:
              </span>
              <span className="font-mono text-xs text-bp-text">{lastWebhook}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-bp-muted">Webhook: muvaffaqiyatli / xato:</span>
              <span className="tabular-nums">
                <b className="text-bp-ok">{stats.webhooks.success}</b>
                {" / "}
                <b
                  className={
                    stats.webhooks.failed > 0 ? "text-bp-bad" : undefined
                  }
                >
                  {stats.webhooks.failed}
                </b>
              </span>
            </div>
            {stats.webhooks.invalid_signature > 0 && (
              <div className="flex justify-between gap-3 text-bp-bad">
                <span className="flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Imzosi noto'g'ri:
                </span>
                <b>{stats.webhooks.invalid_signature}</b>
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card className={PANEL} classNames={PANEL_TITLE} title="Pul (butun vaqt)">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Statistic
            className={cx(STAT_TILE, MONEY)}
            title="Jo'natilgan COD"
            value={money(stats.money.cod_sent)}
          />
          <Statistic
            className={cx(STAT_TILE, MONEY)}
            title="Elchi yig'gan (net)"
            value={money(stats.money.cod_collected)}
          />
          <Statistic
            className={cx(STAT_TILE, MONEY)}
            title="Elchi to'lagan"
            value={money(stats.money.paid_by_elchi)}
          />
          <Statistic
            className={cx(STAT_TILE, MONEY, stats.money.debt > 0 ? VALUE.warn : VALUE.ok)}
            title="Elchi bizga qarz"
            value={money(stats.money.debt)}
          />
        </div>
        <p className="m-0 mt-3.5 text-xs leading-normal text-bp-muted">
          ⚠️ "Elchi yig'gan" — Elchi <b>o'z tarifini ayirgandan keyingi</b>{" "}
          summa. Ya'ni jo'natilgan COD bilan farqi kutilgan narsa; xato — bu farq
          kelishilgan tarifga <b>mos kelmasa</b>. Batafsil solishtiruv
          "Hisob-kitob" bo'limida.
        </p>
      </Card>
    </div>
  );
};

export default ElchiDashboardTab;
