import { memo, useState, useMemo } from "react";
import {
  Plus,
  Settings,
  Trash2,
  Edit,
  CheckCircle,
  XCircle,
  RefreshCw,
  Globe,
  Store,
  Loader2,
  Link2,
  Unlink,
  Search,
  AlertTriangle,
  RotateCcw,
  Zap,
  Activity,
  Clock,
  CheckCheck,
  Archive,
  User,
  MapPin,
} from "../../shared/ui/icons";
import { Modal, Form, Input, Select, Switch, message, Popconfirm, Tabs, Badge, Tooltip } from "antd";
import {
  useExternalIntegration,
  type CreateIntegrationDto,
  type UpdateIntegrationDto,
  type ExternalIntegration,
} from "../../shared/api/hooks/useExternalIntegration";
import { useIntegrationSync, type SyncJob } from "../../shared/api/hooks/useIntegrationSync";
import { useMarket } from "../../shared/api/hooks/useMarket/useMarket";
import { Button, EmptyState, IconTile, TONE_SOFT, cx } from "../../shared/ui/bp";

/** Sinxron oynalaridagi bir xil bo'laklar («Okean»). */
const JOB_CHIP =
  "inline-flex h-[22px] items-center rounded-bp-pill px-2 text-xs font-semibold";
const RETRY_BTN = cx(
  "bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl transition-colors hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60",
  TONE_SOFT.blue,
);
const SOFT_BTN =
  "bp-focus flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-bp-ctl px-3.5 text-[13px] font-semibold transition-colors hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60 max-md:h-11 max-md:flex-1 max-md:basis-full";
const JOB_META = "flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-bp-text";
const MODAL_TITLE = "flex items-center gap-3 text-lg font-bold text-bp-text";

const IntegrationsPage = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSyncIssuesModalOpen, setIsSyncIssuesModalOpen] = useState(false);
  const [isSyncMonitorOpen, setIsSyncMonitorOpen] = useState(false);
  const [syncMonitorTab, setSyncMonitorTab] = useState<string>("all");
  const [editingIntegration, setEditingIntegration] =
    useState<ExternalIntegration | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSyncJobs, setSelectedSyncJobs] = useState<string[]>([]);
  const [syncPage, setSyncPage] = useState(1);
  const [oldOrdersIntegrationFilter, setOldOrdersIntegrationFilter] = useState<string | undefined>(undefined);
  const [form] = Form.useForm();

  const {
    getIntegrations,
    createIntegration,
    updateIntegration,
    deleteIntegration,
    testConnection,
  } = useExternalIntegration();

  const {
    getSyncStats,
    getFailedSyncs,
    getAllSyncs,
    getSuccessfulSyncs,
    getPendingSyncs,
    getUnsyncedCount,
    retrySync,
    bulkRetrySync,
    retryAllFailed,
    syncOldOrders,
  } = useIntegrationSync();

  const { getMarkets } = useMarket();

  // Sync statistikasi
  const { data: syncStatsData } = getSyncStats();
  const syncStats = syncStatsData?.data;
  const failedCount = syncStats?.permanently_failed || 0;

  // Failed sync joblar
  const { data: failedSyncsData, isLoading: isLoadingFailedSyncs } = getFailedSyncs(
    undefined,
    isSyncIssuesModalOpen || isSyncMonitorOpen
  );
  const failedSyncs: SyncJob[] = failedSyncsData?.data || [];

  // Barcha sync joblar (pagination bilan)
  const { data: allSyncsData, isLoading: isLoadingAllSyncs } = getAllSyncs(
    syncPage,
    20,
    syncMonitorTab === "all" ? undefined : syncMonitorTab as any,
    undefined,
    isSyncMonitorOpen
  );
  const allSyncs = allSyncsData?.data || { data: [], pagination: { total: 0, totalPages: 1 } };

  // Muvaffaqiyatli sync joblar
  const { data: successSyncsData, isLoading: isLoadingSuccessSyncs } = getSuccessfulSyncs(
    undefined,
    50,
    isSyncMonitorOpen && syncMonitorTab === "success"
  );
  const successSyncs: SyncJob[] = successSyncsData?.data || [];

  // Pending sync joblar
  const { data: pendingSyncsData, isLoading: isLoadingPendingSyncs } = getPendingSyncs(
    isSyncMonitorOpen && syncMonitorTab === "pending"
  );
  const pendingSyncs: SyncJob[] = pendingSyncsData?.data || [];

  // Sync qilinmagan eski buyurtmalar soni
  const { data: unsyncedCountData, isLoading: isLoadingUnsyncedCount } = getUnsyncedCount(
    oldOrdersIntegrationFilter,
    isSyncMonitorOpen && syncMonitorTab === "old_orders"
  );
  const unsyncedCount = unsyncedCountData?.data?.count || 0;

  const { data: integrationsData, isLoading } = getIntegrations();
  const { data: marketsData } = getMarkets(true, { limit: 0 });

  const integrations: ExternalIntegration[] =
    integrationsData?.data || [];

  // Filterlangan integratsiyalar
  const filteredIntegrations = useMemo(() => {
    if (!searchQuery.trim()) return integrations;
    const query = searchQuery.toLowerCase().trim();
    return integrations.filter(
      (integration) =>
        integration.name.toLowerCase().includes(query) ||
        integration.market?.name?.toLowerCase().includes(query) ||
        integration.slug.toLowerCase().includes(query)
    );
  }, [integrations, searchQuery]);

  // Markets data strukturasini tekshirish
  const markets = Array.isArray(marketsData?.data)
    ? marketsData.data
    : Array.isArray(marketsData?.data?.data)
      ? marketsData.data.data
      : Array.isArray(marketsData)
        ? marketsData
        : [];

  // Modal ochish
  const openModal = (integration?: ExternalIntegration) => {
    if (integration) {
      setEditingIntegration(integration);
      form.setFieldsValue({
        name: integration.name,
        slug: integration.slug,
        api_url: integration.api_url,
        // Kalit va parol serverdan kelmaydi — maydon bo'sh ochiladi,
        // bo'sh qoldirilsa eski qiymat saqlanadi.
        api_key: undefined,
        auth_type: integration.auth_type || 'api_key',
        auth_url: integration.auth_url,
        username: integration.username,
        password: undefined,
        market_id: integration.market_id,
        is_active: integration.is_active,
        // Status sync config
        sync_enabled: integration.status_sync_config?.enabled ?? false,
        sync_endpoint: integration.status_sync_config?.endpoint || '/orders/{id}/status',
        sync_method: integration.status_sync_config?.method || 'PUT',
        sync_status_field: integration.status_sync_config?.status_field || 'status',
        sync_use_auth: integration.status_sync_config?.use_auth ?? true,
        sync_include_order_id: integration.status_sync_config?.include_order_id_in_body ?? false,
        sync_order_id_field: integration.status_sync_config?.order_id_field || 'order_id',
        // Status mapping
        status_sold: integration.status_mapping?.sold || 'completed',
        status_canceled: integration.status_mapping?.canceled || 'cancelled',
        status_paid: integration.status_mapping?.paid || 'paid',
        status_rollback: integration.status_mapping?.rollback || 'returned',
        status_waiting: integration.status_mapping?.waiting || 'pending',
      });
    } else {
      setEditingIntegration(null);
      form.resetFields();
      form.setFieldsValue({
        is_active: true,
        auth_type: 'api_key',
        sync_enabled: false,
        sync_endpoint: '/orders/{id}/status',
        sync_method: 'PUT',
        sync_status_field: 'status',
        sync_use_auth: true,
        sync_include_order_id: false,
        sync_order_id_field: 'order_id',
        status_sold: 'completed',
        status_canceled: 'cancelled',
        status_paid: 'paid',
        status_rollback: 'returned',
        status_waiting: 'pending',
      });
    }
    setIsModalOpen(true);
  };

  // Modal yopish
  const closeModal = () => {
    setIsModalOpen(false);
    setEditingIntegration(null);
    form.resetFields();
  };

  // Saqlash
  const handleSave = async (values: any) => {
    try {
      // Status sync config
      const statusSyncConfig = {
        enabled: values.sync_enabled,
        endpoint: values.sync_endpoint,
        method: values.sync_method,
        status_field: values.sync_status_field,
        use_auth: values.sync_use_auth,
        include_order_id_in_body: values.sync_include_order_id,
        order_id_field: values.sync_order_id_field,
      };

      // Status mapping
      const statusMapping = {
        sold: values.status_sold,
        canceled: values.status_canceled,
        paid: values.status_paid,
        rollback: values.status_rollback,
        waiting: values.status_waiting,
      };

      if (editingIntegration) {
        // Yangilash
        const updateData: UpdateIntegrationDto = {
          name: values.name,
          api_url: values.api_url,
          api_key: values.api_key || undefined,
          auth_type: values.auth_type,
          auth_url: values.auth_url || undefined,
          username: values.username || undefined,
          password: values.password || undefined,
          market_id: values.market_id,
          is_active: values.is_active,
          status_sync_config: statusSyncConfig,
          status_mapping: statusMapping,
        };

        // Slug faqat o'zgarganda yuboriladi
        if (values.slug !== editingIntegration.slug) {
          updateData.slug = values.slug;
        }

        await updateIntegration.mutateAsync({
          id: editingIntegration.id,
          data: updateData,
        });
        message.success("Integratsiya muvaffaqiyatli yangilandi");
      } else {
        // Yaratish
        const createData: CreateIntegrationDto = {
          name: values.name,
          slug: values.slug,
          api_url: values.api_url,
          api_key: values.api_key || undefined,
          auth_type: values.auth_type || 'api_key',
          auth_url: values.auth_url || undefined,
          username: values.username || undefined,
          password: values.password || undefined,
          market_id: values.market_id,
          is_active: values.is_active ?? true,
          status_sync_config: statusSyncConfig,
          status_mapping: statusMapping,
        };
        await createIntegration.mutateAsync(createData);
        message.success("Integratsiya muvaffaqiyatli yaratildi");
      }
      closeModal();
    } catch (error: any) {
      message.error(
        error?.response?.data?.message || "Xatolik yuz berdi"
      );
    }
  };

  // O'chirish
  const handleDelete = async (id: string) => {
    try {
      await deleteIntegration.mutateAsync(id);
      message.success("Integratsiya o'chirildi");
    } catch (error: any) {
      message.error(
        error?.response?.data?.message || "O'chirishda xatolik"
      );
    }
  };

  // Ulanishni tekshirish
  const handleTestConnection = async (id: string) => {
    try {
      const result = await testConnection.mutateAsync(id);
      if (result?.data?.success) {
        message.success(
          `Ulanish muvaffaqiyatli! ${result?.data?.data_count ? `(${result.data.data_count} ta buyurtma)` : ""}`
        );
      } else {
        message.warning(result?.data?.message || "Ulanishda muammo");
      }
    } catch (error: any) {
      message.error("Ulanishni tekshirishda xatolik");
    }
  };

  // Bitta sync jobni qayta urinish
  const handleRetrySync = async (jobId: string) => {
    try {
      await retrySync.mutateAsync(jobId);
      message.success("Qayta sync qilish boshlandi");
    } catch (error: any) {
      message.error(error?.response?.data?.message || "Xatolik yuz berdi");
    }
  };

  // Tanlangan sync joblarni qayta urinish
  const handleBulkRetrySync = async () => {
    if (selectedSyncJobs.length === 0) {
      message.warning("Hech narsa tanlanmagan");
      return;
    }
    try {
      await bulkRetrySync.mutateAsync(selectedSyncJobs);
      message.success(`${selectedSyncJobs.length} ta sync job qayta queue ga qo'shildi`);
      setSelectedSyncJobs([]);
    } catch (error: any) {
      message.error(error?.response?.data?.message || "Xatolik yuz berdi");
    }
  };

  // Barcha failed sync joblarni qayta urinish
  const handleRetryAllFailed = async () => {
    try {
      const result = await retryAllFailed.mutateAsync(undefined);
      message.success(result?.message || "Barcha failed joblar qayta queue ga qo'shildi");
    } catch (error: any) {
      message.error(error?.response?.data?.message || "Xatolik yuz berdi");
    }
  };

  // Eski buyurtmalarni sync qilish
  const handleSyncOldOrders = async () => {
    try {
      const result = await syncOldOrders.mutateAsync(oldOrdersIntegrationFilter);
      message.success(
        result?.message || `${result?.data?.queued || 0} ta eski buyurtma sync queue ga qo'shildi`
      );
    } catch (error: any) {
      message.error(error?.response?.data?.message || "Xatolik yuz berdi");
    }
  };

  // Sync job tanlash
  const toggleSyncJobSelection = (jobId: string) => {
    setSelectedSyncJobs((prev) =>
      prev.includes(jobId)
        ? prev.filter((id) => id !== jobId)
        : [...prev, jobId]
    );
  };

  // Barcha sync joblarni tanlash/olib tashlash
  const toggleAllSyncJobs = () => {
    if (selectedSyncJobs.length === failedSyncs.length) {
      setSelectedSyncJobs([]);
    } else {
      setSelectedSyncJobs(failedSyncs.map((job) => job.id));
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-bp-brand" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[18px] max-md:gap-3.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile
            icon={<Settings />}
            tone="gradient"
            className="size-10! [&_svg]:size-5! max-md:size-9!"
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-lg font-bold leading-tight tracking-[-0.02em] text-bp-text max-md:text-[17px]">
              Tashqi Integratsiyalar
            </h1>
            <p className="m-0 text-[13px] text-bp-muted">
              Tashqi saytlar bilan integratsiyalarni boshqarish
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 max-md:w-full max-md:flex-col max-md:items-stretch">
          {/* Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint max-md:size-[18px]" />
            <input
              type="text"
              placeholder="Qidirish..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 w-[200px] rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-sm text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-11 max-md:w-full max-md:text-base"
            />
          </div>

          {/* Sync Monitor Button */}
          <Tooltip title="Sync monitoring - barcha sync jarayonlarini ko'rish">
            <button
              onClick={() => setIsSyncMonitorOpen(true)}
              className={cx(
                "bp-focus relative flex h-10 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl px-3.5 font-semibold transition-colors hover:brightness-95 max-md:h-12",
                failedCount > 0
                  ? "bg-bp-warn-soft text-bp-warn"
                  : "bg-bp-ok-soft text-bp-ok",
              )}
            >
              <Activity className="size-[17px] max-md:size-[18px]" />
              <span>Sync Monitor</span>
              {failedCount > 0 && (
                <Badge
                  count={failedCount}
                  size="small"
                  className="absolute -top-1 -right-1"
                />
              )}
            </button>
          </Tooltip>

          <Button
            variant="primary"
            onClick={() => openModal()}
            className="max-md:h-12 max-md:text-[15px] max-md:[&_svg]:size-[18px]"
          >
            <Plus />
            Yangi integratsiya
          </Button>
        </div>
      </div>

      {/* Integrations List */}
      {filteredIntegrations.length === 0 ? (
        <EmptyState
          icon={<Unlink />}
          title={searchQuery ? "Integratsiya topilmadi" : "Integratsiyalar yo'q"}
          description={
            searchQuery
              ? `"${searchQuery}" bo'yicha hech narsa topilmadi`
              : "Hozircha integratsiyalar yo'q. Yangi qo'shish uchun tugmani bosing."
          }
        />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3.5 max-md:grid-cols-1 max-md:gap-3">
          {filteredIntegrations.map((integration) => (
            <div
              key={integration.id}
              className={cx(
                "flex flex-col overflow-hidden rounded-bp-card border bg-bp-card shadow-bp-card transition-shadow hover:shadow-bp-hover",
                integration.is_active
                  ? "border-bp-border"
                  : "border-bp-danger-line opacity-80",
              )}
            >
              {/* Card Header */}
              <div
                className={cx(
                  "px-3.5 py-3 text-white",
                  integration.is_active
                    ? "bg-gradient-to-r from-green-500 to-emerald-500"
                    : "bg-gradient-to-r from-gray-400 to-gray-500",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Globe className="size-[18px] shrink-0" />
                    <h3 className="m-0 truncate text-base font-bold text-white">
                      {integration.name}
                    </h3>
                  </div>
                  <span
                    className={cx(
                      "flex h-6 shrink-0 items-center gap-1 rounded-bp-pill px-2 text-xs font-semibold [&_svg]:size-[13px]",
                      integration.is_active
                        ? "bg-white/20 text-white"
                        : "bg-white/20 text-white",
                    )}
                  >
                    {integration.is_active ? (
                      <>
                        <CheckCircle />
                        Faol
                      </>
                    ) : (
                      <>
                        <XCircle />
                        Nofaol
                      </>
                    )}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                {/* Market */}
                <div className="flex items-center gap-2 text-[13px]">
                  <Store className="size-[15px] shrink-0 text-bp-faint" />
                  <span className="text-bp-text">
                    {integration.market?.name || "Market tanlanmagan"}
                  </span>
                </div>

                {/* API URL */}
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <Link2 className="size-[15px] shrink-0 text-bp-faint" />
                  <span className="truncate text-bp-muted">
                    {integration.api_url}
                  </span>
                </div>

                {/* Stats */}
                <div className="flex items-center justify-between gap-2 border-t border-bp-border pt-2.5 text-xs text-bp-muted">
                  <span className="whitespace-nowrap">
                    Jami sinxronlangan:{" "}
                    <span className="bp-num font-bold text-bp-text">
                      {integration.total_synced_orders}
                    </span>{" "}
                    ta
                  </span>
                  <span className="min-w-0 truncate text-bp-faint">
                    /{integration.slug}
                  </span>
                </div>
              </div>

              {/* Card Actions */}
              <div className="flex items-center gap-2 border-t border-bp-border bg-bp-strip px-3.5 py-2.5">
                <button
                  onClick={() => handleTestConnection(integration.id)}
                  disabled={testConnection.isPending}
                  className={cx(
                    "bp-focus flex h-[34px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-bp-ctl text-[13px] font-semibold transition-colors hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60 max-md:h-11 [&_svg]:size-[15px]",
                    TONE_SOFT.blue,
                  )}
                >
                  {testConnection.isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <RefreshCw />
                  )}
                  Test
                </button>

                <button
                  onClick={() => openModal(integration)}
                  className="bp-focus flex h-[34px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-bp-ctl bg-bp-warn-soft text-[13px] font-semibold text-bp-warn transition-colors hover:brightness-95 max-md:h-11 [&_svg]:size-[15px]"
                >
                  <Edit />
                  Tahrirlash
                </button>

                <Popconfirm
                  title="O'chirishni tasdiqlang"
                  description="Bu integratsiyani o'chirishni xohlaysizmi?"
                  onConfirm={() => handleDelete(integration.id)}
                  okText="Ha"
                  cancelText="Yo'q"
                  okButtonProps={{ danger: true }}
                >
                  <button className="bp-focus flex size-[34px] shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-bad-soft text-bp-bad transition-colors hover:brightness-95 max-md:size-11">
                    <Trash2 className="size-[15px]" />
                  </button>
                </Popconfirm>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Integration Modal */}
      <Modal
        title={
          <div className={MODAL_TITLE}>
            {editingIntegration ? (
              <IconTile icon={<Edit />} tone="amber" />
            ) : (
              <IconTile icon={<Plus />} tone="blue" />
            )}
            <span>
              {editingIntegration
                ? "Integratsiyani tahrirlash"
                : "Yangi integratsiya"}
            </span>
          </div>
        }
        open={isModalOpen}
        onCancel={closeModal}
        footer={null}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
          className="mt-4"
        >
          <Tabs
            defaultActiveKey="1"
            items={[
              {
                key: "1",
                label: "Asosiy",
                children: (
                  <>
                    <Form.Item
                      name="name"
                      label="Integratsiya nomi"
                      rules={[{ required: true, message: "Nom kiritilishi shart" }]}
                    >
                      <Input placeholder="Masalan: Adosh" size="large" />
                    </Form.Item>

                    <Form.Item
                      name="slug"
                      label="Slug (URL uchun)"
                      rules={[
                        { required: true, message: "Slug kiritilishi shart" },
                        {
                          pattern: /^[a-z0-9-]+$/,
                          message: "Faqat kichik harflar, raqamlar va tire (-)",
                        },
                      ]}
                    >
                      <Input
                        placeholder="Masalan: adosh"
                        size="large"
                        disabled={!!editingIntegration}
                      />
                    </Form.Item>

                    <Form.Item
                      name="api_url"
                      label="API URL"
                      rules={[
                        { required: true, message: "API URL kiritilishi shart" },
                        { type: "url", message: "To'g'ri URL kiriting" },
                      ]}
                    >
                      <Input placeholder="https://api.example.com/orders" size="large" />
                    </Form.Item>

                    <Form.Item
                      name="api_key"
                      label="API kaliti (ixtiyoriy)"
                      extra={
                        editingIntegration?.api_key_set
                          ? "Kalit saqlangan. O'zgartirmaslik uchun bo'sh qoldiring."
                          : undefined
                      }
                    >
                      <Input.Password
                        placeholder={
                          editingIntegration?.api_key_set
                            ? "•••••••• (saqlangan)"
                            : "API token yoki kalit"
                        }
                        size="large"
                        autoComplete="new-password"
                      />
                    </Form.Item>

                    <Form.Item name="auth_type" label="Autentifikatsiya turi">
                      <Select
                        size="large"
                        options={[
                          { value: "api_key", label: "API Kalit (oddiy)" },
                          { value: "login", label: "Login (username/password)" },
                        ]}
                      />
                    </Form.Item>

                    <Form.Item
                      noStyle
                      shouldUpdate={(prev, curr) => prev.auth_type !== curr.auth_type}
                    >
                      {({ getFieldValue }) =>
                        getFieldValue("auth_type") === "login" ? (
                          <>
                            <Form.Item
                              name="auth_url"
                              label="Login URL"
                              rules={[{ required: true, message: "Login URL kiritilishi shart" }]}
                            >
                              <Input placeholder="https://api.example.com/auth/token" size="large" />
                            </Form.Item>
                            <Form.Item
                              name="username"
                              label="Username"
                              rules={[{ required: true, message: "Username kiritilishi shart" }]}
                            >
                              <Input placeholder="Login username" size="large" />
                            </Form.Item>
                            <Form.Item
                              name="password"
                              label="Password"
                              extra={
                                editingIntegration?.password_set
                                  ? "Parol saqlangan. O'zgartirmaslik uchun bo'sh qoldiring."
                                  : undefined
                              }
                              rules={[
                                {
                                  // Saqlangan parol bo'lsa, qayta kiritish shart emas.
                                  required: !editingIntegration?.password_set,
                                  message: "Password kiritilishi shart",
                                },
                              ]}
                            >
                              <Input.Password
                                placeholder={
                                  editingIntegration?.password_set
                                    ? "•••••••• (saqlangan)"
                                    : "Login password"
                                }
                                size="large"
                                autoComplete="new-password"
                              />
                            </Form.Item>
                          </>
                        ) : null
                      }
                    </Form.Item>

                    <Form.Item
                      name="market_id"
                      label="Biriktirilgan market"
                      rules={[{ required: true, message: "Market tanlanishi shart" }]}
                    >
                      <Select
                        placeholder="Market tanlang"
                        size="large"
                        showSearch
                        optionFilterProp="children"
                        options={(Array.isArray(markets) ? markets : []).map((market: any) => ({
                          value: market.id,
                          label: market.name,
                        }))}
                      />
                    </Form.Item>

                    <Form.Item name="is_active" label="Holati" valuePropName="checked">
                      <Switch checkedChildren="Faol" unCheckedChildren="Nofaol" />
                    </Form.Item>
                  </>
                ),
              },
              {
                key: "2",
                label: (
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-4 h-4" />
                    Status Sync
                  </span>
                ),
                children: (
                  <>
                    <div className="mb-4 rounded-bp-in bg-bp-info-soft px-3.5 py-3">
                      <p className="m-0 text-[13px] leading-normal text-bp-info">
                        Status sinxronlash yoqilganda, buyurtma holati o'zgarganda (sotildi, bekor, qaytarildi)
                        tashqi tizimga avtomatik xabar yuboriladi.
                      </p>
                    </div>

                    <Form.Item name="sync_enabled" label="Status sinxronlash" valuePropName="checked">
                      <Switch checkedChildren="Yoqilgan" unCheckedChildren="O'chirilgan" />
                    </Form.Item>

                    <Form.Item
                      noStyle
                      shouldUpdate={(prev, curr) => prev.sync_enabled !== curr.sync_enabled}
                    >
                      {({ getFieldValue }) =>
                        getFieldValue("sync_enabled") ? (
                          <>
                            <Form.Item
                              name="sync_endpoint"
                              label="API Endpoint"
                              tooltip="{id} o'rniga buyurtma ID si qo'yiladi"
                            >
                              <Input placeholder="/orders/{id}/status" size="large" />
                            </Form.Item>

                            <div className="grid grid-cols-2 gap-4">
                              <Form.Item name="sync_method" label="HTTP Method">
                                <Select
                                  size="large"
                                  options={[
                                    { value: "PUT", label: "PUT" },
                                    { value: "PATCH", label: "PATCH" },
                                    { value: "POST", label: "POST" },
                                  ]}
                                />
                              </Form.Item>

                              <Form.Item name="sync_status_field" label="Status Field">
                                <Input placeholder="status" size="large" />
                              </Form.Item>
                            </div>

                            <Form.Item name="sync_use_auth" label="Authorization ishlatish" valuePropName="checked">
                              <Switch checkedChildren="Ha" unCheckedChildren="Yo'q" />
                            </Form.Item>

                            <Form.Item
                              name="sync_include_order_id"
                              label="Order ID ni body ga qo'shish"
                              valuePropName="checked"
                              tooltip="Tashqi API order_id ni body ichida kutsa yoqing"
                            >
                              <Switch checkedChildren="Ha" unCheckedChildren="Yo'q" />
                            </Form.Item>

                            <Form.Item
                              noStyle
                              shouldUpdate={(prev, curr) => prev.sync_include_order_id !== curr.sync_include_order_id}
                            >
                              {({ getFieldValue }) =>
                                getFieldValue("sync_include_order_id") ? (
                                  <Form.Item
                                    name="sync_order_id_field"
                                    label="Order ID field nomi"
                                    tooltip="Tashqi API kutadigan order ID field nomi"
                                  >
                                    <Input placeholder="order_id" size="large" />
                                  </Form.Item>
                                ) : null
                              }
                            </Form.Item>

                            <div className="mt-4 border-t border-bp-border pt-4">
                              <h4 className="m-0 mb-0.5 text-sm font-bold text-bp-text">
                                Status Mapping
                              </h4>
                              <p className="m-0 mb-3 text-xs text-bp-muted">
                                Bizning tizim statuslarini tashqi tizim statuslariga moslashtiring
                              </p>

                              <div className="grid grid-cols-2 gap-4">
                                <Form.Item name="status_sold" label="Sotildi →">
                                  <Input placeholder="completed" size="large" />
                                </Form.Item>
                                <Form.Item name="status_canceled" label="Bekor qilindi →">
                                  <Input placeholder="cancelled" size="large" />
                                </Form.Item>
                                <Form.Item name="status_paid" label="To'landi →">
                                  <Input placeholder="paid" size="large" />
                                </Form.Item>
                                <Form.Item name="status_rollback" label="Qaytarildi →">
                                  <Input placeholder="returned" size="large" />
                                </Form.Item>
                                <Form.Item name="status_waiting" label="Kutilmoqda →">
                                  <Input placeholder="pending" size="large" />
                                </Form.Item>
                              </div>
                            </div>
                          </>
                        ) : null
                      }
                    </Form.Item>
                  </>
                ),
              },
            ]}
          />

          {/* Telefonda: asosiy amal tepada, to'liq kenglikda (pastki varaqa) */}
          <div className="mt-4 flex justify-end gap-2.5 border-t border-bp-border pt-4 max-md:flex-col-reverse max-md:gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={closeModal}
              className="max-md:h-12 max-md:w-full max-md:text-[15px]"
            >
              Bekor qilish
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={createIntegration.isPending || updateIntegration.isPending}
              className="max-md:h-12 max-md:w-full max-md:text-[15px]"
            >
              {(createIntegration.isPending || updateIntegration.isPending) && (
                <Loader2 className="animate-spin" />
              )}
              {editingIntegration ? "Saqlash" : "Yaratish"}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Sync Issues Modal */}
      <Modal
        title={
          <div className={MODAL_TITLE}>
            <IconTile icon={<AlertTriangle />} tone="amber" />
            <span>Sinxronlash muammolari</span>
          </div>
        }
        open={isSyncIssuesModalOpen}
        onCancel={() => {
          setIsSyncIssuesModalOpen(false);
          setSelectedSyncJobs([]);
        }}
        footer={null}
        width={700}
      >
        {isLoadingFailedSyncs ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="size-8 animate-spin text-bp-brand" />
          </div>
        ) : failedSyncs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8">
            <span className="flex size-16 items-center justify-center rounded-full bg-bp-ok-soft text-bp-ok">
              <CheckCircle className="size-7" />
            </span>
            <p className="m-0 text-bp-muted">Hech qanday sync muammosi yo'q</p>
          </div>
        ) : (
          <>
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedSyncJobs.length === failedSyncs.length}
                  onChange={toggleAllSyncJobs}
                  className="size-5 cursor-pointer rounded-md accent-bp-primary"
                />
                <span className="text-[13px] text-bp-muted">
                  Barchasini tanlash ({failedSyncs.length})
                </span>
              </label>

              <div className="flex flex-wrap gap-2 max-md:w-full">
                {selectedSyncJobs.length > 0 && (
                  <button
                    onClick={handleBulkRetrySync}
                    disabled={bulkRetrySync.isPending}
                    className={cx(SOFT_BTN, TONE_SOFT.blue)}
                  >
                    {bulkRetrySync.isPending ? (
                      <Loader2 className="size-[15px] animate-spin" />
                    ) : (
                      <RotateCcw className="size-[15px]" />
                    )}
                    Tanlanganlarni qayta sync ({selectedSyncJobs.length})
                  </button>
                )}

                <button
                  onClick={handleRetryAllFailed}
                  disabled={retryAllFailed.isPending}
                  className={cx(SOFT_BTN, "bg-bp-warn-soft text-bp-warn")}
                >
                  {retryAllFailed.isPending ? (
                    <Loader2 className="size-[15px] animate-spin" />
                  ) : (
                    <RefreshCw className="size-[15px]" />
                  )}
                  Barchasini qayta sync
                </button>
              </div>
            </div>

            <div className="flex max-h-[400px] flex-col gap-2.5 overflow-y-auto">
              {failedSyncs.map((job) => (
                <div
                  key={job.id}
                  className={cx(
                    "rounded-bp-in border p-3",
                    selectedSyncJobs.includes(job.id)
                      ? "border-bp-focus bg-bp-brand-soft"
                      : "border-bp-border bg-bp-card-2",
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedSyncJobs.includes(job.id)}
                      onChange={() => toggleSyncJobSelection(job.id)}
                      className="mt-0.5 size-5 shrink-0 cursor-pointer rounded-md accent-bp-primary"
                    />

                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-bp-text">
                          #{job.external_order_id}
                        </span>
                        <span className={cx(JOB_CHIP, TONE_SOFT.violet)}>
                          {job.action}
                        </span>
                      </div>

                      {(job.order?.customer ||
                        job.order?.region ||
                        job.order?.district ||
                        job.order?.market) && (
                        <div className={JOB_META}>
                          {job.order?.customer && (
                            <span className="inline-flex items-center gap-1">
                              <User className="size-3" />
                              {job.order.customer.name}
                              {job.order.customer.phone_number
                                ? ` · ${job.order.customer.phone_number}`
                                : ""}
                            </span>
                          )}
                          {(job.order?.region || job.order?.district) && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3" />
                              {[job.order?.region?.name, job.order?.district?.name]
                                .filter(Boolean)
                                .join(", ")}
                            </span>
                          )}
                          {job.order?.market && (
                            <span className="inline-flex items-center gap-1">
                              <Store className="size-3" />
                              {job.order.market.name}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-bp-muted">
                        <span>{job.integration?.name}</span>
                        <span>•</span>
                        <span>
                          {job.old_status} → {job.new_status}
                        </span>
                        <span>•</span>
                        <span>{job.attempts}/{job.max_attempts} urinish</span>
                      </div>

                      {job.last_error && (
                        <p className="m-0 truncate rounded-bp-seg bg-bp-bad-soft px-2.5 py-2 font-mono text-xs text-bp-bad">
                          {job.last_error}
                        </p>
                      )}
                    </div>

                    <button
                      onClick={() => handleRetrySync(job.id)}
                      disabled={retrySync.isPending}
                      className={RETRY_BTN}
                    >
                      {retrySync.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <RotateCcw className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Modal>

      {/* Sync Monitor Modal */}
      <Modal
        title={
          <div className={MODAL_TITLE}>
            <IconTile icon={<Activity />} tone="blue" />
            <span>Sync Monitor</span>
          </div>
        }
        open={isSyncMonitorOpen}
        onCancel={() => {
          setIsSyncMonitorOpen(false);
          setSyncMonitorTab("all");
          setSyncPage(1);
        }}
        footer={null}
        width={900}
      >
        {/* Statistics Cards */}
        <div className="mb-4 grid grid-cols-4 gap-2.5 max-md:grid-cols-2">
          <div className={cx("flex flex-col gap-1.5 rounded-bp-in p-3", TONE_SOFT.blue)}>
            <div className="flex items-center gap-1.5">
              <Clock className="size-3.5" />
              <span className="text-xs">Kutilmoqda</span>
            </div>
            <p className="bp-num m-0 text-xl font-bold">
              {syncStats?.pending || 0}
            </p>
          </div>
          <div className={cx("flex flex-col gap-1.5 rounded-bp-in p-3", TONE_SOFT.amber)}>
            <div className="flex items-center gap-1.5">
              <Loader2 className="size-3.5" />
              <span className="text-xs">Jarayonda</span>
            </div>
            <p className="bp-num m-0 text-xl font-bold">
              {syncStats?.processing || 0}
            </p>
          </div>
          <div className={cx("flex flex-col gap-1.5 rounded-bp-in p-3", TONE_SOFT.green)}>
            <div className="flex items-center gap-1.5">
              <CheckCheck className="size-3.5" />
              <span className="text-xs">Muvaffaqiyatli</span>
            </div>
            <p className="bp-num m-0 text-xl font-bold">
              {syncStats?.success || 0}
            </p>
          </div>
          <div className={cx("flex flex-col gap-1.5 rounded-bp-in p-3", TONE_SOFT.red)}>
            <div className="flex items-center gap-1.5">
              <XCircle className="size-3.5" />
              <span className="text-xs">Muvaffaqiyatsiz</span>
            </div>
            <p className="bp-num m-0 text-xl font-bold">
              {syncStats?.permanently_failed || 0}
            </p>
          </div>
        </div>

        {/* Tabs */}
        <Tabs
          activeKey={syncMonitorTab}
          onChange={(key) => {
            setSyncMonitorTab(key);
            setSyncPage(1);
          }}
          items={[
            {
              key: "all",
              label: (
                <span className="flex items-center gap-1.5">
                  <Activity className="size-[15px]" />
                  Barchasi
                </span>
              ),
              children: (
                <div className="flex max-h-[400px] flex-col gap-2 overflow-y-auto">
                  {isLoadingAllSyncs ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="size-6 animate-spin text-bp-brand" />
                    </div>
                  ) : allSyncs.data?.length === 0 ? (
                    <div className="py-8 text-center text-bp-muted">
                      Sync joblar topilmadi
                    </div>
                  ) : (
                    allSyncs.data?.map((job: SyncJob) => (
                      <SyncJobItem key={job.id} job={job} onRetry={handleRetrySync} />
                    ))
                  )}
                </div>
              ),
            },
            {
              key: "success",
              label: (
                <span className="flex items-center gap-1.5">
                  <CheckCircle className="size-[15px]" />
                  Muvaffaqiyatli
                </span>
              ),
              children: (
                <div className="flex max-h-[400px] flex-col gap-2 overflow-y-auto">
                  {isLoadingSuccessSyncs ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="size-6 animate-spin text-bp-brand" />
                    </div>
                  ) : successSyncs.length === 0 ? (
                    <div className="py-8 text-center text-bp-muted">
                      Muvaffaqiyatli sync joblar topilmadi
                    </div>
                  ) : (
                    successSyncs.map((job) => (
                      <SyncJobItem key={job.id} job={job} onRetry={handleRetrySync} />
                    ))
                  )}
                </div>
              ),
            },
            {
              key: "failed",
              label: (
                <span className="flex items-center gap-1.5">
                  <XCircle className="size-[15px]" />
                  Muvaffaqiyatsiz
                  {failedCount > 0 && (
                    <Badge count={failedCount} size="small" />
                  )}
                </span>
              ),
              children: (
                <div className="flex max-h-[400px] flex-col gap-2 overflow-y-auto">
                  {isLoadingFailedSyncs ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="size-6 animate-spin text-bp-brand" />
                    </div>
                  ) : failedSyncs.length === 0 ? (
                    <div className="flex flex-col items-center gap-2.5 py-8">
                      <span className="flex size-14 items-center justify-center rounded-full bg-bp-ok-soft text-bp-ok">
                        <CheckCircle className="size-6" />
                      </span>
                      <p className="m-0 text-bp-muted">Muvaffaqiyatsiz sync joblar yo'q</p>
                    </div>
                  ) : (
                    <>
                      <div className="mb-1 flex justify-end">
                        <button
                          onClick={handleRetryAllFailed}
                          disabled={retryAllFailed.isPending}
                          className={cx(SOFT_BTN, "bg-bp-warn-soft text-bp-warn")}
                        >
                          {retryAllFailed.isPending ? (
                            <Loader2 className="size-[15px] animate-spin" />
                          ) : (
                            <RefreshCw className="size-[15px]" />
                          )}
                          Barchasini qayta sync
                        </button>
                      </div>
                      {failedSyncs.map((job) => (
                        <SyncJobItem key={job.id} job={job} onRetry={handleRetrySync} showError />
                      ))}
                    </>
                  )}
                </div>
              ),
            },
            {
              key: "pending",
              label: (
                <span className="flex items-center gap-1.5">
                  <Clock className="size-[15px]" />
                  Kutilmoqda
                </span>
              ),
              children: (
                <div className="flex max-h-[400px] flex-col gap-2 overflow-y-auto">
                  {isLoadingPendingSyncs ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="size-6 animate-spin text-bp-brand" />
                    </div>
                  ) : pendingSyncs.length === 0 ? (
                    <div className="py-8 text-center text-bp-muted">
                      Kutilayotgan sync joblar yo'q
                    </div>
                  ) : (
                    pendingSyncs.map((job) => (
                      <SyncJobItem key={job.id} job={job} onRetry={handleRetrySync} />
                    ))
                  )}
                </div>
              ),
            },
            {
              key: "old_orders",
              label: (
                <span className="flex items-center gap-1.5">
                  <Archive className="size-[15px]" />
                  Eski buyurtmalar
                  {unsyncedCount > 0 && (
                    <Badge count={unsyncedCount} size="small" />
                  )}
                </span>
              ),
              children: (
                <div className="space-y-4">
                  <div className="rounded-bp-in bg-bp-warn-soft px-4 py-3.5">
                    <div className="flex items-start gap-3">
                      <Archive className="mt-0.5 size-[18px] shrink-0 text-bp-warn" />
                      <div className="flex min-w-0 flex-col gap-1">
                        <h4 className="m-0 text-sm font-bold text-bp-warn">
                          Eski buyurtmalarni sinxronlash
                        </h4>
                        <p className="m-0 text-[13px] leading-normal text-bp-text">
                          Allaqachon sotilgan yoki bekor qilingan, lekin tashqi saytga hali sync qilinmagan
                          buyurtmalarni topib, ularning holatini tashqi saytga yuborish.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Integration filter */}
                  <div className="flex items-center gap-3">
                    <Select
                      placeholder="Barcha integratsiyalar"
                      allowClear
                      size="large"
                      className="flex-1"
                      value={oldOrdersIntegrationFilter}
                      onChange={(value) => setOldOrdersIntegrationFilter(value)}
                      options={integrations.map((i) => ({
                        value: i.id,
                        label: i.name,
                      }))}
                    />
                  </div>

                  {/* Count va action */}
                  <div className="rounded-bp-in border border-bp-border bg-bp-card-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="m-0 text-[13px] text-bp-muted">
                          Sync qilinmagan buyurtmalar
                        </p>
                        {isLoadingUnsyncedCount ? (
                          <Loader2 className="mt-1 size-5 animate-spin text-bp-brand" />
                        ) : (
                          <p className="bp-num m-0 text-2xl font-bold tracking-[-0.02em] text-bp-text">
                            {unsyncedCount} <span className="text-[13px] font-medium tracking-normal text-bp-muted">ta</span>
                          </p>
                        )}
                      </div>

                      <Popconfirm
                        title="Eski buyurtmalarni sync qilish"
                        description={`${unsyncedCount} ta buyurtma sync queue ga qo'shiladi. Davom etsinmi?`}
                        onConfirm={handleSyncOldOrders}
                        okText="Ha, boshlash"
                        cancelText="Bekor qilish"
                        okButtonProps={{
                          loading: syncOldOrders.isPending,
                        }}
                      >
                        <Button
                          variant="primary"
                          disabled={unsyncedCount === 0 || syncOldOrders.isPending}
                          className="max-md:h-12 max-md:w-full max-md:text-[15px]"
                        >
                          {syncOldOrders.isPending ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <RefreshCw />
                          )}
                          Sync boshlash
                        </Button>
                      </Popconfirm>
                    </div>
                  </div>

                  <div className="rounded-bp-in bg-bp-info-soft px-3.5 py-3">
                    <p className="m-0 text-xs leading-normal text-bp-info">
                      Sync boshlangandan so'ng, buyurtmalar "Kutilmoqda" tabiga qo'shiladi va
                      navbat bilan tashqi saytga yuboriladi. Jarayonni "Kutilmoqda" va "Barchasi" tablarida kuzatishingiz mumkin.
                    </p>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </Modal>
    </div>
  );
};

// Sync Job Item Component
const SyncJobItem = ({
  job,
  onRetry,
  showError = false,
}: {
  job: SyncJob;
  onRetry: (id: string) => void;
  showError?: boolean;
}) => {
  const statusColors: Record<string, string> = {
    pending: TONE_SOFT.blue,
    processing: "bg-bp-warn-soft text-bp-warn",
    success: "bg-bp-ok-soft text-bp-ok",
    failed: "bg-bp-bad-soft text-bp-bad",
    superseded: "bg-bp-sub text-bp-muted",
  };

  const actionLabels: Record<string, string> = {
    sold: "Sotildi",
    canceled: "Bekor",
    paid: "To'landi",
    rollback: "Qaytarildi",
    waiting: "Kutilmoqda",
  };

  return (
    <div className="rounded-bp-in border border-bp-border bg-bp-card-2 p-3">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-bold text-bp-text">
              #{job.external_order_id}
            </span>
            {job.order?.order_number ? (
              <span className="text-xs text-bp-faint">
                (№{job.order.order_number})
              </span>
            ) : null}
            <span className={cx(JOB_CHIP, statusColors[job.status])}>
              {job.status === "success"
                ? "✓"
                : job.status === "superseded"
                  ? "eskirgan"
                  : job.status}
            </span>
            <span className={cx(JOB_CHIP, TONE_SOFT.violet)}>
              {actionLabels[job.action] || job.action}
            </span>
          </div>

          {/* Mijoz / viloyat / market — qaysi buyurtma kimniki ekanini ko'rsatadi */}
          {(job.order?.customer ||
            job.order?.region ||
            job.order?.district ||
            job.order?.market) && (
            <div className={JOB_META}>
              {job.order?.customer && (
                <span className="inline-flex items-center gap-1">
                  <User className="size-3" />
                  {job.order.customer.name}
                  {job.order.customer.phone_number
                    ? ` · ${job.order.customer.phone_number}`
                    : ""}
                </span>
              )}
              {(job.order?.region || job.order?.district) && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3" />
                  {[job.order?.region?.name, job.order?.district?.name]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              )}
              {job.order?.market && (
                <span className="inline-flex items-center gap-1">
                  <Store className="size-3" />
                  {job.order.market.name}
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-bp-muted">
            <span>{job.integration?.name}</span>
            <span>•</span>
            <span>→ {job.external_status}</span>
            {job.synced_at && (
              <>
                <span>•</span>
                <span>{new Date(Number(job.synced_at)).toLocaleString("uz-UZ")}</span>
              </>
            )}
            {job.status === "failed" && (
              <>
                <span>•</span>
                <span className="text-bp-bad">{job.attempts}/{job.max_attempts} urinish</span>
              </>
            )}
          </div>

          {showError && job.last_error && (
            <p className="m-0 line-clamp-2 rounded-bp-seg bg-bp-bad-soft px-2.5 py-2 font-mono text-xs leading-normal text-bp-bad">
              {job.last_error}
            </p>
          )}
        </div>

        {job.status === "failed" && (
          <button
            onClick={() => onRetry(job.id)}
            className={RETRY_BTN}
          >
            <RotateCcw className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
};

export default memo(IntegrationsPage);
