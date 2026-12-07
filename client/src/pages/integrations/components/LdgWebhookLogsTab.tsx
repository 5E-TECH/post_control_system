import { useState } from "react";
import { Table, Tag, Button, Modal, Tooltip, message, Popconfirm } from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  RotateCcw,
  RefreshCw,
  Code2,
  Trash2,
  Layers,
  CheckCircle2,
  MinusCircle,
  ShieldAlert,
  XCircle,
} from "../../../shared/ui/icons";
import {
  useLdgAdmin,
  type LdgWebhookLog,
} from "../../../shared/api/hooks/useLdgAdmin";
import { IconTile } from "../../../shared/ui/bp";
import { FilterPills } from "./FilterPills";
import { LdgMobileCards } from "./LdgMobileCards";

/**
 * «Okean» jadval qobig'i — `LdgShipmentsTab` bilan bir xil: eski 900 px
 * qoidasi bekor, telefonda jadval tanasi o'rniga kartalar, sahifalash
 * jadvalning o'zida.
 */
const TABLE_WRAP =
  "md:overflow-hidden md:rounded-bp-card md:border md:border-bp-border md:bg-bp-card [&_table]:border-separate! [&_th]:table-cell! [&_td]:table-cell! [&_td]:text-bp-text! [&_tr]:border-b-0! [&_.ant-table-thead_th]:text-xs! [&_.ant-table-thead_th]:font-semibold! [&_.ant-table-thead_th]:uppercase [&_.ant-table-thead_th]:tracking-[0.02em] max-md:[&_.ant-table]:hidden! max-md:[&_.ant-spin]:hidden!";

const statusColor = (status: string): string => {
  switch (status) {
    case "success":
      return "green";
    case "skipped":
      return "orange";
    case "failed":
      return "red";
    case "invalid_signature":
      return "magenta";
    default:
      return "default";
  }
};

export const LdgWebhookLogsTab = () => {
  const { getWebhookLogs, reprocessWebhook, deleteWebhookLog, getHealth } =
    useLdgAdmin();
  const { data: health } = getHealth(true);
  const w = health?.webhooks;
  const [status, setStatus] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [payloadView, setPayloadView] = useState<LdgWebhookLog | null>(null);
  const limit = 20;

  const { data, isLoading, isFetching, refetch } = getWebhookLogs({
    page,
    limit,
    status: status === "all" ? undefined : status,
  });

  const handleReprocess = async (deliveryId: string) => {
    try {
      const result = await reprocessWebhook.mutateAsync(deliveryId);
      message.info(result.message);
    } catch {
      message.error("Qayta ishlashda xatolik");
    }
  };

  const handleDelete = async (deliveryId: string) => {
    try {
      const result = await deleteWebhookLog.mutateAsync(deliveryId);
      result.success ? message.success(result.message) : message.warning(result.message);
    } catch {
      message.error("O'chirishda xatolik");
    }
  };

  const columns: ColumnsType<LdgWebhookLog> = [
    {
      title: "Vaqt",
      dataIndex: "received_at",
      key: "received_at",
      width: 160,
      render: (v: number) => (
        <span className="bp-num whitespace-nowrap text-xs text-bp-muted">
          {new Date(v).toLocaleString("uz-UZ")}
        </span>
      ),
    },
    {
      title: "Event",
      dataIndex: "event_type",
      key: "event_type",
      width: 170,
      ellipsis: true,
      render: (v: string) => (
        <span className="font-mono text-xs text-bp-text">
          {v}
        </span>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 140,
      render: (v: string) => <Tag color={statusColor(v)}>{v}</Tag>,
    },
    {
      title: "Imzo",
      dataIndex: "signature_valid",
      key: "signature_valid",
      width: 90,
      align: "center",
      render: (v: boolean) =>
        v ? <Tag color="green">valid</Tag> : <Tag color="red">invalid</Tag>,
    },
    {
      title: "Xato",
      dataIndex: "error_message",
      key: "error_message",
      render: (v: string | null) =>
        v ? (
          <Tooltip title={v}>
            <span className="line-clamp-2 inline-block text-xs text-bp-bad">
              {v}
            </span>
          </Tooltip>
        ) : (
          <span className="text-bp-faint">—</span>
        ),
    },
    {
      title: "Amal",
      key: "action",
      fixed: "right",
      width: 130,
      align: "center",
      render: (_: unknown, row) => (
        <div className="flex items-center justify-center gap-1.5">
          <Tooltip title="Payload (JSON) ko'rish">
            <Button
              size="small"
              icon={<Code2 className="w-3.5 h-3.5" />}
              onClick={() => setPayloadView(row)}
            />
          </Tooltip>
          <Popconfirm
            title="Qayta ishlash"
            description="Bu webhookni saqlangan payload asosida qayta ishlashni xohlaysizmi?"
            okText="Ha"
            cancelText="Yo'q"
            onConfirm={() => handleReprocess(row.delivery_id)}
          >
            <Tooltip title="Qayta ishlash">
              <Button
                size="small"
                icon={<RotateCcw className="w-3.5 h-3.5" />}
                loading={reprocessWebhook.isPending}
              />
            </Tooltip>
          </Popconfirm>
          <Popconfirm
            title="O'chirish"
            description="Bu webhook log yozuvini o'chirishni xohlaysizmi?"
            okText="Ha, o'chir"
            cancelText="Yo'q"
            okButtonProps={{ danger: true }}
            onConfirm={() => handleDelete(row.delivery_id)}
          >
            <Tooltip title="O'chirish">
              <Button
                size="small"
                danger
                icon={<Trash2 className="w-3.5 h-3.5" />}
                loading={deleteWebhookLog.isPending}
              />
            </Tooltip>
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <FilterPills
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            {
              value: "all",
              label: "Barchasi",
              icon: <Layers className="w-3.5 h-3.5" />,
              count: w?.total,
            },
            {
              value: "success",
              label: "Success",
              icon: <CheckCircle2 className="w-3.5 h-3.5" />,
              count: w?.success,
              activeClass: "border-bp-ok bg-bp-ok-soft text-bp-ok",
            },
            {
              value: "skipped",
              label: "Skipped",
              icon: <MinusCircle className="w-3.5 h-3.5" />,
              count: w?.skipped,
              activeClass: "border-bp-warn bg-bp-warn-soft text-bp-warn",
            },
            {
              value: "invalid_signature",
              label: "Invalid signature",
              icon: <ShieldAlert className="w-3.5 h-3.5" />,
              count: w?.invalid_signature,
              activeClass: "border-rose-400 bg-rose-100 text-rose-700 dark:border-rose-400/60 dark:bg-rose-500/15 dark:text-rose-300",
            },
            {
              value: "failed",
              label: "Failed",
              icon: <XCircle className="w-3.5 h-3.5" />,
              count: w?.failed,
              activeClass: "border-bp-danger bg-bp-bad-soft text-bp-bad",
            },
          ]}
        />
        <Button
          icon={<RefreshCw className="w-4 h-4" />}
          loading={isFetching}
          onClick={() => refetch()}
          className="max-md:h-11! max-md:w-full"
        >
          Yangilash
        </Button>
      </div>

      {/* Telefon: kartalar (jadval ustunlarining o'zidan) */}
      <div className="md:hidden">
        <LdgMobileCards<LdgWebhookLog>
          columns={columns}
          rows={data?.data ?? []}
          rowKey="delivery_id"
          loading={isLoading}
        />
      </div>

      <div className={TABLE_WRAP}>
        <Table<LdgWebhookLog>
          rowKey="delivery_id"
          loading={isLoading}
          columns={columns}
          dataSource={data?.data ?? []}
          scroll={{ x: 800 }}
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

      <Modal
        title={
          <span className="flex items-center gap-3 text-lg font-bold text-bp-text">
            <IconTile icon={<Code2 />} tone="brand" /> Webhook payload
          </span>
        }
        open={!!payloadView}
        onCancel={() => setPayloadView(null)}
        footer={null}
        width={700}
      >
        {payloadView && (
          <div className="flex flex-col gap-2">
            <div className="text-xs text-bp-muted">
              delivery_id:{" "}
              <span className="font-mono text-bp-text">{payloadView.delivery_id}</span>
            </div>
            <pre className="m-0 max-h-[400px] overflow-auto rounded-bp-in border border-bp-border bg-bp-card-2 p-3 text-xs leading-normal text-bp-text">
              {JSON.stringify(payloadView.raw_payload, null, 2)}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
};
