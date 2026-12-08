import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import {
  useFinancialAI,
  financialAiKey,
} from "../../../../shared/api/hooks/useFinancialAI";
import {
  Sparkles,
  Send,
  Bot,
  User,
  X,
  Maximize2,
  Minimize2,
  Paperclip,
  FileSpreadsheet,
  Image as ImageIcon,
  Trash2,
  Copy,
  Check,
  Plus,
  History,
  ChevronLeft,
  MessageSquare,
  AlertTriangle,
  ImagePlus,
} from "../../../../shared/ui/icons";
import { Button } from "../../../../shared/ui/bp";
import AiResponseRenderer from "./AiResponseRenderer";

/** Sarlavhadagi oq ikonka tugmalari (40 × 40, dizayn «BrMBalanceDlgChat»). */
const HEAD_BTN =
  "bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-white/15 text-white transition-colors hover:bg-white/25";

type Msg = {
  role: "user" | "ai";
  text: string;
  tools?: string[];
  file?: string;
  at?: number;
};

const SUGGESTIONS = [
  "Shu oy sof foydam qancha?",
  "Shu oy kirim va xarajat qancha?",
  "Xarajatni qaysi kategoriya bo'yicha kamaytiray?",
  "Oxirgi 3 oy foyda trendi qanday?",
];

// AI ishlatgan asbob (tool) nomlarini o'zbekcha chiroyli yorliqqa aylantiradi —
// aks holda xom nom (get_income) ko'rinadi. Ro'yxatda bo'lmasa xom nom qoladi.
const TOOL_LABEL: Record<string, string> = {
  get_revenue: "Sotuv foydasi",
  get_net_profit: "Sof foyda",
  get_expenses: "Xarajatlar",
  get_expense_categories: "Xarajat kategoriyalari",
  get_expense_comments: "Xarajat izohlari",
  get_income: "Kirimlar",
  get_income_comments: "Kirim izohlari",
  get_cash_position: "Naqd holat",
  get_order_flow: "Buyurtma oqimi",
  get_shifts: "Smenalar",
  get_shift_transactions: "Smena yozuvlari",
};

const ACCEPT = "image/*,.xlsx,.xls,.csv";

const fmtTime = (ms?: number) =>
  ms
    ? new Date(ms).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
    : "";

const fmtWhen = (ms?: number) => {
  if (!ms) return "";
  const d = new Date(ms);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  return same
    ? `Bugun ${fmtTime(ms)}`
    : d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit" });
};

const TypingDots: React.FC = () => (
  <span className="flex gap-1 items-center py-1">
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className="size-1.5 animate-bounce rounded-full bg-bp-brand"
        style={{ animationDelay: `${i * 0.15}s` }}
      />
    ))}
  </span>
);

const expand = (arr: any[]): Msg[] => {
  const out: Msg[] = [];
  for (const ex of arr) {
    out.push({ role: "user", text: ex.question, file: ex.file_name || undefined, at: ex.created_at });
    out.push({ role: "ai", text: ex.answer, tools: ex.tools || [], at: ex.created_at });
  }
  return out;
};

const AiFinanceChat: React.FC = () => {
  const qc = useQueryClient();
  const {
    askFinance,
    analyzeFile,
    getConversations,
    getConversationMessages,
    deleteConversation,
  } = useFinancialAI();

  const [open, setOpen] = useState(false);
  const [maxed, setMaxed] = useState(false);
  const [view, setView] = useState<"chat" | "list">("chat");
  const [convId, setConvId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const loadedConvRef = useRef<string | null>(null);
  const initRef = useRef(false);

  const pending = askFinance.isPending || analyzeFile.isPending;

  // Suhbatlar ro'yxati (ochilganда).
  const { data: convData } = getConversations(open);
  const conversations: any[] = convData?.data || [];

  // Ochilganда oxirgi suhbatga ulanamiz (davom etadi).
  useEffect(() => {
    if (!open || initRef.current || !convData?.data) return;
    initRef.current = true;
    if (conversations.length > 0) setConvId(conversations[0].id);
  }, [open, convData]);

  // Tanlangan suhbat yozishmalarini yuklaymiz (bir marta har suhbatga).
  const { data: convMsgs } = getConversationMessages(convId);
  useEffect(() => {
    if (!convId || loadedConvRef.current === convId) return;
    const arr = convMsgs?.data;
    if (!arr) return;
    setMsgs(expand(arr));
    loadedConvRef.current = convId;
  }, [convId, convMsgs]);

  useEffect(() => {
    if (open && view === "chat") endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, pending, open, view]);

  useEffect(() => {
    if (file && file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
  }, [file]);

  const grow = () => {
    const el = taRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    }
  };

  const handleDone = (res: any) => {
    const d = res?.data;
    setMsgs((m) => [
      ...m,
      { role: "ai", text: d?.answer || "Javob topilmadi.", tools: d?.toolsUsed || [], at: Date.now() },
    ]);
    if (d?.conversationId) {
      if (!convId) {
        setConvId(d.conversationId);
        loadedConvRef.current = d.conversationId;
      }
      qc.invalidateQueries({ queryKey: [financialAiKey, "conversations"] });
    }
  };
  const pushErr = () =>
    setMsgs((m) => [...m, { role: "ai", text: "Xatolik yuz berdi. Qayta urinib ko'ring.", at: Date.now() }]);

  const send = (override?: string) => {
    const text = (override ?? q).trim();
    const f = file;
    if ((!text && !f) || pending) return;
    setMsgs((m) => [...m, { role: "user", text: text || "Faylni tahlil qil", file: f?.name, at: Date.now() }]);
    setQ("");
    setFile(null);
    setTimeout(grow, 0);

    if (f) {
      const form = new FormData();
      form.append("file", f);
      if (text) form.append("question", text);
      if (convId) form.append("conversationId", convId);
      analyzeFile.mutate(form, { onSuccess: handleDone, onError: pushErr });
    } else {
      askFinance.mutate(
        { question: text, conversationId: convId || undefined },
        { onSuccess: handleDone, onError: pushErr },
      );
    }
  };

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) {
      setMsgs((m) => [...m, { role: "ai", text: "Fayl juda katta (maks. 15MB).", at: Date.now() }]);
    } else setFile(f);
    e.target.value = "";
  };

  const copy = (text: string, i: number) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedIdx(i);
      setTimeout(() => setCopiedIdx(null), 1500);
    });
  };

  const newChat = () => {
    setConvId(null);
    loadedConvRef.current = null;
    setMsgs([]);
    setQ("");
    setFile(null);
    setView("chat");
  };

  const openConversation = (id: string) => {
    setMsgs([]);
    loadedConvRef.current = null;
    setConvId(id);
    setView("chat");
  };

  const removeConversation = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmDeleteId(id);
  };

  const confirmDelete = () => {
    const id = confirmDeleteId;
    if (!id) return;
    deleteConversation.mutate(id, {
      onSuccess: () => {
        if (id === convId) {
          setConvId(null);
          loadedConvRef.current = null;
          setMsgs([]);
        }
        setConfirmDeleteId(null);
      },
      onError: () => setConfirmDeleteId(null),
    });
  };

  // Telefonda (< 768) — pastki varaqa (88% balandlik, pastki menyu ustida);
  // kattalashtirilganda telefonda butun ekran.
  const boxClass = maxed
    ? "fixed z-[60] top-20 bottom-4 left-0 right-0 mx-auto w-[95vw] max-w-[1000px] flex flex-col rounded-2xl bg-bp-card text-bp-text border border-bp-border shadow-bp-pop overflow-hidden max-md:inset-0 max-md:z-[70] max-md:w-full max-md:max-w-none max-md:rounded-none max-md:border-0"
    : "fixed z-40 flex flex-col rounded-2xl bg-bp-card text-bp-text border border-bp-border shadow-bp-pop overflow-hidden bottom-24 right-6 w-[400px] max-w-[calc(100vw-3rem)] h-[70vh] max-h-[600px] max-md:inset-x-0 max-md:bottom-0 max-md:z-[70] max-md:w-full max-md:max-w-none max-md:h-[88dvh] max-md:max-h-none max-md:rounded-b-none max-md:rounded-t-[20px] max-md:border-0";

  return (
    <>
      {/* ===== FAB ===== */}
      <button
        onClick={() => setOpen((o) => !o)}
        title="Elchin — moliyaviy AI yordamchingiz"
        className="bp-primary bp-focus fixed right-7 bottom-7 z-40 flex size-14 cursor-pointer items-center justify-center rounded-full shadow-[0_0_0_8px_var(--bp-brand-soft),var(--bp-shadow-fab)] transition-transform hover:scale-105 active:scale-95 max-md:right-4 max-md:bottom-[92px]"
      >
        {open ? (
          <X className="size-6" />
        ) : (
          <>
            <Sparkles className="size-6" />
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-bp-primary opacity-30" />
          </>
        )}
      </button>

      {/* ===== Popup ===== */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            style={{ transformOrigin: "bottom right" }}
            className={boxClass}
          >
            {/* Sarlavha */}
            <div className="bp-hero flex shrink-0 items-center justify-between gap-2.5 py-3 pr-3 pl-4">
              <div className="flex min-w-0 items-center gap-2.5">
                {view === "list" ? (
                  <button
                    onClick={() => setView("chat")}
                    className={HEAD_BTN}
                    title="Orqaga"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                ) : (
                  <div className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15">
                    <Sparkles className="size-5" />
                    <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-bp-nav-bg bg-green-400" />
                  </div>
                )}
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h3 className="m-0 truncate text-base leading-tight font-bold text-white">
                    {view === "list" ? "Suhbatlar" : "Elchin"}
                  </h3>
                  <p className="m-0 truncate text-xs leading-tight text-white/80">
                    {view === "list" ? "Tarix — tanlab oching" : "Moliyaviy AI maslahatchingiz"}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {view === "chat" && (
                  <>
                    <button
                      onClick={newChat}
                      title="Yangi chat"
                      className={HEAD_BTN}
                    >
                      <Plus className="size-[18px]" />
                    </button>
                    <button
                      onClick={() => setView("list")}
                      title="Suhbatlar tarixi"
                      className={HEAD_BTN}
                    >
                      <History className="size-[18px]" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => setMaxed((v) => !v)}
                  title={maxed ? "Kichraytirish" : "Kattalashtirish"}
                  className={HEAD_BTN}
                >
                  {maxed ? <Minimize2 className="size-[18px]" /> : <Maximize2 className="size-[18px]" />}
                </button>
                <button
                  onClick={() => setOpen(false)}
                  className={HEAD_BTN}
                >
                  <X className="size-[18px]" />
                </button>
              </div>
            </div>

            {/* ===== SUHBATLAR RO'YXATI ===== */}
            {view === "list" ? (
              <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto bg-bp-strip p-3">
                <button
                  onClick={newChat}
                  className="bp-primary bp-focus flex h-11 w-full shrink-0 cursor-pointer items-center gap-2 rounded-bp-ctl px-3.5 text-sm font-semibold shadow-bp-brand transition-colors hover:bg-bp-primary-hover"
                >
                  <Plus className="size-4" /> Yangi chat
                </button>
                {conversations.length === 0 && (
                  <div className="py-8 text-center text-[13px] text-bp-faint">
                    Hali suhbat yo'q
                  </div>
                )}
                {conversations.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => openConversation(c.id)}
                    className={`group flex min-h-14 cursor-pointer items-center gap-2.5 rounded-bp-in border px-3 py-2 transition-colors ${
                      c.id === convId
                        ? "border-bp-focus bg-bp-brand-soft"
                        : "border-bp-border bg-bp-card hover:border-bp-line-hover"
                    }`}
                  >
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-bp-sub text-bp-brand-ink">
                      <MessageSquare className="size-4" />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className={`truncate text-sm text-bp-text ${c.id === convId ? "font-semibold" : "font-medium"}`}>
                        {c.title}
                      </div>
                      <div className="text-xs tabular-nums text-bp-faint">
                        {fmtWhen(c.updatedAt)} · {c.messageCount} xabar
                      </div>
                    </div>
                    <button
                      onClick={(e) => removeConversation(c.id, e)}
                      title="O'chirish"
                      className="bp-focus flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-bp-seg text-bp-faint opacity-0 transition-all group-hover:opacity-100 hover:bg-bp-danger-soft-hover hover:text-bp-danger focus-visible:opacity-100 max-md:opacity-100"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* ===== XABARLAR ===== */}
                <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-bp-strip px-4 py-4">
                  {msgs.length === 0 && (
                    <div className="my-auto flex flex-col items-center gap-2.5 px-0.5 py-2 text-center">
                      <div className="bp-primary flex size-14 items-center justify-center rounded-full">
                        <Sparkles className="size-[26px] text-white" />
                      </div>
                      <h4 className="m-0 text-base font-bold text-bp-text">
                        Salom! Men Elchin 👋
                      </h4>
                      <p className="m-0 max-w-[280px] text-[13px] leading-normal text-bp-muted">
                        Moliyaviy savollaringizga javob beraman, rasm/Excel tahlil
                        qilaman va biznesni o'stirishga yordam beraman.
                      </p>
                      <div className="mt-1.5 flex w-full flex-col gap-2">
                        {SUGGESTIONS.map((s) => (
                          <button
                            key={s}
                            onClick={() => send(s)}
                            className="bp-focus min-h-11 cursor-pointer rounded-bp-in border border-bp-border bg-bp-card px-3.5 py-2 text-left text-[13px] text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-row-hover"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {msgs.map((m, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className={`group flex gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      {m.role === "ai" && (
                        <div className="bp-primary mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full">
                          <Bot className="size-4 text-white" />
                        </div>
                      )}
                      <div className={m.role === "user" ? "max-w-[80%]" : maxed ? "max-w-[75%]" : "max-w-[85%]"}>
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 ${
                            m.role === "user"
                              ? "bp-primary rounded-br-md text-sm whitespace-pre-wrap"
                              : "rounded-bl-md border border-bp-border bg-bp-card shadow-bp-card"
                          }`}
                        >
                          {m.file && (
                            <div
                              className={`mb-1.5 flex items-center gap-1 text-xs ${
                                m.role === "user" ? "text-white/85" : "text-bp-muted"
                              }`}
                            >
                              <Paperclip className="size-3" /> {m.file}
                            </div>
                          )}
                          {m.role === "ai" ? <AiResponseRenderer text={m.text} /> : m.text}
                          {m.tools && m.tools.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {m.tools.map((t) => (
                                <span
                                  key={t}
                                  className="inline-flex h-5 items-center rounded-bp-pill bg-bp-brand-soft px-2 text-xs text-bp-brand-ink"
                                >
                                  {TOOL_LABEL[t] || t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className={`mt-1 flex items-center gap-2 px-1 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                          <span className="text-xs tabular-nums text-bp-faint">
                            {fmtTime(m.at)}
                          </span>
                          {m.role === "ai" && (
                            <button
                              onClick={() => copy(m.text, i)}
                              title="Nusxalash"
                              className="bp-focus cursor-pointer text-bp-faint opacity-0 transition-opacity group-hover:opacity-100 hover:text-bp-brand-ink focus-visible:opacity-100 max-md:opacity-100"
                            >
                              {copiedIdx === i ? (
                                <Check className="size-3.5 text-bp-ok" />
                              ) : (
                                <Copy className="size-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                      {m.role === "user" && (
                        <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-bp-sub">
                          <User className="size-4 text-bp-muted" />
                        </div>
                      )}
                    </motion.div>
                  ))}

                  {pending && (
                    <div className="flex gap-2 justify-start">
                      <div className="bp-primary flex size-7 shrink-0 items-center justify-center rounded-full">
                        <Bot className="size-4 text-white" />
                      </div>
                      <div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-bp-border bg-bp-card px-3.5 py-2">
                        <TypingDots />
                        <span className="text-xs text-bp-faint">
                          {analyzeFile.isPending ? "Faylni tahlil qilyapman" : "O'ylayapman"}
                        </span>
                      </div>
                    </div>
                  )}
                  <div ref={endRef} />
                </div>

                {/* Fayl preview */}
                {file && (
                  <div className="px-3 pt-2">
                    <div className="flex items-center gap-2.5 rounded-bp-in border border-bp-border bg-bp-brand-soft px-2.5 py-2 text-xs text-bp-brand-ink">
                      {previewUrl ? (
                        <img src={previewUrl} alt="" className="size-9 shrink-0 rounded-bp-seg object-cover" />
                      ) : (
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-bp-seg bg-bp-card">
                          {file.type.startsWith("image/") ? (
                            <ImageIcon className="size-4" />
                          ) : (
                            <FileSpreadsheet className="size-4" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{file.name}</div>
                        <div className="text-xs tabular-nums text-bp-muted">{(file.size / 1024).toFixed(0)} KB</div>
                      </div>
                      <button onClick={() => setFile(null)} className="bp-focus flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-bp-seg hover:bg-bp-brand-press">
                        <X className="size-4" />
                      </button>
                    </div>
                    <p className="m-0 mt-1.5 flex items-start gap-1.5 text-xs leading-snug text-bp-warn">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      <span>
                        Fayl tahlil uchun tashqi AI xizmatiga yuboriladi. Mijoz ismi,
                        telefon raqami kabi shaxsiy ma'lumotlarni yubormang.
                      </span>
                    </p>
                  </div>
                )}

                {/* Kiritish */}
                <div className="flex shrink-0 items-end gap-2 border-t border-bp-border bg-bp-card p-3 max-md:pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
                  <input ref={fileRef} type="file" accept={ACCEPT} onChange={onPick} className="hidden" />
                  <button
                    onClick={() => fileRef.current?.click()}
                    title="Rasm yoki Excel biriktirish"
                    className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text"
                  >
                    <ImagePlus className="size-[18px]" />
                  </button>
                  <textarea
                    ref={taRef}
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      grow();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    rows={1}
                    placeholder={file ? "Fayl haqida so'rov yozing..." : "Elchin'ga savol bering..."}
                    className="min-h-11 max-h-[120px] min-w-0 flex-1 resize-none rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 py-[11px] text-sm text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:text-base"
                  />
                  <button
                    onClick={() => send()}
                    disabled={(!q.trim() && !file) || pending}
                    className="bp-primary bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl transition-[background-color,opacity] hover:bg-bp-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="size-[18px]" />
                  </button>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===== Suhbatni o'chirish tasdig'i (popup) ===== */}
      <AnimatePresence>
        {confirmDeleteId && (
          <div className="fixed inset-0 z-[110] flex items-end justify-center md:items-center md:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-bp-scrim backdrop-blur-[3px]"
              onClick={() => setConfirmDeleteId(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.15 }}
              className="relative w-full rounded-t-[20px] bg-bp-card px-4 pt-6 pb-[calc(20px+env(safe-area-inset-bottom,0px))] text-bp-text shadow-bp-pop md:max-w-[360px] md:rounded-2xl md:border md:border-bp-border md:p-6"
            >
              <div className="flex flex-col items-center gap-1.5 text-center">
                <div className="mb-1.5 flex size-12 items-center justify-center rounded-full bg-bp-bad-soft text-bp-danger">
                  <Trash2 className="size-6" />
                </div>
                <h3 className="m-0 text-[17px] font-bold tracking-[-0.02em] text-bp-text">
                  Suhbatni o'chirish
                </h3>
                <p className="m-0 text-sm text-bp-muted">
                  Bu suhbat va uning barcha yozishmalari o'chiriladi. Amalni
                  qaytarib bo'lmaydi.
                </p>
              </div>
              <div className="mt-5 flex gap-2.5">
                <Button
                  variant="secondary"
                  onClick={() => setConfirmDeleteId(null)}
                  className="flex-1 max-md:h-12"
                >
                  Bekor
                </Button>
                <Button
                  variant="danger-solid"
                  onClick={confirmDelete}
                  disabled={deleteConversation.isPending}
                  className="flex-1 max-md:h-12"
                >
                  O'chirish
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default AiFinanceChat;
