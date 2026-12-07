import { memo, useState, useMemo } from "react";
import { Modal, Form, Input, Button, InputNumber, Switch, Select, DatePicker } from "antd";
import dayjs from "dayjs";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { AvatarDisplay } from "../../../../shared/components/AvatarSelector";
import { setEditing } from "../../../../shared/lib/features/profile/profileEditSlice";
import { useParams } from "react-router-dom";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import {
  Check,
  Copy,
  User,
  Phone,
  MapPin,
  Shield,
  Briefcase,
  Home,
  Edit3,
  Key,
  ToggleLeft,
  Wallet,
  Lock,
  Truck,
  Bot,
  Receipt,
  RefreshCw,
  Save,
  DollarSign,
} from "../../../../shared/ui/icons";
import { Button as BpButton, TONE_SOFT, cx } from "../../../../shared/ui/bp";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { setUserData } from "../../../../shared/lib/features/login/authSlice";
import CourierRegionBreakdown from "./CourierRegionBreakdown";
import InvestorEquityPanel from "./InvestorEquityPanel";
import MarketTelegramPanel from "./MarketTelegramPanel";
import { AiBalanceContent } from "../../../users/components/users/ai-balance-modal";

/*
 * «Okean» bo'laklari (faqat klasslar).
 * Ma'lumot kartalari: telefonda (< 768) bitta ro'yxat kartasining qatorlari,
 * planshetda 2 ustun (toq bo'lsa oxirgisi to'liq enli), kompyuterda 3 ustun.
 * Sozlama kartalari planshetda to'liq enli.
 */
const CARD = "rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card";
const INFO_LIST =
  "rounded-bp-card border border-bp-border bg-bp-card px-4 shadow-bp-card max-md:divide-y max-md:divide-bp-border md:contents";
const INFO_ITEM =
  "min-w-0 py-3 md:rounded-bp-card md:border md:border-bp-border md:bg-bp-card md:px-5 md:py-[18px] md:shadow-bp-card md:max-lg:odd:last:col-span-2";
const INFO_ROW = "flex min-w-0 items-center gap-3 md:gap-3.5";
const INFO_TILE =
  "flex size-[38px] shrink-0 items-center justify-center rounded-bp-seg md:size-12 md:rounded-[10px]";
const INFO_ICON = "size-5 md:size-[22px]";
const INFO_TEXT = "flex min-w-0 flex-col gap-0.5 md:gap-[3px]";
const INFO_VALUE = "m-0 truncate text-[15px] font-semibold text-bp-text md:text-base";
const LABEL = "m-0 text-xs font-semibold uppercase tracking-[0.04em] text-bp-muted";
const SET_CARD = cx(CARD, "flex flex-col gap-3 p-4 md:col-span-2 md:px-5 md:py-[18px] lg:col-span-1");
const SET_TILE = "flex size-12 shrink-0 items-center justify-center rounded-[10px]";
const SET_TEXT = "m-0 text-sm text-bp-muted";
const FORM_LABEL = "text-[13px] font-semibold text-bp-text";
const FIELD_ICON = "size-4 text-bp-faint";
/* antd oynasi: sarlavha va tugmalar chiziq bilan ajraladi; telefonda tugmalar 2 ustun, 48 px. */
const DLG =
  "[&_.ant-modal-header]:mb-0! [&_.ant-modal-header]:border-b! [&_.ant-modal-header]:border-bp-border! [&_.ant-modal-header]:pb-4! [&_.ant-modal-body]:pt-4! [&_.ant-modal-footer]:mt-5! [&_.ant-modal-footer]:border-t! [&_.ant-modal-footer]:border-bp-border! [&_.ant-modal-footer]:pt-4! [&_.ant-modal-footer_.ant-btn]:h-10! [&_.ant-modal-footer_.ant-btn]:px-4! [&_.ant-modal-footer_.ant-btn]:font-semibold! max-md:[&_.ant-modal-footer]:grid! max-md:[&_.ant-modal-footer]:grid-cols-2 max-md:[&_.ant-modal-footer]:gap-2.5 max-md:[&_.ant-modal-footer_.ant-btn]:ms-0! max-md:[&_.ant-modal-footer_.ant-btn]:h-12! max-md:[&_.ant-modal-footer_.ant-btn]:w-full!";
const DLG_TITLE = "flex items-center gap-3 pr-8";
const DLG_TILE = "flex size-[38px] shrink-0 items-center justify-center rounded-[10px]";

const UserProfile = () => {
  const { id } = useParams();
  const dispatch = useDispatch();
  const currentUserRole = useSelector((state: RootState) => state.roleSlice.role);
  const cachedMarketData = useSelector(
    (state: RootState) => state.authSlice.marketData,
  );
  const { getUserById, updateUser, regenerateMarketToken } = useUser();
  const { data, isLoading, refetch } = getUserById(id);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [regenOpen, setRegenOpen] = useState(false);

  const [form] = Form.useForm();

  // Local state to control formatted phone input display
  const [phoneDisplay, setPhoneDisplay] = useState<string>("+998 ");

  // Default operator telefon — sahifada inline tahrirlash uchun
  const [defaultOperatorPhoneEditing, setDefaultOperatorPhoneEditing] =
    useState(false);
  const [defaultOperatorPhoneValue, setDefaultOperatorPhoneValue] =
    useState("");

  // Qo'shimcha xarajat — avtomatik tasdiq chegarasi (inline tahrirlash)
  const [autoApproveUnderEditing, setAutoApproveUnderEditing] = useState(false);
  const [autoApproveUnderValue, setAutoApproveUnderValue] = useState<number>(0);

  // Maosh progress hisoblash
  const salaryProgress = useMemo(() => {
    if (!data?.data?.salary) return null;

    const salary = data.data.salary;
    const today = new Date();
    const currentDay = today.getDate();
    const paymentDay = salary.payment_day || 30;

    const daysInMonth = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0
    ).getDate();

    let progress: number;
    let daysRemaining: number;

    if (currentDay <= paymentDay) {
      progress = (currentDay / paymentDay) * 100;
      daysRemaining = paymentDay - currentDay;
    } else {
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
    return (
      <div className="w-full px-4 pb-6 pt-[18px] sm:px-7 sm:pb-8 sm:pt-6">
        <div aria-busy="true" className="mx-auto flex max-w-screen-2xl animate-pulse flex-col gap-3 md:gap-4">
          <div className={cx(CARD, "overflow-hidden")}>
            <div className="h-[92px] bg-bp-sub md:h-[136px]" />
            <div className="-mt-12 flex flex-col gap-3.5 px-4 pb-4 md:-mt-16 md:flex-row md:flex-wrap md:items-end md:gap-[22px] md:px-7 md:pb-6">
              <div className="size-28 shrink-0 rounded-full border-4 border-bp-card bg-bp-sub md:size-36" />
              <div className="flex flex-1 flex-col gap-3 md:pb-1.5">
                <div className="h-[22px] w-[200px] rounded-bp-seg bg-bp-skel md:h-[26px] md:w-60" />
                <div className="flex gap-2">
                  <div className="h-[26px] w-24 rounded-bp-pill bg-bp-sub" />
                  <div className="h-[26px] w-14 rounded-bp-pill bg-bp-sub" />
                </div>
              </div>
              <div className="h-12 rounded-bp-ctl bg-bp-sub md:mb-1.5 md:h-10 md:w-[132px]" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
            <div className={INFO_LIST}>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className={INFO_ITEM}>
                  <div className={INFO_ROW}>
                    <div className={cx(INFO_TILE, "bg-bp-sub")} />
                    <div className="flex flex-1 flex-col gap-2">
                      <div className="h-2.5 w-[72px] rounded-full bg-bp-skel" />
                      <div className="h-3.5 w-[136px] max-w-full rounded-full bg-bp-skel" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const user = data?.data;

  // helper: remove all non-digits and keep leading + if present
  const normalizePhone = (phone?: string | null) => {
    if (!phone) return "";
    // remove non-digits
    const digits = phone.replace(/\D/g, "");
    // If already contains country code 998 at start, ensure prefix +998
    if (digits.startsWith("998")) {
      return `+${digits.slice(0, 3)}${digits.slice(3) ? digits.slice(3) : ""}`; // +998...
    }
    // If user input like 90..., assume it's local mobile number (9 digits)
    if (digits.length === 9) {
      return `+998${digits}`;
    }
    // Fallback: if shorter/longer, try to return with + and digits
    return `+${digits}`;
  };

  // helper: format display as "+998 XX XXX XX XX"
  const formatPhoneForDisplay = (raw?: string | null) => {
    // Get only digits
    let digits = (raw || "").replace(/\D/g, "");

    // If digits start with 998, strip it for grouping
    if (digits.startsWith("998")) {
      digits = digits.slice(3);
    }

    // If user pasted full like +998990000000, above removed 998 -> left 990000000 (9 digits)
    // Ensure we only take up to 9 digits for formatting
    digits = digits.slice(0, 9);

    const parts: string[] = [];
    if (digits.length >= 2) {
      parts.push(digits.slice(0, 2)); // XX
    } else if (digits.length > 0) {
      parts.push(digits);
    }

    if (digits.length > 2) {
      const rest = digits.slice(2); // remaining 7
      // next 3
      if (rest.length >= 3) {
        parts.push(rest.slice(0, 3)); // XXX
        if (rest.length > 3) {
          const rest2 = rest.slice(3);
          if (rest2.length >= 2) {
            parts.push(rest2.slice(0, 2)); // XX
            if (rest2.length > 2) {
              parts.push(rest2.slice(2, 4)); // XX (maybe 0-2 digits)
            }
          } else {
            parts.push(rest2);
          }
        }
      } else {
        parts.push(rest);
      }
    }

    // Join into "+998 " + groups separated by space
    const grouped = parts.join(" ");
    return grouped ? `+998 ${grouped}` : "+998 ";
  };

  // When opening modal, prefill phone formatted and keep in local state
  const handleOpenModal = () => {
    form.setFieldsValue({
      name: user.name,
      phone_number: formatPhoneForDisplay(user.phone_number || "+998"),
      password: "",
      ...(user.role === "market" || user.role === "courier"
        ? {
            tariff_center: Number(user.tariff_center) || 0,
            tariff_home: Number(user.tariff_home) || 0,
          }
        : {}),
      ...(user.role === "market"
        ? {
            default_tariff: user.default_tariff || "center",
          }
        : {}),
      ...(currentUserRole === "superadmin" && (user.role === "admin" || user.role === "registrator")
        ? { role: user.role }
        : {}),
      ...(currentUserRole === "superadmin" && ["admin", "registrator", "logist"].includes(user.role)
        ? {
            salary: user.salary?.salary_amount || 0,
            payment_day: user.salary?.payment_day || undefined,
            have_to_pay: user.salary?.have_to_pay || 0,
          }
        : {}),
    });

    // set phoneDisplay state too
    setPhoneDisplay(formatPhoneForDisplay(user.phone_number || "+998"));

    setOpen(true);
    dispatch(
      setEditing({
        phone_number: user?.phone_number,
      })
    );
  };

  // Input change handler to keep formatted appearance while storing formatted value in form
  const handlePhoneInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Normalize input as user types: allow deleting/backspace; format accordingly
    const formatted = formatPhoneForDisplay(raw);
    setPhoneDisplay(formatted);
    // Update form field to keep consistency
    form.setFieldsValue({ phone_number: formatted });
  };

  const handleUpdate = (values: any) => {
    const payload: any = { ...values };

    // Normalize phone for backend: +998990000000
    if (payload.phone_number) {
      const normalized = normalizePhone(payload.phone_number);
      // If normalized is just "+", treat as empty
      if (normalized === "+") {
        delete payload.phone_number;
      } else {
        payload.phone_number = normalized;
      }
    }

    // Normalize user.phone_number for comparison
    const userPhoneNormalized = normalizePhone(user?.phone_number);

    // Compare normalized values to avoid unnecessary update
    if (payload.name === user.name) delete payload.name;
    if (payload.phone_number === userPhoneNormalized)
      delete payload.phone_number;
    if (!payload.password) delete payload.password;
    if (payload.default_tariff === user.default_tariff)
      delete payload.default_tariff;

    // Rol o'zgarganmi tekshirish
    if (payload.role === user.role) delete payload.role;

    // Salary fieldlarni tekshirish
    if (payload.salary === (user?.salary?.salary_amount || 0)) delete payload.salary;
    if (payload.payment_day === (user?.salary?.payment_day || undefined)) delete payload.payment_day;
    if (payload.have_to_pay === (user?.salary?.have_to_pay || 0)) delete payload.have_to_pay;

    if (Object.keys(payload).length === 0) {
      setOpen(false);
      return;
    }

    updateUser.mutate(
      {
        role: user.role,
        id: user.id,
        data: payload,
      },
      {
        onSuccess: () => {
          refetch().then(() => {
            form.resetFields(); // Formni yangilangan ma'lumot bilan tozalash
            setOpen(false);
          });
        },
      }
    );
  };

  const { handleSuccess, handleApiError } = useApiNotification();

  const onChangeChecked = (checked: boolean, user: any) => {
    const id = user?.id;
    const role = user?.role;
    const add_order = checked;

    updateUser.mutate(
      { role, id, data: { add_order } },
      {
        onSuccess: () =>
          handleSuccess(`Foydalanuvchini holati muvaffaqiyatli yangilandi`),
        onError: (err) =>
          handleApiError(err, `Foydalanuvchini holatini yangilashda xatolik`),
      }
    );
  };

  // Market user o'z profilini ko'rayotgani — toggle/default raqam o'zgarganda
  // redux'dagi marketData ni ham yangilab qo'yamiz, shunda buyurtma yaratish
  // sahifasi har safar refresh qilmasdan ham fresh ma'lumotni oladi.
  const refreshMarketDataIfSelf = (user: any, patch: Record<string, any>) => {
    if (currentUserRole !== "market") return;
    if (user?.role !== "market") return;
    dispatch(setUserData({ ...(cachedMarketData || {}), ...user, ...patch }));
  };

  const persistRequireOperatorPhone = (
    checked: boolean,
    user: any,
    extraData?: Record<string, any>,
  ) => {
    const id = user?.id;
    const role = user?.role;

    updateUser.mutate(
      {
        role,
        id,
        data: { require_operator_phone: checked, ...(extraData || {}) },
      },
      {
        onSuccess: () => {
          handleSuccess(
            checked
              ? "Operator telefon raqami majburiy qilindi"
              : "Operator telefon raqami ixtiyoriy qilindi",
          );
          refreshMarketDataIfSelf(user, {
            require_operator_phone: checked,
            ...(extraData || {}),
          });
          refetch();
        },
        onError: (err) =>
          handleApiError(err, "Sozlamani yangilashda xatolik"),
      },
    );
  };

  const onChangeRequireOperatorPhone = (checked: boolean, user: any) => {
    // Toggle mustaqil — default raqam alohida tahrirlanadi (popup yo'q)
    persistRequireOperatorPhone(checked, user);
  };

  /**
   * QO'SHIMCHA XARAJAT NAZORATI — bayroq va avtomatik tasdiq chegarasi.
   *
   * Bayroq yoqilganda kuryer yozgan qo'shimcha xarajat kassaga DARHOL
   * yozilmaydi: u foto isbot bilan market tasdig'iga yuboriladi va pul faqat
   * tasdiqlangandan keyin harakat qiladi.
   */
  const persistExtraCostSetting = (
    patch: Record<string, any>,
    user: any,
    successMessage: string,
  ) => {
    updateUser.mutate(
      { role: user?.role, id: user?.id, data: patch },
      {
        onSuccess: () => {
          handleSuccess(successMessage);
          refreshMarketDataIfSelf(user, patch);
          refetch();
        },
        onError: (err) => handleApiError(err, "Sozlamani yangilashda xatolik"),
      },
    );
  };

  const onChangeExtraCostProofRequired = (checked: boolean, user: any) => {
    persistExtraCostSetting(
      { extra_cost_proof_required: checked },
      user,
      checked
        ? "Qo'shimcha xarajat uchun isbot va tasdiq YOQILDI"
        : "Qo'shimcha xarajat nazorati o'chirildi",
    );
  };

  const startEditAutoApproveUnder = () => {
    setAutoApproveUnderValue(
      Number(user?.extra_cost_auto_approve_under ?? 0) || 0,
    );
    setAutoApproveUnderEditing(true);
  };

  const saveAutoApproveUnder = () => {
    const value = Math.max(0, Math.trunc(Number(autoApproveUnderValue) || 0));
    persistExtraCostSetting(
      { extra_cost_auto_approve_under: value },
      user,
      value > 0
        ? `Avtomatik tasdiq chegarasi: ${value.toLocaleString("uz-UZ")} so'm`
        : "Avtomatik tasdiq chegarasi o'chirildi",
    );
    setAutoApproveUnderEditing(false);
  };

  const startEditDefaultOperatorPhone = () => {
    setDefaultOperatorPhoneValue(
      formatPhoneForDisplay(user?.default_operator_phone || "+998"),
    );
    setDefaultOperatorPhoneEditing(true);
  };

  const cancelEditDefaultOperatorPhone = () => {
    setDefaultOperatorPhoneEditing(false);
    setDefaultOperatorPhoneValue("");
  };

  const handleDefaultOperatorPhoneChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setDefaultOperatorPhoneValue(formatPhoneForDisplay(e.target.value));
  };

  const saveDefaultOperatorPhone = () => {
    let phoneRaw = defaultOperatorPhoneValue.replace(/\D/g, "");
    // 998 prefiksini olib tashlaymiz, qolgan raqamlar bilan ishlaymiz
    if (phoneRaw.startsWith("998")) {
      phoneRaw = phoneRaw.slice(3);
    }
    let normalized: string | null = null;
    if (phoneRaw) {
      if (phoneRaw.length !== 9) {
        handleApiError(
          null,
          "Telefon raqami to'liq emas. 9 ta raqam kiriting (+998 dan keyin).",
        );
        return;
      }
      normalized = `+998${phoneRaw}`;
    }

    if ((normalized || "") === (user?.default_operator_phone || "")) {
      // O'zgarmagan — yopib qo'yamiz
      cancelEditDefaultOperatorPhone();
      return;
    }

    updateUser.mutate(
      {
        role: user.role,
        id: user.id,
        data: { default_operator_phone: normalized },
      },
      {
        onSuccess: () => {
          handleSuccess(
            normalized
              ? "Default operator raqami saqlandi"
              : "Default operator raqami o'chirildi",
          );
          refreshMarketDataIfSelf(user, {
            default_operator_phone: normalized,
          });
          refetch();
          cancelEditDefaultOperatorPhone();
        },
        onError: (err) => handleApiError(err, "Saqlashda xatolik"),
      },
    );
  };

  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      superadmin: `${TONE_SOFT.red} border-red-200 dark:border-red-500/30`,
      admin: `${TONE_SOFT.blue} border-transparent`,
      market: `${TONE_SOFT.green} border-green-200 dark:border-green-500/30`,
      courier: `${TONE_SOFT.orange} border-transparent`,
    };
    return colors[role] || `${TONE_SOFT.violet} border-transparent`;
  };

  return (
    <div className="w-full px-4 pb-6 pt-[18px] text-bp-text sm:px-7 sm:pb-8 sm:pt-6">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-3 md:gap-4">
        {/* Profile Header Card */}
        <div className={cx(CARD, "relative overflow-hidden")}>
          {/* Gradient Banner */}
          <div className="bp-hero h-[92px] md:h-[136px]"></div>

          {/* Profile Content */}
          <div className="relative px-4 pb-4 md:px-7 md:pb-6">
            {/* Avatar */}
            <div className="-mt-12 flex flex-col gap-3.5 md:-mt-16 md:flex-row md:flex-wrap md:items-end md:gap-[22px]">
              <div className="relative self-start">
                <AvatarDisplay
                  avatarId={user?.avatar_id}
                  role={user?.role}
                  size="lg"
                />
                <div
                  className={`absolute -bottom-1 -right-1 size-[22px] rounded-full border-3 border-bp-card md:size-6 ${
                    user?.status === "active" ? "bg-green-500" : "bg-red-500"
                  }`}
                ></div>
              </div>

              {/* Name & Status */}
              <div className="flex flex-1 flex-col gap-3.5 md:basis-[360px] md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-4 md:pb-1 md:pt-[76px]">
                <div className="flex min-w-0 flex-col gap-2 md:gap-2.5">
                  <h1 className="m-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text md:text-[28px]">
                    {user?.name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2">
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

                <BpButton
                  onClick={handleOpenModal}
                  variant="primary"
                  size="lg"
                  className="w-full md:h-10 md:w-auto md:px-4 md:text-sm md:[&_svg]:size-[17px]"
                >
                  <Edit3 size={18} />
                  Tahrirlash
                </BpButton>
              </div>
            </div>
          </div>
        </div>

        {/* Details Grid */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {/* Asosiy ma'lumotlar — telefonda bitta ro'yxat kartasi */}
          <div className={INFO_LIST}>
          {user?.name && (
            <div className={INFO_ITEM}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.blue)}>
                  <User className={INFO_ICON} />
                </div>
                <div className={INFO_TEXT}>
                  <p className={LABEL}>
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
            <div className={INFO_ITEM}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.green)}>
                  <Phone className={INFO_ICON} />
                </div>
                <div className={INFO_TEXT}>
                  <p className={LABEL}>
                    Telefon raqam
                  </p>
                  <p className={cx(INFO_VALUE, "tabular-nums")}>
                    {user.phone_number}
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.region_id && (
            <div className={INFO_ITEM}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.orange)}>
                  <MapPin className={INFO_ICON} />
                </div>
                <div className={INFO_TEXT}>
                  <p className={LABEL}>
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
            <div className={INFO_ITEM}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.violet)}>
                  <Shield className={INFO_ICON} />
                </div>
                <div className={INFO_TEXT}>
                  <p className={LABEL}>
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
            <div className={INFO_ITEM}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.sky)}>
                  <Briefcase className={INFO_ICON} />
                </div>
                <div className={INFO_TEXT}>
                  <p className={LABEL}>
                    Tarif (Markaz)
                  </p>
                  <p className={cx(INFO_VALUE, "tabular-nums")}>
                    {user.tariff_center?.toLocaleString()} so'm
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.tariff_home && (
            <div className={INFO_ITEM}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.rose)}>
                  <Home className={INFO_ICON} />
                </div>
                <div className={INFO_TEXT}>
                  <p className={LABEL}>
                    Tarif (Uy)
                  </p>
                  <p className={cx(INFO_VALUE, "tabular-nums")}>
                    {user.tariff_home?.toLocaleString()} so'm
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Default Delivery Type - Only for Market */}
          {user?.role === "market" && user?.default_tariff && (
            <div className={INFO_ITEM}>
              <div className={INFO_ROW}>
                <div className={cx(INFO_TILE, TONE_SOFT.teal)}>
                  <Truck className={INFO_ICON} />
                </div>
                <div className={INFO_TEXT}>
                  <p className={LABEL}>
                    Yetkazib berish turi
                  </p>
                  <p className={INFO_VALUE}>
                    {user.default_tariff === "center" ? "Markazgacha" : "Manzilgacha"}
                  </p>
                </div>
              </div>
            </div>
          )}
          </div>

          {/*
            TELEGRAM TOKEN KARTASI.

            ⚠️ SHART `market_tg_token` EMAS, `role === 'market'`.

            Avval karta token MAVJUD bo'lgandagina chizilardi. Lekin
            tokeni YO'Q (NULL) marketlar ham bor — bazaga qo'lda
            kiritilgan qatorlar. Ularda token yo'qligi uchun karta ham,
            demak "Qayta yaratish" tugmasi ham ko'rinmasdi: aynan yordam
            kerak bo'lgan holatda tugma yashirin edi.

            Endi karta market uchun DOIM chiqadi; token yo'q bo'lsa
            buni aytadi va tiklash tugmasini beradi.
          */}
          {user?.role === "market" && (
            <div className={cx(CARD, "p-4 md:col-span-2 md:px-5 md:py-[18px] lg:col-span-3")}>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex min-w-0 flex-[1_1_100%] items-center gap-3.5 md:flex-[1_1_360px]">
                  <div className={cx(SET_TILE, TONE_SOFT.violet)}>
                    <Key className="size-[22px]" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                    <p className={LABEL}>
                      Telegram Token
                    </p>
                    {user.market_tg_token ? (
                      <p className="m-0 font-mono text-sm font-semibold text-bp-text max-md:break-all md:truncate md:text-[15px]">
                        {user.market_tg_token}
                      </p>
                    ) : (
                      <p className="m-0 text-sm font-semibold text-bp-warn md:text-[15px]">
                        Token yo'q — bot ulanmaydi
                      </p>
                    )}
                    <p className="m-0 text-xs text-bp-faint">
                      Botga yuborilgandan keyin token almashadi.
                    </p>
                  </div>
                </div>
                <div className="flex w-full gap-2 md:w-auto">
                  {user.market_tg_token && (
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(user.market_tg_token);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className={`bp-focus flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl px-3 text-[13px] font-semibold transition-colors md:h-[38px] md:flex-none md:px-3.5 ${
                        copied
                          ? "bg-bp-ok-soft text-bp-ok"
                          : "bg-bp-sub text-bp-muted hover:text-bp-text"
                      }`}
                    >
                      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                      <span className="whitespace-nowrap">
                        {copied ? "Nusxalandi!" : "Nusxalash"}
                      </span>
                    </button>
                  )}

                  {/*
                    ⚠️ TASDIQLASH OYNASI SHART — bu amal ESKI TOKENNI
                    DARHOL O'LDIRADI. Agar market eski tokenni allaqachon
                    guruhga yuborgan bo'lsa, u ishlamay qoladi.
                  */}
                  <button
                    onClick={() => setRegenOpen(true)}
                    disabled={regenerateMarketToken.isPending}
                    className="bp-focus flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-bp-ctl bg-bp-brand-soft px-3 text-[13px] font-semibold text-bp-brand-ink transition-colors hover:bg-bp-brand-press disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg md:h-[38px] md:flex-none md:px-3.5"
                  >
                    <RefreshCw
                      className={`size-4 ${
                        regenerateMarketToken.isPending ? "animate-spin" : ""
                      }`}
                    />
                    <span className="whitespace-nowrap">
                      {user.market_tg_token ? "Yangilash" : "Yaratish"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <Modal
            open={regenOpen}
            onCancel={() => setRegenOpen(false)}
            okText="Ha, yangilansin"
            cancelText="Bekor qilish"
            okButtonProps={{ icon: <RefreshCw className="size-4" /> }}
            confirmLoading={regenerateMarketToken.isPending}
            className={DLG}
            width={440}
            title={
              <div className={DLG_TITLE}>
                <span className={cx(DLG_TILE, "bg-bp-warn-soft text-bp-warn")}>
                  <Key className="size-[18px]" />
                </span>
                <span className="text-lg font-bold leading-snug text-bp-text">
                  Telegram tokenni qayta yaratish
                </span>
              </div>
            }
            onOk={async () => {
              try {
                await regenerateMarketToken.mutateAsync(id as string);
                setRegenOpen(false);
                await refetch();
                handleSuccess("Telegram token qayta yaratildi");
              } catch (err) {
                handleApiError(err, "Tokenni yangilab bo'lmadi");
              }
            }}
          >
            <p className="m-0 text-sm leading-relaxed text-bp-text">
              Yangi token yaratiladi va <b>eski token shu zahoti ishlamay
              qoladi</b>.
            </p>
            <p className="m-0 mt-3 text-sm leading-relaxed text-bp-muted">
              Agar market eski tokenni allaqachon guruhga yuborgan bo'lsa,
              unga yangi tokenni qaytadan berishingiz kerak bo'ladi.
            </p>
          </Modal>

          {/* Add Order Switch - Only for Market */}
          {user?.role === "market" && (
            <div className={SET_CARD}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className={cx(SET_TILE, TONE_SOFT.emerald)}>
                    <ToggleLeft className="size-[22px]" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-[3px]">
                    <p className={LABEL}>
                      Mahsulot qo'shish
                    </p>
                    <p className={SET_TEXT}>
                      {user.add_order ? "Ruxsat berilgan" : "Ruxsat berilmagan"}
                    </p>
                  </div>
                </div>
                <Switch
                  className={`${
                    user?.add_order ? "bg-green-600!" : "bg-[#F76659]!"
                  }`}
                  checked={user?.add_order}
                  onChange={(checked, event) => {
                    event.stopPropagation();
                    onChangeChecked(checked, user);
                  }}
                />
              </div>
            </div>
          )}

          {/* Require Operator Phone Switch - Only for Market */}
          {user?.role === "market" && (
            <div className={SET_CARD}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className={cx(SET_TILE, TONE_SOFT.violet)}>
                    <Phone className="size-[22px]" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-[3px]">
                    <p className={LABEL}>
                      Operator telefon raqami
                    </p>
                    <p className={SET_TEXT}>
                      {user.require_operator_phone ? "Majburiy" : "Ixtiyoriy"}
                    </p>
                  </div>
                </div>
                <Switch
                  className={`${
                    user?.require_operator_phone ? "bg-green-600!" : "bg-[#F76659]!"
                  }`}
                  checked={user?.require_operator_phone}
                  onChange={(checked, event) => {
                    event.stopPropagation();
                    onChangeRequireOperatorPhone(checked, user);
                  }}
                />
              </div>
              {user?.require_operator_phone && !user?.default_operator_phone && (
                <div className="rounded-bp-in bg-bp-warn-soft px-3 py-2.5 text-xs leading-normal text-bp-warn">
                  Diqqat: majburiy yoqilgan, lekin default raqam kiritilmagan.
                  Pastdagi maydondan default raqamni kiriting — aks holda
                  buyurtma yaratilganda har safar raqam talab qilinadi.
                </div>
              )}
            </div>
          )}

          {/* Qo'shimcha xarajat nazorati — market yozuvida, FAQAT admin ko'radi.
              Backend ham admin-only (`PATCH user/market/:id`), bu esa shunchaki
              boshqa rollarga ishlamaydigan tugma ko'rsatmaslik uchun.
              ⚠️ `/user-profile/:id` marshrutining o'zi RequireRole'siz — uni
              qulflash registrator/market oqimini buzishi mumkin, shuning uchun
              marshrut emas, aynan shu karta himoyalanadi. */}
          {user?.role === "market" &&
            (currentUserRole === "admin" ||
              currentUserRole === "superadmin") && (
            <div className={SET_CARD}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className={cx(SET_TILE, TONE_SOFT.amber)}>
                    <Receipt className="size-[22px]" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-[3px]">
                    <p className={LABEL}>
                      Qo'shimcha xarajat nazorati
                    </p>
                    <p className={SET_TEXT}>
                      {user?.extra_cost_proof_required
                        ? "Isbot va tasdiq majburiy"
                        : "O'chiq — xarajat darhol yoziladi"}
                    </p>
                  </div>
                </div>
                <Switch
                  className={`${
                    user?.extra_cost_proof_required
                      ? "bg-green-600!"
                      : "bg-[#F76659]!"
                  }`}
                  checked={user?.extra_cost_proof_required}
                  loading={updateUser.isPending}
                  onChange={(checked, event) => {
                    event.stopPropagation();
                    onChangeExtraCostProofRequired(checked, user);
                  }}
                />
              </div>

              {user?.extra_cost_proof_required && (
                <>
                  <div className="rounded-bp-in bg-bp-info-soft px-3 py-2.5 text-xs leading-normal text-bp-info">
                    Kuryer bu market buyurtmasiga qo'shimcha xarajat yozsa, foto
                    isbot biriktirishi shart bo'ladi va pul market
                    tasdiqlagunga qadar kassaga yozilmaydi.
                    <br />
                    <span className="font-semibold">
                      Diqqat: tashqi kargo (Elchi/LDG) orqali yetkazilgan
                      buyurtmalarga qo'llanmaydi
                    </span>{" "}
                    — u kuryerlar bizning ilovadan foydalanmaydi.
                  </div>

                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
                      <p className={LABEL}>
                        Avtomatik tasdiq chegarasi
                      </p>
                      {autoApproveUnderEditing ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <InputNumber
                            size="large"
                            autoFocus
                            min={0}
                            step={1000}
                            value={autoApproveUnderValue}
                            onChange={(v) =>
                              setAutoApproveUnderValue(Number(v ?? 0))
                            }
                            onPressEnter={saveAutoApproveUnder}
                            formatter={(v) =>
                              `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, " ")
                            }
                            parser={(v) =>
                              Number(`${v}`.replace(/[^\d]/g, "")) || 0
                            }
                            className="w-[140px]! rounded-bp-ctl! tabular-nums"
                          />
                          <Button
                            type="primary"
                            size="large"
                            onClick={saveAutoApproveUnder}
                            loading={updateUser.isPending}
                            className="rounded-bp-ctl! font-semibold"
                          >
                            Saqlash
                          </Button>
                          <Button
                            size="large"
                            onClick={() => setAutoApproveUnderEditing(false)}
                            className="rounded-bp-ctl! font-semibold"
                          >
                            Bekor qilish
                          </Button>
                        </div>
                      ) : (
                        <p className={SET_TEXT}>
                          {Number(user?.extra_cost_auto_approve_under ?? 0) > 0
                            ? `${Number(
                                user.extra_cost_auto_approve_under,
                              ).toLocaleString("uz-UZ")} so'mdan kichik so'rovlar avtomatik tasdiqlanadi`
                            : "O'chiq — har bir so'rovni market ko'rib chiqadi"}
                        </p>
                      )}
                    </div>
                    {!autoApproveUnderEditing && (
                      <Button
                        size="large"
                        icon={<Edit3 className="size-4" />}
                        onClick={startEditAutoApproveUnder}
                        className="rounded-bp-ctl! font-semibold"
                      >
                        O'zgartirish
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Default Operator Phone - inline editable for Market */}
          {user?.role === "market" && (
            <div className={SET_CARD}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div className={cx(SET_TILE, TONE_SOFT.teal)}>
                    <Phone className="size-[22px]" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <p className={LABEL}>
                      Default operator raqami
                    </p>
                    {defaultOperatorPhoneEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          size="large"
                          autoFocus
                          inputMode="tel"
                          placeholder="+998 90 123 45 67"
                          value={defaultOperatorPhoneValue}
                          onChange={handleDefaultOperatorPhoneChange}
                          onPressEnter={saveDefaultOperatorPhone}
                          maxLength={20}
                          className="w-[180px]! max-w-full rounded-bp-ctl! tabular-nums"
                        />
                        <Button
                          type="primary"
                          size="large"
                          onClick={saveDefaultOperatorPhone}
                          loading={updateUser.isPending}
                          className="rounded-bp-ctl! font-semibold"
                        >
                          Saqlash
                        </Button>
                        <Button
                          size="large"
                          onClick={cancelEditDefaultOperatorPhone}
                          className="rounded-bp-ctl! font-semibold"
                        >
                          Bekor qilish
                        </Button>
                      </div>
                    ) : (
                      <p className={cx(SET_TEXT, "tabular-nums")}>
                        {user.default_operator_phone || "Kiritilmagan"}
                      </p>
                    )}
                  </div>
                </div>
                {!defaultOperatorPhoneEditing && (
                  <button
                    type="button"
                    onClick={startEditDefaultOperatorPhone}
                    className={cx(
                      "bp-focus flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-bp-seg px-3 text-xs font-semibold transition-[filter] hover:brightness-95 md:h-8",
                      TONE_SOFT.teal,
                    )}
                  >
                    <Edit3 className="size-3.5" />
                    Tahrirlash
                  </button>
                )}
              </div>
            </div>
          )}

          {/* AI sozlamalari — market detali (yoqish/o'chirish, balans
              to'ldirish, narx, sarflar tarixi). Faqat admin/superadmin boshqaradi
              (market o'z read-only /ai-balance sahifasiga ega). */}
          {user?.role === "market" &&
            (currentUserRole === "superadmin" ||
              currentUserRole === "admin") && (
            <div className={cx(CARD, "flex flex-col gap-4 p-4 md:col-span-2 md:p-5 lg:col-span-3")}>
              <div className="flex items-center gap-3.5">
                <div className={cx(SET_TILE, TONE_SOFT.violet)}>
                  <Bot className="size-[22px]" />
                </div>
                <div className="flex min-w-0 flex-col gap-[3px]">
                  <p className={LABEL}>
                    AI sozlamalari
                  </p>
                  <p className="m-0 text-[15px] font-semibold leading-snug text-bp-text md:text-base">
                    AI'ni yoqish/o'chirish, balans, narx va sarflar tarixi
                  </p>
                </div>
              </div>
              <AiBalanceContent marketId={user.id} />
            </div>
          )}

        </div>

        {/* Salary Card - faqat salary mavjud bo'lganda ko'rsatish */}
        {user?.salary && salaryProgress && (() => {
          const sal = user.salary;
          const haveToPay = sal.have_to_pay || 0;
          const isDebt = haveToPay < 0;
          const isPositive = haveToPay > 0;

          return (
            <div className={cx(CARD, "overflow-hidden")}>
              {/* Header */}
              <div className={`p-4 text-white md:p-6 ${isDebt ? "bg-bp-danger-fill" : "bp-primary"}`}>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex min-w-0 flex-col gap-2.5">
                    <span className="inline-flex h-[26px] items-center self-start rounded-bp-pill bg-white/20 px-3 text-xs font-semibold text-white">
                      Oylik maosh
                    </span>
                    <h2 className="m-0 text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-white tabular-nums md:text-[34px]">
                      {sal.salary_amount?.toLocaleString()}{" "}
                      <span className="text-base font-medium tracking-normal opacity-80">so'm</span>
                    </h2>
                    <p className="m-0 text-[13px] text-white/75">
                      Har oyning {sal.payment_day}-sanasida hisoblanadi
                    </p>
                  </div>
                  <div className="hidden md:block">
                    <div className="flex size-[72px] items-center justify-center rounded-2xl bg-white/[0.12]">
                      <Wallet className="size-[34px] text-white" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-4 p-4 md:p-6">
                {/* Qoldiq / Qarz */}
                <div className={`rounded-bp-in border px-4 py-3.5 ${
                  isDebt
                    ? "border-bp-danger-line bg-bp-bad-soft"
                    : isPositive
                    ? "border-transparent bg-bp-ok-soft"
                    : "border-bp-border bg-bp-strip"
                }`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className={`m-0 text-xs font-semibold ${
                        isDebt ? "text-bp-bad" : isPositive ? "text-bp-ok" : "text-bp-muted"
                      }`}>
                        {isDebt ? "Qarz (avans olgan)" : isPositive ? "To'lanishi kerak" : "Hisob"}
                      </p>
                      <p className={`m-0 text-[22px] font-bold leading-tight tabular-nums ${
                        isDebt ? "text-bp-bad" : isPositive ? "text-bp-ok" : "text-bp-text"
                      }`}>
                        {isDebt ? "" : "+"}{haveToPay.toLocaleString()} so'm
                      </p>
                    </div>
                    <div className={`flex size-11 shrink-0 items-center justify-center rounded-[10px] ${
                      isDebt ? "bg-bp-card" : isPositive ? "bg-bp-card" : "bg-bp-sub"
                    }`}>
                      <Wallet className={`size-5 ${
                        isDebt ? "text-bp-bad" : isPositive ? "text-bp-ok" : "text-bp-faint"
                      }`} />
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between gap-3 text-sm font-semibold text-bp-muted">
                    <span>To'lov kunigacha</span>
                    <span className="text-bp-brand-ink tabular-nums">
                      {salaryProgress.daysRemaining} kun qoldi
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-bp-sub">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isDebt ? "bg-bp-danger-fill" : "bg-bp-primary"
                      }`}
                      style={{ width: `${salaryProgress.progress}%` }}
                    />
                  </div>
                  <p className="m-0 text-xs text-bp-faint tabular-nums">
                    Oyning {salaryProgress.currentDay}-kuni / To'lov: {salaryProgress.paymentDay}-kun
                  </p>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Super kuryer — viloyatlar bo'yicha statistika */}
        {user?.role === "courier" &&
          (user?.is_super_courier || user?.serves_all_regions) && (
            <CourierRegionBreakdown courierId={user.id} />
          )}

        {/* Investor equity boshqaruvi (superadmin: hammasi, admin: faqat taqsimot) */}
        {user?.role === "investor" &&
          (currentUserRole === "superadmin" ||
            currentUserRole === "admin") && (
            <InvestorEquityPanel investorUserId={user.id} />
          )}

        {/*
          Market: operatorlar va Telegram ulanishlari.

          ⚠️ Rol sharti FRONTENDDA ham bor, lekin u faqat ortiqcha
          so'rov yubormaslik uchun. Haqiqiy himoya backendda:
          `GET/DELETE user/market/:id/telegram` guard'i
          SUPERADMIN/ADMIN bilan cheklangan (users.controller.ts).
        */}
        {user?.role === "market" &&
          (currentUserRole === "superadmin" ||
            currentUserRole === "admin") && (
            <MarketTelegramPanel marketId={user.id} />
          )}
      </div>

      {/* Modal */}
      {user && (
        <Modal
          open={open}
          onCancel={() => setOpen(false)}
          footer={null}
          centered
          width={480}
          className={DLG}
          title={
            <div className={DLG_TITLE}>
              <div className={cx(DLG_TILE, "bg-bp-brand-soft text-bp-brand-ink")}>
                <Edit3 className="size-[18px]" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h3 className="m-0 text-lg font-bold leading-snug text-bp-text">
                  Profilni tahrirlash
                </h3>
                <p className="m-0 text-[13px] font-normal text-bp-muted">
                  Foydalanuvchi ma'lumotlarini yangilang
                </p>
              </div>
            </div>
          }
        >
          <Form form={form} layout="vertical" onFinish={handleUpdate} className="[&_.ant-form-item-label]:pb-1.5!">
            <Form.Item
              label={
                <span className={FORM_LABEL}>
                  Ism
                </span>
              }
              name="name"
              className="mb-4"
            >
              <Input
                placeholder="Ismini kiriting"
                size="large"
                prefix={<User className={FIELD_ICON} />}
                className="rounded-bp-ctl!"
              />
            </Form.Item>

            <Form.Item
              label={
                <span className={FORM_LABEL}>
                  Telefon raqam
                </span>
              }
              name="phone_number"
              className="mb-4"
            >
              <Input
                value={phoneDisplay}
                onChange={handlePhoneInputChange}
                maxLength={20}
                placeholder="+998 99 000 00 00"
                size="large"
                prefix={<Phone className={FIELD_ICON} />}
                className="rounded-bp-ctl! tabular-nums"
              />
            </Form.Item>

            {(user.role === "market" || user.role === "courier") && (
              <div className="grid grid-cols-2 gap-3">
                <Form.Item
                  label={
                    <span className={FORM_LABEL}>
                      Tarif (Markaz)
                    </span>
                  }
                  name="tariff_center"
                  className="mb-4"
                >
                  <InputNumber
                    style={{ width: "100%" }}
                    min={0}
                    size="large"
                    prefix={<Briefcase className={FIELD_ICON} />}
                    className="rounded-bp-ctl! tabular-nums"
                    formatter={(value) =>
                      `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    }
                  />
                </Form.Item>
                <Form.Item
                  label={
                    <span className={FORM_LABEL}>
                      Tarif (Uy)
                    </span>
                  }
                  name="tariff_home"
                  className="mb-4"
                >
                  <InputNumber
                    style={{ width: "100%" }}
                    min={0}
                    size="large"
                    prefix={<Home className={FIELD_ICON} />}
                    className="rounded-bp-ctl! tabular-nums"
                    formatter={(value) =>
                      `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    }
                  />
                </Form.Item>
              </div>
            )}

            {user.role === "market" && (
              <Form.Item
                label={
                  <span className={FORM_LABEL}>
                    Yetkazib berish turi
                  </span>
                }
                name="default_tariff"
                className="mb-4"
              >
                <Select
                  size="large"
                  prefix={<Truck className={FIELD_ICON} />}
                  className="w-full [&_.ant-select-selector]:rounded-bp-ctl!"
                  options={[
                    { value: "center", label: "Markazgacha" },
                    { value: "address", label: "Manzilgacha" },
                  ]}
                />
              </Form.Item>
            )}

            {currentUserRole === "superadmin" && (user.role === "admin" || user.role === "registrator") && (
              <Form.Item
                label={
                  <span className={FORM_LABEL}>
                    Rol
                  </span>
                }
                name="role"
                className="mb-4"
              >
                <Select
                  size="large"
                  prefix={<Shield className={FIELD_ICON} />}
                  className="w-full [&_.ant-select-selector]:rounded-bp-ctl!"
                  options={[
                    { value: "admin", label: "Admin" },
                    { value: "registrator", label: "Registrator" },
                  ]}
                />
              </Form.Item>
            )}

            <Form.Item
              label={
                <span className={FORM_LABEL}>
                  Yangi parol
                </span>
              }
              name="password"
              className="mb-5"
            >
              <Input.Password
                placeholder="Yangi parol kiriting"
                size="large"
                prefix={<Lock className={FIELD_ICON} />}
                className="rounded-bp-ctl!"
              />
            </Form.Item>

            {/* Salary fields — faqat superadmin uchun, maosh oladigan rollar */}
            {currentUserRole === "superadmin" && ["admin", "registrator", "logist"].includes(user?.role) && (
              <div className="mb-5 flex flex-col gap-3 rounded-bp-in bg-bp-warn-soft p-3.5">
                <div className="flex items-center gap-2.5 border-b border-bp-card pb-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-bp-seg bg-bp-warn text-bp-card">
                    <Wallet className="size-4" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="m-0 text-sm font-bold text-bp-warn">Maosh sozlamalari</p>
                    <p className="m-0 text-xs text-bp-warn">Faqat superadmin o'zgartira oladi</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Form.Item
                    label={<span className={FORM_LABEL}>Oylik maosh</span>}
                    name="salary"
                    className="mb-0"
                  >
                    <InputNumber
                      placeholder="3,000,000"
                      size="large"
                      className="w-full! rounded-bp-ctl! tabular-nums [&_.ant-input-number-handler-wrap]:hidden!"
                      min={0}
                      prefix={<DollarSign className={FIELD_ICON} />}
                      suffix={<span className="text-xs font-semibold text-bp-faint">so'm</span>}
                      formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
                      parser={(value) => Number(value?.replace(/,/g, "") || 0) as 0}
                    />
                  </Form.Item>

                  <Form.Item
                    label={<span className={FORM_LABEL}>To'lov sanasi</span>}
                    name="payment_day"
                    className="mb-0"
                    getValueProps={(value) => ({
                      value: value ? dayjs().date(value) : null,
                    })}
                    getValueFromEvent={(date: any) => date ? date.date() : undefined}
                  >
                    <DatePicker
                      format="DD-MMMM"
                      placeholder="Sanani tanlang"
                      size="large"
                      className="w-full! rounded-bp-ctl! [&_.ant-picker-suffix]:text-bp-faint!"
                    />
                  </Form.Item>
                </div>

                <Form.Item
                  label={<span className={FORM_LABEL}>Hozirgi qoldiq</span>}
                  name="have_to_pay"
                  className="mb-0"
                  extra={<span className="mt-1 block text-xs text-bp-warn">Manfiy = qarz (avans olgan), Musbat = yig'ilgan maosh</span>}
                >
                  <InputNumber
                    placeholder="0"
                    size="large"
                    className="w-full! rounded-bp-ctl! tabular-nums [&_.ant-input-number-handler-wrap]:hidden!"
                    prefix={<Wallet className={FIELD_ICON} />}
                    suffix={<span className="text-xs font-semibold text-bp-faint">so'm</span>}
                    formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
                    parser={(value) => Number(value?.replace(/,/g, "") || 0)}
                  />
                </Form.Item>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 border-t border-bp-border pt-4 md:flex md:justify-end">
              <Button
                onClick={() => setOpen(false)}
                size="large"
                className="rounded-bp-ctl! font-semibold max-md:h-12!"
              >
                Bekor qilish
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                loading={updateUser.isPending}
                icon={<Save className="size-4" />}
                className="rounded-bp-ctl! font-semibold max-md:h-12!"
              >
                Saqlash
              </Button>
            </div>
          </Form>
        </Modal>
      )}

    </div>
  );
};

export default memo(UserProfile);
