import { memo, useState, useRef, useEffect } from "react";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import { useNavigate } from "react-router-dom";
import { useRegion } from "../../../../shared/api/hooks/useRegion/useRegion";
import { useTranslation } from "react-i18next";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { buildAdminPath } from "../../../../shared/const";
import {
  User,
  Phone,
  Lock,
  MapPin,
  Home,
  Building2,
  ArrowRight,
  Loader2,
  Truck,
  Eye,
  EyeOff,
  ChevronDown,
} from "../../../../shared/ui/icons";
import { Button, TONE_SOFT, cx } from "../../../../shared/ui/bp";

/**
 * «Okean» forma ko'rinishi (dizayn «CreateCourier», «…Tab», «…Mob»): yorliq maydon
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
/** Super kuryer: har viloyat uchun kichik tarif maydoni (36 px, telefonda 44 px / 16 px). */
const SUB_ICON =
  "pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-bp-faint";
const SUB_INPUT =
  "h-9 w-full rounded-bp-seg border border-bp-line bg-bp-card pl-8 pr-2.5 text-xs text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-11 max-md:text-base";

const CreateCourier = () => {
  const { t } = useTranslation("users");
  const { createUser } = useUser("courier");
  const navigate = useNavigate();
  const { handleApiError, handleSuccess } = useApiNotification();

  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [regionDropdownOpen, setRegionDropdownOpen] = useState(false);
  const regionDropdownRef = useRef<HTMLDivElement>(null);
  const [formData, setFormData] = useState({
    region_id: "",
    name: "",
    phone_number: "+998 ",
    password: "",
    tariff_home: "",
    tariff_center: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Super kuryer rejimi (bir nechta viloyatga xizmat qiladi)
  const [isSuper, setIsSuper] = useState(false);
  const [servesAll, setServesAll] = useState(false);
  const [selectedRegionIds, setSelectedRegionIds] = useState<string[]>([]);
  // Har bir viloyat uchun alohida tarif (ixtiyoriy). Bo'sh bo'lsa umumiy
  // (flat) tarif ishlatiladi (backend fallback).
  const [regionTariffs, setRegionTariffs] = useState<
    Record<string, { home: string; center: string }>
  >({});

  const { getRegions } = useRegion();
  const { data } = getRegions();
  const regions =
    data?.data?.map((item: any) => ({
      value: item.id,
      label: item.name,
    })) || [];

  const selectedRegion = regions.find(
    (r: any) => r.value === formData.region_id,
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        regionDropdownRef.current &&
        !regionDropdownRef.current.contains(event.target as Node)
      ) {
        setRegionDropdownOpen(false);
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
          [a, b, c, d].filter(Boolean).join(" "),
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

  const toggleRegion = (regionId: string) => {
    setSelectedRegionIds((prev) =>
      prev.includes(regionId)
        ? prev.filter((r) => r !== regionId)
        : [...prev, regionId],
    );
  };

  const handleRegionTariff = (
    regionId: string,
    field: "home" | "center",
    value: string,
  ) => {
    const onlyNums = value.replace(/\D/g, "");
    const formatted = onlyNums.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    setRegionTariffs((prev) => ({
      ...prev,
      [regionId]: {
        ...(prev[regionId] ?? { home: "", center: "" }),
        [field]: formatted,
      },
    }));
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};

    if (isSuper) {
      if (!servesAll && selectedRegionIds.length === 0) {
        newErrors.region_id =
          "Kamida bitta viloyat tanlang yoki 'Barcha viloyatlar'ni yoqing";
      }
    } else if (!formData.region_id) {
      newErrors.region_id = t("selectLocation");
    }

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

    const newCourier: Record<string, unknown> = {
      name: formData.name,
      phone_number: formData.phone_number.split(" ").join(""),
      password: formData.password,
      tariff_home: Number(formData.tariff_home.replace(/,/g, "")),
      tariff_center: Number(formData.tariff_center.replace(/,/g, "")),
    };

    if (isSuper) {
      newCourier.is_super_courier = true;
      newCourier.serves_all_regions = servesAll;
      // Har viloyat uchun ixtiyoriy tarif. Bo'sh qoldirilsa backend umumiy
      // (flat) tarifga fallback qiladi. "Barcha viloyatlar"da region ro'yxati
      // bo'lmagani uchun faqat flat tarif ishlatiladi.
      newCourier.regions = servesAll
        ? []
        : selectedRegionIds.map((region_id) => {
            const tr = regionTariffs[region_id];
            const home = tr?.home
              ? Number(tr.home.replace(/,/g, ""))
              : undefined;
            const center = tr?.center
              ? Number(tr.center.replace(/,/g, ""))
              : undefined;
            return {
              region_id,
              ...(home ? { tariff_home: home } : {}),
              ...(center ? { tariff_center: center } : {}),
            };
          });
    } else {
      newCourier.region_id = formData.region_id;
    }

    createUser.mutate(newCourier, {
      onSuccess: () => {
        handleSuccess("Kuryer muvaffaqiyatli yaratildi");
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
        <div className={cx("flex size-11 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.amber)}>
          <Truck className="size-5" />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="m-0 text-base font-bold tracking-[-0.01em] text-bp-text">
            {t("courierTitle")}
          </h2>
          <p className="m-0 text-[13px] text-bp-muted">
            {t("courierDescription")}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Super kuryer rejimi */}
        <div className="flex flex-col gap-3 rounded-bp-in border border-amber-200 bg-amber-50 px-3.5 py-3 dark:border-amber-500/35 dark:bg-amber-500/[0.08]">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-semibold text-bp-text">
                Super kuryer
              </span>
              <p className="m-0 text-xs text-bp-muted">
                Bir nechta viloyatga xizmat qiladi
              </p>
            </div>
            <input
              type="checkbox"
              checked={isSuper}
              onChange={(e) => setIsSuper(e.target.checked)}
              className="size-5 shrink-0 cursor-pointer accent-amber-500"
            />
          </label>

          {isSuper && (
            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-amber-200 pt-2.5 dark:border-amber-500/35">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-semibold text-bp-text">
                  Barcha viloyatlar
                </span>
                <p className="m-0 text-xs text-bp-muted">
                  Istalgan viloyat pochtasini ola oladi
                </p>
              </div>
              <input
                type="checkbox"
                checked={servesAll}
                onChange={(e) => setServesAll(e.target.checked)}
                className="size-5 shrink-0 cursor-pointer accent-amber-500"
              />
            </label>
          )}
        </div>

        {/* Region — oddiy kuryer uchun bitta viloyat */}
        {!isSuper && (
          <div>
            <label className={LABEL}>
              Viloyat <span className="text-bp-danger">*</span>
            </label>
            <div className="relative" ref={regionDropdownRef}>
              <MapPin className={cx(ICON, "z-10")} />
              <button
                type="button"
                onClick={() => setRegionDropdownOpen(!regionDropdownOpen)}
                className={cx(INPUT, "flex cursor-pointer items-center justify-between gap-2.5 pr-3.5 text-left", errors.region_id ? BAD : regionDropdownOpen ? "border-bp-focus shadow-bp-ring" : OK)}
              >
                <span
                  className={cx("min-w-0 truncate", selectedRegion ? "text-bp-text" : "text-bp-faint")}
                >
                  {selectedRegion?.label || t("selectLocation")}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-bp-faint transition-transform ${regionDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>
              {regionDropdownOpen && (
                <div className={cx(PANEL, "max-h-48 overflow-y-auto")}>
                  {regions.map((region: any) => (
                    <div
                      key={region.value}
                      onClick={() => {
                        setFormData((prev) => ({
                          ...prev,
                          region_id: region.value,
                        }));
                        setRegionDropdownOpen(false);
                      }}
                      className={cx(OPT, formData.region_id === region.value ? OPT_ON : OPT_OFF)}
                    >
                      {region.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {errors.region_id && (
              <p className={ERR}>{errors.region_id}</p>
            )}
          </div>
        )}

        {/* Multi-region — super kuryer uchun (Barcha viloyatlar yoqilmaganda) */}
        {isSuper && !servesAll && (
          <div>
            <label className={LABEL}>
              Viloyatlar <span className="text-bp-danger">*</span>
              <span className="ml-1 font-normal text-bp-faint">
                ({selectedRegionIds.length} tanlandi)
              </span>
            </label>
            <p className="mb-1.5 mt-0 text-xs text-bp-faint">
              Har viloyat uchun alohida tarif (ixtiyoriy). Bo'sh qoldirilsa
              umumiy tarif ishlatiladi.
            </p>
            <div className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-bp-in border border-bp-line p-1">
              {regions.map((region: any) => {
                const checked = selectedRegionIds.includes(region.value);
                const tr = regionTariffs[region.value] || {
                  home: "",
                  center: "",
                };
                return (
                  <div
                    key={region.value}
                    className={`rounded-bp-seg transition-colors ${checked ? "bg-amber-100 dark:bg-amber-500/15" : ""}`}
                  >
                    <label
                      className={`flex cursor-pointer items-center gap-2.5 rounded-bp-seg px-3 py-2 transition-colors max-md:min-h-11 ${checked ? "" : "hover:bg-bp-sub"}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRegion(region.value)}
                        className="size-4 shrink-0 cursor-pointer accent-amber-500"
                      />
                      <span className="text-sm text-bp-text">
                        {region.label}
                      </span>
                    </label>
                    {checked && (
                      <div className="grid grid-cols-2 gap-2 px-3 pb-2.5 pt-0.5">
                        <div className="relative">
                          <Home className={SUB_ICON} />
                          <input
                            type="text"
                            value={tr.home}
                            onChange={(e) =>
                              handleRegionTariff(
                                region.value,
                                "home",
                                e.target.value,
                              )
                            }
                            placeholder={`Uyga: ${formData.tariff_home || "umumiy"}`}
                            className={cx(SUB_INPUT, MONEY)}
                          />
                        </div>
                        <div className="relative">
                          <Building2 className={SUB_ICON} />
                          <input
                            type="text"
                            value={tr.center}
                            onChange={(e) =>
                              handleRegionTariff(
                                region.value,
                                "center",
                                e.target.value,
                              )
                            }
                            placeholder={`Markazga: ${formData.tariff_center || "umumiy"}`}
                            className={cx(SUB_INPUT, MONEY)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {errors.region_id && (
              <p className={ERR}>{errors.region_id}</p>
            )}
          </div>
        )}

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

export default memo(CreateCourier);
