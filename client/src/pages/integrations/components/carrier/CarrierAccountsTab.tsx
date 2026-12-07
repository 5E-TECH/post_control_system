import { Alert, Button, Table } from "antd";
import { Cable, Plus } from "../../../../shared/ui/icons";
import { EmptyState, Pill } from "../../../../shared/ui/bp";
import type { CarrierAccount } from "../../../../shared/api/hooks/useCarrierAccounts";
import { CarrierCard, CardTitle, Code, StatusTag, StepList } from "./CarrierParts";
import {
  NO_REQUEST_TEXT,
  accountState,
  dataCell,
  formatDate,
  formatTime,
  ipRules,
  isRollbackEnabled,
} from "./carrierLib";

interface Props {
  accounts: CarrierAccount[];
  onCreate: () => void;
  /** Kompaniya havolasi — akkauntni tanlaydi va uning sozlamalarini ochadi. */
  onOpen: (account: CarrierAccount) => void;
}

const CONNECT_STEPS = [
  <>
    <b>Yangi kuryer oching</b> — Foydalanuvchilar → Kuryer qo'shish. Tarif =
    kompaniyaning bir buyurtma uchun haqi; hudud bo'yicha haq kerak bo'lsa —
    super kuryer + hudud tariflari (begona tarifli pochtani bu kuryerga
    o'tkazish ham shunga bog'liq). Kuryer yangi bo'lsin: pochtasiz, kassasi 0
    va yaqinda (sessiya muddati ichida) akkauntiga hech kim kirmagan.
  </>,
  <>
    <b>Akkaunt yarating</b> va shu kuryerni tanlang. API kalit bir marta
    ko'rsatiladi — kompaniyaga xavfsiz kanal orqali bering.
  </>,
  <>
    <b>IP cheklovi</b> (ixtiyoriy) — kompaniya chiquvchi IP manzillarini
    bersa, kiriting.
  </>,
  <>
    <b>Sinov</b> — kompaniya <Code>GET /carrier/ping</Code> bilan kalitni
    tekshiradi; sinov pochtasini jo'nating: skan → sotildi → kassada kirim.
  </>,
  <>
    <b>Ish</b> — pochtalarni shu kuryerga oddiy kuryerga jo'natilgandek
    jo'nating; qaytarish pochtasini markaz qabul qiladi.
  </>,
  <>
    <b>Naqd</b> — kompaniya topshirganda kuryer kassasidan to'lov qabul
    qiling (smena ochiq bo'lishi shart).
  </>,
];

/**
 * AKKAUNTLAR — tashqi kompaniyalar ro'yxati.
 *
 * Bu bo'limda akkaunt tanlagich (Segmented) yo'q: jadvalning o'zi ro'yxat,
 * kompaniya havolasi akkauntni tanlaydi.
 */
export const CarrierAccountsTab = ({ accounts, onCreate, onOpen }: Props) => {
  const title = (
    <CardTitle
      icon={<Cable className="h-4 w-4" />}
      extra={
        accounts.length > 0 ? (
          <Pill tone="neutral" className="tabular-nums">
            {accounts.length} ta
          </Pill>
        ) : undefined
      }
    >
      Carrier akkauntlari
    </CardTitle>
  );

  if (accounts.length === 0) {
    return (
      <CarrierCard title={title}>
        <EmptyState
          icon={<Cable />}
          title="Carrier akkauntlari hali yo'q"
          className="!pt-8 !pb-6"
          action={
            <Button
              type="primary"
              size="large"
              icon={<Plus className="size-4" />}
              onClick={onCreate}
            >
              Akkaunt yaratish
            </Button>
          }
        />
        <div className="mt-2 rounded-bp-in border border-bp-border bg-bp-card-2 px-4 py-3.5">
          <h3 className="m-0 mb-3 text-sm font-bold text-bp-text">Ulanish tartibi</h3>
          <StepList items={CONNECT_STEPS} />
        </div>
      </CarrierCard>
    );
  }

  return (
    <CarrierCard
      title={title}
      extra={
        <Button type="primary" icon={<Plus className="size-4" />} onClick={onCreate}>
          Yangi akkaunt
        </Button>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Alert
          type="info"
          showIcon
          message="Tashqi kompaniya BeePost'da bitta kuryer bo'lib ishlaydi"
          description={
            <>
              Pochtalar unga oddiy kuryerga jo'natilgandek jo'natiladi. Kompaniya
              dasturchilari <Code>/api/v1/carrier/*</Code> ga{" "}
              <Code>X-Api-Key</Code> bilan murojaat qiladi: QR skan, natija
              (sotildi, qisman sotildi, bekor qilindi), bekor qilingan
              posilkalarni qaytarish va kassa. Sotuv
              puli shu kuryer kassasiga yoziladi — naqdni xodim oddiy kuryer
              kassasi orqali qabul qiladi.
            </>
          }
        />

        <div className="md:overflow-x-auto">
          <Table<CarrierAccount>
            rowKey="id"
            size="small"
            dataSource={accounts}
            pagination={false}
            columns={[
              {
                title: "Kompaniya",
                key: "name",
                onCell: dataCell("Kompaniya"),
                render: (_: unknown, a) => (
                  <div className="flex flex-col items-start leading-5">
                    <Button
                      type="link"
                      className="!h-auto !p-0 !font-semibold"
                      onClick={() => onOpen(a)}
                    >
                      {a.name}
                    </Button>
                    <small className="text-xs tabular-nums text-bp-muted">
                      yaratilgan {formatDate(a.created_at)}
                    </small>
                  </div>
                ),
              },
              {
                title: "Bog'langan kuryer",
                key: "courier",
                onCell: dataCell("Bog'langan kuryer"),
                render: (_: unknown, a) =>
                  a.courier ? (
                    <div className="flex flex-col leading-5">
                      <span className="font-medium text-bp-text">{a.courier.name}</span>
                      <small className="text-xs tabular-nums text-bp-muted">
                        {a.courier.phone_number}
                      </small>
                    </div>
                  ) : (
                    <span className="text-bp-faint">—</span>
                  ),
              },
              {
                title: "Kalit",
                key: "key",
                onCell: dataCell("Kalit"),
                render: (_: unknown, a) => <Code>{a.api_key_masked}</Code>,
              },
              {
                title: "IP cheklovi",
                key: "ip",
                onCell: dataCell("IP cheklovi"),
                render: (_: unknown, a) => {
                  const count = ipRules(a).length;
                  return count ? (
                    `${count} ta qoida`
                  ) : (
                    <span className="text-bp-muted">
                      cheklov yo'q
                    </span>
                  );
                },
              },
              {
                title: "Holat",
                key: "state",
                onCell: dataCell("Holat"),
                render: (_: unknown, a) => (
                  <div>
                    <StatusTag account={a} />
                    {accountState(a) === "courier_blocked" && (
                      <div className="mt-1 text-xs text-bp-muted">
                        so'rovlar 403 oladi
                      </div>
                    )}
                    {/* Sukut o'chiq — faqat yoqilganda ko'rinadi (jadval to'lmasin). */}
                    {isRollbackEnabled(a) && (
                      <div className="mt-1 text-xs text-bp-muted">
                        rollback yoqilgan
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: "Oxirgi so'rov",
                key: "last",
                onCell: dataCell("Oxirgi so'rov"),
                render: (_: unknown, a) =>
                  a.last_used_at ? (
                    <div className="flex flex-col leading-5 tabular-nums">
                      <span>{formatDate(a.last_used_at)}</span>
                      <small className="text-xs text-bp-muted">
                        {formatTime(a.last_used_at)}
                      </small>
                    </div>
                  ) : (
                    <span className="text-bp-muted">
                      {NO_REQUEST_TEXT}
                    </span>
                  ),
              },
            ]}
          />
        </div>
      </div>
    </CarrierCard>
  );
};

export default CarrierAccountsTab;
