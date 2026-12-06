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
import { FilterPills } from "./FilterPills";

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
        <span className="text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap">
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
        <span className="font-mono text-xs text-gray-700 dark:text-gray-200">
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
            <span className="text-red-500 text-xs line-clamp-2 inline-block">
              {v}
            </span>
          </Tooltip>
        ) : (
          <span className="text-gray-400">—</span>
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
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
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
              activeClass: "bg-green-600 text-white border-green-600",
            },
            {
              value: "skipped",
              label: "Skipped",
              icon: <MinusCircle className="w-3.5 h-3.5" />,
              count: w?.skipped,
              activeClass: "bg-orange-500 text-white border-orange-500",
            },
            {
              value: "invalid_signature",
              label: "Invalid signature",
              icon: <ShieldAlert className="w-3.5 h-3.5" />,
              count: w?.invalid_signature,
              activeClass: "bg-pink-600 text-white border-pink-600",
            },
            {
              value: "failed",
              label: "Failed",
              icon: <XCircle className="w-3.5 h-3.5" />,
              count: w?.failed,
              activeClass: "bg-red-600 text-white border-red-600",
            },
          ]}
        />
        <Button
          icon={<RefreshCw className="w-4 h-4" />}
          loading={isFetching}
          onClick={() => refetch()}
        >
          Yangilash
        </Button>
      </div>

      <div className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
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
          <span className="flex items-center gap-2">
            <Code2 className="w-4 h-4" /> Webhook payload
          </span>
        }
        open={!!payloadView}
        onCancel={() => setPayloadView(null)}
        footer={null}
        width={700}
      >
        {payloadView && (
          <div className="space-y-2">
            <div className="text-xs text-gray-500">
              delivery_id:{" "}
              <span className="font-mono">{payloadView.delivery_id}</span>
            </div>
            <pre className="bg-gray-50 dark:bg-gray-900 p-3 rounded-lg text-xs overflow-auto max-h-[400px]">
              {JSON.stringify(payloadView.raw_payload, null, 2)}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
};
