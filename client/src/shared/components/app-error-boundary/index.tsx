import { Component, type ErrorInfo, type ReactNode } from "react";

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
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-3">
          <p className="text-lg font-semibold text-gray-800 dark:text-white">
            {newVersion
              ? "Tizimning yangi versiyasi chiqdi"
              : "Sahifani ko'rsatishda xatolik yuz berdi"}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {newVersion
              ? "Davom etish uchun sahifani yangilang. Kiritilgan ma'lumotlaringiz serverda saqlangan."
              : "Sahifani yangilab ko'ring. Xato takrorlansa, administratorga xabar bering."}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-[#8C57FF] text-white font-medium"
          >
            Sahifani yangilash
          </button>
        </div>
      </div>
    );
  }
}
