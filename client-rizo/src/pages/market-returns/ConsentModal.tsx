import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Button, Modal } from "antd";
import { useTranslation } from "react-i18next";
import QRCode from "react-qr-code";
import {
  Loader2,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Timer,
} from "../../shared/ui/icons";
import {
  formatMmSs,
  useSecondsCountdown,
} from "../../shared/hooks/useSecondsCountdown";
import type {
  ConsentSession,
  ConsentStatus,
} from "../../shared/api/hooks/useMarketHandover";

interface Props {
  open: boolean;
  onClose: () => void;
  session: ConsentSession | null;
  loading: boolean;
  /** Muddat tugaganda / qayta so'ralganda yangi ruxsat yaratadi. */
  onRegenerate: () => void;
  /**
   * SERVERDAN kelgan holat (3 s polling).
   *
   * ⚠️ NEGA MAHALLIY SANOQ YETMAYDI. QR BIR MARTALIK: xodim skanerlashi
   * bilan u o'ladi, LEKIN mahalliy taymer hamon ishlab turadi va market
   * yaroqsiz QR'ni ko'rsatishda davom etardi. Server holati ekranni
   * darhol almashtiradi.
   */
  status?: ConsentStatus | null;
}

/** `navigator.wakeLock` hamma brauzerda yo'q — tip mahalliy e'lon qilinadi. */
type WakeLockSentinel = { released?: boolean; release: () => Promise<void> };
type NavigatorWithWakeLock = Navigator & {
  wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinel> };
};

/** Modal ichidagi foydali kenglik: antd `width` + mobil cheklovi − padding. */
const MODAL_MAX_WIDTH = 420;
/** `styles.content.padding` — antd default 24px o'rniga (ikki tomon). */
const CONTENT_PADDING = 12;
/** QR moduli (bitta kvadratcha) uchun ruxsat etilgan px chegaralari. */
const MIN_MODULE_PX = 5;
const MAX_MODULE_PX = 10;
/** QR standarti: chetda 4 modul bo'sh (oq) joy bo'lishi SHART. */
const QUIET_ZONE_MODULES = 4;
/**
 * Mahalliy sanoq tugagach yangi QR so'rashdan OLDIN kutiladigan vaqt.
 *
 * Server holati 3 soniyada bir keladi (`getConsentStatus`), shuning uchun
 * undan UZUNROQ: xodim oxirgi soniyalarda skanerlagan bo'lsa, holat
 * `handover` ga o'tib ulguradi va yangi sessiya yaratilmaydi.
 */
const RENEW_GRACE_MS = 4_000;

/**
 * MARKET RUXSATI — QR + PIN.
 *
 * ⚠️ ASOSIY QURILMA — TELEFON. Market QR'ni telefonidan ko'rsatadi, markaz
 * xodimi esa APPARAT skaner bilan EKRANDAN o'qiydi. Shundan kelib chiqadigan
 * talablar va ularning HAR BIRI nega shunday:
 *
 * 1. QUIET ZONE. QR standarti chetda 4 modul bo'sh joy talab qiladi.
 *    Qat'iy `p-4` (16px) 29 modulli QR'da atigi ~2 modul chiqadi —
 *    apparat imager QR'ni shu sababli RAD ETADI. Shuning uchun o'ram
 *    padding'i modul o'lchovidan HISOBLANADI.
 *
 * 2. MODUL BUTUN PIKSEL BO'LSIN. O'lcham modul soniga karrali bo'lmasa
 *    (224/29 = 7.72px) brauzer antialiasing modul chetlarini kulrang
 *    qiladi va telefon ekranidan o'qishda kontrast yo'qoladi. Shu sabab
 *    o'lcham `modul_px × modul_soni` sifatida hisoblanadi va SVG'ga
 *    `shapeRendering="crispEdges"` beriladi.
 *
 * 3. MODUL SONI QATTIQ YOZILMAYDI. U token uzunligiga bog'liq, shuning
 *    uchun SVG'ning `viewBox`idan O'QILADI — token formati o'zgarsa
 *    hisob o'zi moslashadi.
 *
 * 4. EKRAN UXLAB QOLMASIN. Telefon 15–30 s da o'chadi; xodim skanerlayotgan
 *    paytda ekran qorayadi. `wakeLock` olinadi va tabga qaytilganda QAYTA
 *    olinadi (brauzer fonga o'tganda uni o'zi bo'shatadi).
 *
 * 5. AVTO-YORQINLIK uchun OQ MAYDON. Brauzer yorqinlikni o'zgartira olmaydi;
 *    yagona dastak — katta oq sath (telefonning yorug'lik sensori oq
 *    kontentda yorqinlikni ko'taradi). Shu sabab modal tanasi QR
 *    ko'rsatilayotganda OQ, dark mode'da ham.
 *
 * 6. `maskClosable={false}`. Telefonda chetga tasodifiy tegish modalni
 *    yopardi, `onClose` esa sessiyani tashlab yuboradi → market qaytadan
 *    bosadi, serverda YANGI sessiya ochiladi va QR/PIN almashadi (xodim
 *    eski QR'ni skanerlab "muddati tugagan" oladi).
 *
 * ⚠️ TAYMER MAJBURIY. Elchi frontendidagi aniq nuqson: market QR modalida
 * sanoq yo'q edi va market YAROQSIZ QR ko'rsatib turardi.
 *
 * ⚠️ `level="M"` O'ZGARTIRILMAYDI: bu payload uchun L ham 29 modul beradi,
 * Q=33 / H=37 esa modulni KICHRAYTIRIB skanerlashni yomonlashtiradi.
 */
function ConsentModal({
  open,
  onClose,
  session,
  loading,
  onRegenerate,
  status = null,
}: Props) {
  const { t } = useTranslation("marketReturns");
  const left = useSecondsCountdown(session?.ttl_seconds, session?.session_id);

  /**
   * SERVER holati MAHALLIY sanoqdan USTUN.
   *
   * ⚠️ Faqat shu sessiya uchun: `status` boshqa (eski) sessiyani
   * ko'rsatayotgan bo'lsa unga ishonmaymiz — market tugmani ikki marta
   * bossa server yangi sessiya yaratadi va polling eskisini qaytarishi
   * mumkin (poyga).
   */
  const sameSession =
    status != null &&
    session != null &&
    status.session_id === session.session_id;

  /** Xodim skanerlab, topshirish BORAYOTGAN payt. */
  const inHandover = sameSession && status.state === "handover";
  /** Sessiya yopilgan: topshirildi, bekor qilindi yoki PIN bloklandi. */
  const closed = sameSession && status.state === "done";
  const pinBlocked = closed && status.pin_blocked;

  // Muddat: mahalliy sanoq TUGADI yoki server «expired» dedi.
  const expired =
    Boolean(session) &&
    !inHandover &&
    !closed &&
    (left <= 0 || (sameSession && status.state === "expired"));

  // Muddat tugagach AVTOMATIK yangilash — FAQAT bir marta va faqat modal
  // ochiq bo'lsa. Aks holda market modalni ochib qo'yib ketsa server
  // soniyada bitta sessiya yaratib yotardi.
  const autoRenewed = useRef<string | null>(null);
  /**
   * ⚠️ IKKINCHI HIMOYA QATLAMI (production nuqsoni, 2026-10-06).
   *
   * Sanoq hooki yangi sessiya uchun bir renderda ESKI 0 ni qaytarganda
   * `expired` rost bo'lib, bu effekt DARHOL yangi ruxsat so'rardi. Yangi
   * sessiya kelardi → yana stale 0 → yana so'rov: CHEKSIZ halqa. Market
   * ekranidagi QR bir renderdayoq eskirar, xodim esa doim «muddati
   * tugagan» xatosini olardi.
   *
   * Hook tuzatildi, lekin bu yerda ham HAR YANGI sessiya uchun birinchi
   * baho o'tkazib yuboriladi: endigina olingan QR tugagan bo'lishi
   * mumkin emas.
   */
  const seenSession = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !session) return;

    // ⚠️ ARMING `expired` DAN OLDIN: pastroqda bo'lsa, sessiya hali
    // tirik paytda (expired=false) effekt erta chiqib ketib, qo'riqlagich
    // umuman qurolmasdi — va keyin muddat HAQIQATAN tugaganda birinchi
    // baho o'tkazib yuborilib, yangi QR hech qachon so'ralmasdi.
    if (seenSession.current !== session.session_id) {
      seenSession.current = session.session_id;
      return;
    }

    if (!expired) return;
    // ⚠️ Topshirish borayotganda YANGI QR YARATILMAYDI: xodimning 10
    // daqiqalik oynasi tirik va ikkinchi QR market ekranida chalg'itardi.
    if (inHandover || closed) return;
    if (autoRenewed.current === session.session_id) return;

    /**
     * ⚠️ POLLING BILAN POYGA — KUTIB TURAMIZ.
     *
     * Mahalliy sanoq 0 ga yetgan payt xodim xuddi o'sha soniyalarda
     * skanerlagan bo'lishi mumkin. Server holati esa 3 soniyada bir
     * keladi, ya'ni `inHandover` hali `false`. Darhol yangilasak
     * topshirish O'RTASIDA yangi sessiya yaratilardi: market ekranida
     * yangi QR chiqib, `sameSession` buzilardi va «Xodim skanerladi»
     * ekrani umuman ko'rinmasdi.
     *
     * Shuning uchun bir polling oraligidan UZUNROQ kutamiz. Shu vaqt
     * ichida holat `handover` ga o'tsa effekt qayta ishga tushadi va
     * cleanup taymerni BEKOR QILADI — yangi sessiya yaratilmaydi.
     */
    const timer = setTimeout(() => {
      autoRenewed.current = session.session_id;
      onRegenerate();
    }, RENEW_GRACE_MS);
    return () => clearTimeout(timer);
  }, [open, session, expired, inHandover, closed, onRegenerate]);

  const handleRegenerate = useCallback(() => {
    autoRenewed.current = null;
    onRegenerate();
  }, [onRegenerate]);

  // ─────────── QR geometriyasi ───────────

  const qrWrapRef = useRef<HTMLDivElement>(null);
  const [modules, setModules] = useState(29);
  const [modulePx, setModulePx] = useState(8);

  /** Mavjud kenglikdan butun modul o'lchovini hisoblaydi. */
  const recalc = useCallback(() => {
    const vw = typeof window === "undefined" ? 420 : window.innerWidth;
    // antd ≤767px da `.ant-modal{max-width:calc(100vw - 16px)}` beradi.
    const modalWidth = Math.min(MODAL_MAX_WIDTH, vw - 16);
    const usable = modalWidth - CONTENT_PADDING * 2;
    // Quiet zone ham shu kenglikdan chiqadi: modul × (modullar + 2×4).
    const px = Math.floor(usable / (modules + QUIET_ZONE_MODULES * 2));
    setModulePx(Math.max(MIN_MODULE_PX, Math.min(MAX_MODULE_PX, px)));
  }, [modules]);

  useEffect(() => {
    recalc();
    window.addEventListener("resize", recalc);
    return () => window.removeEventListener("resize", recalc);
  }, [recalc]);

  /**
   * Modul sonini SVG `viewBox`idan o'qiymiz — u token uzunligiga bog'liq va
   * qattiq yozilsa token formati o'zgarganda hisob jimgina buzilardi.
   */
  useEffect(() => {
    if (!session) return;
    const svg = qrWrapRef.current?.querySelector("svg");
    const viewBox = svg?.getAttribute("viewBox");
    const n = Number(viewBox?.split(" ")[2]);
    if (Number.isFinite(n) && n > 0 && n !== modules) setModules(n);
  }, [session, modules]);

  const qrSize = modulePx * modules;
  const quietZone = modulePx * QUIET_ZONE_MODULES;

  // ─────────── Ekran uyqusi ───────────

  useEffect(() => {
    if (!open || !session) return;
    const nav = navigator as NavigatorWithWakeLock;
    if (!nav.wakeLock) return;

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = () => {
      if (cancelled || document.visibilityState !== "visible") return;
      void nav.wakeLock
        ?.request("screen")
        .then((s) => {
          if (cancelled) void s.release().catch(() => {});
          else sentinel = s;
        })
        .catch(() => {});
    };

    acquire();
    // Brauzer fonga o'tganda qulfni O'ZI bo'shatadi — qaytganda qayta olamiz.
    document.addEventListener("visibilitychange", acquire);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      void sentinel?.release().catch(() => {});
    };
  }, [open, session]);

  const showingQr =
    Boolean(session) && !expired && !inHandover && !closed;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={MODAL_MAX_WIDTH}
      // ⚠️ Chetga tasodifiy tegish ruxsatni YO'Q QILMASIN.
      maskClosable={false}
      styles={{
        content: {
          padding: CONTENT_PADDING,
          // `dvh` — mobil brauzerda URL bar hisobga olinadi (`vh` emas).
          maxHeight: "94dvh",
          overflowY: "auto",
        },
        // Avto-yorqinlik uchun OQ sath (dark mode'da ham). Burchak —
        // tungi rejimda oq «karta» bo'lib ko'rinadi (dizayn «MkReturnsModal»).
        ...(showingQr ? { body: { background: "#ffffff", borderRadius: 10 } } : {}),
      }}
      title={
        <span className="flex items-center gap-2.5 pr-8 text-base font-bold tracking-[-0.01em] text-bp-text max-md:text-[17px]">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-bp-ok-soft text-bp-ok md:size-auto md:bg-transparent"
          >
            <ShieldCheck className="size-[18px] md:size-5" />
          </span>
          {t("consentTitle")}
        </span>
      }
    >
      {loading && !session ? (
        <div className="flex flex-col items-center gap-3 py-10 text-bp-muted">
          <Loader2 className="size-6 animate-spin text-bp-brand-ink" />
          {t("consentPreparing")}
        </div>
      ) : !session ? (
        <div className="py-8 text-center text-bp-muted">
          {t("consentNotCreated")}
        </div>
      ) : inHandover || closed ? (
        /*
          ⚠️ QR BU YERDA KO'RSATILMAYDI — u allaqachon ISHLATILGAN.
          Avval ekran o'zgarmasdi: market yaroqsiz QR'ni ko'rsatib turardi,
          xodim esa «muddati tugagan» xatosini olardi va ikkisi bir-birini
          aylanib yurardi.
        */
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          {inHandover ? (
            <>
              <span className="relative flex size-16 items-center justify-center">
                <span className="absolute size-16 animate-ping rounded-full bg-bp-ok/25" />
                <span className="relative flex size-16 items-center justify-center rounded-full bg-bp-ok-soft">
                  <PackageCheck className="size-8 text-bp-ok" />
                </span>
              </span>
              <div className="flex flex-col gap-1">
                <p className="m-0 text-base font-bold text-bp-text">
                  {t("consentUsedTitle")}
                </p>
                <p className="m-0 text-sm text-bp-muted">
                  {t("consentUsedBody")}
                </p>
              </div>
              {/* Xodimning 10 daqiqalik oynasi — market ham ko'rib tursin. */}
              <span className="inline-flex h-9 items-center gap-1.5 rounded-bp-pill bg-bp-ok-soft px-3.5 text-base font-semibold tabular-nums text-bp-ok">
                <Timer className="size-4" />
                {formatMmSs(status?.seconds_left ?? 0)}
              </span>
              {Number(status?.handed_over_count ?? 0) > 0 && (
                <span className="text-sm font-semibold text-bp-ok">
                  {t("consentHandedSoFar", {
                    count: Number(status?.handed_over_count ?? 0),
                  })}
                </span>
              )}
            </>
          ) : (
            <>
              {pinBlocked ? (
                <span className="flex size-16 items-center justify-center rounded-full bg-bp-bad-soft">
                  <ShieldAlert className="size-8 text-bp-bad" />
                </span>
              ) : Number(status?.awaiting_count ?? 0) === 0 ? (
                <span className="flex size-16 items-center justify-center rounded-full bg-bp-ok-soft">
                  <PackageCheck className="size-8 text-bp-ok" />
                </span>
              ) : (
                <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub">
                  <ShieldCheck className="size-8 text-bp-faint" />
                </span>
              )}
              <div className="flex flex-col gap-1">
                <p
                  className={`m-0 text-base font-bold ${
                    pinBlocked
                      ? "text-bp-bad"
                      : "text-bp-text"
                  }`}
                >
                  {pinBlocked
                    ? t("consentPinBlockedTitle")
                    : Number(status?.awaiting_count ?? 0) === 0
                      ? t("consentAllHandedTitle")
                      : t("consentDoneTitle")}
                </p>
                <p className="m-0 text-sm text-bp-muted">
                  {pinBlocked
                    ? t("consentPinBlockedBody")
                    : Number(status?.awaiting_count ?? 0) === 0
                      ? t("consentAllHandedBody")
                      : t("consentDoneBody")}
                </p>
              </div>
              {Number(status?.handed_over_count ?? 0) > 0 && (
                <span className="text-sm font-semibold text-bp-ok">
                  {t("consentHandedSoFar", {
                    count: Number(status?.handed_over_count ?? 0),
                  })}
                </span>
              )}
              {/* Posilka qolmasa yangi QR MA'NOSIZ — tugma berilmaydi. */}
              {Number(status?.awaiting_count ?? 0) > 0 && (
                <Button
                  type="primary"
                  size="large"
                  className="mt-1 font-semibold! enabled:shadow-bp-brand! max-md:h-12! max-md:text-[15px]!"
                  icon={<RefreshCw className="size-4" />}
                  loading={loading}
                  onClick={handleRegenerate}
                  block
                >
                  {t("consentNew")}
                </Button>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 py-3">
          {/* Telefonda balandlik tanqis — tushuntirish faqat kengroq ekranda. */}
          <p
            className={`m-0 hidden px-3 text-center text-[13px] sm:block ${
              showingQr ? "text-slate-600" : "text-bp-muted"
            }`}
          >
            {t("consentShowToStaff")}
          </p>

          <div
            ref={qrWrapRef}
            className={`rounded-bp-card bg-white transition-opacity ${
              expired ? "opacity-20" : "opacity-100"
            }`}
            // ⚠️ QUIET ZONE — modul o'lchovidan hisoblangan (4 modul).
            style={{ padding: quietZone, lineHeight: 0 }}
          >
            <QRCode
              value={session.qr_token}
              size={qrSize}
              level="M"
              bgColor="#ffffff"
              fgColor="#000000"
              // Modul chetlari kulrang bo'lib ketmasin (antialiasing).
              shapeRendering="crispEdges"
              style={{ display: "block" }}
            />
          </div>

          {!expired && (
            <p
              className={`m-0 inline-flex items-center gap-1.5 px-3 text-center text-xs ${
                showingQr ? "text-slate-500" : "text-bp-muted"
              }`}
            >
              <Sun className="size-3.5 shrink-0" />
              {t("brightnessHint")}
            </p>
          )}

          <div
            className={`mx-3 self-stretch rounded-bp-card px-2.5 py-2.5 text-center ${
              showingQr ? "bg-slate-100" : "bg-bp-sub"
            }`}
          >
            <div
              className={`text-xs uppercase tracking-[0.08em] ${
                showingQr ? "text-slate-600" : "text-bp-muted"
              }`}
            >
              {t("pinFallbackLabel")}
            </div>
            <div
              className={`font-mono text-[30px] font-bold leading-tight tracking-[0.25em] ${
                expired
                  ? "text-bp-faint line-through"
                  : showingQr
                    ? "text-gray-900"
                    : "text-bp-text"
              }`}
            >
              {session.pin}
            </div>
          </div>

          {expired ? (
            <div className="flex w-full flex-col items-center gap-2 px-3">
              <span className="text-sm font-semibold text-bp-danger">
                {t("consentExpired")}
              </span>
              <Button
                type="primary"
                size="large"
                className="font-semibold! enabled:shadow-bp-brand! max-md:h-12! max-md:text-[15px]!"
                icon={<RefreshCw className="size-4" />}
                loading={loading}
                onClick={handleRegenerate}
                block
              >
                {t("consentNew")}
              </Button>
            </div>
          ) : (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-bp-pill bg-amber-100 px-3 text-base font-semibold tabular-nums text-amber-800">
              <Timer className="size-4" />
              {formatMmSs(left)}
            </span>
          )}

          <p
            className={`m-0 hidden px-3 text-center text-xs sm:block ${
              showingQr ? "text-slate-500" : "text-bp-muted"
            }`}
          >
            {t("consentValidFor", {
              count: session.awaiting_count,
              // Eski server javobida bo'lmasligi mumkin — avvalgi 10 daqiqa.
              minutes: session.handover_minutes ?? 10,
            })}
          </p>
          {/* Market QR'ni ikkinchi xodimga ham ko'rsatishga urinmasin. */}
          <p
            className={`m-0 hidden px-3 text-center text-xs sm:block ${
              showingQr ? "text-slate-500" : "text-bp-muted"
            }`}
          >
            {t("consentSingleUseHint")}
          </p>
        </div>
      )}
    </Modal>
  );
}

export default memo(ConsentModal);
