import React from "react";
import {
  Clock,
  Banknote,
  CreditCard,
  Calendar,
  Wallet,
  Loader2,
} from "../../../shared/ui/icons";
import { useCashBox } from "../../../shared/api/hooks/useCashbox";

type Props = {
  /** Admin uchun — ishchining ID si. Berilmasa, "mine" rejimida ishchining o'zi tarixi olinadi. */
  userId?: string;
  /** true bo'lsa — ishchining o'z tarixi (cashbox/salary/my-history) */
  mine?: boolean;
  /** komponentni faqat kerak bo'lganda yuklash uchun */
  enabled?: boolean;
};

const formatDate = (timestamp: number) => {
  const date = new Date(Number(timestamp));
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const isToday = date.toDateString() === today.toDateString();
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const time = date.toLocaleTimeString("uz-UZ", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (isToday) return { primary: time, secondary: "Bugun" };
  if (isYesterday) return { primary: time, secondary: "Kecha" };
  return {
    primary: date.toLocaleDateString("uz-UZ", { day: "2-digit", month: "short", year: "2-digit" }),
    secondary: time,
  };
};

const SalaryHistoryComponent: React.FC<Props> = ({ userId, mine = false, enabled = true }) => {
  const { getSalaryHistory, getMySalaryHistory } = useCashBox();

  // Ikkala hook ham doim chaqiriladi (Rules of Hooks), faqat biri faollashtiriladi
  const adminQuery = getSalaryHistory(userId, { limit: 50 }, enabled && !mine);
  const myQuery = getMySalaryHistory({ limit: 50 }, enabled && mine);

  const query = mine ? myQuery : adminQuery;
  const data = query?.data?.data;
  const history: any[] = data?.history || [];
  const totalPaid: number = data?.totalPaid || 0;

  return (
    <div className="overflow-hidden rounded-bp-in border border-bp-border bg-bp-card-2 text-bp-text">
      {/* Header */}
      <div className="border-b border-bp-border px-3.5 py-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-bp-brand-soft text-bp-brand-ink">
              <Clock size={18} className="size-4" />
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <h3 className="m-0 text-sm font-bold text-bp-text">Maosh to'lovlari tarixi</h3>
              <p className="m-0 text-xs text-bp-muted">
                Jami to'langan:{" "}
                <span className="bp-num font-bold text-bp-text">
                  {totalPaid.toLocaleString("uz-UZ")} so'm
                </span>
              </p>
            </div>
          </div>
          <div className="flex h-[26px] shrink-0 items-center gap-1.5 rounded-bp-pill bg-bp-sub px-2.5">
            <Wallet size={14} className="size-3.5 text-bp-muted" />
            <span className="bp-num text-xs font-semibold text-bp-muted">
              {history.length} ta
            </span>
          </div>
        </div>
      </div>

      {/* List */}
      <div className="max-h-[360px] overflow-y-auto">
        {query?.isLoading ? (
          <div className="flex items-center justify-center py-12 text-bp-brand-ink">
            <Loader2 className="size-6 animate-spin" />
          </div>
        ) : history.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-bp-faint">
            <div className="mb-3 flex size-14 items-center justify-center rounded-full bg-bp-sub">
              <Clock size={28} className="size-6" />
            </div>
            <p className="m-0 text-sm font-medium text-bp-muted">Hali maosh to'lovlari yo'q</p>
          </div>
        ) : (
          <div className="divide-y divide-bp-border">
            {history.map((item: any) => {
              const dateInfo = formatDate(item?.created_at);
              const isCash = item?.payment_method === "cash";
              return (
                <div
                  key={item?.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-bp-row-hover"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-bp-warn-soft text-bp-warn">
                      <Wallet size={18} className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate text-sm font-semibold text-bp-text">
                        {item?.comment || "Oylik maosh"}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex h-[22px] items-center gap-1 rounded-bp-pill px-2 text-xs font-semibold ${isCash ? "bg-bp-ok-soft text-bp-ok" : "bg-bp-info-soft text-bp-info"}`}>
                          {isCash ? (
                            <Banknote size={11} className="size-3" />
                          ) : (
                            <CreditCard size={11} className="size-3" />
                          )}
                          {isCash ? "Naqd" : "Karta"}
                        </span>
                        {item?.paid_by?.name && (
                          <span className="text-xs text-bp-muted">
                            To'lovchi: {item.paid_by.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="bp-num m-0 whitespace-nowrap text-sm font-bold text-bp-bad">
                      -{(item?.amount ?? 0).toLocaleString("uz-UZ")}
                      <span className="ml-0.5 text-xs font-medium">so'm</span>
                    </p>
                    <div className="mt-0.5 flex items-center justify-end gap-1">
                      <Calendar size={10} className="size-3 text-bp-faint" />
                      <span className="bp-num text-xs text-bp-faint">{dateInfo.primary}</span>
                      <span className="bp-num text-xs text-bp-faint">
                        {dateInfo.secondary}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export const SalaryHistory = React.memo(SalaryHistoryComponent);
