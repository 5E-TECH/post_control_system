import { memo, useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import { useTranslation } from "react-i18next";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { buildAdminPath } from "../../../../shared/const";
import {
  User,
  Phone,
  Lock,
  Home,
  Building2,
  ArrowRight,
  Loader2,
  Store,
  Eye,
  EyeOff,
  ChevronDown,
  Truck,
} from "../../../../shared/ui/icons";
import { Button, TONE_SOFT, cx } from "../../../../shared/ui/bp";

/**
 * «Okean» forma ko'rinishi (dizayn «CreateMarket», «…Tab», «…Mob»): yorliq maydon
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
/** Ochiladigan ro'yxat paneli va varianti (tanlangani — brandSoft). */
const PANEL =
  "absolute z-20 mt-1.5 flex w-full flex-col gap-0.5 rounded-bp-in border border-bp-line bg-bp-card p-1.5 shadow-bp-pop";
const OPT =
  "flex min-h-9 cursor-pointer items-center rounded-bp-seg px-3 text-sm transition-colors max-md:min-h-11";
const OPT_ON = "bg-bp-brand-soft font-semibold text-bp-brand-ink";
const OPT_OFF = "font-medium text-bp-text hover:bg-bp-sub";

const CreateMarket = () => {
  const { t } = useTranslation("users");
  const { createUser } = useUser("market");
  const navigate = useNavigate();
  const { handleApiError, handleSuccess } = useApiNotification();

  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [deliveryDropdownOpen, setDeliveryDropdownOpen] = useState(false);
  const deliveryDropdownRef = useRef<HTMLDivElement>(null);
  const [formData, setFormData] = useState({
    name: "",
    phone_number: "+998 ",
    password: "",
    tariff_home: "",
    tariff_center: "",
    default_tariff: "center",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const deliveryOptions = [
    { value: "center", label: "Markazgacha" },
    { value: "address", label: "Manzilgacha" },
  ];

  const selectedDelivery = deliveryOptions.find(
    (d) => d.value === formData.default_tariff
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        deliveryDropdownRef.current &&
        !deliveryDropdownRef.current.contains(event.target as Node)
      ) {
        setDeliveryDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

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

  const handleTariffChange = (field: string, value: string) => {
    const onlyNums = value.replace(/\D/g, "");
    const formatted = onlyNums.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    setFormData((prev) => ({ ...prev, [field]: formatted }));
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) {
      newErrors.name = t("enterName");
    }

    if (!/^\+998 \d{2} \d{3} \d{2} \d{2}$/.test(formData.phone_number)) {
      newErrors.phone_number = t("phoneNumberPattern");
    }

    if (!formData.password) {
      newErrors.password = t("enterPassword");
    }

    if (!formData.tariff_home) {
      newErrors.tariff_home = t("enterHomeTariff");
    }

    if (!formData.tariff_center) {
      newErrors.tariff_center = t("enterCenterTariff");
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!validate()) return;

    setIsLoading(true);

    const newMarket = {
      name: formData.name,
      phone_number: formData.phone_number.split(" ").join(""),
      password: formData.password,
      tariff_home: Number(formData.tariff_home.replace(/,/g, "")),
      tariff_center: Number(formData.tariff_center.replace(/,/g, "")),
      default_tariff: formData.default_tariff,
    };

    createUser.mutate(newMarket, {
      onSuccess: () => {
        handleSuccess("Market muvaffaqiyatli yaratildi");
        navigate(buildAdminPath("all-users"));
      },
      onError: (err: any) => {
        handleApiError(err, "Foydalanuvchi yaratishda xatolik yuz berdi");
        setIsLoading(false);
      },
    });
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-4 flex items-center gap-3">
        <div className={cx("flex size-11 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.emerald)}>
          <Store className="size-5" />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="m-0 text-base font-bold tracking-[-0.01em] text-bp-text">
            {t("marketTitle")}
          </h2>
          <p className="m-0 text-[13px] text-bp-muted">
            {t("marketDescription")}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Name */}
        <div>
          <label className={LABEL}>
            Market nomi <span className="text-bp-danger">*</span>
          </label>
          <div className="relative">
            <User className={ICON} />
            <input
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, name: e.target.value }))
              }
              className={cx(INPUT, "pr-3.5", errors.name ? BAD : OK)}
              placeholder={t("enterName")}
            />
          </div>
          {errors.name && (
            <p className={ERR}>{errors.name}</p>
          )}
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
              className={cx(INPUT, "pr-3.5", errors.phone_number ? BAD : OK)}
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
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, password: e.target.value }))
              }
              className={cx(INPUT, "pr-10 max-md:pr-12", errors.password ? BAD : OK)}
              placeholder={t("enterPassword")}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className={EYE}
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className={ERR}>{errors.password}</p>
          )}
        </div>

        {/* Tariffs */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-3">
          {/* Home Tariff */}
          <div>
            <label className={LABEL}>
              Uyga <span className="text-bp-danger">*</span>
            </label>
            <div className="relative">
              <Home className={ICON} />
              <input
                type="text"
                value={formData.tariff_home}
                onChange={(e) =>
                  handleTariffChange("tariff_home", e.target.value)
                }
                className={cx(INPUT, "pr-3.5", errors.tariff_home ? BAD : OK, MONEY)}
                placeholder={t("enterHomeTariff")}
              />
            </div>
            {errors.tariff_home && (
              <p className={ERR}>{errors.tariff_home}</p>
            )}
          </div>

          {/* Center Tariff */}
          <div>
            <label className={LABEL}>
              Markazga <span className="text-bp-danger">*</span>
            </label>
            <div className="relative">
              <Building2 className={ICON} />
              <input
                type="text"
                value={formData.tariff_center}
                onChange={(e) =>
                  handleTariffChange("tariff_center", e.target.value)
                }
                className={cx(INPUT, "pr-3.5", errors.tariff_center ? BAD : OK, MONEY)}
                placeholder={t("enterCenterTariff")}
              />
            </div>
            {errors.tariff_center && (
              <p className={ERR}>
                {errors.tariff_center}
              </p>
            )}
          </div>
        </div>

        {/* Default Delivery */}
        <div>
          <label className={LABEL}>
            Yetkazib berish turi
          </label>
          <div className="relative" ref={deliveryDropdownRef}>
            <Truck className={cx(ICON, "z-10")} />
            <button
              type="button"
              onClick={() => setDeliveryDropdownOpen(!deliveryDropdownOpen)}
              className={cx(INPUT, "flex cursor-pointer items-center justify-between gap-2.5 pr-3.5 text-left", deliveryDropdownOpen ? "border-bp-focus shadow-bp-ring" : OK)}
            >
              <span className="min-w-0 truncate text-bp-text">
                {selectedDelivery?.label}
              </span>
              <ChevronDown
                className={`size-4 shrink-0 text-bp-faint transition-transform ${deliveryDropdownOpen ? "rotate-180" : ""}`}
              />
            </button>
            {deliveryDropdownOpen && (
              <div className={PANEL}>
                {deliveryOptions.map((option) => (
                  <div
                    key={option.value}
                    onClick={() => {
                      setFormData((prev) => ({
                        ...prev,
                        default_tariff: option.value,
                      }));
                      setDeliveryDropdownOpen(false);
                    }}
                    className={cx(OPT, formData.default_tariff === option.value ? OPT_ON : OPT_OFF)}
                  >
                    {option.label}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Submit Button */}
        <Button
          type="submit"
          variant="primary"
          disabled={isLoading || createUser.isPending}
          className="mt-1 w-full max-md:h-12 max-md:text-[15px]"
        >
          {isLoading || createUser.isPending ? (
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

export default memo(CreateMarket);
