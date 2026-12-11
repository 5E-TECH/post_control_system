import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Divider,
  Dropdown,
  Form,
  Input,
  Modal,
  Select,
  Spin,
  Switch,
  Table,
  Tooltip,
  message,
} from "antd";
import {
  Globe2,
  KeyRound,
  MapPin,
  PlugZap,
  RefreshCcwDot,
  ShieldCheck,
  Truck,
  Webhook,
} from "../../../../shared/ui/icons";
import { Pill } from "../../../../shared/ui/bp";
import { dataCell } from "../carrier/carrierLib";
import {
  useElchiConfig,
  type ElchiDistrictMapRow,
  type ElchiRegionGateRow,
  type UpdateElchiConfigDto,
} from "../../../../shared/api/hooks/useElchiConfig";
import { useCourier } from "../../../../shared/api/hooks/useCourier";
import { ElchiSoatoCheckCard } from "./ElchiSoatoCheckCard";
import {
  checkMapping,
  groupRemoteDistricts,
  type OurDistrictRef,
} from "./elchiMappingCheck";

interface CourierOption {
  id: string;
  name?: string;
  phone_number?: string;
  external_provider?: string | null;
}

const unwrapList = (raw: unknown): CourierOption[] => {
  const candidates = [
    (raw as { data?: { data?: unknown } })?.data?.data,
    (raw as { data?: unknown })?.data,
    raw,
  ];
  for (const c of candidates) if (Array.isArray(c)) return c as CourierOption[];
  return [];
};

/**
 * Elchi sozlamalari — ulanish, virtual kuryer va PILOT DARVOZASI.
 *
 * Uch blok ataylab bitta ekranda: ular birgalikda "Elchi'ga buyurtma ketadimi"
 * degan savolga javob beradi. Alohida ekranlarga bo'linsa, operator qaysi
 * bo'lagi yetishmayotganini topolmaydi.
 */
export const ElchiSettingsTab = () => {
  const {
    config: configQuery,
    districts: districtsQuery,
    updateConfig,
    testConnection,
    bindCourier,
    syncDistricts,
    setDistrictGate,
    regions: regionsQuery,
    setRegionGate,
    setDistrictMapping,
    clearDistrictMapping,
    provisionMarket,
    remoteDistricts,
  } = useElchiConfig();

  /**
   * QO'LDA MOSLASH OYNASI.
   *
   * ⚠️ NEGA KERAK. Avtomatik moslash SOATO bo'yicha ishlaydi. Elchi tomonda
   * haqiqiy SOATO bo'lmasa (o'rinbosar kod yozilgan bo'lsa) moslash
   * topilmaydi va o'sha tumandagi buyurtmalar JO'NATILMAYDI. Backend
   * endpointi bor edi, lekin UI yo'q edi — ya'ni operator bu holatni
   * tuzata olmasdi va har safar dasturchi kerak bo'lardi.
   */
  const [mapRow, setMapRow] = useState<
    | (OurDistrictRef & {
        district_id: string;
        /** Hozirgi QO'LDA moslama bor — «olib tashlash» ko'rinadi. */
        manual: boolean;
      })
    | null
  >(null);
  const [mapChoice, setMapChoice] = useState<string | undefined>();

  /**
   * Elchi tumanlari VILOYAT bo'yicha guruhlangan: moslanayotgan tuman
   * viloyati birinchi (staging'da «Baxt shahri» aralash ro'yxatdan boshqa
   * tumanga moslangan edi).
   */
  const remoteGroups = useMemo(
    () => groupRemoteDistricts(mapRow, remoteDistricts.data ?? []),
    [mapRow, remoteDistricts.data],
  );
  const chosenRemote = (remoteDistricts.data ?? []).find(
    (d) => d.id === mapChoice,
  );
  const mapCheck =
    mapRow && chosenRemote ? checkMapping(mapRow, chosenRemote) : null;

  const { getCourier } = useCourier();
  const { data: couriersData } = getCourier(true);

  const [form] = Form.useForm<UpdateElchiConfigDto>();
  const [bindOpen, setBindOpen] = useState(false);
  const [selectedCourierId, setSelectedCourierId] = useState<string | null>(
    null,
  );
  const [districtSearch, setDistrictSearch] = useState("");

  const config = configQuery.data;

  useEffect(() => {
    if (!config) return;
    form.setFieldsValue({
      is_active: config.is_active,
      webhook_enabled: config.webhook_enabled,
      reconcile_enabled: config.reconcile_enabled,
      api_base_url: config.api_base_url ?? undefined,
      elchi_market_id: config.elchi_market_id ?? undefined,
    });
  }, [config, form]);

  const allCouriers = unwrapList(couriersData);
  /**
   * Faqat bo'sh yoki allaqachon Elchi'ga tegishli kuryerlar.
   * LDG vakilini tanlash mumkin emas — bitta odam ikki provayderni
   * ifodalasa, pochta qayerga ketgani noaniq bo'lardi.
   */
  const availableCouriers = allCouriers.filter(
    (c) => !c.external_provider || c.external_provider === "elchi",
  );
  const linkedCourier = config?.elchi_courier_user_id
    ? (allCouriers.find((c) => c.id === config.elchi_courier_user_id) ?? null)
    : null;

  /**
   * `?? []` har renderda YANGI massiv yasaydi — pastdagi `useMemo` shu bois
   * hech qachon keshlanmaydi. Barqaror havola uchun o'zi ham memo qilinadi.
   */
  const districts = useMemo(
    () => districtsQuery.data ?? [],
    [districtsQuery.data],
  );
  const enabledCount = districts.filter((d) => d.is_enabled).length;
  const unmappedCount = districts.filter((d) => !d.elchi_district_id).length;

  const filteredDistricts = useMemo(() => {
    const q = districtSearch.trim().toLowerCase();
    if (!q) return districts;
    return districts.filter(
      (d) =>
        (d.district?.name ?? "").toLowerCase().includes(q) ||
        (d.sato_code ?? "").includes(q),
    );
  }, [districts, districtSearch]);

  const onFinish = async (values: UpdateElchiConfigDto) => {
    /**
     * Bo'sh maxfiy maydonlar YUBORILMAYDI. Bo'sh string yuborilsa backend uni
     * "tozalash" deb tushunib, ishlab turgan kalitni o'chirib yuborardi —
     * integratsiya jimgina yiqilardi.
     */
    const cleaned: UpdateElchiConfigDto = { ...values };
    if (!cleaned.api_key) delete cleaned.api_key;
    if (!cleaned.webhook_secret) delete cleaned.webhook_secret;
    if (!cleaned.webhook_secret_previous)
      delete cleaned.webhook_secret_previous;

    try {
      await updateConfig.mutateAsync(cleaned);
      message.success("Elchi sozlamalari saqlandi");
      form.resetFields([
        "api_key",
        "webhook_secret",
        "webhook_secret_previous",
      ]);
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(e.response?.data?.message ?? "Saqlashda xatolik");
    }
  };

  const handleTest = async () => {
    try {
      const res = await testConnection.mutateAsync();
      const ok = (res as { success?: boolean })?.success;
      const msg =
        (res as { message?: string })?.message ?? "Ulanish tekshirildi";
      if (ok === false) message.error(msg);
      else message.success(msg);
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(e.response?.data?.message ?? "Test so'rovida xatolik");
    }
  };

  const handleBind = async () => {
    if (!selectedCourierId) return;
    try {
      await bindCourier.mutateAsync(selectedCourierId);
      message.success("Elchi vakil-kuryeri biriktirildi");
      setBindOpen(false);
      setSelectedCourierId(null);
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(e.response?.data?.message ?? "Biriktirishda xatolik");
    }
  };

  const handleSync = async () => {
    try {
      const res = (await syncDistricts.mutateAsync()) as {
        matched?: number;
        invalidated?: number;
        unmatched?: unknown[];
      };
      const unmatched = Array.isArray(res?.unmatched)
        ? res.unmatched.length
        : 0;
      message.success(
        `Moslashtirildi: ${res?.matched ?? 0} ta. Moslanmagan: ${unmatched} ta.`,
      );
      /**
       * Eskirgan avtomatik moslama bekor qilingan bo'lsa — JIM o'tmaydi:
       * bu tumanlarga endi jo'natib bo'lmaydi, operator sababini ko'rishi
       * kerak (SOATO tekshiruvi kartasida).
       */
      if (res?.invalidated) {
        message.warning(
          `${res.invalidated} ta tuman moslamasi bekor qilindi — kodi Elchi ` +
            `bilan mos kelmay qoldi. "SOATO tekshiruvi"ni oching.`,
          8,
        );
      }
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(e.response?.data?.message ?? "Moslashda xatolik");
    }
  };

  const handleGate = async (row: ElchiDistrictMapRow, next: boolean) => {
    try {
      await setDistrictGate.mutateAsync({
        districtId: row.district_id,
        is_enabled: next,
      });
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(
        e.response?.data?.message ?? "Darvozani o'zgartirib bo'lmadi",
      );
    }
  };

  /**
   * MOSLANMAGAN tuman uchun moslash oynasi — viloyat jadvalidagi
   * «Moslanmagan» ustunidan. Tumanlar jadvalida bunday tuman yo'q (u faqat
   * moslama qatorlarini ko'rsatadi), shuning uchun SOATO kodi Elchi'da
   * bo'lmagan tumanni (masalan «Baxt shahri») faqat shu yerdan moslash mumkin.
   */
  const openMappingForUnmapped = (
    d: { id: string; name: string; sato_code?: string | null },
    region: ElchiRegionGateRow,
  ) => {
    setMapRow({
      district_id: d.id,
      name: d.name,
      sato_code: d.sato_code ?? null,
      region_name: region.region_name,
      region_sato_code: region.region_sato_code ?? null,
      manual: false,
    });
    setMapChoice(undefined);
    if (!remoteDistricts.data) void remoteDistricts.refetch();
  };

  /** Moslash oynasini ochadi va Elchi tumanlarini BIR MARTA yuklaydi. */
  const openMapping = (row: ElchiDistrictMapRow) => {
    setMapRow({
      district_id: row.district_id,
      name: row.district?.name ?? row.district_id,
      sato_code: row.district?.sato_code ?? row.sato_code,
      region_name: row.district?.region?.name ?? null,
      region_sato_code: row.district?.region?.sato_code ?? null,
      manual: !!row.elchi_district_id && !row.matched_automatically,
    });
    setMapChoice(row.elchi_district_id ?? undefined);
    // `enabled: false` bo'lgani uchun so'rov faqat shu yerda boshlanadi.
    if (!remoteDistricts.data) void remoteDistricts.refetch();
  };

  const saveMapping = async () => {
    if (!mapRow || !mapChoice) return;
    try {
      await setDistrictMapping.mutateAsync({
        districtId: mapRow.district_id,
        elchi_district_id: mapChoice,
        elchi_region_id: chosenRemote?.region_id ?? null,
      });
      /**
       * ⚠️ MOSLASH DARVOZANI OCHMAYDI — bu ataylab. Operator jo'natishga
       * ruxsatni ALOHIDA beradi, aks holda moslash bilvosita darvozani
       * ochib yuborgan bo'lardi.
       */
      message.success(
        "Moslandi. Jo'natish uchun darvozani ALOHIDA yoqish kerak.",
      );
      setMapRow(null);
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(e.response?.data?.message ?? "Moslab bo'lmadi");
    }
  };

  /**
   * SOATO yoki viloyat boshqacha bo'lsa — BLOKLAMAYDI, lekin operator farqni
   * ko'rib, ataylab tasdiqlaydi: shu tumandagi posilkalar aynan tanlangan
   * Elchi tumaniga ketadi.
   */
  const submitMapping = () => {
    if (!mapRow || !mapChoice) return;
    if (!mapCheck?.needsConfirm) {
      void saveMapping();
      return;
    }
    Modal.confirm({
      title: "Elchi tumani bizdagi tumanga mos emas",
      content: (
        <div className="space-y-2 text-sm">
          <p className="m-0">
            <b>{mapRow.name}</b> → Elchi'dagi <b>{chosenRemote?.name}</b>
          </p>
          <ul className="m-0 pl-5">
            {mapCheck.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="m-0">
            Bu tumandagi posilkalar Elchi'da aynan shu tumanga yuboriladi.
            Tuman to'g'riligiga ishonchingiz komil bo'lsagina moslang.
          </p>
        </div>
      ),
      okText: "Baribir moslash",
      okButtonProps: { danger: true },
      cancelText: "Orqaga",
      onOk: saveMapping,
    });
  };

  /**
   * Qo'lda moslamani OLIB TASHLASH. Server tuman darvozasini ham yopadi —
   * aks holda keyingi avtomatik moslash uni operator qarorisiz ochardi.
   */
  const handleClearMapping = () => {
    if (!mapRow) return;
    const row = mapRow;
    Modal.confirm({
      title: `${row.name}: qo'lda moslamani olib tashlash`,
      content: (
        <p className="m-0 text-sm">
          Elchi tumani bilan bog'lanish o'chadi va tuman darvozasi{" "}
          <b>yopiladi</b> — bu tumandagi buyurtmalar qayta moslab, darvozani
          ochmaguningizcha Elchi'ga jo'natilmaydi.
        </p>
      ),
      okText: "Olib tashlash",
      okButtonProps: { danger: true },
      cancelText: "Orqaga",
      onOk: async () => {
        try {
          await clearDistrictMapping.mutateAsync(row.district_id);
          message.success(`${row.name}: moslama olib tashlandi, darvoza yopiq`);
          setMapRow(null);
        } catch (err) {
          const e = err as { response?: { data?: { message?: string } } };
          message.error(
            e.response?.data?.message ?? "Moslamani olib tashlab bo'lmadi",
          );
        }
      },
    });
  };

  /**
   * ELCHI'DA MARKET AKKAUNTINI OCHISH.
   *
   * Busiz posilka yaratib bo'lmaydi — `elchi_market_id` qattiq darvoza.
   * Idempotent, shu bois qayta bosish xavfsiz.
   */
  const handleProvisionMarket = async () => {
    try {
      await provisionMarket.mutateAsync();
      message.success("Market akkaunti tayyor");
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(e.response?.data?.message ?? "Market ochib bo'lmadi");
    }
  };

  /**
   * BUTUN VILOYAT darvozasi.
   *
   * Natija JIM o'tmaydi: moslanmagan tuman qolsa, operator buni ko'rishi
   * SHART. Darvoza "hammasi yoki hech biri" bo'lgani uchun bitta moslanmagan
   * tuman butun viloyat pochtasini to'sadi — "ochdim" deb o'ylab qolib,
   * jo'natishda blokka urilish eng yomon stsenariy.
   */
  const handleRegionGate = async (row: ElchiRegionGateRow, next: boolean) => {
    try {
      const res = await setRegionGate.mutateAsync({
        regionId: row.region_id,
        is_enabled: next,
      });
      if (!next) {
        message.success(
          `${res.region_name}: ${res.changed} ta tuman bloklandi`,
        );
        return;
      }
      if (res.unmapped_names.length) {
        message.warning({
          content: `${res.region_name}: ${res.changed} ta tuman ochildi, lekin ${
            res.unmapped_names.length
          } ta tuman moslanmagan (${res.unmapped_names.join(", ")}) — ular pochtani to'sadi`,
          duration: 8,
        });
        return;
      }
      message.success(
        `${res.region_name}: ${res.changed} ta tuman ochildi — viloyat pochtasini butunligicha jo'natsa bo'ladi`,
      );
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(
        e.response?.data?.message ?? "Viloyat darvozasini o'zgartirib bo'lmadi",
      );
    }
  };

  const regions = useMemo(() => regionsQuery.data ?? [], [regionsQuery.data]);
  const openRegionCount = regions.filter((r) => r.fully_open).length;

  if (configQuery.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      <Form form={form} layout="vertical" onFinish={onFinish} size="large">
        {/* ═══════ ULANISH ═══════ */}
        <Card
          title={
            <span className="flex items-center gap-2">
              <PlugZap className="w-4 h-4" /> Ulanish
            </span>
          }
          extra={
            <Button
              size="middle"
              icon={<PlugZap className="w-4 h-4" />}
              loading={testConnection.isPending}
              onClick={handleTest}
            >
              Ulanishni tekshirish
            </Button>
          }
        >
          <div className="grid gap-x-4 md:grid-cols-2">
            <Form.Item
              name="api_base_url"
              label="Elchi API manzili"
              rules={[{ required: true, message: "Manzil kiritilishi shart" }]}
            >
              <Input placeholder="https://api.elchi.uz" />
            </Form.Item>

            <Form.Item
              name="elchi_market_id"
              label={
                <Tooltip title="Elchi tomonidagi Rizo market akkaunti id'si. POST /partner/markets javobidan olinadi.">
                  <span className="cursor-help">Elchi market ID</span>
                </Tooltip>
              }
            >
              <Input placeholder="Elchi bergan market id" />
            </Form.Item>

            <Form.Item
              name="api_key"
              label={
                <span className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4" /> API kalit (X-Api-Key)
                  <Pill tone={config?.api_key_set ? "green" : "red"}>
                    {config?.api_key_set ? "kiritilgan" : "yo'q"}
                  </Pill>
                </span>
              }
            >
              <Input.Password
                placeholder={
                  config?.api_key_set
                    ? "O'zgartirmasangiz bo'sh qoldiring"
                    : "Elchi bergan kalit"
                }
                autoComplete="new-password"
              />
            </Form.Item>

            <Form.Item
              name="webhook_secret"
              label={
                <span className="flex items-center gap-2">
                  <Webhook className="w-4 h-4" /> Webhook sekreti
                  <Pill tone={config?.webhook_secret_set ? "green" : "red"}>
                    {config?.webhook_secret_set ? "kiritilgan" : "yo'q"}
                  </Pill>
                </span>
              }
            >
              <Input.Password
                placeholder={
                  config?.webhook_secret_set
                    ? "O'zgartirmasangiz bo'sh qoldiring"
                    : "HMAC-SHA256 sekreti"
                }
                autoComplete="new-password"
              />
            </Form.Item>

            <Form.Item
              name="webhook_secret_previous"
              label={
                <Tooltip title="Kalit almashtirilganda eski sekret bilan imzolangan webhooklar ham qabul qilinsin — Elchi tomonidagi navbat bo'shaguncha.">
                  <span className="cursor-help flex items-center gap-2">
                    Oldingi sekret (rotatsiya oynasi)
                    <Pill
                      tone={
                        config?.webhook_secret_previous_set ? "blue" : "neutral"
                      }
                    >
                      {config?.webhook_secret_previous_set
                        ? "faol"
                        : "ishlatilmayapti"}
                    </Pill>
                  </span>
                </Tooltip>
              }
            >
              <Input.Password
                placeholder="Ixtiyoriy"
                autoComplete="new-password"
              />
            </Form.Item>
          </div>

          <Divider className="!mt-1 !mb-4 !border-bp-border" />

          <div className="grid gap-x-4 md:grid-cols-3">
            <Form.Item
              name="is_active"
              label="MASTER kalit"
              valuePropName="checked"
              tooltip="O'chirilsa Elchi'ga hech narsa jo'natilmaydi va kiruvchi webhook ham ishlanmaydi"
            >
              <Switch checkedChildren="Faol" unCheckedChildren="O'chiq" />
            </Form.Item>
            <Form.Item
              name="webhook_enabled"
              label="Kiruvchi webhook"
              valuePropName="checked"
            >
              <Switch checkedChildren="Yoqilgan" unCheckedChildren="O'chiq" />
            </Form.Item>
            <Form.Item
              name="reconcile_enabled"
              label="Solishtiruvchi (CRON)"
              valuePropName="checked"
              tooltip="Yo'qolgan webhookni tutadi — o'chirilsa buyurtma abadiy 'kutilmoqda'da qolishi mumkin"
            >
              <Switch checkedChildren="Yoqilgan" unCheckedChildren="O'chiq" />
            </Form.Item>
          </div>

          <Button
            type="primary"
            htmlType="submit"
            loading={updateConfig.isPending}
            icon={<ShieldCheck className="w-4 h-4" />}
          >
            Saqlash
          </Button>
        </Card>
      </Form>

      {/* ═══════ VIRTUAL KURYER ═══════ */}
      <Card
        title={
          <span className="flex items-center gap-2">
            <Truck className="w-4 h-4" /> Elchi vakil-kuryeri
          </span>
        }
        extra={
          <Button type="primary" onClick={() => setBindOpen(true)}>
            {linkedCourier ? "Almashtirish" : "Biriktirish"}
          </Button>
        }
      >
        {linkedCourier ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <Pill tone="violet">ELCHI</Pill>
            <span className="font-semibold text-bp-text">{linkedCourier.name}</span>
            <span className="tabular-nums text-bp-muted">
              {linkedCourier.phone_number ?? "telefon yo'q"}
            </span>
          </div>
        ) : (
          <Alert
            type="warning"
            showIcon
            message="Vakil-kuryer biriktirilmagan"
            description="Operator pochtani Elchi'ga jo'natish uchun kuryer ro'yxatidan aynan shu kuryerni tanlaydi. Biriktirilmasa Elchi'ga hech narsa jo'natib bo'lmaydi."
          />
        )}
        <p className="m-0 mt-3.5 text-xs leading-normal text-bp-muted">
          ⚠️ Kuryer tarifi Elchi tomonidagi Rizo market tarifi bilan{" "}
          <b>teng</b> bo'lishi shart. Aks holda PCS bir summani, Elchi
          boshqasini ushlab qoladi va ikki daftar ajraladi. Tenglikni "Umumiy
          holat" ekrani avtomatik tekshiradi.
        </p>
      </Card>

      {/* ═══════ DARVOZA — VILOYATLAR ═══════ */}
      <Card
        title={
          <span className="flex flex-wrap items-center gap-2">
            <Globe2 className="w-4 h-4" /> Viloyatlar — darvoza
            <Pill tone={openRegionCount > 0 ? "green" : "red"} className="tabular-nums">
              to'liq ochiq: {openRegionCount} / {regions.length}
            </Pill>
          </span>
        }
      >
        <Alert
          className="!mb-3.5"
          type="info"
          showIcon
          message="Elchi — Rizo uchun super kuryer"
          description={
            "Bu yerdan BUTUN viloyat pochtasini bir tugma bilan ochasiz — tumanlarni bittalab yoqish shart emas. " +
            "Lekin darvoza \u201channasi yoki hech biri\u201d ishlaydi: viloyatda moslanmagan tuman qolsa, " +
            "o\u2018sha tumandan bitta buyurtma butun pochtani to\u2018sadi. Shuning uchun \u201cto\u2018liq ochiq\u201d " +
            "faqat JAMI tuman ochilganda yoziladi."
          }
        />

        <div className="md:overflow-x-auto">
          <Table<ElchiRegionGateRow>
            rowKey="region_id"
            size="small"
            loading={regionsQuery.isLoading}
            dataSource={regions}
            pagination={false}
            columns={[
              {
                title: "Viloyat",
                dataIndex: "region_name",
                onCell: dataCell("Viloyat"),
                render: (v: string) => <span className="font-semibold text-bp-text">{v}</span>,
              },
              {
                title: "Tumanlar",
                width: 190,
                onCell: dataCell("Tumanlar"),
                render: (_: unknown, r) => (
                  <span className="text-xs tabular-nums">
                    <b>{r.enabled}</b> ochiq / {r.mapped} moslangan / {r.total}{" "}
                    jami
                  </span>
                ),
              },
              {
                title: "Holat",
                width: 190,
                onCell: dataCell("Holat"),
                render: (_: unknown, r) => {
                  if (r.fully_open) {
                    return <Pill tone="green">butun viloyat jo'natiladi</Pill>;
                  }
                  if (r.enabled === 0) {
                    return <Pill tone="neutral">yopiq</Pill>;
                  }
                  // Qisman ochiq — eng xavfli holat, chunki operator "ochiq"
                  // deb o'ylaydi-yu, pochta blokka uriladi.
                  return (
                    <Pill tone="orange">
                      qisman — {r.total - r.enabled} ta tuman to'sadi
                    </Pill>
                  );
                },
              },
              {
                title: "Moslanmagan",
                dataIndex: "unmapped_names",
                onCell: dataCell("Moslanmagan"),
                render: (names: string[], r) => {
                  if (!names.length) {
                    return <span className="text-xs text-bp-faint">—</span>;
                  }
                  // Eski backend `unmapped` bermasa — tugmasiz, avvalgidek.
                  const unmapped = r.unmapped ?? [];
                  return (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <Tooltip title={names.join(", ")}>
                        <span className="inline-flex">
                          <Pill tone="orange">{names.length} ta</Pill>
                        </span>
                      </Tooltip>
                      {unmapped.length === 1 ? (
                        <Button
                          size="small"
                          onClick={() => openMappingForUnmapped(unmapped[0], r)}
                        >
                          Qo'lda moslash
                        </Button>
                      ) : unmapped.length > 1 ? (
                        <Dropdown
                          trigger={["click"]}
                          menu={{
                            items: unmapped.map((d) => ({ key: d.id, label: d.name })),
                            onClick: ({ key }) => {
                              const d = unmapped.find((x) => x.id === key);
                              if (d) openMappingForUnmapped(d, r);
                            },
                          }}
                        >
                          <Button size="small">Qo'lda moslash</Button>
                        </Dropdown>
                      ) : null}
                    </span>
                  );
                },
              },
              {
                title: "Darvoza",
                width: 130,
                onCell: dataCell("Darvoza"),
                render: (_: unknown, r) => (
                  <Tooltip
                    title={
                      r.mapped === 0
                        ? "Viloyatda moslangan tuman yo'q — avval SOATO bo'yicha moslang"
                        : undefined
                    }
                  >
                    <Switch
                      checked={r.enabled > 0}
                      disabled={r.mapped === 0 || setRegionGate.isPending}
                      onChange={(next) => handleRegionGate(r, next)}
                      checkedChildren="ruxsat"
                      unCheckedChildren="yopiq"
                    />
                  </Tooltip>
                ),
              },
            ]}
          />
        </div>
      </Card>

      {/* ═══════ SOATO TEKSHIRUVI ═══════ */}
      <ElchiSoatoCheckCard />

      {/* ═══════ DARVOZA ═══════ */}
      <Card
        title={
          <span className="flex flex-wrap items-center gap-2">
            <MapPin className="w-4 h-4" /> Tumanlar — nozik sozlash
            <Pill tone={enabledCount > 0 ? "green" : "red"} className="tabular-nums">
              ruxsat berilgan: {enabledCount}
            </Pill>
            {unmappedCount > 0 && (
              <Pill tone="orange" className="tabular-nums">
                moslanmagan: {unmappedCount}
              </Pill>
            )}
          </span>
        }
        classNames={{ extra: "max-md:!w-full" }}
        extra={
          <div className="flex flex-wrap gap-2">
            <Input.Search
              allowClear
              placeholder="Tuman yoki SOATO"
              value={districtSearch}
              onChange={(e) => setDistrictSearch(e.target.value)}
              className="min-w-0 basis-full md:!w-[220px] md:basis-auto"
            />
            <Button
              icon={<RefreshCcwDot className="w-4 h-4" />}
              loading={syncDistricts.isPending}
              onClick={handleSync}
            >
              SOATO bo'yicha moslash
            </Button>
            {/*
              ⚠️ MARKET AKKAUNTI — QATTIQ DARVOZA. Elchi'da Rizo market
              yozuvi bo'lmasa `elchi_market_id` yo'q va posilka UMUMAN
              yaratilmaydi. Backend endpointi bor edi, tugma yo'q edi.
              Idempotent: qayta bosish mavjudini qaytaradi.
            */}
            <Tooltip title="Elchi'da Rizo market akkaunti. Busiz posilka yaratilmaydi. Qayta bosish xavfsiz.">
              <Button
                loading={provisionMarket.isPending}
                onClick={handleProvisionMarket}
              >
                Market akkaunti
              </Button>
            </Tooltip>
          </div>
        }
      >
        <Alert
          className="!mb-3.5"
          type="info"
          showIcon
          message="Bu jadval faqat MOSLANGAN tumanlarni ko'rsatadi"
          description="Viloyatni butunligicha ochish uchun yuqoridagi jadvaldan foydalaning — bu yer alohida tumanni yoqish/o'chirish uchun. Moslanmagan tumanlar bu ro'yxatda YO'Q; ular yuqorida \u201cMoslanmagan\u201d ustunida ko'rinadi va o'sha yerdan qo'lda moslanadi. \u201cSOATO bo'yicha moslash\u201d tugmasi darvozani OCHMAYDI."
        />

        <div className="md:overflow-x-auto">
          <Table<ElchiDistrictMapRow>
            rowKey="id"
            size="small"
            loading={districtsQuery.isLoading}
            dataSource={filteredDistricts}
            pagination={{ pageSize: 20, showSizeChanger: false }}
            columns={[
              {
                title: "Tuman",
                dataIndex: ["district", "name"],
                onCell: dataCell("Tuman"),
                render: (_: unknown, r) => r.district?.name ?? r.district_id,
              },
              {
                title: "SOATO",
                dataIndex: "sato_code",
                width: 120,
                onCell: dataCell("SOATO"),
                render: (v: string | null) => (
                  <span className="font-mono text-xs text-bp-text">{v ?? "—"}</span>
                ),
              },
              {
                title: "Elchi tumani",
                dataIndex: "elchi_district_id",
                width: 160,
                onCell: dataCell("Elchi tumani"),
                render: (v: string | null, r) =>
                  v ? (
                    <Pill tone={r.matched_automatically ? "blue" : "violet"}>
                      {r.matched_automatically ? "avto" : "qo'lda"}
                    </Pill>
                  ) : (
                    <Pill tone="red">moslanmagan</Pill>
                  ),
              },
              {
                title: "Moslash",
                width: 110,
                onCell: dataCell("Moslash"),
                render: (_: unknown, r) => (
                  <Button size="small" onClick={() => openMapping(r)}>
                    {r.elchi_district_id ? "o'zgartirish" : "qo'lda"}
                  </Button>
                ),
              },
              {
                title: "Darvoza",
                dataIndex: "is_enabled",
                width: 120,
                onCell: dataCell("Darvoza"),
                render: (v: boolean, r) => (
                  <Tooltip
                    title={
                      r.elchi_district_id
                        ? undefined
                        : "Avval SOATO bo'yicha moslanishi kerak"
                    }
                  >
                    <Switch
                      checked={v}
                      disabled={!r.elchi_district_id || setDistrictGate.isPending}
                      onChange={(next) => handleGate(r, next)}
                      checkedChildren="ruxsat"
                      unCheckedChildren="yopiq"
                    />
                  </Tooltip>
                ),
              },
            ]}
          />
        </div>
      </Card>

      {/* ═══════ QO'LDA MOSLASH OYNASI ═══════ */}
      <Modal
        open={Boolean(mapRow)}
        title={`Qo'lda moslash — ${mapRow?.name ?? ""}`}
        onCancel={() => setMapRow(null)}
        destroyOnClose
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/*
              Faqat QO'LDA moslamada: avtomatik moslama keyingi «SOATO
              bo'yicha moslash»da qaytadi, uni darvoza bilan to'xtatiladi.
            */}
            {mapRow?.manual ? (
              <Button
                danger
                loading={clearDistrictMapping.isPending}
                onClick={handleClearMapping}
              >
                Moslamani olib tashlash
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button onClick={() => setMapRow(null)}>Bekor qilish</Button>
              <Button
                type="primary"
                disabled={!mapChoice}
                loading={setDistrictMapping.isPending}
                onClick={submitMapping}
              >
                Moslash
              </Button>
            </div>
          </div>
        }
      >
        <Alert
          className="!mb-3.5"
          type="info"
          showIcon
          message="Moslash DARVOZANI OCHMAYDI"
          description="Bu texnik bog'lanish. Jo'natishga ruxsat alohida, jadvaldagi darvoza kaliti bilan beriladi — aks holda moslash bilvosita darvozani ochib yuborgan bo'lardi."
        />
        {mapRow && (
          <p className="m-0 mb-2.5 text-[13px] text-bp-muted">
            Bizdagi tuman: <b className="text-bp-text">{mapRow.name}</b>
            {mapRow.sato_code && (
              <span className="font-mono"> · {mapRow.sato_code}</span>
            )}
            {mapRow.region_name && <> — {mapRow.region_name}</>}
          </p>
        )}
        <Select
          className="w-full"
          size="large"
          showSearch
          placeholder="Elchi tumanini tanlang"
          loading={remoteDistricts.isFetching}
          value={mapChoice}
          onChange={setMapChoice}
          /**
           * Nom, SOATO VA viloyat bo'yicha qidiriladi: bir nom ikki xil
           * yozilishi mumkin ("Oqoltin" / "Akaltyn"), SOATO esa aniq ajratadi.
           */
          filterOption={(input, option) =>
            String((option as { search?: string } | undefined)?.search ?? "")
              .toLowerCase()
              .includes(input.toLowerCase())
          }
          options={remoteGroups.map((g) => ({
            label: g.isOurRegion ? `${g.title} — shu tuman viloyati` : g.title,
            title: g.title,
            options: g.items.map((d) => {
              const label = `${d.name}${d.sato_code ? ` · ${d.sato_code}` : ""}${
                d.region_name ? ` — ${d.region_name}` : ""
              }${d.satoMatch ? " (SOATO mos)" : ""}`;
              return { value: d.id, label, search: label };
            }),
          }))}
        />
        {mapCheck?.needsConfirm && (
          <Alert
            className="!mt-3.5"
            type="warning"
            showIcon
            message="Tanlangan Elchi tumani bizdagi tumanga mos emas"
            description={
              <ul className="m-0 pl-5">
                {mapCheck.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
                <li>
                  Posilkalar shu Elchi tumaniga ketadi — moslashda tasdiq
                  so'raladi.
                </li>
              </ul>
            }
          />
        )}
        {mapCheck && !mapCheck.needsConfirm && mapCheck.sato === "unknown" && (
          <p className="m-0 mt-2.5 text-xs text-bp-muted">
            SOATO kodini solishtirib bo'lmadi (Elchi'da yoki bizda kod yo'q) —
            tumanni nomi va viloyatiga qarab tekshiring.
          </p>
        )}
        {mapCheck && mapCheck.sato === "same" && mapCheck.region !== "different" && (
          <p className="m-0 mt-2.5 text-xs text-bp-ok">SOATO kodi mos.</p>
        )}
        {remoteDistricts.isError && (
          <Alert
            className="!mt-3.5"
            type="error"
            showIcon
            message="Elchi tumanlarini olib bo'lmadi"
            description="Ulanish sozlamalari to'g'ri va Elchi API ishlayotganini tekshiring."
          />
        )}
      </Modal>

      <Modal
        open={bindOpen}
        title="Elchi vakil-kuryerini biriktirish"
        onCancel={() => {
          setBindOpen(false);
          setSelectedCourierId(null);
        }}
        onOk={handleBind}
        okText="Biriktirish"
        okButtonProps={{
          disabled: !selectedCourierId,
          loading: bindCourier.isPending,
        }}
      >
        <p className="m-0 mb-3.5 text-[13px] leading-normal text-bp-muted">
          Bir vaqtda faqat <b className="text-bp-text">bitta</b> Elchi vakili bo'ladi — yangisini
          tanlasangiz eskisi bo'shaydi.
        </p>
        <Select
          className="w-full"
          size="large"
          showSearch
          optionFilterProp="label"
          placeholder="Kuryerni tanlang"
          value={selectedCourierId ?? undefined}
          onChange={(v) => setSelectedCourierId(v)}
          options={availableCouriers.map((c) => ({
            value: c.id,
            label: `${c.name ?? "Nomsiz"} — ${c.phone_number ?? "telefon yo'q"}${
              c.external_provider === "elchi" ? " (hozirgi)" : ""
            }`,
          }))}
        />
      </Modal>
    </div>
  );
};

export default ElchiSettingsTab;
