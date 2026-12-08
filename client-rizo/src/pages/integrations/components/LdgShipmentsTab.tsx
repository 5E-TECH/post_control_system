import { useState } from "react";
import { Table, Tag, Button, Tooltip, message, Popconfirm } from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  RotateCcw,
  RefreshCw,
  DownloadCloud,
  AlertTriangle,
  CheckCircle2,
  PackageX,
  PackageCheck,
  Layers,
  XCircle,
} from "../../../shared/ui/icons";
import {
  useLdgAdmin,
  type LdgShipmentRow,
} from "../../../shared/api/hooks/useLdgAdmin";
import { FilterPills } from "./FilterPills";
import { LdgMobileCards } from "./LdgMobileCards";

/**
 * «Okean» jadval qobig'i (dizayn tizimi → «Jadval»): sarlavha 12/600 KATTA
 * HARF. `index.css` dagi eski 900 px qoidasi (jadval → karta) bu yerda
 * bekor qilinadi; telefonda (< 768) jadval tanasi yashirilib, o'rniga
 * `LdgMobileCards` chiqadi — sahifalash jadvalning o'zida qoladi.
 */
const TABLE_WRAP =
  "md:overflow-hidden md:rounded-bp-card md:border md:border-bp-border md:bg-bp-card [&_table]:border-separate! [&_th]:table-cell! [&_td]:table-cell! [&_td]:text-bp-text! [&_tr]:border-b-0! [&_.ant-table-thead_th]:text-xs! [&_.ant-table-thead_th]:font-semibold! [&_.ant-table-thead_th]:uppercase [&_.ant-table-thead_th]:tracking-[0.02em] max-md:[&_.ant-table]:hidden! max-md:[&_.ant-spin]:hidden!";
const PHONE_BTN = "max-md:h-11! max-md:w-full";

const ldgStatusColor = (status: string | null): string => {
  if (!status) return "default";
  const s = status.toUpperCase();
  if (s === "DELIVERED") return "green";
  if (s === "CANCELLED" || s === "RETURNED") return "red";
  if (s === "IN_TRANSIT" || s === "OUT_FOR_DELIVERY") return "blue";
  if (s === "RECEIVED") return "cyan";
  if (s === "8") return "geekblue"; // Filialda
  return "default";
};

// LDG status code → o'qishga qulay nom (LDG GET /statuses asosida)
const LDG_STATUS_LABELS: Record<string, string> = {
  CREATED: "Yaratildi",
  NEW: "Yangi",
  RECEIVED: "Qabul qilindi",
  "8": "Filialda",
  IN_TRANSIT: "Tranzit",
  OUT_FOR_DELIVERY: "Yetkazilmoqda",
  DELIVERED: "Yetkazildi",
  RETURNED: "Qaytarildi",
  CANCELLED: "Bekor qilindi",
};

const ldgStatusLabel = (status: string | null): string => {
  if (!status) return "—";
  return LDG_STATUS_LABELS[status.toUpperCase()] ?? status;
};

export const LdgShipmentsTab = () => {
  const {
    getShipments,
    redispatch,
    syncOne,
    resolveMismatch,
    getBulkStatus,
    startBulk,
    getHealth,
  } = useLdgAdmin();
  const { data: health } = getHealth(true);
  const s = health?.shipments;
  const [filter, setFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const limit = 20;

  const { data, isLoading, isFetching, refetch } = getShipments({
    page,
    limit,
    filter,
  });

  // Server tomonidagi bulk-job holati (progress widget ham shu bilan ishlaydi).
  const { data: bulkStatus } = getBulkStatus(true, true);
  const bulkRunning = !!bulkStatus?.running;

  const handleRedispatch = async (orderId: string) => {
    try {
      const result = await redispatch.mutateAsync(orderId);
      if (result.success) {
        message.success(result.message);
      } else {
        message.error(`Qayta jo'natish muvaffaqiyatsiz: ${result.message}`);
      }
    } catch {
      message.error("Qayta jo'natishda xatolik");
    }
  };

  // Yuborilmagan/xatoli barcha (faol) jo'natmalarni qayta jo'natishni boshlaydi.
  // Jarayon SERVER tomonida ishlaydi — sahifa yopilsa/refresh bo'lsa ham davom
  // etadi. Progress global widget'da ko'rinadi va u yerdan to'xtatish mumkin.
  const handleRedispatchAll = async () => {
    try {
      const r = await startBulk.mutateAsync();
      // Global progress panelini ochamiz (qaysi sahifada bo'lishidan qat'i nazar).
      window.dispatchEvent(new Event("ldg-bulk-open"));
      if (r.started) {
        message.success(r.message);
      } else {
        message.info(r.message);
      }
    } catch {
      message.error("Ommaviy qayta jo'natishni boshlashda xatolik");
    }
  };

  const handleSync = async (orderId: string) => {
    setSyncingId(orderId);
    try {
      const result = await syncOne.mutateAsync(orderId);
      if (result.success) {
        message.success(result.message);
      } else {
        message.warning(result.message);
      }
    } catch {
      message.error("LDG'dan tekshirishda xatolik");
    } finally {
      setSyncingId(null);
    }
  };

  const handleResolveMismatch = async (orderId: string) => {
    setResolvingId(orderId);
    try {
      const result = await resolveMismatch.mutateAsync(orderId);
      if (result.success) {
        message.success(result.message);
      } else {
        message.warning(result.message);
      }
    } catch {
      message.error("Mismatch'ni hal qilishda xatolik");
    } finally {
      setResolvingId(null);
    }
  };

  const columns: ColumnsType<LdgShipmentRow> = [
    {
      title: "№",
      dataIndex: "order_number",
      key: "order_number",
      width: 90,
      fixed: "left",
      render: (v: number | null) =>
        v != null ? (
          <span className="bp-num font-semibold text-bp-brand-ink">
            #{v}
          </span>
        ) : (
          <span className="text-bp-faint">—</span>
        ),
    },
    {
      title: "Mijoz",
      key: "customer",
      width: 180,
      render: (_: unknown, row) => (
        <div className="leading-tight">
          <div className="truncate font-semibold text-bp-text">
            {row.customer_name ?? "—"}
          </div>
          {row.customer_phone && (
            <div className="text-xs text-bp-faint">{row.customer_phone}</div>
          )}
        </div>
      ),
    },
    {
      title: "Manzil",
      key: "region_district",
      width: 170,
      render: (_: unknown, row) => {
        if (!row.region_name && !row.district_name)
          return <span className="text-bp-faint">—</span>;
        return (
          <div className="leading-tight">
            <div className="truncate text-bp-text">
              {row.region_name ?? "—"}
            </div>
            {row.district_name && (
              <div className="truncate text-xs text-bp-faint">
                {row.district_name}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: "Market",
      dataIndex: "market_name",
      key: "market_name",
      width: 120,
      ellipsis: true,
      render: (v: string | null) => v ?? <span className="text-bp-faint">—</span>,
    },
    {
      title: "Summa",
      dataIndex: "order_total_price",
      key: "order_total_price",
      width: 120,
      align: "right",
      render: (v: number | null) =>
        v != null ? (
          <span className="bp-num whitespace-nowrap font-semibold">
            {Number(v).toLocaleString("uz-UZ")} so'm
          </span>
        ) : (
          <span className="text-bp-faint">—</span>
        ),
    },
    {
      title: "Holat",
      key: "status",
      width: 150,
      render: (_: unknown, row) => (
        <div className="flex flex-col items-start gap-1 max-md:items-end">
          <Tag className="m-0">{row.order_status ?? "—"}</Tag>
          <Tag color={ldgStatusColor(row.ldg_status)} className="m-0">
            {ldgStatusLabel(row.ldg_status)}
          </Tag>
        </div>
      ),
    },
    {
      title: "LDG paket",
      key: "ldg",
      width: 160,
      render: (_: unknown, row) =>
        row.ldg_order_id ? (
          <div className="leading-tight">
            <div className="text-xs">
              <span className="text-bp-faint">ID:</span>{" "}
              <span className="font-semibold">{row.ldg_order_id}</span>
            </div>
            {row.tracking_number && (
              <div
                className="truncate font-mono text-xs text-bp-muted"
                title={row.tracking_number}
              >
                {row.tracking_number}
              </div>
            )}
          </div>
        ) : (
          <Tag color="gold">yuborilmagan</Tag>
        ),
    },
    {
      title: "Urinish",
      key: "attempts",
      width: 100,
      align: "center",
      render: (_: unknown, row) => (
        <Tooltip
          title={
            row.last_synced_at
              ? `Oxirgi tekshiruv: ${new Date(
                  Number(row.last_synced_at),
                ).toLocaleString("uz-UZ")}`
              : "Hali tekshirilmagan"
          }
        >
          <span className="bp-num inline-flex h-6 min-w-7 items-center justify-center rounded-bp-seg bg-bp-sub px-2 text-[13px] font-semibold text-bp-text">
            {row.send_attempts}
          </span>
        </Tooltip>
      ),
    },
    {
      title: "Xato / Mismatch",
      key: "error_or_mismatch",
      width: 220,
      render: (_: unknown, row) => {
        if (row.mismatch_at && row.mismatch_reason) {
          return (
            <Tooltip title={row.mismatch_reason}>
              <Tag
                color="volcano"
                icon={<AlertTriangle className="w-3 h-3 inline mr-1" />}
              >
                <span className="text-xs">MISMATCH</span>
              </Tag>
            </Tooltip>
          );
        }
        if (row.last_error) {
          return (
            <Tooltip title={row.last_error}>
              <span className="line-clamp-2 inline-block text-xs text-bp-bad">
                {row.last_error}
              </span>
            </Tooltip>
          );
        }
        return <span className="text-bp-faint">—</span>;
      },
    },
    {
      title: "Amal",
      key: "action",
      fixed: "right",
      width: 110,
      align: "center",
      render: (_: unknown, row) => (
        <div className="flex items-center justify-center gap-1.5">
          {row.mismatch_at && (
            <Popconfirm
              title="Mismatch hal qilindimi?"
              description="Faqat qo'lda tekshirib, kassa va status mosligini ta'minlagach bosing."
              okText="Ha, hal qilindi"
              cancelText="Yo'q"
              onConfirm={() => handleResolveMismatch(row.order_id)}
            >
              <Tooltip title="Mismatch — hal qilindi deb belgilash">
                <Button
                  size="small"
                  type="primary"
                  danger
                  icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  loading={
                    resolveMismatch.isPending && resolvingId === row.order_id
                  }
                />
              </Tooltip>
            </Popconfirm>
          )}
          {row.ldg_order_id ? (
            <Tooltip title="LDG'dan joriy statusni tortib olish">
              <Button
                size="small"
                icon={<DownloadCloud className="w-3.5 h-3.5" />}
                loading={syncOne.isPending && syncingId === row.order_id}
                onClick={() => handleSync(row.order_id)}
              />
            </Tooltip>
          ) : (
            <Popconfirm
              title="Qayta jo'natish"
              description="Bu buyurtmani LDG'ga qayta jo'natishni xohlaysizmi?"
              okText="Ha"
              cancelText="Yo'q"
              onConfirm={() => handleRedispatch(row.order_id)}
            >
              <Tooltip title="LDG'ga qayta jo'natish">
                <Button
                  size="small"
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                  loading={redispatch.isPending}
                />
              </Tooltip>
            </Popconfirm>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <FilterPills
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
          options={[
            {
              value: "all",
              label: "Barchasi",
              icon: <Layers className="w-3.5 h-3.5" />,
              count: s?.total,
            },
            {
              value: "pending",
              label: "Yuborilmagan",
              icon: <PackageX className="w-3.5 h-3.5" />,
              count: s?.pending,
              activeClass: "border-bp-info bg-bp-info-soft text-bp-info",
            },
            {
              value: "error",
              label: "Xatoli",
              icon: <XCircle className="w-3.5 h-3.5" />,
              count: s?.with_error,
              activeClass: "border-bp-danger bg-bp-bad-soft text-bp-bad",
            },
            {
              value: "delivered",
              label: "Yetkazilgan",
              icon: <PackageCheck className="w-3.5 h-3.5" />,
              count: s?.delivered,
              activeClass: "border-bp-ok bg-bp-ok-soft text-bp-ok",
            },
            {
              value: "mismatch",
              label: "Mismatch",
              icon: <AlertTriangle className="w-3.5 h-3.5" />,
              count: s?.mismatch,
              activeClass: "border-bp-warn bg-bp-warn-soft text-bp-warn",
            },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:flex-col">
          <Popconfirm
            title="Hammasini qayta jo'natish"
            description="Barcha yuborilmagan (faol) buyurtmalar LDG'ga jo'natiladi. Jarayon server tomonida ishlaydi — sahifani yopsangiz ham davom etadi. Davom etilsinmi?"
            okText="Ha, boshla"
            cancelText="Yo'q"
            onConfirm={handleRedispatchAll}
            disabled={bulkRunning}
          >
            <Button
              type="primary"
              icon={<RotateCcw className="w-4 h-4" />}
              loading={startBulk.isPending}
              disabled={bulkRunning}
              className={PHONE_BTN}
            >
              {bulkRunning
                ? `Jo'natilmoqda ${bulkStatus?.done ?? 0}/${bulkStatus?.total ?? 0}`
                : "Hammasini qayta jo'natish"}
            </Button>
          </Popconfirm>
          <Button
            icon={<RefreshCw className="w-4 h-4" />}
            loading={isFetching}
            onClick={() => refetch()}
            className={PHONE_BTN}
          >
            Yangilash
          </Button>
        </div>
      </div>

      {/* Telefon: kartalar (jadval ustunlarining o'zidan) */}
      <div className="md:hidden">
        <LdgMobileCards<LdgShipmentRow>
          columns={columns}
          rows={data?.data ?? []}
          rowKey="id"
          loading={isLoading}
        />
      </div>

      <div className={TABLE_WRAP}>
        <Table<LdgShipmentRow>
          rowKey="id"
          loading={isLoading}
          columns={columns}
          dataSource={data?.data ?? []}
          scroll={{ x: 1420 }}
          size="small"
          tableLayout="fixed"
          pagination={{
            current: page,
            pageSize: limit,
            total: data?.total ?? 0,
            showSizeChanger: false,
            onChange: (p) => setPage(p),
            className: "px-3",
          }}
        />
      </div>
    </div>
  );
};
