import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "../../ui/bp";
import { AlertTriangle, RefreshCw } from "../../ui/icons";

/**
 * UMUMIY XATO USHLAGICH (2026-12-03 audit, client-4).
 *
 * ⚠️ NEGA KERAK. Ilovada bironta ErrorBoundary yo'q edi. Ikki holat butun
 * ekranni oppoq qilib qo'yardi:
 *
 *  1. HAR DEPLOYDAN KEYIN. Sahifalar `lazy()` bilan alohida fayllarga
 *     bo'lingan, fayl nomida xesh bor. Deploy eski fayllarni o'chiradi —
 *     oldindan ochiq turgan sahifada hali ochilmagan bo'limga o'tilsa,
 *     brauzer eski faylni topa olmaydi va React butun daraxtni tashlab
 *     yuboradi. Xodim nima bo'lganini tushunmaydi.
 *  2. Istalgan komponentdagi kutilmagan render xatosi.
 *
 * Endi: (1) da sahifa bir marta avtomatik yangilanadi (yangi versiya
 * yuklanadi); (2) da tushunarli xabar va "Sahifani yangilash" tugmasi.
 */

const RELOAD_FLAG = "beepost:chunk-reload-at";
/** Shu vaqt ichida qayta avtomatik yangilanmaydi — cheksiz sikl bo'lmasin. */
const RELOAD_COOLDOWN_MS = 60_000;

export function isChunkLoadError(error: unknown): boolean {
  const msg = String(
    (error as { message?: string })?.message ?? error ?? "",
  );
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Loading (CSS )?chunk [\w-]+ failed/i.test(msg) ||
    (error as { name?: string })?.name === "ChunkLoadError"
  );
}

/**
 * Yangi versiyani yuklash uchun sahifani BIR MARTA yangilaydi.
 * `true` — yangilash boshlandi; `false` — yaqinda yangilangan, takrorlanmaydi.
 */
export function reloadOnceForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_FLAG) || 0);
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return false;
    sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
  } catch {
    // sessionStorage yopiq bo'lsa ham bir marta urinib ko'ramiz.
  }
  window.location.reload();
  return true;
}

type State = { error: unknown };

export default class AppErrorBoundary extends Component<
  { children: ReactNode },
  State
> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    if (isChunkLoadError(error) && reloadOnceForNewVersion()) return;
    // Konsolda qolsin — dasturchi sababni ko'ra olsin.
    console.error("AppErrorBoundary:", error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const newVersion = isChunkLoadError(this.state.error);
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bp-page p-6 text-bp-text max-md:px-4">
        <div className="flex w-[440px] max-w-full flex-col items-center gap-3 rounded-bp-card border border-bp-border bg-bp-card px-8 pt-9 pb-8 text-center shadow-bp-card max-md:px-5 max-md:pt-8 max-md:pb-7">
          <span
            className={`flex size-14 shrink-0 items-center justify-center rounded-full ${newVersion ? "bg-bp-brand-soft text-bp-brand-ink" : "bg-bp-warn-soft text-bp-warn"}`}
          >
            {newVersion ? (
              <RefreshCw className="size-[26px]" />
            ) : (
              <AlertTriangle className="size-[26px]" />
            )}
          </span>
          <p className="m-0 mt-1 text-lg font-bold tracking-[-0.01em]">
            {newVersion
              ? "Tizimning yangi versiyasi chiqdi"
              : "Sahifani ko'rsatishda xatolik yuz berdi"}
          </p>
          <p className="m-0 text-sm leading-[1.55] text-bp-muted">
            {newVersion
              ? "Davom etish uchun sahifani yangilang. Kiritilgan ma'lumotlaringiz serverda saqlangan."
              : "Sahifani yangilab ko'ring. Xato takrorlansa, administratorga xabar bering."}
          </p>
          <Button
            variant="primary"
            onClick={() => window.location.reload()}
            className="mt-2 max-md:h-12 max-md:w-full max-md:px-5 max-md:text-[15px] max-md:[&_svg]:size-[18px]"
          >
            <RefreshCw />
            Sahifani yangilash
          </Button>
        </div>
      </div>
    );
  }
}
