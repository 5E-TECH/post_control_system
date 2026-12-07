import { useState } from "react";
import {
  Modal,
  Switch,
  InputNumber,
  Button,
  message,
  Spin,
  Tag,
  Empty,
} from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "../../../../shared/ui/icons";
import { api } from "../../../../shared/api";

// Bir buyurtma narxi shu summadan katta bo'lsa — ehtimol hisob to'ldirish bilan
// adashtirilgan (odatiy narx ~300 so'm) — ogohlantirish + tasdiq so'raladi.
const PRICE_WARN = 5000;

const som = (n: number) =>
  (Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export function AiBalanceContent({ marketId }: { marketId: string }) {
  const qc = useQueryClient();
  const stateQ = useQuery({
    queryKey: ["ai-balance", marketId],
    queryFn: () => api.get(`ai-balance/${marketId}`).then((r) => r.data.data),
  });
  const historyQ = useQuery({
    queryKey: ["ai-balance-history", marketId],
    queryFn: () =>
      api.get(`ai-balance/${marketId}/history`).then((r) => r.data.data),
  });

  const [topup, setTopup] = useState<number | null>(null);
  const [price, setPrice] = useState<number | null>(null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["ai-balance", marketId] });
    qc.invalidateQueries({ queryKey: ["ai-balance-history", marketId] });
  };

  const toggleM = useMutation({
    mutationFn: (enabled: boolean) =>
      api.patch(`ai-balance/${marketId}/toggle`, { enabled }),
    onSuccess: (r) => {
      message.success(r.data?.message || "OK");
      refresh();
    },
    onError: () => message.error("Xatolik"),
  });
  const topupM = useMutation({
    mutationFn: (amount: number) =>
      api.post(`ai-balance/${marketId}/topup`, { amount }),
    onSuccess: () => {
      message.success("Balans to'ldirildi");
      setTopup(null);
      refresh();
    },
    onError: () => message.error("Xatolik"),
  });
  const priceM = useMutation({
    mutationFn: (p: number) =>
      api.patch(`ai-balance/${marketId}/price`, { price: p }),
    onSuccess: () => {
      message.success("Narx yangilandi");
      refresh();
    },
    onError: () => message.error("Xatolik"),
  });

  if (stateQ.isLoading)
    return (
      <div className="py-8 text-center">
        <Spin />
      </div>
    );

  const s = stateQ.data as
    | { enabled: boolean; balance: number; price: number }
    | null;
  if (!s) return <Empty description="Ma'lumot topilmadi" />;

  const history = Array.isArray(historyQ.data) ? historyQ.data : [];

  // Okean: holat, balans, to'ldirish va narx — ikki ustunli to'r (telefonda
  // bitta ustun), tarix pastda to'liq kenglikda.
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {/* Holat */}
      <div className="flex items-center justify-between gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 px-4 py-3.5">
        <div className="flex flex-col items-start gap-1.5">
          <div className="text-xs text-bp-muted">AI holati</div>
          <Tag color={s.enabled ? "green" : "red"}>
            {s.enabled ? "Yoqilgan" : "O'chirilgan"}
          </Tag>
        </div>
        <Switch
          checked={s.enabled}
          loading={toggleM.isPending}
          onChange={(c) => toggleM.mutate(c)}
        />
      </div>

      {/* Balans */}
      <div className="flex flex-col gap-1 rounded-bp-in bg-bp-brand-soft px-4 py-3.5">
        <div className="text-xs text-bp-muted">Balans</div>
        <div className="text-2xl font-bold tracking-[-0.02em] tabular-nums text-bp-brand-ink">
          {som(s.balance)} so'm
        </div>
      </div>

      {/* To'ldirish + Narx — bir qatorda, ixcham va ajralib turgan */}
      <div className="contents">
        {/* Balansni to'ldirish (yashil — balansga QO'SHILADI) */}
        <div className="flex flex-col gap-2 rounded-bp-in border border-green-200 bg-green-50 px-3.5 py-3 dark:border-green-500/30 dark:bg-green-500/10">
          <div className="text-xs font-semibold text-bp-ok">
            Balansni to'ldirish
          </div>
          <div className="flex gap-2">
            <InputNumber
              min={1}
              value={topup ?? undefined}
              onChange={(v) => setTopup((v as number) ?? null)}
              placeholder="Summa"
              style={{ width: "100%" }}
            />
            <Button
              type="primary"
              loading={topupM.isPending}
              disabled={!topup}
              onClick={() => topup && topupM.mutate(topup)}
            >
              Qo'shish
            </Button>
          </div>
        </div>

        {/* Bir buyurtma narxi (neytral — har buyurtmadan yechiladi) */}
        <div className="flex flex-col gap-2 rounded-bp-in border border-bp-line px-3.5 py-3">
          <div className="text-xs font-semibold text-bp-text">
            Bir buyurtma narxi{" "}
            <span className="font-medium text-bp-faint tabular-nums">(hozir: {som(s.price)})</span>
          </div>
          <div className="flex gap-2">
            <InputNumber
              min={0}
              value={price ?? undefined}
              onChange={(v) => setPrice((v as number) ?? null)}
              placeholder="Narx"
              style={{ width: "100%" }}
            />
            <Button
              loading={priceM.isPending}
              disabled={price == null}
              onClick={() => {
                if (price == null) return;
                if (price >= PRICE_WARN) {
                  Modal.confirm({
                    title: "Katta narx — tasdiqlang",
                    content: `Bir buyurtma narxini ${som(
                      price
                    )} so'm qilib belgilaysizmi? Bu HAR BUYURTMA narxi (odatda ~300 so'm), hisob TO'LDIRISH EMAS.`,
                    okText: "Ha, shu narx",
                    cancelText: "Bekor",
                    onOk: () => priceM.mutate(price),
                  });
                } else {
                  priceM.mutate(price);
                }
              }}
            >
              Saqlash
            </Button>
          </div>
          {price != null && price >= PRICE_WARN && (
            <div className="flex items-start gap-1.5 rounded-bp-seg bg-bp-warn-soft px-2.5 py-2 text-xs leading-normal text-bp-warn">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              Bu HAR BUYURTMA narxi, hisob to'ldirish EMAS. To'ldirish uchun chap
              ustundan foydalaning.
            </div>
          )}
        </div>
      </div>

      {/* Tarix */}
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <div className="text-xs text-bp-muted">Tarix</div>
        <div className="max-h-52 divide-y divide-bp-border overflow-auto rounded-bp-in border border-bp-border bg-bp-card-2">
          {history.length === 0 ? (
            <div className="p-3 text-center text-xs text-bp-faint">
              Hozircha yo'q
            </div>
          ) : (
            history.map((tx: any) => (
              <div
                key={tx.id}
                className="flex items-center justify-between gap-2.5 px-3.5 py-2 text-[13px]"
              >
                <span className="flex items-center gap-1 min-w-0">
                  <Tag
                    color={
                      tx.type === "topup"
                        ? "green"
                        : tx.type === "refund"
                          ? "blue"
                          : "orange"
                    }
                  >
                    {tx.type}
                  </Tag>
                  <span className="truncate text-xs text-bp-muted">
                    {tx.note}
                  </span>
                </span>
                <span
                  className={`whitespace-nowrap tabular-nums ${
                    tx.type === "usage" ? "text-bp-bad" : "text-bp-ok"
                  }`}
                >
                  {tx.type === "usage" ? "−" : "+"}
                  {som(tx.amount)} → {som(tx.balance_after)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
