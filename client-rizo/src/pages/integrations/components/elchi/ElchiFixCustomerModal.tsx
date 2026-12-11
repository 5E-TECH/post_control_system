import { useEffect, useState } from "react";
import { Input, Modal, message } from "antd";
import { Edit3 } from "../../../../shared/ui/icons";
import {
  useElchiDispatch,
  type ElchiCustomerFix,
} from "../../../../shared/api/hooks/useElchiDispatch";

/** Tuzatiladigan buyurtma — oynani ochish uchun. */
export interface ElchiFixTarget {
  orderId: string;
  /** `#100003` yoki UUID boshi. */
  label: string;
  name?: string | null;
  phone?: string | null;
  address?: string | null;
  /** Elchi rad etgan sabab — operator nimani tuzatishini ko'rsin. */
  lastError?: string | null;
}

/**
 * Telefonni Elchi kutgan shaklga keltiradi: `+998XXXXXXXXX`.
 * 9 raqam — mahalliy raqam (`90 123 45 67`), 12 raqam — `998` bilan.
 * Boshqa uzunlik o'zgarishsiz qoladi (server o'zi rad etib sababini aytadi).
 */
export const normalizeUzPhone = (raw: string): string => {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith("998")) return `+${digits}`;
  return raw.trim();
};

/**
 * ELCHI'GA YETMAGAN BUYURTMANI TUZATISH (staging 1-topilma, 2026-12-11).
 *
 * Elchi posilkani rad etsa (masalan telefon xato) buyurtma «Yo'lda» qoladi
 * va oddiy tahrirlash yopiq edi — dispatch oynasi «sababi tuzatilgach qayta
 * jo'nating» desa ham, operator sababni tuzata olmasdi. Bu oyna mijoz ismi,
 * telefoni va manzilini saqlaydi, so'ng darhol Elchi'ga qayta jo'natadi.
 *
 * Tuman bu yerda o'zgarmaydi — pochta Elchi kuryerida. Tuman sabab bo'lsa,
 * moslashni Elchi sozlamalarida tuzating yoki buyurtmani omborga qaytaring.
 */
export const ElchiFixCustomerModal = ({
  target,
  onClose,
  onDone,
}: {
  target: ElchiFixTarget | null;
  onClose: () => void;
  /** Saqlangach (qayta jo'natish natijasidan qat'i nazar) — ro'yxatni yangilash uchun. */
  onDone?: () => void;
}) => {
  const { fixCustomer, retryDispatch } = useElchiDispatch();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  useEffect(() => {
    if (!target) return;
    setName(target.name ?? "");
    setPhone(target.phone ?? "");
    setAddress(target.address ?? "");
  }, [target]);

  const errorText = (err: unknown, fallback: string) => {
    const e = err as { response?: { data?: { message?: string | string[] } } };
    const msg = e.response?.data?.message;
    return Array.isArray(msg) ? msg.join(", ") : msg ?? fallback;
  };

  const handleSave = async () => {
    if (!target) return;
    const data: ElchiCustomerFix = {};
    const nextName = name.trim();
    const nextPhone = normalizeUzPhone(phone);
    const nextAddress = address.trim();
    if (nextName && nextName !== (target.name ?? "").trim()) {
      data.client_name = nextName;
    }
    if (nextPhone && nextPhone !== (target.phone ?? "").trim()) {
      data.client_phone_number = nextPhone;
    }
    if (nextAddress !== (target.address ?? "").trim()) {
      data.address = nextAddress;
    }

    try {
      if (Object.keys(data).length > 0) {
        await fixCustomer.mutateAsync({ orderId: target.orderId, data });
      }
    } catch (err) {
      message.error(errorText(err, "Ma'lumot saqlanmadi"));
      return;
    }

    try {
      await retryDispatch.mutateAsync(target.orderId);
      message.success(`Buyurtma ${target.label} Elchi'ga qayta jo'natildi`);
      onDone?.();
      onClose();
    } catch (err) {
      // Ma'lumot saqlandi — faqat Elchi yana rad etdi: yangi sababni
      // ko'rsatamiz, oyna ochiq qoladi.
      onDone?.();
      message.error(
        `Saqlandi, lekin Elchi yana rad etdi: ${errorText(err, "qayta jo'natib bo'lmadi")}`,
      );
    }
  };

  const busy = fixCustomer.isPending || retryDispatch.isPending;

  return (
    <Modal
      open={!!target}
      title={
        <span className="inline-flex items-center gap-2">
          <Edit3 className="w-5 h-5" />
          Mijoz ma'lumotini tuzatish {target?.label ?? ""}
        </span>
      }
      okText="Saqlash va qayta jo'natish"
      cancelText="Yopish"
      confirmLoading={busy}
      onOk={() => void handleSave()}
      onCancel={() => {
        if (!busy) onClose();
      }}
      destroyOnHidden
    >
      <div className="flex flex-col gap-3 text-sm">
        {target?.lastError && (
          <p className="m-0 rounded-bp-in bg-bp-bad-soft px-3 py-2 text-xs text-bp-bad break-words">
            Elchi sababi: {target.lastError}
          </p>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-bp-muted">Mijoz ismi</span>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-bp-muted">Telefon</span>
          <Input
            value={phone}
            placeholder="+998 90 123 45 67"
            inputMode="tel"
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-bp-muted">Manzil</span>
          <Input.TextArea
            value={address}
            autoSize={{ minRows: 2, maxRows: 4 }}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <p className="m-0 text-xs text-bp-muted">
          Tuman bu yerda o'zgarmaydi — pochta Elchi kuryerida. Sabab tuman
          bo'lsa, moslashni Elchi sozlamalarida tuzating yoki buyurtmani
          omborga qaytaring.
        </p>
      </div>
    </Modal>
  );
};

export default ElchiFixCustomerModal;
