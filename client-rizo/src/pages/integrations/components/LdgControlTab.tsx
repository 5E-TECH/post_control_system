import { Switch, Button, message, Tooltip, Modal } from "antd";
import {
  Webhook,
  RefreshCw,
  RotateCcw,
  PlayCircle,
  CircleStop,
  Loader2,
  Info,
  Activity,
  PlugZap,
} from "../../../shared/ui/icons";
import { useLdgAdmin } from "../../../shared/api/hooks/useLdgAdmin";
import { Pill, cx } from "../../../shared/ui/bp";

/** «Okean»: jarayon qatori — ichki blok (cardIn + inBorder, r 10). */
const ROW =
  "flex items-center gap-4 rounded-bp-in border p-4 max-md:flex-wrap max-md:gap-3 max-md:p-3.5";
/** Ikonka uchun kvadrat (ichida rangli ikonka). */
const ICON_BOX =
  "flex size-10 shrink-0 items-center justify-center rounded-bp-in bg-bp-card [&_svg]:size-5";

type FlagKey = "webhook_enabled" | "reconcile_enabled" | "auto_retry_enabled";

export const LdgControlTab = () => {
  const { getAutomations, setAutomation, getBulkStatus, startBulk, stopBulk } =
    useLdgAdmin();
  const { data: auto, isLoading } = getAutomations(true);
  const { data: bulk } = getBulkStatus(true, true);

  const toggle = async (key: FlagKey, value: boolean) => {
    try {
      const r = await setAutomation.mutateAsync({ key, value });
      message.success(r.message);
    } catch {
      message.error("O'zgartirishda xatolik");
    }
  };

  // Master kalit — LDG integratsiyasini butunlay yoqish/uzish.
  const setMaster = async (value: boolean) => {
    try {
      const r = await setAutomation.mutateAsync({ key: "is_active", value });
      message.success(r.message);
    } catch {
      message.error("O'zgartirishda xatolik");
    }
  };

  const handleMasterToggle = (value: boolean) => {
    if (value) {
      setMaster(true);
      return;
    }
    // O'chirish — sezilarli amal, tasdiq so'raymiz.
    Modal.confirm({
      title: "LDG integratsiyasini o'chirasizmi?",
      content:
        "O'chirilsa: yangi buyurtmalar LDG'ga jo'natilmaydi va LDG'dan kelgan status o'zgarishlari qo'llanmaydi (reconcile/auto-retry ham to'xtaydi). Xohlagan vaqt qayta yoqishingiz mumkin.",
      okText: "Ha, o'chirish",
      okButtonProps: { danger: true },
      cancelText: "Bekor qilish",
      onOk: () => setMaster(false),
    });
  };

  const handleStart = async () => {
    try {
      const r = await startBulk.mutateAsync();
      window.dispatchEvent(new Event("ldg-bulk-open"));
      r.started ? message.success(r.message) : message.info(r.message);
    } catch {
      message.error("Boshlashda xatolik");
    }
  };

  const handleStop = async () => {
    try {
      const r = await stopBulk.mutateAsync();
      message.warning(r.message);
    } catch {
      message.error("To'xtatishda xatolik");
    }
  };

  const StatusBadge = ({ on }: { on: boolean }) =>
    on ? (
      <Pill tone="green">Aktiv</Pill>
    ) : (
      <Pill tone="neutral">O'chirilgan</Pill>
    );

  const processes: {
    key: FlagKey;
    icon: React.ReactNode;
    title: string;
    desc: string;
    value: boolean;
  }[] = [
    {
      key: "webhook_enabled",
      icon: <Webhook className="text-bp-brand-ink" />,
      title: "Webhook qabul qilish",
      desc: "LDG'dan kelgan status o'zgarishlarini qabul qilib, buyurtmalarga qo'llaydi.",
      value: auto?.webhook_enabled ?? true,
    },
    {
      key: "reconcile_enabled",
      icon: <RefreshCw className="text-blue-600 dark:text-blue-300" />,
      title: "Reconcile (har 5 daqiqa)",
      desc: "Faol jo'natmalarni LDG bilan tenglashtiradi (webhook o'tkazib yuborilgan holatlar uchun zaxira).",
      value: auto?.reconcile_enabled ?? true,
    },
    {
      key: "auto_retry_enabled",
      icon: <RotateCcw className="text-bp-warn" />,
      title: "Auto-retry (har 2 daqiqa)",
      desc: "Yuborilmagan (faol) buyurtmalarni avtomatik qayta jo'natadi.",
      value: auto?.auto_retry_enabled ?? true,
    },
  ];

  const bulkRunning = !!bulk?.running;
  const bulkPct =
    bulk && bulk.total > 0 ? Math.round((bulk.done / bulk.total) * 100) : 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Umumiy holat */}
      <div className="flex flex-wrap items-center gap-2">
        <Activity className="size-5 text-bp-brand" />
        <span className="text-[15px] font-bold text-bp-text">
          Fon jarayonlari boshqaruvi
        </span>
        {isLoading && <Loader2 className="size-4 animate-spin text-bp-faint" />}
      </div>

      {/* MASTER kalit — integratsiyani butunlay yoqish/uzish */}
      <div
        className={cx(
          "flex items-center gap-4 rounded-bp-in border-2 p-4 max-md:gap-3 max-md:p-3.5",
          auto?.is_active
            ? "border-bp-ok/40 bg-bp-ok-soft"
            : "border-bp-danger-line bg-bp-bad-soft",
        )}
      >
        <div className={ICON_BOX}>
          <PlugZap
            className={cx(
              "size-6!",
              auto?.is_active ? "text-bp-ok" : "text-bp-danger",
            )}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-bp-text">
              LDG integratsiyasi
            </span>
            <Pill tone={auto?.is_active ? "green" : "red"}>
              {auto?.is_active ? "Faol" : "O'chiq"}
            </Pill>
          </div>
          <p className="m-0 mt-1 text-[13px] leading-normal text-bp-muted">
            O'chirilsa buyurtmalar LDG'ga <b>jo'natilmaydi</b> va LDG'dan kelgan
            status o'zgarishlari <b>qo'llanmaydi</b>. LDG vakil-kuryerni bloklash
            ham jo'natishni to'xtatadi.
          </p>
        </div>
        <Switch
          checked={!!auto?.is_active}
          loading={setAutomation.isPending}
          onChange={handleMasterToggle}
        />
      </div>

      {/* Fon jarayonlari (toggle) */}
      <div className="flex flex-col gap-3">
        {processes.map((p) => (
          <div
            key={p.key}
            className={cx(ROW, "border-bp-border bg-bp-card-2")}
          >
            <div className={ICON_BOX}>{p.icon}</div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-bp-text">
                  {p.title}
                </span>
                <StatusBadge on={p.value} />
              </div>
              <p className="m-0 mt-1 text-[13px] leading-normal text-bp-muted">
                {p.desc}
              </p>
            </div>
            <Switch
              checked={p.value}
              loading={setAutomation.isPending}
              onChange={(v) => toggle(p.key, v)}
            />
          </div>
        ))}

        {/* Ommaviy jo'natish (bulk) — alohida boshqaruv */}
        <div className={cx(ROW, "border-bp-focus/30 bg-bp-brand-soft")}>
          <div className={cx(ICON_BOX, "text-bp-brand-ink")}>
            {bulkRunning ? (
              <Loader2 className="animate-spin" />
            ) : (
              <PlayCircle />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-bp-text">
                Ommaviy qayta jo'natish
              </span>
              {bulkRunning ? (
                <Pill tone="blue" className="bp-num">
                  {bulk?.done}/{bulk?.total} ({bulkPct}%)
                </Pill>
              ) : (
                <Pill tone="neutral">Bo'sh</Pill>
              )}
            </div>
            <p className="m-0 mt-1 text-[13px] leading-normal text-bp-muted">
              Barcha yuborilmagan faol buyurtmalarni LDG'ga jo'natadi. Server
              tomonida ishlaydi — sahifa yopilsa ham davom etadi.
              {auto ? ` Hozir kutilayotgan: ${auto.pending_active} ta.` : ""}
            </p>
          </div>
          {bulkRunning ? (
            <Button
              danger
              icon={<CircleStop className="w-4 h-4" />}
              loading={stopBulk.isPending}
              onClick={handleStop}
              className="max-md:h-11! max-md:w-full"
            >
              To'xtatish
            </Button>
          ) : (
            <Button
              type="primary"
              icon={<RotateCcw className="w-4 h-4" />}
              loading={startBulk.isPending}
              onClick={handleStart}
              className="max-md:h-11! max-md:w-full"
            >
              Boshlash
            </Button>
          )}
        </div>
      </div>

      {/* Webhook obunalari — ma'lumot */}
      <div className="flex items-start gap-3 rounded-bp-in bg-bp-info-soft px-4 py-3.5 shadow-[inset_3px_0_0_var(--bp-info)]">
        <Info className="mt-0.5 size-[18px] shrink-0 text-bp-info" />
        <div className="text-[13px] leading-normal text-bp-text">
          <p className="m-0 mb-1 text-sm font-bold text-bp-info">
            Webhook obunalari
          </p>
          <p className="m-0">
            LDG webhook endpointi (obuna) <b>LDG platformasi</b> tomonida
            ro'yxatdan o'tkaziladi. Bu yerdan kelgan webhook'larni{" "}
            <b>"Webhook loglar"</b> tabida ko'rishingiz, eski/keraksizlarni
            o'chirishingiz va failed bo'lganlarini qayta ishlashingiz mumkin.
            Yuqoridagi <Tooltip title="Webhook qabul qilish">switch</Tooltip>{" "}
            orqali webhook qabulини butunlay to'xtatib turishingiz ham mumkin.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LdgControlTab;
