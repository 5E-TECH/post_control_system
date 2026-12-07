import { memo, useMemo, useState } from "react";
import { Button, Input, Modal, Pagination } from "antd";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Phone,
  Receipt,
  Truck,
  User,
  X,
  XCircle,
} from "../../../shared/ui/icons";
import {
  EXTRA_COST_STATUS_LABEL,
  useExtraCost,
  type ExtraCostRequest,
  type ExtraCostStatus,
} from "../../../shared/api/hooks/useExtraCost";
import { useApiNotification } from "../../../shared/hooks/useApiNotification";
import ProofMedia from "../../../shared/components/ProofMedia";
import { PageHeader, TONE_SOFT } from "../../../shared/ui/bp";

type TabKey = "pending" | "overdue" | "approved" | "rejected";

const PAGE_SIZE = 20;

const money = (n?: number | null) =>
  `${Number(n ?? 0).toLocaleString("uz-UZ")} so'm`;

const day = (ts?: number | null) => {
  if (!ts) return "—";
  try {
    return new Date(Number(ts)).toLocaleDateString("uz-UZ", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "—";
  }
};

const dayTime = (ts?: number | null) => {
  if (!ts) return "—";
  try {
    return new Date(Number(ts)).toLocaleString("uz-UZ", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
};

/** Necha kun oldin — "muddati o'tgan"ni ko'z bilan ilg'ash uchun. */
const daysAgo = (ts?: number | null): number => {
  if (!ts) return 0;
  return Math.floor((Date.now() - Number(ts)) / 86_400_000);
};

/** Holat yorlig'i — «Okean» holat jadvali (`TONE_SOFT`). */
const statusChip: Record<ExtraCostStatus, string> = {
  awaiting_proof: TONE_SOFT.orange,
  pending: TONE_SOFT.amber,
  approved: TONE_SOFT.emerald,
  rejected: TONE_SOFT.red,
  void: TONE_SOFT.neutral,
  reversed: TONE_SOFT.neutral,
};

/*
 * «Okean» bo'laklari (dizayn «MkExtraCost» / «MkExtraCostMob»): qahrabo
 * (javob kutilayotgan) blok, kichik yorliq va kartadagi meta qator.
 */
const AMBER_BOX =
  "rounded-bp-card border border-amber-200 bg-amber-100 dark:border-amber-500/35 dark:bg-amber-500/15";
const AMBER_INK = "text-amber-800 dark:text-amber-300";
const AMBER_FG = "text-amber-600 dark:text-amber-300";
const PILL =
  "inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold";
const META = "inline-flex items-center gap-[5px]";
/** antd tugmasi — dizayndagi balandlik (telefonda 44). */
const ANT_BTN = "h-11! rounded-bp-ctl! px-4! font-semibold!";

/**
 * MARKET — QO'SHIMCHA XARAJAT SO'ROVLARI.
 *
 * ⚠️ Bu sahifa `market_id` ni HECH QAYERDAN olmaydi — u tokendan keladi.
 * `GET order/market/:id` da mavjud IDOR bor (market egaligini tekshirmaydi);
 * o'sha naqshni bu yerga ko'chirmaslik uchun marketni tanlash imkoniyati
 * umuman yo'q.
 *
 * ⚠️ `awaiting_proof` SO'ROVLAR BU YERDA UMUMAN YO'Q — ularni server
 * filtrlaydi. Bunday so'rov hali YUBORILMAGAN: kuryer isbotni keyin
 * biriktiradi. Avval ular ko'rinardi va "Tasdiqlash" tugmasi doim 409
 * qaytarardi (tasdiqlash darvozasi faqat `pending` ni qabul qiladi).
 */
const MarketExtraCostRequests = () => {
  const [tab, setTab] = useState<TabKey>("pending");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rejecting, setRejecting] = useState<ExtraCostRequest | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);

  const { handleSuccess, handleApiError } = useApiNotification();
  const { getMarketRequests, getMarketCounts, approve, reject, bulkApprove } =
    useExtraCost();

  const { data: counts } = getMarketCounts();
  const openCount = Number(counts?.open ?? 0);
  const overdueCount = Number(counts?.escalated ?? 0);
  const openAmount = Number(counts?.amount ?? 0);

  const { data, isLoading, isFetching, refetch } = getMarketRequests({
    status: tab === "overdue" ? undefined : (tab as ExtraCostStatus),
    escalated: tab === "overdue" ? "true" : undefined,
    page,
    limit: PAGE_SIZE,
  });

  const total = Number(data?.total ?? 0);

  /**
   * ⚠️ TASHQI KARGO (Elchi/LDG) SO'ROVLARI MARKETGA KO'RSATILMAYDI.
   *
   * Ular avval alohida tabda turardi, lekin market uchun bu faqat shovqin
   * edi: tasdiqlash talab qilmaydi, isbot ham yo'q (o'sha kuryerlar bizning
   * ilovadan foydalanmaydi), ya'ni market ko'rib hech narsa qila olmasdi.
   *
   * Tashqi kargo xarajatlariga ham xuddi shunday isbot/tasdiq oqimi
   * KEYINCHALIK qilinadi — o'shanda ular oddiy so'rovlar qatorida, shu
   * yerdagi tablarda ko'rinadi va alohida tab kerak bo'lmaydi.
   */
  const items: ExtraCostRequest[] = useMemo(() => {
    const all: ExtraCostRequest[] = data?.items ?? [];
    return all.filter((r) => r.decision_mode !== "external_auto");
  }, [data]);

  const isOpenTab = tab === "pending" || tab === "overdue";

  const TABS: { key: TabKey; label: string; badge?: number }[] = [
    { key: "pending", label: "Kutilmoqda", badge: openCount },
    { key: "overdue", label: "Muddati o'tgan", badge: overdueCount },
    { key: "approved", label: "Tasdiqlangan" },
    { key: "rejected", label: "Rad etilgan" },
    // ⚠️ "Narx pasaytirilgan" va "Tashqi kargo" TABLARI ATAYLAB YO'Q.
    //
    // Narx pasaytirish (dona o'zgarmasdan narx tushirilishi)
    // `extra_cost_request` yozuvi YARATMAYDI — u kassaga ham tegmaydi,
    // shuning uchun tasdiqlangan so'rov sifatida yozilsa rekonsiliatsiya
    // invarianti I1 buzilardi. U activity-log'dagi `hidden_price_cut` da.
    //
    // Tashqi kargo esa market uchun shovqin edi: tasdiq talab qilmaydi,
    // isboti yo'q, market ko'rib hech narsa qila olmasdi.
    //
    // Doim bo'sh yoki amal talab qilmaydigan tab "hammasi joyida" degan
    // noto'g'ri xulosaga olib boradi.
  ];

  const switchTab = (key: TabKey) => {
    setTab(key);
    setPage(1);
    setSelected(new Set());
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const selectableIds = items
    .filter((r) => r.status === "pending")
    .map((r) => r.id);
  const allSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));

  const onApprove = (r: ExtraCostRequest) =>
    approve.mutate(r.id, {
      onSuccess: () => {
        handleSuccess(`#${r.order_number} — ${money(r.amount)} tasdiqlandi`);
        void refetch();
      },
      onError: (e) => handleApiError(e, "Tasdiqlashda xatolik"),
    });

  const onReject = () => {
    if (!rejecting) return;
    reject.mutate(
      { id: rejecting.id, review_note: rejectNote },
      {
        onSuccess: () => {
          handleSuccess(`#${rejecting.order_number} — rad etildi`);
          setRejecting(null);
          setRejectNote("");
          void refetch();
        },
        onError: (e) => handleApiError(e, "Rad etishda xatolik"),
      },
    );
  };

  const onBulk = () =>
    bulkApprove.mutate([...selected], {
      onSuccess: (res: unknown) => {
        const body = res as {
          data?: { approved?: number; skipped?: unknown[] };
          approved?: number;
          skipped?: unknown[];
        };
        const d = body?.data ?? body;
        handleSuccess(
          `${d?.approved ?? 0} ta tasdiqlandi` +
            (d?.skipped?.length ? `, ${d.skipped.length} tasi o'tmadi` : ""),
        );
        setSelected(new Set());
        void refetch();
      },
      onError: (e) => handleApiError(e, "Tasdiqlashda xatolik"),
    });

  const emptyText =
    tab === "pending"
      ? "Hozircha tasdiq kutayotgan xarajat yo'q"
      : tab === "overdue"
        ? "Muddati o'tgan so'rov yo'q — barchasiga o'z vaqtida javob berilgan"
        : "So'rov yo'q";

  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* ─────────── Sarlavha ─────────── */}
      <PageHeader
        icon={<Receipt />}
        title="Qo'shimcha xarajatlar"
        subtitle="Kuryerlar yozgan xarajatlarni ko'rib chiqing — tasdiqlanmaguncha pul hisobdan yechilmaydi"
      />

      {/* ─────────── Qisqacha holat ─────────── */}
      {(openCount > 0 || overdueCount > 0) && (
        <div className="grid gap-2.5 md:grid-cols-2 md:gap-4">
          <div className={`flex flex-col gap-1 px-[18px] py-4 ${AMBER_BOX} ${AMBER_INK}`}>
            <div className="text-xs">
              Javobingizni kutmoqda
            </div>
            <div className="text-[22px] font-bold leading-tight tabular-nums">
              {openCount} ta · {money(openAmount)}
            </div>
          </div>
          {overdueCount > 0 && (
            <div className="flex flex-col gap-1 rounded-bp-card border border-bp-danger-line bg-bp-bad-soft px-[18px] py-4 text-bp-bad">
              <div className="text-xs">
                Muddati o'tgan
              </div>
              <div className="text-[22px] font-bold leading-tight tabular-nums">
                {overdueCount} ta
              </div>
              <p className="m-0 text-xs leading-snug">
                Javob berilmasa bu so'rovlar avtomatik tasdiqlanadi.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ─────────── Tablar ─────────── telefonda 2 × 2 */}
      <div
        role="tablist"
        aria-label="So'rov holati"
        className="grid grid-cols-2 gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 md:flex md:flex-wrap md:self-start"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => switchTab(t.key)}
            className={`bp-focus flex h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-2.5 text-sm font-semibold transition md:h-9 md:px-3.5 ${
              tab === t.key
                ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                : "text-bp-muted hover:text-bp-text"
            }`}
          >
            {t.label}
            {!!t.badge && t.badge > 0 && (
              <span
                className={`inline-flex h-[18px] min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums text-white ${
                  tab === t.key
                    ? "bg-amber-700"
                    : "bg-bp-danger-fill"
                }`}
              >
                {t.badge > 99 ? "99+" : t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ─────────── Bulk panel ─────────── */}
      {isOpenTab && selectableIds.length > 0 && (
        <div className={`flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 px-3.5 py-1.5 md:px-4 md:py-2.5 ${AMBER_BOX}`}>
          <label className={`flex min-h-11 cursor-pointer items-center gap-2.5 text-sm md:min-h-8 ${AMBER_INK}`}>
            <input
              type="checkbox"
              className="size-[22px] shrink-0 cursor-pointer accent-amber-600 md:size-5"
              checked={allSelected}
              onChange={() =>
                setSelected(allSelected ? new Set() : new Set(selectableIds))
              }
            />
            {selected.size > 0
              ? `${selected.size} ta tanlandi`
              : "Hammasini tanlash"}
          </label>
          {selected.size > 0 && (
            <div className="grid basis-full grid-cols-2 gap-2 max-md:mb-2 md:flex md:basis-auto">
              <Button size="small" className={`${ANT_BTN} md:h-[34px]! md:px-3!`} onClick={() => setSelected(new Set())}>
                Bekor qilish
              </Button>
              <Button
                size="small"
                type="primary"
                className={`${ANT_BTN} md:h-[34px]! md:px-3.5!`}
                loading={bulkApprove.isPending}
                onClick={onBulk}
              >
                Tasdiqlash ({selected.size})
              </Button>
            </div>
          )}
        </div>
      )}

      {/* ─────────── Ro'yxat ─────────── */}
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-bp-brand" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-bp-card border border-dashed border-bp-border px-6 py-14 text-center text-sm text-bp-muted">
          {emptyText}
        </div>
      ) : (
        <div className={`grid gap-3 transition-opacity ${isFetching ? "opacity-60" : ""}`}>
          {items.map((r) => {
            const atLimit = r.limit_max > 0 && r.amount >= r.limit_max;
            const overdue = !!r.escalated_at;
            const waited = daysAgo(r.created_at);
            return (
              <div
                key={r.id}
                className={`flex flex-col gap-3 rounded-bp-card border bg-bp-card p-3.5 text-bp-text shadow-bp-card md:px-5 md:py-[18px] ${
                  overdue
                    ? "border-bp-danger-line"
                    : "border-bp-border"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-[1_1_100%] items-start md:flex-1 md:gap-3">
                    {isOpenTab && r.status === "pending" && (
                      // Telefonda bosish maydoni 40 × 40.
                      <label className="flex size-10 shrink-0 cursor-pointer items-start md:size-auto md:pt-0.5">
                        <input
                          type="checkbox"
                          aria-label="Tanlash"
                          checked={selected.has(r.id)}
                          onChange={() => toggle(r.id)}
                          className="size-[22px] shrink-0 cursor-pointer accent-amber-600 md:size-5"
                        />
                      </label>
                    )}
                    <div className="flex min-w-0 flex-col gap-2">
                      {/* Qator 1 — buyurtma va holat */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-bold tabular-nums">
                          #{r.order_number}
                        </span>
                        <span
                          className={`${PILL} ${statusChip[r.status]}`}
                        >
                          {EXTRA_COST_STATUS_LABEL[r.status]}
                        </span>
                        {overdue && (
                          <span className={`${PILL} bg-bp-bad-soft text-bp-bad`}>
                            <AlertTriangle className="size-3" />
                            Muddati o'tgan
                          </span>
                        )}
                      </div>

                      {/* Qator 2 — KIM va QAYERGA (band 2); telefonda ustma-ust */}
                      <div className="flex flex-col items-start gap-1.5 text-[13px] md:flex-row md:flex-wrap md:gap-x-[18px]">
                        <span className={META}>
                          <User className="size-[13px] shrink-0 text-bp-faint" />
                          Kuryer: <b>{r.courier_name ?? "—"}</b>
                        </span>
                        {r.customer_name && (
                          <span className={META}>
                            <User className="size-[13px] shrink-0 text-bp-faint" />
                            Mijoz: {r.customer_name}
                          </span>
                        )}
                        {r.customer_phone && (
                          <a
                            href={`tel:${r.customer_phone}`}
                            className={`${META} tabular-nums text-bp-info hover:underline max-md:h-10 max-md:gap-1.5 max-md:rounded-bp-pill max-md:bg-bp-sub max-md:px-3.5 max-md:font-semibold`}
                          >
                            <Phone className="size-[13px] shrink-0" />
                            {r.customer_phone}
                          </a>
                        )}
                      </div>

                      {/* Qator 3 — manzil va sanalar */}
                      <div className="flex flex-wrap gap-x-[18px] gap-y-1.5 text-xs text-bp-muted">
                        <span className={META}>
                          <Truck className="size-[13px] shrink-0" />
                          {r.where_deliver === "center"
                            ? "Markazga"
                            : "Uyga yetkazish"}
                        </span>
                        {(r.region_name || r.district_name) && (
                          <span className={META}>
                            <MapPin className="size-[13px] shrink-0" />
                            {[r.region_name, r.district_name]
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                        )}
                        <span className={META}>
                          <Calendar className="size-[13px] shrink-0" />
                          Sotuv: {day(r.order_action_at)}
                        </span>
                        <span className={`${META} tabular-nums`}>
                          <Clock className="size-[13px] shrink-0" />
                          So'rov: {dayTime(r.created_at)}
                          {r.status === "pending" && waited >= 1 && (
                            <b
                              className={
                                waited >= 5
                                  ? "text-bp-bad"
                                  : "text-bp-text"
                              }
                            >
                              ({waited} kun kutmoqda)
                            </b>
                          )}
                        </span>
                      </div>

                      {/* Qator 4 — pul konteksti */}
                      <div className="text-xs text-bp-muted">
                        Buyurtma {money(r.order_total_price)} · kuryer tarifi{" "}
                        {money(r.courier_tariff_snapshot)} · ruxsat etilgan
                        maksimum <b className="text-bp-text">{money(r.limit_max)}</b>
                      </div>

                      {r.reason && (
                        <p className="m-0 text-[13px]">
                          Sabab: {r.reason}
                        </p>
                      )}
                      {r.review_note && (
                        <p className="m-0 text-[13px] text-bp-muted">
                          Izoh: {r.review_note}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Summa — telefonda matn ostida, belgilash katakchasi kengligicha surilgan */}
                  <div
                    className={`flex flex-wrap items-baseline gap-x-2.5 gap-y-1 md:flex-col md:items-end md:text-right ${
                      isOpenTab && r.status === "pending" ? "max-md:pl-10" : ""
                    }`}
                  >
                    <div className={`whitespace-nowrap text-xl font-bold tabular-nums ${AMBER_FG}`}>
                      {money(r.amount)}
                    </div>
                    {atLimit && (
                      <div className={`flex items-center gap-1 text-xs ${AMBER_FG}`}>
                        <AlertTriangle className="size-3" />
                        maksimumga teng
                      </div>
                    )}
                  </div>
                </div>

                {/* Dublikat isbot — qizil signal */}
                {r.dup_proof_count > 1 && (
                  <div className="flex items-center gap-2 rounded-bp-in bg-bp-bad-soft px-3 py-2 text-xs text-bp-bad">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    Bu isbot yana {r.dup_proof_count - 1} ta so'rovda
                    ishlatilgan
                  </div>
                )}

                {/* Isbot — rasm yoki video */}
                {r.proof_ids?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {r.proof_ids.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => setLightbox(`${r.id}/${pid}`)}
                        className="bp-focus size-[72px] cursor-zoom-in overflow-hidden rounded-bp-in border border-bp-border bg-bp-sub md:size-16"
                      >
                        <ProofMedia
                          requestId={r.id}
                          proofId={pid}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-bp-faint">
                    Isbot biriktirilmagan
                  </div>
                )}

                {/* Amallar — FAQAT `pending`. `awaiting_proof` bu yerga
                    umuman tushmaydi, qolgan holatlar esa yakunlangan. */}
                {r.status === "pending" && (
                  <div className="grid grid-cols-2 gap-2.5 md:flex">
                    <Button
                      type="primary"
                      className={`${ANT_BTN} border-0! bg-bp-ok! text-bp-card! shadow-none! hover:bg-bp-ok/90! md:h-[38px]!`}
                      icon={<CheckCircle2 className="size-4" />}
                      loading={approve.isPending}
                      onClick={() => onApprove(r)}
                    >
                      Tasdiqlash
                    </Button>
                    <Button
                      danger
                      className={`${ANT_BTN} md:h-[38px]!`}
                      icon={<XCircle className="size-4" />}
                      onClick={() => {
                        setRejecting(r);
                        setRejectNote("");
                      }}
                    >
                      Rad etish
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Sahifalash — market kuniga yuzlab so'rov ko'rishi mumkin */}
      {total > PAGE_SIZE && (
        <div className="flex justify-center overflow-x-auto">
          <Pagination
            current={page}
            pageSize={PAGE_SIZE}
            total={total}
            showSizeChanger={false}
            onChange={(p) => {
              setPage(p);
              setSelected(new Set());
            }}
          />
        </div>
      )}

      {/* Rad etish — SABAB MAJBURIY */}
      <Modal
        open={!!rejecting}
        title={`#${rejecting?.order_number ?? ""} — rad etish`}
        onCancel={() => setRejecting(null)}
        onOk={onReject}
        okText="Rad etish"
        cancelText="Bekor qilish"
        okButtonProps={{
          danger: true,
          disabled: rejectNote.trim().length < 3,
          loading: reject.isPending,
        }}
      >
        <p className="mb-3 text-sm leading-normal text-bp-muted">
          Kuryer sababni ko'radi — aks holda u xuddi shu xatoni takrorlaydi.
        </p>
        <Input.TextArea
          rows={3}
          value={rejectNote}
          onChange={(e) => setRejectNote(e.target.value)}
          placeholder="Masalan: chek rasmida summa ko'rinmayapti"
        />
      </Modal>

      {/* Isbot lightbox — rasm ham, video ham */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            className="bp-focus absolute right-4 top-4 flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/20 text-white transition-colors hover:bg-white/30"
            onClick={() => setLightbox(null)}
          >
            <X className="size-5" />
          </button>
          <div onClick={(e) => e.stopPropagation()}>
            <ProofMedia
              requestId={lightbox.split("/")[0]}
              proofId={lightbox.split("/")[1]}
              variant="full"
              className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default memo(MarketExtraCostRequests);
