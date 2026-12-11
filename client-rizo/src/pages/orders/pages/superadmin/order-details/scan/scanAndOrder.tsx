import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import type { RootState } from "../../../../../../app/store";
import Popup from "../../../../../../shared/ui/Popup";
import {
  AlertCircle,
  ArrowLeft,
  Minus,
  Plus,
  X,
  QrCode,
  RefreshCw,
  Package,
  ScanLine,
  AlertTriangle,
  HelpCircle,
  User,
  Phone,
  MapPin,
  ShoppingBag,
  Hash,
  Banknote,
  CheckCircle2,
  XCircle,
  Clock,
  Truck,
  RotateCcw,
  PackagePlus,
  Send,
  Edit3,
  DollarSign,
  MessageSquare,
  Warehouse,
} from "../../../../../../shared/ui/icons";
import { useTranslation } from "react-i18next";
import {
  Form,
  Input,
  message,
  type FormProps,
} from "antd";
import type { FieldType } from "../../../../components/courier/waiting-orders";
import { useOrder } from "../../../../../../shared/api/hooks/useOrder";
import { useApiNotification } from "../../../../../../shared/hooks/useApiNotification";
import { api } from "../../../../../../shared/api";
import ExtraCostProofField, {
  type ProofFieldValue,
} from "../../../../../../shared/components/ExtraCostProofField";
import { Button, TONE_SOFT, cx } from "../../../../../../shared/ui/bp";
import {
  centerReceiveAction,
  returnStageDisplay,
} from "../../../../../../shared/lib/returnStage";

// «Okean» bo'laklari (faqat ko'rinish).
/** Telefonda katta asosiy/ikkinchi amal tugmasi (56 px). */
const BIG_BTN_BASE = "w-full gap-2! text-[15px] touch-manipulation [&_svg]:size-5!";
const BIG_BTN = cx(BIG_BTN_BASE, "h-14!");
/** Oyna ichidagi ichki karta (mijoz, mahsulotlar, forma). */
const INNER = "rounded-bp-in border border-bp-border bg-bp-card-2";
/** Bo'lim sarlavhasi: KATTA HARF 12 / 700. */
const SECTION_H =
  "m-0 mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-bp-muted";
/** Ma'lumot qatoridagi 32 px rangli belgi. */
const ROW_TILE = "flex size-8 shrink-0 items-center justify-center rounded-[10px]";
/** Tasdiqlash bloki ichidagi oq fonli 40 px belgi. */
const CONFIRM_TILE =
  "flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-bp-card";
/** Qahrabo (sariq) ohang: qisman sotish va pochtaga qo'shish bloklari. */
const AMBER_BOX =
  "border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300";
const AMBER_FG = "text-amber-600 dark:text-amber-300";
/** Tasdiqlash blokidagi «Yo'q» / «Ha, ...» tugmalari (48 px, teng eni). */
const CONFIRM_BTN = "flex-1 touch-manipulation";
/** Gradient sarlavhadagi yopish tugmasi va belgi. */
const HERO_CLOSE =
  "bp-focus absolute top-3 right-3 flex size-10 cursor-pointer items-center justify-center rounded-full border-0 bg-white/[0.18] text-white transition-colors hover:bg-white/30 active:scale-90 touch-manipulation";
const HERO_TILE =
  "flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.18] text-white";

interface OrderItem {
  product_id: string;
  name: string;
  quantity: number;
  maxQuantity?: number; // 👈 optional — chunki serverdan kelmasligi mumkin
}

export default function ScanAndOrder() {
  const { token } = useParams();
  const authToken = useSelector((state: RootState) => state.authSlice.token);
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [partleSoldShow, setPartlySoldShow] = useState<boolean>(false);
  const [orderItemInfo, setOrderItemInfo] = useState<OrderItem[]>([]);
  const [totalPrice, setTotalPrice] = useState<number | string>("");
  const [isShow, setIsShow] = useState<boolean>(true);
  const [alertBtnYesNo, setAlertBtnYesNo] = useState<boolean>(false);
  const [select, setSelect] = useState("");
  const [alertBtnYesNoAdd, setAlertBtnYesNoAdd] = useState<boolean>(false);
  const [alertBtnYesNoWaiting, setAlertBtnYesNoWaiting] =
    useState<boolean>(false);
  const [actionTypeOrder, setActionTypeOrder] = useState<
    "sell" | "cancel" | null
  >(null);
  const [isModalOpen, _] = useState(false);
  const [extraCostValue, setExtraCostValue] = useState<string>("");
  // Qo'shimcha xarajat isboti. ⚠️ Bu SAHIFA UNUTILMASLIGI KERAK — kuryer
  // xarajatni uch ekranda kiritadi va QR-skan eng ko'p ishlatiladigani.
  const [proofValue, setProofValue] = useState<ProofFieldValue>({});

  const navigate = useNavigate();
  const role = useSelector((state: RootState) => state.roleSlice.role);

  useEffect(() => {
    if (!isModalOpen) {
      form.resetFields(["extraCost", "comment"]);
      setExtraCostValue("");
    }
  }, [isModalOpen]);

  // Popup ochilganda form va extraCostValue ni tozalash
  useEffect(() => {
    if (isShow) {
      form.resetFields(["extraCost", "comment"]);
      setExtraCostValue("");
    }
  }, [isShow]);

  useEffect(() => {
    if (isShow && order?.data) {
      const initialItems = order?.data?.items?.map((item: any) => ({
        product_id: item.product.id,
        name: item.product.name,
        quantity: item.quantity,
      }));
      setOrderItemInfo(initialItems || []);
    }
  }, [isShow, order]);

  const { handleSuccess, handleApiError, handleWarning } = useApiNotification();
  const orderStatus = order?.data?.status;
  const postStatus = order?.data?.status;
  useEffect(() => {
    if (!token) {
      setError("QR token topilmadi");
      setLoading(false);
      return;
    }

    const fetchOrder = async () => {
      setLoading(true);
      setError("");
      setOrder(null);

      try {
        const path = token.includes("post_")
          ? `post/scan/${token.replace("post_", "")}`
          : `order/qr-code/${token}`;

        /**
         * ⚠️ XOM `fetch` EMAS — umumiy `api`.
         *
         * Avval token Redux'dan olinardi. Interceptor fonda tokenni
         * yangilaganda u `localStorage` ga yozadi, Redux esa eski tokenda
         * qolardi: kuryer skanerlaganda "ruxsat yo'q" chiqar va sahifa to'liq
         * yangilanmaguncha skan ishlamasdi (audit client-7). `api` har
         * so'rovda tokenni `localStorage` dan oladi va 401 da o'zi
         * yangilaydi.
         */
        const res = await api.get(path);
        setOrder(res.data);

      } catch (err: any) {
        const data = err?.response?.data;
        let message = err?.response
          ? "Xatolik: server javob bermadi"
          : "Internet aloqasini tekshiring";
        if (typeof data?.message === "string") message = data.message;
        else if (Array.isArray(data?.message)) message = data.message.join(", ");
        else if (typeof data?.error === "string") message = data.error;
        else if (typeof data?.error?.message === "string")
          message = data.error.message;
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    fetchOrder();
  }, [token, authToken]); // authToken: qayta kirishda (yangi sessiya) qayta yuklash

  const {
    sellOrder,
    cancelOrder,
    partlySellOrder,
    courierReceiveOrderByScanerById,
    rollbackOrder,
    joinPostRefusalProduct,
    receivePostByScan,
    receiveOrderByScanerById,
  } = useOrder();

  const [form] = Form.useForm<FieldType>();

  const id = order?.data?.id;

  // Qaytgan posilka (Elchi/LDG — pochtasiz): omborga qabul qilish amali.
  // Batafsil izoh: `centerReceiveAction`.
  const { t: tStatus } = useTranslation("status");
  const returnAction = centerReceiveAction(order?.data, role);
  const stageBadge =
    orderStatus === "cancelled (sent)" ? returnStageDisplay(order?.data) : null;

  const handleReceiveReturn = () => {
    const marketId = order?.data?.user_id;
    const qrToken = order?.data?.qr_code_token || token;
    if (!marketId || !qrToken) return;
    receiveOrderByScanerById.mutate(
      { id: qrToken, data: { marketId } },
      {
        onSuccess: () => {
          setIsShow(false);
          handleSuccess("Omborga qabul qilindi — market olib ketishi kutilmoqda");
          navigate(-1);
        },
        onError: (err) => {
          handleApiError(err, "Omborga qabul qilib bo'lmadi");
        },
      },
    );
  };
  const onFinish: FormProps<FieldType>["onFinish"] = (data) => {
    // extraCostValue dan raqam olish (formatlangan stringdan)
    const parsedExtraCost = extraCostValue
      ? Number(String(extraCostValue).replace(/[^\d]/g, ""))
      : undefined;

    if (actionTypeOrder === "sell") {
      if (partleSoldShow) {
        const order_item_info = orderItemInfo.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        }));
        if (
          totalPrice === undefined ||
          totalPrice === null ||
          totalPrice === "" ||
          Number(totalPrice) < 0
        ) {
          handleWarning("Buyurtma summasini minimal 0 bolishi kerak");
          return;
        }
        const partlySellData = {
          order_item_info,
          totalPrice: Number(String(totalPrice).replace(/[^\d]/g, "")),
          extraCost: parsedExtraCost,
          ...proofValue,
          comment: data?.comment,
        };
        partlySellOrder.mutate(
          { id, data: partlySellData },
          {
            onSuccess: () => {
              setIsShow(false);
              handleSuccess("Buyurtma muvaffaqiyatli qisman sotildi");
              navigate(-1);
            },
            onError: (err: any) => {
              handleApiError(err, "Buyurtma qisman sotilishda xatolik");
              navigate(-1);
            },
          }
        );
      } else {
        // extraCost ni qo'lda qo'shish
        const sellData = {
          comment: data?.comment,
          extraCost: parsedExtraCost,
          ...proofValue,
        };
        sellOrder.mutate(
          { id, data: sellData },
          {
            onSuccess: () => {
              setIsShow(false);
              handleSuccess("Buyurtma muvaffaqiyatli sotildi");
              navigate(-1);
            },
            onError: (err: any) => {
              handleApiError(err, "Buyurtmani sotishda xatolik");
              navigate(-1);
            },
          }
        );
      }
    } else {
      if (partleSoldShow) {
        const order_item_info = orderItemInfo.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        }));
        if (
          totalPrice === undefined ||
          totalPrice === null ||
          totalPrice === "" ||
          Number(totalPrice) < 0
        ) {
          handleWarning("Buyurtma summasini minimal 0 bolishi kerak");
          return;
        }
        const partlySellData = {
          order_item_info,
          totalPrice: Number(String(totalPrice).replace(/[^\d]/g, "")),
          extraCost: parsedExtraCost,
          ...proofValue,
          comment: data?.comment,
        };
        partlySellOrder.mutate(
          { id, data: partlySellData },
          {
            onSuccess: () => {
              setIsShow(false);
              handleSuccess("Buyurtma muvaffaqiyatli qisman bekor qilindi");
              navigate(-1);
            },
            onError: (err: any) => {
              handleApiError(err, "Buyurtmani qisman bekor qilishda xatolik"),
                navigate(-1);
            },
          }
        );
      } else {
        // extraCost ni qo'lda qo'shish
        const cancelData = {
          comment: data?.comment,
          extraCost: parsedExtraCost,
          ...proofValue,
        };
        cancelOrder.mutate(
          { id, data: cancelData },
          {
            onSuccess: () => {
              setIsShow(false);
              handleSuccess("Buyurtma muvaffaqiyatli bekor qilindi");
              navigate(-1);
            },
            onError: (err: any) => {
              handleApiError(err, "Buyurtmani bekor qilishda xatolik"),
                navigate(-1);
            },
          }
        );
      }
    }
  };

  const handleReceiveOrderById = (id: string) => {
    if (!id) {
      message.warning("Buyurtma ID topilmadi!");
      return;
    }

    courierReceiveOrderByScanerById.mutate(id, {
      onSuccess: () => {
        message.success("Buyurtma muvaffaqiyatli qabul qilindi!");
        navigate(-1);
      },
      onError: (err) => {
        console.error(err);
        message.error("Buyurtma qabul qilishda xatolik yuz berdi!");
        navigate(-1);
      },
    });
  };

  const handleSellOrder = () => {
    setAlertBtnYesNoWaiting(true);
    setActionTypeOrder("sell");
  };

  const handleCancelOrder = () => {
    setAlertBtnYesNoWaiting(true);
    setActionTypeOrder("cancel");
  };

  // let maxQuantity:number;

  const joinPostRefusalProducts = (order_ids: string) => {
    joinPostRefusalProduct.mutate(
      { order_ids: [order_ids] },
      {
        onSuccess: () => {
          message.success("Buyurtma muvaffaqiyatli pochtaga qo'shildi!");
          navigate(-1);
        },
        onError: (err) => {
          console.error(err);
          message.error("Buyurtmani pochtaga qo'shishda xatolik yuz berdi!");
          navigate(-1);
        },
      }
    );
  };

  useEffect(() => {
    if (isShow && order?.data) {
      const initialItems = order?.data?.items?.map((item: any) => ({
        product_id: item.product.id,
        name: item.product.name,
        quantity: item.quantity,
        maxQuantity: item.quantity, // ✅ shu joyda to‘g‘ridan-to‘g‘ri beramiz
      }));
      setOrderItemInfo(initialItems || []);
    }
  }, [isShow, order]);

  const handleMinus = (index: number) => {
    setOrderItemInfo((prev) => {
      // Hozirgi umumiy miqdorni hisoblaymiz
      const totalQuantity = prev.reduce((sum, item) => sum + item.quantity, 0);

      // Agar umumiy son 1 dan katta bo‘lsa, kamaytirishga ruxsat beramiz
      if (totalQuantity > 1) {
        return prev.map((item, i) => {
          if (i === index && item.quantity > 0) {
            // kamaytirgandan keyin umumiy son 0 bo‘lmasligini tekshiramiz
            const newTotal = totalQuantity - 1;
            if (newTotal >= 1) {
              return { ...item, quantity: item.quantity - 1 };
            }
          }
          return item;
        });
      }

      // agar umumiy son 1 bo‘lsa, hech narsa o‘zgartirmaymiz
      return prev;
    });
  };

  const handlePlus = (index: number) => {
    setOrderItemInfo((prev) => {
      const updated = prev.map((item, i) => {
        if (i === index && item.quantity < (item.maxQuantity ?? Infinity)) {
          return { ...item, quantity: item.quantity + 1 };
        }
        return item;
      });
      return updated;
    });
  };

  // Loading state - zamonaviy animatsiya bilan
  if (loading)
    return (
      <div className="min-h-screen bg-bp-page text-bp-text flex flex-col items-center justify-center px-5 py-8 text-center">
        {/* Animated loader */}
        <div className="relative isolate mb-8">
          <div className="bp-hero flex size-24 items-center justify-center rounded-[28px] shadow-bp-brand animate-pulse">
            <Package className="size-[46px]" />
          </div>
          {/* Scanning animation */}
          <div className="absolute -inset-3.5 -z-10 rounded-[42px] bg-bp-brand-soft" />
        </div>

        <h2 className="m-0 mb-2 text-xl font-bold tracking-[-0.01em] text-bp-text">
          Buyurtma yuklanmoqda
        </h2>
        <p className="m-0 max-w-[300px] text-sm text-bp-muted">
          QR kod tekshirilmoqda, iltimos kuting...
        </p>

        {/* Loading dots */}
        <div className="mt-[18px] flex gap-2">
          <div className="size-2 rounded-full bg-bp-focus animate-bounce" style={{ animationDelay: '0ms' }} />
          <div className="size-2 rounded-full bg-bp-focus opacity-70 animate-bounce" style={{ animationDelay: '150ms' }} />
          <div className="size-2 rounded-full bg-bp-focus opacity-40 animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    );

  // Error state - zamonaviy va foydali UI
  if (error)
    return (
      <div className="min-h-screen bg-bp-page text-bp-text flex flex-col items-center justify-center px-5 py-8">
        {/* Error icon */}
        <div className="relative isolate mb-[18px]">
          <div className="flex size-24 items-center justify-center rounded-[28px] bg-bp-danger-fill text-white">
            <AlertTriangle className="size-[46px]" />
          </div>
          {/* Glow effect */}
          <div className="absolute -inset-2.5 -z-10 rounded-[38px] bg-bp-bad-soft" />
        </div>

        <h2 className="m-0 mb-2.5 text-center text-2xl font-bold tracking-[-0.01em] text-bp-text">
          Buyurtma topilmadi
        </h2>
        <p className="m-0 mb-[18px] max-w-[358px] text-center text-sm text-bp-muted">
          {error}
        </p>

        {/* Error details card */}
        <div className="mb-[22px] w-full max-w-[358px] rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-bp-warn-soft text-bp-warn">
              <HelpCircle className="size-5" />
            </div>
            <div>
              <h3 className="m-0 mb-1.5 text-sm font-bold text-bp-text">
                Nima uchun bu xatolik chiqdi?
              </h3>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-bp-muted">
                <li>• QR kod noto'g'ri yoki buzilgan bo'lishi mumkin</li>
                <li>• Buyurtma tizimda mavjud emas</li>
                <li>• Buyurtma o'chirilgan bo'lishi mumkin</li>
                <li>• Internet aloqasida muammo</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex w-full max-w-[358px] flex-col gap-2.5">
          <Button
            variant="primary"
            size="lg"
            onClick={() => navigate(-1)}
            className={BIG_BTN}
          >
            <ScanLine />
            Qayta skanerlash
          </Button>

          <Button
            variant="secondary"
            size="lg"
            onClick={() => window.location.reload()}
            className={BIG_BTN}
          >
            <RefreshCw />
            Qayta yuklash
          </Button>
        </div>

        {/* Back to home link */}
        <button
          type="button"
          onClick={() => navigate('/')}
          className="bp-focus mt-4 flex h-11 cursor-pointer items-center gap-1.5 rounded-bp-ctl border-0 bg-transparent px-3 text-sm text-bp-muted transition-colors hover:text-bp-text touch-manipulation"
        >
          <ArrowLeft className="size-4" />
          Bosh sahifaga qaytish
        </button>
      </div>
    );

  const confirmPost = (token: string) => {
    receivePostByScan.mutate(token, {
      onSuccess: () => {
        setIsShow(false);
        handleSuccess("Pochta muvaffaqiyatli qabul qilindi!");
        navigate(-1);
      },
      onError: (err: any) => {
        handleApiError(err, "Pochtani qabul qilishda xatolik yuz berdi!");
        navigate(-1);
      },
    })
  }

  // Status badge renderer
  const getStatusBadge = (status: string) => {
    // Qaytish yo'lidagi posilka: xom «cancelled (sent)» o'rniga bosqich
    // (kuryerda / markazda) — tugma qaysi bosqichda ekanini shu aytadi.
    if (status === "cancelled (sent)" && stageBadge) {
      return (
        <span
          title={tStatus(stageBadge.titleKey)}
          className={`inline-flex h-[26px] items-center gap-1.5 rounded-bp-pill px-2.5 text-xs font-semibold ${stageBadge.tone}`}
        >
          <RotateCcw className="size-3.5" />
          {tStatus(stageBadge.labelKey)}
        </span>
      );
    }
    const statusConfig: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
      waiting: { icon: <Clock className="size-3.5" />, label: "Kutilmoqda", color: TONE_SOFT.orange },
      "on the road": { icon: <Truck className="size-3.5" />, label: "Yo'lda", color: TONE_SOFT.blue },
      sold: { icon: <CheckCircle2 className="size-3.5" />, label: "Sotilgan", color: TONE_SOFT.green },
      cancelled: { icon: <XCircle className="size-3.5" />, label: "Bekor qilingan", color: TONE_SOFT.red },
      paid: { icon: <CheckCircle2 className="size-3.5" />, label: "To'langan", color: TONE_SOFT.emerald },
      partly_paid: { icon: <DollarSign className="size-3.5" />, label: "Qisman to'langan", color: TONE_SOFT.orange },
      sent: { icon: <Send className="size-3.5" />, label: "Yuborilgan", color: TONE_SOFT.brand },
    };
    // Ro'yxatda yo'q holat (yangi, qabul qilingan, yopilgan...) xom inglizcha
    // kalit bilan chiqardi (e2e, 2026-12-11) — nomi status.json dan olinadi.
    const config = statusConfig[status] || { icon: <Package className="size-3.5" />, label: tStatus(status, { defaultValue: status }), color: TONE_SOFT.neutral };
    return (
      <span className={`inline-flex h-[26px] items-center gap-1.5 rounded-bp-pill px-2.5 text-xs font-semibold ${config.color}`}>
        {config.icon}
        {config.label}
      </span>
    );
  };

  return (
    <>
      {token?.includes("post_") ? (
        /* ==================== POST POPUP ==================== */
        <Popup isShow={isShow}>
          <div className="w-[380px] max-w-[calc(100vw-24px)] max-h-[90vh] overflow-y-auto rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-pop">
            {/* Header */}
            <div className="bp-hero relative p-5">
              <button
                type="button"
                onClick={() => { setIsShow(false); navigate(-1); }}
                className={HERO_CLOSE}
              >
                <X className="size-5" />
              </button>
              <div className="flex items-center gap-3 pr-12">
                <div className={HERO_TILE}>
                  <Package className="size-6" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <h2 className="m-0 text-lg font-bold tracking-[-0.01em] text-white">Pochta tekshiruvi</h2>
                  <p className="m-0 text-[13px] text-white/75">
                    {postStatus === "sent" ? "Tasdiqlash kerak" : "Qabul qilingan"}
                  </p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="flex flex-col gap-4 p-5">
              {postStatus === "sent" ? (
                <div className={cx("rounded-bp-in border p-4", AMBER_BOX)}>
                  <div className="flex items-start gap-3">
                    <div className={cx(CONFIRM_TILE, AMBER_FG)}>
                      <AlertCircle className="size-5" />
                    </div>
                    <div>
                      <h3 className="m-0 mb-0.5 text-sm font-bold">
                        Tasdiqlash talab etiladi
                      </h3>
                      <p className="m-0 text-sm leading-[1.45]">
                        Ushbu pochtada barcha buyurtmalar borligini tasdiqlaysizmi?
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-bp-in border border-green-200 bg-bp-ok-soft p-4 dark:border-green-500/35">
                  <div className="flex items-center gap-3">
                    <div className={cx(CONFIRM_TILE, "text-bp-ok")}>
                      <CheckCircle2 className="size-5" />
                    </div>
                    <div>
                      <h3 className="m-0 text-[15px] font-bold text-bp-ok">
                        Pochta qabul qilingan!
                      </h3>
                    </div>
                  </div>
                </div>
              )}

              {/* Actions */}
              {postStatus === "sent" && role === "courier" && (
                <div className="flex gap-2.5">
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => { setIsShow(false); navigate(-1); }}
                    className={cx(BIG_BTN, "flex-1")}
                  >
                    <X />
                    Bekor qilish
                  </Button>
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => confirmPost(token.replace("post_", ""))}
                    className={cx(BIG_BTN, "flex-1")}
                  >
                    <CheckCircle2 />
                    Qabul qilish
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Popup>
      ) : (
        /* ==================== ORDER POPUP ==================== */
        <Popup isShow={isShow}>
          <div className="w-[420px] max-w-[calc(100vw-24px)] max-h-[90vh] overflow-y-auto rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-pop md:w-[600px]">
            {/* Header with gradient */}
            <div className="bp-hero relative px-5 pt-5 pb-[22px]">
              <button
                type="button"
                onClick={() => { setIsShow(false); navigate(-1); }}
                className={HERO_CLOSE}
              >
                <X className="size-5" />
              </button>

              <div className="flex flex-col items-start gap-3.5">
                <div className="flex items-center gap-3 pr-12">
                  <div className={HERO_TILE}>
                    <QrCode className="size-6" />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <h2 className="m-0 text-lg font-bold tracking-[-0.01em] text-white">Buyurtma topildi</h2>
                    <p className="m-0 text-[13px] text-white/75 tabular-nums">#{order.data?.order_number ?? order.data?.id?.slice(-8) ?? "—"}</p>
                  </div>
                </div>
                {getStatusBadge(orderStatus)}
              </div>
            </div>

            {/* Customer & Product Info */}
            <div className="flex flex-col gap-3.5 px-4 pt-[18px] pb-5">
              <div className="flex flex-col gap-3.5 md:grid md:grid-cols-2">
              {/* Customer Card */}
              <div className={cx(INNER, "p-3.5")}>
                <h3 className={SECTION_H}>
                  <User className="size-3.5" />
                  Mijoz ma'lumotlari
                </h3>
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-3">
                    <div className={cx(ROW_TILE, TONE_SOFT.violet)}>
                      <User className="size-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="m-0 text-xs text-bp-muted">Ismi</p>
                      <p className="m-0 text-sm font-semibold leading-[1.35] text-bp-text wrap-anywhere">
                        {order.data?.customer?.name || "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={cx(ROW_TILE, TONE_SOFT.blue)}>
                      <Phone className="size-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="m-0 text-xs text-bp-muted">Telefon</p>
                      <p className="m-0 text-sm font-semibold leading-[1.35] text-bp-text tabular-nums">
                        {order.data?.customer?.phone_number || "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={cx(ROW_TILE, TONE_SOFT.green)}>
                      <MapPin className="size-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="m-0 text-xs text-bp-muted">Tuman</p>
                      <p className="m-0 text-sm font-semibold leading-[1.35] text-bp-text wrap-anywhere">
                        {order.data?.district?.name || order.data?.customer?.district?.name || "—"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Products Card */}
              <div className={cx(INNER, "p-3.5")}>
                <h3 className={SECTION_H}>
                  <ShoppingBag className="size-3.5" />
                  Mahsulotlar
                </h3>
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-3">
                    <div className={cx(ROW_TILE, TONE_SOFT.amber)}>
                      <Package className="size-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="m-0 text-xs text-bp-muted">Mahsulot nomi</p>
                      <p className="m-0 text-sm font-semibold leading-[1.35] text-bp-text wrap-anywhere">
                        {order.data?.items?.length
                          ? order.data.items.map((item: any) => item.product.name).join(", ")
                          : "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={cx(ROW_TILE, TONE_SOFT.violet)}>
                      <Hash className="size-4" />
                    </div>
                    <div className="flex-1">
                      <p className="m-0 text-xs text-bp-muted">Jami soni</p>
                      <p className="m-0 text-sm font-semibold leading-[1.35] text-bp-text tabular-nums">
                        {order.data?.items?.reduce((sum: any, item: any) => sum + (item.quantity || 0), 0) || "—"} ta
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              </div>

              {/* Total Price Card */}
              <div className={cx("rounded-bp-in px-4 py-3.5", TONE_SOFT.emerald)}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-bp-card text-emerald-600 dark:text-emerald-300">
                      <Banknote className="size-5" />
                    </div>
                    <div>
                      <p className="m-0 text-xs opacity-80">Umumiy summa</p>
                      <p className="m-0 text-xl font-extrabold tracking-[-0.01em] tabular-nums">
                        {order.data?.total_price ? order.data.total_price.toLocaleString("uz-UZ") : "0"} so'm
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Partial Sell Section */}
              {partleSoldShow && (
                <div className="flex flex-col gap-3.5 rounded-bp-in border-[1.5px] border-amber-600 bg-amber-100 p-4 text-amber-800 dark:border-amber-300 dark:bg-amber-500/15 dark:text-amber-300">
                  <div className="flex items-center gap-3">
                    <div className={cx(CONFIRM_TILE, AMBER_FG)}>
                      <Edit3 className="size-5" />
                    </div>
                    <div>
                      <h3 className="m-0 text-[15px] font-bold">
                        Qisman sotish rejimi
                      </h3>
                      <p className="m-0 text-xs opacity-80">Mahsulot sonini o'zgartiring</p>
                    </div>
                  </div>

                  {/* Product items */}
                  <div className={`flex flex-col gap-2.5 ${orderItemInfo.length > 3 ? "max-h-56 overflow-y-auto pr-1 -mr-1" : ""}`}>
                    {orderItemInfo.map((item, index) => (
                      <div key={item.product_id} className="flex items-center justify-between gap-3 rounded-bp-in border border-bp-border bg-bp-card px-3.5 py-3 text-bp-text">
                        <span className="min-w-0 flex-1 text-sm font-semibold leading-tight wrap-anywhere">
                          {item.name}
                        </span>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleMinus(index)}
                            disabled={item.quantity <= 0 || orderItemInfo.reduce((sum, i) => sum + i.quantity, 0) <= 1}
                            className={`bp-focus flex size-11 items-center justify-center rounded-bp-ctl border-0 transition-colors touch-manipulation select-none ${
                              item.quantity <= 0 || orderItemInfo.reduce((sum, i) => sum + i.quantity, 0) <= 1
                                ? "bg-bp-sub text-bp-faint cursor-not-allowed"
                                : "cursor-pointer bg-bp-bad-soft text-bp-bad hover:bg-red-200 dark:hover:bg-red-500/25 active:scale-90"
                            }`}
                          >
                            <Minus className="size-5" />
                          </button>
                          <span className="w-8 text-center text-lg font-bold text-bp-text tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handlePlus(index)}
                            disabled={item.quantity >= (item.maxQuantity ?? Infinity)}
                            className={`bp-focus flex size-11 items-center justify-center rounded-bp-ctl border-0 transition-colors touch-manipulation select-none ${
                              item.quantity >= (item.maxQuantity ?? Infinity)
                                ? "bg-bp-sub text-bp-faint cursor-not-allowed"
                                : "cursor-pointer bg-bp-ok-soft text-bp-ok hover:bg-green-200 dark:hover:bg-green-500/25 active:scale-90"
                            }`}
                          >
                            <Plus className="size-5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Payment amount input - larger for mobile */}
                  <div className="flex flex-col gap-2 rounded-bp-in border border-bp-border bg-bp-card p-3.5">
                    <label className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <DollarSign className="size-4" />
                      To'lov summasi (so'm)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="h-14 w-full rounded-bp-ctl border border-bp-line bg-bp-card px-4 text-xl font-bold text-bp-text placeholder:text-bp-faint outline-none transition hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring"
                      placeholder="0"
                      value={totalPrice}
                      onChange={(e) => {
                        const rawValue = e.target.value.replace(/\D/g, "");
                        const formatted = new Intl.NumberFormat("uz-UZ").format(Number(rawValue || 0));
                        setTotalPrice(formatted);
                      }}
                    />
                    <p className="m-0 text-xs opacity-80">
                      Qisman sotish uchun to'lov summasini kiriting
                    </p>
                  </div>
                </div>
              )}

              {/* Rollback Confirmation */}
              {alertBtnYesNo && (
                <div className="flex flex-col gap-3.5 rounded-bp-in border border-bp-danger-line bg-bp-bad-soft p-4 text-bp-bad">
                  <div className="flex items-start gap-3">
                    <div className={cx(CONFIRM_TILE, "text-bp-bad")}>
                      <RotateCcw className="size-5" />
                    </div>
                    <div>
                      <h3 className="m-0 mb-0.5 text-sm font-bold">
                        Buyurtmani qaytarish
                      </h3>
                      <p className="m-0 text-sm leading-[1.45]">
                        {orderStatus === "sold" ? "Sotilgan" : orderStatus === "cancelled" ? "Bekor qilingan" : ""} buyurtmani "kutilmoqda" holatiga qaytarmoqchimisiz?
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2.5">
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={() => setAlertBtnYesNo(false)}
                      className={CONFIRM_BTN}
                    >
                      Yo'q
                    </Button>
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={() => {
                        rollbackOrder.mutate(id, {
                          onSuccess: () => {
                            handleSuccess("Buyurtma muvaffaqiyatli 'kutilmoqda' holatiga qaytarildi!");
                            navigate(-1);
                          },
                          onError: (err: any) => {
                            handleApiError(err, "Xatolik! Buyurtma kutilmoqdaga qaytarilmadi.");
                            navigate(-1);
                          },
                        });
                      }}
                      disabled={rollbackOrder.isPending}
                      className={CONFIRM_BTN}
                    >
                      {rollbackOrder.isPending ? "Yuklanmoqda..." : "Ha, qaytarish"}
                    </Button>
                  </div>
                </div>
              )}

              {/* Add to Post Confirmation */}
              {alertBtnYesNoAdd && (
                <div className={cx("flex flex-col gap-3.5 rounded-bp-in border p-4", AMBER_BOX)}>
                  <div className="flex items-start gap-3">
                    <div className={cx(CONFIRM_TILE, AMBER_FG)}>
                      <PackagePlus className="size-5" />
                    </div>
                    <div>
                      <h3 className="m-0 mb-0.5 text-sm font-bold">
                        Pochtaga qo'shish
                      </h3>
                      <p className="m-0 text-sm leading-[1.45]">
                        Buyurtmani pochtaga qo'shmoqchimisiz?
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2.5">
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={() => setAlertBtnYesNoAdd(false)}
                      className={CONFIRM_BTN}
                    >
                      Yo'q
                    </Button>
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={() => joinPostRefusalProducts(select)}
                      className={CONFIRM_BTN}
                    >
                      Ha, qo'shish
                    </Button>
                  </div>
                </div>
              )}

              {/* Sell/Cancel Confirmation */}
              {alertBtnYesNoWaiting && (
                <div className={`flex flex-col gap-3.5 rounded-bp-in border p-4 ${actionTypeOrder === "sell" ? "border-bp-ok bg-bp-ok-soft text-bp-ok" : "border-bp-danger-line bg-bp-bad-soft text-bp-bad"}`}>
                  <div className="flex items-start gap-3">
                    <div className={CONFIRM_TILE}>
                      {actionTypeOrder === "sell" ? (
                        <CheckCircle2 className="size-5" />
                      ) : (
                        <XCircle className="size-5" />
                      )}
                    </div>
                    <div>
                      <h3 className="m-0 mb-0.5 text-sm font-bold">
                        {actionTypeOrder === "sell" ? "Sotishni tasdiqlang" : "Bekor qilishni tasdiqlang"}
                      </h3>
                      <p className="m-0 text-sm leading-[1.45]">
                        Buyurtmani {actionTypeOrder === "sell" ? "sotmoqchimisiz" : "bekor qilmoqchimisiz"}?
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2.5">
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={() => setAlertBtnYesNoWaiting(false)}
                      className={CONFIRM_BTN}
                    >
                      Yo'q
                    </Button>
                    <Button
                      variant={actionTypeOrder === "sell" ? "primary" : "danger-solid"}
                      size="lg"
                      onClick={() => form.submit()}
                      className={CONFIRM_BTN}
                    >
                      Ha, {actionTypeOrder === "sell" ? "sotish" : "bekor qilish"}
                    </Button>
                  </div>
                </div>
              )}

              {/* Form for waiting status */}
              <Form initialValues={{}} form={form} onFinish={onFinish} className="contents">
                {orderStatus === "waiting" && !alertBtnYesNoWaiting && (
                  <div className={cx(INNER, "flex flex-col gap-[18px] p-4")}>
                    {/* Qo'shimcha to'lov */}
                    <div className="flex flex-col gap-2">
                      <label className="flex items-center gap-2.5 text-sm font-semibold text-bp-text">
                        <div className={cx(ROW_TILE, TONE_SOFT.blue)}>
                          <DollarSign className="size-4" />
                        </div>
                        Qo'shimcha to'lov
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={extraCostValue}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/\D/g, "");
                            const formatted = raw ? new Intl.NumberFormat("uz-UZ").format(Number(raw)) : "";
                            setExtraCostValue(formatted);
                            form.setFieldValue("extraCost", raw ? Number(raw) : undefined);
                          }}
                          className="h-[60px] w-full rounded-bp-ctl border border-bp-line bg-bp-card pr-[72px] pl-[18px] text-xl font-bold text-bp-text placeholder:text-bp-faint outline-none transition hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring"
                          style={{ fontSize: '20px' }}
                        />
                        <span className="absolute right-[18px] top-1/2 -translate-y-1/2 text-base font-semibold text-bp-faint">
                          so'm
                        </span>
                      </div>
                      <p className="m-0 text-xs text-bp-muted">
                        Kassadan ayiriladigan qo'shimcha xarajat
                      </p>

                      {(() => {
                        // ⚠️ Bu sahifada avval NA limit ogohlantirishi, NA
                        // `where_deliver` guard'i bor edi — kuryer server rad
                        // etadigan summani kiritib, sababini bilmasdan 400
                        // olardi. Qoida serverdagi bilan bir xil
                        // (`extra-cost-limit.util.ts`).
                        const od = order?.data;
                        const isCenter = od?.where_deliver === "center";
                        const center = Number(od?.post?.courier?.tariff_center ?? 0);
                        const home = Number(od?.post?.courier?.tariff_home ?? 0);
                        const sellMax =
                          home - center > 0
                            ? home - center
                            : Math.floor(Math.max(0, center) / 2);
                        const parsedExtra = extraCostValue
                          ? Number(extraCostValue.replace(/[^\d]/g, ""))
                          : 0;
                        const maxExtraCost = isCenter ? sellMax : 0;
                        const over = parsedExtra > maxExtraCost;

                        return (
                          <>
                            {parsedExtra > 0 && over && (
                              <div className="flex items-start gap-2 rounded-bp-in border border-bp-danger-line bg-bp-bad-soft px-3 py-2.5 text-[13px] font-semibold leading-[1.4] text-bp-bad">
                                <AlertCircle className="mt-px size-4 shrink-0" />
                                {isCenter
                                  ? `Maksimal qo'shimcha xarajat: ${maxExtraCost.toLocaleString("uz-UZ")} so'm`
                                  : "Uyga yetkaziladigan buyurtmada qo'shimcha xarajat yozib bo'lmaydi"}
                              </div>
                            )}

                            {/* Foto isbot — market bayrog'i yoqilgan bo'lsa MAJBURIY */}
                            <ExtraCostProofField
                              required={
                                od?.market?.extra_cost_proof_required === true
                              }
                              amount={parsedExtra}
                              onChange={setProofValue}
                              resetKey={od?.id}
                            />
                          </>
                        );
                      })()}
                    </div>

                    {/* Izoh */}
                    <div className="flex flex-col gap-2">
                      <label className="flex items-center gap-2.5 text-sm font-semibold text-bp-text">
                        <div className={cx(ROW_TILE, TONE_SOFT.violet)}>
                          <MessageSquare className="size-4" />
                        </div>
                        Izoh
                        <span className="text-xs font-normal text-bp-faint">(ixtiyoriy)</span>
                      </label>
                      <Form.Item name="comment" className="mb-0">
                        <Input.TextArea
                          className="!min-h-[100px] !rounded-bp-ctl !px-4 !py-3.5 !text-base"
                          placeholder="Buyurtma haqida izoh yozing..."
                          rows={3}
                          style={{ resize: "none", fontSize: '16px' }}
                        />
                      </Form.Item>
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-col gap-2.5 empty:hidden">
                  {/* Qaytgan posilka — omborga qabul qilish (1-bosqich) */}
                  {returnAction === "receive" && (
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={handleReceiveReturn}
                      disabled={receiveOrderByScanerById.isPending}
                      className={cx(BIG_BTN, "font-bold!")}
                    >
                      <Warehouse />
                      Omborga qabul qilish
                    </Button>
                  )}
                  {returnAction === "at-center" && (
                    <p className={cx(INNER, "m-0 p-3.5 text-sm leading-[1.45] text-bp-muted")}>
                      Posilka omborda. Marketga «Market kutilmoqda» bo'limida,
                      market QR yoki PIN bilan topshiriladi.
                    </p>
                  )}

                  {/* Courier receive button */}
                  {orderStatus === "on the road" && role === "courier" && (
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={() => handleReceiveOrderById(order?.data?.id)}
                      className={cx(BIG_BTN, "font-bold!")}
                    >
                      <Truck />
                      Buyurtmani qabul qilish
                    </Button>
                  )}

                  {/* Waiting status actions */}
                  {!alertBtnYesNoWaiting && orderStatus === "waiting" && (
                    <div className="flex flex-col gap-2.5">
                      {/* Partial sell toggle - separate row */}
                      <Button
                        variant="secondary"
                        size="lg"
                        onClick={() => setPartlySoldShow((p) => !p)}
                        className={`w-full gap-2! touch-manipulation ${
                          partleSoldShow
                            ? "border-[1.5px]! border-amber-600! bg-amber-100! text-amber-800! dark:border-amber-300! dark:bg-amber-500/15! dark:text-amber-300!"
                            : ""
                        }`}
                      >
                        <Edit3 />
                        {partleSoldShow ? "Qisman sotishni yopish" : "Qisman sotish"}
                      </Button>

                      {/* Sell and Cancel buttons - separate row */}
                      <div className="flex gap-2.5">
                        <Button
                          variant="danger"
                          size="lg"
                          onClick={handleCancelOrder}
                          className={cx(BIG_BTN, "flex-1 font-bold!")}
                        >
                          <XCircle />
                          Bekor qilish
                        </Button>
                        <Button
                          variant="primary"
                          size="lg"
                          onClick={handleSellOrder}
                          className={cx(BIG_BTN, "flex-1 font-bold!")}
                        >
                          <CheckCircle2 />
                          Sotish
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Superadmin paid/partly_paid actions */}
                  {!alertBtnYesNo && role === "superadmin" && ["paid", "partly_paid"].includes(orderStatus) && (
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={() => setAlertBtnYesNo((p) => !p)}
                      className={BIG_BTN}
                    >
                      <RotateCcw />
                      Buyurtmani qaytarish
                    </Button>
                  )}

                  {/* Superadmin cancelled actions */}
                  {!alertBtnYesNo && !alertBtnYesNoAdd && role === "superadmin" && orderStatus === "cancelled" && (
                    <div className="flex flex-col gap-2.5">
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={() => { setAlertBtnYesNoAdd((p) => !p); setSelect(id); }}
                        className={cx(BIG_BTN_BASE, "h-13!")}
                      >
                        <PackagePlus />
                        Pochtaga qo'shish
                      </Button>
                      <Button
                        variant="secondary"
                        size="lg"
                        onClick={() => setAlertBtnYesNo((p) => !p)}
                        className={cx(BIG_BTN_BASE, "h-13!")}
                      >
                        <RotateCcw />
                        Qaytarish
                      </Button>
                    </div>
                  )}
                </div>
              </Form>
            </div>
          </div>
        </Popup>
      )}
    </>
  );
}
