import React, { useState } from "react";
import { Button, Input, Modal, message } from "antd";
import { useMutation } from "@tanstack/react-query";
import {
  Megaphone,
  Send,
  Bot,
  Info,
  AlertTriangle,
  CheckCircle,
} from "../../shared/ui/icons";
import { api } from "../../shared/api";
import { Button as BpButton, Card, PageHeader, cx } from "../../shared/ui/bp";

/*
 * «Okean»: statik `Modal.confirm` ConfigProvider mavzusini olmaydi — shu
 * sabab oyna ko'rinishi tokenlar bilan shu yerda beriladi.
 */
const CONFIRM_CLS = cx(
  "[&_.ant-modal-content]:rounded-2xl! [&_.ant-modal-content]:bg-bp-card! [&_.ant-modal-content]:p-6!",
  "[&_.ant-modal-confirm-title]:text-lg! [&_.ant-modal-confirm-title]:font-bold! [&_.ant-modal-confirm-title]:text-bp-text!",
  "[&_.ant-modal-confirm-content]:text-bp-muted!",
  "[&_.ant-btn]:h-10! [&_.ant-btn]:rounded-bp-ctl! [&_.ant-btn]:px-4! [&_.ant-btn]:font-semibold!",
  "[&_.ant-btn-default]:border-bp-line! [&_.ant-btn-default]:bg-bp-card! [&_.ant-btn-default]:text-bp-text!",
  "[&_.ant-btn-primary]:bg-bp-primary! [&_.ant-btn-primary]:text-white! [&_.ant-btn-primary]:shadow-bp-brand! [&_.ant-btn-primary:hover]:bg-bp-primary-hover!",
);

const MAX_LEN = 4000;

// Yangi AI funksiyasi haqida tayyor e'lon (bir tugma bilan to'ldirish uchun).
const AI_TEMPLATE = `🎉 Yangilik! Endi bot orqali buyurtmani MATN bilan yaratishingiz mumkin!

Shunchaki buyurtma ma'lumotini yozib yuboring (mijoz ismi, telefon, manzil, mahsulot, narx) — AI o'zi tahlil qilib, tayyor karta qaytaradi.

Kamchilik bo'lsa "✏️ Tuzatish" tugmasi orqali shu yerda to'g'rilaysiz, so'ng "✅ Yaratish" bilan tasdiqlaysiz.

Sinab ko'ring! 🤖`;

interface BroadcastResult {
  total: number;
  sent: number;
  failed: number;
}

const SendMessage: React.FC = () => {
  const [text, setText] = useState("");
  const [result, setResult] = useState<BroadcastResult | null>(null);

  const sendM = useMutation({
    mutationFn: (msg: string) =>
      api.post("bot-broadcast", { message: msg }).then((r) => r.data),
    onSuccess: (r) => {
      const data = (r?.data || {}) as BroadcastResult;
      setResult(data);
      message.success(
        `E'lon yuborildi: ${data.sent} ta / ${data.total} ta foydalanuvchi`
      );
    },
    onError: (e: unknown) => {
      const msg =
        (e as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Yuborishda xatolik";
      message.error(msg);
    },
  });

  const handleSend = () => {
    const msg = text.trim();
    if (!msg) {
      message.warning("Xabar matnini yozing");
      return;
    }
    Modal.confirm({
      title: "E'lonni yuborishni tasdiqlang",
      icon: (
        <span className="me-3 flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink">
          <Megaphone className="w-5 h-5" />
        </span>
      ),
      content: (
        <div className="text-sm">
          <p className="mb-2 leading-[1.55] text-bp-muted">
            Ushbu xabar <b className="text-bp-text">botda ro'yxatdan o'tgan BARCHA foydalanuvchilarga</b>{" "}
            (marketlar + operatorlar) yuboriladi. Bu amalni qaytarib bo'lmaydi.
          </p>
          <div className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-bp-in bg-bp-sub px-3.5 py-3 text-[13px] leading-[1.55] text-bp-text">
            {msg}
          </div>
        </div>
      ),
      okText: "Ha, yuborish",
      cancelText: "Bekor",
      okButtonProps: { danger: false, icon: <Send className="w-4 h-4" /> },
      onOk: () => sendM.mutateAsync(msg),
      className: CONFIRM_CLS,
    });
  };

  return (
    <div className="px-4 pb-6 pt-[18px] md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4">
        <PageHeader
          icon={<Megaphone />}
          title="Bildirishnomalar"
          subtitle="Foydalanuvchilarga xabar yuborish (hozircha Telegram bot orqali)"
        />

        <div
          role="alert"
          className="flex items-start gap-3 rounded-bp-in bg-bp-info-soft px-4 py-3.5"
        >
          <Info className="mt-px size-[18px] shrink-0 text-bp-info" />
          <b className="text-sm font-semibold leading-normal text-bp-info">
            Xabar marketlar va operatorlarga (Telegram bot orqali ulanganlarga) yuboriladi. Foydalanuvchiga /start berish shart emas.
          </b>
        </div>

        <Card className="flex flex-col gap-3 p-3.5 md:px-5 md:py-[18px]">
          <div className="flex flex-wrap items-center justify-between gap-2.5 md:gap-3">
            <label className="text-sm font-semibold text-bp-text">
              Xabar matni
            </label>
            <BpButton
              size="sm"
              className="max-md:h-11! max-md:px-3.5!"
              onClick={() => setText(AI_TEMPLATE)}
            >
              <Bot />
              AI e'loni namunasi
            </BpButton>
          </div>

          <Input.TextArea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX_LEN))}
            placeholder="Foydalanuvchilarga yubormoqchi bo'lgan e'lon matnini yozing…"
            autoSize={{ minRows: 6, maxRows: 16 }}
            maxLength={MAX_LEN}
            showCount
            className="mb-6 [&_.ant-input-data-count]:text-xs! [&_.ant-input-data-count]:text-bp-faint! [&_.ant-input-data-count]:tabular-nums [&_textarea]:px-3.5! [&_textarea]:py-3! [&_textarea]:leading-[1.55]! max-md:[&_textarea]:min-h-60! max-md:[&_textarea]:text-base!"
          />

          <div className="flex flex-col-reverse gap-2.5 pt-1 md:flex-row md:items-center md:justify-end">
            <BpButton
              className="max-md:h-12! max-md:text-[15px]!"
              onClick={() => setText("")}
              disabled={!text}
            >
              Tozalash
            </BpButton>
            <Button
              type="primary"
              icon={<Send className="w-4 h-4" />}
              loading={sendM.isPending}
              onClick={handleSend}
              className="h-10! rounded-bp-ctl! px-4! font-semibold! max-md:h-12! max-md:text-[15px]!"
            >
              Yuborish
            </Button>
          </div>
        </Card>

        {result && (
          <div
            role="alert"
            className={cx(
              "flex items-start gap-3 rounded-bp-in px-4 py-3.5",
              result.failed
                ? "bg-bp-warn-soft text-bp-warn"
                : "bg-bp-ok-soft text-bp-ok"
            )}
          >
            {result.failed ? (
              <AlertTriangle className="mt-px size-[18px] shrink-0" />
            ) : (
              <CheckCircle className="mt-px size-[18px] shrink-0" />
            )}
            <b className="text-sm font-semibold leading-normal">
              {`Yuborildi: ${result.sent} ta / ${result.total} ta${
                result.failed ? ` — ${result.failed} ta yetkazilmadi (bloklagan)` : ""
              }`}
            </b>
          </div>
        )}
      </div>
    </div>
  );
};

export default React.memo(SendMessage);
