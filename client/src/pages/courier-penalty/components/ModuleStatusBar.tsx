import { memo } from "react";
import { useTranslation } from "react-i18next";
import { FlaskConical, Siren } from "../../../shared/ui/icons";
import { useCourierPenaltyAdmin } from "../../../shared/api/hooks/useCourierPenalty";
import { formatDate } from "../lib/penaltyFormat";

/**
 * MODUL HOLATI — HAR TABNING TEPASIDA.
 *
 * ⚠️ NEGA BU ELEMENT KERAK. Modulning eng ko'p chalkashtiradigan tomoni
 * ekranda umuman ko'rinmasdi: (1) sinov rejimida raqamlar ko'rinadi,
 * lekin pul yechilmaydi; (2) LANGARdan oldin jo'natilgan buyurtmalar
 * hech qachon shtrafga tushmaydi. Ikkisi birga «modul ishlamayapti»
 * degan taassurot berardi — aslida modul to'g'ri ishlab, ko'rsatadigan
 * narsasi yo'q edi. Endi ikkala fakt ham birinchi qatorda turadi.
 *
 * Langar sifatida AYNAN ro'yxat ishlatadigan qiymat ko'rsatiladi
 * (`activated_at ?? shadow_since`) — aks holda bar bir sanani, ro'yxat
 * esa boshqasini nazarda tutardi.
 */
const ModuleStatusBar = () => {
  const { t } = useTranslation("penalty");
  const { getConfig } = useCourierPenaltyAdmin();
  const { data } = getConfig();

  if (!data) return null;

  const live = data.is_active;
  const anchor = data.activated_at ?? data.shadow_since ?? null;

  return (
    <div
      className={`flex flex-col items-start gap-2 rounded-bp-in border-l-4 px-3.5 py-3 md:flex-row md:flex-wrap md:items-center md:gap-x-5 md:gap-y-3 md:px-[18px] ${
        live
          ? "border-l-bp-danger bg-bp-bad-soft"
          : "border-l-bp-warn bg-bp-warn-soft"
      }`}
    >
      <span
        className={`inline-flex h-[26px] w-fit shrink-0 items-center gap-1.5 rounded-bp-pill px-2.5 text-xs font-bold uppercase tracking-[0.04em] ${
          live
            ? "bg-bp-danger-fill text-white"
            : "bg-bp-warn text-bp-card"
        }`}
      >
        {live ? <Siren className="size-3.5" /> : <FlaskConical className="size-3.5" />}
        {live ? t("status.live") : t("status.test")}
      </span>

      <p
        className={`m-0 text-sm ${
          live
            ? "text-bp-bad"
            : "text-bp-warn"
        }`}
      >
        {live ? t("status.liveHint") : t("status.testHint")}
      </p>

      {anchor && (
        <p className="m-0 text-xs leading-normal text-bp-text md:ml-auto md:text-right">
          <span className="font-bold tabular-nums">
            {t("status.anchor")}: {formatDate(anchor)}
          </span>
          <br />
          <span className="text-bp-muted">
            {t("status.anchorHint")}
          </span>
        </p>
      )}
    </div>
  );
};

export default memo(ModuleStatusBar);
