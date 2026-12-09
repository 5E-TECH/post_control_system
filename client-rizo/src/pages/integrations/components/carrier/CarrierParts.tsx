import type { ReactNode } from "react";
import { Card, ConfigProvider, type CardProps, type ConfigProviderProps } from "antd";
import { CheckCircle2, Info, XCircle } from "../../../../shared/ui/icons";
import { Pill } from "../../../../shared/ui/bp";
import type { CarrierAccount } from "../../../../shared/api/hooks/useCarrierAccounts";
import { accountState, isCourierBlocked } from "./carrierLib";

/**
 * Carrier panelining kichik bo'laklari — bir nechta tabda takrorlanadi.
 */

/*
 * ─── «Okean»: antd panel ichida ───────────────────────────────────────
 * Carrier, Elchi va Marketplace panellari antd kartalari, ogohlantirish
 * va oynalari bilan quriladi. Dizayn (Sozlamalar → Integratsiyalar →
 * Marketplace) bo'yicha panel ichidagi karta — «ichki blok»: chegara
 * bp-border, burchak 10, sarlavha 48 px / 15 px qalin + chiziq, tana 16
 * (telefonda 14); ogohlantirish — chegarasiz yumshoq fon, izohli bo'lsa
 * sarlavhasi qalin va rangli; statistika — 12 / 22 px qalin; jadval
 * sarlavhasi KATTA HARF 12 px; oyna — sarlavha va tugmalar chiziq bilan
 * ajraladi, telefonda tugmalar teng kenglikda 48 px. Ranglar CSS
 * o'zgaruvchilaridan (brand.css) — tungi rejimda o'zi almashadi. Faqat
 * ko'rinish: DOM, matn va xatti-harakat o'zgarmaydi.
 */
const OKEAN_THEME: ConfigProviderProps["theme"] = {
  components: {
    Card: {
      borderRadiusLG: 10,
      headerHeight: 48,
      headerPadding: 16,
      headerFontSize: 15,
      bodyPadding: 16,
    },
    Alert: {
      borderRadiusLG: 10,
      defaultPadding: "10px 14px",
      withDescriptionPadding: "12px 14px",
      withDescriptionIconSize: 18,
      fontSizeLG: 14,
      colorInfo: "var(--bp-info)",
      colorInfoBg: "var(--bp-info-soft)",
      colorInfoBorder: "var(--bp-info-soft)",
      colorSuccess: "var(--bp-ok)",
      colorSuccessBg: "var(--bp-ok-soft)",
      colorSuccessBorder: "var(--bp-ok-soft)",
      colorWarning: "var(--bp-warn)",
      colorWarningBg: "var(--bp-warn-soft)",
      colorWarningBorder: "var(--bp-warn-soft)",
      colorError: "var(--bp-bad)",
      colorErrorBg: "var(--bp-bad-soft)",
      colorErrorBorder: "var(--bp-bad-soft)",
    },
    Statistic: { titleFontSize: 12, contentFontSize: 22 },
    Table: { headerBorderRadius: 10 },
  },
};

const OKEAN_CARD: ConfigProviderProps["card"] = {
  classNames: {
    // Tor ekranda sarlavha qisqartirilib qolmaydi — `extra` keyingi qatorga.
    header:
      "!py-2 [&>.ant-card-head-wrapper]:flex-wrap [&>.ant-card-head-wrapper]:gap-x-4 [&>.ant-card-head-wrapper]:gap-y-2",
    title: "!flex-[1_1_auto] !whitespace-normal !font-bold !text-bp-text",
    extra: "!ms-auto",
    body: "max-md:!p-3.5",
  },
};

const OKEAN_ALERT: ConfigProviderProps["alert"] = {
  className: [
    // Tor ekranda amal tugmasi matn ostiga, o'ng chetga tushadi.
    "flex-wrap gap-y-2 [&_.ant-alert-content]:!basis-40 [&_.ant-alert-action]:!ms-auto",
    "[&_.ant-alert-description]:!text-[13px] [&_.ant-alert-description]:!leading-normal",
    "[&.ant-alert-with-description_.ant-alert-icon]:!mt-0.5 [&.ant-alert-with-description_.ant-alert-icon]:!me-2.5",
    "[&.ant-alert-with-description_.ant-alert-message]:!mb-1 [&.ant-alert-with-description_.ant-alert-message]:!font-bold",
    "[&.ant-alert-info.ant-alert-with-description_.ant-alert-message]:!text-bp-info",
    "[&.ant-alert-success.ant-alert-with-description_.ant-alert-message]:!text-bp-ok",
    "[&.ant-alert-warning.ant-alert-with-description_.ant-alert-message]:!text-bp-warn",
    "[&.ant-alert-error.ant-alert-with-description_.ant-alert-message]:!text-bp-bad",
  ].join(" "),
};

const OKEAN_STATISTIC: ConfigProviderProps["statistic"] = {
  className:
    "[&_.ant-statistic-title]:!text-bp-muted [&_.ant-statistic-content]:!font-bold [&_.ant-statistic-content]:!tracking-[-0.02em] [&_.ant-statistic-content]:tabular-nums",
};

/**
 * Jadval: sarlavha 12 / 600, KATTA HARF (dizayn tizimi → «Jadval»).
 * `index.css` ≤ 900 px da jadvalni kartochkaga aylantiradi (`data-cell`
 * yorliq bo'ladi). Telefonda (< 768) shunday qoladi — keng jadval
 * (`scroll.x`) ekrandan chiqmasin deb kengligi 100%; planshetda
 * (768–900) esa oddiy jadval qaytariladi.
 */
const OKEAN_TABLE: ConfigProviderProps["table"] = {
  className: [
    "[&_.ant-table-thead>tr>th]:!text-xs [&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-thead>tr>th]:!uppercase [&_.ant-table-thead>tr>th]:!tracking-[0.02em]",
    "max-md:[&_table]:!w-full max-md:[&_table]:!min-w-0",
    "md:[&_th]:!table-cell md:[&_td]:!table-cell md:[&_td]:!text-bp-text md:[&_td]:before:!content-none",
  ].join(" "),
};

const OKEAN_MODAL: ConfigProviderProps["modal"] = {
  classNames: {
    header: "!mb-0 !border-b !border-bp-border !pb-4",
    footer:
      "!mt-5 !border-t !border-bp-border !pt-4 [&_.ant-btn]:!h-10 [&_.ant-btn]:!px-4 [&_.ant-btn]:!font-semibold max-md:!flex max-md:gap-2.5 max-md:[&_.ant-btn]:!ms-0 max-md:[&_.ant-btn]:!h-12 max-md:[&_.ant-btn]:flex-1",
  },
};

/**
 * Panel ildizini o'raydi (Carrier, Elchi, Marketplace) — ichidagi antd
 * komponentlari «Okean» ko'rinishini oladi. Faqat mavzu: DOM qo'shmaydi.
 */
export const OkeanAntd = ({ children }: { children: ReactNode }) => (
  <ConfigProvider
    theme={OKEAN_THEME}
    card={OKEAN_CARD}
    alert={OKEAN_ALERT}
    statistic={OKEAN_STATISTIC}
    table={OKEAN_TABLE}
    modal={OKEAN_MODAL}
  >
    {children}
  </ConfigProvider>
);

/**
 * antd `Card`, sarlavhasi tor ekranda qatorlanadigan: telefon kengligida
 * sarlavha qisqartirilib («Bog'langan ku…») qolmaydi — `extra` (tugma)
 * keyingi qatorga tushadi. Kenglikda ko'rinish oddiy Card bilan bir xil.
 */
const CARD_HEAD_WRAP =
  "[&_.ant-card-head]:!py-2 [&_.ant-card-head-wrapper]:flex-wrap [&_.ant-card-head-wrapper]:gap-x-4 [&_.ant-card-head-wrapper]:gap-y-2 [&_.ant-card-head-title]:!flex-[1_1_auto] [&_.ant-card-head-title]:!whitespace-normal [&_.ant-card-extra]:!ms-auto";

export const CarrierCard = ({ className, ...props }: CardProps) => (
  <Card {...props} className={className ? `${CARD_HEAD_WRAP} ${className}` : CARD_HEAD_WRAP} />
);

/** Inline kod: yo'l, sarlavha, niqoblangan kalit. */
export const Code = ({ children }: { children: ReactNode }) => (
  <code className="whitespace-nowrap rounded-md bg-bp-sub px-1.5 py-px font-mono text-xs text-bp-text">
    {children}
  </code>
);

/** Karta sarlavhasi: ikonka + matn (+ ixtiyoriy yorliq) — boshqa tablar naqshi. */
export const CardTitle = ({
  icon,
  children,
  extra,
}: {
  icon: ReactNode;
  children: ReactNode;
  extra?: ReactNode;
}) => (
  <span className="flex flex-wrap items-center gap-2">
    {icon}
    <span>{children}</span>
    {extra}
  </span>
);

/** Raqamlangan qadamlar (ulanish tartibi, dasturchiga yuboriladiganlar). */
export const StepList = ({ items }: { items: ReactNode[] }) => (
  <ol className="flex flex-col gap-3">
    {items.map((item, i) => (
      <li
        key={i}
        className="flex gap-3 text-sm leading-[22px] text-bp-text"
      >
        <span
          aria-hidden="true"
          className="mt-[-1px] flex size-6 shrink-0 items-center justify-center rounded-full bg-bp-brand-soft text-xs font-bold tabular-nums text-bp-brand-ink"
        >
          {i + 1}
        </span>
        <span>{item}</span>
      </li>
    ))}
  </ol>
);

/** Tasdiq oynalaridagi ro'yxat. */
export const Bullets = ({ items }: { items: ReactNode[] }) => (
  <ul className="list-disc space-y-1 pl-5 marker:text-bp-faint">
    {items.map((item, i) => (
      <li key={i}>{item}</li>
    ))}
  </ul>
);

/** Kichik izoh: ikonka + matn (`text-xs text-bp-muted`). */
export const Note = ({ children }: { children: ReactNode }) => (
  <p className="m-0 flex items-start gap-1.5 text-xs leading-normal text-bp-muted">
    <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    <span>{children}</span>
  </p>
);

/** Ro'yxat va sozlamalardagi holat belgisi. */
export const StatusTag = ({ account }: { account: CarrierAccount }) => {
  const state = accountState(account);
  if (state === "stopped") return <Pill tone="neutral">To'xtatilgan</Pill>;
  if (state === "courier_blocked") return <Pill tone="orange">Kuryer bloklangan</Pill>;
  return <Pill tone="green">Faol</Pill>;
};

/** Tayyorlik qatori — Marketplace checklisti naqshi. */
export const CheckRow = ({ ok, label }: { ok: boolean; label: ReactNode }) => (
  <div className="flex items-start gap-2 text-[13px] leading-snug">
    {ok ? (
      <CheckCircle2 className="mt-px size-4 shrink-0 text-bp-ok" aria-hidden="true" />
    ) : (
      <XCircle className="mt-px size-4 shrink-0 text-bp-bad" aria-hidden="true" />
    )}
    <span className={ok ? "text-bp-text" : "font-semibold text-bp-text"}>
      {label}
    </span>
  </div>
);

/**
 * Bog'langan kuryer: yorliq + qalin ism + kulrang telefon — Elchi
 * sozlamalaridagi vakil-kuryer qatori naqshi.
 */
export const CourierRow = ({ account }: { account: CarrierAccount }) =>
  account.courier ? (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      <Pill tone="violet">CARRIER API</Pill>
      <span className="font-semibold text-bp-text">{account.courier.name}</span>
      <span className="tabular-nums text-bp-muted">
        {account.courier.phone_number || "telefon yo'q"}
      </span>
      {isCourierBlocked(account) && <Pill tone="red">bloklangan</Pill>}
    </div>
  ) : (
    <span className="text-bp-muted">
      Kuryer ma'lumoti topilmadi
    </span>
  );
