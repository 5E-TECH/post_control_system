import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Check, Printer, Trash2, ArrowLeft, Search, Package, Home, MapPin, Phone, User, Store, Calendar, Send, Loader2, CheckCircle, XCircle, RefreshCw, ChevronDown, Globe, FileText, AlertTriangle, Repeat, Truck, Edit3 } from "../../../../../shared/ui/icons";
import { Button, TONE_SOFT, cx } from "../../../../../shared/ui/bp";

// Skeleton Loading Component
const SkeletonCard = () => (
  <div className="animate-pulse rounded-bp-in border border-bp-border bg-bp-card-2 p-3 md:px-3.5">
    <div className="flex items-center gap-3.5">
      <div className="size-5 shrink-0 rounded-md bg-bp-skel" />
      <div className="grid flex-1 grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <div className="h-4 w-28 rounded bg-bp-skel" />
        <div className="h-4 w-20 rounded bg-bp-skel" />
        <div className="h-4 w-20 rounded bg-bp-skel" />
        <div className="h-4 w-16 rounded bg-bp-skel" />
        <div className="h-6 w-24 rounded-bp-pill bg-bp-skel" />
        <div className="h-4 w-20 rounded bg-bp-skel" />
      </div>
    </div>
  </div>
);

const MailDetailSkeleton = () => (
  <div className="w-full text-bp-text">
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
      {/* Header Skeleton */}
      <div className="flex flex-col gap-4 md:gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="size-10 shrink-0 animate-pulse rounded-bp-ctl bg-bp-skel" />
            <div className="size-11 shrink-0 animate-pulse rounded-[10px] bg-bp-skel" />
            <div className="flex flex-col gap-2">
              <div className="h-6 w-48 animate-pulse rounded bg-bp-skel" />
              <div className="h-4 w-32 animate-pulse rounded bg-bp-skel" />
            </div>
          </div>
          <div className="h-12 w-full animate-pulse rounded-bp-ctl bg-bp-skel md:h-10 md:w-[280px]" />
        </div>

        {/* Stats Cards Skeleton */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3 lg:grid-cols-[repeat(auto-fit,minmax(240px,1fr))] lg:gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card lg:px-[18px] lg:py-4">
              <div className="flex items-center gap-3 lg:gap-3.5">
                <div className="size-11 shrink-0 animate-pulse rounded-[10px] bg-bp-skel" />
                <div className="flex flex-col gap-1.5">
                  <div className="h-3 w-16 animate-pulse rounded bg-bp-skel" />
                  <div className="h-5 w-12 animate-pulse rounded bg-bp-skel" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Content Skeleton */}
      <div className="flex flex-col rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
        <div className="flex items-center gap-3 border-b border-bp-border px-4 py-4 md:px-5">
          <div className="size-5 animate-pulse rounded-md bg-bp-skel" />
          <div className="h-4 w-32 animate-pulse rounded bg-bp-skel" />
        </div>
        <div className="flex flex-col gap-2 p-3 md:px-4 md:py-3.5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </div>
    </div>
  </div>
);
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { usePost } from "../../../../../shared/api/hooks/usePost";
import Popup from "../../../../../shared/ui/Popup";
import { useApiNotification } from "../../../../../shared/hooks/useApiNotification";
import { useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import { resetDownload } from "../../../../../shared/lib/features/excel-download-func/excelDownloadFunc";
import { usePostScanner } from "../../../../../shared/components/post-scanner";
import { exportToExcel } from "../../../../../shared/helpers/export-download-excel-with-courier";
import { generateCourierReceipt } from "../../../../../shared/helpers/generate-courier-receipt";
import {
  generateElchiBagLabel,
  type ElchiBagLabelData,
} from "../../../../../shared/helpers/generate-elchi-bag-label";
import ConfirmPopup from "../../../../../shared/components/confirmPopup";
import { useOrder } from "../../../../../shared/api/hooks/useOrder";
import { buildAdminPath } from "../../../../../shared/const";
import { debounce } from "../../../../../shared/helpers/DebounceFunc";
import { normalizeQrToken } from "../../../../../shared/helpers/normalizeQrToken";
import ReplacementBadge from "../../../../../shared/components/replacement-badge";
import {
  useElchiDispatch,
  ELCHI_PROVIDER,
  elchiGateBlockedCount,
  type ElchiGatePreview,
} from "../../../../../shared/api/hooks/useElchiDispatch";
import ElchiFixCustomerModal, {
  type ElchiFixTarget,
} from "../../../../integrations/components/elchi/ElchiFixCustomerModal";
import CarrierApiChip from "../../../../../shared/components/carrier-api-chip";

const MailDetail = () => {
  const dispatch = useDispatch();
  const { t } = useTranslation("mails");

  const { id } = useParams();
  const { state } = useLocation();
  const regionName = state?.regionName;

  // Local search state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const debouncedSetSearch = useMemo(
    () =>
      debounce((value: string) => {
        setDebouncedSearch(value);
      }, 400),
    []
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);
    debouncedSetSearch(value);
  };

  const role = useSelector((state: RootState) => state.roleSlice.role);

  const { getPostById, sendAndGetCouriersByPostId, sendPost, createBrowserPrint, createThermalPdf, reassignPost } =
    usePost();
  const { deleteOrders } = useOrder();
  const { mutate: sendAndGetCouriers } = sendAndGetCouriersByPostId();
  const { mutate: sendCouriersToPost, isPending } = sendPost();

  // Reassign courier state
  const [showReassign, setShowReassign] = useState(false);
  const [reassignCouriers, setReassignCouriers] = useState<any[]>([]);
  const [selectedCourierId, setSelectedCourierId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);

  const [isPrintDisabled, setIsPrintDisabled] = useState(false);
  const [confirmPopup, setConfirmPopup] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [printDropdownOpen, setPrintDropdownOpen] = useState<string | null>(null);
  const [bulkPrintDropdownOpen, setBulkPrintDropdownOpen] = useState(false);
  const printDropdownRef = useRef<HTMLDivElement>(null);
  const bulkPrintDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (printDropdownRef.current && !printDropdownRef.current.contains(e.target as Node)) {
        setPrintDropdownOpen(null);
      }
      if (bulkPrintDropdownRef.current && !bulkPrintDropdownRef.current.contains(e.target as Node)) {
        setBulkPrintDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleBrowserPrint = (orderIds: string[]) => {
    if (isPrintDisabled || orderIds.length === 0) return;
    setIsPrintDisabled(true);
    setPrintDropdownOpen(null);
    setBulkPrintDropdownOpen(false);
    createBrowserPrint.mutate({ orderIds }, {
      onSuccess: (res: any) => {
        const html = res?.data?.html || res?.html;
        if (html) {
          const printWindow = window.open("", "_blank");
          if (printWindow) {
            printWindow.document.write(html);
            printWindow.document.close();
            handleSuccess("Chek tayyor");
          } else {
            handleApiError(null, "Brauzer yangi oyna ochishga ruxsat bermadi. Popup blockerni o'chiring.");
          }
        } else {
          handleApiError(null, "Chek ma'lumotlari topilmadi");
        }
      },
      onError: (err: any) => {
        handleApiError(err, "Chek yaratishda xatolik yuz berdi");
      },
      onSettled: () => {
        setTimeout(() => setIsPrintDisabled(false), 3000);
      },
    });
  };

  const handleThermalPdf = (orderIds: string[]) => {
    if (isPrintDisabled || orderIds.length === 0) return;
    setIsPrintDisabled(true);
    setPrintDropdownOpen(null);
    setBulkPrintDropdownOpen(false);
    createThermalPdf.mutate({ orderIds }, {
      onSuccess: (res: any) => {
        const blob = new Blob([res.data], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank");
        handleSuccess("PDF tayyor — saqlang yoki chop eting");
      },
      onError: (err: any) => {
        handleApiError(err, "PDF yaratishda xatolik yuz berdi");
      },
      onSettled: () => {
        setTimeout(() => setIsPrintDisabled(false), 3000);
      },
    });
  };

  const hanlerDelete = (id: string) => {
    deleteOrders.mutate(id, {
      onSuccess: () => {
        handleSuccess("Order muvaffaqiyatli o'chirildi");
      },
      onError: (err: any) => {
        handleApiError(err, "Orderni o'chirishda xatolik yuz ber");
      },
    });
  };

  const [params] = useSearchParams();
  const status = params.get("status");

  let endpoint = "";
  let condition = false;

  if (status === "received") {
    endpoint = "";
    condition = true;
  } else if (["canceled", "canceled_received"].includes(status as string)) {
    endpoint = "rejected/";
    condition = true;
  } else {
    endpoint = "";
    condition = true;
  }

  const { data, isLoading, refetch } = getPostById(id as string, endpoint, condition);
  const postData = data?.data?.allOrdersByPostId || data?.data;
  // Sarlavha uchun viloyat: ro'yxatdan kelganda `state` da bor; to'g'ridan-
  // to'g'ri ochilganda (yangilash, havola) `state` yo'q — buyurtmalarning
  // tumani orqali olinadi (server `district.region` ni qaytaradi).
  type WithRegion = { district?: { region?: { name?: string } } };
  const titleRegion: string | undefined =
    regionName ||
    (Array.isArray(postData)
      ? (postData as WithRegion[]).find((o) => o?.district?.region?.name)
          ?.district?.region?.name
      : undefined);

  // Filter locally by name or phone
  const filteredPostData = useMemo(() => {
    if (!postData || !Array.isArray(postData)) return postData;
    if (!debouncedSearch) return postData;

    const searchLower = debouncedSearch.toLowerCase();
    return postData.filter((order: any) => {
      const name = order?.customer?.name?.toLowerCase() || "";
      const phone = order?.customer?.phone_number || "";
      return name.includes(searchLower) || phone.includes(debouncedSearch);
    });
  }, [postData, debouncedSearch]);

  // Takroriy telefon raqamlarni aniqlash
  const duplicateInfo = useMemo(() => {
    if (!postData || !Array.isArray(postData)) return { groups: [] as { phone: string; orders: any[] }[], orderIds: new Set<string>() };

    const phoneMap = new Map<string, any[]>();
    for (const order of postData) {
      const phone = (order?.customer?.phone_number || "").replace(/\D/g, "");
      if (!phone) continue;
      if (!phoneMap.has(phone)) phoneMap.set(phone, []);
      phoneMap.get(phone)!.push(order);
    }

    const groups: { phone: string; orders: any[] }[] = [];
    const orderIds = new Set<string>();

    for (const [, orders] of phoneMap) {
      if (orders.length > 1) {
        groups.push({ phone: orders[0]?.customer?.phone_number || "", orders });
        orders.forEach((o: any) => orderIds.add(o.id));
      }
    }

    return { groups, orderIds };
  }, [postData]);

  // ── Skaner manifesti (client-side tekshirish) ──────────────────────────
  // Backend `checkPost` predikatini AYNAN takrorlaymiz: faqat status==='received'
  // va shu pochtaga (post_id===id) tegishli buyurtmalar kiritiladi. Tokenlar
  // normalizeQrToken bilan (server bilan bir xil) normallashtiriladi. Shu Map
  // orqali har skan ~0ms da, internetga bog'liq bo'lmagan holda tekshiriladi.
  const scanManifest = useMemo(() => {
    const m = new Map<string, string>();
    if (Array.isArray(postData)) {
      for (const o of postData) {
        if (o?.status === "received" && o?.post_id === id && o?.qr_code_token) {
          m.set(normalizeQrToken(o.qr_code_token), o.id);
        }
      }
    }
    return m;
  }, [postData, id]);

  // Skaner: manifest topilmasa, yangi qo'shilgan buyurtmani tutish uchun refetch
  // bilan birga serverga bir martalik fallback (usePostScanner ichida).
  const { visualFeedback } = usePostScanner(refetch, setSelectedIds, {
    manifest: scanManifest,
    postId: id,
  });

  useEffect(() => {
    if (postData && !initialized) {
      setSelectedIds([]);
      setInitialized(true);
    }
  }, [postData, initialized]);

  const [isShow, setIsShow] = useState(false);
  const [couriers, setCouriers] = useState<any[]>([]);
  const [superCouriers, setSuperCouriers] = useState<any[]>([]);
  const { handleSuccess, handleApiError, handleWarning } = useApiNotification();

  // ══════════════════ ELCHI (virtual kuryer) ══════════════════
  const {
    previewGate,
    useDispatchStatus: useElchiDispatchStatus,
    retryDispatch,
  } = useElchiDispatch();

  const [gatePreview, setGatePreview] = useState<ElchiGatePreview | null>(null);
  /** Elchi rad etgan buyurtma — mijoz ma'lumotini tuzatish oynasi (1-topilma). */
  const [elchiFixTarget, setElchiFixTarget] = useState<ElchiFixTarget | null>(
    null,
  );
  /** Jo'natilgandan keyin holat oynasi ochiladigan pochta. */
  const [elchiDispatchPostId, setElchiDispatchPostId] = useState<string | null>(
    null,
  );
  /** Serverga jo'natilgan buyurtmalar soni — "nechtasi qoldi"ni bilish uchun. */
  const [elchiExpected, setElchiExpected] = useState(0);
  /** Jo'natilgan Elchi pochtasining qop yorlig'i — qayta chop etish uchun. */
  const [elchiBagLabel, setElchiBagLabel] = useState<ElchiBagLabelData | null>(
    null,
  );
  const {
    data: elchiDispatch,
    refetch: refetchElchiDispatch,
    isFetching: isElchiFetching,
  } = useElchiDispatchStatus(elchiDispatchPostId ?? undefined, elchiExpected);

  const elchiDelivered = elchiDispatch?.delivered ?? 0;
  const elchiFailed = elchiDispatch?.failed ?? 0;
  const elchiPending = Math.max(0, elchiExpected - elchiDelivered - elchiFailed);

  /** Tanlangan kuryer obyekti — ikkala ro'yxatdan qidiriladi. */
  const selectedCourier = useMemo(
    () =>
      [...couriers, ...superCouriers].find(
        (c) => c?.id === selectedCourierId,
      ),
    [couriers, superCouriers, selectedCourierId],
  );
  const isElchiSelected =
    selectedCourier?.external_provider === ELCHI_PROVIDER;
  const gateDistrictBlocked = gatePreview?.blocked?.length ?? 0;
  const gateInvalidCustomers = gatePreview?.invalid_customers ?? [];
  /** Yorliq QR'i Elchi formatiga mos emas (SF9). */
  const gateInvalidLabels = gatePreview?.invalid_labels ?? [];
  /** Elchi'da avvalgi posilkasi bor (bekor/qabul qilingan) — qayta yaratilmaydi. */
  const gatePreviousShipments = gatePreview?.previous_shipments ?? [];
  /**
   * Darvozadan o'tmaydigan buyurtmalar — tuman, mijoz ma'lumoti yoki yorliq
   * (qop-3, SF9). Noyob buyurtmalar sanaladi.
   */
  const gateBlocked = elchiGateBlockedCount(gatePreview);

  /**
   * Elchi tanlanganda darvozani OLDINDAN tekshiramiz.
   *
   * Server qoidasi "hammasi yoki hech biri" — bitta ruxsatsiz tuman BUTUN
   * pochtani rad etadi. Operator tugmani bosishdan oldin qaysi buyurtma
   * to'sayotganini ko'rishi kerak, aks holda sabab noaniq xato bo'lib chiqadi.
   */
  useEffect(() => {
    if (!isElchiSelected || selectedIds.length === 0) {
      setGatePreview(null);
      return;
    }
    previewGate.mutate(selectedIds, {
      onSuccess: (res) => setGatePreview(res),
      // Tekshiruv o'zi yiqilsa TO'SMAYMIZ — haqiqiy darvoza baribir
      // serverda ishlaydi, UI shunchaki oldindan ogohlantira olmaydi.
      onError: () => setGatePreview(null),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isElchiSelected, selectedCourierId, selectedIds]);



  const handleClick = (id: string) => {
    if (selectedIds.length === 0) {
      handleWarning(
        "Buyurtma tanlanmagan",
        "Buyurtmani tanlab keyin jo'nata olasiz"
      );
      return;
    }

    sendAndGetCouriers(id as string, {
      onSuccess: (res) => {
        if (res?.data?.moreThanOneCourier) {
          setCouriers(res?.data?.couriers || []);
          setSuperCouriers(res?.data?.superCouriers || []);
          setIsShow(true);
        } else {
          // Yagona kuryer avtomatik tanlanadi — u Elchi vakili ham
          // bo'lishi mumkin, shu bois obyektning o'zini ushlab qolamiz.
          const chosenCourier = res?.data?.couriers?.[0];
          const chosenIsElchi =
            chosenCourier?.external_provider === ELCHI_PROVIDER;
          const post = {
            orderIds: selectedIds,
            courierId: chosenCourier?.id,
          };

          sendCouriersToPost(
            { id, data: post },
            {
              // ⚠️ `async` — ichida `await exportToExcel(...)` bor.
              onSuccess: async (res) => {

                const courierName = res?.data?.updatedPost?.courier?.name;
                // Elchi: qop yorlig'i Excel'dan OLDIN — Excel yiqilsa ham chiqsin.
                if (chosenIsElchi) startElchiBagLabel(res?.data);
                // Server HAQIQATAN jo'natgan buyurtmalar soni (stale tanlovlar
                // post_id bo'yicha tushib qolgan bo'lishi mumkin). Tanlangandan
                // kam bo'lsa — operatorni ogohlantiramiz.
                const sentCount = res?.data?.newOrders?.length ?? selectedIds.length;
                if (sentCount < selectedIds.length) {
                  handleWarning(
                    `Pochta ${courierName} kuryerga jo'natildi`,
                    `Tanlangan ${selectedIds.length} tadan ${sentCount} tasi jo'natildi (qolganlari endi bu pochtada emas).`,
                  );
                } else {
                  handleSuccess(
                    `Pochta ${courierName} kuryerga jo'natildi (${sentCount} ta)`,
                  );
                }

                try {
                  const mails = res?.data?.newOrders;

                  const exportData = mails?.map((mail: any, inx: number) => ({
                    N: inx + 1,
                    Mijoz: mail?.customer?.name || "",
                    "Telefon raqam": mail?.customer?.phone_number,
                    Firma: mail?.market?.name,
                    Narxi: Number((mail?.total_price ?? 0) / 1000),
                    Manzil:
                      mail?.where_deliver == "center"
                        ? "Markazgacha"
                        : "Uygacha",
                    Tuman: mail?.district?.name || mail?.customer?.district?.name,
                    Izoh: mail?.comment || "",
                  }));

                  /**
                   * ⚠️ `await` SHART. `exportToExcel` — ASYNC (QR
                   * generatsiya + exceljs buffer). Avval u `await`siz
                   * chaqirilardi, ya'ni «floating promise» bo'lib
                   * quyidagi `catch` ga TUSHMASDI, `handleSuccess` esa
                   * fayl yozilishini kutmasdan darhol ishlardi.
                   */
                  const written = await exportToExcel(
                    exportData || [],
                    "pochtalar",
                    {
                      qrCodeToken: res?.data?.updatedPost?.qr_code_token,
                      regionName: res?.data?.updatedPost?.region?.name,
                      courierName,
                      totalOrders: res?.data?.postTotalInfo?.total,
                      date: res?.data?.updatedPost?.created_at,
                    },
                  );

                  // Virtual kuryer (Elchi) uchun kuryer cheki yo'q — uning
                  // o'rniga yuqorida qop yorlig'i chiqdi.
                  if (!chosenIsElchi) {
                    generateCourierReceipt({
                      qrCodeToken: res?.data?.updatedPost?.qr_code_token,
                      courierName: courierName || "",
                      regionName: res?.data?.updatedPost?.region?.name || "",
                      courierPhone:
                        res?.data?.updatedPost?.courier?.phone_number || "",
                      orderCount: res?.data?.postTotalInfo?.total,
                      date: res?.data?.updatedPost?.created_at,
                    });
                  }

                  if (written) {
                    handleSuccess("Buyurtmalar muvaffaqiyatli export qilindi");
                  } else {
                    handleWarning(
                      "Excel yaratilmadi",
                      "Bu pochtada eksport qilinadigan buyurtma topilmadi.",
                    );
                  }
                } catch (error) {

                  handleApiError(error, "Excel yuklashda xatolik");
                } finally {
                  dispatch(resetDownload());
                }

                if (chosenIsElchi) {
                  setElchiExpected(sentCount);
                  /**
                   * ⚠️ JAVOBDAGI pochta id'si olinadi, marshrutdagi EMAS.
                   *
                   * Qisman jo'natishda server YANGI pochta yaratadi: tanlangan
                   * buyurtmalar unga ko'chadi, qolganlari eski pochtada
                   * qoladi. Elchi yozuvlari yangi pochtaga bog'lanadi, shu
                   * bois eski id bilan so'rasak holat abadiy "0/N" ko'rinardi.
                   */
                  setElchiDispatchPostId(res?.data?.updatedPost?.id ?? id);
                } else {
                  navigate(buildAdminPath("mails"));
                }
              },
              onError: (err: any) =>
                handleApiError(
                  err,
                  "Kuryerga pochta yuborishda xatolik yuz berdi"
                ),
            }
          );
        }
      },
      onError: (err: any) =>
        handleApiError(err, "Kuryerlarni olishda xatolik yuz berdi"),
    });
  };

  const handleSelectedCourier = (id: string) => {
    setSelectedCourierId(id);
  };

  const navigate = useNavigate();

  /**
   * Elchi QOP YORLIG'I — pochta (qop) ustiga yopishtiriladi, Elchi operatori
   * uni bitta skan bilan qabul qiladi. Kuryer cheki EMAS: uning QR'i
   * `post_<token>`, Elchi esa prefikssiz tokenni kutadi.
   */
  const printElchiBagLabel = async (label: ElchiBagLabelData | null) => {
    if (!label?.qrCodeToken) {
      handleApiError(null, "Pochtada QR kod topilmadi — qop yorlig'i chiqmadi");
      return;
    }
    try {
      const opened = await generateElchiBagLabel(label);
      if (!opened) {
        handleWarning(
          "Qop yorlig'i ochilmadi",
          "Brauzer yangi oynani to'sdi — «Qop yorlig'i» tugmasini bosing.",
        );
      }
    } catch (err) {
      handleApiError(err, "Qop yorlig'ini yaratishda xatolik");
    }
  };

  /** Elchi'ga jo'natilgan pochta: yorliqni eslab qolib, darhol chop etadi. */
  const startElchiBagLabel = (data?: {
    updatedPost?: {
      qr_code_token?: string;
      region?: { name?: string };
      created_at?: string | number;
    };
    postTotalInfo?: { total?: number };
    newOrders?: unknown[];
  }) => {
    const label: ElchiBagLabelData = {
      qrCodeToken: String(data?.updatedPost?.qr_code_token ?? ""),
      regionName: data?.updatedPost?.region?.name ?? "",
      orderCount: Number(
        data?.postTotalInfo?.total ?? data?.newOrders?.length ?? 0,
      ),
      date: data?.updatedPost?.created_at,
    };
    setElchiBagLabel(label);
    void printElchiBagLabel(label);
  };

  /** Elchi holat oynasini yopib, pochtalar ro'yxatiga qaytadi. */
  const closeElchiDispatch = () => {
    setElchiDispatchPostId(null);
    setElchiExpected(0);
    setElchiBagLabel(null);
    navigate(buildAdminPath("mails"));
  };

  /**
   * Yetmagan buyurtmani qayta uzatish.
   *
   * Idempotent — Elchi tomonda posilka bo'lsa yangisi ochilmaydi, shu bois
   * tugmani takror bosish xavfsiz.
   */
  const handleRetryDispatch = (orderId: string) => {
    retryDispatch.mutate(orderId, {
      onSuccess: () => {
        handleSuccess("Buyurtma Elchi'ga qayta jo'natildi");
        refetchElchiDispatch();
      },
      onError: (err) =>
        handleApiError(err, "Elchi'ga qayta jo'natish muvaffaqiyatsiz"),
    });
  };

  const handleConfirmCouriers = () => {
    if (!selectedCourierId) {
      handleWarning("Kuryer tanlanmagan", "Kuryer tanlab keyin jo'nata olasiz");
      return;
    }
    const post = {
      orderIds: selectedIds,
      courierId: selectedCourierId,
    };
    sendCouriersToPost(
      { id: id as string, data: post },
      {
        // ⚠️ `async` — ichida `await exportToExcel(...)` bor.
        onSuccess: async (res) => {

          const courierName = res?.data?.updatedPost?.courier?.name;
          handleSuccess(`Pochta ${courierName} kuryerga jo'natildi`);
          // Elchi: qop yorlig'i Excel'dan OLDIN — Excel yiqilsa ham chiqsin.
          if (isElchiSelected) startElchiBagLabel(res?.data);

          try {
            const mails = res?.data?.newOrders;

            const exportData = mails?.map((mail: any, inx: number) => ({
              N: inx + 1,
              Mijoz: mail?.customer?.name || "",
              "Telefon raqam": mail?.customer?.phone_number,
              Firma: mail?.market?.name,
              Narxi: Number((mail?.total_price ?? 0) / 1000),
              Manzil:
                mail?.where_deliver == "center" ? "Markazgacha" : "Uygacha",
              Tuman: mail?.district?.name || mail?.customer?.district?.name,
              Izoh: mail?.comment || "",
            }));

            // ⚠️ `await` shart — yuqoridagi chaqiruvdagi bilan bir xil sabab.
            const written = await exportToExcel(exportData || [], "pochtalar", {
              qrCodeToken: res?.data?.updatedPost?.qr_code_token,
              regionName: res?.data?.updatedPost?.region?.name,
              courierName,
              totalOrders: res?.data?.postTotalInfo?.total,
              date: res?.data?.updatedPost?.created_at,
            });

            // Virtual kuryer (Elchi) jismoniy shaxs EMAS — kuryer chekini
            // imzolatadigan odam yo'q. Uning o'rniga qop yorlig'i chiqdi.
            if (!isElchiSelected) {
              generateCourierReceipt({
                qrCodeToken: res?.data?.updatedPost?.qr_code_token,
                courierName: courierName || "",
                regionName: res?.data?.updatedPost?.region?.name || "",
                courierPhone:
                  res?.data?.updatedPost?.courier?.phone_number || "",
                orderCount: res?.data?.postTotalInfo?.total,
                date: res?.data?.updatedPost?.created_at,
              });
            }

            if (written) {
              handleSuccess("Buyurtmalar muvaffaqiyatli export qilindi");
            } else {
              handleWarning(
                "Excel yaratilmadi",
                "Bu pochtada eksport qilinadigan buyurtma topilmadi.",
              );
            }
          } catch (error) {
            handleApiError(error, "Excel yuklashda xatolik");
          } finally {
            dispatch(resetDownload());
          }

          // Elchi'ga uzatish FON rejimida ketadi — "jo'natildi" xabari hali
          // Elchi qabul qildi degani EMAS. Shu bois ro'yxatga qaytmasdan
          // haqiqiy holatni ko'rsatuvchi oynani ochamiz.
          if (isElchiSelected) {
            setIsShow(false);
            setElchiExpected(
              Number(res?.data?.postTotalInfo?.total ?? selectedIds.length),
            );
            // Qisman jo'natishda server YANGI pochta yaratadi — sabab
            // yuqorida, avtomatik oqim izohida.
            setElchiDispatchPostId(res?.data?.updatedPost?.id ?? (id as string));
          } else {
            navigate(buildAdminPath("mails"));
          }
        },
        onError: (err: any) =>
          handleApiError(err, "Kuryerlarga jo'natishda xatolik yuz berdi."),
      }
    );
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(
      (prev) =>
        prev.includes(id)
          ? prev.filter((item) => item !== id)
          : [...prev, id]
    );
  };

  const hideSend = state?.hideSend;

  const handleOpenReassign = () => {
    if (!id) return;
    sendAndGetCouriers(id, {
      onSuccess: (res: any) => {
        setReassignCouriers(res?.data?.couriers || []);
        setSelectedCourierId(null);
        setShowReassign(true);
      },
      onError: (err: any) => handleApiError(err, "Kurierlarni yuklashda xatolik"),
    });
  };

  const handleReassign = () => {
    if (!id || !selectedCourierId) return;
    reassignPost.mutate(
      { id, courier_id: selectedCourierId },
      {
        onSuccess: (res: any) => {
          handleSuccess(res?.message || "Pochta boshqa kuryerga o'tkazildi");
          setShowReassign(false);
          refetch();
        },
        onError: (err: any) => handleApiError(err, "Kuryerni o'zgartirishda xatolik"),
      }
    );
  };

  const formatPhone = (phone: string | undefined) => {
    if (!phone) return "-";
    const cleaned = phone.replace(/\D/g, "");
    if (cleaned.length === 12 && cleaned.startsWith("998")) {
      return `+${cleaned.slice(0, 3)} ${cleaned.slice(3, 5)} ${cleaned.slice(5, 8)} ${cleaned.slice(8, 10)} ${cleaned.slice(10, 12)}`;
    }
    return phone;
  };

  const formatDate = (timestamp: string | number) => {
    if (!timestamp) return "-";
    return new Date(Number(timestamp)).toLocaleDateString("uz-UZ");
  };

  if (isLoading) {
    return <MailDetailSkeleton />;
  }

  return (
    <div className="w-full text-bp-text">
      <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
        {/* Header */}
        <div className="flex flex-col gap-4 md:gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() => navigate(-1)}
                className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text max-md:size-11"
              >
                <ArrowLeft className="size-[18px]" />
              </button>
              <div className="bp-primary flex size-11 shrink-0 items-center justify-center rounded-[10px]">
                <MapPin className="size-[22px]" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h1 className="m-0 truncate text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
                  <span className="truncate">
                    {titleRegion ? `${titleRegion} ${t("buyurtmalari")}` : t("buyurtmalari")}
                  </span>
                </h1>
                <p className="bp-num m-0 text-[13px] text-bp-muted">
                  {filteredPostData?.length || 0} ta buyurtma mavjud
                </p>
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2.5 md:w-auto">
              {/* Search */}
              <div className="relative w-full md:w-[280px]">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={handleSearchChange}
                  placeholder="Ism yoki telefon raqam..."
                  className="h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-10 md:text-sm"
                />
              </div>

              {/* Reassign Courier Button - faqat superadmin va jo'natilgan pochtalar uchun */}
              {hideSend && role === "superadmin" && (
                <button
                  onClick={handleOpenReassign}
                  className="bp-focus inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-ctl border border-amber-600 bg-bp-card px-4 text-sm font-semibold text-amber-600 transition-colors hover:bg-amber-50 dark:border-amber-300 dark:text-amber-300 dark:hover:bg-amber-500/10 md:h-10"
                >
                  <Repeat className="size-4" />
                  <span className="hidden sm:inline">Kuryerni o'zgartirish</span>
                </button>
              )}

              {/* Bulk Print Dropdown */}
              {!hideSend && (
                <div className="relative" ref={bulkPrintDropdownRef}>
                  <button
                    onClick={() => {
                      if (!isPrintDisabled && selectedIds.length > 0) {
                        setBulkPrintDropdownOpen((prev) => !prev);
                      }
                    }}
                    disabled={isPrintDisabled || selectedIds.length === 0}
                    className={`bp-focus inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-ctl border px-4 text-sm font-semibold transition-colors md:h-10 ${
                      isPrintDisabled || selectedIds.length === 0
                        ? "cursor-not-allowed border-bp-border bg-bp-dis-bg text-bp-dis-fg"
                        : "cursor-pointer border-bp-focus bg-bp-card text-bp-brand-ink hover:bg-bp-brand-soft"
                    }`}
                  >
                    <Printer className="size-4" />
                    {isPrintDisabled ? "Kutayapti..." : `Chop etish (${selectedIds.length})`}
                    <ChevronDown className={`size-3.5 transition-transform ${bulkPrintDropdownOpen ? "rotate-180" : ""}`} />
                  </button>
                  {bulkPrintDropdownOpen && (
                    <div className="absolute right-0 top-full z-50 mt-1.5 flex w-60 flex-col gap-0.5 rounded-bp-in border border-bp-line bg-bp-card p-1.5 shadow-bp-pop max-md:left-0 max-md:right-auto">
                      <button
                        onClick={() => handleBrowserPrint(selectedIds)}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-bp-seg px-3 py-2.5 text-left text-sm text-bp-text transition-colors hover:bg-bp-sub"
                      >
                        <Globe className="size-4 shrink-0 text-blue-600 dark:text-blue-300" />
                        <div className="flex flex-col">
                          <p className="m-0 font-semibold text-bp-text">Brauzer orqali</p>
                          <p className="m-0 text-xs text-bp-faint">Istalgan printer</p>
                        </div>
                      </button>
                      <div className="mx-1.5 my-0.5 h-px bg-bp-border" />
                      <button
                        onClick={() => handleThermalPdf(selectedIds)}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-bp-seg px-3 py-2.5 text-left text-sm text-bp-text transition-colors hover:bg-bp-sub"
                      >
                        <FileText className="size-4 shrink-0 text-red-600 dark:text-red-300" />
                        <div className="flex flex-col">
                          <p className="m-0 font-semibold text-bp-text">PDF (100x60mm)</p>
                          <p className="m-0 text-xs text-bp-faint">Termal printer uchun</p>
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3 lg:grid-cols-[repeat(auto-fit,minmax(240px,1fr))] lg:gap-4">
            {!hideSend && (
              <div className={`rounded-bp-card border bg-bp-card p-3.5 shadow-bp-card lg:px-[18px] lg:py-4 ${
                selectedIds.length === postData?.length
                  ? "border-green-600 dark:border-green-300"
                  : "border-red-600 dark:border-red-300"
              }`}>
                <div className="flex items-center gap-3 lg:gap-3.5">
                  <div className={`flex size-11 shrink-0 items-center justify-center rounded-[10px] ${
                    selectedIds.length === postData?.length
                      ? TONE_SOFT.green
                      : TONE_SOFT.red
                  }`}>
                    <Package className={`size-5 ${
                      selectedIds.length === postData?.length
                        ? "text-green-600 dark:text-green-300"
                        : "text-red-600 dark:text-red-300"
                    }`} />
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="m-0 text-[13px] text-bp-muted">Tanlangan</p>
                    <p className={`bp-num m-0 text-[22px] font-bold leading-tight tracking-[-0.01em] ${
                      selectedIds.length === postData?.length
                        ? "text-green-600 dark:text-green-300"
                        : "text-red-600 dark:text-red-300"
                    }`}>
                      {selectedIds.length} / {postData?.length}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card lg:px-[18px] lg:py-4">
              <div className="flex items-center gap-3 lg:gap-3.5">
                <div className={`flex size-11 shrink-0 items-center justify-center rounded-[10px] ${TONE_SOFT.blue}`}>
                  <Home className="size-5" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="m-0 text-[13px] text-bp-muted">{t("uygacha")}</p>
                  <p className="bp-num m-0 text-[22px] font-bold leading-tight tracking-[-0.01em] text-bp-text">
                    {data?.data?.homeOrders?.homeOrders ?? 0}{" "}
                    <span className="text-[13px] font-medium tracking-normal text-bp-muted">ta</span>
                  </p>
                  <p className="bp-num m-0 text-xs text-bp-muted">
                    {Number(data?.data?.homeOrders?.homeOrdersTotalPrice || 0).toLocaleString("uz-UZ")} so'm
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card lg:px-[18px] lg:py-4">
              <div className="flex items-center gap-3 lg:gap-3.5">
                <div className={`flex size-11 shrink-0 items-center justify-center rounded-[10px] ${TONE_SOFT.violet}`}>
                  <MapPin className="size-5" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="m-0 text-[13px] text-bp-muted">{t("markazgacha")}</p>
                  <p className="bp-num m-0 text-[22px] font-bold leading-tight tracking-[-0.01em] text-bp-text">
                    {data?.data?.centerOrders?.centerOrders ?? 0}{" "}
                    <span className="text-[13px] font-medium tracking-normal text-bp-muted">ta</span>
                  </p>
                  <p className="bp-num m-0 text-xs text-bp-muted">
                    {Number(data?.data?.centerOrders?.centerOrdersTotalPrice || 0).toLocaleString("uz-UZ")} so'm
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Takroriy telefon raqamlar haqida ogohlantirish */}
        {duplicateInfo.groups.length > 0 && (
          <div className="flex flex-col gap-2 rounded-bp-card border border-amber-600 bg-bp-warn-soft px-4 py-3.5 text-bp-warn dark:border-amber-300 md:px-[18px]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-[18px] shrink-0" />
              <span className="text-sm font-semibold">
                Takroriy telefon raqamlar aniqlandi ({duplicateInfo.groups.length} ta raqam)
              </span>
            </div>
            <div className="ml-[26px] flex flex-col gap-1.5">
              {duplicateInfo.groups.map((group, idx) => {
                const uniqueNames = [...new Set(group.orders.map((o: any) => o?.customer?.name).filter(Boolean))];
                return (
                  <div key={idx} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                    <Phone className="size-3.5 shrink-0" />
                    <span className="bp-num whitespace-nowrap font-bold">{group.phone}</span>
                    <span>
                      — {group.orders.length} ta buyurtma
                      {uniqueNames.length > 0 && ` (${uniqueNames.join(", ")})`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Content */}
        <div className="flex flex-col rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card">
          {/* Select All Header */}
          {!hideSend && (
            <div className="flex min-h-[52px] items-center gap-3 border-b border-bp-border px-4 py-3 md:px-5 md:py-4">
              <input
                type="checkbox"
                className="bp-focus size-5 shrink-0 cursor-pointer rounded accent-bp-primary"
                checked={!!postData && selectedIds.length === postData?.length}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedIds(postData.map((item: any) => item.id));
                  } else {
                    setSelectedIds([]);
                  }
                }}
              />
              <span className="text-sm font-semibold text-bp-text">
                Barchasini tanlash
              </span>
            </div>
          )}

          {/* Orders List */}
          <div className="flex flex-col gap-2 p-3 md:px-4 md:py-3.5">
            {filteredPostData?.map((order: any) => (
              <div
                key={order?.id}
                onClick={() => !hideSend && toggleSelect(order.id)}
                className={`rounded-bp-in border border-bp-border bg-bp-card-2 p-3 transition-[border-color,box-shadow] md:px-3.5 ${
                  !hideSend ? "cursor-pointer hover:border-bp-line-hover" : ""
                } ${selectedIds.includes(order.id) ? "ring-2 ring-bp-focus" : duplicateInfo.orderIds.has(order.id) ? "ring-2 ring-amber-600 dark:ring-amber-300" : ""}`}
              >
                {/* Mobile Layout */}
                <div className="flex items-start gap-3 md:hidden">
                  {!hideSend && (
                    <input
                      type="checkbox"
                      className="bp-focus mt-px size-5 shrink-0 cursor-pointer rounded accent-bp-primary"
                      onClick={(e) => e.stopPropagation()}
                      checked={selectedIds.includes(order.id)}
                      onChange={() => toggleSelect(order.id)}
                    />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-2 text-[13px]">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="m-0 truncate text-[15px] font-semibold text-bp-text">
                          {order?.customer?.name}
                        </p>
                        <ReplacementBadge order={order} />
                      </div>
                      <div className="bp-num shrink-0 whitespace-nowrap font-bold text-bp-text">
                        {new Intl.NumberFormat("uz-UZ").format(Number(order?.total_price) || 0)}{" "}
                        <span className="text-xs font-medium text-bp-muted">so'm</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-bp-muted">
                      <p className="bp-num m-0 inline-flex items-center gap-1.5">
                        <Phone className="size-3.5 shrink-0 text-bp-faint" />
                        {formatPhone(order?.customer?.phone_number)}
                      </p>
                      <div className="inline-flex min-w-0 items-center gap-1.5">
                        <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                        <span className="truncate">{order?.district?.name || order?.customer?.district?.name}</span>
                      </div>
                      <div className="inline-flex min-w-0 items-center gap-1.5">
                        <Store className="size-3.5 shrink-0 text-bp-faint" />
                        <span className="truncate">{order?.market?.name}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold ${
                        order?.where_deliver === "address"
                          ? TONE_SOFT.blue
                          : TONE_SOFT.violet
                      }`}>
                        {order?.where_deliver === "address" ? <Home className="size-3" /> : <MapPin className="size-3" />}
                        {order?.where_deliver === "address" ? "Uygacha" : "Markazgacha"}
                      </span>
                      <span className="bp-num inline-flex items-center gap-1.5 text-bp-muted">
                        <Calendar className="size-3.5 shrink-0 text-bp-faint" />
                        {formatDate(order?.created_at)}
                      </span>
                    </div>
                    {!hideSend && (
                      <div className="flex items-center justify-end gap-2 border-t border-bp-border pt-2.5">
                        <div className="relative" ref={printDropdownOpen === order?.id ? printDropdownRef : undefined}>
                          <button
                            disabled={isPrintDisabled}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPrintDropdownOpen(printDropdownOpen === order?.id ? null : order?.id);
                            }}
                            className={cx(
                              "bp-focus flex size-11 items-center justify-center rounded-bp-ctl transition-[filter]",
                              isPrintDisabled
                                ? "cursor-not-allowed bg-bp-dis-bg text-bp-dis-fg"
                                : `cursor-pointer hover:brightness-95 dark:hover:brightness-125 ${TONE_SOFT.blue}`,
                            )}
                          >
                            <Printer className="size-[18px]" />
                          </button>
                          {printDropdownOpen === order?.id && (
                            <div className="absolute right-0 top-full z-50 mt-1.5 flex w-[220px] flex-col gap-0.5 rounded-bp-in border border-bp-line bg-bp-card p-1.5 shadow-bp-pop">
                              <button
                                onClick={(e) => { e.stopPropagation(); handleBrowserPrint([order.id]); }}
                                className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-bp-seg px-3 py-2.5 text-left text-sm transition-colors hover:bg-bp-sub"
                              >
                                <Globe className="size-4 shrink-0 text-blue-600 dark:text-blue-300" />
                                <span className="text-bp-text">Brauzer orqali</span>
                              </button>
                              <div className="mx-1.5 my-0.5 h-px bg-bp-border" />
                              <button
                                onClick={(e) => { e.stopPropagation(); handleThermalPdf([order.id]); }}
                                className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-bp-seg px-3 py-2.5 text-left text-sm transition-colors hover:bg-bp-sub"
                              >
                                <FileText className="size-4 shrink-0 text-red-600 dark:text-red-300" />
                                <span className="text-bp-text">PDF (100x60mm)</span>
                              </button>
                            </div>
                          )}
                        </div>
                        {role === "superadmin" && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteId(order.id);
                              setConfirmPopup(true);
                            }}
                            className={`bp-focus flex size-11 cursor-pointer items-center justify-center rounded-bp-ctl transition-[filter] hover:brightness-95 dark:hover:brightness-125 ${TONE_SOFT.red}`}
                          >
                            <Trash2 className="size-[18px]" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Desktop Layout */}
                <div className="hidden items-center justify-between gap-3.5 md:flex">
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    {!hideSend && (
                      <input
                        type="checkbox"
                        className="bp-focus size-5 shrink-0 cursor-pointer rounded accent-bp-primary"
                        onClick={(e) => e.stopPropagation()}
                        checked={selectedIds.includes(order.id)}
                        onChange={() => toggleSelect(order.id)}
                      />
                    )}

                    <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-[13px] xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_118px_126px_96px] xl:gap-3">
                      <div className="flex min-w-0 flex-col gap-1">
                        {/* Customer Name */}
                        <div className="flex min-w-0 items-center gap-2">
                          <User className="size-4 shrink-0 text-bp-faint" />
                          <span className="truncate font-semibold text-bp-text">
                            {order?.customer?.name}
                          </span>
                          <ReplacementBadge order={order} />
                        </div>

                        {/* Phone */}
                        <div className="flex items-center gap-2">
                          <Phone className="mx-px size-3.5 shrink-0 text-bp-faint" />
                          <span className="bp-num whitespace-nowrap text-bp-muted">
                            {formatPhone(order?.customer?.phone_number)}
                          </span>
                        </div>
                      </div>

                      {/* District */}
                      <div className="flex min-w-0 items-center gap-2">
                        <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                        <span className="truncate text-bp-muted">
                          {order?.district?.name || order?.customer?.district?.name}
                        </span>
                      </div>

                      {/* Market */}
                      <div className="flex min-w-0 items-center gap-2">
                        <Store className="size-3.5 shrink-0 text-bp-faint" />
                        <span className="truncate text-bp-muted">
                          {order?.market?.name}
                        </span>
                      </div>

                      {/* Price */}
                      <div>
                        <span className="bp-num whitespace-nowrap font-semibold text-bp-text">
                          {new Intl.NumberFormat("uz-UZ").format(Number(order?.total_price) || 0)}{" "}
                          <span className="text-xs font-medium text-bp-muted">so'm</span>
                        </span>
                      </div>

                      {/* Delivery */}
                      <div>
                        <span className={`inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold ${
                          order?.where_deliver === "address"
                            ? TONE_SOFT.blue
                            : TONE_SOFT.violet
                        }`}>
                          {order?.where_deliver === "address" ? <Home className="size-3" /> : <MapPin className="size-3" />}
                          {t(`${order?.where_deliver}`)}
                        </span>
                      </div>

                      {/* Date */}
                      <div className="flex items-center gap-2">
                        <Calendar className="size-3.5 shrink-0 text-bp-faint" />
                        <span className="bp-num whitespace-nowrap text-bp-muted">
                          {formatDate(order?.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  {!hideSend && (
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="relative" ref={printDropdownOpen === order?.id ? printDropdownRef : undefined}>
                        <button
                          disabled={isPrintDisabled}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPrintDropdownOpen(printDropdownOpen === order?.id ? null : order?.id);
                          }}
                          className={cx(
                            "bp-focus flex size-9 items-center justify-center rounded-bp-ctl transition-[filter]",
                            isPrintDisabled
                              ? "cursor-not-allowed bg-bp-dis-bg text-bp-dis-fg"
                              : `cursor-pointer hover:brightness-95 dark:hover:brightness-125 ${TONE_SOFT.blue}`,
                          )}
                        >
                          <Printer className="size-4" />
                        </button>
                        {printDropdownOpen === order?.id && (
                          <div className="absolute right-0 top-full z-50 mt-1.5 flex w-[210px] flex-col gap-0.5 rounded-bp-in border border-bp-line bg-bp-card p-1.5 shadow-bp-pop">
                            <button
                              onClick={(e) => { e.stopPropagation(); handleBrowserPrint([order.id]); }}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-bp-seg px-3 py-2.5 text-left text-sm transition-colors hover:bg-bp-sub"
                            >
                              <Globe className="size-4 shrink-0 text-blue-600 dark:text-blue-300" />
                              <span className="text-bp-text">Brauzer orqali</span>
                            </button>
                            <div className="mx-1.5 my-0.5 h-px bg-bp-border" />
                            <button
                              onClick={(e) => { e.stopPropagation(); handleThermalPdf([order.id]); }}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-bp-seg px-3 py-2.5 text-left text-sm transition-colors hover:bg-bp-sub"
                            >
                              <FileText className="size-4 shrink-0 text-red-600 dark:text-red-300" />
                              <span className="text-bp-text">PDF (100x60mm)</span>
                            </button>
                          </div>
                        )}
                      </div>
                      {role === "superadmin" && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteId(order.id);
                            setConfirmPopup(true);
                          }}
                          className={`bp-focus flex size-9 cursor-pointer items-center justify-center rounded-bp-ctl transition-[filter] hover:brightness-95 dark:hover:brightness-125 ${TONE_SOFT.red}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Send Button */}
          {!hideSend && (
            <div className="sticky bottom-0 z-10 rounded-b-bp-card border-t border-bp-border bg-bp-card p-3 md:p-4">
              <Button
                variant="primary"
                size="lg"
                disabled={isPending}
                onClick={() => handleClick(id as string)}
                className="w-full"
              >
                {isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Send />
                )}
                {t("pochtanijonatish")}
              </Button>
            </div>
          )}
        </div>
      </div>

      <ElchiFixCustomerModal
        target={elchiFixTarget}
        onClose={() => setElchiFixTarget(null)}
        onDone={() => refetchElchiDispatch()}
      />
      {confirmPopup && (
        <ConfirmPopup
          isShow={confirmPopup}
          title="O'chirishni tasdiqlaysizmi?"
          description="Bu amalni ortga qaytarib bo'lmaydi."
          confirmText="Ha, o'chirish"
          cancelText="Bekor qilish"
          onConfirm={() => {
            if (deleteId) {
              hanlerDelete(deleteId);
            }
            setDeleteId("");
            setConfirmPopup(false);
          }}
          onCancel={() => setConfirmPopup(false)}
        />
      )}

      {isShow && (
        <Popup isShow={isShow} onClose={() => setIsShow(false)} sheetOnPhone>
          <div className="flex max-h-[88dvh] w-full flex-col overflow-y-auto rounded-t-[24px] bg-bp-main text-bp-text shadow-bp-pop md:max-h-[calc(100dvh-48px)] md:w-[460px] md:rounded-bp-card md:border md:border-bp-border md:bg-bp-card">
            <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden" />
            <div className="flex shrink-0 items-center gap-3 px-4 pb-3 pt-2.5 md:bp-hero md:px-[22px] md:py-[18px]">
              <span aria-hidden="true" className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px] md:hidden">
                <Truck className="size-[18px]" />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h1 className="m-0 text-[17px] font-bold leading-snug tracking-[-0.01em] text-bp-text md:text-lg md:text-white">Kuryerlar ro'yxati</h1>
                <p className="m-0 text-[13px] text-bp-muted md:text-white/80">Pochtani jo'natish uchun kuryer tanlang</p>
              </div>
            </div>

            <div className="flex flex-col gap-2 px-4 pb-4 pt-1 md:gap-2.5 md:p-4">
              {couriers.map((courier: any) => (
                <div
                  key={courier?.id}
                  onClick={() => handleSelectedCourier(courier?.id)}
                  className={`cursor-pointer rounded-bp-in border-2 px-3.5 py-3 transition-colors ${
                    selectedCourierId === courier?.id
                      ? "border-bp-focus bg-bp-brand-soft"
                      : "border-bp-border hover:border-bp-line-hover"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
                        selectedCourierId === courier?.id
                          ? "bp-primary"
                          : "bg-bp-sub"
                      }`}>
                        <User className={`size-[18px] ${
                          selectedCourierId === courier?.id
                            ? "text-white"
                            : "text-bp-muted"
                        }`} />
                      </div>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <h2 className="m-0 flex items-center gap-2 text-sm font-semibold text-bp-text">
                          {courier?.name}
                          {courier?.external_provider === ELCHI_PROVIDER && (
                            <span className="rounded px-1.5 py-px text-xs font-bold text-bp-card bg-bp-brand-ink">
                              ELCHI
                            </span>
                          )}
                        </h2>
                        <p className="bp-num m-0 flex items-center gap-1.5 text-[13px] text-bp-muted">
                          <Phone className="size-3 shrink-0" />
                          {courier?.phone_number || "Telefon raqami yo'q"}
                        </p>
                      </div>
                    </div>

                    {selectedCourierId === courier?.id && (
                      <div className="bp-primary flex size-6 shrink-0 items-center justify-center rounded-full">
                        <Check className="size-3.5 text-white" />
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {superCouriers.length > 0 && (
                <div className="mt-1 flex flex-col gap-2 md:gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="h-px flex-1 bg-amber-100 dark:bg-amber-500/15" />
                    <span className="text-xs font-bold uppercase tracking-[0.06em] text-amber-600 dark:text-amber-300">
                      Tashqi / Super kuryer
                    </span>
                    <div className="h-px flex-1 bg-amber-100 dark:bg-amber-500/15" />
                  </div>
                  {superCouriers.map((courier: any) => (
                    <div
                      key={courier?.id}
                      onClick={() => handleSelectedCourier(courier?.id)}
                      className={`cursor-pointer rounded-bp-in border-2 px-3.5 py-3 transition-colors ${
                        selectedCourierId === courier?.id
                          ? "border-amber-600 bg-amber-100 dark:border-amber-300 dark:bg-amber-500/15"
                          : "border-amber-100 hover:border-amber-400 dark:border-amber-500/20 dark:hover:border-amber-300/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
                            selectedCourierId === courier?.id
                              ? "bg-amber-600 dark:bg-amber-300"
                              : "bg-amber-100 dark:bg-amber-500/15"
                          }`}>
                            <Truck className={`size-[18px] ${
                              selectedCourierId === courier?.id
                                ? "text-bp-card"
                                : "text-amber-800 dark:text-amber-300"
                            }`} />
                          </div>
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <h2 className="m-0 flex items-center gap-2 text-sm font-semibold text-bp-text">
                              {courier?.name}
                              {courier?.external_provider === "ldg" && (
                                <span className="rounded px-1.5 py-px text-xs font-bold text-bp-card bg-amber-600 dark:bg-amber-300">
                                  LDG
                                </span>
                              )}
                              {courier?.external_provider === ELCHI_PROVIDER && (
                                <span className="rounded px-1.5 py-px text-xs font-bold text-bp-card bg-bp-brand-ink">
                                  ELCHI
                                </span>
                              )}
                            </h2>
                            <p className="bp-num m-0 flex items-center gap-1.5 text-[13px] text-bp-muted">
                              <Phone className="size-3 shrink-0" />
                              {courier?.phone_number || "Telefon raqami yo'q"}
                            </p>
                          </div>
                        </div>

                        {selectedCourierId === courier?.id && (
                          <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-600 dark:bg-amber-300">
                            <Check className="size-3.5 text-white dark:text-bp-card" />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ═══════ ELCHI DARVOZASI — jo'natishdan OLDINGI tekshiruv ═══════ */}
              {isElchiSelected && (
                <div className="mt-1">
                  {previewGate.isPending ? (
                    <div className="flex items-center gap-2 rounded-bp-in bg-bp-sub px-3.5 py-3 text-[13px] text-bp-muted">
                      <Loader2 className="size-4 animate-spin" />
                      Elchi darvozasi tekshirilmoqda...
                    </div>
                  ) : gateBlocked > 0 ? (
                    <div className="flex flex-col gap-1.5 rounded-bp-in border border-bp-danger-line bg-bp-bad-soft px-3.5 py-3 text-bp-bad">
                      <div className="flex items-center gap-1.5 text-[13px] font-bold">
                        <AlertTriangle className="size-4 shrink-0" />
                        {gateBlocked} ta buyurtma Elchi darvozasidan o'tmaydi
                      </div>
                      <p className="m-0 text-xs leading-normal">
                        Qoida — hammasi yoki hech biri: bittasi to'sib tursa
                        butun pochta jo'natilmaydi.
                      </p>
                      {gateDistrictBlocked > 0 && (
                        <>
                          <p className="m-0 mt-0.5 text-xs font-semibold">
                            Tumani ruxsat ro'yxatida yo'q:
                          </p>
                          <ul className="flex max-h-28 flex-col gap-1 overflow-y-auto">
                            {gatePreview?.blocked?.map((item) => (
                              <li
                                key={item.order_id}
                                className="flex items-center gap-1.5 text-xs text-bp-text"
                              >
                                <XCircle className="size-3 shrink-0 text-bp-bad" />
                                <span className="font-semibold">{item.label}</span>
                                <span className="text-bp-faint">·</span>
                                <span>{item.district_name}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      {gateInvalidCustomers.length > 0 && (
                        <>
                          <p className="m-0 mt-0.5 text-xs font-semibold">
                            Elchi mijoz ma'lumotini qabul qilmaydi:
                          </p>
                          <ul className="flex max-h-28 flex-col gap-1 overflow-y-auto">
                            {gateInvalidCustomers.map((item) => (
                              <li
                                key={item.order_id}
                                className="flex items-center gap-1.5 text-xs text-bp-text"
                              >
                                <XCircle className="size-3 shrink-0 text-bp-bad" />
                                <span className="font-semibold">{item.label}</span>
                                <span className="text-bp-faint">·</span>
                                <span>{item.reason}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      {gateInvalidLabels.length > 0 && (
                        <>
                          <p className="m-0 mt-0.5 text-xs font-semibold">
                            Yorliq QR'i Elchi formatiga mos emas:
                          </p>
                          <ul className="flex max-h-28 flex-col gap-1 overflow-y-auto">
                            {gateInvalidLabels.map((item) => (
                              <li
                                key={item.order_id}
                                className="flex items-center gap-1.5 text-xs text-bp-text"
                              >
                                <XCircle className="size-3 shrink-0 text-bp-bad" />
                                <span className="font-semibold">{item.label}</span>
                                <span className="text-bp-faint">·</span>
                                <span>{item.reason}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      {gatePreviousShipments.length > 0 && (
                        <>
                          <p className="m-0 mt-0.5 text-xs font-semibold">
                            Elchi'da avvalgi posilkasi bor (qayta yaratilmaydi):
                          </p>
                          <ul className="flex max-h-28 flex-col gap-1 overflow-y-auto">
                            {gatePreviousShipments.map((item) => (
                              <li
                                key={item.order_id}
                                className="flex items-center gap-1.5 text-xs text-bp-text"
                              >
                                <XCircle className="size-3 shrink-0 text-bp-bad" />
                                <span className="font-semibold">{item.label}</span>
                                <span className="text-bp-faint">·</span>
                                <span>{item.reason}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      <p className="m-0 text-xs text-bp-muted">
                        Yechim: tumanni Elchi sozlamalarida yoqing, mijoz ismi va
                        telefonini (+998XXXXXXXXX) tuzating yoki bu buyurtmalarni
                        tanlovdan chiqaring.
                      </p>
                    </div>
                  ) : gatePreview ? (
                    <div className="flex items-center gap-2 rounded-bp-in bg-bp-ok-soft px-3.5 py-3 text-[13px] text-bp-ok">
                      <CheckCircle className="size-4 shrink-0" />
                      {gatePreview.allowed} ta buyurtma Elchi darvozasidan o'tadi
                    </div>
                  ) : null}
                </div>
              )}

              <div className="sticky bottom-0 -mx-4 -mb-4 mt-1 border-t border-bp-border bg-bp-main px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 md:static md:mx-0 md:mb-0 md:mt-1.5 md:border-0 md:bg-transparent md:p-0">
                <Button
                  variant="primary"
                  size="lg"
                  disabled={isPending || (isElchiSelected && gateBlocked > 0)}
                  onClick={handleConfirmCouriers}
                  className="w-full md:h-[46px]"
                >
                  {isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Check />
                  )}
                  Tasdiqlash
                </Button>
              </div>
            </div>
          </div>
        </Popup>
      )}

      {/* ═══════════ ELCHI'GA UZATISH HOLATI ═══════════ */}
      {elchiDispatchPostId && (
        <Popup isShow={true} onClose={closeElchiDispatch} sheetOnPhone>
          <div className="flex max-h-[88dvh] w-full flex-col overflow-y-auto rounded-t-[24px] bg-bp-main text-bp-text shadow-bp-pop md:max-h-[calc(100dvh-48px)] md:w-[500px] md:rounded-2xl md:border md:border-bp-border md:bg-bp-card">
            <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden" />
            <div className="flex shrink-0 items-center gap-3 px-4 pb-3 pt-2.5 md:items-start md:border-b md:border-bp-border md:pb-4 md:pl-6 md:pr-5 md:pt-5">
              <span aria-hidden="true" className="bp-primary flex size-[38px] shrink-0 items-center justify-center rounded-[10px]">
                <Send className="size-[18px]" />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5 md:gap-1">
                <h1 className="m-0 text-[17px] font-bold leading-snug tracking-[-0.01em] text-bp-text md:text-lg">
                  Elchi'ga uzatilmoqda
                </h1>
                <p className="m-0 text-[13px] text-bp-muted">
                  Pochta jo'natildi. Endi har bir buyurtma Elchi'ga alohida
                  uzatiladi.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3.5 px-4 pb-4 pt-1 md:px-6 md:py-5">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="flex flex-col items-center gap-0.5 rounded-bp-in bg-bp-sub p-3 text-center">
                  <p className="m-0 text-xs text-bp-text">
                    Jami
                  </p>
                  <p className="bp-num m-0 text-[22px] font-bold leading-tight text-bp-text">
                    {elchiExpected}
                  </p>
                </div>
                <div className="flex flex-col items-center gap-0.5 rounded-bp-in bg-bp-ok-soft p-3 text-center">
                  <p className="m-0 text-xs text-bp-ok">
                    Yetdi
                  </p>
                  <p className="bp-num m-0 text-[22px] font-bold leading-tight text-bp-ok">
                    {elchiDelivered}
                  </p>
                </div>
                <div
                  className={`flex flex-col items-center gap-0.5 rounded-bp-in p-3 text-center ${
                    elchiFailed > 0
                      ? "bg-bp-bad-soft"
                      : "bg-bp-sub"
                  }`}
                >
                  <p
                    className={`m-0 text-xs ${
                      elchiFailed > 0
                        ? "text-bp-bad"
                        : "text-bp-muted"
                    }`}
                  >
                    Yetmadi
                  </p>
                  <p
                    className={`bp-num m-0 text-[22px] font-bold leading-tight ${
                      elchiFailed > 0
                        ? "text-bp-bad"
                        : "text-bp-text"
                    }`}
                  >
                    {elchiFailed}
                  </p>
                </div>
              </div>

              {elchiPending > 0 && (
                <div className={`flex items-center gap-2 rounded-bp-in px-3 py-2.5 text-[13px] font-semibold ${TONE_SOFT.blue}`}>
                  <Loader2 className="size-4 shrink-0 animate-spin" />
                  {elchiPending} ta buyurtma navbatda...
                </div>
              )}

              {elchiPending === 0 && elchiFailed === 0 && elchiExpected > 0 && (
                <div className="flex items-center gap-2 rounded-bp-in bg-bp-ok-soft px-3.5 py-3 text-[13px] font-semibold text-bp-ok">
                  <CheckCircle className="size-4 shrink-0" />
                  Barcha buyurtmalar Elchi'ga yetdi
                </div>
              )}

              {elchiFailed > 0 && (
                <div className="flex flex-col gap-2 rounded-bp-in border border-bp-danger-line bg-bp-bad-soft px-3.5 py-3">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-bp-bad">
                    <AlertTriangle className="size-4 shrink-0" />
                    Elchi'ga yetmagan buyurtmalar
                  </div>
                  <p className="m-0 text-xs leading-normal text-bp-bad">
                    Ular Rizoda qoladi — Elchi ularni ko'rmaydi. «Tuzatish»
                    bilan mijoz ma'lumotini to'g'rilab qayta jo'nating; boshqa
                    sabablarda Elchi sozlamalari → Jo'natmalar'da buyurtmani
                    omborga qaytarish yoki bekor qilish mumkin.
                  </p>
                  <ul className="flex max-h-40 flex-col gap-2 overflow-y-auto">
                    {elchiDispatch?.items
                      // Faqat xato bergani — navbatdagisi (`last_error` yo'q)
                      // hali yuborilmoqda (qabul-1: qator oldindan yaratiladi).
                      ?.filter((item) => !item.elchi_shipment_id && item.last_error)
                      ?.map((item) => (
                        <li
                          key={item.order_id}
                          className="flex flex-col gap-1.5 rounded-bp-ctl bg-bp-card px-3 py-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 flex-col">
                              <span className="font-mono text-xs text-bp-muted">
                                {item.order_number != null
                                  ? `#${item.order_number}`
                                  : item.order_id.slice(0, 8)}
                              </span>
                              {(item.customer_name || item.customer_phone) && (
                                <span className="truncate text-xs text-bp-text">
                                  {[item.customer_name, item.customer_phone]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              )}
                            </span>
                            <span className="flex shrink-0 gap-1.5">
                              {/* Elchi rad etgan, boshqaruv Rizo'da — tuzatsa bo'ladi. */}
                              {!item.control_owner &&
                                (item.order_status ?? "on the road") ===
                                  "on the road" && (
                                  <Button
                                    variant="soft"
                                    size="sm"
                                    onClick={() =>
                                      setElchiFixTarget({
                                        orderId: item.order_id,
                                        label:
                                          item.order_number != null
                                            ? `#${item.order_number}`
                                            : item.order_id.slice(0, 8),
                                        name: item.customer_name,
                                        phone: item.customer_phone,
                                        address: item.address,
                                        lastError: item.last_error,
                                      })
                                    }
                                  >
                                    <Edit3 className="size-3.5!" />
                                    Tuzatish
                                  </Button>
                                )}
                              <Button
                                variant="soft"
                                size="sm"
                                disabled={retryDispatch.isPending}
                                onClick={() => handleRetryDispatch(item.order_id)}
                              >
                                <RefreshCw className="size-3.5!" />
                                Qayta jo'natish
                              </Button>
                            </span>
                          </div>
                          {item.last_error && (
                            <p className="m-0 break-words text-xs text-bp-bad">
                              {item.last_error}
                            </p>
                          )}
                        </li>
                      ))}
                  </ul>
                </div>
              )}

              {elchiBagLabel && (
                <div className="flex items-center justify-between gap-3 rounded-bp-in border border-bp-border px-3.5 py-3">
                  <p className="m-0 text-xs leading-normal text-bp-muted">
                    Pochtani o'rab, ustiga Elchi qop yorlig'ini yopishtiring —
                    Elchi butun qopni bitta skan bilan qabul qiladi. Skandan
                    oldin hamma buyurtma «Yetdi» bo'lishi kerak.
                  </p>
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={() => void printElchiBagLabel(elchiBagLabel)}
                  >
                    <Printer className="size-3.5!" />
                    Qop yorlig'i
                  </Button>
                </div>
              )}

              <p className="m-0 text-xs leading-normal text-bp-muted">
                Uzatish fon rejimida ketadi — bu oynani yopsangiz ham jarayon
                to'xtamaydi. Holatni keyin Elchi sozlamalari sahifasidan ham
                ko'rish mumkin.
              </p>

              <div className="sticky bottom-0 -mx-4 -mb-4 grid grid-cols-2 gap-2.5 border-t border-bp-border bg-bp-main px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 md:static md:-mx-6 md:-mb-5 md:mt-1.5 md:flex md:justify-end md:rounded-b-2xl md:bg-bp-strip md:px-6 md:py-4">
                <Button
                  variant="secondary"
                  disabled={isElchiFetching}
                  onClick={() => refetchElchiDispatch()}
                  className="max-md:h-12"
                >
                  <RefreshCw
                    className={`${isElchiFetching ? "animate-spin" : ""}`}
                  />
                  Yangilash
                </Button>
                <Button
                  variant="secondary"
                  onClick={closeElchiDispatch}
                  className="max-md:h-12"
                >
                  <Check />
                  Yopish
                </Button>
              </div>
            </div>
          </div>
        </Popup>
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
              className={`flex size-40 items-center justify-center rounded-full shadow-2xl md:size-52 ${
                visualFeedback.type === 'success'
                  ? 'bg-green-600 shadow-green-600/45 dark:bg-green-500'
                  : visualFeedback.type === 'warning'
                  ? 'bg-amber-500 shadow-amber-500/45'
                  : 'bg-red-600 shadow-red-600/45 dark:bg-red-500'
              }`}
            >
              {visualFeedback.type === 'success' ? (
                <CheckCircle className="size-24 text-white md:size-32" strokeWidth={2.5} />
              ) : visualFeedback.type === 'warning' ? (
                <RefreshCw className="size-24 text-white md:size-32" strokeWidth={2.5} />
              ) : (
                <XCircle className="size-24 text-white md:size-32" strokeWidth={2.5} />
              )}
            </div>

            {/* Message text */}
            {visualFeedback.message && (
              <p
                className={`mt-6 text-[26px] font-extrabold md:text-[32px] ${
                  visualFeedback.type === 'success'
                    ? 'text-green-700 dark:text-green-300'
                    : visualFeedback.type === 'warning'
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-red-700 dark:text-red-300'
                }`}
              >
                {visualFeedback.message}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Reassign Courier Modal */}
      {showReassign && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-bp-scrim p-6 max-md:items-end max-md:p-0" onClick={() => setShowReassign(false)}>
          <div
            className="flex max-h-[calc(100dvh-48px)] w-full max-w-[460px] flex-col overflow-hidden rounded-2xl border border-bp-border bg-bp-card text-bp-text shadow-bp-pop max-md:max-h-[88dvh] max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-[24px] max-md:border-0 max-md:bg-bp-main"
            onClick={(e) => e.stopPropagation()}
          >
            <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden" />
            {/* Header */}
            <div className="shrink-0 border-b border-bp-border pb-4 pl-6 pr-5 pt-5 max-md:border-0 max-md:px-4 max-md:pb-3 max-md:pt-2.5">
              <div className="flex items-start gap-3 max-md:items-center">
                <div className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] ${TONE_SOFT.amber}`}>
                  <Repeat className="size-[18px]" />
                </div>
                <div className="flex min-w-0 flex-col gap-1 max-md:gap-0.5">
                  <h2 className="m-0 text-lg font-bold leading-snug tracking-[-0.01em] text-bp-text max-md:text-[17px]">Kuryerni o'zgartirish</h2>
                  <p className="m-0 text-[13px] text-bp-muted">Shu viloyatning boshqa kuryerini tanlang</p>
                </div>
              </div>
            </div>

            {/* Courier List */}
            <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-6 py-5 max-md:px-4 max-md:pb-4 max-md:pt-1">
              {reassignCouriers.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center text-bp-muted">
                  <User className="size-10 text-bp-faint" />
                  <p className="m-0 text-sm">Bu viloyatda boshqa kuryer topilmadi</p>
                </div>
              ) : (
                reassignCouriers.map((courier: any) => (
                  <div
                    key={courier.id}
                    onClick={() => setSelectedCourierId(courier.id)}
                    className={`flex min-h-[60px] cursor-pointer items-center rounded-bp-in border px-3.5 py-2.5 transition-colors max-md:min-h-16 ${
                      selectedCourierId === courier.id
                        ? "border-amber-600 bg-amber-100 ring-1 ring-inset ring-amber-600 dark:border-amber-300 dark:bg-amber-500/15 dark:ring-amber-300"
                        : "border-bp-border bg-bp-card-2 hover:border-bp-line-hover"
                    }`}
                  >
                    <div className="flex w-full items-center gap-3">
                      <div className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
                        selectedCourierId === courier.id ? "bg-amber-600 dark:bg-amber-300" : "bg-amber-100 dark:bg-amber-500/15"
                      }`}>
                        <User className={`size-[18px] ${selectedCourierId === courier.id ? "text-bp-card" : "text-amber-800 dark:text-amber-300"}`} />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <p className="m-0 flex min-w-0 items-center gap-2 text-sm font-semibold text-bp-text">
                          <span className="truncate">{courier.name}</span>
                          {/*
                            Tashqi yetkazuvchi (Carrier API) kuryeri — ELCHI belgisi
                            naqshida. Begona tarifli pochtani server rad etadi
                            (`prepareCarrierReassign`), xabari `handleApiError` da.
                          */}
                          <CarrierApiChip provider={courier.external_provider} />
                        </p>
                        <p className="bp-num m-0 text-[13px] text-bp-muted">{courier.phone_number}</p>
                      </div>
                      {selectedCourierId === courier.id && (
                        <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-600 text-white dark:bg-amber-300 dark:text-bp-card">
                          <Check className="size-3.5" />
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-bp-border bg-bp-strip px-6 py-4 max-md:grid max-md:grid-cols-2 max-md:bg-bp-main max-md:px-4 max-md:pb-[calc(16px+env(safe-area-inset-bottom,0px))] max-md:pt-3">
              <Button
                variant="secondary"
                onClick={() => setShowReassign(false)}
                className="max-md:h-12"
              >
                Bekor qilish
              </Button>
              <Button
                variant="primary"
                disabled={!selectedCourierId || reassignPost.isPending}
                onClick={handleReassign}
                className="min-w-[112px] max-md:h-12"
              >
                {reassignPost.isPending ? <Loader2 className="animate-spin" /> : <Repeat />}
                O'tkazish
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default memo(MailDetail);
