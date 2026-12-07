import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useMarketplaceAvailable } from "../../shared/api/hooks/useMarketplaceScan";
import MarketplaceIntake from "../marketplace-intake";
import { useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import { useMarket } from "../../shared/api/hooks/useMarket/useMarket";
import { useOrder } from "../../shared/api/hooks/useOrder";
import { useExternalIntegration } from "../../shared/api/hooks/useExternalIntegration";
import { useTranslation } from "react-i18next";
import { debounce } from "../../shared/helpers/DebounceFunc";
import {
  Store,
  Phone,
  Package,
  Search,
  ChevronRight,
  ShoppingBag,
  Loader2,
  DollarSign,
  QrCode,
  AlertCircle,
  CheckCircle,
  XCircle,
  ArrowLeft,
  Globe,
  Trash2,
  CheckSquare,
  Square,
  MapPin,
  Clock,
  Home,
  Building2,
  RefreshCw,
  Link2,
  RotateCcw,
} from "../../shared/ui/icons";
import {
  Button,
  Card,
  EmptyState,
  IconTile,
  PageHeader,
  Pill,
  TABLE,
  TONE_SOFT,
  cx,
} from "../../shared/ui/bp";
import Skeleton from "./components/search/skeleton";
import { message, Modal } from "antd";
import {
  transliterateLatin,
  scanCharFromKeyEvent,
} from "../../shared/helpers/transliterateLatin";
import { api } from "../../shared/api";

// API base URL - VITE_BASE_URL dan olinadi
const API_BASE = import.meta.env.VITE_BASE_URL?.replace(/\/api\/v1\/?$/, "") || "";
const BASE_URL = import.meta.env.BASE_URL || '/';

// ============ AUDIO PRELOAD ============
let successAudio: HTMLAudioElement | null = null;
let errorAudio: HTMLAudioElement | null = null;

if (typeof window !== 'undefined') {
  try {
    successAudio = new Audio(`${BASE_URL}sound/beep.mp3`);
    successAudio.volume = 0.8;
    successAudio.load();

    errorAudio = new Audio(`${BASE_URL}sound/error.mp3`);
    errorAudio.volume = 1.0;
    errorAudio.load();
  } catch {
    // Audio init error
  }
}

const playSuccessSound = () => {
  try {
    if (successAudio) {
      successAudio.currentTime = 0;
      successAudio.play().catch(() => {});
    }
  } catch { /* ignore */ }
};

const playErrorSound = () => {
  try {
    if (errorAudio) {
      errorAudio.currentTime = 0;
      errorAudio.play().catch(() => {});
    }
  } catch { /* ignore */ }
};

// Tashqi buyurtma interfeysi (universal - field mapping orqali)
interface ExternalOrder {
  id: string | number;
  qrCode: string;
  full_name?: string;
  phone?: string;
  additional_phone?: string;
  region?: number | string;
  district?: number | string;
  address?: string;
  comment?: string;
  items?: string | any[];
  total_price?: number;
  delivery_price?: number;
  status?: string;
  created_at?: string;
  total_count?: number;
  selected?: boolean;
}

// Integratsiya interfeysi
interface Integration {
  id: string;
  name: string;
  slug: string;
  api_url: string;
  is_active: boolean;
  market_id: string;
  market?: {
    id: string;
    name: string;
    default_tariff?: string;
  };
  total_synced_orders?: number;
}

// Visual Feedback interfeysi
interface VisualFeedback {
  show: boolean;
  type: 'success' | 'error' | 'warning'; // warning = allaqachon mavjud
  message?: string;
}

// Confirmation modal interfeysi
interface ConfirmationModal {
  isOpen: boolean;
  type: 'not_found' | 'duplicate' | null;
  order: ExternalOrder | null;
  qrCode: string;
  message: string;
}

// Batch processing progress interfeysi
interface BatchProgress {
  isProcessing: boolean;
  currentBatch: number;
  totalBatches: number;
  processedOrders: number;
  totalOrders: number;
  successCount: number;
  failedCount: number;
}

// Tashqi buyurtmalar komponenti
const ExternalOrdersTab = () => {
  const role = useSelector((state: RootState) => state.roleSlice.role);
  const canSeePrice = role === "superadmin" || role === "admin";
  const [selectedIntegration, setSelectedIntegration] = useState<Integration | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<ExternalOrder[]>([]);
  const [scannerBuffer, setScannerBuffer] = useState("");
  const [integrationSearch, setIntegrationSearch] = useState("");
  // Caps Lock holatini ko'rsatamiz — external API'lar case-sensitive bo'lishi
  // mumkin, shuning uchun foydalanuvchini ogohlantirish muhim
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Confirmation modal state
  const [confirmModal, setConfirmModal] = useState<ConfirmationModal>({
    isOpen: false,
    type: null,
    order: null,
    qrCode: '',
    message: ''
  });

  // Batch processing state
  const [batchProgress, setBatchProgress] = useState<BatchProgress>({
    isProcessing: false,
    currentBatch: 0,
    totalBatches: 0,
    processedOrders: 0,
    totalOrders: 0,
    successCount: 0,
    failedCount: 0
  });

  // Visual feedback state - katta overlay uchun
  const [visualFeedback, setVisualFeedback] = useState<VisualFeedback>({
    show: false,
    type: 'success',
    message: ''
  });

  // Accept confirmation modal state
  const [isAcceptConfirmOpen, setIsAcceptConfirmOpen] = useState(false);

  // Visual feedback ko'rsatish funksiyasi
  const showVisualFeedback = (type: 'success' | 'error' | 'warning', msg?: string) => {
    setVisualFeedback({ show: true, type, message: msg });
    // 800ms dan keyin yo'qoladi
    setTimeout(() => {
      setVisualFeedback({ show: false, type: 'success', message: '' });
    }, 800);
  };

  // useOrder hookdan receiveExternalOrders mutationini olish
  const { receiveExternalOrders } = useOrder();

  // Integratsiyalarni olish (dinamik)
  const { getActiveIntegrations, testConnection, resetSyncedOrders } = useExternalIntegration();
  const { data: integrationsData, isLoading: integrationsLoading, refetch: refetchIntegrations } = getActiveIntegrations();

  /**
   * MARKETPLACE ULANISHLARI — shu ro'yxatda ham ko'rinadi.
   *
   * ⚠️ Nega shu yerda. Operator tashqi buyurtmani AYNAN shu ekrandan
   * skanerlaydi («adosh» oqimi). Marketplace uchun alohida sahifa
   * qilinganda uni hech kim topmasdi — operator bu yerga kirib,
   * ro'yxatda ko'rmay «integratsiya ulanmagan» deb o'ylardi.
   *
   * Oqimlar HAR XIL (marketplace'da server tomonda sessiya, qop va
   * daftar bor), shuning uchun kartani bosganda marketplace'ning O'Z
   * ekraniga o'tkazamiz — bu ekranning mantiqiga aralashtirmaymiz.
   */
  const marketplaceList = useMarketplaceAvailable();
  const marketplaces = marketplaceList.data ?? [];
  const [selectedMarketplace, setSelectedMarketplace] = useState<string | null>(
    null,
  );

  // Integratsiyalar ro'yxatini olish
  const integrations = useMemo(() => {
    if (!integrationsData) return [];
    if (Array.isArray(integrationsData)) return integrationsData;
    if (Array.isArray(integrationsData.data)) return integrationsData.data;
    if (integrationsData.data && Array.isArray(integrationsData.data.data)) return integrationsData.data.data;
    return [];
  }, [integrationsData]);

  // Filterlangan integratsiyalar (search uchun)
  const filteredIntegrations = useMemo(() => {
    if (!integrationSearch.trim()) return integrations;
    const query = integrationSearch.toLowerCase().trim();
    return integrations.filter(
      (integration: Integration) =>
        integration.name.toLowerCase().includes(query) ||
        integration.market?.name?.toLowerCase().includes(query) ||
        integration.slug.toLowerCase().includes(query)
    );
  }, [integrations, integrationSearch]);

  // Ref orqali hozirgi orders ga murojaat qilish (stale closure muammosini hal qilish)
  const ordersRef = useRef<ExternalOrder[]>([]);
  ordersRef.current = orders;

  // SCAN QUEUE SYSTEM - Tez skanerlashda xatoliklarni oldini olish
  const scanQueueRef = useRef<string[]>([]); // Navbatdagi QR kodlar
  const isProcessingRef = useRef<boolean>(false); // Hozir qayta ishlanmoqdami
  const [queueLength, setQueueLength] = useState(0); // UI uchun navbat uzunligi

  // OFFLINE/RETRY SYSTEM - Internet uzilganda saqlab qolish
  const [failedScans, setFailedScans] = useState<{code: string; error: string; attempts: number}[]>([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const MAX_RETRY_ATTEMPTS = 3;
  const RETRY_DELAY_MS = 2000; // 2 sekund

  // Network status listener
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      message.success("Internet qayta ulandi!");
      // Avtomatik retry failed scans
      if (failedScans.length > 0) {
        retryAllFailedScans();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      message.warning("Internet uzildi! Skanlar saqlanadi...");
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [failedScans]);

  // LocalStorage dan tokenni olish (o'z serverimizning tokeni)
  const getAuthToken = () => {
    return localStorage.getItem("x-auth-token") || "";
  };

  // Tanlangan buyurtmalarni qabul qilish (BATCH PROCESSING)
  const BATCH_SIZE = 30; // Har bir batchda 30 ta buyurtma

  const handleAcceptOrders = async () => {
    if (!selectedIntegration) {
      message.warning("Integratsiya tanlanmagan!");
      return;
    }

    const selectedOrders = orders.filter(o => o.selected);
    if (selectedOrders.length === 0) {
      message.warning("Hech qanday buyurtma tanlanmagan!");
      return;
    }

    // Buyurtmalarni batchlarga bo'lish
    const batches: ExternalOrder[][] = [];
    for (let i = 0; i < selectedOrders.length; i += BATCH_SIZE) {
      batches.push(selectedOrders.slice(i, i + BATCH_SIZE));
    }

    // Progress ni boshlash
    setBatchProgress({
      isProcessing: true,
      currentBatch: 0,
      totalBatches: batches.length,
      processedOrders: 0,
      totalOrders: selectedOrders.length,
      successCount: 0,
      failedCount: 0
    });

    let successCount = 0;
    let failedCount = 0;
    const processedOrderIds: (string | number)[] = [];

    // Batchlarni ketma-ket yuborish
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];

      setBatchProgress(prev => ({
        ...prev,
        currentBatch: i + 1,
      }));

      try {
        // Promise wrapper for mutation
        await new Promise<void>((resolve) => {
          receiveExternalOrders.mutate(
            {
              integration_id: selectedIntegration.id,
              orders: batch,
            },
            {
              onSuccess: (data: any) => {
                const createdCount = data?.data?.created_orders || batch.length;
                const skippedCount = data?.data?.skipped_orders || 0;
                successCount += createdCount;
                if (skippedCount > 0) {
                  message.warning(`${skippedCount} ta buyurtma dublikat sababli o'tkazib yuborildi`);
                }
                batch.forEach(o => processedOrderIds.push(o.id));

                setBatchProgress(prev => ({
                  ...prev,
                  processedOrders: prev.processedOrders + batch.length,
                  successCount: successCount,
                }));

                resolve();
              },
              onError: (err: any) => {
                failedCount += batch.length;

                setBatchProgress(prev => ({
                  ...prev,
                  processedOrders: prev.processedOrders + batch.length,
                  failedCount: failedCount,
                }));

                console.error(`Batch ${i + 1} xatolik:`, err);
                // Xatolik bo'lsa ham davom etamiz
                resolve();
              },
            }
          );
        });

        // Har bir batchdan keyin 500ms kutish (server yukini kamaytirish)
        if (i < batches.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      } catch (error) {
        console.error(`Batch ${i + 1} exception:`, error);
        failedCount += batch.length;
      }
    }

    // Yakunlash
    setBatchProgress(prev => ({ ...prev, isProcessing: false }));

    // Natijani ko'rsatish
    if (successCount > 0) {
      message.success(`${successCount} ta buyurtma muvaffaqiyatli qabul qilindi!`);
      // Muvaffaqiyatli buyurtmalarni ro'yxatdan olib tashlash
      setOrders(prev => prev.filter(o => !processedOrderIds.includes(o.id)));
      // Integratsiyalarni yangilash
      refetchIntegrations();
    }

    if (failedCount > 0) {
      message.error(`${failedCount} ta buyurtma qabul qilinmadi!`);
    }

    // Progress ni tozalash
    setTimeout(() => {
      setBatchProgress({
        isProcessing: false,
        currentBatch: 0,
        totalBatches: 0,
        processedOrders: 0,
        totalOrders: 0,
        successCount: 0,
        failedCount: 0
      });
    }, 2000);
  };

  // Caps Lock holatini har bir keyup/keydown'da kuzatamiz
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

  // Scanner listener - klaviaturadan tez kiritilgan ma'lumotni ushlab oladi
  // RU klaviatura layout'i va Caps Lock muammosi bilan ishlaydi:
  //   - Cyrillic harflar qabul qilinadi va Latin'ga transliteratsiya qilinadi
  //   - Caps Lock yoqiq bo'lsa harf registri jismoniy tugmadan tiklanadi,
  //     holat sahifa yuqorisida banner bilan ham ko'rsatiladi
  useEffect(() => {
    if (!isReady || !selectedIntegration) return;

    let buffer = "";
    let timeout: NodeJS.Timeout;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Agar input elementida bo'lsa, ishlamasin
      if (
        (e.target as HTMLElement).tagName === "INPUT" ||
        (e.target as HTMLElement).tagName === "TEXTAREA"
      ) {
        return;
      }

      // Enter bosilganda va buffer bo'sh bo'lmasa - qidirish
      if (e.key === "Enter" && buffer.length > 0) {
        e.preventDefault();
        // Cyrillic chars Latin'ga aylantiriladi (case saqlanadi)
        const scannedCode = transliterateLatin(buffer);
        buffer = "";
        setScannerBuffer("");

        // Avtomatik qidirish
        handleScannerSearch(scannedCode);
        return;
      }

      // Ko'rinadigan belgi (tinish belgilari ham — `_`/`-` QR'ning bir qismi)
      // yoki Cyrillic harf; Caps Lock yoqiq bo'lsa harf registri tiklanadi
      const ch = scanCharFromKeyEvent(e);
      if (ch !== null) {
        buffer += ch;
        setScannerBuffer(transliterateLatin(buffer));

        // 1500ms ichida keyingi tugma bosilmasa - bufferni tozalash
        // (eski 100ms juda agressiv edi — sekin skanerlar uchun mid-stream
        // tozalanib, "boshidagi harflar yo'qolardi")
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          buffer = "";
          setScannerBuffer("");
        }, 1500);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(timeout);
    };
  }, [isReady, selectedIntegration]);

  // Integratsiyani tanlash - backend proxy orqali test login
  const handleSelectIntegration = async (integration: Integration) => {
    setSelectedIntegration(integration);
    setError(null);
    setOrders([]);
    setAuthLoading(true);

    try {
      // Test connection orqali ulanishni tekshirish
      testConnection.mutate(integration.id, {
        onSuccess: (data: any) => {
          const result = data?.data || data;
          if (result?.success) {
            setIsReady(true);
            message.success(`${integration.name} ga muvaffaqiyatli ulandi!`);
          } else {
            setError("Ulanishda xatolik: " + (result?.message || "API bilan ulanib bo'lmadi"));
          }
          setAuthLoading(false);
        },
        onError: (err: any) => {
          setError("Ulanishda xatolik: " + (err?.response?.data?.message || err.message || "Tarmoq xatosi"));
          setAuthLoading(false);
        },
      });
    } catch (err: any) {
      console.error("❌ Auth error:", err);
      setError("Ulanishda xatolik: " + (err.message || "Tarmoq xatosi"));
      setAuthLoading(false);
    }
  };

  // Orqaga qaytish
  const handleBack = () => {
    setSelectedIntegration(null);
    setIsReady(false);
    setError(null);
    setOrders([]);
  };

  // Sinxronlangan buyurtmalar sonini 0 ga tushirish
  const handleResetSyncedOrders = (integration: Integration, e?: React.MouseEvent) => {
    e?.stopPropagation(); // Card click ni to'xtatish

    Modal.confirm({
      title: "Sinxronlangan buyurtmalar sonini 0 ga tushirish",
      content: (
        <div className="py-2">
          <p className="text-bp-muted">
            <strong className="text-bp-text">{integration.name}</strong> integratsiyasi uchun sinxronlangan buyurtmalar soni 0 ga tushiriladi.
          </p>
          <p className="mt-2 text-sm font-semibold text-bp-warn">
            ⚠️ Bu amal qaytarilmaydi!
          </p>
        </div>
      ),
      okText: "Ha, 0 ga tushirish",
      cancelText: "Bekor qilish",
      okButtonProps: {
        danger: true,
      },
      onOk: () => {
        return new Promise((resolve, reject) => {
          resetSyncedOrders.mutate(integration.id, {
            onSuccess: (data: any) => {
              const prevCount = data?.data?.previous_count || 0;
              message.success(`${integration.name}: ${prevCount} ta sinxronlangan buyurtma 0 ga tushirildi`);
              refetchIntegrations();
              resolve(true);
            },
            onError: (err: any) => {
              message.error("Xatolik: " + (err?.response?.data?.message || err.message));
              reject(err);
            },
          });
        });
      },
    });
  };

  // Buyurtmani tanlash/bekor qilish
  const toggleOrderSelection = (orderId: string | number) => {
    setOrders(prev => prev.map(order =>
      order.id === orderId ? { ...order, selected: !order.selected } : order
    ));
  };

  // Barcha buyurtmalarni tanlash/bekor qilish
  const toggleAllOrders = () => {
    const allSelected = orders.every(o => o.selected);
    setOrders(prev => prev.map(order => ({ ...order, selected: !allSelected })));
  };

  // Bitta buyurtmani o'chirish
  const removeOrder = (orderId: string | number) => {
    setOrders(prev => prev.filter(order => order.id !== orderId));
  };

  // Dublikat buyurtmani tekshirish (telefon raqami va mahsulotlar bo'yicha)
  const checkDuplicateOrder = (newOrder: ExternalOrder): ExternalOrder | null => {
    const newPhone = newOrder.phone?.replace(/\D/g, '') || '';
    const newItems = typeof newOrder.items === 'string'
      ? newOrder.items
      : Array.isArray(newOrder.items)
        ? newOrder.items.map((i: any) => `${i.name || i.product_name || i.title}`).sort().join(',')
        : '';

    for (const existingOrder of ordersRef.current) {
      const existingPhone = existingOrder.phone?.replace(/\D/g, '') || '';
      const existingItems = typeof existingOrder.items === 'string'
        ? existingOrder.items
        : Array.isArray(existingOrder.items)
          ? existingOrder.items.map((i: any) => `${i.name || i.product_name || i.title}`).sort().join(',')
          : '';

      // Telefon raqami va mahsulotlar bir xil bo'lsa - dublikat
      if (newPhone && existingPhone && newPhone === existingPhone && newItems === existingItems) {
        return existingOrder;
      }
    }
    return null;
  };

  // Confirmation modal dan tasdiqlash
  const handleConfirmAccept = () => {
    if (confirmModal.order) {
      // Agar buyurtma allaqachon ro'yxatda bo'lsa (backend dublikat), qayta qo'shmaslik
      const alreadyInList = ordersRef.current.some(o => o.qrCode === confirmModal.qrCode);
      if (!alreadyInList) {
        setOrders(prev => [{ ...confirmModal.order!, selected: true }, ...prev]);
      }
      message.success({ content: "Buyurtma qo'shildi!", key: "scanner" });
    }
    setConfirmModal({ isOpen: false, type: null, order: null, qrCode: '', message: '' });
  };

  // Confirmation modal dan bekor qilish
  const handleConfirmReject = () => {
    // Agar buyurtma allaqachon ro'yxatda bo'lsa (backend dublikat), uni olib tashlash
    if (confirmModal.order && confirmModal.qrCode) {
      setOrders(prev => prev.filter(o => o.qrCode !== confirmModal.qrCode));
    }
    setConfirmModal({ isOpen: false, type: null, order: null, qrCode: '', message: '' });
    message.info({ content: "Buyurtma bekor qilindi", key: "scanner" });
  };

  // Bitta QR kodni qayta ishlash (ichki funksiya) - RETRY LOGIC bilan
  const processSingleScan = async (scannedCode: string, integrationSlug: string, attemptNumber: number = 1): Promise<boolean> => {
    // Allaqachon shu QR kod bilan buyurtma bormi tekshirish
    const existingOrder = ordersRef.current.find(o => o.qrCode === scannedCode);
    if (existingOrder) {
      playSuccessSound(); // Allaqachon bor - success sound (qisqa)
      showVisualFeedback('warning', 'Allaqachon mavjud!'); // Sariq rang bilan
      return true; // Skip, no need to retry
    }

    // Navbatda ham bormi tekshirish
    if (scanQueueRef.current.filter(q => q === scannedCode).length > 1) {
      message.info({ content: `${scannedCode} allaqachon navbatda`, key: scannedCode });
      return true; // Skip
    }

    console.log(`🔍 Qidirilmoqda: ${scannedCode} (urinish ${attemptNumber}/${MAX_RETRY_ATTEMPTS})`);

    // Internet tekshirish
    if (!navigator.onLine) {
      // Offline - failed scans ga qo'shish
      setFailedScans(prev => {
        if (prev.some(f => f.code === scannedCode)) return prev;
        return [...prev, { code: scannedCode, error: "Internet yo'q", attempts: attemptNumber }];
      });
      message.warning({ content: `⏸ ${scannedCode} - Internet yo'q, keyinroq uriniladi`, key: scannedCode });
      return false;
    }

    try {
      /**
       * Backend proxy orqali integratsiya API siga so'rov.
       *
       * ⚠️ 2026-12-03 audit (client-11): avval xom `fetch` ishlatilardi va
       * HAR QANDAY xato javob (token muddati tugagan 401, 403, hamkor sayti
       * ishlamay qolgan 5xx) "tashqi saytda topilmadi" deb ko'rsatilib, bo'sh
       * 0 so'mlik buyurtma qo'shish taklif qilinardi. Endi umumiy `api`
       * (token o'zi yangilanadi) va faqat HAQIQIY "topilmadi" shu oynani
       * ochadi; qolgan xatolar qayta urinish ro'yxatiga tushadi.
       */
      let status = 0;
      let data: any = null;
      try {
        const res = await api.post(
          `external-proxy/${integrationSlug}/qrorder/find`,
          { qr_code: scannedCode },
          { timeout: 15000 },
        );
        status = res.status;
        data = res.data;
      } catch (reqErr: any) {
        if (!reqErr?.response) throw reqErr; // tarmoq xatosi — pastdagi catch qayta urinadi
        status = reqErr.response.status;
        data = reqErr.response.data;
      }
      const ok = status >= 200 && status < 300;
      const notFound = (ok && data?.success === false) || status === 404;

      if (!ok && !notFound) {
        playErrorSound();
        showVisualFeedback('error', 'Xatolik!');
        const errorMsg =
          status === 401 || status === 403
            ? "Kirish muddati tugagan — qayta kiring"
            : `Server xatosi (${status})`;
        setFailedScans(prev => {
          const existing = prev.find(f => f.code === scannedCode);
          if (existing) {
            return prev.map(f => f.code === scannedCode ? { ...f, attempts: attemptNumber, error: errorMsg } : f);
          }
          return [...prev, { code: scannedCode, error: errorMsg, attempts: attemptNumber }];
        });
        return false;
      }

      if (ok && data?.success !== false) {
        // SUCCESS - API javobidan data ni olish
        const orderData = data.data || data;

        // Yangi buyurtmani tayyorlash
        const newOrder: ExternalOrder = {
          ...orderData,
          qrCode: scannedCode,
          selected: true,
        };

        // Failed scans dan olib tashlash (agar bo'lsa)
        setFailedScans(prev => prev.filter(f => f.code !== scannedCode));

        // 1. Lokal dublikat tekshirish (hozirgi sessiyada — sinxron, tez)
        const duplicateOrder = checkDuplicateOrder(newOrder);
        if (duplicateOrder) {
          playErrorSound();
          showVisualFeedback('warning', 'Dublikat!');
          setConfirmModal({
            isOpen: true,
            type: 'duplicate',
            order: newOrder,
            qrCode: scannedCode,
            message: `Bu mijoz (${newOrder.phone}) uchun bir xil mahsulotli buyurtma allaqachon ro'yxatda mavjud! Baribir qo'shilsinmi?`
          });
        } else {
          // Buyurtmani darhol ro'yxatga qo'shish (skanerlatni sekinlashtirmaslik uchun)
          playSuccessSound();
          showVisualFeedback('success');
          setOrders(prev => [newOrder, ...prev]);

          // 2. Backend dublikat tekshirish — NON-BLOCKING (parallel, fon rejimda)
          // Natija keyinroq keladi, dublikat topilsa ogohlantirish ko'rsatiladi
          if (selectedIntegration && (newOrder.phone || scannedCode)) {
            fetch(`${API_BASE}/api/v1/order/check-duplicate`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${getAuthToken()}`,
              },
              body: JSON.stringify({
                phone: newOrder.phone || '',
                qr_code: scannedCode,
                integration_id: selectedIntegration.id,
              }),
            })
              .then(res => res.json())
              .then(checkData => {
                if (checkData?.data?.isDuplicate && checkData?.data?.duplicates?.length > 0) {
                  const dups = checkData.data.duplicates;
                  const dupInfo = dups.map((d: any) => {
                    const itemsStr = d.items?.map((i: any) => `${i.product_name} x${i.quantity}`).join(', ') || '';
                    return `${d.customer_name || ''} - ${d.status} - ${d.total_price?.toLocaleString()} so'm${itemsStr ? ` (${itemsStr})` : ''}`;
                  }).join('\n');

                  playErrorSound();
                  setConfirmModal({
                    isOpen: true,
                    type: 'duplicate',
                    order: newOrder,
                    qrCode: scannedCode,
                    message: `Diqqat! Bu buyurtma bazada allaqachon mavjud!\n\n${dupInfo}\n\nRo'yxatdan olib tashlansinmi?`,
                  });
                }
              })
              .catch(() => { /* Backend tekshirish xatoligi - e'tiborsiz */ });
          }
        }
        return true;
      } else {
        // Buyurtma topilmadi - bu network error emas, retry kerak emas
        playErrorSound();
        showVisualFeedback('error', 'Topilmadi!');

        const emptyOrder: ExternalOrder = {
          id: `manual_${Date.now()}`,
          qrCode: scannedCode,
          full_name: '',
          phone: '',
          items: [],
          total_price: 0,
          selected: true,
        };

        setConfirmModal({
          isOpen: true,
          type: 'not_found',
          order: emptyOrder,
          qrCode: scannedCode,
          message: `Tashqi saytda buyurtma topilmadi (QR: ${scannedCode}). Baribir ro'yxatga qo'shilsinmi?`
        });

        return true; // No retry needed for "not found"
      }
    } catch (err: any) {
      const isNetworkError =
        err.name === 'AbortError' ||
        err.code === 'ECONNABORTED' ||
        err.code === 'ERR_NETWORK' ||
        /network|Failed to fetch/i.test(err.message || '');

      if (isNetworkError && attemptNumber < MAX_RETRY_ATTEMPTS) {
        // Retry
        message.loading({ content: `↻ ${scannedCode} - qayta urinish ${attemptNumber + 1}...`, key: scannedCode });
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS * attemptNumber));
        return processSingleScan(scannedCode, integrationSlug, attemptNumber + 1);
      }

      // Max retry reached yoki boshqa xatolik
      playErrorSound();
      showVisualFeedback('error', 'Xatolik!');
      const errorMsg =
        err.name === 'AbortError' || err.code === 'ECONNABORTED'
          ? 'Timeout'
          : (err.message || "Noma'lum xatolik");

      // Failed scans ga qo'shish
      setFailedScans(prev => {
        const existing = prev.find(f => f.code === scannedCode);
        if (existing) {
          return prev.map(f => f.code === scannedCode ? { ...f, attempts: attemptNumber, error: errorMsg } : f);
        }
        return [...prev, { code: scannedCode, error: errorMsg, attempts: attemptNumber }];
      });

      console.error("Scan error:", err);
      return false;
    }
  };

  // Bitta failed scan ni qayta urinish
  const retrySingleFailedScan = async (code: string) => {
    if (!selectedIntegration) return;

    // Failed scans dan olib tashlash
    setFailedScans(prev => prev.filter(f => f.code !== code));

    // Navbatga qo'shish
    scanQueueRef.current.push(code);
    setQueueLength(scanQueueRef.current.length);
    message.loading({ content: `↻ ${code} qayta urinilmoqda...`, key: code });

    processQueue();
  };

  // Barcha failed scans ni qayta urinish
  const retryAllFailedScans = async () => {
    if (!selectedIntegration || failedScans.length === 0) return;

    const codes = failedScans.map(f => f.code);
    setFailedScans([]);

    // Navbatga qo'shish
    scanQueueRef.current.push(...codes);
    setQueueLength(scanQueueRef.current.length);
    message.loading({ content: `↻ ${codes.length} ta buyurtma qayta urinilmoqda...`, key: 'retry-all' });

    processQueue();
  };

  // Failed scans ni tozalash
  const clearFailedScans = () => {
    setFailedScans([]);
    message.info("Muvaffaqiyatsiz skanlar tozalandi");
  };

  // Navbatni qayta ishlash
  const processQueue = async () => {
    if (isProcessingRef.current) return; // Allaqachon ishlayapti
    if (scanQueueRef.current.length === 0) return; // Navbat bo'sh
    if (!selectedIntegration) return;

    isProcessingRef.current = true;
    setLoading(true);

    while (scanQueueRef.current.length > 0) {
      const currentCode = scanQueueRef.current[0];

      // Navbatdan olib tashlash
      scanQueueRef.current = scanQueueRef.current.slice(1);
      setQueueLength(scanQueueRef.current.length);

      // Buyurtmani topish
      await processSingleScan(currentCode, selectedIntegration.slug);

      // Keyingi so'rovdan oldin 200ms kutish (server yukini kamaytirish)
      if (scanQueueRef.current.length > 0) {
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }

    isProcessingRef.current = false;
    setLoading(false);
  };

  // Scanner orqali avtomatik qidirish - navbatga qo'shish
  const handleScannerSearch = (scannedCode: string) => {
    if (!selectedIntegration || !isReady) return;

    // QR kod allaqachon ro'yxatda bormi?
    const existingOrder = ordersRef.current.find(o => o.qrCode === scannedCode);
    if (existingOrder) {
      playSuccessSound(); // Allaqachon mavjud - success sound
      showVisualFeedback('warning', 'Allaqachon mavjud!'); // Sariq rang
      return;
    }

    // QR kod allaqachon navbatda bormi?
    if (scanQueueRef.current.includes(scannedCode)) {
      message.info({ content: `${scannedCode} allaqachon navbatda`, key: scannedCode });
      return;
    }

    // Navbatga qo'shish
    scanQueueRef.current.push(scannedCode);
    setQueueLength(scanQueueRef.current.length);
    message.loading({ content: `Navbatga qo'shildi: ${scannedCode}`, key: scannedCode, duration: 1 });

    // Navbatni qayta ishlashni boshlash
    processQueue();
  };

  /**
   * MARKETPLACE SHU EKRAN ICHIDA OCHILADI.
   *
   * ⚠️ Avval alohida marshrutga (`/marketplace-intake`) o'tardi va
   * operator butunlay boshqa sahifada paydo bo'lardi: sarlavha,
   * tablar — hammasi yo'qolardi. Adosh oqimi esa aynan shu yerda
   * ochiladi. Operator uchun bu BITTA ish joyi.
   */
  if (selectedMarketplace) {
    /*
     * ⚠️ ANIQ BALANDLIK SHART.
     *
     * Skan ekrani ichida ro'yxat qolgan joyni egallaydi va «Qabul
     * qilish» tugmasi pastda qotib turadi — buning uchun otasida ANIQ
     * balandlik bo'lishi kerak. Bu yerda `h-full` zanjiri uzilgan
     * (tepadagi sarlavha va tablar oddiy oqimda), shuning uchun
     * balandlik ekrandan hisoblanadi: 20rem (320px) = yuqori panel
     * (64px) + sarlavha va tablar (186px) + pastki bo'shliq (~70px).
     * Bular QAT'IY piksel — foiz emas — shuning uchun ayirish ham
     * qat'iy. Brauzerda o'lchandi: bo'sh joy 631px, ekran 617px.
     */
    return (
      <div className="h-[calc(100vh-20rem)] min-h-[22rem]">
        <MarketplaceIntake
          slug={selectedMarketplace}
          onBack={() => setSelectedMarketplace(null)}
        />
      </div>
    );
  }

  // Integratsiyalar ro'yxati
  if (!selectedIntegration) {
    return (
      <div className="flex flex-col gap-4 md:gap-5">
        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <IconTile icon={<Globe />} tone="emerald" size="lg" className="max-md:size-10 max-md:[&_svg]:size-5" />
            <div className="min-w-0">
              <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text md:text-lg">Integratsiyalar</h2>
              <p className="m-0 text-[13px] leading-snug text-bp-muted">
                QR kod orqali tashqi buyurtmalarni qidirish uchun integratsiyani tanlang
              </p>
            </div>
          </div>
          <div className="flex w-full items-center gap-2 md:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 md:flex-initial">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
              <input
                type="text"
                placeholder="Market qidirish..."
                value={integrationSearch}
                onChange={(e) => setIntegrationSearch(e.target.value)}
                className="h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-10 md:w-56 md:text-sm"
              />
            </div>
            <button
              onClick={() => refetchIntegrations()}
              disabled={integrationsLoading}
              aria-label="Yangilash"
              title="Yangilash"
              className="bp-focus flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:bg-bp-strip hover:text-bp-text disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg md:size-10"
            >
              <RefreshCw className={`size-[18px] ${integrationsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {integrationsLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="size-9 animate-spin text-bp-brand-ink" />
          </div>
        ) : filteredIntegrations.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Link2 />}
              title={integrationSearch ? "Integratsiya topilmadi" : "Faol integratsiya yo'q"}
              description={
                integrationSearch
                  ? `"${integrationSearch}" bo'yicha hech qanday market topilmadi`
                  : "Sozlamalar → Integratsiyalar bo'limidan yangi integratsiya qo'shing"
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
            {/* ── MARKETPLACE ulanishlari ── */}
            {marketplaces.map((mp) => (
              <div
                key={mp.id}
                onClick={() => setSelectedMarketplace(mp.slug)}
                className="cursor-pointer rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover"
              >
                <div className="flex items-center gap-3.5">
                  <div className={cx("flex size-12 shrink-0 items-center justify-center rounded-[10px] text-2xl", TONE_SOFT.violet)}>
                    🏬
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="m-0 truncate text-base font-bold text-bp-text">
                      {mp.name}
                    </h3>
                    <p className="m-0 text-[13px] font-semibold text-bp-brand-ink">
                      Marketplace — skan va qabul
                    </p>
                    <p className="m-0 mt-0.5 text-xs text-bp-muted">
                      Ko'p sotuvchili · qop bilan qabul qilinadi
                    </p>
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-bp-faint" />
                </div>
              </div>
            ))}

            {filteredIntegrations.map((integration: Integration) => (
              <div
                key={integration.id}
                onClick={() => handleSelectIntegration(integration)}
                className="cursor-pointer rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover"
              >
                <div className="flex items-center gap-3.5">
                  <div className={cx("flex size-12 shrink-0 items-center justify-center rounded-[10px] text-2xl", TONE_SOFT.emerald)}>
                    🔗
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="m-0 truncate text-base font-bold text-bp-text">{integration.name}</h3>
                    <p className="m-0 truncate text-[13px] text-bp-muted">
                      Market: {integration.market?.name || 'Noma\'lum'}
                    </p>
                    {integration.total_synced_orders && integration.total_synced_orders > 0 && (
                      <div className="mt-1 flex items-center gap-2">
                        <p className="m-0 text-xs font-semibold text-bp-ok">
                          ✓ {integration.total_synced_orders} ta sinxronlangan
                        </p>
                        <button
                          onClick={(e) => handleResetSyncedOrders(integration, e)}
                          disabled={resetSyncedOrders.isPending}
                          className="cursor-pointer rounded-bp-seg p-1 text-bp-faint transition-colors hover:bg-bp-bad-soft hover:text-bp-bad disabled:cursor-not-allowed disabled:opacity-50"
                          title="0 ga tushirish"
                        >
                          <RotateCcw className={`size-3.5 ${resetSyncedOrders.isPending ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                    )}
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-bp-faint" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Tanlangan integratsiya interfeysi
  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={handleBack}
          className="max-md:h-11"
        >
          <ArrowLeft />
          <span className="hidden sm:inline">Orqaga</span>
        </Button>
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className={cx("flex size-10 shrink-0 items-center justify-center rounded-[10px] text-xl", TONE_SOFT.emerald)}>
            🔗
          </div>
          <div className="min-w-0">
            <h2 className="m-0 truncate text-lg font-bold tracking-[-0.02em] text-bp-text">{selectedIntegration.name}</h2>
            <p className="m-0 truncate text-[13px] text-bp-muted">
              Market: {selectedIntegration.market?.name || 'Noma\'lum'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {isReady && (
            <Pill tone="emerald">
              <CheckCircle /> Ulangan
            </Pill>
          )}
          {selectedIntegration.total_synced_orders && selectedIntegration.total_synced_orders > 0 && (
            <div className={cx("hidden h-6 items-center gap-1.5 rounded-bp-pill px-2.5 text-xs font-semibold sm:inline-flex", TONE_SOFT.blue)}>
              <span>{selectedIntegration.total_synced_orders} ta sinxronlangan</span>
              <button
                onClick={(e) => handleResetSyncedOrders(selectedIntegration, e)}
                disabled={resetSyncedOrders.isPending}
                className="cursor-pointer rounded p-0.5 transition-colors hover:bg-bp-bad-soft hover:text-bp-bad disabled:cursor-not-allowed disabled:opacity-50"
                title="0 ga tushirish"
              >
                <RotateCcw className={`size-3.5 ${resetSyncedOrders.isPending ? 'animate-spin' : ''}`} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Auth loading */}
      {authLoading && (
        <Card className="p-8 text-center">
          <Loader2 className="mx-auto size-9 animate-spin text-bp-brand-ink" />
          <p className="m-0 mt-4 text-bp-muted">Ulanmoqda...</p>
        </Card>
      )}

      {/* Auth error - qayta urinish */}
      {!isReady && !authLoading && (
        <Card className="p-8 text-center">
          <AlertCircle className="mx-auto mb-3 size-12 text-bp-bad" />
          <p className="m-0 mb-2 font-bold text-bp-bad">Ulanishda xatolik!</p>
          {error && <p className="m-0 mb-4 text-sm text-bp-muted">{error}</p>}
          <Button
            variant="primary"
            onClick={() => handleSelectIntegration(selectedIntegration)}
            className="max-md:h-11"
          >
            Qayta urinish
          </Button>
        </Card>
      )}

      {/* Scanner holati va QR kod qidirish */}
      {isReady && !authLoading && (
        <>
          {/* Scanner Status Card */}
          <div className={`rounded-bp-card border-2 p-6 transition-colors ${
            loading
              ? 'border-bp-warn/40 bg-bp-warn-soft'
              : 'border-bp-ok/40 bg-bp-ok-soft'
          }`}>
            <div className="text-center">
              {loading ? (
                <>
                  <Loader2 className="mx-auto size-12 animate-spin text-bp-warn" />
                  <p className="m-0 mt-4 text-lg font-bold text-bp-warn">
                    Qidirilmoqda...
                  </p>
                </>
              ) : (
                <>
                  <div className="mx-auto mb-4 flex size-20 animate-pulse items-center justify-center rounded-full bg-bp-card">
                    <QrCode className="size-10 text-bp-ok" />
                  </div>
                  <p className="m-0 text-lg font-bold text-bp-ok">
                    Scanner tayyor!
                  </p>
                  <p className="m-0 mt-1 text-sm text-bp-muted">
                    QR kodni skanerlang - avtomatik qidiriladi
                  </p>

                  {/* Network Status */}
                  {!isOnline && (
                    <div className="mt-3 inline-flex items-center gap-2 rounded-bp-pill bg-bp-warn-soft px-3 py-1.5">
                      <div className="size-2 animate-pulse rounded-full bg-bp-warn" />
                      <span className="text-sm font-semibold text-bp-warn">Offline rejim</span>
                    </div>
                  )}

                  {/* Queue Status Indicator */}
                  {queueLength > 0 && (
                    <div className="mt-4 inline-flex items-center gap-2 rounded-bp-in border border-bp-border bg-bp-card p-3">
                      <Loader2 className="size-4 animate-spin text-bp-info" />
                      <span className="text-sm font-semibold text-bp-info">
                        Navbatda: {queueLength} ta buyurtma
                      </span>
                    </div>
                  )}

                  {/* Failed Scans Count */}
                  {failedScans.length > 0 && (
                    <div className="mt-2 inline-flex items-center gap-2 rounded-bp-pill bg-bp-bad-soft px-3 py-1.5">
                      <AlertCircle className="size-4 text-bp-bad" />
                      <span className="text-sm font-semibold text-bp-bad">
                        {failedScans.length} ta muvaffaqiyatsiz
                      </span>
                    </div>
                  )}

                  {scannerBuffer && (
                    <div className="mt-4 inline-block rounded-bp-in border border-bp-border bg-bp-card p-3">
                      <p className="m-0 mb-1 text-xs text-bp-faint">Skanerlanmoqda:</p>
                      <p className="m-0 font-mono text-lg font-bold text-bp-text">{scannerBuffer}</p>
                    </div>
                  )}

                  {capsLockOn && (
                    <div className="mx-auto mt-3 flex max-w-md items-center justify-center gap-2 rounded-bp-in border border-bp-warn/30 bg-bp-warn-soft px-4 py-2 text-sm text-bp-warn">
                      <AlertCircle className="size-4 flex-shrink-0" />
                      <span>
                        Caps Lock yoqiq — skaner harflari avtomatik to'g'rilanadi.
                        QR topilmasa, Caps Lock'ni o'chirib qayta skanerlang.
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-bp-card border-l-[3px] border-bp-bad bg-bp-bad-soft p-4">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 size-5 flex-shrink-0 text-bp-bad" />
                <div className="text-sm text-bp-bad">{error}</div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Buyurtmalar ro'yxati */}
      {orders.length > 0 && (
        <div className="flex max-h-[80vh] flex-col overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
          {/* Select all header */}
          <div className="flex flex-shrink-0 flex-wrap items-center justify-between gap-2 border-b border-bp-border bg-bp-strip px-4 py-2 md:px-5">
            <button
              onClick={toggleAllOrders}
              className="bp-focus flex h-11 cursor-pointer items-center gap-2 rounded-bp-seg text-sm text-bp-text transition-colors hover:text-bp-brand-ink md:h-8"
            >
              {orders.every(o => o.selected) ? (
                <CheckSquare className="size-5 text-bp-brand-ink" />
              ) : (
                <Square className="size-5 text-bp-faint" />
              )}
              <span className="hidden sm:inline">
                {orders.every(o => o.selected)
                  ? "Barchasini bekor qilish"
                  : "Barchasini tanlash"}
              </span>
            </button>
            <div className="flex items-center gap-3">
              <span className="text-[13px] text-bp-muted">
                {orders.filter(o => o.selected).length} ta tanlangan
              </span>
              {canSeePrice && (
                <>
                  <span className="text-bp-faint">•</span>
                  <span className="text-sm font-bold text-bp-text bp-num">
                    {orders.reduce((sum, o) => sum + (o.total_price || 0) + (o.delivery_price || 0), 0).toLocaleString()} so'm
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Orders list - scrollable */}
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3 md:space-y-3 md:p-4">
            {orders.map((order, index) => (
              <div
                key={order.id || order.qrCode || index}
                onClick={() => toggleOrderSelection(order.id)}
                className={`cursor-pointer rounded-bp-in border p-3 transition-colors sm:px-4 sm:py-3.5 ${
                  order.selected
                    ? "border-bp-focus bg-bp-card-2 shadow-bp-ring"
                    : "border-bp-border bg-bp-card-2 hover:border-bp-line-hover"
                }`}
              >
                {/* Top row: checkbox, index, badges and date */}
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {/* Checkbox */}
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleOrderSelection(order.id);
                      }}
                      className="flex-shrink-0"
                    >
                      {order.selected ? (
                        <CheckSquare className="size-[22px] text-bp-brand-ink" />
                      ) : (
                        <Square className="size-[22px] text-bp-faint" />
                      )}
                    </div>
                    <span className="text-[13px] font-bold text-bp-muted bp-num">
                      #{order.id || index + 1}
                    </span>
                    <span className={cx("inline-flex h-6 items-center gap-1 rounded-bp-pill px-2 text-xs font-semibold sm:px-2.5", TONE_SOFT.sky)}>
                      <Clock className="size-3" />
                      <span className="hidden sm:inline">{order.status || 'Yangi'}</span>
                    </span>
                    {selectedIntegration?.market?.default_tariff === "address" ? (
                      <span className={cx("inline-flex h-6 items-center gap-1 rounded-bp-pill px-2 text-xs font-semibold sm:px-2.5", TONE_SOFT.orange)}>
                        <Home className="size-3" />
                        <span className="hidden sm:inline">Uyga</span>
                      </span>
                    ) : (
                      <span className={cx("inline-flex h-6 items-center gap-1 rounded-bp-pill px-2 text-xs font-semibold sm:px-2.5", TONE_SOFT.blue)}>
                        <Building2 className="size-3" />
                        <span className="hidden sm:inline">Markazga</span>
                      </span>
                    )}
                  </div>
                  <span className="whitespace-nowrap text-xs text-bp-faint bp-num">
                    {order.created_at || new Date().toLocaleDateString('uz-UZ')}
                  </span>
                </div>

                {/* Main row: customer info + price + actions */}
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center sm:gap-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
                    {/* Name */}
                    <span className="truncate text-sm font-bold text-bp-text sm:text-[15px]">
                      {order.full_name || 'Mijoz'}
                    </span>
                    {/* Phone */}
                    {order.phone && (
                      <span className="flex items-center gap-1.5 text-[13px] text-bp-muted bp-num">
                        <Phone className="size-3.5 text-bp-faint" />
                        {(() => {
                          const cleanPhone = order.phone.replace(/\D/g, '');
                          if (cleanPhone.length === 9) {
                            return `+998 ${cleanPhone.slice(0, 2)} ${cleanPhone.slice(2, 5)} ${cleanPhone.slice(5, 7)} ${cleanPhone.slice(7)}`;
                          }
                          if (cleanPhone.length === 12 && cleanPhone.startsWith('998')) {
                            return `+${cleanPhone.slice(0, 3)} ${cleanPhone.slice(3, 5)} ${cleanPhone.slice(5, 8)} ${cleanPhone.slice(8, 10)} ${cleanPhone.slice(10)}`;
                          }
                          return order.phone;
                        })()}
                      </span>
                    )}
                    {/* Location */}
                    {order.address && (
                      <span className="flex items-center gap-1.5 truncate text-[13px] text-bp-muted">
                        <MapPin className="size-3.5 flex-shrink-0 text-bp-faint" />
                        <span className="truncate">{order.address}</span>
                      </span>
                    )}
                  </div>
                  {/* Price and actions */}
                  <div className="flex flex-shrink-0 items-center justify-between gap-3 border-t border-bp-border pt-2 sm:justify-end sm:gap-4 sm:border-t-0 sm:pt-0">
                    <p className="m-0 whitespace-nowrap text-sm font-bold text-bp-text bp-num sm:text-[15px]">
                      {((order.total_price || 0) + (order.delivery_price || 0)).toLocaleString()} so'm
                    </p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeOrder(order.id);
                      }}
                      className="bp-focus flex size-11 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-faint transition-colors hover:bg-bp-bad-soft hover:text-bp-bad sm:size-8"
                      title="O'chirish"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>

                {/* Products row */}
                {order.items && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {typeof order.items === 'string' ? (
                      order.items.split(',').slice(0, 4).map((item: string, idx: number) => (
                        <span
                          key={idx}
                          className="inline-flex h-[26px] items-center rounded-bp-seg border border-bp-border bg-bp-card px-2.5 text-[13px] text-bp-muted"
                        >
                          {item.trim()}
                        </span>
                      ))
                    ) : Array.isArray(order.items) ? (
                      order.items.slice(0, 4).map((item: any, idx: number) => (
                        <span
                          key={idx}
                          className="inline-flex h-[26px] items-center rounded-bp-seg border border-bp-border bg-bp-card px-2.5 text-[13px] text-bp-muted"
                        >
                          {item.name || item.product_name || item.title} x{item.quantity || item.count || 1}
                        </span>
                      ))
                    ) : null}
                    {Array.isArray(order.items) && order.items.length > 4 && (
                      <span className="self-center text-[13px] text-bp-faint">+{order.items.length - 4}</span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Accept button - fixed at bottom */}
          <div className="flex-shrink-0 border-t border-bp-border bg-bp-strip px-4 py-4 md:px-5">
            <Button
              variant="primary"
              size="lg"
              onClick={() => setIsAcceptConfirmOpen(true)}
              disabled={orders.filter(o => o.selected).length === 0 || receiveExternalOrders.isPending || batchProgress.isProcessing}
              className="w-full"
            >
              {receiveExternalOrders.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <CheckCircle />
              )}
              {receiveExternalOrders.isPending
                ? "Qabul qilinmoqda..."
                : `Qabul qilish (${orders.filter(o => o.selected).length} ta buyurtma)`}
            </Button>
          </div>
        </div>
      )}

      {/* Accept confirmation modal */}
      <Modal
        open={isAcceptConfirmOpen}
        onCancel={() => setIsAcceptConfirmOpen(false)}
        footer={null}
        centered
        closable={false}
        width={400}
      >
        <div className="py-4 text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-bp-ok-soft">
            <CheckCircle className="size-8 text-bp-ok" />
          </div>
          <h3 className="m-0 mb-2 text-lg font-bold text-bp-text">
            Buyurtmalarni qabul qilishni tasdiqlaysizmi?
          </h3>
          <p className="m-0 mb-6 text-sm text-bp-muted">
            {orders.filter(o => o.selected).length} ta tanlangan buyurtma qabul qilinadi.
          </p>
          <div className="flex gap-3">
            <Button
              size="lg"
              onClick={() => setIsAcceptConfirmOpen(false)}
              className="flex-1"
            >
              Bekor qilish
            </Button>
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                setIsAcceptConfirmOpen(false);
                handleAcceptOrders();
              }}
              className="flex-1"
            >
              Ha, qabul qilish
            </Button>
          </div>
        </div>
      </Modal>

      {/* Bo'sh holat */}
      {orders.length === 0 && isReady && !loading && !queueLength && (
        <Card>
          <EmptyState
            icon={<Package />}
            title="Skanerlangan buyurtmalar yo'q"
            description="QR kodni skanerlang - buyurtmalar avtomatik qo'shiladi"
          />
        </Card>
      )}

      {/* Navbat qayta ishlanmoqda */}
      {orders.length === 0 && isReady && queueLength > 0 && (
        <div className="rounded-bp-card border border-bp-border bg-bp-card p-8 text-center shadow-bp-card sm:p-12">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-bp-info-soft sm:size-16">
            <Loader2 className="size-8 animate-spin text-bp-info" />
          </div>
          <h3 className="m-0 mb-2 text-base font-bold text-bp-info sm:text-lg">
            Navbat qayta ishlanmoqda...
          </h3>
          <p className="m-0 text-sm text-bp-muted">
            {queueLength} ta buyurtma navbatda kutmoqda
          </p>
        </div>
      )}

      {/* Failed Scans - Internet uzilganda saqlanganlar */}
      {failedScans.length > 0 && isReady && (
        <div className="overflow-hidden rounded-bp-card border border-bp-danger-line bg-bp-bad-soft">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bp-danger-line p-4">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-5 text-bp-bad" />
              <h3 className="m-0 text-[15px] font-bold text-bp-bad">
                Muvaffaqiyatsiz skanlar ({failedScans.length})
              </h3>
              {!isOnline && (
                <span className="rounded-full bg-bp-card px-2 py-0.5 text-xs font-semibold text-bp-bad">
                  Offline
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={retryAllFailedScans}
                disabled={!isOnline}
                className="max-md:h-11"
              >
                <RefreshCw />
                Barchasini qayta urinish
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={clearFailedScans}
                className="max-md:h-11"
              >
                Tozalash
              </Button>
            </div>
          </div>

          {/* Failed scans list */}
          <div className="max-h-40 divide-y divide-bp-danger-line overflow-y-auto">
            {failedScans.map((scan) => (
              <div key={scan.code} className="flex items-center justify-between p-3">
                <div className="flex items-center gap-3">
                  <QrCode className="size-4 text-bp-bad" />
                  <div>
                    <span className="font-mono font-semibold text-bp-text">{scan.code}</span>
                    <p className="m-0 text-xs text-bp-bad">{scan.error} ({scan.attempts} urinish)</p>
                  </div>
                </div>
                <button
                  onClick={() => retrySingleFailedScan(scan.code)}
                  disabled={!isOnline}
                  className={`bp-focus flex size-11 items-center justify-center rounded-bp-ctl transition-colors md:size-9 ${
                    isOnline
                      ? 'cursor-pointer bg-bp-card text-bp-brand-ink hover:bg-bp-brand-soft'
                      : 'cursor-not-allowed bg-bp-dis-bg text-bp-dis-fg'
                  }`}
                >
                  <RefreshCw className="size-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Network Status Banner */}
      {!isOnline && isReady && (
        <div className="flex items-center gap-3 rounded-bp-card border-l-[3px] border-bp-warn bg-bp-warn-soft p-4">
          <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-bp-card">
            <AlertCircle className="size-5 text-bp-warn" />
          </div>
          <div>
            <h4 className="m-0 font-bold text-bp-warn">Internet uzilgan</h4>
            <p className="m-0 text-sm text-bp-warn">
              Skanerlashni davom ettiring - buyurtmalar saqlanadi va internet qaytganda avtomatik yuklanadi
            </p>
          </div>
        </div>
      )}

      {/* Batch Progress Modal */}
      {batchProgress.isProcessing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-bp-scrim backdrop-blur-sm" />

          {/* Modal */}
          <div className="relative w-full max-w-md rounded-bp-card bg-bp-card p-6 text-bp-text shadow-bp-pop">
            {/* Icon */}
            <div className="mx-auto mb-4 flex size-20 items-center justify-center rounded-full bg-bp-info-soft">
              <Loader2 className="size-10 animate-spin text-bp-info" />
            </div>

            {/* Title */}
            <h3 className="m-0 mb-2 text-center text-lg font-bold text-bp-text">
              Buyurtmalar qabul qilinmoqda...
            </h3>

            {/* Progress info */}
            <div className="mb-4 text-center">
              <p className="m-0 text-sm text-bp-muted bp-num">
                Batch: <span className="font-semibold text-bp-text">{batchProgress.currentBatch}</span> / {batchProgress.totalBatches}
              </p>
              <p className="m-0 text-sm text-bp-muted bp-num">
                Buyurtmalar: <span className="font-semibold text-bp-text">{batchProgress.processedOrders}</span> / {batchProgress.totalOrders}
              </p>
            </div>

            {/* Progress bar */}
            <div className="mb-4 h-3 w-full overflow-hidden rounded-full bg-bp-sub">
              <div
                className="bp-primary h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${(batchProgress.processedOrders / batchProgress.totalOrders) * 100}%` }}
              />
            </div>

            {/* Stats */}
            <div className="flex justify-center gap-6 text-sm">
              <div className="flex items-center gap-1.5">
                <CheckCircle className="size-4 text-bp-ok" />
                <span className="font-semibold text-bp-ok bp-num">{batchProgress.successCount}</span>
              </div>
              {batchProgress.failedCount > 0 && (
                <div className="flex items-center gap-1.5">
                  <AlertCircle className="size-4 text-bp-bad" />
                  <span className="font-semibold text-bp-bad bp-num">{batchProgress.failedCount}</span>
                </div>
              )}
            </div>

            {/* Warning */}
            <p className="m-0 mt-4 text-center text-xs text-bp-faint">
              Iltimos, sahifani yopmang va kuting...
            </p>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-bp-scrim backdrop-blur-sm"
            onClick={handleConfirmReject}
          />

          {/* Modal */}
          <div className="relative w-full max-w-md rounded-bp-card bg-bp-card p-6 text-bp-text shadow-bp-pop">
            {/* Icon */}
            <div className={`mx-auto mb-4 flex size-16 items-center justify-center rounded-full ${
              confirmModal.type === 'not_found'
                ? 'bg-bp-bad-soft'
                : 'bg-bp-warn-soft'
            }`}>
              <AlertCircle className={`size-8 ${
                confirmModal.type === 'not_found'
                  ? 'text-bp-bad'
                  : 'text-bp-warn'
              }`} />
            </div>

            {/* Title */}
            <h3 className="m-0 mb-2 text-center text-lg font-bold text-bp-text">
              {confirmModal.type === 'not_found' ? 'Buyurtma topilmadi!' : 'Dublikat buyurtma!'}
            </h3>

            {/* Message */}
            <p className="m-0 mb-6 text-center text-sm text-bp-muted">
              {confirmModal.message}
            </p>

            {/* QR Code */}
            <div className="mb-6 rounded-bp-in bg-bp-sub p-3">
              <div className="flex items-center justify-center gap-2">
                <QrCode className="size-5 text-bp-faint" />
                <span className="font-mono font-semibold text-bp-text">
                  {confirmModal.qrCode}
                </span>
              </div>
            </div>

            {/* Buttons */}
            <div className="flex gap-3">
              {confirmModal.type === 'not_found' ? (
                <Button
                  size="lg"
                  onClick={handleConfirmReject}
                  className="flex-1"
                >
                  Tushunarli
                </Button>
              ) : (
                <>
                  <Button
                    size="lg"
                    onClick={handleConfirmReject}
                    className="flex-1"
                  >
                    Bekor qilish
                  </Button>
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={handleConfirmAccept}
                    className="flex-1"
                  >
                    Baribir qo'shish
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============ VISUAL FEEDBACK OVERLAY ============ */}
      {visualFeedback.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none">
          {/* Overlay background */}
          <div
            className={`absolute inset-0 transition-opacity duration-200 ${
              visualFeedback.type === 'success'
                ? 'bg-green-500/20'
                : visualFeedback.type === 'warning'
                ? 'bg-amber-500/20'
                : 'bg-red-500/20'
            }`}
          />

          {/* Big icon */}
          <div className="relative flex flex-col items-center justify-center scan-feedback-anim">
            {/* Circle background */}
            <div
              className={`w-40 h-40 sm:w-52 sm:h-52 rounded-full flex items-center justify-center shadow-2xl ${
                visualFeedback.type === 'success'
                  ? 'bg-green-500 shadow-green-500/50'
                  : visualFeedback.type === 'warning'
                  ? 'bg-amber-500 shadow-amber-500/50'
                  : 'bg-red-500 shadow-red-500/50'
              }`}
            >
              {visualFeedback.type === 'success' ? (
                <CheckCircle className="w-24 h-24 sm:w-32 sm:h-32 text-white" strokeWidth={2.5} />
              ) : visualFeedback.type === 'warning' ? (
                <RefreshCw className="w-24 h-24 sm:w-32 sm:h-32 text-white" strokeWidth={2.5} />
              ) : (
                <XCircle className="w-24 h-24 sm:w-32 sm:h-32 text-white" strokeWidth={2.5} />
              )}
            </div>

            {/* Message text */}
            {visualFeedback.message && (
              <p
                className={`mt-6 text-2xl sm:text-3xl font-bold ${
                  visualFeedback.type === 'success'
                    ? 'text-green-600'
                    : visualFeedback.type === 'warning'
                    ? 'text-amber-600'
                    : 'text-red-600'
                }`}
              >
                {visualFeedback.message}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const TodayOrders = () => {
  const { t } = useTranslation("todayOrderList");
  const navigate = useNavigate();
  const [searchValue, setSearchValue] = useState("");
  const [searchData, setSearch] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("markets");
  const base =
    import.meta.env.BASE_URL && import.meta.env.BASE_URL !== "/"
      ? import.meta.env.BASE_URL.replace(/\/$/, "")
      : "";

  const debouncedSearch = useMemo(
    () =>
      debounce((value: string) => {
        setSearch(value || null);
      }, 500),
    []
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchValue(value);
    debouncedSearch(value);
  };

  const { pathname } = useLocation();
  const role = useSelector((state: RootState) => state.roleSlice);
  const canSeeTotal = role.role === "superadmin" || role.role === "admin";

  const normalizedPathname =
    base && pathname.startsWith(base)
      ? pathname.slice(base.length) || "/"
      : pathname;
  const isOnChildRoute = normalizedPathname.startsWith(
    "/order/markets/new-orders/",
  );

  useEffect(() => {
    // ⚠️ `replace` + faqat RO'YXAT sahifasida. Avval `navigate(id)` (push)
    // edi: market o'z sahifasiga o'tgach «orqaga» bosilsa yana shu ro'yxatga
    // qaytib, qayta yo'naltirilardi; bo'sh holatda `OrderView` ham
    // `navigate(-1)` qilardi — ikkisi aylanma (redirect loop) hosil qilardi.
    if (isOnChildRoute) return;
    if (role.role === "market" && role.id) {
      navigate(`${role.id}`, { replace: true });
    }
    // Operator uchun market_id ga redirect
    if (role.role === "operator" && role.market_id) {
      navigate(`${role.market_id}`, { replace: true });
    }
    // Rol/id profil yuklangach keladi — shunda ham yo'naltirish ishlasin.
  }, [pathname, role.role, role.id, role.market_id]);

  const handleProps = (id: string) => {
    navigate(`${id}`);
  };

  const isMarketOrOperator = role.role === "market" || role.role === "operator";
  const enabled = !isMarketOrOperator;

  const { getMarketsNewOrder } = useMarket();
  const { data, isLoading, refetch } = getMarketsNewOrder(
    enabled,
    searchData ? { search: searchData } : ""
  );

  useEffect(() => {
    if (enabled) {
      refetch();
    }
  }, [pathname]);

  if (isOnChildRoute) {
    return <Outlet />;
  }

  const markets = data?.data || [];

  // Format phone number
  const formatPhone = (phone: string | undefined) => {
    if (!phone) return "-";
    const cleaned = phone.replace(/\D/g, "");
    if (cleaned.length === 12 && cleaned.startsWith("998")) {
      return `+${cleaned.slice(0, 3)} ${cleaned.slice(3, 5)} ${cleaned.slice(5, 8)} ${cleaned.slice(8, 10)} ${cleaned.slice(10, 12)}`;
    }
    return phone;
  };

  // Calculate totals
  const totalOrders = markets.reduce((sum: number, m: any) => sum + (Number(m.length) || 0), 0);
  const totalPrice = markets.reduce((sum: number, m: any) => sum + (Number(m.orderTotalPrice) || 0), 0);

  // Qidiruv faqat «Marketlar» tabida — dizaynda sarlavha qatorida turadi
  const marketsSearch = (
    <div className="relative w-full md:w-72">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
      <input
        value={searchValue}
        onChange={handleSearchChange}
        className="h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-10 md:text-sm"
        type="text"
        placeholder={t("placeholder.search")}
      />
    </div>
  );

  // Markets content (useMemo bilan - focus yo'qolmasligi uchun)
  const marketsContent = (
    <>
      {/* Stats Cards */}
      {!isLoading && markets.length > 0 && (
        <div className={`grid grid-cols-2 gap-2.5 md:gap-4 ${canSeeTotal ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
          <Card className="min-w-0 p-3.5 md:px-[18px] md:py-4 lg:p-[18px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 md:flex-nowrap md:gap-3.5">
              <IconTile icon={<Store />} tone="violet" className="md:size-11 md:[&_svg]:size-5" />
              <div className="flex min-w-0 flex-[1_1_110px] flex-col gap-0.5">
                <p className="m-0 whitespace-nowrap text-xs text-bp-muted md:text-[13px]">Marketlar</p>
                <p className="m-0 whitespace-nowrap text-lg font-bold tracking-[-0.02em] text-bp-text bp-num md:text-[22px]">{markets.length} <span className="text-xs font-medium text-bp-muted md:text-[13px]">ta</span></p>
              </div>
            </div>
          </Card>
          <Card className="min-w-0 p-3.5 md:px-[18px] md:py-4 lg:p-[18px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 md:flex-nowrap md:gap-3.5">
              <IconTile icon={<ShoppingBag />} tone="blue" className="md:size-11 md:[&_svg]:size-5" />
              <div className="flex min-w-0 flex-[1_1_110px] flex-col gap-0.5">
                <p className="m-0 whitespace-nowrap text-xs text-bp-muted md:text-[13px]">Jami buyurtmalar</p>
                <p className="m-0 whitespace-nowrap text-lg font-bold tracking-[-0.02em] text-bp-text bp-num md:text-[22px]">{totalOrders} <span className="text-xs font-medium text-bp-muted md:text-[13px]">ta</span></p>
              </div>
            </div>
          </Card>
          {canSeeTotal && (
            <Card className="col-span-2 min-w-0 p-3.5 md:px-[18px] md:py-4 lg:col-span-1 lg:p-[18px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 md:flex-nowrap md:gap-3.5">
                <IconTile icon={<DollarSign />} tone="emerald" className="md:size-11 md:[&_svg]:size-5" />
                <div className="flex min-w-0 flex-[1_1_110px] flex-col gap-0.5">
                  <p className="m-0 whitespace-nowrap text-xs text-bp-muted md:text-[13px]">Umumiy summa</p>
                  <p className="m-0 whitespace-nowrap text-lg font-bold tracking-[-0.02em] text-bp-text bp-num md:text-[22px]">{totalPrice.toLocaleString()} <span className="text-xs font-medium text-bp-muted md:text-[13px]">so'm</span></p>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <Skeleton stats={canSeeTotal ? 3 : 2} />
      ) : markets.length === 0 ? (
        <Card>
          {searchData ? (
            <EmptyState
              icon={<Search />}
              title="Natija topilmadi"
              description={<>"{searchValue}" bo'yicha hech qanday market topilmadi</>}
            />
          ) : (
            <EmptyState
              icon={<Package />}
              title="Yangi buyurtmalar yo'q"
              description="Hozircha hech qanday market yangi buyurtmalarga ega emas"
            />
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Desktop Table */}
          <div className={cx("hidden md:block", TABLE.wrap)}>
            <table className={TABLE.table}>
              <thead>
                <tr className={TABLE.headRow}>
                  <th className={cx(TABLE.th, "w-10 max-lg:px-2.5")}>#</th>
                  <th className={cx(TABLE.th, "max-lg:px-2.5")}>{t("market")}</th>
                  <th className={cx(TABLE.th, "max-lg:px-2.5")}>{t("phone")}</th>
                  {canSeeTotal && <th className={cx(TABLE.th, TABLE.num, "max-lg:px-2.5")}>{t("totalPrice")}</th>}
                  <th className={cx(TABLE.th, "text-center max-lg:px-2.5")}>Buyurtmalar</th>
                  <th className={cx(TABLE.th, "w-10 max-lg:px-2.5")}></th>
                </tr>
              </thead>
              <tbody>
                {markets.map((item: any, inx: number) => (
                  <tr
                    key={item?.market?.id}
                    onClick={() => handleProps(item?.market?.id)}
                    className={cx(TABLE.row, "cursor-pointer")}
                  >
                    <td className={cx(TABLE.td, "max-lg:px-2.5")}>
                      <span className="text-bp-faint bp-num">
                        {inx + 1}
                      </span>
                    </td>
                    <td className={cx(TABLE.td, "max-lg:px-2.5")}>
                      <div className="flex items-center gap-2.5">
                        <IconTile icon={<Store />} tone="violet" size="sm" />
                        <span className="whitespace-nowrap font-semibold text-bp-text">
                          {item?.market?.name}
                        </span>
                      </div>
                    </td>
                    <td className={cx(TABLE.td, "max-lg:px-2.5")}>
                      <span className="flex items-center gap-1.5 whitespace-nowrap text-bp-muted bp-num">
                        <Phone className="size-3.5 shrink-0 text-bp-faint" />
                        {formatPhone(item?.market?.phone_number)}
                      </span>
                    </td>
                    {canSeeTotal && (
                      <td className={cx(TABLE.td, TABLE.num, "max-lg:px-2.5")}>
                        <span className="font-semibold text-bp-text">
                          {item?.orderTotalPrice?.toLocaleString()} <span className="text-xs font-medium text-bp-muted">so'm</span>
                        </span>
                      </td>
                    )}
                    <td className={cx(TABLE.td, "text-center max-lg:px-2.5")}>
                      <Pill tone="emerald">
                        <Package />
                        {item?.length} ta
                      </Pill>
                    </td>
                    <td className={cx(TABLE.td, "text-bp-faint max-lg:px-2.5")}>
                      <ChevronRight className="inline-block size-4" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="divide-y divide-bp-border md:hidden">
            {markets.map((item: any) => (
              <div
                key={item?.market?.id}
                onClick={() => handleProps(item?.market?.id)}
                className="flex cursor-pointer flex-col gap-2.5 px-4 py-3.5 transition-colors hover:bg-bp-row-hover"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <IconTile icon={<Store />} tone="violet" />
                    <div className="min-w-0">
                      <p className="m-0 truncate text-[15px] font-semibold text-bp-text">
                        {item?.market?.name}
                      </p>
                      <p className="m-0 mt-0.5 flex items-center gap-1.5 text-[13px] text-bp-muted bp-num">
                        <Phone className="size-3 shrink-0" />
                        {formatPhone(item?.market?.phone_number)}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="size-[18px] shrink-0 text-bp-faint" />
                </div>
                <div className="flex items-center justify-between gap-2.5 pl-[50px]">
                  <div className="flex items-center gap-4">
                    <Pill tone="emerald">
                      <Package />
                      {item?.length} ta
                    </Pill>
                  </div>
                  {canSeeTotal && (
                    <span className="whitespace-nowrap font-bold text-bp-text bp-num">
                      {item?.orderTotalPrice?.toLocaleString()} <span className="text-xs font-medium text-bp-muted">so'm</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );

  // «Tashqi buyurtmalar» tabi ochiqmi — kontent va qidiruv shu bitta shartga bog'liq
  const isExternalTab =
    activeTab === "external" && (role.role === "superadmin" || role.role === "admin" || role.role === "registrator");

  return (
    <div>
      <div className="flex w-full flex-col gap-4 px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
          <PageHeader
            icon={<ShoppingBag />}
            title={t("title")}
            subtitle="Yangi buyurtmalar mavjud marketlar ro'yxati"
          />
          {!isExternalTab && marketsSearch}
        </div>

        {/* Custom Tabs - faqat superadmin, admin, registrator uchun */}
        {(role.role === "superadmin" || role.role === "admin" || role.role === "registrator") && (
          <div className="flex gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 md:self-start">
            {/* Markets Tab */}
            <button
              onClick={() => setActiveTab("markets")}
              className={`bp-focus flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-2.5 text-sm font-semibold transition md:h-9 md:flex-none md:px-4 ${
                activeTab === "markets"
                  ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                  : "text-bp-muted hover:text-bp-text"
              }`}
            >
              <span>Marketlar</span>
              {markets.length > 0 && (
                <span className={`inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs bp-num ${
                  activeTab === "markets"
                    ? "bp-primary"
                    : "bg-bp-sub text-bp-muted"
                }`}>
                  {markets.length}
                </span>
              )}
            </button>

            {/* External Orders Tab */}
            <button
              onClick={() => setActiveTab("external")}
              className={`bp-focus flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-2.5 text-sm font-semibold transition md:h-9 md:flex-none md:px-4 ${
                activeTab === "external"
                  ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                  : "text-bp-muted hover:text-bp-text"
              }`}
            >
              <span>Tashqi buyurtmalar</span>
            </button>
          </div>
        )}

        {/* Tab Content */}
        {isExternalTab
          ? <ExternalOrdersTab />
          : marketsContent}
      </div>
    </div>
  );
};

export default memo(TodayOrders);
