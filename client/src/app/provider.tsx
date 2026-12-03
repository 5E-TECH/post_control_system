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
        // «Brend» dizayn tizimi bilan bir xil qiymatlar
        // (shared/styles/brand.css). Balandlik (controlHeight) ataylab
        // o'zgartirilmagan: zich jadvallar buzilmasin; sahifalar yangi
        // dizaynga o'tganda `size="large"` (40 px) ni o'zi tanlaydi.
        token: {
          colorPrimary: "#7C3AED",
          fontFamily:
            '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
          borderRadius: 10,
          borderRadiusLG: 16,
          borderRadiusSM: 8,
          colorBorder: isDark ? "#3A3550" : "#E4E1EE",
          colorBorderSecondary: isDark ? "#312C44" : "#ECEAF3",
          colorBgLayout: isDark ? "#14121C" : "#F4F5FA",
          colorBgContainer: isDark ? "#221F2F" : "#FFFFFF",
          colorBgElevated: isDark ? "#272436" : "#FFFFFF",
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
