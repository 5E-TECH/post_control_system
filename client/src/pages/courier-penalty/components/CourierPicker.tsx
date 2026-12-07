import { memo, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Search, ShieldOff, X } from "../../../shared/ui/icons";
import type { PenaltyCourier } from "../../../shared/api/hooks/useCourierPenalty";
import { FIELD, cx } from "../../../shared/ui/bp";

/**
 * KURYER TANLASH — BIR QOIDAGA KO'P KURYER.
 *
 * ⚠️ NEGA `<select>` EMAS. Ilgari qamrov faqat «hammaga» yoki BITTA
 * kuryer bo'lardi va tanlov oddiy `<select>` edi. Bir nechta kuryerga
 * bir xil qoida kerak bo'lsa, admin AYNI qoidani har kuryer uchun
 * qaytadan yaratishga majbur edi — o'nta kuryer = o'nta qator, va
 * birini o'zgartirish kerak bo'lganda qolgan to'qqiztasi unutilardi.
 *
 * ⚠️ «HAMMASINI TANLASH» QIDIRUV NATIJASIGA QO'LLANADI. Shunchaki
 * «hammasi» tugmasi bo'lsa u global qoidaning takroriga aylanardi;
 * qidiruv bilan birga esa u haqiqiy ish quroli bo'ladi («Ali» deb
 * qidirib, topilganlarni bir bosishda belgilash).
 */
const CourierPicker = ({
  couriers,
  value,
  onChange,
}: {
  couriers: PenaltyCourier[];
  value: string[];
  onChange: (next: string[]) => void;
}) => {
  const { t } = useTranslation("penalty");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return couriers;
    return couriers.filter((c) =>
      `${c.name ?? ""} ${c.phone_number ?? ""}`.toLowerCase().includes(needle),
    );
  }, [couriers, q]);

  const selected = useMemo(() => new Set(value), [value]);
  const filteredIds = filtered.map((c) => c.id);
  const allFilteredPicked =
    filteredIds.length > 0 && filteredIds.every((id) => selected.has(id));

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange([...next]);
  };

  const toggleFiltered = () => {
    const next = new Set(selected);
    if (allFilteredPicked) filteredIds.forEach((id) => next.delete(id));
    else filteredIds.forEach((id) => next.add(id));
    onChange([...next]);
  };

  const picked = couriers.filter((c) => selected.has(c.id));

  return (
    <div className="overflow-hidden rounded-bp-in border border-bp-line bg-bp-card">
      {/* Qidiruv + ommaviy tanlash */}
      <div className="flex flex-wrap items-center gap-2 border-b border-bp-border px-3 py-2.5">
        <div className="relative min-w-[11rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("rules.searchCourier")}
            className={cx(FIELD, "w-full pl-9 max-md:h-12 max-md:text-base")}
          />
        </div>
        <button
          type="button"
          onClick={toggleFiltered}
          disabled={!filteredIds.length}
          className="bp-focus h-10 shrink-0 cursor-pointer rounded-bp-ctl border border-bp-line bg-bp-card px-3 text-[13px] font-semibold text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip disabled:cursor-not-allowed disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg max-md:h-12"
        >
          {allFilteredPicked ? t("rules.unpickAll") : t("rules.pickAll")}
        </button>
      </div>

      {/* Tanlanganlar — chiplar bilan, chunki ro'yxat uzun bo'lsa
          belgilanganlar ko'rinmay qoladi. */}
      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-bp-border px-3 py-2">
          {picked.map((c) => (
            <span
              key={c.id}
              className="inline-flex h-7 items-center gap-1 rounded-bp-pill bg-bp-brand-soft pl-2.5 pr-1 text-xs font-semibold text-bp-brand-ink"
            >
              {c.name}
              <button
                type="button"
                onClick={() => toggle(c.id)}
                aria-label={`${c.name} — ${t("rules.remove")}`}
                className="bp-focus flex size-5 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-bp-brand-press"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => onChange([])}
            className="bp-focus cursor-pointer rounded-bp-seg px-1 text-xs text-bp-muted underline underline-offset-2 hover:text-bp-text"
          >
            {t("rules.clear")}
          </button>
        </div>
      )}

      {/* Ro'yxat */}
      <div className="max-h-56 overflow-y-auto">
        {!filtered.length && (
          <p className="m-0 px-3 py-6 text-center text-sm text-bp-faint">
            {t("rules.noCourierFound")}
          </p>
        )}
        {filtered.map((c) => {
          const on = selected.has(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => toggle(c.id)}
              aria-pressed={on}
              className={`bp-focus flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors ${
                on ? "bg-bp-row-sel" : "hover:bg-bp-row-hover"
              }`}
            >
              <span
                className={`flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border ${
                  on
                    ? "border-transparent bp-primary"
                    : "border-bp-line bg-bp-card"
                }`}
              >
                {on && <Check className="size-3" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-bp-text">
                  {c.name || "—"}
                </span>
                <span className="block text-xs text-bp-muted tabular-nums">
                  {c.phone_number}
                </span>
              </span>
              {/*
                ⚠️ Istisno qilingan kuryer BELGILANADI. Uni qoidaga
                qo'shish mumkin, lekin shtraf baribir yozilmaydi — buni
                ko'rsatmasak admin «nega bu kuryerga tegmadi» deb
                qoidadan xato izlardi.
              */}
              {c.penalty_exempt && (
                <span
                  title={t("rules.exemptHint")}
                  className="inline-flex h-[22px] shrink-0 items-center gap-1 rounded-bp-pill bg-bp-sub px-2 text-xs font-semibold text-bp-muted"
                >
                  <ShieldOff className="size-3" />
                  {t("rules.exempt")}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="border-t border-bp-border bg-bp-strip px-3 py-2 text-xs text-bp-muted">
        {t("rules.pickedCount", { count: picked.length })}
      </div>
    </div>
  );
};

export default memo(CourierPicker);
