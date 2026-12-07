import {
  ArrowLeft,
  Calendar,
  Pencil,
  Trash2,
  Search,
  Printer,
  CheckSquare,
  Square,
  Package,
  Phone,
  MapPin,
  Clock,
  Home,
  Building2,
  Loader2,
  CheckCircle,
  AlertCircle,
  WifiOff,
  Check,
  XCircle,
  RefreshCw,
  ChevronDown,
  Globe,
  FileText,
  AlertTriangle,
  Copy,
} from "../../../../shared/ui/icons";
import {
  Button,
  Card,
  EmptyState,
  IconTile,
  Pill,
} from "../../../../shared/ui/bp";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useOrder } from "../../../../shared/api/hooks/useOrder";
import { usePost } from "../../../../shared/api/hooks/usePost";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import ConfirmPopup from "../../../../shared/components/confirmPopup";
import { useGlobalScanner } from "../../../../shared/components/global-scanner";
import { useTranslation } from "react-i18next";
import { debounce } from "../../../../shared/helpers/DebounceFunc";
import { buildAdminPath } from "../../../../shared/const";
import dayjs from "dayjs";

const OrderView = () => {
  const { t } = useTranslation("todayOrderList");
  const { t: st } = useTranslation("status");

  const { id } = useParams();
  const user = useSelector((state: RootState) => state.roleSlice);
  const canSeeTotal = user.role === "superadmin" || user.role === "admin";
  const canPrint = canSeeTotal || user.role === "registrator";
  const canSelectOrders = canSeeTotal || user.role === "registrator";
  const canManageOrders = canSeeTotal && user.role !== "operator";
  const canDeleteNewOrders = canManageOrders || user.role === "registrator" || user.role === "market";
  const [deleteId, setDeleteId] = useState("");
  const [isPrintDisabled, setIsPrintDisabled] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isAcceptConfirmOpen, setIsAcceptConfirmOpen] = useState(false);
  const navigate = useNavigate();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchData, setSearch] = useState<any>(null);
  const { getOrderByMarket, getMarketsByMyNewOrders, deleteOrders } = useOrder();

  const debouncedSearch = useMemo(
    () =>
      debounce((value: string) => {
        setSearch(value);
      }, 500),
    []
  );

  const params = searchData ? { search: searchData, limit: 0 } : { limit: 0 };
  const { createPost, createBrowserPrint, createThermalPdf } = usePost();
  const [printDropdownOpen, setPrintDropdownOpen] = useState(false);
  const printDropdownRef = useRef<HTMLDivElement>(null);
  const { data, refetch, isLoading } =
    user.role === "market"
      ? getMarketsByMyNewOrders(params)
      : getOrderByMarket(id, params);

  // Offline queue scanner — faqat order qabul qilish ruxsati bor rollar uchun.
  // MARKET va OPERATOR rollari skanerlash endpoint'iga ruxsatsiz (server 403
  // qaytaradi), shuning uchun listener'ni umuman o'rnatmaymiz: bu keraksiz
  // xato xabarlarni va chalkashlikni oldini oladi.
  const canScanReceive =
    user.role === "superadmin" ||
    user.role === "admin" ||
    user.role === "registrator";
  const {
    successCount,
    errorCount,
    isOnline,
    visualFeedback,
    clearHistory
  } = useGlobalScanner(refetch, { enabled: canScanReceive });

  useEffect(() => {
    if (data?.data?.total !== 0 || searchData != null) return;
    // ⚠️ Market/operator uchun ro'yxat sahifasi YO'Q — u yana shu yerga
    // yo'naltiradi. Avval bu yerda `navigate(-1)` edi va bo'sh holatda
    // ro'yxat ↔ shu sahifa orasida aylanma hosil bo'lardi. Ular bo'sh
    // holatni (pastdagi «buyurtma yo'q») shu yerda ko'radi.
    if (user.role === "market" || user.role === "operator") return;
    // Xodim: tarixga emas, aniq ro'yxatga (URL to'g'ridan-to'g'ri ochilganda
    // `navigate(-1)` ilovadan chiqib ketardi).
    navigate(buildAdminPath("order/markets/new-orders"), { replace: true });
  }, [data]);

  useEffect(() => {
    if (data?.data?.data) {
      setSelectedIds(data.data?.data?.map((item: any) => item.id));
    }
  }, [data]);

  const { handleApiError, handleSuccess } = useApiNotification();

  const hanlerDelete = (id: string) => {
    deleteOrders.mutate(id, {
      onSuccess: () => {
        handleSuccess("Order muvaffaqiyatli o'chirildi");
      },
      onError: (err: any) => {
        handleApiError(err, "Orderni o'chirishda xatolik yuz berdi");
      },
    });
  };

  const handleBrowserPrint = () => {
    if (isPrintDisabled || selectedIds.length === 0) return;
    setIsPrintDisabled(true);
    setPrintDropdownOpen(false);
    const orderids = { orderIds: selectedIds };
    createBrowserPrint.mutate(orderids, {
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

  const handleThermalPdf = () => {
    if (isPrintDisabled || selectedIds.length === 0) return;
    setIsPrintDisabled(true);
    setPrintDropdownOpen(false);
    const orderids = { orderIds: selectedIds };
    createThermalPdf.mutate(orderids, {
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

  // Close print dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (printDropdownRef.current && !printDropdownRef.current.contains(e.target as Node)) {
        setPrintDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleAccapted = () => {
    const newOrder = { order_ids: selectedIds };
    createPost.mutate(newOrder, {
      onSuccess: () => {
        if (selectedIds.length !== data?.data?.data.length) {
          refetch();
        } else {
          setSelectedIds([]);
          navigate(buildAdminPath("order/markets/new-orders"));
        }
      },
      onError: (err: any) =>
        handleApiError(err, "Pochtani yaratishda xatolik yuz berdi"),
    });
  };

  const toggleSelect = (orderId: string) => {
    setSelectedIds((prev) =>
      prev.includes(orderId)
        ? prev.filter((item) => item !== orderId)
        : [...prev, orderId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === data?.data?.data?.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(data?.data?.data?.map((item: any) => item.id) || []);
    }
  };

  // Format phone number
  const formatPhone = (phone: string | undefined) => {
    if (!phone) return "-";
    const cleaned = phone.replace(/\D/g, "");
    if (cleaned.length === 12 && cleaned.startsWith("998")) {
      return `+${cleaned.slice(0, 3)} ${cleaned.slice(3, 5)} ${cleaned.slice(5, 8)} ${cleaned.slice(8, 10)} ${cleaned.slice(10, 12)}`;
    }
    return phone;
  };

  // Format date
  const formatDate = (date: string | Date | number) => {
    if (!date) return "-";
    const timestamp = typeof date === "string" ? Number(date) : date;
    if (isNaN(timestamp as number)) {
      const d = dayjs(date);
      return d.isValid() ? d.format("DD.MM.YYYY HH:mm") : "-";
    }
    const d = dayjs(timestamp);
    return d.isValid() ? d.format("DD.MM.YYYY HH:mm") : "-";
  };

  const orders = data?.data?.data || [];
  const marketName = data?.message?.split("'s")[0] || "";
  const totalPrice = orders.reduce((sum: number, o: any) => sum + (o.total_price || 0), 0);

  // Dublikat telefon raqamlarni aniqlash (faqat "new" holatdagilar)
  const duplicateInfo = useMemo(() => {
    const phoneMap = new Map<string, any[]>();
    for (const order of orders) {
      if (order.status !== "new") continue;
      const phone = (order?.customer?.phone_number || "").replace(/\D/g, "");
      if (!phone) continue;
      if (!phoneMap.has(phone)) phoneMap.set(phone, []);
      phoneMap.get(phone)!.push(order);
    }

    const groups: { phone: string; orders: any[] }[] = [];
    const orderIds = new Set<string>();

    for (const [, phoneOrders] of phoneMap) {
      if (phoneOrders.length > 1) {
        groups.push({ phone: phoneOrders[0]?.customer?.phone_number || "", orders: phoneOrders });
        phoneOrders.forEach((o: any) => orderIds.add(o.id));
      }
    }
    return { groups, orderIds };
  }, [orders]);

  return (
    <div className="flex flex-col md:h-full md:overflow-hidden">
      <div className="flex w-full flex-1 flex-col gap-4 px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5 md:overflow-hidden">
        {/* Header - fixed */}
        <div className="flex flex-shrink-0 flex-col gap-3.5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-3.5">
              <button
                onClick={() => navigate(-1)}
                aria-label="Orqaga"
                title="Orqaga"
                className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip md:size-10"
              >
                <ArrowLeft className="size-[18px]" />
              </button>
              <IconTile icon={<Calendar />} tone="gradient" size="lg" />
              <div className="min-w-0">
                <h1 className="m-0 flex flex-wrap items-center gap-x-2 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
                  <span className="text-bp-faint">{t("title")}</span>
                  <span className="font-medium text-bp-faint">/</span>
                  <span>{marketName}</span>
                </h1>
                <p className="m-0 mt-0.5 text-[13px] text-bp-muted bp-num">
                  {orders.length} ta buyurtma{canSeeTotal ? ` • ${totalPrice.toLocaleString()} so'm` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search */}
              <div className="relative w-full md:w-[260px]">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
                <input
                  onChange={(e) => debouncedSearch(e.target.value)}
                  className="h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-10 md:text-sm"
                  type="text"
                  placeholder={t("placeholder.search")}
                />
              </div>

              {/* Print button with dropdown */}
              {canPrint && (
                <div className="relative" ref={printDropdownRef}>
                  <button
                    onClick={() => {
                      if (!isPrintDisabled && selectedIds.length > 0) {
                        setPrintDropdownOpen((prev) => !prev);
                      }
                    }}
                    disabled={isPrintDisabled || selectedIds.length === 0}
                    className={`bp-focus flex h-11 items-center gap-1.5 rounded-bp-ctl border bg-bp-card px-4 text-sm font-semibold transition-colors md:h-10 ${
                      isPrintDisabled || selectedIds.length === 0
                        ? "cursor-not-allowed border-bp-border text-bp-faint"
                        : "cursor-pointer border-bp-focus text-bp-brand-ink hover:bg-bp-brand-soft"
                    }`}
                  >
                    <Printer className="size-4" />
                    {isPrintDisabled ? "Kutayapti..." : "Chop etish"}
                    <ChevronDown className={`size-3.5 transition-transform ${printDropdownOpen ? "rotate-180" : ""}`} />
                  </button>
                  {printDropdownOpen && (
                    <div className="absolute left-0 z-50 mt-1.5 w-60 overflow-hidden rounded-bp-in border border-bp-line bg-bp-card shadow-bp-pop md:left-auto md:right-0">
                      <button
                        onClick={handleBrowserPrint}
                        className="flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left text-sm transition-colors hover:bg-bp-sub"
                      >
                        <Globe className="size-4 text-bp-info" />
                        <div>
                          <p className="m-0 font-semibold text-bp-text">Brauzer orqali</p>
                          <p className="m-0 text-xs text-bp-faint">Istalgan printer</p>
                        </div>
                      </button>
                      <div className="border-t border-bp-border" />
                      <button
                        onClick={handleThermalPdf}
                        className="flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left text-sm transition-colors hover:bg-bp-sub"
                      >
                        <FileText className="size-4 text-bp-bad" />
                        <div>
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

          {/* Scan Status Indicator */}
          {(successCount > 0 || errorCount > 0 || !isOnline) && (
            <div className="flex flex-wrap items-center gap-2">
              {/* Online/Offline Status */}
              {!isOnline && (
                <div className="flex h-[30px] items-center gap-1.5 rounded-bp-pill bg-bp-warn-soft px-3 text-bp-warn">
                  <WifiOff className="size-3.5" />
                  <span className="text-xs font-semibold">Offline</span>
                </div>
              )}

              {/* Success Count */}
              {successCount > 0 && (
                <div className="flex h-[30px] items-center gap-1.5 rounded-bp-pill bg-bp-ok-soft px-3 text-bp-ok">
                  <Check className="size-3.5" />
                  <span className="text-xs font-semibold">
                    {successCount} ta qabul qilindi
                  </span>
                </div>
              )}

              {/* Error Count */}
              {errorCount > 0 && (
                <div className="flex h-[30px] items-center gap-1.5 rounded-bp-pill bg-bp-bad-soft px-3 text-bp-bad">
                  <AlertCircle className="size-3.5" />
                  <span className="text-xs font-semibold">
                    {errorCount} ta xato
                  </span>
                </div>
              )}

              {/* Clear History */}
              {(successCount > 0 || errorCount > 0) && (
                <button
                  onClick={clearHistory}
                  className="bp-focus flex h-9 cursor-pointer items-center gap-1 rounded-bp-pill bg-bp-sub px-3.5 text-xs font-semibold text-bp-muted transition-colors hover:text-bp-text md:h-[30px] md:px-3"
                >
                  Tozalash
                </button>
              )}
            </div>
          )}
        </div>

        {/* Dublikat telefon raqamlar ogohlantirilishi */}
        {duplicateInfo.groups.length > 0 && (
          <div className="flex-shrink-0 rounded-bp-card bg-bp-warn-soft p-4">
            <div className="flex items-start gap-3">
              <div className="flex size-[38px] flex-shrink-0 items-center justify-center rounded-[10px] bg-bp-card">
                <AlertTriangle className="size-[18px] text-bp-warn" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="m-0 text-sm font-bold text-bp-warn">
                  Takroriy telefon raqamlar aniqlandi!
                </h4>
                <p className="m-0 mt-1 text-xs text-bp-warn">
                  {duplicateInfo.groups.length} ta telefon raqam bir nechta "yangi" buyurtmalarda takrorlanmoqda.
                  Buyurtmalar dublikat bo'lishi mumkin.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {duplicateInfo.groups.map((group, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-bp-ctl bg-bp-card px-3 py-2"
                    >
                      <Copy className="size-3.5 flex-shrink-0 text-bp-warn" />
                      <span className="text-sm font-bold text-bp-text bp-num">
                        {group.phone}
                      </span>
                      <span className="inline-flex h-5 items-center rounded-bp-pill bg-bp-warn-soft px-2 text-xs font-semibold text-bp-warn">
                        {group.orders.length} ta buyurtma
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Content */}
        {isLoading ? (
          <Card aria-busy="true" className="flex-1 p-3 md:p-4">
            <div aria-hidden="true" className="grid grid-cols-1 gap-2.5 md:gap-3 lg:grid-cols-2">
              {[...Array(4)].map((_, i) => (
                <div
                  key={i}
                  className="flex animate-pulse flex-col gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-4 py-3.5"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="size-[22px] rounded-md bg-bp-skel" />
                    <span className="h-3 w-7 rounded-md bg-bp-skel" />
                    <span className="h-[22px] w-14 rounded-full bg-bp-skel" />
                    <span className="h-[22px] w-14 rounded-full bg-bp-skel" />
                    <span className="flex-1" />
                    <span className="h-2.5 w-[90px] rounded-md bg-bp-skel" />
                  </span>
                  <span className="flex justify-between">
                    <span className="h-3.5 w-[45%] rounded-md bg-bp-skel" />
                    <span className="h-3.5 w-20 rounded-md bg-bp-skel" />
                  </span>
                  <span className="h-2.5 w-[40%] rounded-md bg-bp-skel" />
                  <span className="h-2.5 w-[70%] rounded-md bg-bp-skel" />
                  <span className="flex gap-1.5">
                    <span className="h-[26px] w-[110px] rounded-lg bg-bp-skel" />
                    <span className="h-[26px] w-[90px] rounded-lg bg-bp-skel" />
                  </span>
                </div>
              ))}
            </div>
          </Card>
        ) : orders.length === 0 ? (
          <Card className="flex-1">
            <EmptyState
              icon={<Package />}
              title="Buyurtmalar topilmadi"
              description="Qidiruv natijasida hech narsa topilmadi"
            />
          </Card>
        ) : (
          <Card className="flex flex-1 flex-col overflow-hidden">
            {/* Select all header - fixed */}
            {canSelectOrders && (
              <div className="flex flex-shrink-0 items-center justify-between gap-2 border-b border-bp-border bg-bp-strip px-4 py-1.5 md:px-5 md:py-3">
                <button
                  onClick={toggleSelectAll}
                  className="bp-focus flex h-11 cursor-pointer items-center gap-2 rounded-bp-seg text-sm text-bp-text transition-colors hover:text-bp-brand-ink md:h-8"
                >
                  {selectedIds.length === orders.length ? (
                    <CheckSquare className="size-5 text-bp-brand-ink" />
                  ) : (
                    <Square className="size-5 text-bp-faint" />
                  )}
                  {selectedIds.length === orders.length
                    ? "Barchasini bekor qilish"
                    : "Barchasini tanlash"}
                </button>
                <span className="text-[13px] text-bp-muted">
                  {selectedIds.length} ta tanlangan
                </span>
              </div>
            )}

            {/* Orders list - scrollable */}
            <div className="grid flex-1 grid-cols-1 content-start gap-2.5 p-3 md:gap-3 md:overflow-y-auto md:p-4 lg:grid-cols-2">
              {orders.map((order: any, inx: number) => (
                <div
                  key={order.id}
                  onClick={() => canSelectOrders && toggleSelect(order.id)}
                  className={`flex min-w-0 flex-col gap-2 rounded-bp-in px-4 py-3.5 transition-colors ${
                    canSelectOrders ? "cursor-pointer" : ""
                  } ${
                    duplicateInfo.orderIds.has(order.id)
                      ? "border-[1.5px] border-bp-warn bg-bp-warn-soft"
                      : selectedIds.includes(order.id)
                        ? "border border-bp-focus bg-bp-card-2 shadow-bp-ring"
                        : "border border-bp-border bg-bp-card-2 hover:border-bp-line-hover"
                  }`}
                >
                  {/* Top row: checkbox, index, badges and date */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      {/* Dublikat badge */}
                      {duplicateInfo.orderIds.has(order.id) && (
                        <Pill tone="amber">
                          <Copy />
                          Dublikat
                        </Pill>
                      )}
                      {/* Checkbox */}
                      {canSelectOrders && (
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelect(order.id);
                          }}
                          className="flex-shrink-0"
                        >
                          {selectedIds.includes(order.id) ? (
                            <CheckSquare className="size-[22px] text-bp-brand-ink" />
                          ) : (
                            <Square className="size-[22px] text-bp-faint" />
                          )}
                        </div>
                      )}
                      <span className="text-[13px] font-bold text-bp-muted bp-num">
                        #{inx + 1}
                      </span>
                      <Pill tone="sky">
                        <Clock />
                        {st(`${order.status}`)}
                      </Pill>
                      {order.where_deliver === "address" ? (
                        <Pill tone="orange">
                          <Home />
                          Uyga
                        </Pill>
                      ) : (
                        <Pill tone="blue">
                          <Building2 />
                          Markaz
                        </Pill>
                      )}
                    </div>
                    <span className="flex-shrink-0 whitespace-nowrap text-xs leading-6 text-bp-faint bp-num">
                      {formatDate(order.created_at)}
                    </span>
                  </div>

                  {/* Customer name + price */}
                  <div className="flex items-center justify-between gap-2">
                    <p className="m-0 truncate text-[15px] font-bold text-bp-text">
                      {order.customer?.name || "Noma'lum"}
                    </p>
                    <p className="m-0 flex-shrink-0 whitespace-nowrap text-sm font-bold text-bp-text bp-num">
                      {order.total_price?.toLocaleString()} so'm
                    </p>
                  </div>

                  {/* Phone + Actions row */}
                  <div className="flex min-h-8 items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-bp-muted bp-num">
                      <Phone className="size-3.5 flex-shrink-0 text-bp-faint" />
                      {formatPhone(order.customer?.phone_number)}
                    </span>
                    {(canManageOrders || canDeleteNewOrders) && (
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {canManageOrders && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(buildAdminPath(`orders/order-detail/${order.id}`));
                        }}
                        className="bp-focus flex size-11 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-faint transition-colors hover:bg-bp-brand-soft hover:text-bp-brand-ink md:size-8"
                        title="Tahrirlash"
                      >
                        <Pencil className="size-4" />
                      </button>
                      )}
                      {(canManageOrders || (canDeleteNewOrders && order.status === "new")) && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteId(order.id);
                          setIsConfirmOpen(true);
                        }}
                        className="bp-focus flex size-11 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-faint transition-colors hover:bg-bp-bad-soft hover:text-bp-bad md:size-8"
                        title="O'chirish"
                      >
                        <Trash2 className="size-4" />
                      </button>
                      )}
                    </div>
                    )}
                  </div>

                  {/* Location row */}
                  <div className="flex items-center gap-1.5 text-[13px] text-bp-muted">
                    <MapPin className="size-3.5 flex-shrink-0 text-bp-faint" />
                    {order.district?.region?.name || order.customer?.district?.region?.name || "-"}, {order.district?.name || order.customer?.district?.name || "-"}
                  </div>

                  {/* Products row */}
                  {order.items && order.items.length > 0 && (
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      {order.items.slice(0, 4).map((item: any, idx: number) => (
                        <span
                          key={idx}
                          className="inline-flex h-[26px] items-center rounded-bp-seg border border-bp-border bg-bp-card px-2.5 text-[13px] text-bp-muted"
                        >
                          {item.product?.name || item.product_name} x{item.quantity}
                        </span>
                      ))}
                      {order.items.length > 4 && (
                        <span className="self-center text-[13px] text-bp-faint">+{order.items.length - 4}</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Accept button - fixed at bottom */}
            {canManageOrders && (
              <div className="flex-shrink-0 border-t border-bp-border bg-bp-strip px-4 py-4 md:px-5">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => setIsAcceptConfirmOpen(true)}
                  disabled={selectedIds.length === 0 || createPost.isPending}
                  className="w-full"
                >
                  {createPost.isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <CheckCircle />
                  )}
                  {t("qabulQilish")} ({selectedIds.length} ta buyurtma)
                </Button>
              </div>
            )}
          </Card>
        )}
      </div>

      <ConfirmPopup
        isShow={isConfirmOpen}
        title="Buyurtmani o'chirishni tasdiqlaysizmi?"
        description="O'chirilgandan so'ng uni qaytarib bo'lmaydi."
        confirmText="Ha, o'chirish"
        cancelText="Bekor qilish"
        onConfirm={() => {
          if (deleteId) {
            hanlerDelete(deleteId);
          }
          setIsConfirmOpen(false);
          setDeleteId("");
        }}
        onCancel={() => {
          setIsConfirmOpen(false);
          setDeleteId("");
        }}
      />

      <ConfirmPopup
        isShow={isAcceptConfirmOpen}
        title={`${selectedIds.length} ta buyurtmani qabul qilishni tasdiqlaysizmi?`}
        description="Tanlangan buyurtmalar uchun pochta yaratiladi."
        confirmText="Ha, qabul qilish"
        cancelText="Bekor qilish"
        confirmClassName="bp-primary bp-focus h-10 cursor-pointer rounded-bp-ctl px-4 font-semibold shadow-bp-brand transition-colors hover:bg-bp-primary-hover"
        onConfirm={() => {
          setIsAcceptConfirmOpen(false);
          handleAccapted();
        }}
        onCancel={() => {
          setIsAcceptConfirmOpen(false);
        }}
      />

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

export default memo(OrderView);
