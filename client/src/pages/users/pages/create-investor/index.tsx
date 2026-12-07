import { memo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useInvestorAdmin } from "../../../../shared/api/hooks/useInvestorAdmin";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { buildAdminPath } from "../../../../shared/const";
import {
  User,
  Phone,
  Lock,
  DollarSign,
  Percent,
  Calendar,
  ArrowRight,
  Loader2,
  TrendingUp,
  Eye,
  EyeOff,
} from "../../../../shared/ui/icons";
import { Button, TONE_SOFT, cx } from "../../../../shared/ui/bp";
import { DatePicker } from "antd";
import type { Dayjs } from "dayjs";

/**
 * «Okean» forma ko'rinishi (dizayn «CreateInvestor», «…Tab», «…Mob»): yorliq maydon
 * ustida 13/600, majburiy «*» qizil; maydon 40 px (telefonda 48 px / 16 px
 * shrift); xato maydon ostida, chegara qizil. Pul qiymati o'ngga tekis.
 */
const LABEL = "mb-1.5 block text-[13px] font-semibold text-bp-text";
const ICON =
  "pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint";
const INPUT =
  "h-10 w-full rounded-bp-ctl border bg-bp-card pl-10 text-sm text-bp-text outline-none transition placeholder:text-bp-faint max-md:h-12 max-md:text-base";
const OK =
  "border-bp-line hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring";
const BAD = "border-bp-danger shadow-bp-ring-bad";
const MONEY = "bp-num text-right";
const EYE =
  "bp-focus absolute right-1 top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-bp-seg text-bp-faint transition-colors hover:text-bp-text max-md:size-10";
const ERR = "mb-0 mt-1.5 text-xs font-medium text-bp-danger";
const HINT = "mb-0 mt-1.5 text-xs text-bp-faint";

const CreateInvestor = () => {
  const { t } = useTranslation("users");
  const { createInvestor, recordCapital, setOwnership } = useInvestorAdmin();
  const navigate = useNavigate();
  const { handleApiError, handleSuccess } = useApiNotification();

  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    phone_number: "+998 ",
    password: "",
    capital: "",
    ownership: "",
  });
  const [startDate, setStartDate] = useState<Dayjs | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handlePhoneChange = (value: string) => {
    let input = value;
    if (!input.startsWith("+998 ")) input = "+998 ";
    let val = input.replace(/\D/g, "").slice(3);
    if (val.length > 9) val = val.slice(0, 9);
    let formatted = "+998 ";
    if (val.length > 0) {
      formatted += val
        .replace(/(\d{2})(\d{0,3})(\d{0,2})(\d{0,2}).*/, (_, a, b, c, d) =>
          [a, b, c, d].filter(Boolean).join(" ")
        )
        .trim();
    }
    setFormData((prev) => ({ ...prev, phone_number: formatted }));
  };

  const handleCapitalChange = (value: string) => {
    const onlyNums = value.replace(/\D/g, "");
    const formatted = onlyNums.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    setFormData((prev) => ({ ...prev, capital: formatted }));
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = t("enterName");
    if (!/^\+998 \d{2} \d{3} \d{2} \d{2}$/.test(formData.phone_number)) {
      newErrors.phone_number = t("phoneNumberPattern");
    }
    if (!formData.password) newErrors.password = t("enterPassword");
    if (formData.ownership) {
      const pct = Number(formData.ownership);
      if (Number.isNaN(pct) || pct < 0 || pct > 100) {
        newErrors.ownership = t("ownershipRange", "Ulush 0..100 oralig'ida");
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsLoading(true);

    // Backdating: kapital/ulush sanasi (bo'sh bo'lsa — hozir). Ulush effective_from
    // shu sanaga qo'yilgani uchun tizim o'sha kundan foydani AVTOMATIK hisoblaydi.
    const occurredMs = startDate ? startDate.valueOf() : undefined;
    const capitalNum = formData.capital
      ? Number(formData.capital.replace(/,/g, ""))
      : 0;
    const ownershipPct = formData.ownership ? Number(formData.ownership) : null;

    try {
      const res: any = await createInvestor.mutateAsync({
        name: formData.name,
        phone_number: formData.phone_number.split(" ").join(""),
        password: formData.password,
      });
      const investorId = res?.data?.data?.id;

      if (investorId && capitalNum > 0) {
        await recordCapital.mutateAsync({
          id: investorId,
          body: { amount: capitalNum, contributed_at: occurredMs },
        });
      }
      if (investorId && ownershipPct != null) {
        await setOwnership.mutateAsync({
          id: investorId,
          body: {
            ownership_bps: Math.round(ownershipPct * 100),
            effective_from: occurredMs,
          },
        });
      }

      handleSuccess(t("investorCreated", "Investor muvaffaqiyatli yaratildi"));
      navigate(buildAdminPath("all-users"));
    } catch (err: any) {
      handleApiError(err, t("createError", "Yaratishda xatolik yuz berdi"));
      setIsLoading(false);
    }
  };

  const inputCls = (bad?: string) =>
    cx(INPUT, "pr-3.5", bad ? BAD : OK);

  return (
    <div>
      {/* Header */}
      <div className="mb-4 flex items-center gap-3">
        <div className={cx("flex size-11 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.rose)}>
          <TrendingUp className="size-5" />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="m-0 text-base font-bold tracking-[-0.01em] text-bp-text">
            {t("investorTitle", "Investor yaratish")}
          </h2>
          <p className="m-0 text-[13px] text-bp-muted">
            {t("investorDescription", "Investor va uning boshlang'ich investitsiyasini kiriting")}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Name */}
        <div>
          <label className={LABEL}>
            Ism <span className="text-bp-danger">*</span>
          </label>
          <div className="relative">
            <User className={ICON} />
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
              className={inputCls(errors.name)}
              placeholder={t("enterName")}
            />
          </div>
          {errors.name && <p className={ERR}>{errors.name}</p>}
        </div>

        {/* Phone */}
        <div>
          <label className={LABEL}>
            Telefon raqam <span className="text-bp-danger">*</span>
          </label>
          <div className="relative">
            <Phone className={ICON} />
            <input
              type="text"
              value={formData.phone_number}
              onChange={(e) => handlePhoneChange(e.target.value)}
              className={inputCls(errors.phone_number)}
              placeholder={t("enterPhoneNumber")}
            />
          </div>
          {errors.phone_number && (
            <p className={ERR}>{errors.phone_number}</p>
          )}
        </div>

        {/* Password */}
        <div>
          <label className={LABEL}>
            Parol <span className="text-bp-danger">*</span>
          </label>
          <div className="relative">
            <Lock className={ICON} />
            <input
              type={showPassword ? "text" : "password"}
              value={formData.password}
              onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
              className={cx(inputCls(errors.password), "pr-10! max-md:pr-12!")}
              placeholder={t("enterPassword")}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className={EYE}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {errors.password && (
            <p className={ERR}>{errors.password}</p>
          )}
        </div>

        {/* Boshlang'ich kapital */}
        <div>
          <label className={LABEL}>
            {t("initialCapital", "Boshlang'ich kapital (so'm)")}
          </label>
          <div className="relative">
            <DollarSign className={ICON} />
            <input
              type="text"
              value={formData.capital}
              onChange={(e) => handleCapitalChange(e.target.value)}
              className={cx(inputCls(), MONEY)}
              placeholder="100,000,000"
            />
          </div>
        </div>

        {/* Ulush % */}
        <div>
          <label className={LABEL}>
            {t("ownershipPct", "Ulush (%)")}
          </label>
          <div className="relative">
            <Percent className={ICON} />
            <input
              type="number"
              step="0.01"
              min={0}
              max={100}
              value={formData.ownership}
              onChange={(e) => setFormData((p) => ({ ...p, ownership: e.target.value }))}
              className={inputCls(errors.ownership)}
              placeholder="5"
            />
          </div>
          {errors.ownership && (
            <p className={ERR}>{errors.ownership}</p>
          )}
        </div>

        {/* Boshlanish sanasi (backdating) */}
        <div>
          <label className={LABEL}>
            {t("startDate", "Boshlanish sanasi")}
          </label>
          <div className="relative">
            <Calendar className={cx(ICON, "z-10")} />
            <DatePicker
              value={startDate}
              onChange={(d) => setStartDate(d)}
              format="DD-MM-YYYY"
              placeholder={t("selectDate", "Sanani tanlang")}
              className="h-12 w-full rounded-bp-ctl! pl-10! md:h-10 max-md:[&_.ant-picker-input>input]:text-base!"
            />
          </div>
          <p className={HINT}>
            {t("startDateHint", "O'tmish sanani kiriting — tizim o'sha kundan foydani avtomatik hisoblaydi")}
          </p>
        </div>

        {/* Submit */}
        <Button
          type="submit"
          variant="primary"
          disabled={isLoading || createInvestor.isPending}
          className="mt-1 w-full max-md:h-12 max-md:text-[15px]"
        >
          {isLoading || createInvestor.isPending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Yaratilmoqda...
            </>
          ) : (
            <>
              {t("create")}
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </Button>
      </form>
    </div>
  );
};

export default memo(CreateInvestor);
