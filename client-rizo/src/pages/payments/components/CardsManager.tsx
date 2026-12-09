import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Modal, Select, message } from "antd";
import TextArea from "antd/es/input/TextArea";
import {
  CreditCard,
  Plus,
  Pencil,
  Check,
  X,
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  Loader2,
  AlertTriangle,
  ChevronRight,
} from "../../../shared/ui/icons";
import { useCashBox } from "../../../shared/api/hooks/useCashbox";
import { SELECT_POPUP_CLS } from "../../../shared/ui/select-styles";
import { Button, cx } from "../../../shared/ui/bp";
import type { AxiosError } from "axios";
import type { ChangeEvent } from "react";

/* «Okean» maydonlari (faqat klasslar): 44 px, telefonda 48 px / 16 px shrift. */
const FIELD_SELECT =
  "w-full [&_.ant-select-selector]:flex! [&_.ant-select-selector]:h-11! [&_.ant-select-selector]:items-center! [&_.ant-select-selector]:rounded-bp-ctl! max-md:[&_.ant-select-selector]:h-12! max-md:[&_.ant-select-selection-item]:text-base! max-md:[&_.ant-select-selection-placeholder]:text-base!";
const LABEL = "mb-1.5 block text-[13px] font-semibold text-bp-text";
const INPUT =
  "h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-base text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-11 md:text-sm";
const MONEY =
  "bp-num h-12 w-full rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-right text-lg font-semibold text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-11 md:text-base";
const TILE = "flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink";
const TITLE = "flex items-center gap-3 text-lg font-bold text-bp-text";
const BTN = "md:h-11 md:px-4 md:text-sm md:[&_svg]:size-4";

type CardItem = {
  id: string;
  name: string;
  balance: number;
  is_default: boolean;
  is_active: boolean;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
};

const fmt = (n: number) => Number(n || 0).toLocaleString("uz-UZ");
const parseAmount = (s: string) => Number(String(s).replace(/\D/g, "")) || 0;
const apiMsg = (e: unknown, fallback: string) => {
  const err = e as AxiosError<{ message?: string; error?: string }>;
  return (
    err?.response?.data?.message || err?.response?.data?.error || fallback
  );
};

export const CardsManager = ({ open, onClose, onChanged }: Props) => {
  const navigate = useNavigate();
  const {
    getCards,
    createCard,
    renameCard,
    transferCards,
    convertCard,
  } = useCashBox();

  // Kartaga kirish — alohida sahifa (asosiy kassa ko'rinishida)
  const openCard = (cardId: string) => {
    onClose();
    navigate(`/payments/card-detail/${cardId}`);
  };

  const { data, refetch } = getCards({ includeInactive: true });
  const payload = data?.data;
  const cards: CardItem[] = payload?.cards || [];
  const balanceCash: number = payload?.balance_cash || 0;
  const balanceCard: number = payload?.balance_card || 0;
  const inSync: boolean = payload?.inSync ?? true;

  const activeCards = useMemo(() => cards.filter((c) => c.is_active), [cards]);
  const cardName = (cardId?: string) =>
    cards.find((c) => c.id === cardId)?.name || "";

  // Add card
  const [newName, setNewName] = useState("");
  // Rename
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  // Transfer dialog
  const [transferOpen, setTransferOpen] = useState(false);
  const [tFrom, setTFrom] = useState<string | undefined>();
  const [tTo, setTTo] = useState<string | undefined>();
  const [tAmount, setTAmount] = useState("");
  const [tComment, setTComment] = useState("");

  // Convert dialog
  const [convertOpen, setConvertOpen] = useState(false);
  const [cDir, setCDir] = useState<"card_to_cash" | "cash_to_card">(
    "card_to_cash",
  );
  const [cCard, setCCard] = useState<string | undefined>();
  const [cAmount, setCAmount] = useState("");
  const [cComment, setCComment] = useState("");

  const afterChange = () => {
    refetch();
    onChanged?.();
  };

  const handleAdd = () => {
    const name = newName.trim();
    if (!name) return;
    createCard.mutate(
      { name },
      {
        onSuccess: () => {
          message.success("Karta qo'shildi");
          setNewName("");
          afterChange();
        },
        onError: (e) => message.error(apiMsg(e, "Xatolik yuz berdi")),
      },
    );
  };

  const handleRename = (id: string) => {
    const name = editName.trim();
    if (!name) return;
    renameCard.mutate(
      { id, name },
      {
        onSuccess: () => {
          message.success("Nomi o'zgartirildi");
          setEditingId(null);
          setEditName("");
          afterChange();
        },
        onError: (e) => message.error(apiMsg(e, "Xatolik yuz berdi")),
      },
    );
  };

  const handleTransfer = () => {
    const amount = parseAmount(tAmount);
    if (!tFrom || !tTo || amount <= 0) return;
    if (!tComment.trim()) {
      message.warning("O'tkazma uchun izoh (sabab) majburiy");
      return;
    }
    transferCards.mutate(
      { from_card_id: tFrom, to_card_id: tTo, amount, comment: tComment },
      {
        onSuccess: () => {
          message.success("O'tkazma bajarildi");
          setTransferOpen(false);
          setTFrom(undefined);
          setTTo(undefined);
          setTAmount("");
          setTComment("");
          afterChange();
        },
        onError: (e) => message.error(apiMsg(e, "Xatolik yuz berdi")),
      },
    );
  };

  const handleConvert = () => {
    const amount = parseAmount(cAmount);
    if (!cCard || amount <= 0) return;
    if (!cComment.trim()) {
      message.warning("Konvertatsiya uchun izoh (sabab) majburiy");
      return;
    }
    convertCard.mutate(
      { type: cDir, card_id: cCard, amount, comment: cComment },
      {
        onSuccess: () => {
          message.success("Konvertatsiya bajarildi");
          setConvertOpen(false);
          setCCard(undefined);
          setCAmount("");
          setCComment("");
          afterChange();
        },
        onError: (e) => message.error(apiMsg(e, "Xatolik yuz berdi")),
      },
    );
  };

  return (
    <>
      <Modal
        open={open}
        onCancel={onClose}
        footer={null}
        width={560}
        title={
          <div className={TITLE}>
            <span className={TILE}>
              <CreditCard className="size-[18px]" />
            </span>
            <span>Virtual kartalar</span>
          </div>
        }
      >
        {/* Summary — kartalar umumiy balansi */}
        <div className="bp-hero mb-4 flex flex-col gap-1 rounded-bp-card px-4 py-3.5 md:px-[18px] md:py-4">
          <p className="m-0 flex items-center gap-2 text-[13px] text-white/80">
            <CreditCard className="size-4" /> Kartalar (jami)
          </p>
          <p className="bp-num m-0 text-2xl font-extrabold tracking-[-0.02em] text-white md:text-[26px]">
            {fmt(balanceCard)} <span className="text-[13px] font-semibold tracking-normal">UZS</span>
          </p>
        </div>

        {!inSync && (
          <div className="mb-3 flex items-center gap-2 rounded-bp-in bg-bp-bad-soft px-3.5 py-2.5 text-[13px] text-bp-bad">
            <AlertTriangle className="size-4 shrink-0" />
            Diqqat: kartalar yig'indisi umumiy karta summasiga teng emas!
          </div>
        )}

        {/* Action buttons */}
        <div className="mb-4 grid grid-cols-2 gap-2">
          <Button
            onClick={() => setTransferOpen(true)}
            variant="secondary" size="lg" className={BTN}
          >
            <ArrowLeftRight className="text-bp-brand-ink" /> Kartalararo
          </Button>
          <Button
            onClick={() => setConvertOpen(true)}
            variant="secondary" size="lg" className={BTN}
          >
            <Banknote className="text-bp-ok" /> Karta↔Naqd
          </Button>
        </div>

        {/* Cards list */}
        <div className="flex max-h-[320px] flex-col gap-2 overflow-y-auto pr-1">
          {cards.map((card) => (
            <div
              key={card.id}
              onClick={() => editingId !== card.id && openCard(card.id)}
              className={`flex min-h-16 items-center gap-3 rounded-bp-in border py-3 pl-3.5 pr-2.5 text-bp-text transition-[border-color,box-shadow] ${
                card.is_active
                  ? "border-bp-border"
                  : "border-dashed border-bp-border opacity-60"
              } ${
                editingId !== card.id
                  ? "cursor-pointer hover:border-bp-focus hover:shadow-bp-hover"
                  : ""
              }`}
            >
              {editingId === card.id ? (
                <>
                  <input
                    autoFocus
                    value={editName}
                    onChange={(e: ChangeEvent<HTMLInputElement>) =>
                      setEditName(e.target.value)
                    }
                    onKeyDown={(e: React.KeyboardEvent) =>
                      e.key === "Enter" && handleRename(card.id)
                    }
                    className="h-11 min-w-0 flex-1 rounded-bp-ctl border border-bp-focus bg-bp-card px-3.5 text-base text-bp-text shadow-bp-ring outline-none md:h-10 md:text-sm"
                  />
                  <button
                    onClick={() => handleRename(card.id)}
                    className="bp-focus bp-primary flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl transition-colors hover:bg-bp-primary-hover md:size-10"
                  >
                    <Check className="size-[18px]" />
                  </button>
                  <button
                    onClick={() => {
                      setEditingId(null);
                      setEditName("");
                    }}
                    className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text md:size-10"
                  >
                    <X className="size-[18px]" />
                  </button>
                </>
              ) : (
                <>
                  {/* Karta ikonkasi */}
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink">
                    <CreditCard className="size-[18px]" />
                  </div>

                  {/* Nom + balans */}
                  <div className="flex-1 min-w-0">
                    <p className="m-0 flex min-w-0 flex-wrap items-center gap-1.5 text-sm font-semibold text-bp-text">
                      {card.is_default && (
                        <span className="inline-flex h-[22px] items-center rounded-bp-pill bg-bp-warn-soft px-2 text-xs font-bold text-bp-warn">
                          ★ Asosiy
                        </span>
                      )}
                      {card.name}
                      {!card.is_active && (
                        <span className="text-xs font-medium text-bp-faint">
                          (arxiv)
                        </span>
                      )}
                    </p>
                    <p className="bp-num m-0 mt-1 text-[15px] font-bold text-bp-text">
                      {fmt(card.balance)}{" "}
                      <span className="text-xs font-medium text-bp-faint">
                        UZS
                      </span>
                    </p>
                  </div>

                  {/* Nomini o'zgartirish (default kartada yo'q) */}
                  {!card.is_default && (
                    <button
                      title="Nomini o'zgartirish"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingId(card.id);
                        setEditName(card.name);
                      }}
                      className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-faint transition-colors hover:bg-bp-sub hover:text-bp-text md:size-10"
                    >
                      <Pencil className="size-4" />
                    </button>
                  )}

                  <ChevronRight className="size-4 shrink-0 text-bp-faint" />
                </>
              )}
            </div>
          ))}
        </div>

        {/* Add card */}
        <div className="mt-4 flex gap-2 border-t border-bp-border pt-3.5">
          <input
            value={newName}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setNewName(e.target.value)
            }
            onKeyDown={(e: React.KeyboardEvent) =>
              e.key === "Enter" && handleAdd()
            }
            placeholder="Yangi karta nomi (masalan: Humo 8600)"
            className={cx(INPUT, "min-w-0 flex-1")}
          />
          <Button
            onClick={handleAdd}
            disabled={!newName.trim() || createCard.isPending}
            variant="primary" size="lg" className={BTN}
          >
            {createCard.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Plus />
            )}
            Qo'shish
          </Button>
        </div>
      </Modal>

      {/* Transfer dialog */}
      <Modal
        open={transferOpen}
        onCancel={() => setTransferOpen(false)}
        onOk={handleTransfer}
        okText="O'tkazish"
        cancelText="Bekor"
        okButtonProps={{
          loading: transferCards.isPending,
          disabled:
            !tFrom || !tTo || parseAmount(tAmount) <= 0 || !tComment.trim(),
        }}
        title={
          <div className={TITLE}>
            <span className={TILE}>
              <ArrowLeftRight className="size-[18px]" />
            </span>
            <span>Kartalararo o'tkazma</span>
          </div>
        }
      >
        <div className="flex flex-col gap-4 py-2">
          <p className="m-0 text-[13px] leading-normal text-bp-muted">
            Bir kartadan boshqasiga pul ko'chirish. Umumiy kassa balansi
            o'zgarmaydi.
          </p>
          <div>
            <label className={LABEL}>
              Qaysi kartadan{" "}
              <span className="font-normal text-bp-faint">(pul ayiriladi)</span>
            </label>
            <Select
              size="large"
              value={tFrom}
              onChange={setTFrom}
              placeholder="Manba kartani tanlang"
              className={FIELD_SELECT}
              popupClassName={SELECT_POPUP_CLS}
              options={activeCards.map((c) => ({
                value: c.id,
                label: `${c.name} — ${fmt(c.balance)} UZS`,
              }))}
            />
          </div>
          <div className="flex justify-center">
            <div className="flex size-9 items-center justify-center rounded-full bg-bp-brand-soft text-bp-brand-ink">
              <ArrowRight className="size-[18px] rotate-90" />
            </div>
          </div>
          <div>
            <label className={LABEL}>
              Qaysi kartaga{" "}
              <span className="font-normal text-bp-faint">
                (pul qo'shiladi)
              </span>
            </label>
            <Select
              size="large"
              value={tTo}
              onChange={setTTo}
              placeholder="Maqsad kartani tanlang"
              className={FIELD_SELECT}
              popupClassName={SELECT_POPUP_CLS}
              options={activeCards
                .filter((c) => c.id !== tFrom)
                .map((c) => ({
                  value: c.id,
                  label: `${c.name} — ${fmt(c.balance)} UZS`,
                }))}
            />
          </div>
          <div>
            <label className={LABEL}>
              Summa
            </label>
            <input
              value={tAmount}
              onChange={(e: ChangeEvent<HTMLInputElement>) =>
                setTAmount(fmt(parseAmount(e.target.value)))
              }
              placeholder="0"
              className={MONEY}
            />
          </div>
          <div>
            <label className={LABEL}>
              Sabab <span className="text-bp-danger">*</span>
            </label>
            <TextArea
              value={tComment}
              onChange={(e) => setTComment(e.target.value)}
              placeholder="O'tkazma sababi (majburiy)"
              autoSize={{ minRows: 1, maxRows: 3 }}
            />
          </div>
          {tFrom && tTo && parseAmount(tAmount) > 0 && (
            <div className="rounded-bp-in bg-bp-brand-soft px-3.5 py-3 text-[13px] leading-normal text-bp-brand-ink">
              <b>{cardName(tFrom)}</b> kartasidan{" "}
              <b>{cardName(tTo)}</b> kartasiga{" "}
              <b className="bp-num whitespace-nowrap">
                {fmt(parseAmount(tAmount))} so'm
              </b>{" "}
              o'tkaziladi
            </div>
          )}
        </div>
      </Modal>

      {/* Convert dialog */}
      <Modal
        open={convertOpen}
        onCancel={() => setConvertOpen(false)}
        onOk={handleConvert}
        okText="Bajarish"
        cancelText="Bekor"
        okButtonProps={{
          loading: convertCard.isPending,
          disabled: !cCard || parseAmount(cAmount) <= 0 || !cComment.trim(),
        }}
        title={
          <div className={TITLE}>
            <span className={TILE}>
              <Banknote className="size-[18px]" />
            </span>
            <span>Karta ↔ Naqd</span>
          </div>
        }
      >
        <div className="flex flex-col gap-4 py-2">
          <p className="m-0 text-[13px] leading-normal text-bp-muted">
            Yo'nalishni tanlang. Adashmaslik uchun pastдa natija ko'rsatiladi.
          </p>

          {/* Yo'nalish — katta, tushunarli tugmalar */}
          <div className="grid grid-cols-1 gap-2.5">
            <button
              onClick={() => setCDir("card_to_cash")}
              className={`bp-focus flex min-h-16 cursor-pointer items-center gap-3 rounded-bp-in border-2 px-4 py-3 text-left transition-colors ${
                cDir === "card_to_cash"
                  ? "border-bp-danger bg-bp-bad-soft"
                  : "border-bp-line bg-bp-card hover:border-bp-line-hover"
              }`}
            >
              <div className="flex shrink-0 items-center gap-1.5">
                <CreditCard className="size-5 text-bp-brand-ink" />
                <ArrowRight className="size-4 text-bp-faint" />
                <Banknote className="size-5 text-bp-ok" />
              </div>
              <div>
                <p className="m-0 text-[15px] font-semibold text-bp-text">
                  Kartadan → Naqdga
                </p>
                <p className="m-0 text-xs text-bp-muted">
                  Kartadagi pulni naqd qilasiz (bankomatdan yechildi)
                </p>
              </div>
            </button>
            <button
              onClick={() => setCDir("cash_to_card")}
              className={`bp-focus flex min-h-16 cursor-pointer items-center gap-3 rounded-bp-in border-2 px-4 py-3 text-left transition-colors ${
                cDir === "cash_to_card"
                  ? "border-bp-ok bg-bp-ok-soft"
                  : "border-bp-line bg-bp-card hover:border-bp-line-hover"
              }`}
            >
              <div className="flex shrink-0 items-center gap-1.5">
                <Banknote className="size-5 text-bp-ok" />
                <ArrowRight className="size-4 text-bp-faint" />
                <CreditCard className="size-5 text-bp-brand-ink" />
              </div>
              <div>
                <p className="m-0 text-[15px] font-semibold text-bp-text">
                  Naqddan → Kartaga
                </p>
                <p className="m-0 text-xs text-bp-muted">
                  Naqd pulni kartaga solasiz
                </p>
              </div>
            </button>
          </div>

          <div>
            <label className={LABEL}>
              {cDir === "card_to_cash"
                ? "Qaysi kartadan pul yechiladi"
                : "Qaysi kartaga pul solinadi"}
            </label>
            <Select
              size="large"
              value={cCard}
              onChange={setCCard}
              placeholder="Kartani tanlang"
              className={FIELD_SELECT}
              popupClassName={SELECT_POPUP_CLS}
              options={activeCards.map((c) => ({
                value: c.id,
                label: `${c.name} — ${fmt(c.balance)} UZS`,
              }))}
            />
          </div>
          <div>
            <label className={LABEL}>
              Summa
            </label>
            <input
              value={cAmount}
              onChange={(e: ChangeEvent<HTMLInputElement>) =>
                setCAmount(fmt(parseAmount(e.target.value)))
              }
              placeholder="0"
              className={MONEY}
            />
            <p className="bp-num m-0 mt-1.5 text-xs text-bp-faint">
              Joriy naqd kassa: {fmt(balanceCash)} UZS
            </p>
          </div>
          <div>
            <label className={LABEL}>
              Sabab <span className="text-bp-danger">*</span>
            </label>
            <TextArea
              value={cComment}
              onChange={(e) => setCComment(e.target.value)}
              placeholder="Konvertatsiya sababi (majburiy)"
              autoSize={{ minRows: 1, maxRows: 3 }}
            />
          </div>

          {/* Natija — adashmaslik uchun aniq tasdiq */}
          {cCard && parseAmount(cAmount) > 0 && (
            <div
              className={`rounded-bp-in px-3.5 py-3 text-[13px] leading-normal ${
                cDir === "card_to_cash"
                  ? "bg-bp-bad-soft text-bp-bad"
                  : "bg-bp-ok-soft text-bp-ok"
              }`}
            >
              {cDir === "card_to_cash" ? (
                <>
                  🔻 <b>{cardName(cCard)}</b> kartasidan{" "}
                  <b>{fmt(parseAmount(cAmount))} so'm</b> ayiriladi va naqd
                  kassaga qo'shiladi
                </>
              ) : (
                <>
                  🔺 Naqd kassadan <b>{fmt(parseAmount(cAmount))} so'm</b>{" "}
                  ayiriladi va <b>{cardName(cCard)}</b> kartasiga qo'shiladi
                </>
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
};

export default CardsManager;
