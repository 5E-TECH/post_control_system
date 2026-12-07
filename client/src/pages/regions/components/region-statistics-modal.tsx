import React, { useMemo, useState } from "react";
import {
  X, Package, TrendingUp, Users, MapPin, Phone, CheckCircle, XCircle,
  Clock, Loader2, Check, Plus, Trash2, ChevronDown, ChevronUp,
} from "../../../shared/ui/icons";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import type { RootState } from "../../../app/store";
import { useRegion } from "../../../shared/api/hooks/useRegion/useRegion";
import { useDistrict } from "../../../shared/api/hooks/useDistrict";
import { Button, FIELD, TONE_SOFT, cx } from "../../../shared/ui/bp";

/** Muvaffaqiyat foizi yorlig'i: ≥ 70 — ok, ≥ 50 — warn, aks holda — bad. */
const RATE_OK = "bg-bp-ok-soft text-bp-ok";
const RATE_WARN = "bg-bp-warn-soft text-bp-warn";
const RATE_BAD = "bg-bp-bad-soft text-bp-bad";
/**
 * Kuryerlar jadvali planshetda (768–900) ham jadval bo'lib qolsin —
 * `index.css` dagi 900px qoidasi uni kartaga aylantirmasin.
 */
const MD_ROW = "max-[900px]:border-b-0!";
const MD_TH = "max-[900px]:table-cell!";
const MD_TD = "max-[900px]:table-cell! max-[900px]:border-b-0! max-[900px]:px-1.5! max-[900px]:py-2.5!";
/** Ichki blok (dizayn `%IN%`). */
const INNER = "rounded-bp-in border border-bp-border bg-bp-card-2";

/**
 * Oyna ko'rinishi rolga qarab — faqat klasslar:
 *  - `admin` (superadmin/admin) — dizayn «BRegionsModal», «BRegionsModalMob»;
 *  - `logist` — «RegionsLogistModal», «RegionsLogistModalMob»: tushum yo'q, shuning
 *    uchun oyna 896 px va 5 karta 5 ustunda; telefonda sarlavha ham gradientli,
 *    bo'limlar quti ichida, kuryer raqamlari «yorliq ustida qiymat», tuman
 *    kuryerlari tugmasi kartaning pastida to'liq enli (44 px).
 */
const LOOK = {
  admin: {
    dialog: "md:max-w-[1000px]",
    handle: "mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden",
    head: "sticky top-0 z-10 flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-2.5 md:items-center md:bp-hero md:px-6 md:py-4",
    headTile: "bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px] md:size-[42px] md:bg-white/20",
    headTitle: "m-0 text-lg font-bold leading-snug tracking-[-0.01em] text-bp-text md:text-[19px] md:text-white",
    headSub: "m-0 text-[13px] text-bp-muted md:text-white/80",
    close: "bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover md:size-10 md:border-0 md:bg-white/20 md:text-white md:hover:bg-white/30",
    body: "flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-1 md:px-6 md:pb-[26px] md:pt-[22px]",
    cards: "grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-2.5 lg:grid-cols-6",
    section: "flex flex-col gap-2.5 md:gap-3 md:rounded-bp-in md:border md:border-bp-border md:bg-bp-card-2 md:px-[18px] md:py-4",
    mCourier: cx(INNER, "flex flex-col gap-2.5 p-3"),
    mStats: "grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px] tabular-nums",
    mStat: "flex justify-between gap-1.5",
    mStatLabel: "text-bp-muted",
    mStatValue: "",
    distSide: "flex shrink-0 items-center gap-3 max-md:items-end max-md:justify-between",
    distToggle: "bp-focus inline-flex h-[26px] shrink-0 cursor-pointer items-center gap-1 rounded-bp-seg border border-bp-line bg-bp-card px-2 text-xs text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text max-md:h-10 max-md:gap-1.5 max-md:rounded-bp-ctl max-md:px-3 max-md:text-[13px] max-md:font-semibold",
    distChevron: "size-3 max-md:size-3.5",
    list: "flex flex-col gap-1.5 border-t border-bp-border bg-bp-strip px-3.5 pb-3 pt-2.5 max-md:px-3 max-md:pb-2.5 max-md:pt-2",
    listRow: "flex items-center justify-between gap-2 rounded-bp-seg bg-bp-card py-1.5 pl-2.5 pr-1.5 max-md:py-1",
    listWho: "flex min-w-0 items-center gap-2 max-md:flex-col max-md:items-start max-md:gap-0.5",
    listAvatar: "flex size-6 shrink-0 items-center justify-center rounded-full bg-bp-brand-soft text-bp-brand-ink max-md:hidden",
    listAvatarIcon: "size-3",
    listTrash: "bp-focus flex size-[26px] shrink-0 cursor-pointer items-center justify-center rounded-bp-seg text-bp-danger transition-colors hover:bg-bp-danger-soft-hover disabled:cursor-not-allowed disabled:text-bp-dis-fg max-md:size-10",
    addLink: "bp-focus inline-flex h-[26px] cursor-pointer items-center gap-1 self-start text-xs font-semibold text-bp-brand-ink hover:text-bp-link-hover max-md:h-10 max-md:gap-1.5 max-md:px-1 max-md:text-[13px]",
    addLinkIcon: "size-3 max-md:size-3.5",
  },
  logist: {
    dialog: "md:max-w-[896px]",
    handle: "absolute left-1/2 top-2 z-20 block h-1 w-9 -translate-x-1/2 rounded-full bg-white/50 md:hidden",
    head: "sticky top-0 z-10 flex shrink-0 items-center justify-between gap-3 bp-hero px-4 pb-3.5 pt-5 md:px-6 md:py-4",
    headTile: "flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-white/20 text-white",
    headTitle: "m-0 text-[17px] font-bold leading-snug tracking-[-0.01em] text-white md:text-[19px]",
    headSub: "m-0 text-[13px] text-white/80",
    close: "bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-white/20 text-white transition-colors hover:bg-white/30 md:size-10",
    body: "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-4 md:gap-5 md:px-6 md:pb-6 md:pt-[22px]",
    cards: "grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3 lg:grid-cols-5",
    section: "flex flex-col gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 p-3 md:gap-3 md:p-4",
    mCourier: "flex flex-col gap-2.5 rounded-bp-in border border-bp-border bg-bp-card p-3",
    mStats: "grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-bp-border pt-2.5 tabular-nums",
    mStat: "flex flex-col gap-0.5",
    mStatLabel: "text-xs leading-tight text-bp-muted",
    mStatValue: "text-[15px]",
    distSide: "flex shrink-0 items-center gap-3 max-md:flex-col max-md:items-stretch max-md:gap-2.5",
    distToggle: "bp-focus inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-bp-seg border border-bp-line bg-bp-card px-2 text-xs text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text max-md:-mx-3 max-md:-mb-2.5 max-md:h-11 max-md:gap-1.5 max-md:rounded-none max-md:border-0 max-md:border-t max-md:border-bp-border max-md:bg-transparent max-md:px-3 max-md:text-[13px] max-md:font-semibold",
    distChevron: "size-3 max-md:ml-auto max-md:size-4",
    list: "flex flex-col gap-2 border-t border-bp-border px-3.5 pb-3 pt-2.5 max-md:px-3",
    listRow: "flex items-center justify-between gap-2.5 rounded-bp-seg bg-bp-card-2 py-[7px] pl-2.5 pr-1.5 max-md:py-0 max-md:pr-0",
    listWho: "flex min-w-0 items-center gap-2 max-md:grid max-md:grid-cols-[28px_minmax(0,1fr)] max-md:gap-x-2.5 max-md:gap-y-px",
    listAvatar: "flex size-6 shrink-0 items-center justify-center rounded-full bg-bp-brand-soft text-bp-brand-ink max-md:row-span-2 max-md:size-7",
    listAvatarIcon: "size-3 max-md:size-3.5",
    listTrash: "bp-focus flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-bp-seg text-bp-danger transition-colors hover:bg-bp-danger-soft-hover disabled:cursor-not-allowed disabled:text-bp-dis-fg max-md:size-11",
    addLink: "bp-focus inline-flex h-7 cursor-pointer items-center gap-1 self-start text-[13px] font-semibold text-bp-brand-ink hover:text-bp-link-hover max-md:h-11 max-md:gap-1.5 max-md:text-sm",
    addLinkIcon: "size-3.5 max-md:size-4",
  },
} as const;

interface CourierStat {
  id: string;
  name: string;
  phoneNumber: string;
  status: string;
  totalOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  pendingOrders: number;
  totalRevenue: number;
  successRate: number;
  isUnassigned?: boolean;
}

interface DistrictCourier {
  id: string;
  name: string;
  phone_number: string;
}

interface DistrictStat {
  id: string;
  name: string;
  satoCode: string | null;
  couriers: DistrictCourier[];
  totalOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  pendingOrders: number;
  totalRevenue: number;
  successRate: number;
}

interface RegionStatisticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  regionId: string;
  regionName: string;
  startDate?: string;
  endDate?: string;
}

const RegionStatisticsModal: React.FC<RegionStatisticsModalProps> = ({
  isOpen,
  onClose,
  regionId,
  regionName,
  startDate,
  endDate,
}) => {
  const { t } = useTranslation(["regions"]);
  const { role } = useSelector((state: RootState) => state.roleSlice);
  const isLogist = role === "logist";
  const look = isLogist ? LOOK.logist : LOOK.admin;
  const { getRegionDetailedStats } = useRegion();
  const { addDistrictCourier, removeDistrictCourier } = useDistrict();

  const { data, isLoading } = getRegionDetailedStats(
    regionId,
    startDate,
    endDate,
    isOpen && !!regionId
  );

  const stats = data?.data;
  const summary = stats?.summary;
  const couriers: CourierStat[] = stats?.couriers || [];
  const districts: DistrictStat[] = stats?.districts || [];

  // District couriers - expanded and add form state
  const [expandedDistricts, setExpandedDistricts] = useState<Set<string>>(new Set());
  const [addingForDistrict, setAddingForDistrict] = useState<string | null>(null);
  const [newCourierName, setNewCourierName] = useState("");
  const [newCourierPhone, setNewCourierPhone] = useState("");

  const summaryCards = useMemo(() => {
    if (!summary) return [];
    return [
      {
        label: t("totalOrders"),
        value: summary.totalOrders?.toLocaleString() || "0",
        icon: Package,
        color: TONE_SOFT.blue,
        iconColor: "text-blue-700 dark:text-blue-300",
      },
      {
        label: t("delivered"),
        value: summary.deliveredOrders?.toLocaleString() || "0",
        icon: CheckCircle,
        color: TONE_SOFT.emerald,
        iconColor: "text-emerald-700 dark:text-emerald-300",
      },
      {
        label: t("cancelled"),
        value: summary.cancelledOrders?.toLocaleString() || "0",
        icon: XCircle,
        color: TONE_SOFT.red,
        iconColor: "text-red-700 dark:text-red-300",
      },
      {
        label: t("pending"),
        value: summary.pendingOrders?.toLocaleString() || "0",
        icon: Clock,
        color: TONE_SOFT.amber,
        iconColor: "text-amber-700 dark:text-amber-300",
      },
      ...(!isLogist ? [{
        label: t("totalRevenue"),
        value: `${(summary.totalRevenue || 0).toLocaleString()}`,
        suffix: t("currency"),
        icon: TrendingUp,
        color: TONE_SOFT.violet,
        iconColor: "text-bp-brand-ink",
      }] : []),
      {
        label: t("successRate"),
        value: `${summary.successRate || 0}%`,
        icon: TrendingUp,
        color:
          summary.successRate >= 70
            ? TONE_SOFT.emerald
            : summary.successRate >= 50
            ? TONE_SOFT.amber
            : TONE_SOFT.red,
        iconColor:
          summary.successRate >= 70
            ? "text-emerald-700 dark:text-emerald-300"
            : summary.successRate >= 50
            ? "text-amber-700 dark:text-amber-300"
            : "text-red-700 dark:text-red-300",
      },
    ];
  }, [summary, isLogist]);

  const toggleDistrict = (districtId: string) => {
    setExpandedDistricts((prev) => {
      const next = new Set(prev);
      if (next.has(districtId)) next.delete(districtId);
      else next.add(districtId);
      return next;
    });
  };

  const handleAddCourier = (districtId: string) => {
    if (!newCourierName.trim() || !newCourierPhone.trim()) return;
    addDistrictCourier.mutate(
      { districtId, name: newCourierName.trim(), phone_number: newCourierPhone.trim() },
      {
        onSuccess: () => {
          setAddingForDistrict(null);
          setNewCourierName("");
          setNewCourierPhone("");
        },
      }
    );
  };

  const handleStartAdd = (districtId: string) => {
    setAddingForDistrict(districtId);
    setNewCourierName("");
    setNewCourierPhone("");
    // Auto-expand district
    setExpandedDistricts((prev) => new Set([...prev, districtId]));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <div className="absolute inset-0 bg-bp-scrim" onClick={onClose} />

      <div className={cx("relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-bp-main text-bp-text shadow-bp-pop md:m-4 md:max-h-[90vh] md:rounded-bp-card", look.dialog)}>
        <span aria-hidden="true" className={look.handle} />
        {/* Header — telefonda oq varaqa sarlavhasi (logistda gradient), kompyuterda gradient */}
        <div className={look.head}>
          <div className="flex min-w-0 items-center gap-3">
            <div className={look.headTile}>
              <MapPin className="size-5" />
            </div>
            <div className="min-w-0">
              <h2 className={look.headTitle}>{regionName}</h2>
              <p className={look.headSub}>{t("detailedStats")}</p>
            </div>
          </div>
          <button onClick={onClose} className={look.close}>
            <X className="size-[18px]" />
          </button>
        </div>

        {/* Content */}
        <div className={look.body}>
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="mb-4 size-10 animate-spin text-bp-brand" />
              <p className="text-bp-muted">{t("loading")}</p>
            </div>
          ) : (
            <>
              {/* Summary Cards */}
              <div className={look.cards}>
                {summaryCards.map((card, idx) => (
                  <div key={idx} className={cx(INNER, "flex min-w-0 flex-col gap-1.5 p-3 max-md:px-3 max-md:py-2.5 max-md:odd:last:col-span-2")}>
                    <div className="flex items-center gap-2">
                      <div className={`flex size-8 shrink-0 items-center justify-center rounded-bp-seg max-md:size-7 ${card.color}`}>
                        <card.icon className={`size-4 max-md:size-3.5 ${card.iconColor}`} />
                      </div>
                    </div>
                    <p className="m-0 text-xs text-bp-muted">{card.label}</p>
                    <p className="m-0 flex flex-wrap items-baseline gap-x-1 text-[17px] font-bold tabular-nums text-bp-text">
                      {card.value}
                      {card.suffix && <span className="text-xs font-medium text-bp-muted">{card.suffix}</span>}
                    </p>
                  </div>
                ))}
              </div>

              {/* Couriers Section */}
              <div className={look.section}>
                <div className="flex items-center gap-2">
                  <Users className="size-[18px] text-bp-warn" />
                  <h3 className="m-0 text-[15px] font-bold text-bp-text">{t("mainCourier")} ({couriers.length})</h3>
                </div>

                {couriers.length === 0 ? (
                  <p className="py-8 text-center text-bp-muted">{t("noCouriers")}</p>
                ) : (
                  <>
                  {/* Telefon: kartalar (jadvaldagi bir xil ma'lumot) */}
                  <div className="flex flex-col gap-2.5 md:hidden">
                    {couriers.map((courier, idx) => (
                      <div key={courier.id} className={look.mCourier}>
                        <div className="flex items-center gap-2.5">
                          {courier.isUnassigned ? (
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-bp-sub text-bp-muted">
                              <Clock className="size-4" />
                            </div>
                          ) : (
                            <div className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${idx === 0 ? "bg-amber-700" : idx === 1 ? "bg-zinc-500" : idx === 2 ? "bg-orange-800" : "bp-primary"}`}>
                              {idx + 1}
                            </div>
                          )}
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <p className="m-0 text-sm font-semibold text-bp-text">{courier.isUnassigned ? t("unassigned") : courier.name}</p>
                            {courier.isUnassigned ? (
                              <p className="m-0 text-xs text-bp-muted">{t("unassignedHint")}</p>
                            ) : (
                              <p className="m-0 flex items-center gap-1 text-xs text-bp-muted tabular-nums">
                                <Phone className="size-3" />{courier.phoneNumber}
                              </p>
                            )}
                            {!courier.isUnassigned && (
                              <span className="inline-flex h-[22px] items-center self-start rounded-full bg-bp-warn-soft px-2 text-xs font-semibold text-bp-warn">{t("mainCourier")}</span>
                            )}
                          </div>
                        </div>
                        <div className={look.mStats}>
                          <span className={look.mStat}><span className={look.mStatLabel}>{t("totalOrders")}</span><b className={cx(look.mStatValue, "text-bp-text")}>{courier.totalOrders}</b></span>
                          <span className={look.mStat}><span className={look.mStatLabel}>{t("delivered")}</span><b className={cx(look.mStatValue, "text-bp-ok")}>{courier.deliveredOrders}</b></span>
                          <span className={look.mStat}><span className={look.mStatLabel}>{t("cancelled")}</span><b className={cx(look.mStatValue, "text-bp-bad")}>{courier.cancelledOrders}</b></span>
                          <span className={look.mStat}><span className={look.mStatLabel}>{t("pending")}</span><b className={cx(look.mStatValue, "text-bp-warn")}>{courier.pendingOrders}</b></span>
                        </div>
                        <div className="flex items-center justify-between gap-2 border-t border-bp-border pt-2">
                          <span className="flex items-center gap-1.5 text-xs text-bp-muted">
                            {t("successRate")}
                            <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${courier.successRate >= 70 ? RATE_OK : courier.successRate >= 50 ? RATE_WARN : RATE_BAD}`}>
                              {courier.successRate}%
                            </span>
                          </span>
                          {!isLogist && (
                            <span className="whitespace-nowrap text-xs text-bp-muted">
                              {t("revenue")} <b className="text-sm text-bp-brand-ink tabular-nums">{courier.totalRevenue.toLocaleString()}</b> {t("sum")}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="overflow-x-auto max-md:hidden">
                    <table className="w-full border-collapse text-[13px]">
                      <thead>
                        <tr className={cx("whitespace-nowrap text-center text-xs uppercase tracking-[0.02em] text-bp-head-ink", MD_ROW)}>
                          <th className={cx("border-b border-bp-border px-1.5 py-2 text-left font-semibold", MD_TH)}>{t("couriersHeader")}</th>
                          <th className={cx("border-b border-bp-border px-1.5 py-2 font-semibold", MD_TH)}>{t("totalOrders")}</th>
                          <th className={cx("border-b border-bp-border px-1.5 py-2 font-semibold", MD_TH)}>{t("delivered")}</th>
                          <th className={cx("border-b border-bp-border px-1.5 py-2 font-semibold", MD_TH)}>{t("cancelled")}</th>
                          <th className={cx("border-b border-bp-border px-1.5 py-2 font-semibold", MD_TH)}>{t("pending")}</th>
                          <th className={cx("border-b border-bp-border px-1.5 py-2 font-semibold", MD_TH)}>{t("successRate")}</th>
                          {!isLogist && <th className={cx("border-b border-bp-border px-1.5 py-2 text-right font-semibold", MD_TH)}>{t("revenue")}</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {couriers.map((courier, idx) => (
                          <tr key={courier.id} className={cx("border-t border-bp-border text-center tabular-nums transition-colors first:border-t-0 hover:bg-bp-row-hover", MD_ROW)}>
                            <td className={cx("px-1.5 py-2.5 text-left", MD_TD)}>
                              <div className="flex items-center gap-2.5">
                                {courier.isUnassigned ? (
                                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-bp-sub text-bp-muted">
                                    <Clock className="size-4" />
                                  </div>
                                ) : (
                                  <div className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${idx === 0 ? "bg-amber-700" : idx === 1 ? "bg-zinc-500" : idx === 2 ? "bg-orange-800" : "bp-primary"}`}>
                                    {idx + 1}
                                  </div>
                                )}
                                <div className="flex flex-col gap-0.5">
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    <p className="m-0 whitespace-nowrap text-[13px] font-semibold text-bp-text">{courier.isUnassigned ? t("unassigned") : courier.name}</p>
                                    {!courier.isUnassigned && (
                                      <span className="inline-flex h-5 items-center whitespace-nowrap rounded-full bg-bp-warn-soft px-1.5 text-xs font-semibold text-bp-warn">{t("mainCourier")}</span>
                                    )}
                                  </div>
                                  {courier.isUnassigned ? (
                                    <p className="m-0 text-xs text-bp-muted">{t("unassignedHint")}</p>
                                  ) : (
                                    <p className="m-0 flex items-center gap-1 text-xs text-bp-muted">
                                      <Phone className="size-3" />{courier.phoneNumber}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className={cx("px-1.5 py-2.5", MD_TD)}><span className="font-semibold text-bp-text">{courier.totalOrders}</span></td>
                            <td className={cx("px-1.5 py-2.5", MD_TD)}><span className="font-semibold text-bp-ok">{courier.deliveredOrders}</span></td>
                            <td className={cx("px-1.5 py-2.5", MD_TD)}><span className="font-semibold text-bp-bad">{courier.cancelledOrders}</span></td>
                            <td className={cx("px-1.5 py-2.5", MD_TD)}><span className="font-semibold text-bp-warn">{courier.pendingOrders}</span></td>
                            <td className={cx("px-1.5 py-2.5", MD_TD)}>
                              <span className={`inline-flex h-[22px] items-center rounded-full px-2 text-xs font-semibold ${courier.successRate >= 70 ? RATE_OK : courier.successRate >= 50 ? RATE_WARN : RATE_BAD}`}>
                                {courier.successRate}%
                              </span>
                            </td>
                            {!isLogist && (
                              <td className={cx("whitespace-nowrap px-1.5 py-2.5 text-right", MD_TD)}>
                                <span className="font-bold text-bp-brand-ink">{courier.totalRevenue.toLocaleString()}</span>
                                <span className="ml-1 text-xs text-bp-muted">{t("sum")}</span>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  </>
                )}
              </div>

              {/* Districts Section */}
              <div className={look.section}>
                <div className="flex items-center gap-2">
                  <MapPin className="size-[18px] text-bp-ok" />
                  <h3 className="m-0 text-[15px] font-bold text-bp-text">{t("districtsHeader")} ({districts.length})</h3>
                </div>

                {districts.length === 0 ? (
                  <p className="py-8 text-center text-bp-muted">{t("noDistricts")}</p>
                ) : (
                  <div className="grid gap-2 md:max-h-[500px] md:overflow-y-auto">
                    {districts.map((district) => {
                      const isExpanded = expandedDistricts.has(district.id);
                      const isAdding = addingForDistrict === district.id;

                      return (
                        <div key={district.id} className="overflow-hidden rounded-bp-in border border-bp-border bg-bp-card">
                          {/* District header row */}
                          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 max-md:flex-col max-md:items-stretch max-md:gap-2 max-md:px-3">
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <div className="size-2 shrink-0 rounded-full bg-bp-ok" />
                              <span className="truncate font-semibold text-bp-text max-md:flex-1 max-md:text-sm">{district.name}</span>
                              {district.satoCode && (
                                <span className="inline-flex h-5 shrink-0 items-center rounded-md bg-bp-sub px-1.5 font-mono text-xs text-bp-muted max-md:h-[22px]">
                                  {district.satoCode}
                                </span>
                              )}
                            </div>
                            <div className={look.distSide}>
                              <div className="flex items-center gap-3 whitespace-nowrap text-[13px] tabular-nums max-md:flex-wrap max-md:gap-x-3.5 max-md:gap-y-1.5">
                                <span className="font-bold text-bp-text">{district.totalOrders}</span>
                                <span className="-ml-2 text-xs text-bp-faint">{t("orders")}</span>
                                <span className="inline-flex items-center gap-3 text-xs max-md:text-[13px]">
                                  <span className="inline-flex items-center gap-0.5 text-bp-ok" title={t("delivered")}>
                                    <CheckCircle className="size-3 max-md:size-[13px]" />{district.deliveredOrders}
                                  </span>
                                  <span className="inline-flex items-center gap-0.5 text-bp-bad" title={t("cancelled")}>
                                    <XCircle className="size-3 max-md:size-[13px]" />{district.cancelledOrders}
                                  </span>
                                  <span className="inline-flex items-center gap-0.5 text-bp-warn" title={t("pending")}>
                                    <Clock className="size-3 max-md:size-[13px]" />{district.pendingOrders}
                                  </span>
                                </span>
                                <span className={`inline-flex h-5 items-center rounded-full px-2 text-xs font-semibold max-md:h-[22px] ${district.successRate >= 70 ? RATE_OK : district.successRate >= 50 ? RATE_WARN : RATE_BAD}`}>
                                  {district.successRate}%
                                </span>
                                {!isLogist && (
                                  <span className="min-w-[96px] text-right text-xs font-semibold text-bp-brand-ink max-md:min-w-0 max-md:basis-full max-md:text-left max-md:text-[13px] max-md:font-bold">
                                    {district.totalRevenue.toLocaleString()} {t("sum")}
                                  </span>
                                )}
                              </div>
                              {/* Courier toggle button */}
                              <button
                                onClick={() => toggleDistrict(district.id)}
                                className={look.distToggle}
                              >
                                <Users className="size-[13px] max-md:size-[15px]" />
                                <span>{district.couriers.length}</span>
                                {isExpanded ? <ChevronUp className={look.distChevron} /> : <ChevronDown className={look.distChevron} />}
                              </button>
                            </div>
                          </div>

                          {/* Expanded courier list */}
                          {isExpanded && (
                            <div className={look.list}>
                              {district.couriers.length > 0 ? (
                                district.couriers.map((c) => (
                                  <div key={c.id} className={look.listRow}>
                                    <div className={look.listWho}>
                                      <div className={look.listAvatar}>
                                        <Users className={look.listAvatarIcon} />
                                      </div>
                                      <span className="text-[13px] font-semibold text-bp-text">{c.name}</span>
                                      <span className="flex items-center gap-1 text-xs text-bp-muted tabular-nums">
                                        <Phone className="size-3" />{c.phone_number}
                                      </span>
                                    </div>
                                    <button
                                      onClick={() => removeDistrictCourier.mutate(c.id)}
                                      disabled={removeDistrictCourier.isPending}
                                      className={look.listTrash}
                                    >
                                      <Trash2 className="size-3.5 max-md:size-4" />
                                    </button>
                                  </div>
                                ))
                              ) : (
                                <p className="py-1 text-center text-xs italic text-bp-faint">{t("noCourierAdded")}</p>
                              )}

                              {/* Add courier form */}
                              {isAdding ? (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <input
                                    type="text"
                                    placeholder={t("namePlaceholder")}
                                    value={newCourierName}
                                    onChange={(e) => setNewCourierName(e.target.value)}
                                    className={cx(FIELD, "min-w-0 flex-1 max-md:h-12 max-md:basis-full max-md:text-base md:h-[34px] md:px-2.5 md:text-[13px]")}
                                  />
                                  <input
                                    type="text"
                                    placeholder={t("phonePlaceholder")}
                                    value={newCourierPhone}
                                    onChange={(e) => setNewCourierPhone(e.target.value)}
                                    className={cx(FIELD, "min-w-0 flex-1 max-md:h-12 max-md:basis-full max-md:text-base md:h-[34px] md:px-2.5 md:text-[13px]")}
                                  />
                                  <Button
                                    variant="primary"
                                    onClick={() => handleAddCourier(district.id)}
                                    disabled={addDistrictCourier.isPending || !newCourierName.trim() || !newCourierPhone.trim()}
                                    className="shrink-0 max-md:order-1 max-md:h-11 max-md:flex-1 md:h-[34px] md:px-3 md:text-[13px]"
                                  >
                                    {addDistrictCourier.isPending ? <Loader2 className="animate-spin" /> : <Check />}
                                    {t("save")}
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    onClick={() => setAddingForDistrict(null)}
                                    className="shrink-0 max-md:h-11 max-md:flex-1 md:h-[34px] md:px-3 md:text-[13px]"
                                  >
                                    {t("cancel")}
                                  </Button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => handleStartAdd(district.id)}
                                  className={look.addLink}
                                >
                                  <Plus className={look.addLinkIcon} /> {t("addCourier")}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default RegionStatisticsModal;
