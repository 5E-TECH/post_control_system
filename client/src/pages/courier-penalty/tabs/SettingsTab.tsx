import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Switch } from "antd";
import { AlertTriangle, Power, Search, ShieldOff } from "../../../shared/ui/icons";
import { useCourierPenaltyAdmin } from "../../../shared/api/hooks/useCourierPenalty";
import { useApiNotification } from "../../../shared/hooks/useApiNotification";
import { formatDate, formatDateTime } from "../lib/penaltyFormat";
import { TabError, TabLoading } from "../components/TabState";
import { FIELD, cx } from "../../../shared/ui/bp";

/**
 * MODULNI BOSHQARISH — yoqish/o'chirish va kuryer istisnolari.
 *
 * ⚠️ YOQISH — PULGA TEGADIGAN AMAL, shuning uchun tasdiqlash oynasi
 * MAJBURIY va unda aynan nima bo'lishi yozilgan. Oddiy o'tkagich
 * bo'lsa, tasodifan bosilgan tugma o'nlab kuryerdan pul yecha boshlardi.
 *
 * ⚠️ O'CHIRISH ESKI YOZUVLARNI QAYTARMAYDI — bu ham oynada aytiladi.
 * Undirilgan shtrafni qaytarish kerak bo'lsa, har biri alohida, sabab
 * bilan bekor qilinadi (Daftar tabi). Ommaviy jim qaytarish dalilsiz
 * pul harakati bo'lardi.
 */
const SettingsTab = () => {
  const { t } = useTranslation("penalty");
  const { handleSuccess, handleApiError } = useApiNotification();
  const [search, setSearch] = useState("");

  const { getConfig, getCouriers, setActive, setExempt } =
    useCourierPenaltyAdmin();
  const { data: config, isLoading, isError, refetch } = getConfig();
  const { data: couriers } = getCouriers();

  const toggle = (next: boolean) => {
    Modal.confirm({
      title: next ? t("settings.onTitle") : t("settings.offTitle"),
      content: (
        <div className="flex flex-col gap-3 text-sm leading-relaxed text-bp-text">
          <p className="m-0">{next ? t("settings.onBody") : t("settings.offBody")}</p>
          <p className="m-0 rounded-bp-in bg-bp-warn-soft px-3.5 py-3 text-[13px] font-medium leading-normal text-bp-warn">
            {next ? t("settings.onAnchor") : t("settings.offKeep")}
          </p>
        </div>
      ),
      okText: next ? t("settings.turnOn") : t("settings.turnOff"),
      okButtonProps: { danger: next },
      onOk: () =>
        setActive
          .mutateAsync(next)
          .then(() =>
            handleSuccess(next ? t("settings.turnedOn") : t("settings.turnedOff")),
          )
          .catch((e: unknown) => handleApiError(e, t("settings.failed"))),
    });
  };

  const filtered = (couriers ?? []).filter((c) =>
    `${c.name ?? ""} ${c.phone_number ?? ""}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  if (isError) return <TabError onRetry={() => refetch()} />;
  if (isLoading) return <TabLoading />;

  const active = !!config?.is_active;

  return (
    <div className="space-y-4">
      {/* ── Modul kaliti ── */}
      <div
        className={`flex flex-col gap-3.5 rounded-bp-card border p-4 ${
          active
            ? "border-bp-danger-line bg-bp-bad-soft"
            : "border-bp-border bg-bp-card shadow-bp-card"
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex size-9 shrink-0 items-center justify-center rounded-bp-seg ${
                active ? "bg-bp-card" : "bg-bp-sub"
              }`}
            >
              <Power
                className={`size-4 ${
                  active
                    ? "text-bp-bad"
                    : "text-bp-muted"
                }`}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="text-[15px] font-bold text-bp-text">
                {active ? t("settings.stateOn") : t("settings.stateOff")}
              </div>
              <div className="text-[13px] text-bp-muted">
                {active ? t("settings.stateOnHint") : t("settings.stateOffHint")}
              </div>
            </div>
          </div>

          <Switch
            checked={active}
            loading={setActive.isPending}
            onChange={toggle}
          />
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-[13px] text-bp-muted">
          <div>
            {t("settings.shadowSince")}:{" "}
            <b className="text-bp-text tabular-nums">
              {config?.shadow_since
                ? formatDate(config.shadow_since)
                : "—"}
            </b>
          </div>
          <div>
            {/*
              ⚠️ Grandfathering langari. Modul faqat shu paytdan KEYIN
              JO'NATILGAN buyurtmalarga tegadi — admin buni ko'rib tursin,
              aks holda «nega bu buyurtmaga shtraf yo'q» savoli chiqadi.
            */}
            {t("settings.activatedAt")}:{" "}
            <b className="text-bp-text tabular-nums">
              {config?.activated_at
                ? formatDateTime(config.activated_at)
                : "—"}
            </b>
          </div>
        </div>

        {/*
          ⚠️ LANGAR OQIBATI OCHIQ YOZILADI. Ilgari bu yerda ikkita sana
          turardi-yu, ular NIMANI anglatishi hech qayerda aytilmasdi.
          Natijada modul yoqilgach ekran bo'sh ko'rinib, «ishlamayapti»
          degan xulosa chiqarilardi — aslida langardan oldin jo'natilgan
          buyurtmalar ataylab chetda qolgan edi. Ikkinchi jumla ham shu
          qadar muhim: YOQISH tugmasi langarni BUGUNGA suradi, ya'ni
          yoqilgan zahoti hisob noldan boshlanadi.
        */}
        <div className="flex flex-col gap-1.5 rounded-bp-in border border-bp-border bg-bp-strip px-3.5 py-3">
          <div className="text-[13px] font-bold text-bp-text">
            {t("status.anchor")}:{" "}
            <span className="tabular-nums">
              {formatDate(config?.activated_at ?? config?.shadow_since ?? null)}
            </span>
          </div>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-[18px] text-[13px] leading-normal text-bp-muted">
            <li>{t("settings.anchorMeaning")}</li>
            <li>{t("settings.anchorOnEnable")}</li>
          </ul>
        </div>

        {active && (
          <div className="flex items-start gap-2 rounded-bp-in border border-bp-danger-line bg-bp-card px-3.5 py-2.5 text-[13px] leading-normal text-bp-bad">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {t("settings.liveWarning")}
          </div>
        )}
      </div>

      {/* ── Kuryer istisnolari ── */}
      <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5">
          <div className="flex items-center gap-2">
            <ShieldOff className="size-[18px] text-bp-muted" />
            <span className="text-[15px] font-bold text-bp-text">
              {t("settings.exemptions")}
            </span>
          </div>
          <div className="relative w-full md:w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("settings.searchCourier")}
              className={cx(FIELD, "w-full pl-10 max-md:h-12 max-md:text-base")}
            />
          </div>
        </div>

        <div className="px-3.5 pb-3 text-[13px] leading-normal text-bp-muted">
          {t("settings.exemptHint")}
        </div>

        <div className="max-h-[420px] divide-y divide-bp-border overflow-y-auto border-t border-bp-border">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="flex min-h-[52px] items-center justify-between gap-3 px-3.5 py-1.5"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="truncate text-sm font-semibold text-bp-text">
                  {c.name || "—"}
                </div>
                <div className="font-mono text-xs text-bp-muted">
                  {c.phone_number}
                </div>
              </div>
              <Switch
                checked={c.penalty_exempt}
                onChange={(v) =>
                  setExempt
                    .mutateAsync({ id: c.id, exempt: v })
                    .then(() => handleSuccess(t("settings.exemptSaved")))
                    .catch((e: unknown) =>
                      handleApiError(e, t("settings.failed")),
                    )
                }
              />
            </div>
          ))}
          {!filtered.length && (
            <div className="px-4 py-6 text-center text-sm text-bp-faint">
              {t("settings.noCouriers")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default memo(SettingsTab);
