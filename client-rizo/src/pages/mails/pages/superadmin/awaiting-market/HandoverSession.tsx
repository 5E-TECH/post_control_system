import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Button, Checkbox, Modal, Select } from "antd";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  FileSignature,
  FileText,
  KeyRound,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  QrCode,
  ShieldCheck,
  Timer,
  User,
} from "../../../../../shared/ui/icons";
import {
  ADMIN_BULK_REASON_KEYS,
  ADMIN_BULK_REASON_OTHER,
  ADMIN_BULK_REASONS,
  type AdminBulkReason,
  MANUAL_OVERRIDE_REASON_KEYS,
  MANUAL_OVERRIDE_REASONS,
  type AwaitingOrder,
  type ManualOverride,
  releaseHandoverBeacon,
  useMarketHandover,
  type HandoverAuthorization,
} from "../../../../../shared/api/hooks/useMarketHandover";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { useManifestScanner } from "../../../../../shared/hooks/useManifestScanner";
import {
  MARKET_QR_PREFIX,
  useMarketQrScanner,
} from "../../../../../shared/hooks/useMarketQrScanner";
import { formatPhone } from "../../../../../shared/helpers/formatPhone";
import ScanFeedback, {
  type ScanFeedbackState,
} from "../../../../../shared/components/scan-feedback";
import { summarizeProducts } from "../../../../../shared/lib/orderProducts";
import PinInput from "../../../../../shared/components/pin-input";
import { normalizeQrToken } from "../../../../../shared/helpers/normalizeQrToken";
import {
  playScanError,
  playScanSuccess,
} from "../../../../../shared/helpers/scanSound";
import { BASE_URL } from "../../../../../shared/const";
import type { RootState } from "../../../../../app/store";
import {
  formatMmSs,
  useSecondsCountdown,
} from "../../../../../shared/hooks/useSecondsCountdown";
import {
  formatMoment,
  returnAgeTone,
} from "../../../../../shared/lib/returnStage";
import ReplacementBadge from "../../../../../shared/components/replacement-badge";
import {
  buildManualOverrides,
  canHandOverManual,
  missingReasonIds,
} from "./handover.logic";
import {
  Card,
  IconTile,
  TABLE,
  TONE_SOFT,
  cx,
} from "../../../../../shared/ui/bp";

/**
 * «Okean» ko'rinish bo'laklari (dizayn «HandoverSession»): holat yorlig'i
 * 22 px pill; jadval katagi 12–14 px; asosiy tugma (`bp-primary`) qatordagi
 * «Topshirish» va PIN «Tasdiqlash» uchun; offline akt maydonlari telefonda
 * 48 px / 16 px shrift.
 */
const CHIP =
  "inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold";
const CELL = "px-4 py-3.5";
const PRIMARY =
  "bp-primary bp-focus inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 font-semibold shadow-bp-brand transition-colors hover:bg-bp-primary-hover active:bg-bp-primary-press disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg disabled:shadow-none";
const OFF_INPUT =
  "h-10 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-sm text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-12 max-md:text-base";
const OFF_LABEL = "mb-1.5 block text-xs font-semibold text-bp-muted";
const OFF_ICON =
  "pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-bp-faint";

/**
 * Manifest — marketning BUTUN navbati (`getAllAwaitingOrders`, 1000 gacha).
 *
 * ⚠️ Skaner har skanni xotiradagi ro'yxatdan ~0ms da tekshiradi, shuning
 * uchun navbat BIR MARTA to'liq yuklanadi. Avval bitta 200 talik sahifa
 * edi: 422 ta posilkali marketda 222 tasi ko'rinmas va offline aktga
 * tanlab bo'lmas edi (production, 2026-12-08).
 */
/** Market PIN uzunligi — server `createConsent` bilan AYNI. */
const PIN_LENGTH = 6;

const money = (n?: number | null) =>
  `${Number(n ?? 0).toLocaleString("uz-UZ")} so'm`;

/** Yosh bo'yicha rang. Sinflar LITERAL (Tailwind shablondan sinf yasamaydi). */
/** Desktop skeleton — `order-view` dagi naqsh. */
const TableRowSkeleton = () => (
  <tr className="animate-pulse border-t border-bp-border">
    {[...Array(9)].map((_, i) => (
      <td key={i} className={CELL}>
        <div className="h-3.5 w-full rounded-md bg-bp-skel" />
      </td>
    ))}
  </tr>
);

/** Mobil skeleton. */
const MobileCardSkeleton = () => (
  <div className="flex animate-pulse flex-col gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 p-3">
    <div className="flex items-center gap-2.5">
      <div className="size-5 rounded-md bg-bp-skel" />
      <div className="h-4 w-20 rounded-md bg-bp-skel" />
      <div className="h-4 flex-1 rounded-md bg-bp-skel" />
    </div>
    <div className="grid grid-cols-2 gap-2">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-3 rounded-md bg-bp-skel" />
      ))}
    </div>
  </div>
);

/**
 * MARKETGA TOPSHIRISH SESSIYASI.
 *
 * Oqim: market QR'ini APPARAT SKANER o'qiydi (sahifaga kirgan zahoti aktiv,
 * tugma bosish SHART EMAS) → 10 daqiqalik ruxsat → posilkalarni skanerlab
 * partiya-partiya topshirish → «Yakunlash».
 *
 * ⚠️ IKKI SKANER, BIRI AKTIV: ruxsat ochilmaguncha faqat market-QR
 * tinglovchisi, ochilgandan keyin faqat posilka manifesti ishlaydi. Ikkisi
 * bir vaqtda yoqilsa ayni skan ikki marta ishlanardi.
 *
 * ⚠️ RUXSAT SAHIFAGA BOG'LANGAN: har 30 s heartbeat, chiqishda yopiladi.
 * Market ketgandan keyin ruxsat amalda qolsa «market ruxsat berdi» dalili
 * ishonchini yo'qotadi.
 *
 * ⚠️ ELCHI FRONTENDIDAGI IKKI NUQSON ATAYLAB TAKRORLANMAYDI: (1) QR
 * o'qilgach BARCHA buyurtma avtomatik tanlanmaydi — faqat jismonan
 * skanerlangani; (2) taymer ko'rinadi.
 */
function HandoverSession() {
  const { marketId = "" } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation("marketReturns");
  const { handleApiError, handleSuccess, handleWarning } = useApiNotification();
  const {
    getAllAwaitingOrders,
    resolveAwaitingByToken,
    scan,
    heartbeat,
    complete,
    finish,
    offlineHandover,
    adminHandoverAll,
  } = useMarketHandover();
  /**
   * «Hammasini topshirish» FAQAT superadmin uchun — server ham
   * `@AcceptRoles(SUPERADMIN)` bilan tekshiradi, bu yerda faqat tugma
   * yashiriladi.
   */
  const isSuperadmin =
    useSelector((s: RootState) => s.roleSlice.role) === "superadmin";

  const [auth, setAuth] = useState<HandoverAuthorization | null>(null);
  const [pin, setPin] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  /**
   * SHU SESSIYADA TOPSHIRILGANLAR.
   *
   * ⚠️ «Tanlangan» EMAS, TOPSHIRILGAN: skan serverga darhol yuboriladi
   * va muvaffaqiyatli javobdan KEYIN shu to'plamga qo'shiladi. Ya'ni
   * ro'yxatdan chiqqan posilka — haqiqatan yopilgan posilka, ekrandagi
   * vaqtinchalik belgi emas.
   */
  const [handedIds, setHandedIds] = useState<Set<string>>(new Set());
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [handedInSession, setHandedInSession] = useState(0);
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [offlineForm, setOfflineForm] = useState({
    representative_name: "",
    representative_phone: "",
    reason: "",
  });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkForm, setBulkForm] = useState<{
    reason: AdminBulkReason | null;
    comment: string;
  }>({ reason: null, comment: "" });
  const bulkCommentRequired = bulkForm.reason === ADMIN_BULK_REASON_OTHER;
  const bulkValid =
    bulkForm.reason !== null &&
    (!bulkCommentRequired || bulkForm.comment.trim().length >= 5);

  const { data, isLoading, refetch } = getAllAwaitingOrders(marketId);
  // ⚠️ `useMemo` SHART: `data?.orders ?? []` har renderda YANGI massiv beradi
  // va pastdagi `manifest` useMemo'sini har renderda qayta hisoblashga
  // majburlardi (200 posilkada sezilarli).
  const orders = useMemo(() => data?.orders ?? [], [data]);

  /**
   * RO'YXATDA FAQAT HALI SKANERLANMAGANLAR.
   *
   * ⚠️ NEGA. Xodim qo'lida 150 posilka bor va har birini o'qitadi.
   * Skanerlangani ro'yxatda QOLSA, u har safar «qaysinisini
   * o'qitdim?» deb butun ro'yxatni ko'zdan kechirishga majbur bo'ladi
   * — aynan shu sabab posilkalar ikki marta o'qitilardi. `today-orders`
   * da bu masala allaqachon shunday hal qilingan: topilgani ro'yxatdan
   * CHIQIB KETADI va qolgani KAMAYIB boradi, ya'ni ro'yxat uzunligi
   * «yana nechta qoldi» degan javobga aylanadi.
   *
   * ⚠️ QO'LDA belgilangan (yorlig'i yirtilgan) qatorlar QOLADI: ularda
   * sabab tanlash majburiy va u ko'rinib turishi kerak.
   */
  const pending = useMemo(
    () => orders.filter((o) => !handedIds.has(o.id)),
    [orders, handedIds],
  );
  /**
   * Topshirilganlar — SNAPSHOT, `orders` dan hosila EMAS.
   *
   * ⚠️ NEGA. Ro'yxat qayta so'ralganda (masalan skaner manifestdan
   * tashqaridagi posilkani topib `refetch` chaqirganda) topshirilgan
   * qatorlar serverdan KELMAYDI — ular endi navbatda emas. Hosila
   * ro'yxat o'sha zahoti BO'SHAB qolardi va xodim nimani topshirganini
   * tekshira olmasdi. Shuning uchun muvaffaqiyatli javobdan keyin
   * qatorning nusxasi saqlanadi.
   */
  const [handed, setHanded] = useState<AwaitingOrder[]>([]);
  /** Topshirilganlar bloki ochiqmi (tekshirib ko'rish uchun). */
  const [showHanded, setShowHanded] = useState(false);
  const total = Number(data?.total ?? 0);

  // ─────────────────── Ruxsat oynasi va heartbeat ───────────────────

  const left = useSecondsCountdown(auth?.remaining_seconds, auth?.session_id);

  /**
   * ⚠️ IKKINCHI HIMOYA QATLAMI (production nuqsoni, 2026-10-06).
   *
   * Bu effekt `left <= 0` bo'lsa ruxsatni o'chiradi. Sanoq hooki yangi
   * sessiya uchun ESKI qiymatni (0) qaytargan bir renderda ham shu shart
   * rost bo'lib, PIN kiritilgan yoki QR skanerlangan ZAHOTI ruxsat
   * o'chardi va «ruxsat tugadi» chiqardi — tasdiqlash umuman ishlamasdi.
   *
   * Hook tuzatildi (`useSecondsCountdown` endi qiymatni saqlamaydi), ammo
   * bu yerda ham qo'riqlanadi: HAR YANGI sessiya uchun birinchi baho
   * O'TKAZIB YUBORILADI. Sanoq endi boshlangan bo'lsa u tugagan bo'lishi
   * MUMKIN EMAS, shuning uchun bu shart hech qanday haqiqiy muddatni
   * yo'qotmaydi — tugashni keyingi tiklar baribir ushlaydi.
   */
  const expiryArmedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!auth) {
      expiryArmedFor.current = null;
      return;
    }
    if (expiryArmedFor.current !== auth.session_id) {
      expiryArmedFor.current = auth.session_id;
      return;
    }
    if (left <= 0) {
      setAuth(null);
      handleWarning(t("toastExpiredTitle"), t("toastExpiredBody"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth, left]);

  useEffect(() => {
    if (!auth) return;
    const token = auth.authorization_token;
    const everyMs =
      Math.max(5, Number(auth.heartbeat_interval_seconds || 30)) * 1000;

    /**
     * ⚠️ BITTA XATO RUXSATNI O'LDIRMAYDI.
     *
     * Avval `onError: () => setAuth(null)` edi: BITTA o'tkinchi tarmoq
     * uzilishi yoki 502 butun topshirishni bekor qilardi — xodim
     * posilkalarni skanerlab bo'lib, «Topshirish» bosganda ruxsat
     * yo'qligini bilardi va hammasini boshidan boshlashga majbur edi.
     * Holbuki SERVER bunday emas: heartbeat 30 s da bir ketadi, server
     * esa 60 s sabr qiladi, ya'ni bitta o'tkazib yuborilgan tik hali
     * sessiyani yopmaydi. Klient serverdan QATTIQROQ bo'lishi mantiqsiz.
     *
     * Endi ikki holat AJRATILADI:
     *   · 4xx (401/403/404) — server ANIQ «bu ruxsat yo'q» dedi →
     *     darhol tozalanadi, aks holda xodim har bosishda xato olardi;
     *   · tarmoq / 5xx — vaqtinchalik. Ketma-ket IKKI marta
     *     muvaffaqiyatsiz bo'lsagina tozalanadi (≈60 s — serverning
     *     o'z sabr oynasi bilan bir xil).
     */
    let consecutiveFailures = 0;

    const id = setInterval(() => {
      heartbeat.mutate(token, {
        onSuccess: () => {
          consecutiveFailures = 0;
        },
        onError: (err) => {
          const status = (err as { response?: { status?: number } })?.response
            ?.status;
          const sessionGone =
            status === 401 || status === 403 || status === 404;
          consecutiveFailures += 1;
          if (sessionGone || consecutiveFailures >= 2) {
            setAuth(null);
          }
        },
      });
    }, everyMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.authorization_token]);

  const authRef = useRef<HandoverAuthorization | null>(null);
  authRef.current = auth;
  useEffect(() => {
    const close = () => {
      const token = authRef.current?.authorization_token;
      if (token) releaseHandoverBeacon(BASE_URL, token);
    };
    window.addEventListener("beforeunload", close);
    return () => {
      window.removeEventListener("beforeunload", close);
      close();
    };
  }, []);

  // ─────────────────────── Ruxsat ochish ───────────────────────

  const authorize = useCallback(
    (body: { qr_token?: string; pin?: string }) => {
      scan.mutate(
        { ...body, market_id: marketId },
        {
          onSuccess: (res) => {
            setAuth(res);
            setPin("");
            setHandedInSession(0);
            // Ovoz — xodim ekranga qaramasdan ham ruxsat ochilganini bilsin.
            playScanSuccess();
            flashMarket("info", t("toastConsentOpened"));
            handleSuccess(t("toastConsentOpened"), t("toastScanParcels"));
          },
          onError: (err) => {
            /**
             * ⚠️ MAYDON TOZALANADI. Xato kod maydonda qolib ketardi:
             * ramka qizil, ichida esa ayni yaroqsiz raqamlar — xodim
             * ularni qo'lda o'chirishi kerak bo'lardi va «Tasdiqlash»
             * ayni xato kodni QAYTA yuborib, serverdagi 5 urinish
             * chegarasini bekorga yeyardi.
             */
            setPin("");
            playScanError();
            flashMarket("error", t("toastConsentFailedScan"));
            handleApiError(err, t("toastConsentFailedScan"));
          },
        },
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marketId],
  );

  /**
   * MARKET QR SKANERI JAVOBI — KO'K.
   *
   * ⚠️ Posilka skanidan RANG bilan ajratiladi: market ruxsati butunlay
   * BOSHQA turdagi hodisa (sessiya ochiladi), yashil bo'lsa xodim uni
   * «yana bitta posilka topildi» deb o'qirdi.
   */
  const [marketFeedback, setMarketFeedback] = useState<ScanFeedbackState>({
    show: false,
    type: "info",
  });
  const flashMarket = useCallback(
    (type: ScanFeedbackState["type"], message: string) => {
      setMarketFeedback({ show: true, type, message });
      setTimeout(() => setMarketFeedback({ show: false, type }), 900);
    },
    [],
  );

  /**
   * MARKET QR SKANERI — sahifaga kirgan zahoti aktiv, TUGMA YO'Q.
   * Faqat ruxsat ochilmagan paytda ishlaydi.
   */
  useMarketQrScanner({
    enabled: !auth && !scan.isPending,
    onMarketToken: (token) => authorize({ qr_token: token }),
    onForeignToken: () => {
      playScanError();
      flashMarket("error", t("toastNotMarketQrTitle"));
      handleWarning(t("toastNotMarketQrTitle"), t("toastNotMarketQrBody"));
    },
  });

  // ─────────────────────── Posilka skaneri ───────────────────────

  const manifest = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of orders) {
      if (o.qr_code_token) map.set(normalizeQrToken(o.qr_code_token), o.id);
    }
    return map;
  }, [orders]);

  /** `handOver` ichidan joriy ro'yxatga murojaat — stale closure'siz. */
  const ordersRef = useRef<AwaitingOrder[]>([]);
  ordersRef.current = orders;
  const handedRef = useRef<Set<string>>(new Set());
  handedRef.current = handedIds;

  /**
   * ═════════ SKAN = TOPSHIRISH ═════════
   *
   * ⚠️ PARTIYA TUGMASI YO'Q — VA BU ATAYLAB. Avval skanerlangani
   * to'planib turardi va xodim oxirida «Marketga topshirish (N)» ni
   * bosardi. Bu ortiqcha qadam edi: skan qilindi — demak posilka
   * xodim qo'lida va marketga berildi. Tugma faqat XATOGA joy
   * qoldirardi: xodim uni bosmasdan sahifadan chiqsa yoki ruxsat
   * oynasi tugasa, o'nlab skan BEKORGA ketardi va hammasini boshidan
   * o'qitishga to'g'ri kelardi.
   *
   * Loyihada bu naqsh allaqachon bor: yangi buyurtma skanerlanadi va
   * DARHOL pochtaga biriktirilib ro'yxatdan chiqadi.
   *
   * ⚠️ Serverda ketma-ket so'rovlar XAVFSIZ: `resolveActiveSession`
   * sessiya qatorini `pessimistic_write` bilan qulflaydi, ya'ni
   * parallel `complete` lar navbatga tushadi va `handed_over_count`
   * yo'qolgan yangilanish bermaydi.
   */
  const handOver = useCallback(
    (ids: string[], overrides: ManualOverride[] = []) => {
      const token = authRef.current?.authorization_token;
      if (!token || ids.length === 0) return;
      complete.mutate(
        {
          market_id: marketId,
          order_ids: ids,
          authorization_token: token,
          manual_overrides: overrides,
        },
        {
          onSuccess: (res) => {
            // Ro'yxatdan CHIQARISH — server tasdiqlagandan KEYIN.
            const doneIds = res.order_ids ?? ids;
            setHandedIds((prev) => {
              const next = new Set(prev);
              doneIds.forEach((id) => next.add(id));
              return next;
            });
            // Tekshirish ro'yxati uchun nusxa — refetch'dan omon qoladi.
            setHanded((prev) => {
              const known = new Set(prev.map((o) => o.id));
              const added = ordersRef.current.filter(
                (o) => doneIds.includes(o.id) && !known.has(o.id),
              );
              return added.length ? [...prev, ...added] : prev;
            });
            setHandedInSession((n) => n + Number(res.handed_over ?? ids.length));
            // Qo'lda belgilangani topshirildi — tanlovdan chiqariladi.
            setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
          },
          onError: (err) => {
            // ⚠️ Qator RO'YXATDA QOLADI: topshirilmagan posilka ekrandan
            // yo'qolsa xodim uni o'tkazib yuborardi.
            // ⚠️ Skaner posilkani ro'yxatdan topgani uchun beep allaqachon
            // chalingan — server rad etganini XATO ovozi aytsin.
            playScanError();
            flashMarket("error", t("toastHandoverFailed"));
            handleApiError(err, t("toastHandoverFailed"));
          },
        },
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marketId],
  );

  /**
   * Skaner posilkani topdi — DARHOL topshiramiz.
   *
   * ⚠️ Hook `setSelectedIds` shaklidagi setter kutadi; biz undan faqat
   * QO'SHILGAN id'larni ajratib olamiz va tanlovga yozmasdan to'g'ridan
   * to'g'ri `handOver` ga uzatamiz.
   */
  const setSelectedFromScanner = useCallback<
    Dispatch<SetStateAction<string[]>>
  >(
    (updater) => {
      const next = typeof updater === "function" ? updater([]) : updater;
      const fresh = next.filter((id) => !handedRef.current.has(id));
      if (fresh.length) handOver(fresh);
    },
    [handOver],
  );

  // ⚠️ So'rov QATLAMI hookda — sahifa `api` ni to'g'ridan-to'g'ri chaqirmaydi.
  const resolveMiss = useCallback(
    (token: string) => resolveAwaitingByToken(marketId, token),
    [resolveAwaitingByToken, marketId],
  );

  const { visualFeedback } = useManifestScanner({
    manifest,
    resolveMiss,
    setSelectedIds: setSelectedFromScanner,
    onMissResolved: refetch,
    resetKey: marketId,
    enabled: Boolean(auth),
  });

  // ─────────────────────────── Amallar ───────────────────────────

  /**
   * QO'LDA belgilanganlar — yorlig'i yirtilgan posilkalar.
   *
   * ⚠️ `selectedIds` endi FAQAT shular: skanerlangani tanlovga umuman
   * tushmaydi, u darhol topshiriladi.
   */
  const manualIds = selectedIds;
  const missingReasons = useMemo(
    () => missingReasonIds(manualIds, reasons),
    [manualIds, reasons],
  );

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
    setReasons({});
  }, []);

  /** Bitta qo'lda belgilangan posilkani sababi bilan topshirish. */
  const handOverManual = useCallback(
    (id: string) => {
      if (!canHandOverManual({ authorized: true, reason: reasons[id] })) return;
      handOver([id], buildManualOverrides([id], reasons));
    },
    [handOver, reasons],
  );

  const finishSession = useCallback(() => {
    if (!auth) return;
    finish.mutate(auth.authorization_token, {
      onSuccess: () => {
        setAuth(null);
        clearSelection();
        handleSuccess(
          t("toastFinishedTitle"),
          handedInSession > 0
            ? t("toastFinishedBody", { count: handedInSession })
            : t("toastSessionClosed"),
        );
      },
      onError: () => setAuth(null),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth, handedInSession]);

  const submitOffline = useCallback(() => {
    if (selectedIds.length === 0) return;
    offlineHandover.mutate(
      { market_id: marketId, order_ids: selectedIds, ...offlineForm },
      {
        onSuccess: (res) => {
          handleSuccess(
            t("toastOfflineTitle"),
            t("parcelsCount", { count: res.handed_over }),
          );
          setOfflineOpen(false);
          clearSelection();
          setOfflineForm({
            representative_name: "",
            representative_phone: "",
            reason: "",
          });
          void refetch();
        },
        onError: (err) => handleApiError(err, t("toastOfflineFailed")),
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketId, selectedIds, offlineForm]);

  /**
   * SUPERADMIN: butun navbatni bitta sabab bilan yopish.
   *
   * `expected_count` — ekrandagi `total`. Shu orada boshqa xodim nimanidir
   * topshirgan bo'lsa server 409 qaytaradi, mutation esa ro'yxatni
   * yangilaydi — superadmin yangi sonni ko'rib qayta tasdiqlaydi.
   */
  const submitBulk = useCallback(() => {
    if (!bulkForm.reason || total === 0) return;
    const comment = bulkForm.comment.trim();
    adminHandoverAll.mutate(
      {
        market_id: marketId,
        reason: bulkForm.reason,
        ...(comment ? { comment } : {}),
        expected_count: total,
      },
      {
        onSuccess: (res) => {
          handleSuccess(
            t("toastBulkTitle"),
            t("parcelsCount", { count: res.handed_over }),
          );
          setBulkOpen(false);
          clearSelection();
          setBulkForm({ reason: null, comment: "" });
        },
        onError: (err) => handleApiError(err, t("toastBulkFailed")),
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketId, bulkForm, total]);

  const toggle = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  // ─────────────────────────── Ko'rinish ───────────────────────────


  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* ─────── Sarlavha ─────── */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="large"
          className="shrink-0"
          icon={<ArrowLeft className="size-[18px]" />}
          onClick={() => navigate("/awaiting-market")}
        />
        <IconTile icon={<PackageCheck />} tone="gradient" size="lg" />
        <div className="min-w-0 flex-[1_1_180px]">
          <h1 className="m-0 truncate text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
            {t("handoverTitle")}
          </h1>
          <p className="m-0 text-[13px] text-bp-muted">
            {t("atCenterParcels", { count: total })}
            {total > orders.length && !isLoading
              ? ` · ${t("onScreenLimit", { count: orders.length })}`
              : ""}
            {handedInSession > 0
              ? ` · ${t("handedThisSession", { count: handedInSession })}`
              : ""}
          </p>
        </div>

        <Button
          size="large"
          className="ml-auto"
          icon={<FileSignature className="size-4" />}
          disabled={selectedIds.length === 0 || Boolean(auth)}
          onClick={() => setOfflineOpen(true)}
          title={
            auth ? t("offlineActDisabledHint") : t("offlineActHint")
          }
        >
          {t("offlineAct")}
        </Button>
        {isSuperadmin && (
          <Button
            size="large"
            danger
            icon={<ShieldCheck className="size-4" />}
            disabled={total === 0 || Boolean(auth)}
            onClick={() => setBulkOpen(true)}
            title={auth ? t("offlineActDisabledHint") : t("bulkHandoverHint")}
          >
            {t("bulkHandover", { count: total })}
          </Button>
        )}
      </div>

      {/* ─────── Ruxsat holati — INGICHKA chiziq ─────── */}
      {/*
        ⚠️ Ilgari bu ikki holat BALAND karta edi va 1080p ekranda ro'yxatdan
        atigi bir-ikki posilka ko'rinardi. Xodimga ish boshlangach RO'YXAT
        kerak, chaqiriq emas — shuning uchun marketplace qabulidagi ixcham
        naqsh: bitta ingichka qator.
      */}
      {!auth ? (
        <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2.5 rounded-bp-card border border-bp-warn/40 bg-bp-warn-soft px-4 py-2.5 text-bp-warn">
          <span className="inline-flex items-center gap-2">
            <span className="relative flex size-[18px] shrink-0 items-center justify-center">
              <span className="absolute inline-flex size-[18px] animate-ping rounded-full bg-bp-warn opacity-30" />
              <QrCode className="relative size-[18px]" />
            </span>
            <span className="text-sm font-semibold">
              {t("scannerReadyMarketQr")}
            </span>
            {scan.isPending && (
              <Loader2 className="size-3.5 animate-spin" />
            )}
          </span>

          {/* Ajratgich: telefonda gorizontal, kattaroq ekranda tik. */}
          <span className="h-px basis-full bg-current opacity-40 md:h-5 md:w-px md:basis-auto" />

          <span className="flex basis-full flex-wrap items-center gap-x-2.5 gap-y-2 md:inline-flex md:basis-auto">
            <span className="basis-full text-xs md:basis-auto">
              {t("orPin")}
            </span>
            <PinInput
              className="min-w-0 max-md:flex-1 max-md:[&_input]:h-12 max-md:[&_input]:w-full"
              value={pin}
              onChange={setPin}
              // Fokus PIN maydonida bo'lsa skaner belgilari shu yerga
              // tushadi — ularni PIN deb yemasdan ruxsat ochishga
              // yo'naltiramiz (aks holda har skan soxta PIN urinishi edi).
              scannerPrefix={MARKET_QR_PREFIX}
              onScannedToken={(raw) => {
                const token = normalizeQrToken(raw);
                if (token.startsWith(MARKET_QR_PREFIX)) {
                  authorize({ qr_token: token });
                }
              }}
              // To'lgan zahoti yuboriladi; tugma faqat qayta urinish uchun.
              onComplete={(digits) => authorize({ pin: digits })}
              disabled={scan.isPending}
              // Maydon tozalangani uchun `pin.length` ga tayanib
              // bo'lmaydi — xato yorlig'i so'nggi urinish natijasidan.
              invalid={scan.isError && pin.length === 0}
              length={PIN_LENGTH}
            />
            <button
              type="button"
              disabled={pin.length !== PIN_LENGTH || scan.isPending}
              onClick={() => authorize({ pin })}
              className={cx(PRIMARY, "h-11 rounded-bp-ctl px-4 text-sm max-md:h-12")}
            >
              {scan.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <KeyRound className="size-4" />
              )}
              {t("confirm")}
            </button>
          </span>

          <span className="ml-auto text-xs">
            {t("marketShouldPressCta")}
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2.5 rounded-bp-card border border-bp-ok/40 bg-bp-ok-soft px-4 py-2.5 text-bp-ok">
          <span className="inline-flex items-center gap-2">
            <span className="relative flex size-[18px] shrink-0 items-center justify-center">
              <span className="absolute inline-flex size-[18px] animate-ping rounded-full bg-bp-ok opacity-30" />
              <QrCode className="relative size-[18px]" />
            </span>
            <span className="text-sm font-semibold">
              {t("scannerReadyParcels")}
            </span>
          </span>

          <span
            className={`inline-flex h-[26px] items-center gap-1.5 rounded-bp-pill px-2.5 text-sm font-bold tabular-nums ${
              left < 60
                ? "animate-pulse bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
            }`}
            title={t("expiresInHint")}
          >
            <Timer className="size-3.5" />
            {formatMmSs(left)}
          </span>

          {handedInSession > 0 && (
            <span className="text-xs">
              {t("handedThisSession", { count: handedInSession })}
            </span>
          )}

          <Button
            size="middle"
            className="ml-auto max-md:h-11!"
            onClick={finishSession}
            loading={finish.isPending}
          >
            {t("finish")}
          </Button>
        </div>
      )}
      {/*
        ─────── Skaner javobi — BUTUN EKRANLI ───────

        ⚠️ Avval bu ro'yxat tepasidagi kichik rangli qator edi va xodim
        uni KO'RMASDI: skanerlaganda ko'z POSILKADA bo'ladi, ekranda
        emas. Natijada ayni yorliq ikki marta o'qitilardi yoki o'tkazib
        yuborilardi. `today-orders` / `courier-bulk` naqshi bo'yicha
        butun ekranli overlay — rang masofadan ham ko'rinadi.

        ko'k = market ruxsati ochildi · yashil = posilka topildi
        sariq = allaqachon skanerlangan · qizil = topilmadi/xato
      */}
      <ScanFeedback state={marketFeedback.show ? marketFeedback : visualFeedback} />

      {/* ─────── Ro'yxat sarlavhasi ─────── */}
      <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2 text-[13px] text-bp-muted">
        <span className="inline-flex items-center gap-1.5">
          <Package className="size-4" />
          {t("parcelsCount", { count: orders.length })}
        </span>
        {handedInSession > 0 && (
          <span className="inline-flex items-center gap-1.5 text-bp-ok">
            <PackageCheck className="size-4" />
            {t("handedThisSession", { count: handedInSession })}
          </span>
        )}
        {selectedIds.length > 0 && (
          <>
            {manualIds.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-orange-700 dark:text-orange-300">
                <AlertTriangle className="size-4" />
                {t("manualCount", { count: manualIds.length })}
              </span>
            )}
            <button
              type="button"
              className="ml-auto cursor-pointer text-bp-faint underline transition-colors hover:text-bp-text max-md:min-h-11"
              onClick={clearSelection}
            >
              {t("clearSelection")}
            </button>
          </>
        )}
      </div>

      {/* ─────── Skanerlanganlar (yig'iladigan) ─────── */}
      {/*
        ⚠️ O'CHIRILMAYDI, YASHIRILADI. Xodim topshirishdan oldin
        «nimani o'qitdim?» deb tekshira olishi kerak va xato skanni
        qaytara olishi shart — aks holda butun tanlovni tozalashdan
        boshqa yo'l qolmasdi.
      */}
      {handed.length > 0 && (
        <div className="rounded-bp-card border border-bp-ok/40 bg-bp-ok-soft text-bp-ok">
          <button
            type="button"
            onClick={() => setShowHanded((v: boolean) => !v)}
            className="bp-focus flex w-full cursor-pointer items-center gap-2 rounded-bp-card px-4 py-2.5 text-left max-md:min-h-11"
            title={t("handedBlockHint")}
          >
            <CheckCircle2 className="size-4 shrink-0" />
            <span className="text-sm font-semibold">
              {t("handedBlock", { count: handed.length })}
            </span>
            <ChevronDown
              className={`ml-auto size-4 transition-transform ${
                showHanded ? "rotate-180" : ""
              }`}
            />
          </button>

          {showHanded && (
            <ul className="m-0 max-h-56 list-none overflow-y-auto border-t border-bp-ok/40 px-4 pb-3 pt-2">
              {handed.map((o) => (
                <li
                  key={o.id}
                  className="flex items-center gap-2.5 py-0.5 text-[13px]"
                >
                  <span className="tabular-nums text-bp-muted">
                    #{o.order_number}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-bp-text">
                    {o.customer_name || "—"}
                  </span>
                  {/* ⚠️ «Qaytarish» YO'Q: server qatorni allaqachon
                      YOPGAN (CLOSED). Tugma qo'ysak u yolg'on va'da
                      bo'lardi — ro'yxat faqat TEKSHIRISH uchun. */}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ─────── Posilkalar ─────── */}
      {/*
        Ko'rinish loyihaning ro'yxat naqshini ko'chiradi: mobilda karta
        (`lg:hidden`), desktopda jadval (`hidden lg:block`, Okean jadval
        sarlavhasi, skeleton, bo'sh holat).

        ⚠️ IKKI KO'RINISH BIR XIL TANLOV HOLATINI boshqaradi (`selectedIds`)
        — skaner qaysi ko'rinishda ishlayotganidan qat'i nazar.
      */}

      {/* Mobil: karta (telefonda 1 ustun, planshetda 2 ustun — dizayn
          «HandoverSessionTab»: 9 ustunli jadval 768 ga sig'maydi). */}
      <div className="flex flex-col gap-2.5 rounded-bp-card border border-bp-border bg-bp-card p-3 shadow-bp-card md:grid md:grid-cols-2 md:items-start lg:hidden">
        {isLoading ? (
          [...Array(4)].map((_, i) => <MobileCardSkeleton key={i} />)
        ) : pending.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 px-6 py-12 text-center md:col-span-2">
            <span className="flex size-14 items-center justify-center rounded-full bg-bp-ok-soft text-bp-ok">
              <ShieldCheck className="size-[26px]" />
            </span>
            <p className="m-0 text-[15px] font-bold text-bp-text">
              {t("noneLeft")}
            </p>
          </div>
        ) : (
          pending.map((o, index) => {
            const checked = selectedIds.includes(o.id);
            // Tanlangan HAR qator qo'lda belgilangan: skan tanlovga tushmaydi.
            const manual = checked;
            return (
              <div
                key={o.id}
                /*
                  ⚠️ BUTUN KARTA BOSILADI. antd Checkbox 20px — telefonda
                  teginish nishoni sifatida kichik (44px talab). Loyihadagi
                  naqsh (refused-mail-detail): karta `onClick` bilan
                  almashtiradi, checkbox esa faqat vizual.
                */
                onClick={() => auth && toggle(o.id)}
                className={`flex flex-col gap-2.5 rounded-bp-in border p-3 pb-3.5 transition-colors ${
                  auth ? "cursor-pointer" : ""
                } ${
                  manual
                    ? "border-orange-200 bg-orange-100/70 dark:border-orange-500/30 dark:bg-orange-500/15"
                    : checked
                      ? "border-green-200 bg-green-50 dark:border-green-500/30 dark:bg-green-500/10"
                      : "border-bp-border bg-bp-card-2"
                }`}
              >
                {/* Belgilash zonasi 44 px (dizayn), ism yonida. */}
                <div className="-my-2.5 -ml-2.5 flex items-start gap-1">
                  <span
                    className="flex size-11 shrink-0 items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Checkbox
                      checked={checked}
                      onChange={() => toggle(o.id)}
                      /* ⚠️ `disabled={!auth}` OLIB TASHLANDI — u OFFLINE
                         AKT yo'lini butunlay o'lik qilardi: akt ruxsat
                         YO'Q paytda yoziladi, lekin belgilab bo'lmasa
                         `selectedIds` bo'sh qolib tugma hech qachon
                         faollashmasdi. */
                    />
                  </span>
                  {/* ISM birinchi, yorliq raqami OSTIDA kichikroq. */}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-2.5">
                    <span className="block truncate text-[15px] font-semibold text-bp-text">
                      <span className="font-medium text-bp-faint">
                        {index + 1}.
                      </span>{" "}
                      {o.customer_name || "—"}
                    </span>
                    <span className="flex items-center gap-2 text-xs tabular-nums text-bp-muted">
                      #{o.order_number}
                      <ReplacementBadge order={o} />
                    </span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2.5">
                  {/* ⚠️ TELEFON KATTA — qatorni ko'z bilan solishtirishda
                      kichik shrift xato beradi. */}
                  {o.customer_phone && (
                    <a
                      href={`tel:${o.customer_phone}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap text-[15px] font-semibold tabular-nums text-bp-brand-ink"
                    >
                      <Phone className="size-4 shrink-0 text-bp-ok" />
                      {formatPhone(o.customer_phone)}
                    </a>
                  )}
                  <span className="ml-auto flex flex-col items-end gap-0.5 tabular-nums">
                    <span className="whitespace-nowrap font-semibold text-bp-text">
                      {money(o.total_price)}
                    </span>
                    <span className="text-xs text-bp-faint">
                      {t("pcs", {
                        count: Number(o.product_quantity ?? 0),
                      })}
                    </span>
                  </span>
                </div>

                {(o.region_name || o.district_name) && (
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-bp-text">
                    <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                    {[o.region_name, o.district_name]
                      .filter(Boolean)
                      .join(", ")}
                    <span className="text-bp-faint">
                      ·{" "}
                      {o.where_deliver === "center"
                        ? t("deliverCenter")
                        : t("deliverAddress")}
                    </span>
                  </span>
                )}

                  {/* MAHSULOT — «2 dona» o'rniga NIMA ekani. */}
                  {(() => {
                    const p = summarizeProducts(o.items, o.product_quantity);
                    return (
                      <span
                        className="flex min-w-0 items-center gap-1.5 text-[13px] text-bp-text"
                        title={p.nameless ? t("noProductName") : p.fullText}
                      >
                        <Package className="size-3.5 shrink-0 text-bp-faint" />
                        <span className="truncate">
                          {p.nameless
                            ? t("pcs", { count: p.totalQuantity })
                            : p.visible
                                .map((it) => `${it.name} x${it.quantity}`)
                                .join(", ")}
                          {p.hiddenCount > 0 &&
                            ` ${t("moreProducts", { count: p.hiddenCount })}`}
                        </span>
                      </span>
                    );
                  })()}

                {/* Yorliqlar qatori; qo'lda belgilanganda sabab va
                    «Topshirish» `order` bilan qator ostiga, to'liq enida. */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-bp-border pt-2.5">
                  <span
                    className={`${CHIP} tabular-nums ${returnAgeTone(o.age_days)}`}
                    title={t("ageHint")}
                  >
                    {t("days", { count: o.age_days })}
                  </span>
                  {o.escalated && (
                    <span className={cx(CHIP, TONE_SOFT.red)}>
                      <AlertTriangle className="size-3" />
                      {t("overdue")}
                    </span>
                  )}
                  {checked && !manual && (
                    <span className={cx(CHIP, TONE_SOFT.green)}>
                      <CheckCircle2 className="size-3" />
                      {t("scanned")}
                    </span>
                  )}
                  {manual && (
                    <>
                      <span className={cx(CHIP, TONE_SOFT.orange)}>
                        <AlertTriangle className="size-3" />
                        {t("notScanned")}
                      </span>
                      <Select
                        onClick={(e) => e.stopPropagation()}
                        size="large"
                        placeholder={t("chooseReason")}
                        value={reasons[o.id]}
                        onChange={(v) =>
                          setReasons((r) => ({ ...r, [o.id]: v as string }))
                        }
                        className="order-1 mt-1 w-full min-w-0 basis-full"
                        status={reasons[o.id] ? undefined : "error"}
                        options={MANUAL_OVERRIDE_REASONS.map((r) => ({
                          // ⚠️ `value` TARJIMA QILINMAYDI — server `@IsIn`.
                          value: r,
                          label: t(MANUAL_OVERRIDE_REASON_KEYS[r]),
                        }))}
                      />
                      {/* ⚠️ QATOR DARAJASIDA topshiriladi: xodim qaysi
                          posilka NEGA qo'lda o'tganini ko'rib turadi. */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handOverManual(o.id);
                        }}
                        disabled={
                          !canHandOverManual({
                            authorized: Boolean(auth),
                            reason: reasons[o.id],
                          }) || complete.isPending
                        }
                        title={
                          reasons[o.id] ? undefined : t("manualNeedsReason")
                        }
                        className={cx(PRIMARY, "order-2 h-11 basis-full rounded-bp-ctl px-4 text-sm")}
                      >
                        {t("handOverRow")}
                      </button>
                    </>
                  )}
                  {/* Markazga qabul — jadvaldagi ustun, kartada o'ngda. */}
                  <span className="ml-auto text-xs tabular-nums text-bp-muted">
                    {formatMoment(o.center_received_at)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop: jadval */}
      <Card className="hidden overflow-hidden lg:block">
        <div className={TABLE.wrap}>
          <table className={TABLE.table}>
            <thead>
              <tr className={TABLE.headRow}>
                <th className={cx(TABLE.th, "w-12")} />
                <th className="h-10 w-10 whitespace-nowrap px-2 font-semibold">
                  {t("colIndex")}
                </th>
                <th className={cx(TABLE.th, "min-w-[180px]")}>
                  {t("colCustomer")}
                </th>
                <th className={TABLE.th}>
                  {t("colPhone")}
                </th>
                <th className={cx(TABLE.th, "min-w-[140px]")}>
                  {t("colAddress")}
                </th>
                <th
                  className={cx(TABLE.th, "min-w-[160px]")}
                  title={t("productsHint")}
                >
                  {t("colProduct")}
                </th>
                <th className={cx(TABLE.th, "text-right")}>
                  {t("colPrice")}
                </th>
                <th className={TABLE.th}>
                  {t("colReceived")}
                </th>
                <th className={cx(TABLE.th, "min-w-[260px]")}>
                  {t("colScanStatus")}
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                [...Array(8)].map((_, i) => <TableRowSkeleton key={i} />)
              ) : pending.length === 0 ? (
                <tr className="border-t border-bp-border">
                  <td colSpan={9} className="px-6 py-12 text-center">
                    <span className="mx-auto mb-2.5 flex size-14 items-center justify-center rounded-full bg-bp-ok-soft text-bp-ok">
                      <ShieldCheck className="size-[26px]" />
                    </span>
                    <p className="m-0 text-[15px] font-bold text-bp-text">
                      {t("noneLeft")}
                    </p>
                  </td>
                </tr>
              ) : (
                pending.map((o, index) => {
                  const checked = selectedIds.includes(o.id);
                  // Tanlangan HAR qator qo'lda belgilangan: skan tanlovga tushmaydi.
            const manual = checked;
                  return (
                    <tr
                      key={o.id}
                      onClick={() => auth && toggle(o.id)}
                      className={`border-t border-bp-border align-top transition-colors ${auth ? "cursor-pointer" : ""} ${
                        manual
                          ? "bg-orange-100/70 dark:bg-orange-500/15"
                          : checked
                            ? "bg-green-50 dark:bg-green-500/10"
                            : "hover:bg-bp-row-hover"
                      }`}
                    >
                      <td
                        className={CELL}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Checkbox
                          checked={checked}
                          onChange={() => toggle(o.id)}
                          /* ⚠️ Offline akt uchun ruxsatSIZ ham belgilanadi. */
                        />
                      </td>
                      {/* Tartib raqami — yorliq raqami ism OSTIDA turadi. */}
                      <td className="px-2 py-3.5 tabular-nums text-bp-faint">
                        {index + 1}
                      </td>
                      <td className={CELL}>
                        <div className="flex min-w-0 flex-col items-start gap-0.5">
                          <span className="block truncate font-semibold text-bp-text">
                            {o.customer_name || "—"}
                          </span>
                          <span className="text-xs tabular-nums text-bp-muted">
                            #{o.order_number}
                          </span>
                          <ReplacementBadge order={o} className="mt-0.5" />
                        </div>
                      </td>
                      {/* ⚠️ TELEFON KATTA: xodim topshirishdan oldin mijozga
                          emas, MARKETga tekshirish uchun o'qiydi — qatorni
                          ko'z bilan solishtirishda kichik shrift xato beradi.
                          `stopPropagation` — bosilganda qator TANLANMASIN. */}
                      <td
                        className={cx(CELL, "whitespace-nowrap")}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {o.customer_phone ? (
                          <a
                            href={`tel:${o.customer_phone}`}
                            className="text-[15px] font-semibold tabular-nums text-bp-brand-ink hover:underline"
                          >
                            {formatPhone(o.customer_phone)}
                          </a>
                        ) : (
                          <span className="text-bp-faint">—</span>
                        )}
                      </td>
                      <td className={cx(CELL, "text-[13px] text-bp-muted")}>
                        <div className="font-medium text-bp-text">
                          {o.region_name || "—"}
                        </div>
                        <div className="text-xs text-bp-muted">
                          {o.district_name || "—"}
                        </div>
                        <div className="text-xs text-bp-faint">
                          {o.where_deliver === "center"
                            ? t("deliverCenter")
                            : t("deliverAddress")}
                        </div>
                      </td>
                      {/* MAHSULOT — xodim ham qaysi molni berayotganini ko'radi. */}
                      <td className={cx(CELL, "max-w-[190px] text-[13px]")}>
                        {(() => {
                          const p = summarizeProducts(
                            o.items,
                            o.product_quantity,
                          );
                          if (p.nameless) {
                            return (
                              <span
                                className="text-bp-faint"
                                title={t("noProductName")}
                              >
                                {t("pcs", { count: p.totalQuantity })}
                              </span>
                            );
                          }
                          return (
                            <div className="min-w-0" title={p.fullText}>
                              {p.visible.map((it) => (
                                <div
                                  key={it.name}
                                  className="truncate text-bp-text"
                                >
                                  {it.name}
                                  <span className="ml-1 text-xs text-bp-muted">
                                    x{it.quantity}
                                  </span>
                                </div>
                              ))}
                              {p.hiddenCount > 0 && (
                                <div className="text-xs text-bp-muted">
                                  {t("moreProducts", { count: p.hiddenCount })}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className={cx(CELL, TABLE.num, "font-semibold text-bp-text")}>
                        <div>{money(o.total_price)}</div>
                        <div className="text-xs font-normal text-bp-faint">
                          {t("pcs", {
                            count: Number(o.product_quantity ?? 0),
                          })}
                        </div>
                      </td>
                      <td className={cx(CELL, "min-w-[84px] text-[13px] tabular-nums text-bp-muted")}>
                        {formatMoment(o.center_received_at)}
                      </td>
                      <td className={CELL}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`${CHIP} tabular-nums ${returnAgeTone(o.age_days)}`}
                            title={t("ageHint")}
                          >
                            {t("days", { count: o.age_days })}
                          </span>
                          {o.escalated && (
                            <span className={cx(CHIP, TONE_SOFT.red)}>
                              <AlertTriangle className="size-3" />
                              {t("overdue")}
                            </span>
                          )}
                          {checked && !manual && (
                            <span className={cx(CHIP, TONE_SOFT.green)}>
                              <CheckCircle2 className="size-3" />
                              {t("scanned")}
                            </span>
                          )}
                          {manual && (
                            <>
                              <span className={cx(CHIP, TONE_SOFT.orange)}>
                                <AlertTriangle className="size-3" />
                                {t("notScanned")}
                              </span>
                              <Select
                                onClick={(e) => e.stopPropagation()}
                                size="middle"
                                placeholder={t("chooseReason")}
                                value={reasons[o.id]}
                                onChange={(v) =>
                                  setReasons((r) => ({
                                    ...r,
                                    [o.id]: v as string,
                                  }))
                                }
                                className="min-w-[176px]"
                                status={reasons[o.id] ? undefined : "error"}
                                options={MANUAL_OVERRIDE_REASONS.map((r) => ({
                                  // ⚠️ `value` TARJIMA QILINMAYDI.
                                  value: r,
                                  label: t(MANUAL_OVERRIDE_REASON_KEYS[r]),
                                }))}
                              />
                              {/* ⚠️ QATOR DARAJASIDA topshiriladi: xodim qaysi
                                  posilka NEGA qo'lda o'tganini ko'rib turadi. */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handOverManual(o.id);
                                }}
                                disabled={
                                  !canHandOverManual({
                                    authorized: Boolean(auth),
                                    reason: reasons[o.id],
                                  }) || complete.isPending
                                }
                                title={
                                  reasons[o.id] ? undefined : t("manualNeedsReason")
                                }
                                className={cx(PRIMARY, "h-8 rounded-bp-seg px-3 text-xs")}
                              >
                                {t("handOverRow")}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
      {/* ─────── Pastdagi yopishqoq panel ─────── */}
      {selectedIds.length > 0 && (
        /*
          ⚠️ MOBIL NAV USTIDA. Mobil navigatsiya `fixed bottom-0 z-50` va
          ~60px baland, DOM'da bu paneldan KEYIN render bo'ladi — ya'ni
          `bottom-0` + past z-index bo'lsa tugma telefonda nav ostida qolib
          BOSILMAYDI. Loyihadagi to'g'ri naqsh: `max-[650px]:bottom-20`
          (courier-bulk, AiFinanceChat).

          «Okean» qobig'ida panel `sticky bottom-3` — asosiy karta (`main`)
          skroll oynasining pastida yopishadi; `main` telefonda pastki
          menyudan yuqorida tugaydi, shuning uchun panel menyu ostida
          qolmaydi (eski `fixed` + `max-[650px]` 650–767 px da qolardi).
        */
        <div className="sticky bottom-3 z-[4] rounded-bp-card border border-bp-border bg-bp-card px-4 py-3 shadow-bp-pop md:px-5">
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2">
            <span className="text-[15px] font-bold tabular-nums text-bp-text">
              {t("selectedCount", { count: selectedIds.length })}
            </span>
            {missingReasons.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-bp-danger">
                <AlertTriangle className="size-4" />
                {t("reasonNeededCount", { count: missingReasons.length })}
              </span>
            )}
            {!auth && (
              <span className="text-sm text-bp-warn">
                {t("waitingConsent")}
              </span>
            )}
            {/*
              ⚠️ «Marketga topshirish (N)» TUGMASI OLIB TASHLANDI.
              Skan qilindi — demak posilka xodim qo'lida va marketga
              berildi; tugma ortiqcha qadam va XATOGA joy edi (bosmasdan
              chiqib ketilsa o'nlab skan bekorga ketardi). Qo'lda
              belgilangan qatorlar esa O'Z qatoridagi tugma bilan,
              sababi bilan birga topshiriladi.
            */}
            <span className="ml-auto text-sm text-bp-muted">
              {t("scanToHandOver")}
            </span>
          </div>
        </div>
      )}

      {/* ─────── Offline akt ─────── */}
      <Modal
        open={offlineOpen}
        onCancel={() => setOfflineOpen(false)}
        onOk={submitOffline}
        okText={t("offlineSubmit")}
        confirmLoading={offlineHandover.isPending}
        okButtonProps={{
          disabled:
            offlineForm.representative_name.trim().length < 3 ||
            offlineForm.representative_phone.trim().length < 7 ||
            offlineForm.reason.trim().length < 5,
        }}
        title={
          <span className="flex items-center gap-3 pr-6">
            <IconTile icon={<FileSignature />} tone="amber" />
            {t("offlineModalTitle")}
          </span>
        }
        // Pastki tugmalar: kompyuterda 40 px, telefonda (pastki varaqa)
        // to'liq enida 48 px, asosiy amal tepada.
        className="[&_.ant-modal-footer_.ant-btn]:h-10! [&_.ant-modal-footer_.ant-btn]:px-4! [&_.ant-modal-footer_.ant-btn]:font-semibold! max-md:[&_.ant-modal-footer]:flex max-md:[&_.ant-modal-footer]:flex-col-reverse max-md:[&_.ant-modal-footer]:gap-2.5 max-md:[&_.ant-modal-footer_.ant-btn]:ms-0! max-md:[&_.ant-modal-footer_.ant-btn]:h-12! max-md:[&_.ant-modal-footer_.ant-btn]:w-full!"
      >
        <p className="mb-4 mt-1 text-[13px] leading-normal text-bp-muted">
          {t("offlineModalHint")}
        </p>
        {/* ⚠️ YORLIQLAR SHART. Avval uch maydon faqat placeholder bilan
            turardi: xodim yozishni boshlagach nima so'ralganini ko'rmay
            qolardi, akt esa HISOBOTGA kiradi — vakil ismi noto'g'ri
            yozilsa topshirish dalili yo'qoladi. */}
        <div className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="rep-name" className={OFF_LABEL}>
              {t("repName")} <span className="text-bp-danger">*</span>
            </label>
            <div className="relative">
              <User className={OFF_ICON} />
              <input
                id="rep-name"
                type="text"
                placeholder={t("repName")}
                value={offlineForm.representative_name}
                onChange={(e) =>
                  setOfflineForm((f) => ({
                    ...f,
                    representative_name: e.target.value,
                  }))
                }
                className={OFF_INPUT}
              />
            </div>
          </div>

          <div>
            <label htmlFor="rep-phone" className={OFF_LABEL}>
              {t("repPhone")} <span className="text-bp-danger">*</span>
            </label>
            <div className="relative">
              <Phone className={OFF_ICON} />
              <input
                id="rep-phone"
                // Telefonda raqamli klaviatura; `type=tel` harf ham qabul
                // qiladi (ba'zi vakillar «+998 (90)» ko'rinishida yozadi).
                type="tel"
                inputMode="tel"
                placeholder="+998 90 123 45 67"
                value={offlineForm.representative_phone}
                onChange={(e) =>
                  setOfflineForm((f) => ({
                    ...f,
                    representative_phone: e.target.value,
                  }))
                }
                className={OFF_INPUT}
              />
            </div>
          </div>

          <div>
            <label htmlFor="offline-reason" className={OFF_LABEL}>
              {t("offlineReason")} <span className="text-bp-danger">*</span>
            </label>
            <div className="relative">
              <FileText className="pointer-events-none absolute left-3 top-3 size-4 text-bp-faint max-md:top-3.5" />
              <textarea
                id="offline-reason"
                rows={2}
                placeholder={t("offlineReason")}
                value={offlineForm.reason}
                onChange={(e) =>
                  setOfflineForm((f) => ({ ...f, reason: e.target.value }))
                }
                className="min-h-[64px] w-full resize-y rounded-bp-ctl border border-bp-line bg-bp-card py-2 pl-10 pr-3.5 text-sm text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:min-h-[72px] max-md:py-3 max-md:text-base"
              />
            </div>
          </div>

          <div className="rounded-bp-in bg-bp-warn-soft px-3 py-2.5 text-xs font-medium text-bp-warn">
            {t("offlineWillHand", { count: selectedIds.length })}
          </div>
        </div>
      </Modal>

      {/* ─────── Superadmin: hammasini bitta sabab bilan topshirish ─────── */}
      <Modal
        open={bulkOpen}
        onCancel={() => setBulkOpen(false)}
        onOk={submitBulk}
        okText={t("bulkSubmit", { count: total })}
        confirmLoading={adminHandoverAll.isPending}
        okButtonProps={{ danger: true, disabled: !bulkValid || total === 0 }}
        title={
          <span className="flex items-center gap-3 pr-6">
            <IconTile icon={<ShieldCheck />} tone="red" />
            {t("bulkModalTitle")}
          </span>
        }
        className="[&_.ant-modal-footer_.ant-btn]:h-10! [&_.ant-modal-footer_.ant-btn]:px-4! [&_.ant-modal-footer_.ant-btn]:font-semibold! max-md:[&_.ant-modal-footer]:flex max-md:[&_.ant-modal-footer]:flex-col-reverse max-md:[&_.ant-modal-footer]:gap-2.5 max-md:[&_.ant-modal-footer_.ant-btn]:ms-0! max-md:[&_.ant-modal-footer_.ant-btn]:h-12! max-md:[&_.ant-modal-footer_.ant-btn]:w-full!"
      >
        <p className="mb-4 mt-1 text-[13px] leading-normal text-bp-muted">
          {t("bulkModalHint")}
        </p>
        <div className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="bulk-reason" className={OFF_LABEL}>
              {t("bulkReason")} <span className="text-bp-danger">*</span>
            </label>
            <Select
              id="bulk-reason"
              size="large"
              className="w-full"
              placeholder={t("bulkReasonPlaceholder")}
              value={bulkForm.reason ?? undefined}
              onChange={(v: AdminBulkReason) =>
                setBulkForm((f) => ({ ...f, reason: v }))
              }
              options={ADMIN_BULK_REASONS.map((r) => ({
                // ⚠️ `value` TARJIMA QILINMAYDI — server `@IsIn`.
                value: r,
                label: t(ADMIN_BULK_REASON_KEYS[r]),
              }))}
            />
          </div>

          <div>
            <label htmlFor="bulk-comment" className={OFF_LABEL}>
              {t("bulkComment")}{" "}
              {bulkCommentRequired && <span className="text-bp-danger">*</span>}
            </label>
            <textarea
              id="bulk-comment"
              rows={2}
              maxLength={150}
              placeholder={
                bulkCommentRequired
                  ? t("bulkCommentRequired")
                  : t("bulkCommentOptional")
              }
              value={bulkForm.comment}
              onChange={(e) =>
                setBulkForm((f) => ({ ...f, comment: e.target.value }))
              }
              className="min-h-[64px] w-full resize-y rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 py-2 text-sm text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:min-h-[72px] max-md:py-3 max-md:text-base"
            />
          </div>

          <div className="rounded-bp-in bg-bp-bad-soft px-3 py-2.5 text-xs font-medium text-bp-bad">
            {t("bulkWillHand", { count: total })}
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default memo(HandoverSession);
