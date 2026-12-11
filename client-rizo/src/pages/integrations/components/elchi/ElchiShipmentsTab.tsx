import { useState } from "react";
import { Button, Card, Input, Modal, Table, Tooltip, message } from "antd";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Edit3,
  PackageX,
  RefreshCcwDot,
  RotateCcw,
  Send,
  ShieldOff,
  Warehouse,
  XCircle,
} from "../../../../shared/ui/icons";
import ElchiFixCustomerModal, { type ElchiFixTarget } from "./ElchiFixCustomerModal";
import FilterPills from "../FilterPills";
import { Pill } from "../../../../shared/ui/bp";
import { dataCell } from "../carrier/carrierLib";
import {
  useElchiAdmin,
  type ElchiShipmentFilter,
  type ElchiShipmentRow,
} from "../../../../shared/api/hooks/useElchiAdmin";

const money = (v: unknown) =>
  `${Math.round(Number(v ?? 0)).toLocaleString("uz-UZ")}`;

const when = (ts?: number | null) =>
  ts ? new Date(ts).toLocaleString("uz-UZ") : "—";

/** Sotilgan yoki bekor bo'lgan buyurtmani Elchi'da bekor qilib bo'lmaydi. */
const ORDER_FINISHED = new Set([
  "sold",
  "paid",
  "partly_paid",
  "cancelled",
  "cancelled (sent)",
  "closed",
]);

/**
 * Elchi posilkani faqat shu holatlarda bekor qiladi (koordinator review SF6).
 * Boshqa holatda (qabul qilingan, yo'lda, sotilgan...) Elchi 409 qaytaradi —
 * tugma o'chiq va sababi ko'rsatiladi.
 */
const ELCHI_CANCELLABLE = new Set(["new", "waiting"]);
const elchiKey = (s?: string | null) => String(s ?? "").trim().toLowerCase();

/** Elchi'da yopilgan posilka — bekor / qaytish oilasi yoki `closed`. */
const ELCHI_CLOSED = new Set([
  "cancelled",
  "cancelled (sent)",
  "returned_to_market",
  "closed",
]);
/** Rizo'da hali yakunlanmagan, Elchi kuryeri pochtasidagi holatlar. */
const ORDER_IN_COURIER_POST = new Set(["on the road", "waiting"]);

/**
 * Elchi'ga YETMAGAN buyurtma — posilka yaratilmagan va Elchi sababini
 * aytgan, boshqaruv Rizo'da (1-topilma): mijoz ma'lumotini tuzatib qayta
 * jo'natish mumkin.
 */
const isFixable = (r: ElchiShipmentRow) =>
  !r.elchi_shipment_id &&
  !!r.last_error &&
  !r.control_owner &&
  r.order_status === "on the road";

/**
 * Elchi'ga TOPSHIRILMAGAN buyurtma Elchi kuryeri pochtasida qotgan
 * (2-topilma): posilka Elchi'da yo'q yoki bekor qilingan, boshqaruv
 * Rizo'da. Uni omborga qaytarish yoki bekor qilish mumkin. Yakuniy
 * tekshiruv serverda (Elchi holati GET bilan o'qiladi).
 */
const isStuckInRizo = (r: ElchiShipmentRow) =>
  !r.control_owner &&
  ORDER_IN_COURIER_POST.has(r.order_status ?? "") &&
  (r.elchi_shipment_id
    ? ELCHI_CLOSED.has(elchiKey(r.elchi_status))
    : !!r.last_error);

/**
 * Jo'natmalar — Elchi'ga uzatilgan buyurtmalar ro'yxati.
 *
 * Filtr pillalari operatorning kunlik savollariga mos: "nima yetmadi?"
 * (xato), "nima hali navbatda?" (kutilmoqda), "qayerda pul farqi bor?"
 * (nomuvofiqlik).
 */
export const ElchiShipmentsTab = () => {
  const {
    useShipments,
    useStats,
    redispatch,
    syncOne,
    resolveMismatch,
    reclaimControl,
    cancelInElchi,
    returnToWarehouse,
    cancelUndelivered,
  } = useElchiAdmin();

  const [fixTarget, setFixTarget] = useState<ElchiFixTarget | null>(null);

  const [filter, setFilter] = useState<ElchiShipmentFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data: stats } = useStats();
  const { data, isLoading, refetch, isRefetching } = useShipments({
    page,
    limit: 20,
    filter,
    search: search.trim() || undefined,
  });

  const rows = data?.data ?? [];

  const act = async <T,>(
    fn: () => Promise<T>,
    okText: string | ((result: T) => string),
  ): Promise<void> => {
    try {
      const result = await fn();
      message.success(typeof okText === "function" ? okText(result) : okText);
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } };
      message.error(e.response?.data?.message ?? "Amal bajarilmadi");
    }
  };

  /**
   * Mijoz bekor qildi — Elchi'da bekor qilish (qaytish-1).
   *
   * «Boshqaruvni qaytarib olish»dan farqi: boshqaruv Elchi'da QOLADI, shu
   * bois Elchi posilkani omboriga qaytarib, Rizo'ga topshirganda buyurtma
   * avtomatik «Bekor (yuborilgan)» bo'ladi va skanerdan o'tadi.
   */
  const handleCancelInElchi = (row: ElchiShipmentRow) => {
    // `new` — posilka Elchi'ga hali topshirilmagan: qaytadigan narsa yo'q (SF7).
    const notHandedOver = elchiKey(row.elchi_status) === "new";
    Modal.confirm({
      title: "Elchi'da bekor qilish",
      icon: <Ban className="w-5 h-5 text-bp-warn" />,
      content: (
        <div className="space-y-2 text-sm">
          <p>
            Buyurtma <b>#{row.order_number ?? row.order_id.slice(0, 8)}</b>{" "}
            Elchi'da <b>bekor qilinadi</b> (mijoz bekor qilganda).
          </p>
          {notHandedOver ? (
            <p>
              Posilka Elchi'ga hali topshirilmagan: bekor qilingach boshqaruv
              Rizo'ga qaytadi, so'ng shu ro'yxatda «Bekor qilish» yoki
              «Omborga qaytarish»ni bosasiz (qaytish kuzatilmaydi). Elchi
              bekor qila olmasa amal rad etiladi va hech narsa o'zgarmaydi.
            </p>
          ) : (
            <p>
              Boshqaruv Elchi'da qoladi: posilka qaytishi avtomatik kuzatiladi
              va u omborga kelganda skanerdan o'tadi. Elchi bekor qila olmasa
              (masalan posilka allaqachon yetkazilgan) amal rad etiladi va hech
              narsa o'zgarmaydi.
            </p>
          )}
        </div>
      ),
      okText: "Elchi'da bekor qilish",
      okButtonProps: { danger: true },
      cancelText: "Yopish",
      onOk: () =>
        act(
          () =>
            cancelInElchi.mutateAsync(row.order_id) as Promise<{
              idempotent?: boolean;
              elchi_status?: string | null;
              control_returned?: boolean;
            }>,
          // Elchi uni allaqachon bekor qilgan / sotuvchiga qaytargan bo'lsa
          // (idempotent 200) — holat sinxronlanadi.
          (res) =>
            res?.idempotent
              ? `Elchi'da allaqachon bekor qilingan (${res.elchi_status ?? "-"}) — holat yangilandi`
              : res?.control_returned
                ? "Elchi'da bekor qilindi — posilka topshirilmagan edi, boshqaruv Rizo'ga qaytdi: endi «Bekor qilish» yoki «Omborga qaytarish»ni bosing"
                : "Elchi'da bekor qilindi — qaytish kuzatiladi",
        ),
    });
  };

  const orderLabel = (row: ElchiShipmentRow) =>
    `#${row.order_number ?? row.order_id.slice(0, 8)}`;

  /**
   * Elchi'ga topshirilmagan buyurtmani omborga qaytarish (2-topilma).
   * Buyurtma viloyatning yangi pochtasiga «Qabul qilingan» bo'lib tushadi.
   */
  const handleReturnToWarehouse = (row: ElchiShipmentRow) => {
    Modal.confirm({
      title: "Omborga qaytarish",
      icon: <Warehouse className="w-5 h-5 text-bp-warn" />,
      content: (
        <div className="space-y-2 text-sm">
          <p>
            Buyurtma <b>{orderLabel(row)}</b> Elchi kuryeri pochtasidan olinib,
            omborga <b>«Qabul qilingan»</b> bo'lib qaytadi — keyin uni
            tuzatib boshqa kuryer bilan yoki Elchi'ga qayta jo'natasiz.
          </p>
          <p>
            Posilka jismonan omboringizda bo'lsagina tanlang. Elchi'da posilka
            hali faol bo'lsa amal rad etiladi.
          </p>
        </div>
      ),
      okText: "Omborga qaytarish",
      cancelText: "Yopish",
      onOk: () =>
        act(
          () => returnToWarehouse.mutateAsync(row.order_id),
          `Buyurtma ${orderLabel(row)} omborga qaytarildi`,
        ),
    });
  };

  /**
   * Elchi'ga topshirilmagan buyurtmani Rizo'da bekor qilish (2-topilma) —
   * mijoz voz kechdi. Posilka omborda skanerdan o'tib marketga qaytadi.
   */
  const handleCancelUndelivered = (row: ElchiShipmentRow) => {
    Modal.confirm({
      title: "Buyurtmani bekor qilish",
      icon: <PackageX className="w-5 h-5 text-bp-danger" />,
      content: (
        <div className="space-y-2 text-sm">
          <p>
            Buyurtma <b>{orderLabel(row)}</b> Rizo'da <b>bekor qilinadi</b>{" "}
            (qo'shimcha xarajatsiz).
          </p>
          <p>
            Posilkani omborda skanerlang — u «Market kutilmoqda» ro'yxatiga
            tushadi va marketga qaytariladi. Elchi'da posilka hali faol bo'lsa
            amal rad etiladi.
          </p>
        </div>
      ),
      okText: "Bekor qilish",
      okButtonProps: { danger: true },
      cancelText: "Yopish",
      onOk: () =>
        act(
          () => cancelUndelivered.mutateAsync(row.order_id),
          `Buyurtma ${orderLabel(row)} bekor qilindi — omborda skanerlang`,
        ),
    });
  };

  /**
   * Boshqaruvni qaytarib olish — ZAXIRA yo'li.
   *
   * Tasdiq oynasi ataylab: bu amal Elchi'dagi posilkani BEKOR qiladi va
   * buyurtmani Rizoga qaytaradi. Tasodifan bosilsa jonli yetkazish
   * to'xtardi.
   */
  const handleReclaim = (row: ElchiShipmentRow) => {
    Modal.confirm({
      title: "Boshqaruvni qaytarib olish",
      icon: <ShieldOff className="w-5 h-5 text-bp-danger" />,
      content: (
        <div className="space-y-2 text-sm">
          <p>
            Buyurtma <b>#{row.order_number ?? row.order_id.slice(0, 8)}</b>{" "}
            Elchi'dan qaytariladi.
          </p>
          <p>
            Avval Elchi'dagi posilka <b>bekor qilinadi</b>. Bekor qilib
            bo'lmasa (masalan allaqachon yetkazilgan) amal <b>rad etiladi</b> —
            aks holda buyurtma ikki tizimda bir vaqtda faol bo'lib, ikki marta
            sotilishi mumkin edi.
          </p>
          <p>
            ⚠️ Shundan keyin Elchi'ning qaytish xabarlari qo'llanmaydi —
            buyurtmani Rizo'da o'zingiz yakunlaysiz. Mijoz shunchaki bekor
            qilgan bo'lsa, <b>«Elchi'da bekor qilish»</b>ni tanlang.
          </p>
        </div>
      ),
      okText: "Qaytarib olish",
      okButtonProps: { danger: true },
      cancelText: "Bekor qilish",
      onOk: () =>
        act(
          () => reclaimControl.mutateAsync({ orderId: row.order_id }),
          "Boshqaruv Rizoga qaytarildi",
        ),
    });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <Card
        title="Jo'natmalar"
        classNames={{ extra: "max-md:!w-full" }}
        extra={
          <div className="flex flex-wrap gap-2">
            <Input.Search
              allowClear
              placeholder="Buyurtma raqami, telefon yoki posilka id"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onSearch={() => setPage(1)}
              className="min-w-0 flex-1 md:!w-[300px] md:flex-none"
            />
            <Button
              icon={<RefreshCcwDot className="w-4 h-4" />}
              loading={isRefetching}
              onClick={() => refetch()}
            >
              Yangilash
            </Button>
          </div>
        }
      >
        <FilterPills
          value={filter}
          onChange={(v) => {
            setFilter(v as ElchiShipmentFilter);
            setPage(1);
          }}
          options={[
            { value: "all", label: "Hammasi", count: stats?.shipments.total },
            {
              value: "pending",
              label: "Kutilmoqda",
              count: stats?.shipments.pending,
              icon: <Clock className="w-3.5 h-3.5" />,
            },
            {
              value: "error",
              label: "Xato",
              count: stats?.shipments.failed,
              icon: <XCircle className="w-3.5 h-3.5" />,
              activeClass: "border-bp-bad bg-bp-bad-soft text-bp-bad",
            },
            {
              value: "delivered",
              label: "Yetkazilgan",
              icon: <CheckCircle2 className="w-3.5 h-3.5" />,
              activeClass: "border-bp-ok bg-bp-ok-soft text-bp-ok",
            },
            {
              value: "mismatch",
              label: "Nomuvofiqlik",
              count: stats?.shipments.mismatch,
              icon: <AlertTriangle className="w-3.5 h-3.5" />,
              activeClass: "border-bp-warn bg-bp-warn-soft text-bp-warn",
            },
          ]}
        />

        <Table<ElchiShipmentRow>
          className="!mt-3.5"
          rowKey="id"
          size="small"
          scroll={{ x: 1100 }}
          loading={isLoading}
          dataSource={rows}
          pagination={{
            current: data?.page ?? 1,
            pageSize: data?.limit ?? 20,
            total: data?.total ?? 0,
            showSizeChanger: false,
            onChange: setPage,
          }}
          columns={[
            {
              title: "Buyurtma",
              width: 150,
              onCell: dataCell("Buyurtma"),
              render: (_: unknown, r) => (
                <div>
                  <div className="font-bold tabular-nums text-bp-text">
                    #{r.order_number ?? r.order_id.slice(0, 8)}
                  </div>
                  <div className="text-xs text-bp-muted">{r.market_name}</div>
                </div>
              ),
            },
            {
              title: "Mijoz",
              width: 180,
              onCell: dataCell("Mijoz"),
              render: (_: unknown, r) => (
                <div>
                  <div className="font-medium text-bp-text">{r.customer_name ?? "—"}</div>
                  <div className="text-xs tabular-nums text-bp-muted">
                    {r.customer_phone ?? ""}
                  </div>
                </div>
              ),
            },
            {
              title: "Hudud",
              width: 160,
              onCell: dataCell("Hudud"),
              render: (_: unknown, r) =>
                `${r.region_name ?? "—"}${
                  r.district_name ? `, ${r.district_name}` : ""
                }`,
            },
            {
              title: "Elchi holati",
              width: 160,
              onCell: dataCell("Elchi holati"),
              render: (_: unknown, r) => (
                <div className="flex flex-wrap gap-1">
                  {r.elchi_shipment_id ? (
                    <Pill tone="blue">{r.elchi_status ?? "yuborilgan"}</Pill>
                  ) : r.last_error ? (
                    <Pill tone="red">yetmadi</Pill>
                  ) : (
                    <Pill tone="neutral">navbatda</Pill>
                  )}
                  {r.control_owner === "elchi" && (
                    <Tooltip title="Buyurtma Elchi boshqaruvida — Rizoda sotish/bekor bloklangan">
                      <span className="inline-flex">
                        <Pill tone="violet">boshqaruv: Elchi</Pill>
                      </span>
                    </Tooltip>
                  )}
                  {!!r.mismatch_at && (
                    <Tooltip title={r.mismatch_reason ?? ""}>
                      <span className="inline-flex">
                        <Pill tone="orange">nomuvofiqlik</Pill>
                      </span>
                    </Tooltip>
                  )}
                </div>
              ),
            },
            {
              title: "Pul (jo'natilgan → yig'ilgan)",
              width: 190,
              onCell: dataCell("Pul (jo'natilgan → yig'ilgan)"),
              render: (_: unknown, r) => (
                <div className="text-sm whitespace-nowrap tabular-nums">
                  <span>{money(r.cod_amount_sent)}</span>
                  <span className="text-bp-faint"> → </span>
                  <span
                    className={
                      r.cod_collected_reported == null
                        ? "text-bp-faint"
                        : "font-semibold text-bp-text"
                    }
                  >
                    {r.cod_collected_reported == null
                      ? "—"
                      : money(r.cod_collected_reported)}
                  </span>
                </div>
              ),
            },
            {
              title: "Oxirgi sinxron",
              width: 160,
              onCell: dataCell("Oxirgi sinxron"),
              render: (_: unknown, r) => (
                <span className="text-xs tabular-nums">{when(r.last_synced_at)}</span>
              ),
            },
            {
              title: "Xato",
              width: 220,
              onCell: dataCell("Xato"),
              render: (_: unknown, r) =>
                r.last_error ? (
                  <Tooltip title={r.last_error}>
                    <span className="line-clamp-2 text-xs text-bp-bad">
                      {r.last_error}
                    </span>
                  </Tooltip>
                ) : (
                  <span className="text-bp-faint">—</span>
                ),
            },
            {
              title: "Amallar",
              width: 190,
              fixed: "right",
              onCell: dataCell("Amallar"),
              render: (_: unknown, r) => (
                <div className="flex flex-wrap gap-1">
                  {!r.elchi_shipment_id && (
                    <Tooltip title="Elchi'ga qayta jo'natish (idempotent)">
                      <Button
                        size="small"
                        icon={<Send className="w-3.5 h-3.5" />}
                        loading={redispatch.isPending}
                        onClick={() =>
                          act(
                            () => redispatch.mutateAsync(r.order_id),
                            "Qayta jo'natildi",
                          )
                        }
                      />
                    </Tooltip>
                  )}
                  {isFixable(r) && (
                    <Tooltip title="Mijoz ma'lumotini tuzatib qayta jo'natish">
                      <Button
                        size="small"
                        aria-label="Mijoz ma'lumotini tuzatish"
                        icon={<Edit3 className="w-3.5 h-3.5" />}
                        onClick={() =>
                          setFixTarget({
                            orderId: r.order_id,
                            label: orderLabel(r),
                            name: r.customer_name,
                            phone: r.customer_phone,
                            address: r.address,
                            lastError: r.last_error,
                          })
                        }
                      />
                    </Tooltip>
                  )}
                  {isStuckInRizo(r) && (
                    <Tooltip title="Omborga qaytarish (Elchi'ga topshirilmagan)">
                      <Button
                        size="small"
                        aria-label="Omborga qaytarish"
                        icon={<Warehouse className="w-3.5 h-3.5" />}
                        loading={
                          returnToWarehouse.isPending &&
                          returnToWarehouse.variables === r.order_id
                        }
                        onClick={() => handleReturnToWarehouse(r)}
                      />
                    </Tooltip>
                  )}
                  {isStuckInRizo(r) && (
                    <Tooltip title="Bekor qilish (Elchi'ga topshirilmagan)">
                      <Button
                        size="small"
                        danger
                        aria-label="Bekor qilish"
                        icon={<PackageX className="w-3.5 h-3.5" />}
                        loading={
                          cancelUndelivered.isPending &&
                          cancelUndelivered.variables === r.order_id
                        }
                        onClick={() => handleCancelUndelivered(r)}
                      />
                    </Tooltip>
                  )}
                  {!!r.elchi_shipment_id && (
                    <Tooltip title="Elchi bilan tenglashtirish">
                      <Button
                        size="small"
                        icon={<RefreshCcwDot className="w-3.5 h-3.5" />}
                        loading={syncOne.isPending}
                        onClick={() =>
                          act(
                            () => syncOne.mutateAsync(r.order_id),
                            "Tenglashtirildi",
                          )
                        }
                      />
                    </Tooltip>
                  )}
                  {!!r.mismatch_at && (
                    <Tooltip title="Nomuvofiqlikni yopish (pulga tegmaydi)">
                      <Button
                        size="small"
                        icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        loading={resolveMismatch.isPending}
                        onClick={() =>
                          act(
                            () => resolveMismatch.mutateAsync(r.order_id),
                            "Nomuvofiqlik yopildi",
                          )
                        }
                      />
                    </Tooltip>
                  )}
                  {r.control_owner === "elchi" &&
                    !!r.elchi_shipment_id &&
                    !ORDER_FINISHED.has(r.order_status ?? "") &&
                    (ELCHI_CANCELLABLE.has(elchiKey(r.elchi_status)) ? (
                      <Tooltip title="Mijoz bekor qildi — Elchi'da bekor qilish">
                        <Button
                          size="small"
                          aria-label="Elchi'da bekor qilish"
                          icon={<Ban className="w-3.5 h-3.5" />}
                          loading={
                            cancelInElchi.isPending &&
                            cancelInElchi.variables === r.order_id
                          }
                          onClick={() => handleCancelInElchi(r)}
                        />
                      </Tooltip>
                    ) : (
                      <Tooltip
                        title={`Elchi faqat «new» / «waiting» holatida bekor qiladi (hozir: ${r.elchi_status ?? "noma'lum — «Sinxronlash»ni bosing"}). Elchi operatori bilan bog'laning yoki «Boshqaruvni qaytarib olish».`}
                      >
                        <Button
                          size="small"
                          aria-label="Elchi'da bekor qilish"
                          icon={<Ban className="w-3.5 h-3.5" />}
                          disabled
                        />
                      </Tooltip>
                    ))}
                  {r.control_owner === "elchi" && (
                    <Tooltip title="Boshqaruvni Rizoga qaytarib olish">
                      <Button
                        size="small"
                        danger
                        icon={<RotateCcw className="w-3.5 h-3.5" />}
                        onClick={() => handleReclaim(r)}
                      />
                    </Tooltip>
                  )}
                </div>
              ),
            },
          ]}
        />
      </Card>
      <ElchiFixCustomerModal
        target={fixTarget}
        onClose={() => setFixTarget(null)}
        onDone={() => refetch()}
      />
    </div>
  );
};

export default ElchiShipmentsTab;
