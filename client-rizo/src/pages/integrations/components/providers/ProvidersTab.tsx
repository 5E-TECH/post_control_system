import { useState } from "react";
import { Tooltip } from "antd";
import { Plus } from "../../../../shared/ui/icons";
import { cx } from "../../../../shared/ui/bp";
import { DELIVERY_PROVIDERS } from "./registry";

/**
 * YETKAZUVCHILAR tabi — provayder tanlovi + o'sha provayderning paneli.
 *
 * Bitta kabina, ko'p yetkazuvchi. LDG o'z panelida qanday bo'lsa shundayligicha
 * qoladi (unga tegilmadi) — Elchi esa ikkinchi variant bo'lib qo'shildi.
 */
export const ProvidersTab = () => {
  const [active, setActive] = useState(DELIVERY_PROVIDERS[0]?.slug ?? "");
  const current =
    DELIVERY_PROVIDERS.find((p) => p.slug === active) ?? DELIVERY_PROVIDERS[0];

  return (
    <div className="flex flex-col gap-4">
      {/* Provayder tanlovi — telefonda ustun, har biri to'liq kenglikda */}
      <div className="flex flex-wrap gap-2 max-md:flex-col">
        {DELIVERY_PROVIDERS.map((p) => {
          const on = p.slug === active;
          return (
            <button
              key={p.slug}
              onClick={() => setActive(p.slug)}
              className={cx(
                "bp-focus flex shrink-0 cursor-pointer items-center gap-2.5 rounded-bp-in border-2 py-2 pl-2 pr-3.5 text-left transition-colors max-md:min-h-14",
                on
                  ? "border-bp-focus bg-bp-brand-soft shadow-bp-ring"
                  : "border-bp-border bg-bp-card hover:border-bp-line-hover",
              )}
            >
              <span
                className={cx(
                  "flex size-9 shrink-0 items-center justify-center rounded-bp-seg [&_svg]:size-[17px]",
                  on ? "bp-primary" : "bg-bp-sub text-bp-muted",
                )}
              >
                {p.icon}
              </span>
              <span className="flex min-w-0 flex-col">
                <span
                  className={cx(
                    "block text-sm font-bold leading-tight",
                    on ? "text-bp-brand-ink" : "text-bp-text",
                  )}
                >
                  {p.label}
                </span>
                <span className="block text-xs leading-tight text-bp-faint">
                  {p.desc}
                </span>
              </span>
            </button>
          );
        })}

        {/*
          "+" tugmasi ATAYLAB o'chirilgan holatda: yangi yetkazuvchi qo'shish
          hozir server tomonda kod talab qiladi. Uni "ishlaydi" qilib
          ko'rsatish operatorni chalg'itardi — tushuntirish bilan turgani
          halolroq.
        */}
        <Tooltip title="Yangi yetkazuvchi qo'shish hozircha kod talab qiladi. Kelajakda yangi cargolar Elchi platformasiga ulanadi.">
          <button
            disabled
            className="flex min-h-14 shrink-0 cursor-not-allowed items-center justify-center gap-2 rounded-bp-in border-2 border-dashed border-bp-border bg-transparent px-3.5 text-bp-faint max-md:min-h-12"
          >
            <Plus className="size-4" />
            <span className="text-sm font-semibold">Yangi</span>
          </button>
        </Tooltip>
      </div>

      {/* Tanlangan provayder paneli */}
      <div>{current?.panel}</div>
    </div>
  );
};

export default ProvidersTab;
