import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Scanner } from "@yudiel/react-qr-scanner";
import { buildAdminPath } from "../../../../../../shared/const";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../../app/store";
import { api } from "../../../../../../shared/api";
import { normalizeQrToken } from "../../../../../../shared/helpers/normalizeQrToken";
import { useHardwareScanner } from "../../../../../../shared/hooks/useHardwareScanner";
import {
  ArrowLeft,
  QrCode,
  Zap,
  ZapOff,
  Camera,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ScanLine,
  XCircle,
} from "../../../../../../shared/ui/icons";
import { Button, cx } from "../../../../../../shared/ui/bp";

// Skaner natijasidan tokenni ajratib olish (URL bo'lsa oxirgi segment) +
// server bilan bir xil normalize (Caps Lock / RU layout).
function extractToken(result: unknown): string {
  let scannedValue = "";
  if (Array.isArray(result) && result.length > 0) {
    scannedValue = (result[0] as { rawValue?: string })?.rawValue || "";
  } else if (
    typeof result === "object" &&
    result !== null &&
    "rawValue" in result
  ) {
    scannedValue = (result as { rawValue?: string }).rawValue || "";
  } else if (typeof result === "string") {
    scannedValue = result;
  }
  if (!scannedValue) return "";
  const raw = scannedValue.startsWith("http")
    ? scannedValue.split("/").pop() || scannedValue
    : scannedValue;
  return normalizeQrToken(raw);
}

// Sarlavhadagi kvadrat tugmalar (orqaga / chiroq) — 48 px bosish maydoni.
const TOP_BTN =
  "bp-focus flex size-12 shrink-0 items-center justify-center rounded-bp-ctl border transition-colors active:scale-90 touch-manipulation";
const TOP_BTN_IDLE =
  "border-bp-line bg-bp-card text-bp-text hover:border-bp-line-hover hover:bg-bp-strip";

export default function ScanPage() {
  const navigate = useNavigate();
  const role = useSelector((state: RootState) => state.roleSlice.role);
  const isCourier = role === "courier";

  const [error, setError] = useState("");
  const [isScanning, setIsScanning] = useState(true);
  const [torchOn, setTorchOn] = useState(false);
  const [scanSuccess, setScanSuccess] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const beepAudioRef = useRef<HTMLAudioElement | null>(null);
  const errorAudioRef = useRef<HTMLAudioElement | null>(null);

  // Kuryer doimiy rejimi uchun
  const courierProcessingRef = useRef(false);
  const lastScanRef = useRef<{ token: string; at: number }>({
    token: "",
    at: 0,
  });
  const [courierFeedback, setCourierFeedback] = useState<{
    show: boolean;
    type: "success" | "error";
    message: string;
  }>({ show: false, type: "success", message: "" });

  useEffect(() => {
    beepAudioRef.current = new Audio(
      `${import.meta.env.BASE_URL}sound/beep.mp3`
    );
    beepAudioRef.current.preload = "auto";
    errorAudioRef.current = new Audio(
      `${import.meta.env.BASE_URL}sound/error.mp3`
    );
    errorAudioRef.current.preload = "auto";

    // Kamera tayyor bo'lgandan keyin
    const timer = setTimeout(() => setCameraReady(true), 1000);
    return () => clearTimeout(timer);
  }, []);

  const showCourierFeedback = useCallback(
    (type: "success" | "error", message: string) => {
      setCourierFeedback({ show: true, type, message });
      setTimeout(
        () => setCourierFeedback((f) => ({ ...f, show: false })),
        1300,
      );
    },
    [],
  );

  // Kuryer: doimiy rejim. Har skan — buyurtmani QABUL QILISHGA urinamiz.
  //  - muvaffaqiyat (on the road) → avtomatik qabul qilinadi, davom etamiz;
  //  - "allaqachon" (buyurtma allaqachon kuryerники — qabul qilingan) → amallar
  //    sahifasiga (sotish/bekor/detail) yo'naltiramiz;
  //  - boshqa xato (topilmadi / sizga tegishli emas) → feedback, davom.
  const handleCourierScan = useCallback(
    async (token: string) => {
      const now = Date.now();
      // Kamera bir xil QR'ni uzluksiz o'qiydi — cooldown bilan spamni to'xtatamiz
      if (
        lastScanRef.current.token === token &&
        now - lastScanRef.current.at < 3000
      ) {
        return;
      }
      if (courierProcessingRef.current) return;
      lastScanRef.current = { token, at: now };
      courierProcessingRef.current = true;
      try {
        await api.patch(`post/receive/order/scan/token/${token}`);
        beepAudioRef.current?.play().catch(() => {});
        if (navigator.vibrate) {
          try {
            navigator.vibrate(60);
          } catch {
            /* ignore */
          }
        }
        showCourierFeedback("success", "Qabul qilindi!");
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response
          ?.status;
        const msg = (
          (err as { response?: { data?: { message?: string } } })?.response?.data
            ?.message || ""
        ).toLowerCase();

        // Buyurtma allaqachon kuryerники (qabul qilingan) — amallar sahifasiga
        // (sotish / bekor qilish / detail). Bu holat post egaligidan keyin
        // aniqlanadi, shuning uchun yo'naltirish xavfsiz.
        if (msg.includes("allaqachon")) {
          navigate(buildAdminPath(`scan/${token}`));
          return;
        }

        errorAudioRef.current?.play().catch(() => {});
        // Aniqroq xabar. DIQQAT: "Pochta topilmadi yoki sizga biriktirilmagan"
        // xabarida "topilmadi" ham bor — shuning uchun avval "biriktirilmagan/
        // tegishli"ni tekshiramiz (begona/tegishli emas), keyingina sof
        // "topilmadi"ni (buyurtma umuman yo'q).
        let display = "Qabul qilinmadi";
        if (msg.includes("biriktirilmagan") || msg.includes("tegishli")) {
          display = "Sizga tegishli emas";
        } else if (status === 404 || msg.includes("topilmadi")) {
          display = "Topilmadi!";
        }
        showCourierFeedback("error", display);
      } finally {
        courierProcessingRef.current = false;
      }
    },
    [navigate, showCourierFeedback],
  );

  const handleScan = useCallback(
    (result: unknown) => {
      const token = extractToken(result);
      if (!token) return;

      // KURYER — doimiy avtomatik qabul rejimi (sahifadan chiqmaydi)
      if (isCourier) {
        handleCourierScan(token);
        return;
      }

      // Boshqa rollar — hozirgiday: bitta skan → amallar sahifasi
      if (!isScanning || scanSuccess) return;
      setIsScanning(false);
      setScanSuccess(true);
      setError("");
      beepAudioRef.current
        ?.play()
        .catch((err) => console.error("Ovoz chiqmadi:", err));
      if (navigator.vibrate) navigator.vibrate(100);
      setTimeout(() => {
        navigate(buildAdminPath(`scan/${token}`));
      }, 500);
    },
    [isCourier, handleCourierScan, isScanning, scanSuccess, navigate],
  );

  // Apparat (USB) skaner: ombordagi kompyuterda kamera bo'lmaydi. Kamera
  // bilan bir xil yo'l — bitta skan → amallar sahifasi. Kuryer kamerada
  // doimiy rejimda ishlaydi, unga tegilmaydi.
  useHardwareScanner({ enabled: !isCourier, onToken: handleScan });

  const handleError = () => {
    setError("Kamera yuklanmadi yoki ruxsat berilmadi");
    setCameraReady(true);
  };

  const handleRetry = () => {
    setError("");
    setIsScanning(true);
    setScanSuccess(false);
  };

  const toggleTorch = () => {
    setTorchOn(!torchOn);
  };

  return (
    <div className="min-h-screen bg-bp-page text-bp-text flex flex-col">
      {/* Header */}
      <div className="safe-area-top" />
      <header className="relative z-10 flex items-center justify-between gap-3 p-4 md:px-8 md:py-5">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className={cx(TOP_BTN, TOP_BTN_IDLE)}
        >
          <ArrowLeft className="size-5" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="bp-primary flex size-10 shrink-0 items-center justify-center rounded-[10px]">
            <QrCode className="size-5" />
          </div>
          <span className="text-lg font-bold tracking-[-0.01em] text-bp-text">QR skaner</span>
        </div>

        <button
          type="button"
          onClick={toggleTorch}
          className={cx(
            TOP_BTN,
            torchOn
              ? "border-bp-warn bg-bp-warn-soft text-bp-warn"
              : TOP_BTN_IDLE,
          )}
        >
          {torchOn ? <Zap className="size-5" /> : <ZapOff className="size-5" />}
        </button>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 flex-col items-center gap-6 px-4 pt-2 pb-8 md:justify-center md:gap-7 md:px-8 md:pb-14">
        {/* Instructions */}
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h1 className="m-0 text-xl font-bold tracking-[-0.01em] text-bp-text">
            QR kodni skanerlang
          </h1>
          <p className="m-0 max-w-[300px] text-sm leading-normal text-bp-muted">
            {isCourier
              ? "Ketma-ket skanerlang — buyurtma avtomatik qabul qilinadi"
              : "Buyurtma QR kodini ramka ichiga joylashtiring"}
          </p>
        </div>

        {/* Scanner Container */}
        <div className="relative aspect-square w-full max-w-[358px] md:max-w-[460px]">
          {/* Outer glow effect */}
          <div className="bp-hero absolute inset-0 rounded-[28px] shadow-bp-brand" />

          {/* Scanner frame */}
          <div className="absolute inset-[3px] overflow-hidden rounded-[25px] bg-slate-950/95 text-white">
            {/* Camera view */}
            {!error && (
              <Scanner
                onScan={handleScan}
                onError={handleError}
                components={{
                  finder: false,
                  torch: false,
                  onOff: false,
                  zoom: false,
                }}
                sound={false}
                constraints={{
                  facingMode: "environment",
                  ...(torchOn && {
                    advanced: [{ torch: true } as never],
                  }),
                }}
                styles={{
                  container: {
                    width: "100%",
                    height: "100%",
                    borderRadius: "24px",
                    overflow: "hidden",
                  },
                  video: {
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                  },
                }}
              />
            )}

            {/* Loading state */}
            {!cameraReady && !error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950">
                <div className="size-16 animate-spin rounded-full border-4 border-white/15 border-t-bp-focus" />
                <p className="m-0 text-sm text-white/70">Kamera yuklanmoqda...</p>
              </div>
            )}

            {/* Scanning overlay */}
            {cameraReady && !error && !scanSuccess && (
              <>
                {/* Corner markers */}
                <div className="absolute inset-8 pointer-events-none">
                  {/* Top Left */}
                  <div className="absolute top-0 left-0 size-12 rounded-tl-[14px] border-t-4 border-l-4 border-bp-focus" />
                  {/* Top Right */}
                  <div className="absolute top-0 right-0 size-12 rounded-tr-[14px] border-t-4 border-r-4 border-bp-focus" />
                  {/* Bottom Left */}
                  <div className="absolute bottom-0 left-0 size-12 rounded-bl-[14px] border-b-4 border-l-4 border-bp-focus" />
                  {/* Bottom Right */}
                  <div className="absolute bottom-0 right-0 size-12 rounded-br-[14px] border-r-4 border-b-4 border-bp-focus" />
                </div>

                {/* Scanning line animation */}
                <div className="absolute inset-8 overflow-hidden pointer-events-none">
                  <div className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-bp-focus to-transparent animate-scan-line" />
                </div>

                {/* Scan icon */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <ScanLine className="size-16 text-white/20" />
                </div>
              </>
            )}

            {/* Success overlay (non-courier — bitta skan) */}
            {scanSuccess && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-green-500/25 px-4 animate-fade-in">
                <div className="flex size-20 items-center justify-center rounded-full bg-green-500 animate-bounce-in">
                  <CheckCircle2 className="size-11 text-white" />
                </div>
                <p className="m-0 text-center text-lg font-bold text-white">
                  QR kod topildi!
                </p>
              </div>
            )}

            {/* Kuryer feedback overlay (doimiy rejim — qabul/xato) */}
            {courierFeedback.show && (
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center gap-4 px-4 animate-fade-in ${
                  courierFeedback.type === "success"
                    ? "bg-green-500/25"
                    : "bg-red-500/25"
                }`}
              >
                <div
                  className={`flex size-20 items-center justify-center rounded-full animate-bounce-in ${
                    courierFeedback.type === "success"
                      ? "bg-green-500"
                      : "bg-red-500"
                  }`}
                >
                  {courierFeedback.type === "success" ? (
                    <CheckCircle2 className="size-11 text-white" />
                  ) : (
                    <XCircle className="size-11 text-white" />
                  )}
                </div>
                <p className="m-0 text-center text-lg font-bold text-white">
                  {courierFeedback.message}
                </p>
              </div>
            )}

            {/* Error overlay */}
            {error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950 p-6 text-center">
                <div className="mb-2 flex size-20 items-center justify-center rounded-full bg-red-500/20">
                  <AlertCircle className="size-11 text-red-400" />
                </div>
                <p className="m-0 text-lg font-bold text-white">
                  Xatolik yuz berdi
                </p>
                <p className="m-0 mb-4 text-sm text-white/65">{error}</p>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleRetry}
                  className="h-13! gap-2! px-6! touch-manipulation"
                >
                  <RefreshCw />
                  Qayta urinish
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Tips */}
        <div className="w-full max-w-[358px] md:max-w-[460px]">
          <div className="rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink">
                <Camera className="size-5" />
              </div>
              <div>
                <h3 className="m-0 mb-1.5 text-sm font-bold text-bp-text">
                  Maslahatlar
                </h3>
                <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-bp-muted">
                  <li>• QR kodni to'g'ri yorug'likda skanerlang</li>
                  <li>• Kamerani QR kodga yaqinlashtiring</li>
                  <li>• Qorong'ida chiroqni yoqing</li>
                  {!isCourier && <li>• Kompyuterda USB skaner ham ishlaydi</li>}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom safe area */}
      <div className="h-6 safe-area-bottom" />

      {/* Custom styles for animations */}
      <style>{`
        @keyframes scan-line {
          0% {
            top: 0;
            opacity: 1;
          }
          50% {
            opacity: 0.5;
          }
          100% {
            top: 100%;
            opacity: 1;
          }
        }
        .animate-scan-line {
          animation: scan-line 2s ease-in-out infinite;
        }
        @keyframes bounce-in {
          0% {
            transform: scale(0);
            opacity: 0;
          }
          50% {
            transform: scale(1.2);
          }
          100% {
            transform: scale(1);
            opacity: 1;
          }
        }
        .animate-bounce-in {
          animation: bounce-in 0.4s ease-out;
        }
        @keyframes fade-in {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        .animate-fade-in {
          animation: fade-in 0.3s ease-out;
        }
        .safe-area-top {
          padding-top: env(safe-area-inset-top, 0px);
        }
        .safe-area-bottom {
          padding-bottom: env(safe-area-inset-bottom, 0px);
        }
      `}</style>
    </div>
  );
}
