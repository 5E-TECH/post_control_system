import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Zap,
  Camera,
  ScanLine,
  XCircle,
  Clock,
  CheckCircle2,
  Loader2,
  AlertCircle,
  RotateCcw,
  CheckCircle,
  AlertTriangle,
  ChevronDown,
} from "../../shared/ui/icons";
import { Modal } from "antd";
import { Button, Card, IconTile, cx } from "../../shared/ui/bp";
import { useTranslation } from "react-i18next";
import CourierCameraScanner from "../../shared/components/courier-camera-scanner";
import CourierDeadlineBanner from "../../shared/components/CourierDeadlineBanner";
import { useOrder } from "../../shared/api/hooks/useOrder";
import { useApiNotification } from "../../shared/hooks/useApiNotification";
import { normalizeQrToken } from "../../shared/helpers/normalizeQrToken";

type Order = {
  id: string;
  qr_code_token: string;
  total_price: number;
  status: string;
  created_at?: string | number;
  customer?: { name?: string; phone_number?: string };
  district?: { name?: string };
  market?: { name?: string };
};

type ScanMode = "cancel" | "keep";
type FlashKind = "cancel" | "keep" | "warning" | "error" | null;

const STORAGE_KEY = "courier-bulk-scan-state";

/*
 * «Okean» ko'rinishi (dizayn «CourierBulk»): uch ma'no rangi — bekor (rose),
 * ertaga (amber), sotildi (emerald). Yorug' rejimda faol tugma to'la rangli,
 * tungi rejimda och fon + rangli chegara. Klasslar LITERAL — Tailwind
 * shablon ifodasidan klass yasay olmaydi.
 */
const SOLID = {
  cancel:
    "bg-rose-600 text-white shadow-md shadow-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300 dark:shadow-none dark:ring-[1.5px] dark:ring-inset dark:ring-rose-300",
  keep: "bg-amber-600 text-white shadow-md shadow-amber-500/20 dark:bg-amber-500/15 dark:text-amber-300 dark:shadow-none dark:ring-[1.5px] dark:ring-inset dark:ring-amber-300",
} as const;
const SOFT = {
  cancel: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  keep: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  sell: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
} as const;
const INK = {
  cancel: "text-rose-700 dark:text-rose-300",
  keep: "text-amber-800 dark:text-amber-300",
  sell: "text-emerald-700 dark:text-emerald-300",
} as const;
const DOT = {
  cancel: "bg-rose-600 dark:bg-rose-300",
  keep: "bg-amber-600 dark:bg-amber-300",
  sell: "bg-emerald-600 dark:bg-emerald-300",
} as const;
/** Tasdiqlash / natija oynasidagi qator: belgi + nom chapda, son o'ngda. */
const SUM_ROW =
  "flex min-h-12 items-center justify-between gap-2.5 rounded-bp-in px-3 py-2.5";
const SUM_LABEL =
  "flex items-center gap-2 text-sm font-semibold [&_svg]:size-4 [&_svg]:shrink-0";
const SUM_VALUE = "bp-num text-right text-sm font-bold";
/** Telefonda pastki varaqa tugmalari — chiziq bilan ajratilgan, to'liq enli. */
const DLG_FOOT =
  "flex flex-col-reverse gap-2.5 max-md:-mx-4 max-md:border-t max-md:border-bp-border max-md:px-4 max-md:pt-3 md:flex-row md:justify-end";
const DLG_BTN = "w-full md:h-10 md:w-auto md:px-4 md:text-sm md:[&_svg]:size-4";
const DLG_CLS =
  "md:[&_.ant-modal-content]:rounded-2xl! md:[&_.ant-modal-content]:p-6!";

/*
 * «Barcha belgilarni tozalaysizmi?» (dizayn «CourierBulkDlgResetMob»):
 * statik `Modal.confirm` ConfigProvider mavzusini olmaydi — ko'rinish
 * tokenlar bilan shu yerda. Telefonda tugmalar to'liq enli, amal tepada.
 */
const RESET_CONFIRM_CLS = cx(
  "[font-family:inherit]!",
  "md:[&_.ant-modal-content]:rounded-2xl! md:[&_.ant-modal-content]:p-6!",
  "[&_.ant-modal-content]:bg-bp-card! [&_.ant-modal-content]:shadow-bp-pop!",
  "[&_.ant-modal-confirm-body]:items-center!",
  "[&_.ant-modal-confirm-title]:text-[17px]! [&_.ant-modal-confirm-title]:font-bold! [&_.ant-modal-confirm-title]:leading-snug! [&_.ant-modal-confirm-title]:text-bp-text!",
  "[&_.ant-modal-confirm-btns]:mt-5! [&_.ant-btn]:h-10! [&_.ant-btn]:rounded-bp-ctl! [&_.ant-btn]:px-4! [&_.ant-btn]:font-semibold! [&_.ant-btn]:shadow-none!",
  "[&_.ant-btn-default:not(.ant-btn-dangerous)]:border-bp-line! [&_.ant-btn-default:not(.ant-btn-dangerous)]:bg-bp-card! [&_.ant-btn-default:not(.ant-btn-dangerous)]:text-bp-text!",
  "[&_.ant-btn-default:not(.ant-btn-dangerous):hover]:border-bp-line-hover! [&_.ant-btn-default:not(.ant-btn-dangerous):hover]:bg-bp-strip!",
  "[&_.ant-btn-dangerous]:border-transparent! [&_.ant-btn-dangerous]:bg-bp-danger-fill! [&_.ant-btn-dangerous]:text-white! [&_.ant-btn-dangerous:hover]:bg-bp-danger-hover!",
  "max-md:[&_.ant-modal-confirm-btns]:flex! max-md:[&_.ant-modal-confirm-btns]:flex-col-reverse! max-md:[&_.ant-modal-confirm-btns]:gap-2.5",
  "max-md:[&_.ant-btn]:m-0! max-md:[&_.ant-btn]:h-12! max-md:[&_.ant-btn]:w-full max-md:[&_.ant-btn]:text-[15px]!",
);

const formatPrice = (n: number) =>
  new Intl.NumberFormat("uz-UZ").format(Math.round(n || 0));

// "+998 XX XXX XX XX" — kompakt formatda telefon raqam ko'rinishi
const formatPhone = (raw?: string | null): string => {
  if (!raw) return "—";
  let digits = String(raw).replace(/\D/g, "");
  if (digits.startsWith("998")) digits = digits.slice(3);
  digits = digits.slice(0, 9);
  if (digits.length === 0) return "—";
  const m = digits.match(/^(\d{1,2})(\d{0,3})(\d{0,2})(\d{0,2})$/);
  if (!m) return `+998 ${digits}`;
  return `+998 ${[m[1], m[2], m[3], m[4]].filter(Boolean).join(" ")}`;
};

// Buyurtma yaratilgan sanani qisqa ko'rinishda chiqaramiz: "30.04 21:50"
// (eng kompakt — kun.oy soat:daqiqa, joriy yil bo'lsa yil yo'q)
const formatShortDate = (timestamp?: string | number): string => {
  if (!timestamp) return "";
  const d = new Date(Number(timestamp));
  if (isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const yearPart =
    d.getFullYear() === new Date().getFullYear()
      ? ""
      : `.${String(d.getFullYear()).slice(2)}`;
  return `${dd}.${mm}${yearPart} ${hh}:${min}`;
};

// ============ AUDIO ENGINE ============
// Cancel / Keep / Warning — Web Audio sintezator (har xil frekans bilan farqlanadigan beep'lar).
// Error — tizimning umumiy error.mp3 fayli (today-orders va global-scannerdagi bilan bir xil).
const BASE_URL = import.meta.env.BASE_URL || "/";

let errorAudio: HTMLAudioElement | null = null;
if (typeof window !== "undefined") {
  try {
    errorAudio = new Audio(`${BASE_URL}sound/error.mp3`);
    errorAudio.volume = 1.0;
    errorAudio.load();
  } catch {}
}

class BeepEngine {
  private ctx: AudioContext | null = null;

  private getCtx(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    try {
      const Ctx =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playOne(freq: number, dur: number, volume: number, delayMs = 0) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const trigger = () => {
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.01);
        gain.gain.linearRampToValueAtTime(0, now + dur);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      } catch {}
    };
    if (delayMs <= 0) trigger();
    else setTimeout(trigger, delayMs);
  }

  play(kind: "cancel" | "keep" | "warning") {
    if (kind === "cancel") {
      this.playOne(660, 0.12, 0.3);
    } else if (kind === "keep") {
      this.playOne(1100, 0.1, 0.3);
    } else if (kind === "warning") {
      this.playOne(500, 0.15, 0.3);
    }
  }
}

const beepEngine = new BeepEngine();

const playSound = (kind: "cancel" | "keep" | "warning" | "error") => {
  if (kind === "error") {
    try {
      if (errorAudio) {
        errorAudio.currentTime = 0;
        errorAudio.play().catch(() => {});
      }
    } catch {}
  } else {
    beepEngine.play(kind);
  }
};

interface BatchProgress {
  isProcessing: boolean;
  type: "cancel" | "sell" | null;
  current: number;
  total: number;
  successCount: number;
  failedCount: number;
}

const CourierBulkPage = () => {
  const { t } = useTranslation("courierBulk");
  const {
    getCourierOrders,
    findOrderByQrToken,
    bulkSellOrders,
    bulkCancelOrders,
  } = useOrder();
  const { handleApiError } = useApiNotification();

  // Server enum statusini i18n key'ga moslash
  const translateStatus = (s?: string) =>
    s ? t(`status_${s}` as any, { defaultValue: s }) : t("status_unknown" as any, { defaultValue: "?" });

  const { data, isLoading, refetch } = getCourierOrders({
    status: "waiting",
    fetchAll: true,
  });
  const allOrders: Order[] = useMemo(() => data?.data?.data || [], [data]);

  const [cancelIds, setCancelIds] = useState<Set<string>>(new Set());
  const [keepIds, setKeepIds] = useState<Set<string>>(new Set());
  const [scanMode, setScanMode] = useState<ScanMode>("cancel");
  /**
   * TELEFON KAMERASI BILAN SKANERLASH.
   *
   * ⚠️ Busiz bu sahifa FAQAT hardware (USB/Bluetooth) skaner bilan ishlardi:
   * global `keypress` tinglagichi klaviatura-emulyatsiya qiluvchi skanerni
   * kutadi. Kuryer esa kun bo'yi telefonda ishlaydi va uning qo'lida
   * hardware skaner yo'q — ya'ni tezkor amal telefonda umuman
   * ishlatib bo'lmasdi.
   */
  const [cameraOpen, setCameraOpen] = useState(false);
  // confirmType: null = yopiq, "cancel-only" = faqat bekor, "full" = bekor + sotish
  const [confirmType, setConfirmType] = useState<"cancel-only" | "full" | null>(
    null,
  );
  const [safetyChecked, setSafetyChecked] = useState(false);
  const confirmOpen = confirmType !== null;

  // Vizual feedback — full-screen flash va so'nggi skan info
  const [flash, setFlash] = useState<FlashKind>(null);
  const [lastScan, setLastScan] = useState<{
    kind: FlashKind;
    title: string;
    subtitle?: string;
  } | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Server'ga yuborilgan, lekin javob hali kelmagan tokenlar — qayta yuborishni bloklaydi
  const scanLockRef = useRef<Set<string>>(new Set());

  // Caps Lock holatini kuzatamiz — agar yoqiq bo'lsa, foydalanuvchini
  // ogohlantiramiz (skaner caps yoqiq paytda noto'g'ri yuborishi mumkin,
  // ammo biz token'ni normalize qilganimiz uchun ish baribir ishlaydi).
  const [capsLockOn, setCapsLockOn] = useState(false);
  useEffect(() => {
    const onKeyEvent = (e: KeyboardEvent) => {
      if (typeof e.getModifierState === "function") {
        setCapsLockOn(e.getModifierState("CapsLock"));
      }
    };
    window.addEventListener("keydown", onKeyEvent);
    window.addEventListener("keyup", onKeyEvent);
    return () => {
      window.removeEventListener("keydown", onKeyEvent);
      window.removeEventListener("keyup", onKeyEvent);
    };
  }, []);

  // Vizual + audio feedbackni birga ko'rsatadi (today-orders uslubi: 800ms)
  const showFeedback = useCallback(
    (kind: FlashKind, title: string, subtitle?: string) => {
      // Audio (instant)
      if (kind) {
        playSound(kind as any);
      }
      // Flash + lastScan birga ko'rsatiladi (markazda katta ikon)
      setFlash(kind);
      setLastScan({ kind, title, subtitle });
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      if (lastScanTimerRef.current) clearTimeout(lastScanTimerRef.current);
      flashTimerRef.current = setTimeout(() => {
        setFlash(null);
        setLastScan(null);
      }, 900);
    },
    [],
  );

  // Cleanup timers
  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      if (lastScanTimerRef.current) clearTimeout(lastScanTimerRef.current);
    };
  }, []);
  const [progress, setProgress] = useState<BatchProgress>({
    isProcessing: false,
    type: null,
    current: 0,
    total: 0,
    successCount: 0,
    failedCount: 0,
  });
  const [result, setResult] = useState<{
    cancelSuccess: number;
    cancelFailed: { id: string; reason: string }[];
    sellSuccess: number;
    sellFailed: { id: string; reason: string }[];
  } | null>(null);

  // LocalStorage — state saqlash
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.cancelIds))
          setCancelIds(new Set(parsed.cancelIds));
        if (Array.isArray(parsed.keepIds)) setKeepIds(new Set(parsed.keepIds));
        if (typeof parsed.scanMode === "string") setScanMode(parsed.scanMode);
      }
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          cancelIds: Array.from(cancelIds),
          keepIds: Array.from(keepIds),
          scanMode,
        }),
      );
    } catch {}
  }, [cancelIds, keepIds, scanMode]);

  // Skan handler
  const handleToken = useCallback(
    async (rawToken: string) => {
      // Caps Lock va RU layout muammosini bartaraf qilamiz
      const token = normalizeQrToken(rawToken);
      if (token.length < 5) return;

      const local = allOrders.find((o) => o.qr_code_token === token);
      if (local) {
        setCancelIds((prev) => {
          const next = new Set(prev);
          next.delete(local.id);
          if (scanMode === "cancel") next.add(local.id);
          return next;
        });
        setKeepIds((prev) => {
          const next = new Set(prev);
          next.delete(local.id);
          if (scanMode === "keep") next.add(local.id);
          return next;
        });
        const customerName = local.customer?.name || "—";
        const price = formatPrice(local.total_price);
        showFeedback(
          scanMode,
          t(scanMode === "cancel" ? "feedback_cancel" : "feedback_keep", {
            name: customerName,
          }),
          `${price} so'm`,
        );
        return;
      }

      // Lokalda yo'q — serverdan tekshiramiz
      // Race condition'dan himoya: ayni token uchun parallel so'rovlarni bloklaymiz
      if (scanLockRef.current.has(token)) return;
      scanLockRef.current.add(token);
      try {
        const res = await findOrderByQrToken(token);
        const data = res?.data;
        if (!data) throw new Error("Topilmadi");
        if (!data.belongs_to_me) {
          showFeedback(
            "error",
            t("feedback_not_yours_title"),
            data.customer_name || t("feedback_not_yours_subtitle"),
          );
          return;
        }
        if (!data.can_act) {
          showFeedback(
            "warning",
            t("feedback_wrong_status_title", {
              status: translateStatus(data.status),
            }),
            t("feedback_wrong_status_subtitle"),
          );
          return;
        }
        // Order WAITING + sizniki — scanMode'ga qarab darhol qo'shamiz
        // (lokal listda yo'q sababi pagination/limit cap bo'lishi mumkin)
        setCancelIds((prev) => {
          const next = new Set(prev);
          if (scanMode === "cancel") next.add(data.id);
          else next.delete(data.id);
          return next;
        });
        setKeepIds((prev) => {
          const next = new Set(prev);
          if (scanMode === "keep") next.add(data.id);
          else next.delete(data.id);
          return next;
        });
        showFeedback(
          scanMode,
          t(scanMode === "cancel" ? "feedback_cancel" : "feedback_keep", {
            name: data.customer_name || "—",
          }),
          `${formatPrice(data.total_price)} so'm`,
        );
        refetch();
      } catch {
        showFeedback(
          "error",
          t("feedback_not_found_title"),
          t("feedback_not_found_subtitle"),
        );
      } finally {
        scanLockRef.current.delete(token);
      }
    },
    [allOrders, scanMode, findOrderByQrToken, refetch, showFeedback, t, translateStatus],
  );

  // Global keyboard listener (input/textarea'larda ishlamaydi)
  useEffect(() => {
    let buffer = "";
    let timer: ReturnType<typeof setTimeout> | null = null;

    const onKey = (e: KeyboardEvent) => {
      // Modal yoki input ichida bo'lsa — o'tkazib yuboramiz
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      )
        return;
      // Submit modal ochiq bo'lsa skanni o'tkazib yuboramiz
      if (confirmOpen || progress.isProcessing || result) return;

      if (e.key === "Enter") {
        const value = buffer.trim();
        buffer = "";
        if (value) handleToken(value);
      } else if (e.key.length === 1) {
        buffer += e.key;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          buffer = "";
        }, 1500);
      }
    };

    window.addEventListener("keypress", onKey);
    return () => {
      window.removeEventListener("keypress", onKey);
      if (timer) clearTimeout(timer);
    };
  }, [handleToken, confirmOpen, progress.isProcessing, result]);

  /**
   * KAMERA SKANI — yuborish oynasi ochiq bo'lsa QABUL QILINMAYDI.
   *
   * ⚠️ Klaviatura tinglagichi bu tekshiruvni O'ZIDA qiladi (`confirmOpen ||
   * isProcessing || result` bo'lsa `return`), lekin kamera `handleToken` ni
   * TO'G'RIDAN-TO'G'RI chaqiradi va o'sha to'siqni chetlab o'tardi. Natijada
   * kuryer "yuborish" tasdig'ini ko'rib turganda skanerlashda davom etsa,
   * ro'yxat ostidan o'zgarib ketardi — ya'ni u ko'rgan son bilan yuborilgan
   * son mos kelmasdi.
   */
  const handleCameraToken = useCallback(
    (token: string) => {
      if (confirmOpen || progress.isProcessing || result) return;
      handleToken(token);
    },
    [confirmOpen, progress.isProcessing, result, handleToken],
  );

  // Yuborish boshlanganda kamera O'ZI yopiladi — kuryer to'liq ekranli
  // kamerada qolib, jarayonni umuman ko'rmay qolmasin.
  useEffect(() => {
    if (confirmOpen || progress.isProcessing || result) setCameraOpen(false);
  }, [confirmOpen, progress.isProcessing, result]);

  const getOrderStatus = (id: string): "cancel" | "keep" | "sell" => {
    if (cancelIds.has(id)) return "cancel";
    if (keepIds.has(id)) return "keep";
    return "sell";
  };

  const removeFromAny = (id: string) => {
    setCancelIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setKeepIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const stats = useMemo(() => {
    const cancel = allOrders.filter((o) => cancelIds.has(o.id));
    const keep = allOrders.filter((o) => keepIds.has(o.id));
    const sell = allOrders.filter(
      (o) => !cancelIds.has(o.id) && !keepIds.has(o.id),
    );
    const sum = (arr: Order[]) =>
      arr.reduce((s, o) => s + Number(o.total_price || 0), 0);
    return {
      cancel: { count: cancel.length, total: sum(cancel) },
      keep: { count: keep.length, total: sum(keep) },
      sell: { count: sell.length, total: sum(sell) },
    };
  }, [allOrders, cancelIds, keepIds]);

  const resetAll = () => {
    Modal.confirm({
      title: t("reset_confirm_title"),
      icon: (
        <span
          aria-hidden="true"
          className="me-3 flex size-11 shrink-0 items-center justify-center rounded-full bg-bp-bad-soft text-bp-bad [&_svg]:size-5"
        >
          <RotateCcw />
        </span>
      ),
      okText: t("reset_confirm_yes"),
      cancelText: t("reset_confirm_no"),
      okButtonProps: { danger: true, icon: <RotateCcw className="size-4" /> },
      className: RESET_CONFIRM_CLS,
      onOk: () => {
        setCancelIds(new Set());
        setKeepIds(new Set());
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {}
      },
    });
  };

  // Yakuniy bajarish — alohida loading bekor va sotish uchun
  // type: "cancel-only" → faqat skanerlangan bekor qilingan orderlar bajariladi
  // type: "full"        → bekor + qolganlarni avtomatik sotish (kun yakunlash)
  const handleSubmit = async (type: "cancel-only" | "full") => {
    const cancelArr = Array.from(cancelIds);
    const sellArr =
      type === "full"
        ? allOrders
            .filter((o) => !cancelIds.has(o.id) && !keepIds.has(o.id))
            .map((o) => o.id)
        : []; // cancel-only — sotishga hech narsa yuborilmaydi
    setConfirmType(null);
    setSafetyChecked(false);

    const finalResult = {
      cancelSuccess: 0,
      cancelFailed: [] as { id: string; reason: string }[],
      sellSuccess: 0,
      sellFailed: [] as { id: string; reason: string }[],
    };

    try {
      // 1) BEKOR QILISH (alohida loading)
      if (cancelArr.length > 0) {
        setProgress({
          isProcessing: true,
          type: "cancel",
          current: 0,
          total: cancelArr.length,
          successCount: 0,
          failedCount: 0,
        });

        const cancelRes: any = await bulkCancelOrders.mutateAsync({
          order_ids: cancelArr,
        });
        const data = cancelRes?.data || cancelRes;
        finalResult.cancelSuccess = data?.totalSuccess || 0;
        finalResult.cancelFailed = data?.failed || [];

        setProgress((p) => ({
          ...p,
          current: cancelArr.length,
          successCount: finalResult.cancelSuccess,
          failedCount: finalResult.cancelFailed.length,
        }));

        // Qisqa pauza — UX uchun (loading "ko'rinib" qolsin)
        await new Promise((r) => setTimeout(r, 600));
      }

      // 2) SOTISH (alohida loading)
      if (sellArr.length > 0) {
        setProgress({
          isProcessing: true,
          type: "sell",
          current: 0,
          total: sellArr.length,
          successCount: 0,
          failedCount: 0,
        });

        const sellRes: any = await bulkSellOrders.mutateAsync({
          order_ids: sellArr,
        });
        const data = sellRes?.data || sellRes;
        finalResult.sellSuccess = data?.totalSuccess || 0;
        finalResult.sellFailed = data?.failed || [];

        setProgress((p) => ({
          ...p,
          current: sellArr.length,
          successCount: finalResult.sellSuccess,
          failedCount: finalResult.sellFailed.length,
        }));

        await new Promise((r) => setTimeout(r, 600));
      }

      // Loading'ni yopib natija ko'rsatish
      setProgress({
        isProcessing: false,
        type: null,
        current: 0,
        total: 0,
        successCount: 0,
        failedCount: 0,
      });
      setResult(finalResult);

      // State'ni tozalash. ⚠️ Faqat MUVAFFAQIYATLI bekor qilinganlar ro'yxatdan chiqadi — xato berganlari «bekor»
      // belgisida qoladi. Ilgari `cancelIds` butunlay tozalanardi: xato bergan buyurtma (u hali WAITING) sukut
      // «sotiladi» ga o'tib, keyingi «Kun yakunlash» da kuryer bekor qilmoqchi bo'lgan posilka SOTILIB ketardi.
      const failedCancelIds = new Set(
        finalResult.cancelFailed.map((failure) => failure.id),
      );
      const hadFailures =
        finalResult.cancelFailed.length > 0 ||
        finalResult.sellFailed.length > 0;
      setCancelIds(failedCancelIds);
      if (type === "full" && !hadFailures) {
        // Kun to'liq yakunlandi — «ertaga» belgilari ham tozalanadi (ertaga ular yana sukut «sotiladi»).
        setKeepIds(new Set());
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {}
      }
      // Xato bo'lsa «ertaga» belgilari QOLADI: kuryer xato berganlarni qayta yuborish uchun yana «Kun yakunlash»
      // bossa, ertaga qoldirilgan posilkalar sotilib ketmasin. Bajarilganlar refetch bilan ro'yxatdan chiqadi.
      refetch();
    } catch (err: any) {
      setProgress({
        isProcessing: false,
        type: null,
        current: 0,
        total: 0,
        successCount: 0,
        failedCount: 0,
      });
      handleApiError(err, "Bulk amalda xato");
    }
  };

  const totalAction = stats.cancel.count + stats.sell.count;
  // Kun yakunlash har doim safety checkbox so'raydi (sotildi soni qancha bo'lishidan qat'iy nazar).
  // Faqat bekor qilish — ogohlantirish kerak emas (kunlik oddiy amal).
  const needsSafetyConfirm = confirmType === "full";

  return (
    <div className="relative px-4 pb-6 pt-[18px] md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* ============ KATTA MARKAZIY VIZUAL FEEDBACK (today-orders uslubi) ============ */}
      {flash &&
        (() => {
          // Har bir holat uchun aniq farqlanadigan rang sxemasi
          // (dizayn «CourierBulkScanMob»: sahifa xiralashadi, ustida rangli parda)
          const styles = {
            cancel: {
              bgOverlay: "bg-rose-500/30",
              circleBg: "bg-rose-500",
              circleShadow: "shadow-rose-500/30",
              textColor: "text-rose-700 dark:text-rose-300",
            },
            keep: {
              bgOverlay: "bg-amber-500/30",
              circleBg: "bg-amber-500",
              circleShadow: "shadow-amber-500/30",
              textColor: "text-amber-800 dark:text-amber-300",
            },
            warning: {
              bgOverlay: "bg-orange-500/30",
              circleBg: "bg-orange-500",
              circleShadow: "shadow-orange-500/30",
              textColor: "text-orange-700 dark:text-orange-300",
            },
            error: {
              bgOverlay: "bg-red-700/30",
              circleBg: "bg-red-700",
              circleShadow: "shadow-red-700/30",
              textColor: "text-red-700 dark:text-red-300",
            },
          }[flash];
          return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none">
              <div className="absolute inset-0 bg-bp-page/85" />
              <div
                className={`absolute inset-0 transition-opacity duration-200 ${styles.bgOverlay}`}
              />
              <div className="relative flex flex-col items-center justify-center scan-feedback-anim">
                <div
                  className={`w-40 h-40 sm:w-52 sm:h-52 rounded-full flex items-center justify-center shadow-2xl ${styles.circleBg} ${styles.circleShadow}`}
                >
                  {flash === "cancel" && (
                    <XCircle
                      className="w-24 h-24 sm:w-32 sm:h-32 text-white"
                      strokeWidth={2.5}
                    />
                  )}
                  {flash === "keep" && (
                    <Clock
                      className="w-24 h-24 sm:w-32 sm:h-32 text-white"
                      strokeWidth={2.5}
                    />
                  )}
                  {flash === "warning" && (
                    <AlertTriangle
                      className="w-24 h-24 sm:w-32 sm:h-32 text-white"
                      strokeWidth={2.5}
                    />
                  )}
                  {flash === "error" && (
                    <AlertCircle
                      className="w-24 h-24 sm:w-32 sm:h-32 text-white"
                      strokeWidth={2.5}
                    />
                  )}
                </div>
                {lastScan?.title && (
                  <p
                    className={`m-0 mt-6 px-4 text-center text-2xl font-bold leading-[1.3] sm:text-3xl ${styles.textColor}`}
                  >
                    {lastScan.title}
                  </p>
                )}
                {lastScan?.subtitle && (
                  <p className="m-0 mt-2 px-4 text-center text-base font-semibold text-bp-text sm:text-lg">
                    {lastScan.subtitle}
                  </p>
                )}
              </div>
            </div>
          );
        })()}

      <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-4 lg:gap-5">
        {/* Header — telefonda ham nom va «Tozalash» bir qatorda, izoh ostida */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5">
          <IconTile
            icon={<Zap />}
            tone="gradient"
            size="lg"
            className="row-span-2 self-start"
          />
          <h1 className="m-0 min-w-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
            {t("title")}
          </h1>
          <button
            onClick={resetAll}
            className="bp-focus flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-bp-ctl border border-bp-line bg-bp-card px-2.5 text-[13px] font-semibold text-bp-muted transition-colors hover:border-bp-line-hover hover:bg-bp-strip hover:text-bp-text md:h-10"
          >
            <RotateCcw className="size-3.5 shrink-0" />
            {t("reset")}
          </button>
          <p className="col-span-2 col-start-2 m-0 text-[13px] leading-[1.35] text-bp-muted">
            {t("subtitle")}
          </p>
        </div>

        {/*
          MUDDAT OGOHLANTIRISHI. Kuryer buyurtmalarni ko'pincha AYNAN shu
          ekranda (skaner bilan) belgilaydi — ogohlantirish shu yerda ham
          ko'rinishi kerak, aks holda eng faol ishlatiladigan sahifada
          chetda qolardi.
          O'rovchi: banner o'z `mb-4` i bilan keladi — bu yerda oraliqni ustun
          `gap` i beradi; banner chiqmasa (null) o'rovchi ham yashirinadi.
        */}
        <div className="empty:hidden [&>div]:mb-0">
          <CourierDeadlineBanner />
        </div>

        {/*
          Asosiy qism. Telefon/planshet: skan → ro'yxat → pastda yopishgan
          amallar. Kompyuter (≥ 1024): chapda 380 px ustun (skan + amallar,
          birga yopishadi), o'ngda ro'yxat. Chap ustun telefonda `contents` —
          uning bolalari to'g'ridan-to'g'ri shu ustunga tushadi, amallar
          `order` bilan ro'yxatdan keyin chiqadi.
        */}
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start lg:gap-5">
          <div className="contents lg:sticky lg:top-4 lg:flex lg:flex-col lg:gap-4">
            {/* 2 ta tab + skan zonasi */}
            <Card className="flex flex-col gap-2.5 p-3.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setScanMode("cancel")}
                  aria-pressed={scanMode === "cancel"}
                  className={`bp-focus flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-bp-ctl px-1 py-1.5 text-center text-[13px] font-bold leading-tight transition-colors md:min-h-12 md:flex-row md:gap-2 md:px-2.5 lg:min-h-14 lg:flex-col lg:gap-1 lg:px-1 [&_svg]:size-[18px] [&_svg]:shrink-0 ${
                    scanMode === "cancel"
                      ? SOLID.cancel
                      : "bg-bp-sub text-bp-muted hover:text-bp-text"
                  }`}
                >
                  <XCircle />
                  <span className="min-w-0">
                    {t("mode_cancel")} ({stats.cancel.count})
                  </span>
                </button>
                <button
                  onClick={() => setScanMode("keep")}
                  aria-pressed={scanMode === "keep"}
                  className={`bp-focus flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-bp-ctl px-1 py-1.5 text-center text-[13px] font-bold leading-tight transition-colors md:min-h-12 md:flex-row md:gap-2 md:px-2.5 lg:min-h-14 lg:flex-col lg:gap-1 lg:px-1 [&_svg]:size-[18px] [&_svg]:shrink-0 ${
                    scanMode === "keep"
                      ? SOLID.keep
                      : "bg-bp-sub text-bp-muted hover:text-bp-text"
                  }`}
                >
                  <Clock />
                  <span className="min-w-0">
                    {t("mode_keep")} ({stats.keep.count})
                  </span>
                </button>
              </div>

              {/* ⚠️ TELEFON KAMERASI — kuryer uchun ASOSIY yo'l.
                  Uning qo'lida hardware skaner yo'q; busiz bu sahifa telefonda
                  umuman ishlatib bo'lmasdi. */}
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className={`bp-focus flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-bp-ctl px-3 text-sm font-bold transition-all active:scale-[0.99] ${
                  scanMode === "cancel" ? SOLID.cancel : SOLID.keep
                }`}
              >
                <Camera className="size-5 shrink-0" />
                {scanMode === "cancel"
                  ? "Kamera bilan skanerlash — BEKOR"
                  : "Kamera bilan skanerlash — QOLDIRISH"}
              </button>

              {/* Skan zonasi — HARDWARE skaner indikatori (klaviatura handler global).
                  Telefonda hardware skaner yo'q, shuning uchun u kichik ko'rinadi. */}
              <div
                className={`flex min-h-11 items-center justify-center gap-2 rounded-bp-ctl border-2 border-dashed px-3 text-[13px] font-semibold transition-colors ${
                  scanMode === "cancel"
                    ? "border-rose-600 bg-rose-100 text-rose-700 dark:border-rose-300 dark:bg-rose-500/15 dark:text-rose-300"
                    : "border-amber-600 bg-amber-100 text-amber-800 dark:border-amber-300 dark:bg-amber-500/15 dark:text-amber-300"
                }`}
              >
                <ScanLine className="size-4 shrink-0" />
                <span className="truncate">
                  {scanMode === "cancel"
                    ? t("scan_zone_ready_cancel")
                    : t("scan_zone_ready_keep")}
                </span>
              </div>

              {/* Caps Lock ogohlantirishi — skan baribir ishlaydi (avto-normalize),
                  lekin foydalanuvchi yaxshiroq UX uchun bilishi kerak */}
              {capsLockOn && (
                <div className="flex items-center gap-2 rounded-bp-in border border-bp-warn/40 bg-bp-warn-soft px-3 py-2 text-xs font-medium text-bp-warn">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  <span>{t("caps_lock_warning")}</span>
                </div>
              )}
            </Card>

            {/* Pastki — Yakunlash tugmasi
             *
             * Telefon/planshetda skroll oynasining pastiga yopishadi. «Okean»
             * qobig'ida asosiy karta mobil navdan YUQORIDA tugaydi — shuning
             * uchun `bottom-3` yetarli (avvalgi `max-[650px]:bottom-20` endi
             * tugmalarni navdan 80px yuqorida osiltirib qo'yardi).
             * Kompyuterda chap ustun bilan birga tepaga yopishadi.
             */}
            <Card className="sticky bottom-3 z-[2] p-3.5 shadow-bp-pop! max-lg:order-last lg:static">
              <div className="flex flex-col gap-3">
                <div className="bp-num flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-semibold">
                  <span className={INK.cancel}>
                    {t("stat_cancel", { count: stats.cancel.count })}
                  </span>
                  <span className={INK.sell}>
                    {t("stat_sell", { count: stats.sell.count })}
                  </span>
                  <span className={INK.keep}>
                    {t("stat_keep", { count: stats.keep.count })}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-2 lg:grid-cols-1 lg:gap-3">
                  {/* Tugma 1: Faqat bekorlarni bajarish — kun davomida bir necha marta ishlatish mumkin */}
                  <button
                    onClick={() => {
                      setConfirmType("cancel-only");
                      setSafetyChecked(false);
                    }}
                    disabled={stats.cancel.count === 0}
                    className={`bp-focus flex h-12 min-w-0 items-center justify-center gap-2 rounded-bp-ctl px-4 text-sm font-bold transition-colors ${
                      stats.cancel.count === 0
                        ? "cursor-not-allowed bg-bp-sub text-bp-faint"
                        : `cursor-pointer hover:brightness-95 ${SOLID.cancel}`
                    }`}
                  >
                    <XCircle className="size-4 shrink-0" />
                    {t("btn_cancel_only", { count: stats.cancel.count })}
                  </button>
                  {/* Tugma 2: Kun yakunlash — bekor + qolganlarni avto-sotish */}
                  <button
                    onClick={() => {
                      setConfirmType("full");
                      setSafetyChecked(false);
                    }}
                    disabled={totalAction === 0}
                    className={`bp-focus bp-primary flex h-12 min-w-0 items-center justify-center gap-2 rounded-bp-ctl px-4 text-sm font-bold transition-colors ${
                      totalAction === 0
                        ? "cursor-not-allowed opacity-45"
                        : "cursor-pointer shadow-bp-brand hover:bg-bp-primary-hover active:bg-bp-primary-press"
                    }`}
                  >
                    <Zap className="size-4 shrink-0" />
                    {t("btn_finalize", {
                      cancel: stats.cancel.count,
                      sell: stats.sell.count,
                    })}
                  </button>
                </div>
              </div>
            </Card>
          </div>

          {/* Order ro'yxati — ranglar bilan */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-2.5 border-b border-bp-border px-3.5 py-3">
              <h3 className="m-0 min-w-0 text-sm font-bold tracking-[-0.01em] text-bp-text">
                {t("orders_list_title")} ({t("orders_total", { count: allOrders.length })})
              </h3>
              <div className="bp-num flex shrink-0 items-center gap-2.5 text-xs font-semibold">
                <span className={`flex items-center gap-1 ${INK.cancel}`}>
                  <span className={`size-2 rounded-full ${DOT.cancel}`} />
                  {stats.cancel.count}
                </span>
                <span className={`flex items-center gap-1 ${INK.keep}`}>
                  <span className={`size-2 rounded-full ${DOT.keep}`} />
                  {stats.keep.count}
                </span>
                <span className={`flex items-center gap-1 ${INK.sell}`}>
                  <span className={`size-2 rounded-full ${DOT.sell}`} />
                  {stats.sell.count}
                </span>
              </div>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="size-8 animate-spin text-bp-brand-ink" />
              </div>
            ) : allOrders.length === 0 ? (
              <div className="px-4 py-14 text-center text-sm text-bp-muted">
                {t("no_orders")}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 p-1.5">
                {allOrders.map((o) => {
                  const st = getOrderStatus(o.id);
                  const colorClass = {
                    cancel:
                      "border-l-rose-600 bg-rose-100 dark:border-l-rose-300 dark:bg-rose-500/15",
                    keep: "border-l-amber-600 bg-amber-100 dark:border-l-amber-300 dark:bg-amber-500/15",
                    sell: "border-l-emerald-600 bg-bp-card-2 dark:border-l-emerald-300",
                  }[st];
                  return (
                    <div
                      key={o.id}
                      onClick={() => st !== "sell" && removeFromAny(o.id)}
                      className={`flex flex-col gap-1 rounded-bp-seg border border-l-4 border-bp-border px-3 py-2.5 text-bp-text transition-opacity ${colorClass} ${
                        st !== "sell" ? "cursor-pointer hover:opacity-80" : ""
                      }`}
                      title={st !== "sell" ? t("remove_marker_hint") : ""}
                    >
                      {/* 1-qator: ism (chap) + narx (o'ng) */}
                      <div className="flex items-baseline justify-between gap-2.5">
                        <div className="min-w-0 truncate text-[15px] font-semibold">
                          {o.customer?.name || "—"}
                        </div>
                        <div className="bp-num shrink-0 text-[15px] font-bold">
                          {formatPrice(o.total_price)}
                          <span className="ml-[3px] text-xs font-normal text-bp-muted">
                            so'm
                          </span>
                        </div>
                      </div>
                      {/* 2-qator: telefon · tuman · market · sana (kompakt, wrap) */}
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-bp-muted">
                        <span className="font-mono text-xs text-bp-text">
                          {formatPhone(o.customer?.phone_number)}
                        </span>
                        {o.district?.name && (
                          <>
                            <span className="text-bp-faint">·</span>
                            <span>{o.district.name}</span>
                          </>
                        )}
                        {o.market?.name && (
                          <>
                            <span className="text-bp-faint">·</span>
                            <span className="max-w-[150px] truncate font-semibold text-bp-brand-ink">
                              {o.market.name}
                            </span>
                          </>
                        )}
                        {o.created_at && (
                          <>
                            <span className="text-bp-faint">·</span>
                            <span className="font-mono text-xs">
                              {formatShortDate(o.created_at)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Tasdiqlash modali */}
        <Modal
          open={confirmOpen}
          onCancel={() => {
            setConfirmType(null);
            setSafetyChecked(false);
          }}
          footer={null}
          centered
          width={460}
          className={DLG_CLS}
        >
          <div className="flex flex-col gap-4 md:gap-5">
            <h3 className="m-0 pr-8 text-[17px] font-bold leading-snug tracking-[-0.01em] text-bp-text md:text-lg">
              {confirmType === "cancel-only"
                ? t("confirm_title_cancel_only")
                : t("confirm_title_full")}
            </h3>

            <div className="flex flex-col gap-2">
              {stats.cancel.count > 0 && (
                <div className={cx(SUM_ROW, SOFT.cancel)}>
                  <span className={SUM_LABEL}>
                    <XCircle />
                    {t("row_cancel")}
                  </span>
                  <span className={SUM_VALUE}>
                    {stats.cancel.count} ta ·{" "}
                    {formatPrice(stats.cancel.total)} so'm
                  </span>
                </div>
              )}

              {confirmType === "full" && stats.sell.count > 0 && (
                <div className={cx(SUM_ROW, SOFT.sell)}>
                  <span className={SUM_LABEL}>
                    <CheckCircle2 />
                    {t("row_sell")}
                  </span>
                  <span className={SUM_VALUE}>
                    {stats.sell.count} ta · {formatPrice(stats.sell.total)}{" "}
                    so'm
                  </span>
                </div>
              )}

              <div className={cx(SUM_ROW, SOFT.keep, "opacity-75")}>
                <span className={SUM_LABEL}>
                  <Clock />
                  {t("row_keep")}
                </span>
                <span className={SUM_VALUE}>
                  {confirmType === "cancel-only"
                    ? stats.sell.count + stats.keep.count
                    : stats.keep.count}{" "}
                  ta
                </span>
              </div>
            </div>

            {needsSafetyConfirm && (
              <div className="flex flex-col gap-2 rounded-bp-in border border-amber-600 bg-amber-100 p-3 text-amber-800 dark:border-amber-300 dark:bg-amber-500/15 dark:text-amber-300">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="size-5 shrink-0" />
                  <div className="text-sm leading-normal">
                    <strong className="mb-0.5 block font-bold">
                      {t("warning_title")}
                    </strong>
                    {t("warning_message", { count: stats.sell.count })}
                  </div>
                </div>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={safetyChecked}
                    onChange={(e) => setSafetyChecked(e.target.checked)}
                    className="size-5 shrink-0 cursor-pointer accent-amber-600"
                  />
                  <span className="text-sm font-semibold">
                    {t("warning_checkbox")}
                  </span>
                </label>
              </div>
            )}

            <div className={DLG_FOOT}>
              <Button
                size="lg"
                onClick={() => {
                  setConfirmType(null);
                  setSafetyChecked(false);
                }}
                className={DLG_BTN}
              >
                {t("btn_cancel")}
              </Button>
              <Button
                size="lg"
                variant={confirmType === "cancel-only" ? "danger-solid" : "primary"}
                disabled={needsSafetyConfirm && !safetyChecked}
                onClick={() => handleSubmit(confirmType!)}
                className={DLG_BTN}
              >
                {confirmType === "cancel-only" ? <XCircle /> : <Zap />}
                {t("btn_confirm")}
              </Button>
            </div>
          </div>
        </Modal>

        {/* Loading modali — bekor va sotish uchun ALOHIDA */}
        {progress.isProcessing && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-bp-scrim" />
            <div className="relative flex w-full max-w-md flex-col items-center gap-3 rounded-2xl bg-bp-card p-6 text-center text-bp-text shadow-bp-pop">
              <div
                className={`flex size-20 items-center justify-center rounded-full ${
                  progress.type === "cancel" ? SOFT.cancel : SOFT.sell
                }`}
              >
                <Loader2 className="size-10 animate-spin" />
              </div>
              <h3 className="m-0 text-lg font-bold text-bp-text">
                {progress.type === "cancel"
                  ? t("loading_cancelling")
                  : t("loading_selling")}
              </h3>
              <p className="bp-num m-0 text-sm text-bp-muted">
                {t("loading_count", {
                  current: progress.current,
                  total: progress.total,
                })}
              </p>
              <div className="h-3 w-full overflow-hidden rounded-full bg-bp-border">
                <div
                  className={`h-full rounded-full transition-all duration-500 ease-out ${
                    progress.type === "cancel" ? DOT.cancel : DOT.sell
                  }`}
                  style={{
                    width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%`,
                  }}
                />
              </div>
              <div className="bp-num flex justify-center gap-6 text-sm font-bold">
                <div className="flex items-center gap-1.5 text-bp-ok">
                  <CheckCircle className="size-4" />
                  <span>
                    {progress.successCount}
                  </span>
                </div>
                {progress.failedCount > 0 && (
                  <div className="flex items-center gap-1.5 text-bp-bad">
                    <AlertCircle className="size-4" />
                    <span>
                      {progress.failedCount}
                    </span>
                  </div>
                )}
              </div>
              <p className="m-0 text-xs text-bp-muted">
                {t("loading_warning")}
              </p>
            </div>
          </div>
        )}

        {/* Natija modali */}
        <Modal
          open={!!result}
          onCancel={() => setResult(null)}
          footer={null}
          centered
          width={460}
          className={DLG_CLS}
        >
          {result && (
            <div className="flex flex-col gap-4 md:gap-5">
              <div className="flex items-center gap-3 pr-8">
                <div className={cx("flex size-12 shrink-0 items-center justify-center rounded-full", SOFT.sell)}>
                  <CheckCircle2 className="size-6" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h3 className="m-0 text-[17px] font-bold leading-snug text-bp-text">
                    {t("result_title")}
                  </h3>
                  <p className="m-0 text-[13px] text-bp-muted">
                    {t("result_subtitle")}
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <div className={cx(SUM_ROW, SOFT.cancel)}>
                  <span className={SUM_LABEL}>
                    {t("result_cancelled")}
                  </span>
                  <span className={SUM_VALUE}>
                    {result.cancelFailed.length > 0
                      ? t("result_with_errors", {
                          count: result.cancelSuccess,
                          failed: result.cancelFailed.length,
                        })
                      : t("result_count", { count: result.cancelSuccess })}
                  </span>
                </div>
                <div className={cx(SUM_ROW, SOFT.sell)}>
                  <span className={SUM_LABEL}>
                    {t("result_sold")}
                  </span>
                  <span className={SUM_VALUE}>
                    {result.sellFailed.length > 0
                      ? t("result_with_errors", {
                          count: result.sellSuccess,
                          failed: result.sellFailed.length,
                        })
                      : t("result_count", { count: result.sellSuccess })}
                  </span>
                </div>
                {(result.cancelFailed.length > 0 ||
                  result.sellFailed.length > 0) && (
                  <details className="group rounded-bp-in border border-bp-border bg-bp-card-2 px-3 pb-1">
                    <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 text-[13px] font-semibold text-bp-muted transition-colors hover:text-bp-text [&::-webkit-details-marker]:hidden">
                      <ChevronDown className="size-3.5 shrink-0 transition-transform group-open:rotate-180" />
                      {t("result_show_errors")}
                    </summary>
                    <div className="mb-2 max-h-40 space-y-1 overflow-y-auto font-mono text-xs leading-normal">
                      {result.cancelFailed.map((f) => (
                        <div key={`c-${f.id}`} className={INK.cancel}>
                          {f.id.slice(0, 8)}…: {f.reason}
                        </div>
                      ))}
                      {result.sellFailed.map((f) => (
                        <div key={`s-${f.id}`} className={INK.sell}>
                          {f.id.slice(0, 8)}…: {f.reason}
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
              <div className={DLG_FOOT}>
                <Button
                  size="lg"
                  variant="primary"
                  onClick={() => setResult(null)}
                  className={DLG_BTN}
                >
                  {t("result_close")}
                </Button>
              </div>
            </div>
          )}
        </Modal>
      </div>

      {/* ══════════════ TELEFON KAMERASI BILAN SKANERLASH ══════════════
       *
       * ⚠️ REJIM KAMERADA KO'RINIB TURISHI SHART. Bitta skan rejimga qarab
       * buyurtmani BEKOR qiladi yoki QOLDIRADI — ikkalasi butunlay boshqa
       * pul oqibati. Kuryer to'liq ekranli kamerada turganda qaysi rejimda
       * ekanini ko'rmasa, o'nlab buyurtmani noto'g'ri savatga qo'yib
       * yuborishi mumkin edi. Shuning uchun sarlavha, ramka rangi va
       * pastdagi almashtirgich — uchalasi ham rejimni ko'rsatadi.
       *
       * Natija (qabul qilindi / xato) sahifadagi `flash` qatlami orqali
       * ko'rinadi: u `z-[100]`, kamera esa `z-[90]` — ya'ni kamera ustida
       * chiqadi va kuryer har skanning javobini ko'radi.
       */}
      <CourierCameraScanner
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onToken={handleCameraToken}
        successCount={stats.cancel.count + stats.keep.count}
        tone={scanMode === "cancel" ? "rose" : "amber"}
        statusText={
          scanMode === "cancel" ? "BEKOR QILISH rejimi" : "QOLDIRISH rejimi"
        }
        hint={
          scanMode === "cancel"
            ? "QR kodni ramka ichiga tuting — buyurtma BEKOR ro'yxatiga qo'shiladi"
            : "QR kodni ramka ichiga tuting — buyurtma QOLDIRISH ro'yxatiga qo'shiladi"
        }
        errorHint="Kameraga ruxsat bering yoki hardware skanerdan foydalaning"
        footer={
          /* Rejimni KAMERANI YOPMASDAN almashtirish — kuryer odatda avval
             bir to'p "bekor", keyin bir to'p "qoldirish" skanerlaydi. */
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setScanMode("cancel")}
              aria-pressed={scanMode === "cancel"}
              className={`bp-focus flex h-12 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl text-sm font-bold transition-all active:scale-[0.98] ${
                scanMode === "cancel"
                  ? "bg-rose-600 text-white"
                  : "border border-white/20 bg-white/10 text-white/75"
              }`}
            >
              <XCircle className="size-4 shrink-0" />
              Bekor ({stats.cancel.count})
            </button>
            <button
              type="button"
              onClick={() => setScanMode("keep")}
              aria-pressed={scanMode === "keep"}
              className={`bp-focus flex h-12 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl text-sm font-bold transition-all active:scale-[0.98] ${
                scanMode === "keep"
                  ? "bg-amber-600 text-white"
                  : "border border-white/20 bg-white/10 text-white/75"
              }`}
            >
              <Clock className="size-4 shrink-0" />
              Qoldirish ({stats.keep.count})
            </button>
          </div>
        }
      />
    </div>
  );
};

export default memo(CourierBulkPage);
