import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import dayjs from "dayjs";
import {
  CheckCircle,
  Flame,
  HandCoins,
  Info,
  Package,
  Store,
  TrendingDown,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react";
import { formatSum } from "../../shared/lib/deadlineTone";
import {
  useDashboardHot,
  type AdminHot,
  type CourierHot,
  type HotBalance as HotData,
  type MarketHot,
} from "../../shared/api/hooks/useDashboardHot";

const cx = (...c: Array<string | false | null | undefined>) =>
  c.filter(Boolean).join(" ");

/** «Hot balans» ko'rinadigan rollar — server ham faqat shularga ochiq. */
const HOT_ROLES = ["superadmin", "admin", "market", "courier"];

interface Cell {
  label: string;
  value: number;
  note: string;
  icon: ReactNode;
  /** Asosiy raqam — fon biroz yorqinroq. */
  strong?: boolean;
}

const ICON = "size-3.5 shrink-0";

const HeroCell = ({
  cell,
  unit,
  className,
}: {
  cell: Cell;
  unit: string;
  className?: string;
}) => (
  <div
    className={cx(
      "flex min-w-0 flex-col gap-1.5 rounded-xl px-3.5 py-3",
      cell.strong ? "bg-white/20" : "bg-white/[0.08]",
      className,
    )}
  >
    <span className="flex items-center gap-1.5 text-xs text-white/90">
      {cell.icon}
      <span className="truncate">{cell.label}</span>
    </span>
    <b className="truncate text-xl font-bold tracking-[-0.02em] tabular-nums sm:text-2xl">
      {formatSum(cell.value)}{" "}
      <span className="text-xs font-medium text-white/85">{unit}</span>
    </b>
    <span className="truncate text-xs text-white/90">{cell.note}</span>
  </div>
);

const HeroShell = ({
  note,
  badge,
  children,
}: {
  note: string;
  badge: string;
  children: ReactNode;
}) => {
  const { t } = useTranslation("dashboard");
  return (
    <section
      aria-labelledby="hot-balance-title"
      className="bg-gradient-to-br from-purple-500 to-indigo-600 flex flex-col gap-4 rounded-2xl px-4 py-4 text-white shadow-lg sm:gap-[18px] sm:px-6 sm:py-[22px]"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-[42px] shrink-0 items-center justify-center rounded-xl bg-white/15">
          <Flame className="size-[22px]" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <h2
            id="hot-balance-title"
            className="m-0 text-[19px] font-bold tracking-[-0.02em] text-white"
          >
            {t("hot.title")}
          </h2>
          <span className="text-[13px] text-white/90">{note}</span>
        </span>
        <span className="flex h-7 items-center gap-1.5 rounded-full bg-white/15 px-3 text-xs sm:ml-auto">
          <Info className={ICON} />
          {badge}
        </span>
      </div>
      {children}
    </section>
  );
};

/**
 * Ustunlar aniq: `auto-fit` da admin'ning 5-katagi tor ekranda yolg'iz
 * qolib, yonida bo'sh joy turardi. 2–3 ustunda u (asosiy raqam) qolgan
 * joyni to'ldiradi; 5 tasi bir qatorga faqat juda keng ekranda sig'adi.
 */
const GRID = "grid grid-cols-1 gap-2.5 sm:grid-cols-2";
const ADMIN_GRID = cx(GRID, "lg:grid-cols-3 2xl:grid-cols-5");
const MARKET_GRID = cx(GRID, "xl:grid-cols-4");

const Skeleton = () => (
  <section
    aria-busy="true"
    className="bg-gradient-to-br from-purple-500 to-indigo-600 flex flex-col gap-4 rounded-2xl px-4 py-4 shadow-lg sm:px-6 sm:py-[22px]"
  >
    <div className="h-[42px] w-56 animate-pulse rounded-xl bg-white/15" />
    <div className={GRID}>
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="h-[88px] animate-pulse rounded-xl bg-white/10"
        />
      ))}
    </div>
  </section>
);

const useAt = (updatedAt: number) => {
  const { t } = useTranslation("dashboard");
  return t("hot.asOf", { time: dayjs(updatedAt).format("HH:mm") });
};

const AdminView = ({ d, at }: { d: AdminHot; at: string }) => {
  const { t } = useTranslation("dashboard");
  const pct = d.marginChangePct;
  const trend =
    pct == null
      ? t("hot.yesterday", { sum: formatSum(d.marginYesterday) })
      : t(pct >= 0 ? "hot.upFromYesterday" : "hot.downFromYesterday", {
          pct: Math.abs(pct).toLocaleString("ru-RU"),
        });
  const cells: Cell[] = [
    {
      label: t("hot.inCirculation"),
      value: d.inCirculation.amount,
      note: t("hot.ordersOnRoad", { n: d.inCirculation.count }),
      icon: <Truck className={ICON} />,
    },
    {
      label: t("hot.soldToday"),
      value: d.soldToday.amount,
      note: t("hot.ordersSold", { n: d.soldToday.count }),
      icon: <CheckCircle className={ICON} />,
    },
    {
      label: t("hot.payableToMarkets"),
      value: d.payableToMarkets.amount,
      note: t("hot.toMarkets", { n: d.payableToMarkets.count }),
      icon: <Store className={ICON} />,
    },
    {
      label: t("hot.cashAtCouriers"),
      value: d.cashAtCouriers.amount,
      note: t("hot.couriersMustHand", { n: d.cashAtCouriers.count }),
      icon: <Wallet className={ICON} />,
    },
    {
      label: t("hot.marginToday"),
      value: d.marginToday,
      note: trend,
      icon:
        pct != null && pct < 0 ? (
          <TrendingDown className={ICON} />
        ) : (
          <TrendingUp className={ICON} />
        ),
      strong: true,
    },
  ];
  return (
    <HeroShell note={t("hot.adminNote")} badge={at}>
      <div className={ADMIN_GRID}>
        {cells.map((c) => (
          <HeroCell
            key={c.label}
            cell={c}
            unit="UZS"
            className={c.strong ? "sm:col-span-2 2xl:col-span-1" : undefined}
          />
        ))}
      </div>
    </HeroShell>
  );
};

const MarketView = ({ d, at }: { d: MarketHot; at: string }) => {
  const { t } = useTranslation("dashboard");
  const cells: Cell[] = [
    {
      label: t("hot.handedToday"),
      value: d.handedToday.amount,
      note: t("hot.ordersNotSold", { n: d.handedToday.count }),
      icon: <Package className={ICON} />,
    },
    {
      label: t("hot.inTransit"),
      value: d.inTransit.amount,
      note: t("hot.ordersWaiting", { n: d.inTransit.count }),
      icon: <Truck className={ICON} />,
    },
    {
      label: t("hot.soldToday"),
      value: d.soldToday.amount,
      note: t("hot.ordersSoldByCouriers", { n: d.soldToday.count }),
      icon: <CheckCircle className={ICON} />,
    },
    {
      label: t("hot.available"),
      value: d.available,
      note:
        d.debt > 0
          ? t("hot.debt", { sum: formatSum(d.debt) })
          : t("hot.cashboxBalance"),
      icon: <HandCoins className={ICON} />,
      strong: true,
    },
  ];
  return (
    <HeroShell
      note={t("hot.marketNote")}
      badge={`${t("hot.withoutDelivery")} · ${at}`}
    >
      <div className={MARKET_GRID}>
        {cells.map((c) => (
          <HeroCell key={c.label} cell={c} unit="UZS" />
        ))}
      </div>
    </HeroShell>
  );
};

const CourierView = ({ d, at }: { d: CourierHot; at: string }) => {
  const { t } = useTranslation("dashboard");
  const cells = [
    {
      label: t("hot.soldByMe"),
      value: d.soldToday.amount,
      note: t("hot.ordersCount", { n: d.soldToday.count }),
    },
    { label: t("hot.earnedToday"), value: d.earnedToday, note: t("hot.today") },
    {
      label: t("hot.inHand"),
      value: d.inHand.amount,
      note: t("hot.ordersCount", { n: d.inHand.count }),
    },
  ];
  return (
    <section
      aria-labelledby="hot-balance-title"
      className="bg-gradient-to-br from-purple-500 to-indigo-600 flex flex-col gap-3.5 rounded-2xl p-[18px] text-white shadow-lg"
    >
      <span className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
          <Flame className="size-[18px]" />
        </span>
        <h2
          id="hot-balance-title"
          className="m-0 text-base font-bold text-white"
        >
          {t("hot.title")}
        </h2>
        <span className="ml-auto text-xs text-white/90">{at}</span>
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-xs text-white/90">{t("hot.cashOnHand")}</span>
        <b className="text-[32px] leading-tight font-bold tracking-[-0.02em] tabular-nums">
          {formatSum(d.cashOnHand)}{" "}
          <span className="text-sm font-medium text-white/90">UZS</span>
        </b>
      </span>
      <div className="flex flex-wrap gap-2">
        {cells.map((c) => (
          <div
            key={c.label}
            className="flex min-w-0 flex-[1_1_110px] flex-col gap-0.5 rounded-xl bg-white/10 px-3 py-2.5"
          >
            <span className="truncate text-xs text-white/90">{c.label}</span>
            <b className="truncate text-base tabular-nums">
              {formatSum(c.value)}
            </b>
            <span className="truncate text-xs text-white/85">{c.note}</span>
          </div>
        ))}
      </div>
    </section>
  );
};

/**
 * HOT BALANS — Dashboard boshidagi qahramon karta.
 *
 * Ega talabi (2026-12-06): market, kuryer va admin sahifa ochishi bilan
 * «hozir qancha pul/mahsulot qayerda» ni ko'rsin. Sana filtriga
 * bo'ysunmaydi — doim «hozir» va «bugun».
 */
const HotBalance = ({ role }: { role: string }) => {
  const enabled = HOT_ROLES.includes(role);
  const { data, isLoading, isError, dataUpdatedAt } = useDashboardHot(enabled);
  const at = useAt(dataUpdatedAt || Date.now());

  if (!enabled || isError) return null;
  if (isLoading || !data) return <Skeleton />;
  return <HotView d={data} at={at} />;
};

const HotView = ({ d, at }: { d: HotData; at: string }) => {
  if (d.role === "market") return <MarketView d={d} at={at} />;
  if (d.role === "courier") return <CourierView d={d} at={at} />;
  return <AdminView d={d} at={at} />;
};

export default HotBalance;
