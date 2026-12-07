import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Select, message } from "antd";
import {
  Bot,
  ArrowLeft,
  Sparkles,
  Phone,
  MapPin,
  ShoppingCart,
  CheckCircle2,
  AlertTriangle,
  User,
  Trash2,
  Store,
  Check,
  Loader2,
  Wallet,
  ClipboardList,
  Truck,
  Repeat,
  Plus,
  ImagePlus,
  X,
} from "../../../../../shared/ui/icons";
import {
  Card,
  IconTile,
  Pill,
  TABLE,
  TONE_SOFT,
  cx,
} from "../../../../../shared/ui/bp";
import type { RootState } from "../../../../../app/store";
import { api } from "../../../../../shared/api";
import { buildAdminPath } from "../../../../../shared/const";

const som = (n?: number | null) =>
  (Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");

// ── Rasm orqali buyurtma (vision) — backend `order/ai-parse` chegaralari bilan mos.
const MAX_IMAGES = 5;
// Asl fayl sanity chegarasi (kichraytirishdan OLDIN) — juda katta faylni canvas'ga
// yuklamaymiz. Kichraytirilgach natija baribir kichik (~200-500KB) bo'ladi.
const MAX_SOURCE_BYTES = 30 * 1024 * 1024;
// Shu hajmdan katta (yoki o'lchami katta) rasm kichraytiriladi; kichiklari asl
// holida qoladi (skrinshot matni buzilmasin).
const COMPRESS_ABOVE_BYTES = 1.5 * 1024 * 1024;
// Kichraytirishda uzun tomon chegarasi — Claude vision ~1568px'da optimal o'qiydi.
const MAX_IMAGE_DIM = 1568;
const JPEG_QUALITY = 0.85;
const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];

type UploadedImage = {
  media_type: string;
  data_base64: string; // sof base64 (data: prefiksi olib tashlangan)
  preview: string; // ko'rsatish uchun to'liq data URL
  name: string;
};

// Faylni base64 ga o'giradi (data URL prefiksini yechib, sof base64 qoldiradi).
const fileToImage = (file: File): Promise<UploadedImage> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string; // data:image/...;base64,XXXX
      const base64 = url.split(",")[1] || "";
      resolve({
        media_type: file.type,
        data_base64: base64,
        preview: url,
        name: file.name,
      });
    };
    reader.onerror = () => reject(new Error("read error"));
    reader.readAsDataURL(file);
  });

// Rasmni brauzerda (canvas) kichraytirib JPEG'ga qayta kodlaydi. Zamonaviy
// telefon rasmlari 5-12MB bo'ladi — bu ularni ~200-500KB'ga tushiradi: "juda
// katta" xatosi bo'lmaydi, Claude uchun optimal o'lcham, yuklash tez.
// Kichik + yaroqli rasm bo'lsa asl sifat saqlanadi (skrinshot matni aniq qolsin).
const downscaleImage = async (file: File): Promise<UploadedImage> => {
  if (
    file.size <= COMPRESS_ABOVE_BYTES &&
    ALLOWED_IMAGE_TYPES.includes(file.type)
  ) {
    return fileToImage(file);
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("load error"));
      el.src = url;
    });
    const longest = Math.max(img.naturalWidth, img.naturalHeight) || 1;
    const scale = Math.min(1, MAX_IMAGE_DIM / longest);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas ctx");
    // Shaffof PNG -> JPEG da qora fon bo'lmasligi uchun oq fon.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    const base64 = dataUrl.split(",")[1] || "";
    return {
      media_type: "image/jpeg",
      data_base64: base64,
      preview: dataUrl,
      name: file.name,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
};

// Telefonni +998XXXXXXXXX ga keltiradi (davlat kodi/trunk prefiksni yechadi);
// noto'g'ri bo'lsa "" qaytaradi. Backend DTO ham shu formatni talab qiladi.
const cleanPhone = (raw?: string): string => {
  const d = (raw || "").replace(/\D/g, "");
  const nat =
    d.length === 12 && d.startsWith("998")
      ? d.slice(3)
      : d.length === 10 && /^[08]/.test(d)
        ? d.slice(1)
        : d;
  return nat.length === 9 ? `+998${nat}` : "";
};

// Buyurtma imzosi (dublikatni aniqlash: telefon + mahsulotlar + narx + almashtirish).
const previewSig = (p: {
  phone_number?: string;
  items: { product_id?: string; quantity: number }[];
  total_price?: number;
  replaced_order_id?: string;
}): string => {
  const phone9 = cleanPhone(p.phone_number).slice(-9);
  const items = p.items
    .map((i) => `${i.product_id || ""}:${i.quantity}`)
    .sort()
    .join(",");
  return `${phone9}|${items}|${p.total_price ?? ""}|${p.replaced_order_id || ""}`;
};

const formatDate = (ts?: number | null) => {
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

// Asosiy buyurtmalar jadvali bilan bir xil formatlar
const formatPhone = (phone?: string) =>
  !phone
    ? "—"
    : phone
        .replace(/\D/g, "")
        .replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, "+$1 $2 $3 $4 $5");
const formatDateTime = (ts?: number | null) => {
  if (!ts) return "—";
  const d = new Date(Number(ts));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(
    d.getMinutes()
  )}`;
};

// Zich (compact) inputlar — ko'p buyurtma tasdiqlashda kam scroll uchun.
// «Okean»: kompyuterda 34 px, telefonda 44 px va 16 px shrift.
const inputCls =
  "w-full h-[34px] px-2.5 border rounded-bp-ctl text-[13px] text-bp-text placeholder:text-bp-faint outline-none transition focus:border-bp-focus focus:shadow-bp-ring max-md:h-11 max-md:px-3 max-md:text-base";
const okBorder = "border-bp-line bg-bp-card hover:border-bp-line-hover";
const errBorder = "border-bp-danger-line bg-bp-bad-soft";
const labelCls =
  "mb-1 flex items-center gap-1 text-xs font-semibold text-bp-muted";

// Maydon ostidagi qizil kamchilik izohi — qayeri to'ldirilishi kerakligi aniq.
const FieldHint = ({ children }: { children: React.ReactNode }) => (
  <span className="mt-1 flex items-center gap-1 text-xs font-medium text-bp-bad">
    <AlertTriangle className="size-3 shrink-0" />
    {children}
  </span>
);
// Antd Select'ni native inputlarga moslash (34 px, telefonda 44 px).
const selSel =
  "!h-[34px] max-md:!h-11 max-md:!text-base [&_.ant-select-selector]:!rounded-bp-ctl [&_.ant-select-selection-search-input]:!h-full max-md:[&_.ant-select-selection-search-input]:!text-base";

// ─── Turlar ───
interface PItem {
  name: string;
  quantity: number;
  product_id?: string;
  resolved_name?: string;
  candidates?: { id: string; name: string }[];
}
interface ReplacementCandidate {
  id: string;
  order_number: number;
  created_at: number;
  total_price: number;
  items: string;
}
interface DistrictCandidate {
  id: string;
  label: string;
  region_name?: string;
  district_name?: string;
}
interface Preview {
  id: string;
  customer_name?: string;
  phone_number?: string;
  extra_number?: string;
  district_id?: string;
  district_name?: string;
  region_id?: string;
  region_name?: string;
  region_given?: boolean;
  district_candidates?: DistrictCandidate[];
  address?: string;
  items: PItem[];
  total_price?: number;
  price_confirmed?: boolean; // operator kichik/0 narxni ATAYLAB tasdiqladimi
  comment?: string;
  operator?: string;
  where_deliver?: "center" | "address";
  is_replacement?: boolean;
  replaced_order_id?: string;
  replacement_candidates?: ReplacementCandidate[];
  // Operator ANIQ tasdiqlamaguncha almashtirish kuchga kirmaydi (avto-topilsa ham).
  replacement_confirmed?: boolean;
  createError?: string; // yaratishда server xatosi (kartada ko'rsatiladi)
}
interface CreatedRow {
  order_number?: number;
  customer_name?: string;
  phone_number?: string;
  district_label?: string;
  total_price?: number;
  items: number;
  is_replacement?: boolean;
  created_at?: number;
}
interface ParseResponse {
  ok: boolean;
  reason?: string;
  balance?: number;
  price?: number;
  orders?: Omit<Preview, "id">[];
  reanalysis_charged?: boolean;
}
interface ConfirmResponse {
  results: {
    ok: boolean;
    reason?: string;
    order_number?: number;
    balance?: number;
    customer_name?: string;
  }[];
}

// Narx shu chegaradan kam bo'lsa shubhali ("1 mln"->1000 xatosi) — operator
// tasdiqlashi shart. 0 ham shu yerga tushadi (bepul buyurtma). Backend bilan bir xil.
const PRICE_CONFIRM_THRESHOLD = 10000;

function evalPreview(p: Preview): { ready: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!p.customer_name?.trim()) issues.push("mijoz ismi yo'q");
  if (!p.phone_number?.trim()) issues.push("telefon yo'q");
  else if (!cleanPhone(p.phone_number)) issues.push("telefon noto'g'ri");
  if (!p.region_id) issues.push("viloyat tanlang");
  else if (!p.district_id) issues.push("tuman/shahar tanlang");
  // Almashtirish faqat operator TASDIQLAGANDA kuchga kiradi (avto-topilsa ham).
  const isRepl = !!(p.replacement_confirmed && p.replaced_order_id);
  if (p.replacement_confirmed && !p.replaced_order_id)
    issues.push("eski buyurtmani tanlang");
  // Narx: null — har doim kerak. 0 yoki < 10 000 shubhali ("1 mln"->1000 xatosi)
  // — operator ATAYLAB tasdiqlamaguncha (price_confirmed) kamchilik. 0 ham
  // ruxsat (bepul buyurtma), lekin tasdiq orqali. >= 10 000 to'g'ri.
  if (isRepl) {
    if (p.total_price == null) issues.push("narx yozing (0 bo'lsa 0)");
  } else if (p.total_price == null) {
    issues.push("narx yozing");
  } else if (p.total_price < PRICE_CONFIRM_THRESHOLD && !p.price_confirmed) {
    issues.push(
      p.total_price === 0
        ? "narx 0 (bepul) — tasdiqlang"
        : "narx juda kichik — tasdiqlang"
    );
  }
  if (!p.items.length) issues.push("mahsulot yo'q");
  p.items.forEach((it) => {
    if (!it.product_id)
      issues.push(
        `"${it.name}": ${it.candidates?.length ? "tanlang" : "katalogda yo'q"}`
      );
  });
  return { ready: issues.length === 0, issues };
}

function reasonText(r?: string): string {
  switch (r) {
    case "ai_off":
      return "AI sozlanmagan.";
    case "no_market":
      return "Market aniqlanmadi. Marketni qaytadan tanlang.";
    case "disabled":
      return "Bu market uchun AI yoqilmagan.";
    case "insufficient":
      return "AI balansi yetarli emas — to'lov qiling yoki qo'lda to'ldiring.";
    case "ai_error":
      return "AI matndan buyurtma topa olmadi. Matnni aniqroq yozing.";
    case "invalid_price":
      return "Narx noto'g'ri (0 dan katta bo'lishi kerak).";
    case "duplicate":
      return "Dublikat — bu buyurtma allaqachon yuborilgan.";
    case "create_failed":
      return "Yaratilmadi — maydonlarni tekshiring (mahsulot/tuman).";
    default:
      return "Xatolik yuz berdi.";
  }
}

// ─── Qadam ko'rsatkichi (qo'lda buyurtma sahifasi bilan bir xil) ───
type StepState = "done" | "current" | "pending";
const StepCircle = ({
  state,
  nextState,
  children,
  last,
}: {
  state: StepState;
  nextState?: StepState;
  children: React.ReactNode;
  last?: boolean;
}) => (
  <div className="flex w-10 shrink-0 flex-col items-center">
    <div
      className={
        state === "done"
          ? "flex size-10 items-center justify-center rounded-[10px] bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300"
          : state === "current"
          ? "bp-primary flex size-10 items-center justify-center rounded-[10px] ring-4 ring-bp-brand-soft"
          : "flex size-10 items-center justify-center rounded-[10px] border border-bp-border bg-bp-sub text-bp-faint"
      }
    >
      {children}
    </div>
    {!last && (
      <div
        className={`my-2 w-0.5 flex-[1_0_28px] rounded-sm ${
          state === "done"
            ? nextState === "current"
              ? "bg-gradient-to-b from-green-700 to-bp-primary dark:from-green-300 dark:to-bp-focus"
              : "bg-green-700 dark:bg-green-300"
            : "bg-bp-border"
        }`}
      />
    )}
  </div>
);

const StepBadge = ({ state, label }: { state: StepState; label: string }) => (
  <span
    className={
      state === "done"
        ? "inline-flex h-[22px] items-center rounded-full bg-bp-ok-soft px-2 text-xs font-semibold text-bp-ok"
        : state === "current"
        ? "inline-flex h-[22px] items-center rounded-full bg-bp-brand-soft px-2 text-xs font-semibold text-bp-brand-ink"
        : "inline-flex h-[22px] items-center rounded-full bg-bp-sub px-2 text-xs font-semibold text-bp-faint"
    }
  >
    {label}
  </span>
);

const AiCreateOrder = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const role = useSelector((s: RootState) => s.roleSlice.role);
  const isAdmin =
    role === "admin" || role === "superadmin" || role === "registrator";
  const isMarketOrOperator = role === "market" || role === "operator";

  const market = useMemo(
    () => JSON.parse(localStorage.getItem("aiMarket") ?? "null"),
    []
  );

  // #7: admin marketsiz to'g'ridan kirsa — market tanlashga qaytaramiz
  useEffect(() => {
    if (isAdmin && !market?.id) {
      navigate(buildAdminPath("orders/choose-market"), { replace: true });
    }
  }, [isAdmin, market, navigate]);

  const [text, setText] = useState("");
  // Rasm orqali buyurtma (vision) — yuklangan rasmlar base64 holida ai-parse'ga
  // yuboriladi (backend Claude vision bilan o'qiydi). Backend chegaralari bilan mos.
  const [images, setImages] = useState<UploadedImage[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [created, setCreated] = useState<CreatedRow[]>([]);
  const [parseErr, setParseErr] = useState<ParseResponse | null>(null);

  // Tanlangan rasm(lar)ni tekshirib, base64 ga o'girib state'ga qo'shadi.
  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const slots = MAX_IMAGES - images.length;
    if (slots <= 0) {
      message.warning(`Ko'pi bilan ${MAX_IMAGES} ta rasm`);
      return;
    }
    const picked = Array.from(files).slice(0, slots);
    const valid: UploadedImage[] = [];
    for (const f of picked) {
      if (!ALLOWED_IMAGE_TYPES.includes(f.type)) {
        message.error(`${f.name}: faqat JPG, PNG, GIF yoki WEBP`);
        continue;
      }
      if (f.size > MAX_SOURCE_BYTES) {
        message.error(`${f.name}: rasm juda katta (30MB dan oshmasin)`);
        continue;
      }
      try {
        // Katta rasm avtomatik kichraytiriladi (5MB xatosi bo'lmaydi).
        valid.push(await downscaleImage(f));
      } catch {
        message.error(`${f.name}: o'qib bo'lmadi`);
      }
    }
    if (valid.length) setImages((prev) => [...prev, ...valid]);
  };

  const removeImage = (idx: number) =>
    setImages((prev) => prev.filter((_, i) => i !== idx));
  // Yaratilgan buyurtmalar imzosi — qayta tahlilда ular qayta chiqib, ikkinchi
  // marta yaratilib qolmasin (dublikat himoya).
  const createdSigs = useRef<Set<string>>(new Set());

  // Barcha viloyat + tuman/shaharlar (tahrirlash Select'lari uchun) — bir marta.
  const geoQ = useQuery({
    queryKey: ["ai-geo"],
    queryFn: () =>
      api.get("order/ai-geo").then(
        (r) =>
          r.data as {
            regions: { id: string; name: string }[];
            districts: { id: string; name: string; region_id: string }[];
          }
      ),
    staleTime: 1000 * 60 * 60,
  });
  const regions = geoQ.data?.regions ?? [];
  const allDistricts = geoQ.data?.districts ?? [];

  // Market mahsulotlari (topilmasa/noaniqda qo'lda tanlash uchun).
  const productsQ = useQuery({
    queryKey: ["ai-products", market?.id],
    queryFn: () =>
      api
        .get("order/ai-products", { params: { market_id: market?.id } })
        .then((r) => r.data as { id: string; name: string }[]),
    staleTime: 1000 * 60 * 10,
    // Market/operator uchun market_id yo'q bo'lsa ham backend JWT'dan oladi.
    enabled: !!market?.id || isMarketOrOperator,
  });
  const allProducts = productsQ.data ?? [];

  const parseM = useMutation({
    mutationFn: () =>
      api
        .post("order/ai-parse", {
          text: text.trim() || undefined,
          market_id: market?.id,
          images: images.length
            ? images.map(({ media_type, data_base64 }) => ({
                media_type,
                data_base64,
              }))
            : undefined,
        })
        .then((r) => r.data as ParseResponse),
    onSuccess: (data) => {
      if (data.ok && data.orders?.length) {
        setParseErr(null);
        const mapped = data.orders.map((o, i) => ({
          ...o,
          id: `p${Date.now()}_${i}`,
        }));
        // Allaqachon yaratilgan buyurtmalarni qayta ko'rsatmaymiz (dublikat himoya).
        const fresh = mapped.filter(
          (o) => !createdSigs.current.has(previewSig(o))
        );
        setPreviews(fresh);
        const skipped = mapped.length - fresh.length;
        if (skipped > 0) {
          message.info(
            `${skipped} ta allaqachon yaratilgan buyurtma o'tkazib yuborildi`
          );
        }
        if (data.reanalysis_charged) {
          message.warning(
            "3 tahlildan oshdi — 1 buyurtma narxida balansdan yechildi."
          );
          qc.invalidateQueries({ queryKey: ["ai-availability"] });
        }
      } else {
        setPreviews([]);
        setParseErr(data);
      }
    },
    onError: () => message.error("Server xatosi. Qayta urinib ko'ring."),
  });

  const createM = useMutation({
    mutationFn: (toCreate: Preview[]) =>
      api
        .post("order/ai-create-confirmed", {
          market_id: market?.id,
          orders: toCreate.map((p) => ({
            customer_name: p.customer_name,
            phone_number: cleanPhone(p.phone_number),
            extra_number: p.extra_number || undefined,
            district_id: p.district_id,
            address: p.address || undefined,
            order_item_info: p.items.map((i) => ({
              product_id: i.product_id,
              quantity: i.quantity,
            })),
            total_price: p.total_price,
            comment: p.comment || undefined,
            operator: p.operator || undefined,
            where_deliver: p.where_deliver || undefined,
            // Faqat operator tasdiqlagan bo'lsa almashtirish sifatida jo'natiladi.
            replaced_order_id:
              p.replacement_confirmed && p.replaced_order_id
                ? p.replaced_order_id
                : undefined,
          })),
        })
        .then((r) => r.data as ConfirmResponse),
    onSuccess: (data, toCreate) => {
      const okRows: CreatedRow[] = [];
      const createdIds = new Set<string>();
      let insuff = 0;
      let dup = 0;
      let other = 0;
      const errById = new Map<string, string>();
      const failNames: string[] = [];
      data.results.forEach((r, i) => {
        if (r.ok) {
          createdIds.add(toCreate[i].id);
          createdSigs.current.add(previewSig(toCreate[i])); // dublikat himoya
          okRows.push({
            order_number: r.order_number,
            customer_name: r.customer_name || toCreate[i].customer_name,
            phone_number: toCreate[i].phone_number,
            district_label: toCreate[i].district_name,
            total_price: toCreate[i].total_price,
            items: toCreate[i].items.length,
            is_replacement: !!(
              toCreate[i].replacement_confirmed &&
              toCreate[i].replaced_order_id
            ),
            created_at: Date.now(),
          });
        } else {
          if (r.reason === "insufficient") insuff++;
          else if (r.reason === "duplicate") dup++;
          else other++;
          // Kartaga aynan sababni yozamiz (yashil "Tayyor" bo'lib qolmasin).
          errById.set(toCreate[i].id, reasonText(r.reason));
          failNames.push(
            `${toCreate[i].customer_name || "Ismsiz"}: ${reasonText(r.reason)}`
          );
        }
      });
      if (okRows.length) {
        setCreated((prev) => [...okRows, ...prev]);
        message.success(`✅ ${okRows.length} ta buyurtma yaratildi`);
        qc.invalidateQueries();
        // Matn + rasmlarni tozalaymiz — xuddi shu matn/rasmni qayta tahlil qilib
        // buyurtmani ikkinchi marta yaratib qo'ymaslik uchun (parse tugmasi ham o'chadi).
        setText("");
        setImages([]);
        setParseErr(null);
      }
      // Yaratilganlarni olib tashlaymiz, muvaffaqiyatsizlarga xato belgisini qo'yamiz.
      setPreviews((prev) =>
        prev
          .filter((p) => !createdIds.has(p.id))
          .map((p) =>
            errById.has(p.id)
              ? { ...p, createError: errById.get(p.id) }
              : p
          )
      );
      if (insuff)
        message.warning(`${insuff} ta buyurtma yaratilmadi — balans yetmadi`);
      if (dup) message.warning(`${dup} ta dublikat o'tkazib yuborildi`);
      if (other && failNames.length)
        message.error(failNames.join(" · "));
    },
    onError: () => message.error("Server xatosi. Qayta urinib ko'ring."),
  });

  const busy = createM.isPending;
  const updatePreview = (id: string, patch: Partial<Preview>) =>
    setPreviews((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
    );
  const updateItem = (id: string, idx: number, patch: Partial<PItem>) =>
    setPreviews((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              items: p.items.map((it, i) =>
                i === idx ? { ...it, ...patch } : it
              ),
            }
          : p
      )
    );
  const removePreview = (id: string) =>
    setPreviews((prev) => prev.filter((p) => p.id !== id));
  const addItem = (id: string) =>
    setPreviews((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, items: [...p.items, { name: "", quantity: 1 }] }
          : p
      )
    );
  const removeItem = (id: string, idx: number) =>
    setPreviews((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, items: p.items.filter((_, i) => i !== idx) }
          : p
      )
    );

  const readyList = previews.filter((p) => evalPreview(p).ready);

  // Qayta tahlil joriy (tahrirlangan, tasdiqlanmagan) kartalarni o'chiradi —
  // avval tasdiq so'raymiz (tahrirlar bekorga yo'qolmasin).
  const handleParse = () => {
    if (
      previews.length > 0 &&
      !window.confirm(
        "Joriy tasdiqlanmagan buyurtmalar (va tahrirlaringiz) o'chib, matn qayta tahlil qilinadi. Davom etasizmi?"
      )
    )
      return;
    parseM.mutate();
  };
  const createdTotal = created.reduce((s, c) => s + (c.total_price || 0), 0);

  // Qadam holatlari
  const hasPreviews = previews.length > 0;
  const step2: StepState = hasPreviews ? "done" : "current";
  const step3: StepState = hasPreviews ? "current" : "pending";

  return (
    <div className="px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-4 md:gap-5">
        {/* Page Header */}
        <div className="flex items-center gap-3.5">
          <button
            onClick={() => navigate(buildAdminPath("orders"))}
            className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:bg-bp-strip"
          >
            <ArrowLeft className="size-[18px]" />
          </button>
          <IconTile icon={<Sparkles />} tone="gradient" size="lg" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
              AI orqali buyurtma
            </h1>
            <p className="m-0 text-[13px] text-bp-muted">
              Matn yozing — AI buyurtma(lar)ni to'ldiradi, siz tasdiqlaysiz
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4 md:gap-5 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          {/* Steps Sidebar */}
          <div className="min-w-0 lg:sticky lg:top-6">
            <Card className="px-5 pt-5">
              {/* Step 1 — Market (faqat admin/registrator) */}
              {!isMarketOrOperator && (
                <div className="flex gap-3.5">
                  <StepCircle state="done" nextState={step2}>
                    <Check className="size-5" />
                  </StepCircle>
                  <div className="flex min-w-0 flex-1 flex-col gap-1 pb-5 pt-0.5">
                    <div className="flex items-center gap-2">
                      <StepBadge state="done" label="1-qadam" />
                      <Check className="size-4 text-bp-ok" />
                    </div>
                    <h3 className="m-0 text-sm font-semibold text-bp-text">
                      Market tanlandi
                    </h3>
                    <div className="mt-2 rounded-bp-in border border-transparent bg-bp-sub px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className={cx("flex size-8 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.green)}>
                          <Store className="size-4" />
                        </div>
                        <p
                          className="m-0 truncate text-[13px] font-semibold capitalize text-bp-text"
                          title={market?.name}
                        >
                          {market?.name || "—"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2 — Matn kiritish */}
              <div className="flex gap-3.5">
                <StepCircle state={step2} nextState={step3}>
                  {step2 === "done" ? (
                    <Check className="size-5" />
                  ) : (
                    <Bot className="size-5" />
                  )}
                </StepCircle>
                <div className="flex min-w-0 flex-1 flex-col gap-1 pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <StepBadge
                      state={step2}
                      label={isMarketOrOperator ? "1-qadam" : "2-qadam"}
                    />
                    {step2 === "current" && (
                      <span className="text-xs font-semibold text-bp-brand-ink">Hozirgi</span>
                    )}
                  </div>
                  <h3 className="m-0 text-sm font-semibold text-bp-text">
                    Matn kiritish
                  </h3>
                  <p className="m-0 text-xs text-bp-muted">
                    Buyurtma matnini yozing va tahlil qiling
                  </p>
                </div>
              </div>

              {/* Step 3 — Tasdiqlash & yaratish */}
              <div className="flex gap-3.5">
                <StepCircle state={step3} last>
                  <CheckCircle2
                    className={`size-5 ${
                      step3 === "pending"
                        ? "text-bp-faint"
                        : "text-white"
                    }`}
                  />
                </StepCircle>
                <div className="flex min-w-0 flex-1 flex-col gap-1 pb-5 pt-0.5">
                  <div className="flex items-center gap-2">
                    <StepBadge
                      state={step3}
                      label={isMarketOrOperator ? "2-qadam" : "3-qadam"}
                    />
                    {step3 === "current" && (
                      <span className="text-xs font-semibold text-bp-brand-ink">Hozirgi</span>
                    )}
                  </div>
                  <h3
                    className={`m-0 text-sm ${
                      step3 === "pending"
                        ? "font-medium text-bp-faint"
                        : "font-semibold text-bp-text"
                    }`}
                  >
                    Tasdiqlash & yaratish
                  </h3>

                  {(hasPreviews || created.length > 0) && (
                    <div className="mt-2 flex flex-col gap-1.5 rounded-bp-in bg-bp-brand-soft px-3 py-2.5">
                      {hasPreviews && (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-bp-muted">
                            Topildi / tayyor:
                          </span>
                          <span className="font-semibold text-bp-brand-ink bp-num">
                            {previews.length} / {readyList.length}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-bp-muted">
                          Yaratildi:
                        </span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300 bp-num">
                          {created.length} ta
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </div>

          {/* Main Content */}
          <div className="flex min-w-0 flex-col gap-4 md:gap-5">
            {/* Textarea card */}
            <Card className="overflow-hidden">
              <div className="flex items-center gap-3 border-b border-bp-border px-4 py-4 md:px-5">
                <IconTile icon={<Bot />} tone="gradient" />
                <div className="min-w-0">
                  <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                    Buyurtma matni
                  </h2>
                  <p className="m-0 text-xs text-bp-muted">
                    Buyurtmani matn bilan yozing yoki rasm (varaq/skrinshot)
                    yuklang
                  </p>
                </div>
              </div>
              <div className="space-y-3 p-4 md:p-5">
                <textarea
                  rows={5}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={4000}
                  placeholder={
                    "Masalan:\n" +
                    "Dilnoza, 901112233, Toshkent Chilonzor, 2 dona olma, 150 ming\n" +
                    "Akmal, 935556677, Andijon Asaka, 1 televizor, 3 mln"
                  }
                  className="block max-h-[70vh] min-h-[120px] w-full resize-y rounded-bp-in border border-bp-line bg-bp-card px-3.5 py-3 text-sm leading-relaxed text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:min-h-[216px] max-md:text-base"
                />

                {/* Rasm orqali buyurtma — yuklangan rasmlar (vision) */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleFiles(e.target.files);
                    e.target.value = ""; // bir xil faylni qayta tanlash mumkin bo'lsin
                  }}
                />
                {images.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {images.map((img, i) => (
                      <div
                        key={i}
                        className="group relative size-20 overflow-hidden rounded-bp-in border border-bp-border bg-bp-sub"
                      >
                        <img
                          src={img.preview}
                          alt={img.name}
                          className="size-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeImage(i)}
                          className="bp-focus absolute right-1 top-1 flex size-5 cursor-pointer items-center justify-center rounded-full bg-bp-text text-bp-main transition-colors hover:bg-bp-danger hover:text-white max-md:size-6"
                          title="O'chirish"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={images.length >= MAX_IMAGES || parseM.isPending}
                      className={`bp-focus flex h-9 items-center gap-1.5 rounded-bp-ctl border px-3 text-[13px] font-semibold transition-colors max-md:h-11 ${
                        images.length >= MAX_IMAGES || parseM.isPending
                          ? "cursor-not-allowed border-bp-border text-bp-dis-fg"
                          : "cursor-pointer border-bp-focus text-bp-brand-ink hover:bg-bp-brand-soft"
                      }`}
                      title="Buyurtma varag'i / skrinshot rasmini yuklang"
                    >
                      <ImagePlus className="size-4" /> Rasm
                      {images.length > 0 ? ` (${images.length}/${MAX_IMAGES})` : ""}
                    </button>
                    <span className="text-xs text-bp-faint bp-num">
                      {text.length}/4000 belgi
                    </span>
                  </div>
                  <button
                    onClick={handleParse}
                    disabled={
                      (!text.trim() && !images.length) || parseM.isPending
                    }
                    className={`bp-focus inline-flex h-11 items-center justify-center gap-2 rounded-bp-ctl px-[22px] text-sm font-semibold transition-colors max-md:h-12 max-md:w-full ${
                      (!text.trim() && !images.length) || parseM.isPending
                        ? "cursor-not-allowed bg-bp-dis-bg text-bp-dis-fg"
                        : hasPreviews
                          ? "cursor-pointer border border-bp-focus bg-bp-card text-bp-brand-ink hover:bg-bp-brand-soft"
                          : "bp-primary cursor-pointer shadow-bp-brand hover:bg-bp-primary-hover"
                    }`}
                  >
                    {parseM.isPending ? (
                      <>
                        <Loader2 className="size-4 animate-spin" /> Tahlil
                        qilinmoqda...
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-4" /> Tahlil qilish
                      </>
                    )}
                  </button>
                </div>

                {parseErr && !parseErr.ok && (
                  <div
                    className={`flex items-start gap-2.5 rounded-bp-in px-3.5 py-3 text-[13px] ${
                      parseErr.reason === "insufficient"
                        ? "bg-bp-warn-soft text-bp-warn"
                        : "bg-bp-bad-soft text-bp-bad"
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <div>{reasonText(parseErr.reason)}</div>
                      {parseErr.reason === "insufficient" &&
                        parseErr.balance != null &&
                        parseErr.price != null && (
                          <div className="mt-1 flex items-center gap-1 text-xs bp-num">
                            <Wallet className="size-3" /> Balans:{" "}
                            {som(parseErr.balance)} so'm · kerak:{" "}
                            {som(parseErr.price)} so'm
                          </div>
                        )}
                    </div>
                  </div>
                )}
              </div>
            </Card>

            {/* AI tahlil qilayotgani — ko'zga tashlanadigan loading */}
            {parseM.isPending && (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-bp-card border-2 border-dashed border-bp-focus bg-bp-card px-6 py-9 text-center text-bp-text">
                <div className="relative mb-2">
                  <div className="bp-primary flex size-16 items-center justify-center rounded-[10px] animate-pulse">
                    <Bot className="size-[30px]" />
                  </div>
                  <Sparkles className="absolute -right-1.5 -top-1.5 size-5 animate-ping text-bp-brand" />
                  <Sparkles className="absolute -bottom-1 -left-1.5 size-4 animate-pulse text-bp-brand" />
                </div>
                <p className="m-0 text-base font-bold text-bp-text">
                  AI buyurtmalarni tahlil qilmoqda...
                </p>
                <p className="m-0 text-sm text-bp-muted">
                  Mijoz, manzil, mahsulot va narx aniqlanmoqda
                </p>
                <div className="mt-2.5 flex gap-1.5">
                  <span className="size-2 animate-bounce rounded-full bg-bp-focus [animation-delay:-0.3s]" />
                  <span className="size-2 animate-bounce rounded-full bg-bp-focus [animation-delay:-0.15s]" />
                  <span className="size-2 animate-bounce rounded-full bg-bp-focus" />
                </div>
              </div>
            )}

            {/* Confirmation cards */}
            {hasPreviews && !parseM.isPending && (
              <div className="flex flex-col gap-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="m-0 flex items-center gap-2 text-base font-bold tracking-[-0.02em] text-bp-text">
                    <ClipboardList className="size-5 text-bp-brand-ink" />
                    Tasdiqlash
                    <span className="text-[13px] font-medium text-bp-faint">
                      ({previews.length} ta topildi)
                    </span>
                  </h2>
                  <button
                    onClick={() => createM.mutate(readyList)}
                    disabled={readyList.length === 0 || busy}
                    className={`bp-focus inline-flex h-11 items-center justify-center gap-2 rounded-bp-ctl px-5 text-sm font-semibold transition-colors max-md:h-12 max-md:w-full ${
                      readyList.length === 0 || busy
                        ? "cursor-not-allowed bg-bp-dis-bg text-bp-dis-fg"
                        : "bp-primary cursor-pointer shadow-bp-brand hover:bg-bp-primary-hover"
                    }`}
                  >
                    {busy ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-4" />
                    )}
                    Tayyorlarni yaratish ({readyList.length})
                  </button>
                </div>

                {previews.map((p, cardIdx) => {
                  const { ready, issues } = evalPreview(p);
                  return (
                    <div
                      key={p.id}
                      className={`overflow-hidden rounded-bp-card border border-l-[5px] border-bp-border bg-bp-card text-bp-text shadow-bp-card ${
                        ready
                          ? "border-l-green-600 dark:border-l-green-400"
                          : "border-l-amber-600 dark:border-l-amber-400"
                      }`}
                    >
                      {/* header — buyurtmani ajratib turadi (raqam + mijoz ismi) */}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2 border-b border-bp-border px-3.5 py-2.5 ${
                          ready
                            ? "bg-bp-ok-soft"
                            : "bg-bp-warn-soft"
                        }`}
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5">
                          <span
                            className={`flex size-[26px] shrink-0 items-center justify-center rounded-[10px] text-xs font-bold text-white dark:text-bp-main ${
                              ready
                                ? "bg-green-600 dark:bg-green-400"
                                : "bg-amber-600 dark:bg-amber-400"
                            }`}
                          >
                            {cardIdx + 1}
                          </span>
                          <span className="truncate text-sm font-semibold text-bp-text">
                            {p.customer_name?.trim() || "Ismsiz buyurtma"}
                          </span>
                          {ready ? (
                            <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-bp-ok-soft px-2.5 text-xs font-semibold text-bp-ok">
                              <CheckCircle2 className="size-3" /> Tayyor
                            </span>
                          ) : (
                            <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-bp-warn-soft px-2.5 text-xs font-semibold text-bp-warn">
                              <AlertTriangle className="size-3" />{" "}
                              {issues.length} ta kamchilik
                            </span>
                          )}
                        </div>
                        <div className="ml-auto flex shrink-0 items-center gap-1.5">
                          <button
                            onClick={() => createM.mutate([p])}
                            disabled={!ready || busy}
                            className={`bp-focus h-8 rounded-bp-ctl px-3 text-[13px] font-semibold transition-colors max-md:h-10 max-md:px-4 ${
                              !ready || busy
                                ? "cursor-not-allowed bg-bp-sub text-bp-faint"
                                : "cursor-pointer bg-bp-brand-soft text-bp-brand-ink hover:bg-bp-brand-press"
                            }`}
                          >
                            Yaratish
                          </button>
                          <button
                            onClick={() => removePreview(p.id)}
                            className="bp-focus flex size-8 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-danger transition-colors hover:bg-bp-bad-soft max-md:size-10"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-3 p-3.5">
                        {/* fields — zich 3 ustun */}
                        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-x-3">
                          <div>
                            <label className={labelCls}>
                              <User className="w-3.5 h-3.5" /> Mijoz
                            </label>
                            <input
                              value={p.customer_name || ""}
                              placeholder="Ism"
                              onChange={(e) =>
                                updatePreview(p.id, {
                                  customer_name: e.target.value,
                                })
                              }
                              className={`${inputCls} ${
                                p.customer_name?.trim() ? okBorder : errBorder
                              }`}
                            />
                            {!p.customer_name?.trim() && (
                              <FieldHint>Mijoz ismi kerak</FieldHint>
                            )}
                          </div>
                          <div>
                            <label className={labelCls}>
                              <Phone className="w-3.5 h-3.5" /> Telefon
                            </label>
                            <input
                              value={p.phone_number || ""}
                              placeholder="+998..."
                              onChange={(e) =>
                                updatePreview(p.id, {
                                  phone_number: e.target.value,
                                })
                              }
                              className={`${inputCls} ${
                                p.phone_number?.trim() ? okBorder : errBorder
                              }`}
                            />
                            {!p.phone_number?.trim() ? (
                              <FieldHint>Telefon raqam kerak</FieldHint>
                            ) : !cleanPhone(p.phone_number) ? (
                              <FieldHint>
                                Telefon noto'g'ri (+998XXXXXXXXX)
                              </FieldHint>
                            ) : null}
                          </div>
                          <div>
                            <label className={labelCls}>
                              <Phone className="w-3.5 h-3.5" /> Qo'shimcha raqam
                            </label>
                            <input
                              value={p.extra_number || ""}
                              placeholder="ixtiyoriy"
                              onChange={(e) =>
                                updatePreview(p.id, {
                                  extra_number: e.target.value,
                                })
                              }
                              className={`${inputCls} ${okBorder}`}
                            />
                          </div>
                          {/* Viloyat — barcha viloyatlar (DB), tahrirlanadi */}
                          <div>
                            <label className={labelCls}>
                              <MapPin className="w-3.5 h-3.5" /> Viloyat
                            </label>
                            <Select
                              showSearch
                              optionFilterProp="label"
                              className={`w-full ${selSel}`}
                              placeholder="Viloyatni tanlang"
                              status={!p.region_id ? "error" : undefined}
                              value={p.region_id}
                              loading={geoQ.isLoading}
                              options={regions.map((r) => ({
                                value: r.id,
                                label: r.name,
                              }))}
                              onChange={(v) => {
                                const r = regions.find((x) => x.id === v);
                                updatePreview(p.id, {
                                  region_id: v,
                                  region_name: r?.name,
                                  district_id: undefined,
                                  district_name: undefined,
                                });
                              }}
                            />
                            {!p.region_id && (
                              <FieldHint>Viloyat tanlanmagan</FieldHint>
                            )}
                          </div>
                          {/* Tuman / Shahar — tanlangan viloyat tumanlari (DB) */}
                          <div>
                            <label className={labelCls}>
                              <MapPin className="w-3.5 h-3.5" /> Tuman / Shahar
                            </label>
                            <Select
                              showSearch
                              optionFilterProp="label"
                              className={`w-full ${selSel}`}
                              placeholder={
                                p.region_id
                                  ? "Tuman/shaharni tanlang"
                                  : "Avval viloyatni tanlang"
                              }
                              status={!p.district_id ? "error" : undefined}
                              value={p.district_id}
                              disabled={!p.region_id}
                              options={allDistricts
                                .filter((d) => d.region_id === p.region_id)
                                .map((d) => ({ value: d.id, label: d.name }))}
                              onChange={(v) => {
                                const d = allDistricts.find((x) => x.id === v);
                                updatePreview(p.id, {
                                  district_id: v,
                                  district_name: d?.name,
                                });
                              }}
                            />
                            {p.region_id && !p.district_id && (
                              <FieldHint>Tuman/shahar tanlanmagan</FieldHint>
                            )}
                          </div>
                          <div>
                            <label className={labelCls}>
                              <Wallet className="w-3.5 h-3.5" /> Narx (so'm)
                            </label>
                            <input
                              inputMode="numeric"
                              value={
                                p.total_price != null ? som(p.total_price) : ""
                              }
                              placeholder="0"
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, "");
                                updatePreview(p.id, {
                                  total_price: digits ? Number(digits) : undefined,
                                  // Operator narxni tahrirladi = ATAYLAB tasdiqladi
                                  // (kichik/0 narx ham endi qabul qilinadi).
                                  price_confirmed: true,
                                });
                              }}
                              className={`${inputCls} ${
                                p.replacement_confirmed && p.replaced_order_id
                                  ? p.total_price != null
                                    ? okBorder
                                    : errBorder
                                  : p.total_price != null &&
                                      (p.total_price >= PRICE_CONFIRM_THRESHOLD ||
                                        p.price_confirmed)
                                    ? okBorder
                                    : errBorder
                              }`}
                            />
                            {p.replacement_confirmed && p.replaced_order_id ? (
                              p.total_price == null && (
                                <FieldHint>Narx kerak (0 bo'lsa 0 yozing)</FieldHint>
                              )
                            ) : p.total_price == null ? (
                              <FieldHint>Narx yozing</FieldHint>
                            ) : p.total_price < PRICE_CONFIRM_THRESHOLD &&
                              !p.price_confirmed ? (
                              <FieldHint>
                                {p.total_price === 0
                                  ? "0 (bepul)"
                                  : `Juda kichik (${som(p.total_price)})`}{" "}
                                — to'g'ri bo'lsa narxni qayta kiritib tasdiqlang
                              </FieldHint>
                            ) : null}
                          </div>
                          {/* Mutaxassis (operator) */}
                          <div>
                            <label className={labelCls}>
                              <User className="w-3.5 h-3.5" /> Mutaxassis
                            </label>
                            <input
                              value={p.operator || ""}
                              placeholder="ixtiyoriy"
                              onChange={(e) =>
                                updatePreview(p.id, { operator: e.target.value })
                              }
                              className={`${inputCls} ${okBorder}`}
                            />
                          </div>
                          {/* Yetkazish turi — Mutaxassis yonidagi bo'sh joyni to'ldiradi */}
                          <div className="md:col-span-2">
                            <label className={labelCls}>
                              <Truck className="w-3.5 h-3.5" /> Yetkazish turi
                            </label>
                            <div className="flex gap-1.5">
                              {(
                                [
                                  { v: "center", label: "Markazdan olib ketadi" },
                                  { v: "address", label: "Manzilga yetkazish" },
                                ] as const
                              ).map((opt) => {
                                const active =
                                  (p.where_deliver || "center") === opt.v;
                                return (
                                  <button
                                    key={opt.v}
                                    type="button"
                                    onClick={() =>
                                      updatePreview(p.id, {
                                        where_deliver: opt.v,
                                      })
                                    }
                                    className={`bp-focus h-[34px] flex-1 cursor-pointer truncate rounded-bp-ctl border px-2 text-xs font-semibold transition-colors max-md:h-11 ${
                                      active
                                        ? "border-bp-focus bg-bp-brand-soft text-bp-brand-ink"
                                        : "border-bp-line bg-bp-card text-bp-muted hover:border-bp-line-hover"
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          {/* Manzil */}
                          <div className="md:col-span-3">
                            <label className={labelCls}>
                              <MapPin className="w-3.5 h-3.5" /> Manzil (ixtiyoriy)
                            </label>
                            <input
                              value={p.address || ""}
                              placeholder="Ko'cha, uy..."
                              onChange={(e) =>
                                updatePreview(p.id, { address: e.target.value })
                              }
                              className={`${inputCls} ${okBorder}`}
                            />
                          </div>
                        </div>

                        {/* items */}
                        <div className="space-y-1.5">
                          <label
                            className={`${labelCls} ${
                              p.items.length === 0 ||
                              p.items.some((it) => !it.product_id)
                                ? "!text-bp-bad"
                                : ""
                            }`}
                          >
                            <ShoppingCart className="w-3.5 h-3.5" /> Mahsulotlar
                            {p.items.some((it) => !it.product_id) && (
                              <span className="inline-flex h-5 items-center rounded-full bg-bp-bad-soft px-1.5 text-xs font-bold text-bp-bad">
                                {p.items.filter((it) => !it.product_id).length}{" "}
                                aniqlanmagan
                              </span>
                            )}
                          </label>
                          {p.items.length === 0 && (
                            <div className="flex items-center gap-1.5 rounded-bp-in border border-bp-danger-line bg-bp-bad-soft px-2.5 py-2 text-xs text-bp-bad">
                              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                              Mahsulot topilmadi — pastdan qo'shing
                            </div>
                          )}
                          {p.items.map((it, idx) => (
                            <div
                              key={idx}
                              className={`flex items-center gap-2 rounded-bp-in border px-2 py-1.5 ${
                                it.product_id
                                  ? "border-transparent bg-bp-sub"
                                  : "border-bp-danger-line bg-bp-bad-soft"
                              }`}
                            >
                              <input
                                inputMode="numeric"
                                value={it.quantity}
                                onChange={(e) =>
                                  updateItem(p.id, idx, {
                                    quantity: Math.max(
                                      1,
                                      Number(e.target.value.replace(/\D/g, "")) ||
                                        1
                                    ),
                                  })
                                }
                                className="h-8 w-11 shrink-0 rounded-bp-ctl border border-bp-line bg-bp-card px-1.5 text-center text-[13px] font-semibold text-bp-text outline-none transition bp-num focus:border-bp-focus focus:shadow-bp-ring max-md:h-10 max-md:w-12 max-md:text-base"
                              />
                              <span className="text-xs text-bp-faint">×</span>
                              {it.product_id ? (
                                <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-[13px] text-bp-text">
                                  <CheckCircle2 className="size-3.5 shrink-0 text-bp-ok" />
                                  {it.resolved_name || it.name}
                                </span>
                              ) : (
                                <Select
                                  showSearch
                                  optionFilterProp="label"
                                  className={`flex-1 ${selSel}`}
                                  status={it.candidates?.length ? "warning" : "error"}
                                  loading={productsQ.isLoading}
                                  placeholder={
                                    it.candidates?.length
                                      ? `"${it.name}" — qaysi biri?`
                                      : `"${it.name}" topilmadi — ro'yxatdan tanlang`
                                  }
                                  value={undefined}
                                  options={(() => {
                                    const candIds = new Set(
                                      (it.candidates ?? []).map((c) => c.id)
                                    );
                                    const groups: {
                                      label: string;
                                      options: { value: string; label: string }[];
                                    }[] = [];
                                    if (it.candidates?.length) {
                                      groups.push({
                                        label: "AI o'xshashini topdi",
                                        options: it.candidates.map((c) => ({
                                          value: c.id,
                                          label: c.name,
                                        })),
                                      });
                                    }
                                    groups.push({
                                      label: "Barcha mahsulotlar",
                                      options: allProducts
                                        .filter((pr) => !candIds.has(pr.id))
                                        .map((pr) => ({
                                          value: pr.id,
                                          label: pr.name,
                                        })),
                                    });
                                    return groups;
                                  })()}
                                  onChange={(v) => {
                                    const prod =
                                      allProducts.find((x) => x.id === v) ||
                                      it.candidates?.find((x) => x.id === v);
                                    updateItem(p.id, idx, {
                                      product_id: v,
                                      resolved_name: prod?.name,
                                    });
                                  }}
                                />
                              )}
                              <button
                                type="button"
                                onClick={() => removeItem(p.id, idx)}
                                title="Olib tashlash"
                                className="bp-focus flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-faint transition-colors hover:bg-bp-bad-soft hover:text-bp-danger max-md:size-10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => addItem(p.id)}
                            className="bp-focus flex h-[30px] cursor-pointer items-center gap-1 rounded-bp-ctl px-2 text-xs font-semibold text-bp-brand-ink transition-colors hover:bg-bp-brand-soft max-md:h-10"
                          >
                            <Plus className="w-3.5 h-3.5" /> Mahsulot qo'shish
                          </button>
                        </div>

                        {/* Almashtirish (AI avto-aniqladi — operator TASDIQLAYDI) */}
                        {(p.is_replacement ||
                          !!p.replacement_candidates?.length) && (
                          <div className="space-y-2 rounded-bp-in bg-bp-warn-soft p-3">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-bp-warn">
                              <Repeat className="w-3.5 h-3.5" /> AI buni
                              almashtirish deb topdi
                            </div>
                            {p.replacement_candidates?.length ? (
                              <>
                                <label className="flex items-start gap-2 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={!!p.replacement_confirmed}
                                    onChange={(e) =>
                                      updatePreview(p.id, {
                                        replacement_confirmed: e.target.checked,
                                      })
                                    }
                                    className="mt-0.5 w-4 h-4 accent-amber-600 cursor-pointer flex-shrink-0"
                                  />
                                  <span className="text-xs text-bp-warn">
                                    Ha, almashtirish sifatida yaratilsin — eski
                                    buyurtma kuryer orqali qaytariladi (narx 0
                                    bo'lishi mumkin).
                                  </span>
                                </label>
                                {p.replacement_confirmed ? (
                                  <Select
                                    className={`w-full ${selSel}`}
                                    value={p.replaced_order_id}
                                    placeholder="Eski buyurtmani tanlang"
                                    status={
                                      !p.replaced_order_id ? "error" : undefined
                                    }
                                    allowClear
                                    onChange={(v) =>
                                      updatePreview(p.id, {
                                        replaced_order_id: v || undefined,
                                      })
                                    }
                                    options={p.replacement_candidates.map(
                                      (c) => ({
                                        value: c.id,
                                        label: `#${c.order_number} · ${formatDate(
                                          c.created_at
                                        )} · ${c.items} · ${som(
                                          c.total_price
                                        )} so'm`,
                                      })
                                    )}
                                  />
                                ) : (
                                  <p className="m-0 text-xs text-bp-muted">
                                    Tasdiqlanmasa — oddiy buyurtma sifatida
                                    yaratiladi (narx &gt; 0 kerak).
                                  </p>
                                )}
                              </>
                            ) : (
                              <p className="m-0 text-xs text-bp-warn">
                                Bu telefon bo'yicha sotilgan eski buyurtma
                                topilmadi — oddiy buyurtma sifatida yaratiladi.
                              </p>
                            )}
                          </div>
                        )}

                        {p.comment && (
                          <div className="flex items-start gap-1.5 text-xs text-bp-muted">
                            <span>💬</span>
                            <span>{p.comment}</span>
                          </div>
                        )}
                        {!ready && (
                          <div className="flex items-start gap-1.5 border-t border-bp-border pt-2.5 text-xs text-bp-warn">
                            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                            <span>{issues.join(" · ")}</span>
                          </div>
                        )}
                        {p.createError && (
                          <div className="flex items-start gap-1.5 rounded-bp-in bg-bp-bad-soft p-2 text-xs text-bp-bad">
                            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                            <span>Yaratilmadi: {p.createError}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Created orders — asosiy buyurtmalar jadvali bilan bir xil */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="m-0 flex items-center gap-2.5 text-base font-bold tracking-[-0.02em] text-bp-text">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-bp-ok-soft text-bp-ok">
                    <CheckCircle2 className="size-4" />
                  </div>
                  Yaratilgan buyurtmalar
                  {created.length > 0 && (
                    <span className="text-[13px] font-medium text-bp-faint">
                      ({created.length} ta)
                    </span>
                  )}
                </h2>
                {created.length > 0 && (
                  <span className="font-semibold text-bp-text bp-num">
                    Jami: {som(createdTotal)} so'm
                  </span>
                )}
              </div>

              {created.length === 0 ? (
                <Card className="flex flex-col items-center justify-center gap-1.5 px-6 py-11 text-center">
                  <div className="mb-1.5 flex size-14 items-center justify-center rounded-[10px] bg-bp-sub text-bp-faint">
                    <ShoppingCart className="size-[26px]" />
                  </div>
                  <p className="m-0 text-bp-muted">
                    Hali buyurtma yaratilmadi
                  </p>
                  <p className="m-0 text-xs text-bp-faint">
                    Yuqorida matn yozib, tasdiqlangach shu yerda ko'rinadi
                  </p>
                </Card>
              ) : (
                <>
                {/* Kompyuter: jadval */}
                <Card className="hidden overflow-hidden lg:block">
                  <div className={TABLE.wrap}>
                    <table className={cx(TABLE.table, "min-w-[760px]")}>
                      <thead>
                        <tr className={TABLE.headRow}>
                          <th className={cx(TABLE.th, "w-12")}>
                            #
                          </th>
                          <th className={cx(TABLE.th, "min-w-[180px] max-w-[250px]")}>
                            Mijoz
                          </th>
                          <th className={TABLE.th}>
                            Telefon
                          </th>
                          <th className={cx(TABLE.th, "min-w-[100px]")}>
                            Tuman
                          </th>
                          <th className={cx(TABLE.th, "min-w-[100px]")}>
                            Market
                          </th>
                          <th className={TABLE.th}>
                            Holat
                          </th>
                          <th className={cx(TABLE.th, "text-right")}>
                            Narx
                          </th>
                          <th className={TABLE.th}>
                            Sana
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {created.map((c, i) => (
                          <tr
                            key={i}
                            className={TABLE.row}
                          >
                            <td className="px-4 py-3 text-bp-faint bp-num">
                              {i + 1}
                            </td>
                            <td className="max-w-[250px] px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <div className="bp-primary flex size-8 shrink-0 items-center justify-center rounded-[10px]">
                                  <User className="size-4" />
                                </div>
                                <div className="min-w-0">
                                  <span
                                    className="block truncate font-semibold capitalize text-bp-text"
                                    title={c.customer_name}
                                  >
                                    {c.customer_name || "—"}
                                  </span>
                                  <span className="inline-flex items-center gap-1.5">
                                    {c.order_number != null && (
                                      <span className="text-xs font-semibold text-bp-brand-ink bp-num">
                                        #{c.order_number}
                                      </span>
                                    )}
                                    {c.is_replacement && (
                                      <span
                                        title="Almashtirish"
                                        className="inline-flex items-center rounded-md bg-bp-warn-soft px-1 py-0.5 text-bp-warn"
                                      >
                                        <Repeat className="size-3" />
                                      </span>
                                    )}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-bp-muted bp-num">
                              {formatPhone(c.phone_number)}
                            </td>
                            <td className="px-4 py-3 text-bp-muted">
                              <div className="flex items-center gap-1.5">
                                <MapPin className="size-3.5 shrink-0 text-bp-faint" />
                                <span className="truncate">
                                  {c.district_label || "—"}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-bp-muted">
                              <span className="block truncate capitalize">
                                {market?.name || "—"}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <Pill tone="sky">
                                Yangi
                              </Pill>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right bp-num">
                              <span className="font-semibold text-bp-text">
                                {som(c.total_price)}
                              </span>
                              <span className="ml-1 text-xs font-medium text-bp-muted">
                                so'm
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-bp-muted bp-num">
                              {formatDateTime(c.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>

                {/* Planshet va telefon: kartalar (jadvaldagi ma'lumotning o'zi) */}
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 lg:hidden">
                  {created.map((c, i) => (
                    <Card key={i} className="flex flex-col gap-2.5 p-3.5">
                      <div className="flex items-start gap-2.5">
                        <div className="bp-primary flex size-8 shrink-0 items-center justify-center rounded-[10px]">
                          <User className="size-4" />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span
                            className="truncate text-[15px] font-bold capitalize text-bp-text"
                            title={c.customer_name}
                          >
                            <span className="font-medium text-bp-faint bp-num">{i + 1}.</span>{" "}
                            {c.customer_name || "—"}
                          </span>
                          <span className="flex min-w-0 items-center gap-1.5 text-xs text-bp-muted">
                            {c.order_number != null && (
                              <span className="font-bold text-bp-brand-ink bp-num">
                                #{c.order_number}
                              </span>
                            )}
                            <span className="truncate capitalize">
                              {market?.name || "—"}
                            </span>
                            {c.is_replacement && (
                              <span
                                title="Almashtirish"
                                className="inline-flex shrink-0 items-center rounded-md bg-bp-warn-soft px-1 py-0.5 text-bp-warn"
                              >
                                <Repeat className="size-3" />
                              </span>
                            )}
                          </span>
                        </div>
                        <Pill tone="sky">
                          Yangi
                        </Pill>
                      </div>
                      <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[13px] text-bp-muted">
                        <span className="inline-flex items-center gap-1.5 bp-num">
                          <Phone className="size-3.5 text-bp-faint" />
                          {formatPhone(c.phone_number)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="size-3.5 text-bp-faint" />
                          {c.district_label || "—"}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2 border-t border-bp-border pt-2.5">
                        <span className="text-base font-bold text-bp-text bp-num">
                          {som(c.total_price)}{" "}
                          <span className="text-xs font-medium text-bp-muted">
                            so'm
                          </span>
                        </span>
                        <span className="text-xs text-bp-faint bp-num">
                          {formatDateTime(c.created_at)}
                        </span>
                      </div>
                    </Card>
                  ))}
                </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(AiCreateOrder);
