import { memo, useState } from "react";
import { Modal, Spin, Tooltip } from "antd";
import {
  Users,
  Send,
  Monitor,
  AlertTriangle,
  Unlink,
  MessageSquare,
  XCircle,
  RefreshCw,
} from "../../../../shared/ui/icons";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { Button, TONE_SOFT, cx } from "../../../../shared/ui/bp";

/**
 * MARKET TELEGRAM PANELI (admin ko'radi).
 *
 * Ikki savolga javob beradi:
 *   1. Bu marketning nechta operatori bor va ular QANDAY ulangan?
 *   2. Qaysi Telegram guruhlari biriktirilgan va ular to'g'rimi?
 *
 * ── OPERATOR TURI ────────────────────────────────────────────────────
 *
 * «Telegram» — `telegram_id` yozilgan operator: u botga kirgan.
 * «Platforma» — faqat panelda yaratilgan, botga hali kirmagan.
 *
 * ⚠️ Bu «qayerda yaratilgan» emas, «Telegram ULANGANMI» degani:
 * panelda yaratilgan operator keyin botga kirsa, u «Telegram» bo'lib
 * ko'rinadi. Amalda muhimi aynan shu — u bot orqali buyurtma
 * yarata oladimi yoki yo'q.
 */

/* «Okean» bo'laklari (faqat klasslar). */
const CARD = "rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card";
const SECTION_LABEL = "m-0 text-xs font-semibold uppercase tracking-[0.04em] text-bp-muted";
const PILL = "inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-bp-pill px-2.5 text-xs font-semibold";
const DATE = "w-[84px] shrink-0 text-right text-xs tabular-nums text-bp-faint max-md:order-[-1]";
/* antd oynasi: sarlavha va tugmalar chiziq bilan ajraladi; telefonda tugmalar 2 ustun, 48 px. */
const DLG =
  "[&_.ant-modal-header]:mb-0! [&_.ant-modal-header]:border-b! [&_.ant-modal-header]:border-bp-border! [&_.ant-modal-header]:pb-4! [&_.ant-modal-body]:pt-4! [&_.ant-modal-footer]:mt-5! [&_.ant-modal-footer]:border-t! [&_.ant-modal-footer]:border-bp-border! [&_.ant-modal-footer]:pt-4! [&_.ant-modal-footer_.ant-btn]:h-10! [&_.ant-modal-footer_.ant-btn]:px-4! [&_.ant-modal-footer_.ant-btn]:font-semibold! max-md:[&_.ant-modal-footer]:grid! max-md:[&_.ant-modal-footer]:grid-cols-2 max-md:[&_.ant-modal-footer]:gap-2.5 max-md:[&_.ant-modal-footer_.ant-btn]:ms-0! max-md:[&_.ant-modal-footer_.ant-btn]:h-12! max-md:[&_.ant-modal-footer_.ant-btn]:w-full!";

const TYPE_LABELS: Record<string, string> = {
  create: "Yangi buyurtma",
  cancel: "Bekor qilish",
};

const fmtDate = (ms?: number) =>
  !ms
    ? "—"
    : new Date(Number(ms)).toLocaleDateString("uz-UZ", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });

interface Op {
  id: string;
  name: string;
  phone_number: string;
  status: string;
  has_telegram: boolean;
  created_at: number;
}

interface Group {
  id: string;
  group_type: string | null;
  group_id: string;
  is_private_chat: boolean;
  /**
   * Bekor qilish xabarlarini AMALDA shu qator oladimi.
   *
   * ⚠️ `group_type` ning o'zi yetarli emas: server `cancel` uchun
   * zaxiraga ega (telegram-group.util.ts), ya'ni turi BO'SH qator ham
   * faol kanal bo'lishi mumkin.
   */
  receives_cancel: boolean;
  /** Uxlab turibdi, lekin `cancel` guruhi uzilsa faollashadi. */
  is_dormant_fallback: boolean;
  created_at: number;
}

const StatCard = ({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone: string;
}) => (
  <div className="flex items-center gap-3 rounded-bp-in border border-bp-border bg-bp-strip px-3.5 py-2.5 md:py-3">
    <div
      className={`flex size-[38px] shrink-0 items-center justify-center rounded-[10px] ${tone}`}
    >
      {icon}
    </div>
    <div className="flex min-w-0 flex-1 items-center justify-between gap-3 md:flex-col md:items-start md:justify-start md:gap-0.5">
      <p className="m-0 text-xs font-semibold uppercase tracking-[0.02em] text-bp-muted md:tracking-[0.04em]">
        {label}
      </p>
      <p className="m-0 text-xl font-bold leading-tight tabular-nums text-bp-text">
        {value}
      </p>
    </div>
  </div>
);

const MarketTelegramPanel = ({ marketId }: { marketId: string }) => {
  const { getMarketTelegram, disconnectMarketTelegram } = useUser();
  const { data, isLoading, isError, refetch } = getMarketTelegram(marketId);
  const { handleSuccess, handleApiError } = useApiNotification();
  const [toDisconnect, setToDisconnect] = useState<Group | null>(null);

  const ops = data?.data?.operators;
  const groups: Group[] = data?.data?.groups ?? [];

  if (isLoading) {
    return (
      <div className={cx(CARD, "flex justify-center p-8")}>
        <Spin />
      </div>
    );
  }

  /**
   * ⚠️ XATO JIMGINA YASHIRILMAYDI.
   *
   * Avval bu yerda `return null` turardi — so'rov 500/403 bergan yoki
   * tarmoq uzilgan holatda panel BUTUNLAY yo'qolardi va admin sababni
   * bilmasdi. Bo'sh sonlar ko'rsatish ham yomon: «operator yo'q» degan
   * xulosaga olib borardi. Shu bois aniq xato holati chiziladi.
   *
   * React Query v5: xato holatida `isLoading=false` va `data=undefined`
   * bo'ladi, shuning uchun `isError` ALOHIDA tekshiriladi — `!ops`
   * ning o'zi «ma'lumot yo'q» va «xato» ni ajratmaydi.
   */
  if (isError || !ops) {
    return (
      <div className={cx(CARD, "p-4 md:px-5 md:py-[18px]")}>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
          <span className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-warn-soft text-bp-warn">
            <AlertTriangle className="size-[18px]" />
          </span>
          <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-[3px]">
            <p className="m-0 text-sm font-bold text-bp-text">
              Telegram va operatorlar ma'lumoti yuklanmadi
            </p>
            <p className="m-0 text-[13px] text-bp-muted">
              Bu operator yo'q degani EMAS — so'rov bajarilmadi.
            </p>
          </div>
          <Button
            type="button"
            onClick={() => refetch()}
            variant="secondary"
            className="max-md:h-11 max-md:w-full"
          >
            <RefreshCw />
            Qayta urinish
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={cx(CARD, "overflow-hidden")}>
      <div className="flex items-center gap-3 border-b border-bp-border px-4 py-3.5 md:px-5 md:py-4">
        <div className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.sky)}>
          <Send className="size-[18px]" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
            Telegram va operatorlar
          </h3>
          <p className="m-0 text-[13px] text-bp-muted">
            Operatorlar qanday ulangani va biriktirilgan guruhlar
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-[18px] p-4 md:gap-[22px] md:p-5">
        {/* ── Sonlar ───────────────────────────────────────────── */}
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 md:gap-2.5 lg:grid-cols-4 lg:gap-3">
          <StatCard
            icon={<Users className="size-[18px]" />}
            label="Jami operator"
            value={ops.total}
            tone={TONE_SOFT.violet}
          />
          <StatCard
            icon={<Send className="size-[18px]" />}
            label="Telegram orqali"
            value={ops.telegram}
            tone={TONE_SOFT.sky}
          />
          <StatCard
            icon={<Monitor className="size-[18px]" />}
            label="Faqat platforma"
            value={ops.platform}
            tone={TONE_SOFT.violet}
          />
          <StatCard
            icon={<XCircle className="size-[18px]" />}
            label="Nofaol"
            value={ops.inactive}
            tone={TONE_SOFT.amber}
          />
        </div>

        {/* ── Operatorlar ro'yxati ─────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <p className={SECTION_LABEL}>
            Operatorlar
          </p>
          {ops.items.length === 0 ? (
            <p className="m-0 py-3 text-sm text-bp-muted">
              Bu marketda hali operator yo'q.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {ops.items.map((o: Op) => (
                <div
                  key={o.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-bp-in border border-bp-border px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-0.5 max-md:order-[-2] max-md:basis-[calc(100%-96px)]">
                    <p className="m-0 truncate text-sm font-semibold text-bp-text">
                      {o.name}
                    </p>
                    <p className="m-0 font-mono text-xs text-bp-muted">
                      {o.phone_number}
                    </p>
                  </div>
                  {o.status !== "active" && (
                    <span className="inline-flex h-[22px] shrink-0 items-center rounded-bp-pill bg-bp-warn-soft px-2 text-xs font-semibold text-bp-warn">
                      Nofaol
                    </span>
                  )}
                  <span
                    className={`${PILL} ${
                      o.has_telegram
                        ? TONE_SOFT.sky
                        : TONE_SOFT.violet
                    }`}
                  >
                    {o.has_telegram ? (
                      <Send className="size-3.5" />
                    ) : (
                      <Monitor className="size-3.5" />
                    )}
                    {o.has_telegram ? "Telegram" : "Platforma"}
                  </span>
                  <span className={DATE}>
                    {fmtDate(o.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Ulangan guruhlar ─────────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <p className={SECTION_LABEL}>
            Ulangan Telegram guruhlari
          </p>
          {groups.length === 0 ? (
            <p className="m-0 py-3 text-sm text-bp-muted">
              Hech qanday guruh ulanmagan.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {groups.map((g) => (
                <div
                  key={g.id}
                  className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-bp-in border px-3.5 py-2.5 ${
                    g.is_private_chat
                      ? "border-bp-danger-line bg-bp-bad-soft"
                      : "border-bp-border"
                  }`}
                >
                  <MessageSquare className="size-4 shrink-0 text-bp-faint max-md:order-[-3]" />
                  <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5 max-lg:basis-[140px] max-md:order-[-2] max-md:basis-[calc(100%-124px)]">
                    {/*
                      ⚠️ Turi bo'sh qator «eski, ishlatilmaydi» bo'lib
                      KO'RINMASLIGI kerak — u marketning YAGONA bekor
                      qilish kanali bo'lishi mumkin (bazada 3 marketdan
                      2 tasi aynan shunday). Shu bois amaldagi holat
                      yoziladi, taxmin emas.
                    */}
                    <p className="m-0 text-sm font-semibold text-bp-text">
                      {g.group_type
                        ? TYPE_LABELS[g.group_type] || g.group_type
                        : g.receives_cancel
                          ? "Turi belgilanmagan — FAOL bekor qilish kanali"
                          : "Turi belgilanmagan (ishlatilmaydi)"}
                    </p>
                    <p className="m-0 truncate font-mono text-xs text-bp-muted">
                      {g.group_id}
                    </p>
                  </div>

                  {/*
                    ⚠️ Telegramda guruh id'lari MANFIY, shaxsiy chat
                    id'lari MUSBAT. Musbat qiymat — guruh emas, bir
                    odamning shaxsiy chati: market xabarlari o'shanga
                    oqadi. Bu prod bazasida haqiqatan sodir bo'lgan.
                  */}
                  {g.is_private_chat && (
                    <Tooltip title="Bu guruh emas, shaxsiy chat. Market xabarlari bir odamning shaxsiy chatiga ketyapti — uzib, guruhga qayta ulang.">
                      <span className={cx(PILL, "cursor-help bg-bp-bad-soft text-bp-bad")}>
                        <AlertTriangle className="size-3.5" />
                        Shaxsiy chat
                      </span>
                    </Tooltip>
                  )}

                  {/*
                    ⚠️ Uxlab yotgan zaxira. Admin `cancel` guruhini uzsa,
                    xabarlar TO'XTAMAYDI — avtomatik shu qatorga o'tadi.
                    Bu belgi bo'lmasa admin "tuzatdim" deb o'ylab,
                    oqim davom etardi.
                  */}
                  {g.is_dormant_fallback && (
                    <Tooltip title="Bu qator hozir uxlab turibdi. «Bekor qilish» guruhi uzilsa, xabarlar AVTOMATIK shu yerga oqa boshlaydi.">
                      <span className={cx(PILL, "cursor-help bg-bp-warn-soft text-bp-warn")}>
                        <AlertTriangle className="size-3.5" />
                        Zaxira (uyg'onadi)
                      </span>
                    </Tooltip>
                  )}

                  <span className={DATE}>
                    {fmtDate(g.created_at)}
                  </span>

                  <Button
                    type="button"
                    onClick={() => setToDisconnect(g)}
                    disabled={disconnectMarketTelegram.isPending}
                    variant="danger"
                    size="sm"
                    className="max-md:ml-auto max-md:h-10 max-md:px-3.5"
                  >
                    <Unlink />
                    Uzish
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/*
        ⚠️ TASDIQLASH SHART — bu amal QAYTARIB BO'LMAYDI (jadvalda
        soft-delete yo'q). Shuningdek `create` turidagi ulanish uzilsa
        buyurtmalar endi Telegramda tasdiq kutmaydi — admin buni
        bilishi kerak.
      */}
      <Modal
        open={Boolean(toDisconnect)}
        onCancel={() => setToDisconnect(null)}
        okText="Ha, uzilsin"
        cancelText="Bekor qilish"
        okButtonProps={{ danger: true, icon: <Unlink className="size-4" /> }}
        confirmLoading={disconnectMarketTelegram.isPending}
        className={DLG}
        width={560}
        title={
          <div className="flex items-center gap-3 pr-8">
            <span className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-bp-bad-soft text-bp-bad">
              <Unlink className="size-[18px]" />
            </span>
            <span className="text-lg font-bold leading-snug text-bp-text">
              Telegram guruh ulanishini uzish
            </span>
          </div>
        }
        onOk={async () => {
          if (!toDisconnect) return;
          try {
            await disconnectMarketTelegram.mutateAsync({
              id: marketId,
              connectionId: toDisconnect.id,
            });
            setToDisconnect(null);
            await refetch();
            handleSuccess("Ulanish uzildi");
          } catch (err) {
            handleApiError(err, "Ulanishni uzib bo'lmadi");
          }
        }}
      >
        <p className="m-0 text-sm leading-relaxed text-bp-text">
          <b className="font-mono">{toDisconnect?.group_id}</b> guruhi marketdan uziladi va bu{" "}
          <b>qaytarib bo'lmaydi</b>.
        </p>
        {toDisconnect?.group_type === "create" && (
          <>
            <p className="m-0 mt-3 rounded-bp-in bg-bp-warn-soft px-3 py-2.5 text-[13px] leading-normal text-bp-warn">
              Bu «yangi buyurtma» guruhi. Uzilgandan keyin buyurtmalar
              Telegramda tasdiq kutmaydi — ular to'g'ridan-to'g'ri ro'yxatga
              tushadi.
            </p>
            {/*
              ⚠️ Hozir «tasdiq kutilmoqda» (CREATED) holatidagi buyurtmalar
              bo'lsa, guruhdagi ✅/❌ tugmalari ishlamay qoladi: ruxsat
              tekshiruvi qat'iy `group_type: CREATE` qidiradi
              (order-bot.service.ts:591-597), ulanish esa o'chgan bo'ladi.
              Bunday buyurtma default ro'yxatda ham ko'rinmaydi
              (order.service.ts:249-254) — ya'ni jimgina qotib qoladi.
            */}
            <p className="m-0 mt-3 rounded-bp-in bg-bp-bad-soft px-3 py-2.5 text-[13px] leading-normal text-bp-bad">
              Diqqat: hozir «tasdiq kutilmoqda» holatidagi buyurtmalar bo'lsa,
              guruhdagi tugmalari ishlamay qoladi.
            </p>
          </>
        )}

        {/*
          ⚠️ ENG MUHIM OGOHLANTIRISH — uzish HAR DOIM oqimni to'xtatmaydi.

          Server `cancel` uchun zaxiraga ega (telegram-group.util.ts):
          typed `cancel` uzilsa, turi bo'sh eski qator FAOL bo'lib qoladi.
          Bu ogohlantirish bo'lmasa admin qizil «Shaxsiy chat» belgisiga
          amal qilib uzadi, "tuzatdim" deb o'ylaydi — holbuki mijoz
          ma'lumotlari boshqa chatga oqishda davom etadi.
        */}
        {toDisconnect?.receives_cancel &&
          groups.some((g) => g.is_dormant_fallback) && (
            <p className="m-0 mt-3 rounded-bp-in bg-bp-bad-soft px-3 py-2.5 text-[13px] font-semibold leading-normal text-bp-bad">
              DIQQAT: xabarlar TO'XTAMAYDI. Uzilgandan keyin bekor qilish
              xabarlari eski «turi belgilanmagan» guruhga ketadi:{" "}
              {groups
                .filter((g) => g.is_dormant_fallback)
                .map((g) => g.group_id)
                .join(", ")}
              . Oqimni butunlay to'xtatish uchun uni ham uzing.
            </p>
          )}

        {toDisconnect?.receives_cancel &&
          !groups.some((g) => g.is_dormant_fallback) && (
            <p className="m-0 mt-3 rounded-bp-in bg-bp-bad-soft px-3 py-2.5 text-[13px] font-semibold leading-normal text-bp-bad">
              Bu — marketning YAGONA bekor qilish kanali. Uzilsa, bekor
              qilingan buyurtmalar haqida Telegramda umuman xabar kelmaydi —
              xato ham chiqmaydi.
            </p>
          )}

        {/*
          ⚠️ Avval bu yerda «yangi token kerak bo'ladi» deb yozilgan edi —
          bu NOTO'G'RI. Uzish tokenga umuman tegmaydi, token esa oxirgi
          muvaffaqiyatli ulanishdan keyin allaqachon aylantirilgan va
          ishlatilmagan. Admin o'sha matnga ishonib «Yangilash» bosgan
          bo'lsa, marketdagi AMALDAGI tokenni bekor qilardi.
        */}
        <p className="m-0 mt-3 text-[13px] leading-normal text-bp-muted">
          Qayta ulash uchun market kartasidagi joriy Telegram tokeni yetarli —
          uni qayta yaratish shart emas.
        </p>
      </Modal>
    </div>
  );
};

export default memo(MarketTelegramPanel);
