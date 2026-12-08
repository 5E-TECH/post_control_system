import { memo, useEffect, useState } from "react";
import { Modal, Pagination } from "antd";
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Phone,
  Receipt,
  RotateCcw,
  Send,
  Store,
  User,
  X,
  XCircle,
} from "../../../shared/ui/icons";
import { Button, PageHeader, TONE_SOFT } from "../../../shared/ui/bp";
import {
  useExtraCost,
  type ExtraCostRequest,
  type ExtraCostStatus,
} from "../../../shared/api/hooks/useExtraCost";
import { useApiNotification } from "../../../shared/hooks/useApiNotification";
import ProofMedia from "../../../shared/components/ProofMedia";
import ProofPicker from "../../../shared/components/ProofPicker";
import ProofCountdown from "../../../shared/components/ProofCountdown";

type TabKey = ExtraCostStatus | "";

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

/*
 * «Okean» bo'laklari (dizayn «CourierExtraCost»): to'q sariq — kuryerdan
 * ish talab qiladigan (isbot), qahrabo — marketdan javob kutilayotgan.
 */
const ORANGE_BOX =
  "rounded-bp-card border border-orange-700 bg-orange-100 text-orange-800 dark:border-orange-500/50 dark:bg-orange-500/15 dark:text-orange-300";
const AMBER_BOX =
  "rounded-bp-card border border-amber-700 bg-amber-100 text-amber-800 dark:border-amber-500/50 dark:bg-amber-500/15 dark:text-amber-300";
const AMBER_FG = "text-amber-700 dark:text-amber-300";
const META = "flex items-center gap-1";
const NOTE =
  "flex items-start gap-1.5 rounded-bp-seg px-2.5 py-2 text-xs leading-[1.4]";
/**
 * Teskari sanoq yorlig'i rangli blok ichida turganda — karta fonida
 * (dizayndagidek; sanoq yorlig'i qatordagi oxirgi `span`).
 */
const ON_TINT = "[&>span:last-child]:bg-bp-card";
/** Isbot oynasi pastki qatori: telefonda tugmalar ustma-ust, to'liq enli. */
const ATTACH_FOOTER =
  "[&_.ant-btn]:font-semibold max-md:flex max-md:flex-col-reverse max-md:gap-2 max-md:[&_.ant-btn]:m-0! max-md:[&_.ant-btn]:h-12! max-md:[&_.ant-btn]:w-full max-md:[&_.ant-btn]:text-[15px]!";

/** Har bir holat uchun kuryerga TUSHUNARLI matn va rang. */
const statusView = (s: ExtraCostStatus) => {
  switch (s) {
    case "awaiting_proof":
      return {
        text: "Isbot kutilmoqda",
        cls: TONE_SOFT.orange,
        icon: <Camera className="size-[13px] shrink-0" />,
      };
    case "pending":
      return {
        text: "Market tasdiqlashini kutmoqda",
        cls: TONE_SOFT.amber,
        icon: <Clock className="size-[13px] shrink-0" />,
      };
    case "approved":
      // ⚠️ "To'landi" EMAS. Tizimda kuryerga naqd berish endpointi yo'q —
      // to'lov kassa qarzini kamaytirish orqali bo'ladi. Noto'g'ri so'z
      // kuryerni kassaga "pulimni bering" deb yuborardi.
      return {
        text: "Tasdiqlandi — hisobingizga o'tkazildi",
        cls: TONE_SOFT.emerald,
        icon: <CheckCircle2 className="size-[13px] shrink-0" />,
      };
    case "rejected":
      return {
        text: "Rad etildi",
        cls: TONE_SOFT.red,
        icon: <XCircle className="size-[13px] shrink-0" />,
      };
    case "void":
      return {
        text: "Bekor bo'ldi",
        cls: TONE_SOFT.zinc,
        icon: <RotateCcw className="size-[13px] shrink-0" />,
      };
    case "reversed":
      return {
        text: "Teskari qaytarildi",
        cls: TONE_SOFT.zinc,
        icon: <RotateCcw className="size-[13px] shrink-0" />,
      };
  }
};

/**
 * KURYER — O'Z XARAJAT SO'ROVLARI VA HOLATLARI.
 *
 * ⚠️ NEGA BU SAHIFA MUHIM. Kuryerga Telegram orqali xabar yuborishning
 * hech qanday yo'li YO'Q (`telegram_id` faqat market va operatorga
 * to'ldiriladi, WebSocket gateway esa o'lik kod). Ya'ni "qaroringiz tayyor"
 * degan xabar KUZATILADIGAN yagona joy — shu sahifa va asosiy ekrandagi
 * banner.
 *
 * ⚠️ ENG MUHIM AMAL — «Isbot biriktirish». Busiz "isbotsiz davom etish"
 * TUZOQ edi: so'rov `awaiting_proof` da qolib, 24 soatdan keyin bekor
 * bo'lardi va kuryer pulini butunlay yo'qotardi.
 */
const CourierExtraCostRequests = () => {
  const [tab, setTab] = useState<TabKey>("");
  const [page, setPage] = useState(1);
  const [attaching, setAttaching] = useState<ExtraCostRequest | null>(null);
  const [attachIds, setAttachIds] = useState<string[]>([]);
  const [attachBusy, setAttachBusy] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);

  const { handleSuccess, handleApiError } = useApiNotification();
  const { getCourierRequests, getCourierCounts, attachProof, markSeen } =
    useExtraCost();

  const { data: counts } = getCourierCounts();
  const needProof = Number(counts?.awaiting_proof ?? 0);

  const { data, isLoading, isFetching, refetch } = getCourierRequests({
    status: tab || undefined,
    page,
    limit: PAGE_SIZE,
  });

  // Sahifa ochilishi = kuryer qarorlarni ko'rdi. Banner shu bilan yopiladi.
  useEffect(() => {
    markSeen.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const items: ExtraCostRequest[] = data?.items ?? [];
  const total = Number(data?.total ?? 0);

  /**
   * TELEFON SOATINING OG'ISHI.
   *
   * ⚠️ Teskari sanoq SERVER vaqtida yurishi kerak: muddatni CRON belgilaydi.
   * Arzon Android telefonlarda soat bir necha soatga adashishi odatiy hol —
   * og'ishsiz kuryer "6 soat bor" deb ko'rib turganda so'rov allaqachon
   * bekor bo'lgan bo'lardi.
   *
   * `server_now` har so'rovda yangilanadi, ya'ni og'ish o'zi to'g'rilanadi.
   */
  const clockOffsetMs = data?.server_now
    ? Number(data.server_now) - Date.now()
    : 0;

  /** Eng yaqin muddat — bannerda ko'rsatish uchun. */
  const nearestDeadlineAt = items
    .filter((r) => r.status === "awaiting_proof")
    .reduce<number | null>(
      (min, r) =>
        min === null || Number(r.created_at) < min ? Number(r.created_at) : min,
      null,
    );

  // ⚠️ JAMI IKKIGA BO'LINDI.
  //
  // Avval bitta "Tasdiq kutilmoqda" raqami bor edi va u `awaiting_proof`
  // summalarini ham qo'shib hisoblardi — ya'ni kuryer marketga UMUMAN
  // yuborilmagan pulni ham "kutmoqda" deb ko'rardi. Ikkisi butunlay boshqa
  // holat: biri MENDAN ish talab qiladi, ikkinchisi marketdan.
  const pendingTotal = Number(data?.pending_total ?? 0);
  const awaitingTotal = Number(data?.awaiting_total ?? 0);

  const TABS: { key: TabKey; label: string; badge?: number }[] = [
    { key: "", label: "Hammasi" },
    { key: "awaiting_proof", label: "Isbot kerak", badge: needProof },
    { key: "pending", label: "Kutilmoqda" },
    { key: "approved", label: "Tasdiqlangan" },
    { key: "rejected", label: "Rad etilgan" },
  ];

  const openAttach = (r: ExtraCostRequest) => {
    setAttaching(r);
    setAttachIds([]);
  };

  const submitAttach = () => {
    if (!attaching || !attachIds.length) return;
    attachProof.mutate(
      { id: attaching.id, proof_ids: attachIds },
      {
        onSuccess: () => {
          handleSuccess(
            `#${attaching.order_number} — isbot yuborildi, market ko'rib chiqadi`,
          );
          setAttaching(null);
          setAttachIds([]);
          void refetch();
        },
        onError: (e) => handleApiError(e, "Isbot biriktirilmadi"),
      },
    );
  };

  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
      <PageHeader
        icon={<Receipt />}
        title="Qo'shimcha xarajatlarim"
        subtitle="Yuborgan so'rovlaringiz va ularning holati"
      />

      {/* Holat bloklari — kompyuterda yonma-yon; ikkisi ham bo'lmasa joy olmaydi */}
      <div className="grid gap-3 empty:hidden lg:grid-cols-2 lg:gap-4">
        {/* ⚠️ ENG TEPADA — ISH TALAB QILADIGANI. Isbot biriktirilmasa pul
            butunlay yo'qoladi, shuning uchun u "kutilmoqda"dan muhimroq. */}
        {needProof > 0 && (
          <button
            type="button"
            onClick={() => {
              setTab("awaiting_proof");
              setPage(1);
            }}
            className={`bp-focus flex w-full cursor-pointer items-start gap-3 p-3.5 text-left ${ORANGE_BOX}`}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-bp-card">
              <Camera className="size-[18px]" />
            </span>
            <div className="flex flex-col gap-1">
              <div className="text-sm font-bold">
                {needProof} ta so'rovga isbot kerak
                {awaitingTotal > 0 && ` — ${money(awaitingTotal)}`}
              </div>
              <div className="text-xs leading-[1.45]">
                Isbot biriktirmasangiz bu so'rovlar marketga yuborilmaydi va
                bekor bo'ladi.
              </div>
              {nearestDeadlineAt !== null && (
                <div className={`mt-0.5 flex items-center gap-2 text-xs ${ON_TINT}`}>
                  Eng yaqini:
                  <ProofCountdown
                    createdAt={nearestDeadlineAt}
                    clockOffsetMs={clockOffsetMs}
                    variant="banner"
                  />
                </div>
              )}
            </div>
          </button>
        )}

        {/* Kutilayotgan jami — marketga YUBORILGANLARI */}
        {pendingTotal > 0 && (
          <div className={`flex flex-col gap-1 p-3.5 ${AMBER_BOX}`}>
            <div className="text-xs">
              Tasdiq kutilmoqda
            </div>
            <div className="text-2xl font-bold tracking-[-0.02em] tabular-nums">
              {money(pendingTotal)}
            </div>
            <p className="text-xs leading-[1.45]">
              Bu summa market tasdiqlagandan keyin hisobingizga o'tkaziladi.
              Naqdni kassaga <b>to'liq</b> topshirasiz.
            </p>
          </div>
        )}
      </div>

      {/* Tablar — telefonda qatorga cho'zilib, ikki qatorga o'tadi */}
      <div
        role="tablist"
        aria-label="So'rov holati"
        className="flex flex-wrap gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key);
              setPage(1);
            }}
            className={`bp-focus flex h-10 flex-auto cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-bp-seg px-3 text-sm font-semibold transition md:flex-none ${
              tab === t.key
                ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                : "text-bp-muted hover:text-bp-text"
            }`}
          >
            {t.label}
            {!!t.badge && t.badge > 0 && (
              <span
                className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px] text-xs font-bold tabular-nums ${
                  tab === t.key
                    ? "bg-bp-brand-soft text-bp-brand-ink"
                    : "bg-bp-danger-fill text-white"
                }`}
              >
                {t.badge > 99 ? "99+" : t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className={`size-7 animate-spin ${AMBER_FG}`} />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-bp-card border border-dashed border-bp-border px-4 py-14 text-center text-sm text-bp-muted">
          {tab === "awaiting_proof"
            ? "Isbot kutayotgan so'rov yo'q"
            : "So'rov yo'q"}
        </div>
      ) : (
        <div className={`grid gap-3 transition-opacity lg:grid-cols-2 lg:items-start lg:gap-4 ${isFetching ? "opacity-60" : ""}`}>
          {items.map((r) => {
            const v = statusView(r.status);
            const needsProof = r.status === "awaiting_proof";
            return (
              <div
                key={r.id}
                className={`flex flex-col gap-2.5 rounded-bp-card border bg-bp-card p-3.5 text-bp-text shadow-bp-card md:px-4 ${
                  needsProof
                    ? "border-orange-700 dark:border-orange-500/60"
                    : "border-bp-border"
                }`}
              >
                {/* Qator 1 — buyurtma va summa, ostida holat */}
                <div className="flex flex-col items-start gap-1.5">
                  <div className="flex items-baseline justify-between gap-2.5 self-stretch">
                    <span className="text-[15px] font-bold tabular-nums">
                      #{r.order_number}
                    </span>
                    <div className={`whitespace-nowrap text-[17px] font-bold tabular-nums ${AMBER_FG}`}>
                      {money(r.amount)}
                    </div>
                  </div>
                  <span
                    className={`inline-flex min-h-6 max-w-full items-center gap-1 rounded-bp-seg px-2 py-0.5 text-xs font-semibold ${v.cls}`}
                  >
                    {v.icon}
                    {v.text}
                  </span>
                </div>

                {/* ⚠️ QAYSI MARKETNING buyurtmasi — kuryer kuniga
                    o'nlab marketning buyurtmasini tashiydi. */}
                <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs">
                  <span className={META}>
                    <Store className="size-[13px] shrink-0" />
                    <b>{r.market_name ?? "Market"}</b>
                  </span>
                  {r.customer_name && (
                    <span className={META}>
                      <User className="size-[13px] shrink-0" />
                      {r.customer_name}
                    </span>
                  )}
                  {r.customer_phone && (
                    // Telefonda bosish maydoni tepaga kengaygan (36 px).
                    <a
                      href={`tel:${r.customer_phone}`}
                      className={`${META} tabular-nums text-bp-info hover:underline max-md:-mt-3 max-md:min-h-9 max-md:items-end max-md:pb-1`}
                    >
                      <Phone className="size-[13px] shrink-0" />
                      {r.customer_phone}
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs tabular-nums text-bp-muted">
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
                  <span className={META}>
                    <Clock className="size-[13px] shrink-0" />
                    So'rov: {dayTime(r.created_at)}
                  </span>
                  {r.reviewed_at && (
                    <span className={META}>
                      <CheckCircle2 className="size-[13px] shrink-0" />
                      Qaror: {day(r.reviewed_at)}
                    </span>
                  )}
                </div>

                {/*
                  QANDAY TASDIQLANGANI — kuryer buni BILISHI kerak.

                  ⚠️ Avval izoh FAQAT `rejected` da ko'rsatilardi.
                  Ya'ni market javob bermagani uchun avtomatik
                  tasdiqlangan xarajat kuryerga oddiy «tasdiqlandi»
                  bo'lib ko'rinardi — u market ko'rib tasdiqladi deb
                  o'ylardi va nega ikki hafta kutganini bilmasdi.
                */}
                {r.status === "approved" &&
                  r.decision_mode === "auto_backstop" && (
                    <div className={`${NOTE} ${TONE_SOFT.amber}`}>
                      <Clock className="mt-px size-3.5 shrink-0" />
                      <span>
                        {r.review_note ||
                          "Market javob bermadi — avtomatik tasdiqlandi"}
                      </span>
                    </div>
                  )}

                {r.status === "approved" &&
                  r.decision_mode === "admin_override" && (
                    <div className={`${NOTE} ${TONE_SOFT.blue}`}>
                      <CheckCircle2 className="mt-px size-3.5 shrink-0" />
                      <span>
                        {r.review_note || "Admin tomonidan tasdiqlandi"}
                      </span>
                    </div>
                  )}

                {/* Rad etish sababi — kuryer buni BILISHI kerak */}
                {r.status === "rejected" && r.review_note && (
                  <div className={`${NOTE} ${TONE_SOFT.red}`}>
                    <AlertTriangle className="mt-px size-3.5 shrink-0" />
                    <span>{r.review_note}</span>
                  </div>
                )}

                {needsProof && (
                  <div className="rounded-bp-seg bg-orange-100 p-2.5 text-xs leading-[1.45] text-orange-800 dark:bg-orange-500/15 dark:text-orange-300">
                    <div className={`mb-1.5 flex items-center gap-2 ${ON_TINT}`}>
                      <span className="font-bold">Qolgan vaqt:</span>
                      <ProofCountdown
                        createdAt={r.created_at}
                        clockOffsetMs={clockOffsetMs}
                      />
                    </div>
                    Bu so'rov marketga <b>hali yuborilmagan</b> — isbot
                    biriktirilishi kerak. Biriktirilmasa so'rov bekor
                    bo'ladi; sotuvingizga ta'sir qilmaydi, faqat xarajat
                    to'lanmaydi.
                  </div>
                )}

                {r.proof_ids?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {r.proof_ids.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => setLightbox(`${r.id}/${pid}`)}
                        className="bp-focus size-14 cursor-zoom-in overflow-hidden rounded-bp-seg border border-bp-border bg-bp-sub"
                      >
                        <ProofMedia
                          requestId={r.id}
                          proofId={pid}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {needsProof && (
                  // Telefonda to'liq enli (48), kengroqda o'z enida.
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full md:h-11 md:w-auto md:self-start"
                    onClick={() => openAttach(r)}
                  >
                    <Camera />
                    Isbot biriktirish
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {total > PAGE_SIZE && (
        <div className="flex justify-center overflow-x-auto">
          <Pagination
            current={page}
            pageSize={PAGE_SIZE}
            total={total}
            showSizeChanger={false}
            onChange={setPage}
          />
        </div>
      )}

      {/* ISBOTNI KEYINROQ BIRIKTIRISH */}
      <Modal
        open={!!attaching}
        title={`#${attaching?.order_number ?? ""} — isbot biriktirish`}
        onCancel={() => setAttaching(null)}
        onOk={submitAttach}
        okText="Yuborish"
        cancelText="Bekor qilish"
        okButtonProps={{
          disabled: attachIds.length === 0 || attachBusy,
          loading: attachProof.isPending,
          icon: <Send className="size-4" />,
        }}
        classNames={{ footer: ATTACH_FOOTER }}
        destroyOnHidden
      >
        <div className="mb-3.5 flex flex-wrap items-center gap-2">
          <span className="text-sm text-bp-muted">
            Qolgan vaqt:
          </span>
          {/* Kuryer aynan shu yerda ishlaydi — sanoq ko'z oldida tursin. */}
          <ProofCountdown
            createdAt={attaching?.created_at}
            clockOffsetMs={clockOffsetMs}
            variant="banner"
          />
        </div>
        <p className="mb-3.5 text-sm leading-normal text-bp-muted">
          {money(attaching?.amount)} — isbot yuborilgandan keyin so'rov{" "}
          <b className="text-bp-text">{attaching?.market_name ?? "marketga"}</b> ko'rib chiqishga
          tushadi.
        </p>
        <ProofPicker
          onChange={setAttachIds}
          resetKey={attaching?.id}
          onBusyChange={setAttachBusy}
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
              className="max-h-[85vh] max-w-[90vw] rounded-bp-seg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default memo(CourierExtraCostRequests);
