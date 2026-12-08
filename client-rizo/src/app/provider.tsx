import { memo, Suspense, useEffect, useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { ConfigProvider, theme as antdTheme } from "antd";
import { store } from "./store";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Suspensee from "../shared/ui/Suspensee";
import { NotificationProvider } from "../shared/components/notification-provider";
import AppErrorBoundary, {
  reloadOnceForNewVersion,
} from "../shared/components/app-error-boundary";

/**
 * Vite dinamik import fayli topilmasa (deploydan keyin eski fayl o'chgan)
 * `vite:preloadError` hodisasini chiqaradi. Xatoni React'ga yetkazmay,
 * sahifani bir marta yangilab yangi versiyani yuklaymiz (audit client-4).
 */
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    if (reloadOnceForNewVersion()) event.preventDefault();
  });
}

const client = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 1000 * 60 * 2, // 2 daqiqa - shu vaqt ichida qayta so'rov yuborilmaydi
      gcTime: 1000 * 60 * 10, // 10 daqiqa - cache da saqlanadi
      refetchOnWindowFocus: false, // Tab ga qaytganda qayta yuklamaydi
    },
  },
});

/**
 * <html> element'idagi `dark` klassi o'zgarishini kuzatib, dark mode flagini
 * Antd ConfigProvider ga reactive ravishda uzatadi. Header komponenti
 * `document.documentElement.classList.add("dark")` orqali bu klassni boshqaradi.
 */
const useHtmlDarkClass = (): boolean => {
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : false,
  );

  useEffect(() => {
    const target = document.documentElement;
    const update = () => setIsDark(target.classList.contains("dark"));
    update();
    const observer = new MutationObserver(update);
    observer.observe(target, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
};

const ThemedShell = ({ children }: { children: ReactNode }) => {
  const isDark = useHtmlDarkClass();
  return (
    <ConfigProvider
      theme={{
        algorithm: isDark
          ? antdTheme.darkAlgorithm
          : antdTheme.defaultAlgorithm,
        // «Okean» dizayn tizimi bilan bir xil qiymatlar
        // (shared/styles/brand.css). Balandlik (controlHeight) ataylab
        // o'zgartirilmagan: zich jadvallar buzilmasin; sahifalar yangi
        // dizaynga o'tganda `size="large"` (40 px) ni o'zi tanlaydi.
        token: {
          colorPrimary: "#0E7490",
          colorLink: isDark ? "#67E8F9" : "#0E7490",
          colorInfo: "#0E7490",
          colorError: "#DC2626",
          colorWarning: "#D97706",
          colorSuccess: "#16A34A",
          fontFamily: '"Manrope", ui-sans-serif, system-ui, sans-serif',
          borderRadius: 10,
          borderRadiusLG: 12,
          borderRadiusSM: 8,
          colorText: isDark ? "#E6F1F7" : "#0F2233",
          colorTextSecondary: isDark ? "#9DB6C6" : "#4A6072",
          colorTextTertiary: isDark ? "#93ADBE" : "#556B7D",
          colorTextPlaceholder: isDark ? "#93ADBE" : "#556B7D",
          colorBorder: isDark ? "#1F4A64" : "#CFDDE5",
          colorBorderSecondary: isDark ? "#17384F" : "#DCE6EC",
          colorBgLayout: isDark ? "#071A28" : "#EEF3F6",
          colorBgContainer: isDark ? "#0E2A3E" : "#FFFFFF",
          colorBgElevated: isDark ? "#113049" : "#FFFFFF",
          colorBgMask: isDark ? "rgba(1,8,14,0.7)" : "rgba(7,26,40,0.5)",
          colorFillAlter: isDark ? "#0D2638" : "#F6F9FB",
          controlItemBgActive: isDark ? "rgba(34,211,238,0.14)" : "#E0F2F7",
          controlItemBgHover: isDark ? "#123349" : "#EEF3F6",
          controlOutline: isDark
            ? "rgba(34,211,238,0.22)"
            : "rgba(14,116,144,0.18)",
        },
        components: {
          Table: {
            headerBg: isDark ? "#0F2D42" : "#F1F6F9",
            headerColor: isDark ? "#9DB6C6" : "#355266",
            rowHoverBg: isDark ? "#113049" : "#F6F9FB",
            rowSelectedBg: isDark ? "rgba(34,211,238,0.09)" : "#EAF6FA",
            rowSelectedHoverBg: isDark ? "rgba(34,211,238,0.14)" : "#E0F2F7",
          },
          Modal: {
            contentBg: isDark ? "#0E2A3E" : "#FFFFFF",
            headerBg: isDark ? "#0E2A3E" : "#FFFFFF",
          },
          Tabs: {
            itemSelectedColor: isDark ? "#67E8F9" : "#0E6A84",
            inkBarColor: isDark ? "#22D3EE" : "#0E7490",
          },
        },
      }}
    >
      {children}
    </ConfigProvider>
  );
};

const AppProvider = ({ children }: { children: ReactNode }) => {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Provider store={store}>
        <QueryClientProvider client={client}>
          <ThemedShell>
            <NotificationProvider>
              <AppErrorBoundary>
                <Suspense fallback={<Suspensee />}>{children}</Suspense>
              </AppErrorBoundary>
            </NotificationProvider>
          </ThemedShell>
        </QueryClientProvider>
      </Provider>
    </BrowserRouter>
  );
};

export default memo(AppProvider);
