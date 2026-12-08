import { memo, useState, useMemo } from "react";
import { message } from "antd";
import { useProfile } from "../../../shared/api/hooks/useProfile";
import EditProfileModal from "../ui/Popap";
import { setEditing } from "../../../shared/lib/features/profile/profileEditSlice";
import { useDispatch } from "react-redux";
import {
  User,
  Phone,
  MapPin,
  Shield,
  Briefcase,
  Home,
  Edit3,
  Wallet,
  Key,
  Copy,
  Check,
} from "../../../shared/ui/icons";
import { AvatarDisplay } from "../../../shared/components/AvatarSelector";
import AvatarSelectorModal from "../../../shared/components/AvatarSelector";
import { SalaryHistory } from "../../payments/components/SalaryHistory";
import { Button, Card, TONE_SOFT, cx } from "../../../shared/ui/bp";

// «Okean»: ma'lumot kartasi — kompyuter/planshetda alohida karta,
// telefonda bitta kartadagi ro'yxat qatori (chiziq bilan ajratilgan).
// Planshetda (2 ustun) toq sonli oxirgi karta to'liq enli.
const INFO_CARD =
  "min-w-0 py-3 max-md:border-t max-md:border-bp-border max-md:first:border-t-0 md:rounded-bp-card md:border md:border-bp-border md:bg-bp-card md:px-5 md:py-[18px] md:shadow-bp-card md:max-lg:last:odd:col-span-2";
const INFO_ROW = "flex min-w-0 items-center gap-3 md:gap-3.5";
const INFO_TILE =
  "flex size-[38px] shrink-0 items-center justify-center rounded-[10px] md:size-12";
const INFO_ICON = "size-5 md:size-[22px]";
const INFO_LABEL =
  "m-0 text-xs font-semibold uppercase tracking-[0.04em] text-bp-muted";
const INFO_VALUE =
  "m-0 mt-0.5 truncate text-[15px] font-semibold text-bp-text md:text-base";

const Overview = () => {
  const dispatch = useDispatch();
  const { getUser, updateAvatar } = useProfile();
  const { data, isLoading, refetch } = getUser();
  const [open, setOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [tokenCopied, setTokenCopied] = useState(false);

  // Maosh progress hisoblash
  const salaryProgress = useMemo(() => {
    if (!data?.data?.salary) return null;

    const salary = data.data.salary;
    const today = new Date();
    const currentDay = today.getDate();
    const paymentDay = salary.payment_day || 30;

    // Oyning necha kuni borligini aniqlash
    const daysInMonth = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0
    ).getDate();

    // Progress foizini hisoblash
    let progress: number;
    let daysRemaining: number;

    if (currentDay <= paymentDay) {
      progress = (currentDay / paymentDay) * 100;
      daysRemaining = paymentDay - currentDay;
    } else {
      // Agar to'lov kuni o'tgan bo'lsa, keyingi oyga
      const daysUntilEndOfMonth = daysInMonth - currentDay;
      const totalDays = daysUntilEndOfMonth + paymentDay;
      progress = 100;
      daysRemaining = totalDays;
    }

    return {
      progress: Math.min(progress, 100),
      daysRemaining,
      paymentDay,
      currentDay,
    };
  }, [data?.data?.salary]);

  if (isLoading) {
    // «Okean»: spinner o'rniga sahifa o'lchamidagi skelet (yuklangach sakramaydi).
    return (
      <div aria-busy="true" className="w-full text-bp-text">
        <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
          <Card className="animate-pulse overflow-hidden">
            <div className="h-[92px] bg-bp-sub md:h-[136px]" />
            <div className="-mt-12 flex flex-col gap-3.5 px-4 pb-4 md:-mt-16 md:flex-row md:flex-wrap md:items-end md:gap-[22px] md:px-7 md:pb-6">
              <div className="size-28 shrink-0 rounded-full border-4 border-bp-card bg-bp-sub md:size-36" />
              <div className="flex flex-col gap-3 md:flex-1 md:basis-[300px] md:pb-1.5">
                <div className="h-[22px] w-[200px] max-w-full rounded-md bg-bp-skel md:h-[26px] md:w-60" />
                <div className="flex gap-2">
                  <div className="h-[26px] w-24 rounded-bp-pill bg-bp-sub md:w-[104px]" />
                  <div className="h-[26px] w-14 rounded-bp-pill bg-bp-sub" />
                </div>
              </div>
              <div className="h-12 rounded-bp-ctl bg-bp-sub md:mb-1.5 md:h-10 md:w-[132px]" />
            </div>
          </Card>
          <div className="grid grid-cols-1 rounded-bp-card border border-bp-border bg-bp-card px-4 shadow-bp-card md:grid-cols-2 md:gap-4 md:rounded-none md:border-0 md:bg-transparent md:px-0 md:shadow-none lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className={cx(INFO_CARD, "animate-pulse")}>
                <div className={INFO_ROW}>
                  <div className={cx(INFO_TILE, "bg-bp-sub")} />
                  <div className="flex flex-col gap-2">
                    <div className="h-2.5 w-[72px] rounded bg-bp-skel" />
                    <div className="h-3.5 w-[150px] rounded bg-bp-skel md:w-[136px]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p role="status" className="m-0 text-center text-[13px] text-bp-muted">
            Loading profile...
          </p>
        </div>
      </div>
    );
  }

  const user = data?.data;

  // «Okean»: banner rolga qarab bo'yalmaydi — bitta qahramon gradient
  // (`bp-hero`); rol rangi faqat rol yorlig'ida qoladi.
  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      superadmin: `${TONE_SOFT.red} border-red-200 dark:border-red-500/30`,
      admin: `${TONE_SOFT.blue} border-blue-200 dark:border-blue-500/30`,
      market: `${TONE_SOFT.green} border-green-200 dark:border-green-500/30`,
      courier: `${TONE_SOFT.orange} border-orange-200 dark:border-orange-500/30`,
    };
    return colors[role] || `${TONE_SOFT.brand} border-bp-border`;
  };

  return (
    <div className="w-full text-bp-text">
      <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6 md:gap-5">
        {/* Profile Header Card */}
        <Card className="relative overflow-hidden">
          {/* Gradient Banner — sahifadagi yagona qahramon gradient */}
          <div className="bp-hero relative h-[92px] md:h-[136px]" />

          {/* Profile Content */}
          <div className="relative px-4 pb-4 md:px-7 md:pb-6">
            {/* Avatar */}
            <div className="-mt-12 flex flex-col gap-3.5 md:-mt-16 md:flex-row md:flex-wrap md:items-end md:gap-[22px]">
              <div className="relative self-start md:flex-none">
                <AvatarDisplay
                  avatarId={user?.avatar_id}
                  role={user?.role}
                  size="lg"
                  editable
                  onClick={() => setAvatarModalOpen(true)}
                />
                <div
                  className={`absolute bottom-1 right-1 size-[22px] rounded-full border-[3px] border-bp-card md:bottom-2 md:right-2 md:size-6 ${
                    user?.status === "active" ? "bg-green-500" : "bg-red-500"
                  }`}
                ></div>
              </div>

              {/* Name & Status */}
              <div className="flex min-w-0 flex-col gap-3.5 md:flex-1 md:basis-[360px] md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-4 md:pb-1 md:pt-[76px]">
                <div className="min-w-0">
                  <h1 className="m-0 break-words text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text md:text-[28px]">
                    {user?.name}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 md:mt-2.5">
                    <span
                      className={`inline-flex h-[26px] items-center rounded-bp-pill border px-3 text-xs font-bold tracking-[0.04em] ${getRoleBadgeColor(
                        user?.role
                      )}`}
                    >
                      {user?.role?.toUpperCase()}
                    </span>
                    <span
                      className={`inline-flex h-[26px] items-center rounded-bp-pill px-3 text-xs font-semibold ${
                        user?.status === "active"
                          ? "bg-bp-ok-soft text-bp-ok"
                          : "bg-bp-bad-soft text-bp-bad"
                      }`}
                    >
                      {user?.status === "active" ? "Faol" : "Faol emas"}
                    </span>
                  </div>
                </div>

                <Button
                  variant="primary"
                  onClick={() => {
                    setOpen(true);
                    dispatch(
                      setEditing({
                        phone_number: user?.phone_number,
                      })
                    );
                  }}
                  className="max-md:h-12 max-md:w-full max-md:text-[15px] max-md:[&_svg]:size-[18px]"
                >
                  <Edit3 />
                  Tahrirlash
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {/* Details Grid */}
        <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 rounded-bp-card border border-bp-border bg-bp-card px-4 shadow-bp-card empty:hidden md:grid-cols-2 md:gap-4 md:rounded-none md:border-0 md:bg-transparent md:px-0 md:shadow-none lg:grid-cols-3">
          {user?.name && (
            <div className={INFO_CARD}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.blue)}>
                  <User className={INFO_ICON} />
                </div>
                <div className="min-w-0">
                  <p className={INFO_LABEL}>
                    To'liq ism
                  </p>
                  <p className={INFO_VALUE}>
                    {user.name}
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.phone_number && (
            <div className={INFO_CARD}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.green)}>
                  <Phone className={INFO_ICON} />
                </div>
                <div className="min-w-0">
                  <p className={INFO_LABEL}>
                    Telefon raqam
                  </p>
                  <p className={cx(INFO_VALUE, "bp-num")}>
                    {user.phone_number}
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.region_id && (
            <div className={INFO_CARD}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.orange)}>
                  <MapPin className={INFO_ICON} />
                </div>
                <div className="min-w-0">
                  <p className={INFO_LABEL}>
                    Hudud
                  </p>
                  <p className={INFO_VALUE}>
                    {user?.region?.name}
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.role && (
            <div className={INFO_CARD}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.violet)}>
                  <Shield className={INFO_ICON} />
                </div>
                <div className="min-w-0">
                  <p className={INFO_LABEL}>
                    Rol
                  </p>
                  <p className={cx(INFO_VALUE, "capitalize")}>
                    {user.role}
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.tariff_center && (
            <div className={INFO_CARD}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.sky)}>
                  <Briefcase className={INFO_ICON} />
                </div>
                <div className="min-w-0">
                  <p className={INFO_LABEL}>
                    Tarif (Markaz)
                  </p>
                  <p className={cx(INFO_VALUE, "bp-num")}>
                    {user.tariff_center?.toLocaleString()} so'm
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.tariff_home && (
            <div className={INFO_CARD}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.rose)}>
                  <Home className={INFO_ICON} />
                </div>
                <div className="min-w-0">
                  <p className={INFO_LABEL}>
                    Tarif (Uy)
                  </p>
                  <p className={cx(INFO_VALUE, "bp-num")}>
                    {user.tariff_home?.toLocaleString()} so'm
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

          {/*
            TELEGRAM TOKEN — MARKET O'ZI KO'RADI.

            ⚠️ NEGA QO'SHILDI. Token market yaratilganda beriladi
            (server users.service.ts:530) va har ishlatilgandan keyin
            ALMASHADI (order-bot.service.ts:214). Ya'ni u bir martalik.
            Ilgari uni ko'rsatadigan yagona ekran admin kartochkasi edi
            (user-profile/index.tsx:681), shu bois market har guruh
            ulash uchun adminga qo'ng'iroq qilardi — va token aylangach
            yana qo'ng'iroq qilardi.

            ⚠️ Backend buni ALLAQACHON yuboradi: `profile()` FAQAT
            `role === MARKET` uchun tokenni javobga qo'shadi
            (users.service.ts profile()). Bu yerda hech qanday yangi
            oshkoralik YO'Q — maydon shundoq ham brauzerga kelib
            turgan edi, faqat ekranga chizilmagan edi. Boshqa rollarda
            maydon umuman kelmaydi, shuning uchun karta ham chiqmaydi.
          */}
          {user?.market_tg_token && (
            <div className="rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card md:px-5 md:py-[18px]">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
                <div className={cx(INFO_ROW, "flex-1")}>
                  <div className={cx(INFO_TILE, TONE_SOFT.violet)}>
                    <Key className={INFO_ICON} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={INFO_LABEL}>
                      Telegram Token
                    </p>
                    <p className="m-0 mt-0.5 break-all font-mono text-sm font-semibold text-bp-text md:truncate md:text-[15px]">
                      {user.market_tg_token}
                    </p>
                    {/*
                      ⚠️ Bu eslatma SHART: token bir martalik. Buni
                      yozmasak market eski tokenni qayta yuborib
                      "ishlamayapti" deb o'ylaydi.
                    */}
                    <p className="m-0 mt-1 text-xs leading-normal text-bp-faint">
                      Botga yuborilgandan keyin token almashadi — keyingi
                      guruhni ulashda shu sahifani yangilab, yangi tokenni oling.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(user.market_tg_token);
                    setTokenCopied(true);
                    setTimeout(() => setTokenCopied(false), 2000);
                  }}
                  className={`bp-focus flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl px-3.5 transition-colors md:h-[38px] ${
                    tokenCopied
                      ? "bg-bp-ok-soft text-bp-ok"
                      : "bg-bp-sub text-bp-muted hover:bg-bp-brand-soft hover:text-bp-brand-ink"
                  }`}
                >
                  {tokenCopied ? (
                    <Check className="size-4" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                  <span className="text-[13px] font-semibold">
                    {tokenCopied ? "Nusxalandi!" : "Nusxalash"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Salary Card - faqat salary mavjud bo'lganda ko'rsatish */}
        {user?.salary && salaryProgress && (
          <Card className="overflow-hidden">
            {/* Qahramon gradient sahifada bitta (banner) — bu yerda tekis asosiy rang */}
            <div className="bp-primary p-4 md:p-6">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <span className="inline-flex h-[26px] items-center rounded-bp-pill bg-white/20 px-3 text-xs font-semibold text-white">
                    Oylik maosh
                  </span>
                  <h2 className="bp-num m-0 mt-2.5 text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-white md:text-[34px]">
                    {user.salary.salary_amount?.toLocaleString()}{" "}
                    <span className="text-base font-medium tracking-normal opacity-80">so'm</span>
                  </h2>
                  {user.salary.have_to_pay > 0 && (
                    <p className="bp-num m-0 mt-1.5 text-[13px] text-white/75">
                      To'lanishi kerak: {user.salary.have_to_pay?.toLocaleString()} so'm
                    </p>
                  )}
                </div>
                <div className="hidden md:block">
                  <div className="flex size-[72px] items-center justify-center rounded-2xl bg-white/12">
                    <Wallet className="size-[34px] text-white" />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4 p-4 md:p-6">
              <div className="flex flex-col gap-2">
                <div className="flex justify-between gap-3 text-sm font-semibold text-bp-muted">
                  <span>To'lov kunigacha</span>
                  <span className="bp-num text-bp-brand-ink">
                    {salaryProgress.currentDay} / {salaryProgress.paymentDay} kun
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-bp-sub">
                  <div
                    className="bp-primary h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${salaryProgress.progress}%` }}
                  ></div>
                </div>
                <p className="bp-num m-0 text-xs text-bp-faint">
                  {salaryProgress.daysRemaining} kun qoldi
                </p>
              </div>

              {/* O'zimning maosh to'lovlarim tarixi */}
              <SalaryHistory mine />
            </div>
          </Card>
        )}
      </div>

      {user && (
        <EditProfileModal
          open={open}
          onClose={() => setOpen(false)}
          user={user}
          refetch={refetch}
        />
      )}

      <AvatarSelectorModal
        open={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        currentAvatarId={user?.avatar_id}
        onSelect={async (avatarId) => {
          try {
            await updateAvatar.mutateAsync(avatarId);
            message.success("Avatar muvaffaqiyatli o'zgartirildi!");
            setAvatarModalOpen(false);
          } catch {
            message.error("Xatolik yuz berdi!");
          }
        }}
        loading={updateAvatar.isPending}
      />
    </div>
  );
};

export default memo(Overview);
