import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Modal, message } from "antd";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Ban,
  Building2,
  CheckCircle,
  ChevronRight,
  Home,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  QrCode,
  RotateCcw,
  Search,
  Store,
  Wallet,
  X,
} from "../../shared/ui/icons";
import { Button, Card, EmptyState, Pill, Segmented } from "../../shared/ui/bp";
import {
  MARKETPLACE_REJECT_REASONS,
  useMarketplaceAvailable,
  useMarketplaceScan,
  type MarketplaceRejectReason,
  type MarketplaceScanOutcome,
} from "../../shared/api/hooks/useMarketplaceScan";

const money = (v: number | null | undefined) =>
  typeof v === "number" ? v.toLocaleString("ru-RU") : "—";

/** Backend xato kontrakti: `{message, error}` — ikkisi ham STRING. */
const errText = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data
    ?.message ?? fallback;

const errStatus = (e: unknown): number | undefined =>
  (e as { response?: { status?: number } })?.response?.status;

/**
 * Circuit breaker ochilganda server 503 va «N soniyadan keyin» qaytaradi.
 *
 * Xato kontrakti maydonlarni tekislaydi (`{message, error}` — faqat
 * STRING), shuning uchun soniya MATNDAN olinadi. Topilmasa — breaker'ning
 * sovish davri (60 s) zaxira sifatida ishlatiladi.
 */
const PAUSE_FALLBACK_SEC = 60;
const pauseSecondsFrom = (e: unknown): number | null => {
  if (errStatus(e) !== 503) return null;
  const m = /(\d+)\s*soniya/.exec(errText(e, ""));
  return m ? Number(m[1]) : PAUSE_FALLBACK_SEC;
};

/** `+998 90 123 45 67` ko'rinishi — «Tashqi saytlar» oqimidagi bilan bir xil. */
const prettyPhone = (raw: string): string => {
  const d = raw.replace(/\D/g, "");
  if (d.length === 9)
    return `+998 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(
      7,
    )}`;
  if (d.length === 12 && d.startsWith("998"))
    return `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(
      8,
      10,
    )} ${d.slice(10)}`;
  return raw;
};

/* ─────────────────────── OVOZLI SIGNAL ───────────────────────
 * Operator ekranga qaramaydi — qo'lida skaner, ko'zi qutida. «Tashqi
 * saytlar» oqimida allaqachon shunday: muvaffaqiyatda «bip», xatoda
 * boshqa ovoz. O'SHA ikki fayl qayta ishlatiladi, yangisi qo'shilmaydi.
 */
const BASE_URL = import.meta.env.BASE_URL || "/";
let successAudio: HTMLAudioElement | null = null;
let errorAudio: HTMLAudioElement | null = null;

if (typeof window !== "undefined") {
  try {
    successAudio = new Audio(`${BASE_URL}sound/beep.mp3`);
    successAudio.volume = 0.8;
    successAudio.load();

    errorAudio = new Audio(`${BASE_URL}sound/error.mp3`);
    errorAudio.volume = 1.0;
    errorAudio.load();
  } catch {
    /* ovozsiz ishlayveradi */
  }
}

const playSuccessSound = () => {
  try {
    if (successAudio) {
      successAudio.currentTime = 0;
      successAudio.play().catch(() => {});
    }
  } catch {
    /* ignore */
  }
};

const playErrorSound = () => {
  try {
    if (errorAudio) {
      errorAudio.currentTime = 0;
      errorAudio.play().catch(() => {});
    }
  } catch {
    /* ignore */
  }
};

/**
 * ⚠️ `crypto.randomUUID` HTTPS yoki localhost'dagina bor. Planshet HTTP
 * orqali ochilsa u `undefined` bo'ladi va qabul qilish butunlay ishlamay
 * qolardi — shuning uchun zaxira.
 */
const newIdempotencyKey = (): string => {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  (c?.getRandomValues
    ? c.getRandomValues.bind(c)
    : (arr: Uint8Array) => {
        for (let i = 0; i < arr.length; i++)
          arr[i] = Math.floor(Math.random() * 256);
        return arr;
      })(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(
    16,
    20,
  )}-${h.slice(20)}`;
};

/**
 * MARKETPLACE QABUL EKRANI — operatorning kundalik ishi.
 *
 * ⚠️ HOLAT SERVERDA. Skanerlangan posilkalar ro'yxati brauzerda emas,
 * `marketplace_parcel` jadvalida yashaydi. Planshet o'chsa yoki sahifa
 * yangilansa, operator o'nlab posilkani qaytadan skanerlamaydi — ochiq
 * sessiya qayta tiklanadi.
 *
 * ⚠️ KO'RINISH «Tashqi saytlar» oqimi bilan BIR XIL. Operator kuniga
 * ikkalasida ham ishlaydi; boshqacha ekran uni sekinlashtiradi va xatoga
 * olib keladi. Shuning uchun bu yerda antd jadvali emas — o'sha oqimdagi
 * karta-ro'yxat, pulsatsiyalovchi skaner kartasi va ovozli signal.
 */
type Props = {
  /** Tashqi ro'yxatdan tanlangan ulanish (ichki rejim). */
  slug?: string;
  /** Ichki rejimda «Orqaga» — ro'yxatga qaytaradi, marshrutga EMAS. */
  onBack?: () => void;
};

const MarketplaceIntakePage = ({ slug: slugProp, onBack }: Props = {}) => {
  const navigate = useNavigate();
  /**
   * ⚠️ ICHKI REJIM: ekran «Bugungi buyurtmalar → Tashqi buyurtmalar»
   * ichida, adosh oqimi bilan BIR XIL joyda ochiladi. Operator uchun bu
   * bitta ish joyi — alohida sahifa uni chalg'itardi.
   */
  const embedded = !!slugProp;
  const [slug, setSlug] = useState<string | undefined>(slugProp);
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [token, setToken] = useState("");
  const [rows, setRows] = useState<MarketplaceScanOutcome[]>([]);
  const [rejectFor, setRejectFor] = useState<MarketplaceScanOutcome | null>(
    null,
  );
  const [rejectReason, setRejectReason] =
    useState<MarketplaceRejectReason>("DAMAGED");
  const [rejectNote, setRejectNote] = useState("");
  const [confirmAccept, setConfirmAccept] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [query, setQuery] = useState("");
  /**
   * ⚠️ Qidiruv maydoni fokusda bo'lsa skaner maydoniga fokus
   * QAYTARILMAYDI — aks holda yozilayotgan harflar o'g'irlanardi.
   */
  const [searchFocused, setSearchFocused] = useState(false);
  const [result, setResult] = useState<{
    accepted: Array<{ external_parcel_id: string; order_number: number }>;
    failed: Array<{ external_parcel_id: string; reason: string }>;
  } | null>(null);

  /**
   * ⚠️ Qabul kaliti BIR MARTA yaratiladi va muvaffaqiyatgacha SAQLANADI.
   * Qayta urinishda yangi kalit yuborilsa server uni yangi qop deb biladi
   * va buyurtmalar IKKI MARTA yaratilardi.
   */
  const idemKey = useRef<string>(newIdempotencyKey());
  const inputRef = useRef<HTMLInputElement>(null);

  // ⚠️ Sozlash ro'yxati EMAS — u admin-only. Bu endpoint registratorga
  // ham ochiq va faqat yoqilgan ulanishlarning nomini beradi.
  const available = useMarketplaceAvailable();
  const { session, openSession, scan, undoLast, reject, accept } =
    useMarketplaceScan(slug, sessionId);

  const integrations = useMemo(() => available.data ?? [], [available.data]);
  const current = useMemo(
    () => integrations.find((r) => r.slug === slug),
    [integrations, slug],
  );

  useEffect(() => {
    if (slugProp) {
      setSlug(slugProp);
      return;
    }
    if (!slug && integrations.length) setSlug(integrations[0].slug);
  }, [integrations, slug, slugProp]);

  // Ochiq sessiyani olish (yoki yangisini ochish).
  useEffect(() => {
    if (!slug) return;
    setSessionId(undefined);
    setRows([]);
    openSession
      .mutateAsync(slug)
      .then((s) => setSessionId(s.id))
      .catch((e) => message.error(errText(e, "Sessiyani ochib bo'lmadi")));
    // `openSession` mutatsiya obyekti har renderda yangi — bog'liqlikka
    // qo'shilsa cheksiz halqa bo'lardi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  /**
   * Caps Lock — skaner klaviatura emulyatsiyasi bo'lgani uchun QR kod
   * NOTO'G'RI o'qilishi mumkin. «Tashqi saytlar» oqimidagi bilan bir xil.
   */
  useEffect(() => {
    const onKeyEvent = (e: KeyboardEvent) => {
      if (typeof e.getModifierState === "function") {
        setCapsLockOn(e.getModifierState("CapsLock"));
      }
    };
    window.addEventListener("keydown", onKeyEvent);
    window.addEventListener("keyup", onKeyEvent);
    return () => {
      window.removeEventListener("keydown", onKeyEvent);
      window.removeEventListener("keyup", onKeyEvent);
    };
  }, []);

  /**
   * Serverdagi sessiyani ekranga tiklash.
   *
   * Bazadagi qator `ScanOutcome` emas — `raw_payload` dan mijoz/sotuvchi
   * ma'lumotini qayta yig'amiz. Bloker/ogohlantirish saqlanmagani uchun
   * tiklangan qatorlarda ular bo'sh bo'ladi: ular skan PAYTIDAGI xabar,
   * qabulda server baribir qaytadan tekshiradi.
   */
  useEffect(() => {
    const data = session.data;
    if (!data) return;
    setRows((prev) => {
      // ⚠️ Bloker va ogohlantirishlar SERVERDA saqlanmaydi — ular skan
      // PAYTIDAGI xabar. Sessiya har skandan keyin qayta so'ralgani uchun
      // bu ro'yxat ularni O'CHIRIB yuborardi: operator «tuman topilmadi»
      // ogohlantirishini ko'rib, keyingi skanda uni yo'qotardi.
      const seen = new Map(prev.map((r) => [r.parcel_id, r]));
      return data.parcels
        .filter((p) => p.scan_state === "scanned")
        /**
         * ⚠️ OXIRGI SKAN ENG TEPADA.
         *
         * Server `scanned_at: ASC` qaytaradi (eng eskisi birinchi).
         * Skan paytida yangi qator tepaga qo'yilardi, lekin sessiya
         * qayta o'qilgach u PASTGA tushib ketardi — operator hozirgina
         * skanerlagan posilkasini ro'yxatdan qidirishga majbur bo'lardi.
         */
        .slice()
        .sort((a, b) => Number(b.scanned_at ?? 0) - Number(a.scanned_at ?? 0))
        .map((p) => {
          const raw = (p.raw_payload ?? {}) as Record<string, unknown>;
          const cust = (raw.customer ?? {}) as Record<string, unknown>;
          const seller = (raw.seller ?? {}) as Record<string, unknown>;
          return {
            parcel_id: p.id,
            external_parcel_id: p.external_parcel_id,
            external_order_id: p.external_order_id,
            qr_token: p.qr_token_raw,
            seller_id: p.seller_id,
            seller_name: (seller.seller_name as string | undefined) ?? null,
            customer_name: String(cust.full_name ?? "Marketplace mijozi"),
            phone: String(cust.phone ?? ""),
            district_name: p.district_name ?? null,
            address: cust.address ? String(cust.address) : null,
            cod_amount: Number(p.cod_amount ?? 0),
            prepaid: !!p.prepaid,
            parcel_index: p.parcel_index,
            parcel_count: p.parcel_count,
            where_deliver:
              String(raw.where_deliver ?? "center") === "address"
                ? "address"
                : "center",
            blockers: seen.get(p.id)?.blockers ?? [],
            warnings: seen.get(p.id)?.warnings ?? [],
            duplicate_in_session: false,
          } satisfies MarketplaceScanOutcome;
        });
    });
  }, [session.data]);

  const focusInput = () => setTimeout(() => inputRef.current?.focus(), 0);

  /**
   * ⚠️ FOKUS QAYTARILADI.
   *
   * Maydon ko'rinmaydi, shuning uchun operator uni yo'qotganini
   * SEZMAYDI — tasodifiy bosishdan keyin skanerlangan kod hech qayerga
   * tushmasdi va posilka «skanerlanmagan» bo'lib qolardi.
   *
   * Oyna ochiq bo'lsa TEGILMAYDI — aks holda fokusni oynadan tortib
   * olardi va u yerda yozib bo'lmasdi.
   */
  const modalOpen = !!rejectFor || confirmAccept || !!result;
  useEffect(() => {
    if (modalOpen || searchFocused) return;
    const t = setInterval(() => {
      const el = inputRef.current;
      if (el && document.activeElement !== el) el.focus();
    }, 700);
    return () => clearInterval(t);
  }, [modalOpen, searchFocused]);

  /**
   * ⚠️ SKANLAR KETMA-KET NAVBATDA ISHLANADI, maydon esa HECH QACHON
   * o'chirilmaydi.
   *
   * Haqiqiy skaner klaviatura kabi ishlaydi va juda tez yuboradi: bitta
   * so'rov ketayotganda ikkinchi kod keladi. Maydon `disabled` bo'lsa
   * o'sha bosishlar JIMGINA yo'qoladi — operator posilkani skanerladim
   * deb o'ylaydi, ro'yxatda esa u yo'q. Navbat bilan har kod o'z
   * navbatida serverga boradi.
   */
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [queueLength, setQueueLength] = useState(0);

  /**
   * SKANERLASH TO'XTATILGANI — turg'un holat.
   *
   * Avval faqat `message.error` chiqardi: u 3 soniyada yo'qoladi, keyin
   * operator yana skanerlaydi, yana yo'qoladi — va skaneri buzuq deb
   * o'ylaydi. Skaner kartasi sanoq tugaguncha QIZIL bo'lib turadi.
   */
  const [pausedUntil, setPausedUntil] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const pauseLeft =
    pausedUntil === null
      ? 0
      : Math.max(0, Math.ceil((pausedUntil - nowTick) / 1000));

  useEffect(() => {
    if (pausedUntil === null) return;
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [pausedUntil]);

  useEffect(() => {
    if (pausedUntil !== null && pauseLeft === 0) setPausedUntil(null);
  }, [pausedUntil, pauseLeft]);

  const doScan = (raw: string) => {
    const qr = raw.trim();
    if (!qr || !sessionId) return;
    setToken("");
    setQueueLength((n) => n + 1);
    queue.current = queue.current
      .then(() => runScan(qr, sessionId))
      .finally(() => setQueueLength((n) => Math.max(0, n - 1)));
  };

  const runScan = async (qr: string, sid: string) => {
    try {
      const outcome = await scan.mutateAsync({ session_id: sid, qr_token: qr });
      setRows((prev) => {
        // Ayni posilka qayta skanerlansa dublikat qator yaratmaymiz.
        const rest = prev.filter((r) => r.parcel_id !== outcome.parcel_id);
        return [outcome, ...rest];
      });
      if (outcome.blockers.length) {
        playErrorSound();
        message.error(outcome.blockers[0]);
      } else if (outcome.duplicate_in_session) {
        playErrorSound();
        message.warning("Bu posilka allaqachon skanerlangan");
      } else {
        playSuccessSound();
        message.success(`${outcome.external_parcel_id} qo'shildi`);
      }
      setPausedUntil(null); // aloqa tiklandi
    } catch (e) {
      playErrorSound();
      const sec = pauseSecondsFrom(e);
      if (sec !== null) setPausedUntil(Date.now() + sec * 1000);
      message.error(errText(e, "Skan qilib bo'lmadi"));
    } finally {
      focusInput();
    }
  };

  /**
   * KO'P QUTILI BUYURTMA TO'LIQLIGI.
   *
   * Server ham tekshiradi va chala buyurtmani qabul qilmaydi, lekin
   * operator buni QABULDAN OLDIN ko'rishi kerak — yo'qolgan quti hali
   * mashinada bo'lishi mumkin.
   */
  const incomplete = useMemo(() => {
    const byOrder = new Map<string, { seen: Set<number>; total: number }>();
    for (const r of rows) {
      const e = byOrder.get(r.external_order_id) ?? {
        seen: new Set<number>(),
        total: r.parcel_count,
      };
      e.seen.add(r.parcel_index);
      e.total = Math.max(e.total, r.parcel_count);
      byOrder.set(r.external_order_id, e);
    }
    return [...byOrder.entries()]
      .filter(([, v]) => v.seen.size < v.total)
      .map(([orderId, v]) => ({
        order_id: orderId,
        have: v.seen.size,
        total: v.total,
      }));
  }, [rows]);

  /**
   * QIDIRUV — posilka/buyurtma raqami, mijoz ismi yoki telefon bo'yicha.
   *
   * ⚠️ FAQAT KO'RINISHNI filtrlaydi. Jami summa, sanoq va «Qabul qilish»
   * BUTUN ro'yxat bo'yicha ishlaydi — aks holda operator qidiruv yoqiq
   * turganda «3 ta posilka» deb o'ylab, aslida 40 tasini qabul qilardi.
   */
  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    const digits = q.replace(/\D/g, "");
    return rows.filter((r) => {
      if (r.external_parcel_id.toLowerCase().includes(q)) return true;
      if (r.external_order_id.toLowerCase().includes(q)) return true;
      if (r.customer_name.toLowerCase().includes(q)) return true;
      // Telefon: `+998 90 …` yozilsa ham, `901234567` yozilsa ham topilsin.
      if (digits && r.phone.replace(/\D/g, "").includes(digits)) return true;
      return false;
    });
  }, [rows, query]);

  const blocked = rows.filter((r) => r.blockers.length);
  const totalCod = rows.reduce((s, r) => s + Number(r.cod_amount ?? 0), 0);
  const canAccept = !!rows.length && incomplete.length === 0;
  /** Ish boshlangach skaner kartasi ixchamlashadi — ro'yxatga joy beradi. */
  const compact = rows.length > 0;

  const doAccept = async () => {
    if (!sessionId || !slug) return;
    try {
      const res = await accept.mutateAsync({
        session_id: sessionId,
        idempotency_key: idemKey.current,
      });
      setResult({ accepted: res.accepted, failed: res.failed });
      if (res.failed.length) playErrorSound();
      else playSuccessSound();
      // Muvaffaqiyatdan keyingina yangi kalit — keyingi qop uchun.
      idemKey.current = newIdempotencyKey();
      setRows([]);
      // Yangi sessiya ochamiz: eskisi `accepted` holatiga o'tdi.
      const s = await openSession.mutateAsync(slug);
      setSessionId(s.id);
    } catch (e) {
      playErrorSound();
      message.error(errText(e, "Qabul qilib bo'lmadi"));
    }
  };

  const doReject = async () => {
    if (!sessionId || !rejectFor) return;
    try {
      await reject.mutateAsync({
        session_id: sessionId,
        parcel_id: rejectFor.parcel_id,
        reason: rejectReason,
        note: rejectNote || undefined,
      });
      setRows((prev) => prev.filter((r) => r.parcel_id !== rejectFor.parcel_id));
      message.success("Posilka rad etildi");
      setRejectFor(null);
      setRejectNote("");
    } catch (e) {
      message.error(errText(e, "Rad etib bo'lmadi"));
    } finally {
      focusInput();
    }
  };

  const doUndo = async () => {
    if (!sessionId) return;
    try {
      const res = await undoLast.mutateAsync(sessionId);
      setRows((prev) => prev.filter((r) => r.external_parcel_id !== res.removed));
      message.success(`${res.removed} olib tashlandi`);
    } catch (e) {
      message.error(errText(e, "Qaytarib bo'lmadi"));
    } finally {
      focusInput();
    }
  };

  /* ─────────────────────────── YUKLANISH ─────────────────────────── */
  if (available.isLoading) {
    return (
      <Card className="p-12 text-center">
        <Loader2 className="w-10 h-10 animate-spin text-bp-brand mx-auto" />
        <p className="mt-4 text-bp-muted">Yuklanmoqda...</p>
      </Card>
    );
  }

  if (!integrations.length) {
    return (
      <Card>
        <EmptyState
          icon={<Store />}
          title="Yoqilgan marketplace ulanishi yo'q"
          description="Administrator «Integratsiyalar → Marketplace» bo'limida sozlashi kerak"
        />
      </Card>
    );
  }

  return (
    /*
     * ⚠️ `h-full flex flex-col` — `space-y-4` EMAS.
     *
     * Ro'yxat qolgan bo'sh joyni egallashi va «Qabul qilish» tugmasi
     * DOIM ko'rinib turishi kerak. Balandlik `vh` bilan hisoblansa
     * (`max-h-[80vh]` kabi) tepadagi skaner kartasi hisobga olinmaydi
     * va tugma ekran ostiga tushib ketadi — operator 10 ta posilkani
     * skanerlab, qabul tugmasini topolmaydi.
     */
    <div className="h-full flex flex-col gap-4">
      {/* ─────────────────────── Sarlavha ─────────────────────── */}
      <div className="flex items-center gap-3 flex-wrap flex-shrink-0">
        <Button
          variant="secondary"
          onClick={() => (onBack ? onBack() : navigate("/order/markets/new-orders"))}
          className="max-md:h-11"
        >
          <ArrowLeft className="w-4 h-4" />
          Orqaga
        </Button>
        <div className="flex items-center gap-3 flex-1 min-w-0 max-md:order-3 max-md:basis-full">
          {/* Adosh oqimidagi bilan BIR XIL: yashil kvadrat + ikonka */}
          <div className="size-11 rounded-[10px] bg-emerald-600 text-bp-main dark:bg-emerald-300 flex items-center justify-center flex-shrink-0">
            <Store className="size-[22px]" />
          </div>
          <div className="min-w-0 flex flex-col gap-0.5">
            <h2 className="m-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text truncate">
              {current?.name ?? "Marketplace"}
            </h2>
            {/*
              ⚠️ MARKET NOMI SHART. Marketplace puli aynan shu market
              kassasiga tushadi — operator qaysi kassaga ishlayotganini
              ko'rmasa, ulanish «hech qanday marketga biriktirilmagan»
              bo'lib tuyuladi.
            */}
            <p className="m-0 text-[13px] text-bp-muted truncate">
              Market: {current?.market_name || "Noma'lum"}
            </p>
          </div>
        </div>
        <span className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-bp-pill bg-bp-ok-soft px-3 text-xs font-semibold text-bp-ok flex-shrink-0 max-md:order-2 max-md:ml-auto">
          <CheckCircle className="w-3.5 h-3.5" /> Ulangan
        </span>
      </div>

      {/* Bir nechta ulanish bo'lsa — tanlash */}
      {!embedded && integrations.length > 1 && (
        <div className="flex flex-shrink-0">
          <Segmented
            mode="tabs"
            ariaLabel="Marketplace ulanishi"
            options={integrations.map((r) => ({ value: r.slug, label: r.name }))}
            value={slug ?? ""}
            onChange={setSlug}
          />
        </div>
      )}

      {/* ─────────────────── Skaner holati ─────────────────── */}
      <div
        className={
          pauseLeft > 0
            ? "relative rounded-bp-card p-4 border-2 transition-all flex-shrink-0 border-bp-danger bg-bp-bad-soft"
            : queueLength > 0
              ? "relative rounded-bp-card p-4 border-2 transition-all flex-shrink-0 border-bp-warn bg-bp-warn-soft"
              : compact
              ? "relative rounded-bp-card p-4 border-2 transition-all flex-shrink-0 border-emerald-600 bg-emerald-100 dark:border-emerald-300 dark:bg-emerald-500/15"
              : "relative rounded-bp-card px-6 py-7 border-2 transition-all flex-shrink-0 border-emerald-600 bg-emerald-100 dark:border-emerald-300 dark:bg-emerald-500/15"
        }
      >
        <div className="text-center">
          {pauseLeft > 0 ? (
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <div className="w-12 h-12 rounded-full bg-bp-card text-bp-bad flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="text-left">
                <p className="m-0 text-[17px] font-bold text-bp-bad">
                  Skanerlash to'xtatildi — {pauseLeft} soniya
                </p>
                <p className="m-0 text-[13px] text-bp-muted">
                  Marketplace javob bermayapti. Skaneringiz soz — muammo tashqi
                  tizimda. Sanoq tugagach o'zi tiklanadi.
                </p>
              </div>
            </div>
          ) : compact ? (
            /*
             * IXCHAM HOLAT — posilka skanerlangandan keyin.
             *
             * ⚠️ Katta karta ekranning yarmini egallaydi va 1080p'da
             * ro'yxatdan atigi 2 ta posilka ko'rinadi. Ish boshlangach
             * operatorga ro'yxat kerak, chaqiriq emas.
             */
            <div className="flex items-center justify-center gap-2 text-emerald-700 dark:text-emerald-300">
              <QrCode className="w-5 h-5 flex-shrink-0" />
              <span className="text-sm font-semibold">
                Skaner tayyor — keyingi QR kodni skanerlang
              </span>
            </div>
          ) : (
            <>
              <div className="w-20 h-20 mx-auto rounded-full bg-bp-card text-emerald-600 dark:text-emerald-300 flex items-center justify-center mb-3.5 animate-pulse">
                <QrCode className="w-10 h-10" />
              </div>
              <p className="m-0 text-lg font-bold text-emerald-700 dark:text-emerald-300">
                Skaner tayyor!
              </p>
              <p className="text-[13px] text-bp-muted mt-1">
                QR kodni skanerlang - avtomatik qo'shiladi
              </p>
            </>
          )}

          {/*
            KOD MAYDONI KO'RINMAYDI — adosh oqimida ham maydon yo'q,
            operator shunchaki skanerlaydi.

            ⚠️ Lekin maydonning O'ZI saqlanadi (shaffof va fokusda):
            global `keydown` tinglagichdan farqli — brauzer kiritishni
            o'zi yig'adi, klaviatura tartibi/tez skaner bilan
            adashmaydi, planshetda qo'lda kiritish ham ishlayveradi.
            Skanerlanayotgan kod quyida ko'rinadi.
          */}
          <input
            ref={inputRef}
            autoFocus
            value={token}
            onChange={(e) => setToken(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") doScan(token);
            }}
            aria-label="QR kod"
            className="absolute inset-0 w-full h-full opacity-0 cursor-default"
          />

          {token && (
            <div className="mt-3.5 px-3.5 py-2.5 bg-bp-card rounded-bp-in border border-bp-border inline-flex flex-col">
              <p className="text-xs text-bp-faint">Skanerlanmoqda:</p>
              <p className="text-[17px] font-mono font-bold text-bp-text">
                {token}
              </p>
            </div>
          )}

          {/* Navbat — tez skanerlashda so'rovlar ketma-ket ishlanadi */}
          {queueLength > 0 && (
            <div className="mt-3.5 px-3.5 py-2.5 rounded-bp-in inline-flex items-center gap-2 bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-sm font-semibold">
                Navbatda: {queueLength} ta
              </span>
            </div>
          )}

          {capsLockOn && (
            <div className="mt-3 mx-auto max-w-[440px] px-3.5 py-2 rounded-bp-in bg-bp-warn-soft flex items-center justify-center gap-2 text-[13px] text-bp-warn">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>
                Caps Lock yoqiq — QR kodlari noto'g'ri o'qilishi mumkin.
              </span>
            </div>
          )}

          {!compact && (
            <p className="mt-3 text-xs text-bp-faint">
              Ro'yxat serverda saqlanadi — sahifa yangilansa ham yo'qolmaydi
            </p>
          )}
        </div>
      </div>

      {/* ─────────────────── Ogohlantirishlar ─────────────────── */}
      {incomplete.length > 0 && (
        <div className="rounded-bp-in px-4 py-3.5 bg-bp-warn-soft flex-shrink-0">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-bp-warn flex-shrink-0" />
            <div className="text-[13px]">
              <p className="font-bold text-bp-warn">
                Chala buyurtma bor — qabul qilinmaydi
              </p>
              <div className="mt-1 space-y-0.5 text-bp-warn">
                {incomplete.map((i) => (
                  <div key={i.order_id}>
                    <span className="font-mono text-xs">{i.order_id}</span> —{" "}
                    {i.have}/{i.total} quti skanerlangan
                  </div>
                ))}
              </div>
              <p className="mt-1 text-xs text-bp-muted">
                Yarim buyurtmani qabul qilish mijozga chala posilka yuborish
                demak. Yo'qolgan quti hali mashinada bo'lishi mumkin.
              </p>
            </div>
          </div>
        </div>
      )}

      {blocked.length > 0 && (
        <div className="rounded-bp-in px-4 py-3.5 bg-bp-bad-soft flex-shrink-0">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-bp-bad flex-shrink-0" />
            <div className="text-[13px] text-bp-bad">
              <p className="font-bold">
                {blocked.length} ta posilkada to'siq bor
              </p>
              <p>
                Ular qabulda yiqiladi. To'siqni bartaraf eting yoki posilkani
                rad eting.
              </p>
            </div>
          </div>
        </div>
      )}

      {/*
        ─────────────────── Posilkalar ro'yxati ───────────────────

        ⚠️ Balandlik EKRANGA moslanadi (`100vh - 22rem`), qat'iy `80vh`
        EMAS. Tepada skaner kartasi (~290px) va sarlavha turadi: 80vh
        ustiga ular qo'shilganda «Qabul qilish» tugmasi ekran ostiga
        tushib ketardi va operator uni ko'rmasdi — o'lchandi: tugma
        1751px da, ko'rinadigan joy 1757px.
      */}
      {rows.length > 0 && (
        <Card className="overflow-hidden flex flex-col flex-1 min-h-[12rem]">
          {/* Sarlavha: sanoq + summa + qaytarish */}
          <div className="px-4 py-3 border-b border-bp-border bg-bp-strip flex items-center justify-between flex-shrink-0 flex-wrap gap-2.5">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-bp-text">
                <PackageCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                {/* Filtr yoqiq bo'lsa JAMI ham ko'rinadi — qidiruv
                    natijasini «hammasi shu» deb o'ylamaslik uchun. */}
                {query.trim()
                  ? `${visibleRows.length} / ${rows.length} ta`
                  : `${rows.length} ta skanerlangan`}
              </span>
              <span className="text-bp-faint">•</span>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-bp-text tabular-nums">
                <Wallet className="w-4 h-4 text-bp-faint" />
                {money(totalCod)} so'm
              </span>
            </div>
            <div className="relative flex-1 min-w-[10rem] max-w-[300px] max-md:max-w-none max-md:basis-full">
              <Search className="w-4 h-4 text-bp-faint absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Posilka, mijoz, telefon..."
                className="w-full h-10 pl-9 pr-8 rounded-bp-ctl border border-bp-line bg-bp-card text-sm text-bp-text placeholder:text-bp-faint outline-none transition hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-12 max-md:text-base"
              />
              {!!query && (
                <button
                  onClick={() => {
                    setQuery("");
                    focusInput();
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-bp-faint hover:text-bp-text cursor-pointer"
                  title="Tozalash"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <Button
              variant="secondary"
              onClick={doUndo}
              disabled={!rows.length || undoLast.isPending}
              className="max-md:h-11 max-md:basis-full"
            >
              <RotateCcw
                className={
                  undoLast.isPending ? "w-4 h-4 animate-spin" : "w-4 h-4"
                }
              />
              Oxirgisini qaytarish
            </Button>
          </div>

          {/* Ro'yxat — skrollanadi */}
          <div className="p-4 space-y-2.5 overflow-y-auto flex-1">
            {!visibleRows.length && (
              <div className="py-8 flex flex-col items-center gap-2 text-center text-bp-muted">
                <Search className="w-9 h-9 text-bp-faint" />
                <p className="text-sm">
                  «{query}» bo'yicha posilka topilmadi
                </p>
              </div>
            )}
            {visibleRows.map((r) => (
              <div
                key={r.parcel_id}
                className={
                  r.blockers.length
                    ? "flex flex-col gap-2.5 px-4 py-3.5 rounded-bp-in transition-all border border-bp-danger-line bg-bp-bad-soft"
                    : r.warnings.length
                      ? "flex flex-col gap-2.5 px-4 py-3.5 rounded-bp-in transition-all border border-amber-600 bg-bp-warn-soft dark:border-amber-300"
                      : "flex flex-col gap-2.5 px-4 py-3.5 rounded-bp-in transition-all border border-bp-border bg-bp-card-2"
                }
              >
                {/* Yuqori qator: ID va belgilar */}
                <div className="flex items-center justify-between flex-wrap gap-2 max-md:flex-nowrap max-md:items-start">
                  <div className="flex items-center gap-1.5 flex-wrap max-md:min-w-0 max-md:flex-1">
                    <span className="font-mono text-[13px] font-bold text-bp-muted">
                      {r.external_parcel_id}
                    </span>
                    {r.parcel_count > 1 && (
                      <Pill tone="violet">
                        <Package />
                        quti {r.parcel_index}/{r.parcel_count}
                      </Pill>
                    )}
                    {r.where_deliver === "address" ? (
                      <Pill tone="orange">
                        <Home />
                        Uygacha
                      </Pill>
                    ) : (
                      <Pill tone="blue">
                        <Building2 />
                        Markazgacha
                      </Pill>
                    )}
                    {r.prepaid && (
                      <Pill tone="emerald">
                        <CheckCircle />
                        Oldindan to'langan
                      </Pill>
                    )}
                  </div>
                  {!r.blockers.length && !r.warnings.length && (
                    <Pill tone="green" className="shrink-0">
                      <CheckCircle /> Tayyor
                    </Pill>
                  )}
                </div>

                {/* Asosiy qator: mijoz + pul + amal */}
                <div className="flex items-center justify-between gap-3 max-md:flex-wrap max-md:gap-y-2">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
                    <span className="max-w-full text-[15px] font-bold text-bp-text truncate">
                      {r.customer_name}
                    </span>
                    {r.phone && (
                      <span className="text-[13px] text-bp-muted tabular-nums flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-bp-faint" />
                        {prettyPhone(r.phone)}
                      </span>
                    )}
                    {/*
                      ⚠️ TUMAN va MANZIL ALOHIDA.
                      Avval `district_name ?? address` yozilgan edi: tuman
                      aniqlanmasa ekran hamkorning erkin manzil matnini
                      ko'rsatardi. Marshrutlash esa SOATO kodi bo'yicha
                      ketadi — matn «Yunusobod» deb tursa ham posilka
                      Nurafshonga ketishi mumkin edi. Operator qayerga
                      ketishini ANIQ ko'rishi shart.
                    */}
                    {r.district_name && (
                      <Pill tone="teal" className="flex-shrink-0">
                        <MapPin />
                        {r.district_name}
                      </Pill>
                    )}
                    {r.address && (
                      <span className="max-w-full text-[13px] text-bp-faint truncate">
                        {r.address}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0 max-md:basis-full max-md:justify-between max-md:pt-1">
                    <p className="text-[15px] font-bold text-bp-text whitespace-nowrap tabular-nums">
                      {money(Number(r.cod_amount ?? 0))} so'm
                    </p>
                    <button
                      onClick={() => setRejectFor(r)}
                      className="bp-focus size-9 rounded-bp-ctl flex items-center justify-center text-bp-faint hover:text-bp-danger hover:bg-bp-bad-soft transition-colors cursor-pointer max-md:size-11"
                      title="Rad etish"
                    >
                      <Ban className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                </div>

                {/* To'siq va ogohlantirishlar */}
                {(r.blockers.length > 0 || r.warnings.length > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.blockers.map((b) => (
                      <span
                        key={b}
                        className="px-2.5 py-1 rounded-bp-seg text-xs font-semibold bg-bp-bad-soft text-bp-bad"
                      >
                        {b}
                      </span>
                    ))}
                    {r.warnings.map((w) => (
                      <span
                        key={w}
                        className="px-2.5 py-1 rounded-bp-seg text-xs font-semibold bg-bp-warn-soft text-bp-warn"
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Qabul tugmasi — pastda qotgan */}
          <div className="p-4 border-t border-bp-border bg-bp-strip flex-shrink-0">
            <Button
              variant="primary"
              size="lg"
              onClick={() => setConfirmAccept(true)}
              disabled={!canAccept || accept.isPending}
              title={
                incomplete.length
                  ? "Chala buyurtma bor — avval qolgan qutilarni skanerlang"
                  : undefined
              }
              className="w-full"
            >
              {accept.isPending ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <PackageCheck className="w-5 h-5" />
              )}
              {accept.isPending
                ? "Qabul qilinmoqda..."
                : `Qabul qilish (${rows.length} ta posilka)`}
            </Button>
          </div>
        </Card>
      )}

      {/* Bo'sh holat */}
      {rows.length === 0 && !session.isLoading && (
        <Card className="flex-shrink-0">
          <EmptyState
            icon={<Package />}
            title="Skanerlangan posilkalar yo'q"
            description="QR kodni skanerlang — posilkalar avtomatik qo'shiladi"
          />
        </Card>
      )}

      {/* ─────────────────── Qabulni tasdiqlash ─────────────────── */}
      <Modal
        open={confirmAccept}
        onCancel={() => setConfirmAccept(false)}
        footer={null}
        centered
        closable={false}
        width={400}
      >
        <div className="flex flex-col gap-5 pt-1">
          <div className="flex gap-4 max-md:flex-col max-md:items-center max-md:gap-3 max-md:text-center">
            <div className="size-11 shrink-0 rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300 flex items-center justify-center max-md:size-14">
              <PackageCheck className="w-[22px] h-[22px] max-md:w-[26px] max-md:h-[26px]" />
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 className="m-0 text-lg font-bold leading-snug text-bp-text">
                {rows.length} ta posilkani qabul qilasizmi?
              </h3>
              <p className="m-0 text-sm leading-relaxed text-bp-muted">
                Buyurtmalar yaratiladi va marketplace'ga xabar ketadi.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2.5 max-md:flex-col-reverse">
            <Button
              variant="secondary"
              onClick={() => setConfirmAccept(false)}
              className="max-md:h-12"
            >
              Bekor qilish
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setConfirmAccept(false);
                doAccept();
              }}
              className="max-md:h-12"
            >
              Ha, qabul qilish
            </Button>
          </div>
        </div>
      </Modal>

      {/* ─────────────────────── Rad etish ─────────────────────── */}
      <Modal
        open={!!rejectFor}
        onCancel={() => setRejectFor(null)}
        footer={null}
        centered
        closable={false}
        width={440}
      >
        <div>
          <div className="flex items-center gap-3 -mx-6 px-6 pb-4 mb-5 border-b border-bp-border max-md:-mx-4 max-md:px-4 max-md:mb-4">
            <div className="size-11 shrink-0 rounded-full bg-bp-bad-soft text-bp-bad flex items-center justify-center max-md:size-12">
              <Ban className="w-[22px] h-[22px] max-md:w-6 max-md:h-6" />
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <h3 className="m-0 text-lg font-bold text-bp-text max-md:text-[17px]">
                Posilkani rad etish
              </h3>
              <p className="m-0 font-mono text-xs text-bp-muted">
                {rejectFor?.external_parcel_id ?? ""}
              </p>
            </div>
          </div>

          <div className="space-y-1.5 mb-3.5">
            {MARKETPLACE_REJECT_REASONS.map((r) => (
              <button
                key={r.value}
                onClick={() => setRejectReason(r.value)}
                className={
                  rejectReason === r.value
                    ? "bp-focus w-full px-3.5 py-[11px] rounded-bp-in text-sm text-left flex items-center justify-between transition-colors cursor-pointer bg-bp-bad-soft border border-bp-danger-line text-bp-bad font-semibold max-md:min-h-12"
                    : "bp-focus w-full px-3.5 py-[11px] rounded-bp-in text-sm text-left flex items-center justify-between transition-colors cursor-pointer bg-bp-card-2 border border-bp-line text-bp-text font-medium hover:border-bp-line-hover max-md:min-h-12"
                }
              >
                {r.label}
                {rejectReason === r.value && <ChevronRight className="w-4 h-4" />}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            maxLength={500}
            placeholder="Izoh (ixtiyoriy)"
            className="block w-full px-3.5 py-3 rounded-bp-in border border-bp-line bg-bp-card text-bp-text placeholder:text-bp-faint text-sm outline-none transition hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring resize-none max-md:text-base"
          />

          <p className="text-xs text-bp-muted mt-3">
            Rad etilgan posilka qabul qilinmaydi va marketplace'ga sabab bilan
            xabar beriladi.
          </p>

          <div className="flex justify-end gap-2.5 -mx-6 px-6 pt-4 mt-5 border-t border-bp-border max-md:-mx-4 max-md:px-4 max-md:grid max-md:grid-cols-2">
            <Button
              variant="secondary"
              onClick={() => setRejectFor(null)}
              className="max-md:h-12"
            >
              Bekor qilish
            </Button>
            <Button
              variant="danger-solid"
              onClick={doReject}
              disabled={reject.isPending}
              className="max-md:h-12"
            >
              {reject.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Rad etish
            </Button>
          </div>
        </div>
      </Modal>

      {/* ─────────────────────── Natija ─────────────────────── */}
      <Modal
        open={!!result}
        onCancel={() => {
          setResult(null);
          focusInput();
        }}
        footer={null}
        centered
        closable={false}
        width={560}
      >
        <div className="flex flex-col gap-3.5 pt-1">
          <div className="flex flex-col items-center gap-1 text-center">
            <div
              className={
                result?.failed.length
                  ? "size-16 mb-1.5 rounded-full bg-bp-warn-soft text-bp-warn flex items-center justify-center max-md:size-14"
                  : "size-16 mb-1.5 rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300 flex items-center justify-center max-md:size-14"
              }
            >
              {result?.failed.length ? (
                <AlertTriangle className="w-[30px] h-[30px] max-md:w-[26px] max-md:h-[26px]" />
              ) : (
                <CheckCircle className="w-[30px] h-[30px] max-md:w-[26px] max-md:h-[26px]" />
              )}
            </div>
            <h3 className="m-0 text-lg font-bold text-bp-text">
              {result?.accepted.length ?? 0} ta buyurtma yaratildi
            </h3>
            <p className="m-0 text-[13px] text-bp-muted">
              {result?.failed.length
                ? `${result.failed.length} ta posilka qabul qilinmadi`
                : "Marketplace'ga xabar yuborildi"}
            </p>
          </div>

          {!!result?.accepted.length && (
            <div className="flex gap-2 flex-wrap max-h-48 overflow-y-auto max-md:justify-center">
              {result.accepted.map((a) => (
                <span
                  key={a.external_parcel_id}
                  className="inline-flex h-7 items-center rounded-bp-pill px-2.5 text-[13px] font-semibold tabular-nums bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 max-md:h-[30px] max-md:px-3"
                >
                  #{a.order_number}
                </span>
              ))}
            </div>
          )}

          {!!result?.failed.length && (
            <div className="rounded-bp-in px-4 py-3.5 bg-bp-bad-soft text-bp-bad">
              <p className="text-[13px] font-bold mb-1">
                Qabul qilinmaganlar
              </p>
              <div className="text-[13px] leading-normal space-y-1">
                {result.failed.map((f) => (
                  <div key={f.external_parcel_id}>
                    <span className="font-mono text-xs">
                      {f.external_parcel_id}
                    </span>{" "}
                    — {f.reason}
                  </div>
                ))}
              </div>
            </div>
          )}

          <Button
            variant="primary"
            onClick={() => {
              setResult(null);
              focusInput();
            }}
            className="w-full max-md:h-12"
          >
            Yopish
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default MarketplaceIntakePage;
