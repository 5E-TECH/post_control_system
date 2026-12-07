import { Modal, Spin } from "antd";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  ChevronRight,
  PencilLine,
} from "../../../../../shared/ui/icons";
import { TONE_SOFT, cx } from "../../../../../shared/ui/bp";
import { api } from "../../../../../shared/api";

interface Props {
  marketId: string;
  marketName?: string;
  onAi: () => void;
  onManual: () => void;
  onClose: () => void;
}

export default function OrderModeModal({
  marketName,
  onAi,
  onManual,
  onClose,
}: Props) {
  const availQ = useQuery({
    queryKey: ["ai-availability"],
    queryFn: () => api.get("order/ai-availability").then((r) => r.data),
  });
  const avail = availQ.data as
    | { available: boolean; reason?: string; balance?: number; price?: number }
    | undefined;

  return (
    <Modal
      title={`Buyurtma yaratish${marketName ? ` — ${marketName}` : ""}`}
      open
      onCancel={onClose}
      footer={null}
    >
      {availQ.isLoading ? (
        <div className="py-8 text-center">
          <Spin />
        </div>
      ) : (
        <div className="flex flex-col gap-4 pt-1">
          <p className="m-0 text-sm text-bp-muted">
            Buyurtmani qanday yaratamiz?
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {avail?.available && (
              <button
                onClick={onAi}
                className="bp-focus flex min-h-[76px] cursor-pointer items-center gap-3.5 rounded-bp-in border-[1.5px] border-bp-focus bg-bp-brand-soft p-3.5 text-left text-bp-text transition-colors hover:bg-bp-brand-press md:flex-col md:gap-2 md:px-4 md:py-[22px] md:text-center"
              >
                <span className="bp-primary flex size-12 shrink-0 items-center justify-center rounded-[10px]">
                  <Bot className="size-6 md:size-[26px]" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 md:items-center md:gap-2">
                  <span className="text-[15px] font-bold">
                    AI orqali
                  </span>
                  <span className="text-[13px] text-bp-muted md:text-xs">
                    Matn yozing — AI to'ldiradi
                  </span>
                </span>
                <ChevronRight className="size-[18px] shrink-0 text-bp-brand-ink md:hidden" />
              </button>
            )}
            <button
              onClick={onManual}
              className="bp-focus flex min-h-[76px] cursor-pointer items-center gap-3.5 rounded-bp-in border border-bp-border bg-bp-card-2 p-3.5 text-left text-bp-text transition-colors hover:border-bp-focus md:flex-col md:gap-2 md:px-4 md:py-[22px] md:text-center"
            >
              <span className={cx("flex size-12 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.violet)}>
                <PencilLine className="size-6 md:size-[26px]" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5 md:items-center md:gap-2">
                <span className="text-[15px] font-bold">
                  Qo'lda to'ldirish
                </span>
                <span className="text-[13px] text-bp-muted md:text-xs">
                  Maydonlarni o'zingiz to'ldirasiz
                </span>
              </span>
              <ChevronRight className="size-[18px] shrink-0 text-bp-faint md:hidden" />
            </button>
          </div>
          {!avail?.available && avail?.reason === "insufficient" && (
            <div
              role="alert"
              className="flex gap-2.5 rounded-bp-in bg-bp-warn-soft px-3.5 py-3 text-[13px] text-bp-warn"
            >
              <AlertTriangle className="size-[18px] shrink-0" />
              AI balansi tugagan — to'lov qilib qayta urinib ko'ring yoki qo'lda to'ldiring.
            </div>
          )}
          {!avail?.available && avail?.reason === "disabled" && (
            <div
              role="status"
              className={cx("flex gap-2.5 rounded-bp-in px-3.5 py-3 text-[13px]", TONE_SOFT.sky)}
            >
              <AlertCircle className="size-[18px] shrink-0" />
              Bu market uchun AI yoqilmagan.
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
