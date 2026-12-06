import { memo, useState, useMemo } from "react";
import { Spin, Modal, Form, Input, Button, InputNumber, Switch, Select, DatePicker } from "antd";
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
} from "../../../../shared/ui/icons";
import { useApiNotification } from "../../../../shared/hooks/useApiNotification";
import { setUserData } from "../../../../shared/lib/features/login/authSlice";
import CourierRegionBreakdown from "./CourierRegionBreakdown";
import InvestorEquityPanel from "./InvestorEquityPanel";
import MarketTelegramPanel from "./MarketTelegramPanel";
import { AiBalanceContent } from "../../../users/components/users/ai-balance-modal";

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
      <div className="flex justify-center items-center h-96">
        <Spin size="large" tip="Loading profile..." />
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

  const getRoleColor = (role: string) => {
    const colors: Record<string, string> = {
      superadmin: "from-red-500 to-pink-500",
      admin: "from-blue-500 to-cyan-500",
      market: "from-green-500 to-emerald-500",
      courier: "from-orange-500 to-amber-500",
    };
    return colors[role] || "from-purple-500 to-indigo-500";
  };

  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      superadmin: "bg-red-500/10 text-red-500 border-red-500/20",
      admin: "bg-blue-500/10 text-blue-500 border-blue-500/20",
      market: "bg-green-500/10 text-green-500 border-green-500/20",
      courier: "bg-orange-500/10 text-orange-500 border-orange-500/20",
    };
    return colors[role] || "bg-purple-500/10 text-purple-500 border-purple-500/20";
  };

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto">
        {/* Profile Header Card */}
        <div className="relative bg-white dark:bg-[#0B2233] rounded-2xl shadow-xl overflow-hidden mb-6">
          {/* Gradient Banner */}
          <div
            className={`h-32 md:h-40 bg-gradient-to-r ${getRoleColor(
              user?.role
            )} relative`}
          >
            <div className="absolute inset-0 bg-black/10"></div>
            <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-white dark:from-[#0B2233] to-transparent"></div>
          </div>

          {/* Profile Content */}
          <div className="relative px-6 pb-6">
            {/* Avatar */}
            <div className="flex flex-col md:flex-row md:items-end gap-4 -mt-16 md:-mt-20">
              <div className="relative">
                <AvatarDisplay
                  avatarId={user?.avatar_id}
                  role={user?.role}
                  size="lg"
                />
                <div
                  className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-3 border-white dark:border-[#0B2233] ${
                    user?.status === "active" ? "bg-green-500" : "bg-red-500"
                  }`}
                ></div>
              </div>

              {/* Name & Status */}
              <div className="flex-1 flex flex-col md:flex-row md:items-center md:justify-between gap-4 mt-2 md:mt-0 md:pb-2">
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-gray-800 dark:text-white">
                    {user?.name}
                  </h1>
                  <div className="flex items-center gap-3 mt-2">
                    <span
                      className={`px-3 py-1 text-xs font-semibold rounded-full border ${getRoleBadgeColor(
                        user?.role
                      )}`}
                    >
                      {user?.role?.toUpperCase()}
                    </span>
                    <span
                      className={`px-3 py-1 text-xs font-medium rounded-full ${
                        user?.status === "active"
                          ? "bg-green-500/10 text-green-600 dark:text-green-400"
                          : "bg-red-500/10 text-red-600 dark:text-red-400"
                      }`}
                    >
                      {user?.status === "active" ? "Faol" : "Faol emas"}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleOpenModal}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#0E7490] to-[#0891B2] hover:from-[#0E7490] hover:to-[#0E6A84] text-white font-medium rounded-xl shadow-lg shadow-purple-500/25 transition-all duration-300 hover:scale-105"
                >
                  <Edit3 size={18} />
                  Tahrirlash
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Details Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
          {user?.name && (
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/10 to-cyan-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <User className="w-6 h-6 text-blue-500" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                    To'liq ism
                  </p>
                  <p className="text-base font-semibold text-gray-800 dark:text-white mt-0.5">
                    {user.name}
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.phone_number && (
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-green-500/10 to-emerald-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Phone className="w-6 h-6 text-green-500" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                    Telefon raqam
                  </p>
                  <p className="text-base font-semibold text-gray-800 dark:text-white mt-0.5">
                    {user.phone_number}
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.region_id && (
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-orange-500/10 to-amber-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <MapPin className="w-6 h-6 text-orange-500" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                    Hudud
                  </p>
                  <p className="text-base font-semibold text-gray-800 dark:text-white mt-0.5">
                    {user?.region?.name}
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.role && (
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/10 to-indigo-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Shield className="w-6 h-6 text-purple-500" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                    Rol
                  </p>
                  <p className="text-base font-semibold text-gray-800 dark:text-white mt-0.5 capitalize">
                    {user.role}
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.tariff_center && (
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500/10 to-blue-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Briefcase className="w-6 h-6 text-cyan-500" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                    Tarif (Markaz)
                  </p>
                  <p className="text-base font-semibold text-gray-800 dark:text-white mt-0.5">
                    {user.tariff_center?.toLocaleString()} so'm
                  </p>
                </div>
              </div>
            </div>
          )}

          {user?.tariff_home && (
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-pink-500/10 to-rose-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Home className="w-6 h-6 text-pink-500" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                    Tarif (Uy)
                  </p>
                  <p className="text-base font-semibold text-gray-800 dark:text-white mt-0.5">
                    {user.tariff_home?.toLocaleString()} so'm
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Default Delivery Type - Only for Market */}
          {user?.role === "market" && user?.default_tariff && (
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500/10 to-cyan-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Truck className="w-6 h-6 text-teal-500" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                    Yetkazib berish turi
                  </p>
                  <p className="text-base font-semibold text-gray-800 dark:text-white mt-0.5">
                    {user.default_tariff === "center" ? "Markazgacha" : "Manzilgacha"}
                  </p>
                </div>
              </div>
            </div>
          )}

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
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-4 sm:p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800 md:col-span-2 lg:col-span-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-br from-indigo-500/10 to-violet-500/10 flex items-center justify-center group-hover:scale-110 transition-transform flex-shrink-0">
                    <Key className="w-5 h-5 sm:w-6 sm:h-6 text-indigo-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                      Telegram Token
                    </p>
                    {user.market_tg_token ? (
                      <p className="text-sm sm:text-base font-semibold text-gray-800 dark:text-white mt-0.5 font-mono truncate">
                        {user.market_tg_token}
                      </p>
                    ) : (
                      <p className="text-sm sm:text-base font-semibold text-amber-600 dark:text-amber-500 mt-0.5">
                        Token yo'q — bot ulanmaydi
                      </p>
                    )}
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                      Botga yuborilgandan keyin token almashadi.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {user.market_tg_token && (
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(user.market_tg_token);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg transition-all duration-300 ${
                        copied
                          ? "bg-green-500/10 text-green-600"
                          : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700"
                      }`}
                    >
                      {copied ? <Check className="w-4 h-4 sm:w-5 sm:h-5" /> : <Copy className="w-4 h-4 sm:w-5 sm:h-5" />}
                      <span className="text-xs sm:text-sm font-medium">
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
                    className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500/20 transition-all duration-300 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-4 h-4 sm:w-5 sm:h-5 ${
                        regenerateMarketToken.isPending ? "animate-spin" : ""
                      }`}
                    />
                    <span className="text-xs sm:text-sm font-medium">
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
            confirmLoading={regenerateMarketToken.isPending}
            title="Telegram tokenni qayta yaratish"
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
            <p>
              Yangi token yaratiladi va <b>eski token shu zahoti ishlamay
              qoladi</b>.
            </p>
            <p className="mt-2">
              Agar market eski tokenni allaqachon guruhga yuborgan bo'lsa,
              unga yangi tokenni qaytadan berishingiz kerak bo'ladi.
            </p>
          </Modal>

          {/* Add Order Switch - Only for Market */}
          {user?.role === "market" && (
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500/10 to-teal-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <ToggleLeft className="w-6 h-6 text-emerald-500" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                      Mahsulot qo'shish
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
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
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/10 to-indigo-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Phone className="w-6 h-6 text-purple-500" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                      Operator telefon raqami
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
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
                <div className="mt-3 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-700 dark:text-amber-300">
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
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500/10 to-orange-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Receipt className="w-6 h-6 text-amber-500" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                      Qo'shimcha xarajat nazorati
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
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
                  <div className="mt-3 px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/40 text-xs text-blue-700 dark:text-blue-300">
                    Kuryer bu market buyurtmasiga qo'shimcha xarajat yozsa, foto
                    isbot biriktirishi shart bo'ladi va pul market
                    tasdiqlagunga qadar kassaga yozilmaydi.
                    <br />
                    <span className="font-medium">
                      Diqqat: tashqi kargo (Elchi/LDG) orqali yetkazilgan
                      buyurtmalarga qo'llanmaydi
                    </span>{" "}
                    — u kuryerlar bizning ilovadan foydalanmaydi.
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex-1 min-w-[200px]">
                      <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                        Avtomatik tasdiq chegarasi
                      </p>
                      {autoApproveUnderEditing ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <InputNumber
                            size="middle"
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
                            className="max-w-[160px]"
                          />
                          <Button
                            type="primary"
                            size="middle"
                            onClick={saveAutoApproveUnder}
                            loading={updateUser.isPending}
                          >
                            Saqlash
                          </Button>
                          <Button
                            size="middle"
                            onClick={() => setAutoApproveUnderEditing(false)}
                          >
                            Bekor qilish
                          </Button>
                        </div>
                      ) : (
                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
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
                        size="middle"
                        icon={<Edit3 className="w-4 h-4" />}
                        onClick={startEditAutoApproveUnder}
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
            <div className="group bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-800">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500/10 to-cyan-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Phone className="w-6 h-6 text-teal-500" />
                  </div>
                  <div className="flex-1">
                    <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                      Default operator raqami
                    </p>
                    {defaultOperatorPhoneEditing ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Input
                          size="middle"
                          autoFocus
                          inputMode="tel"
                          placeholder="+998 90 123 45 67"
                          value={defaultOperatorPhoneValue}
                          onChange={handleDefaultOperatorPhoneChange}
                          onPressEnter={saveDefaultOperatorPhone}
                          maxLength={20}
                          className="max-w-xs"
                        />
                        <Button
                          type="primary"
                          size="middle"
                          onClick={saveDefaultOperatorPhone}
                          loading={updateUser.isPending}
                        >
                          Saqlash
                        </Button>
                        <Button
                          size="middle"
                          onClick={cancelEditDefaultOperatorPhone}
                        >
                          Bekor qilish
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
                        {user.default_operator_phone || "Kiritilmagan"}
                      </p>
                    )}
                  </div>
                </div>
                {!defaultOperatorPhoneEditing && (
                  <button
                    type="button"
                    onClick={startEditDefaultOperatorPhone}
                    className="text-xs px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-600 dark:bg-teal-900/20 dark:hover:bg-teal-900/40 dark:text-teal-300 transition-colors flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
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
            <div className="md:col-span-2 lg:col-span-3 bg-white dark:bg-[#0B2233] rounded-xl p-5 shadow-lg border border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/10 to-indigo-500/10 flex items-center justify-center">
                  <Bot className="w-6 h-6 text-purple-500" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide font-medium">
                    AI sozlamalari
                  </p>
                  <p className="text-base font-semibold text-gray-800 dark:text-white mt-0.5">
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
            <div className="bg-white dark:bg-[#0B2233] rounded-2xl shadow-xl overflow-hidden">
              {/* Header */}
              <div className={`p-6 ${isDebt ? "bg-gradient-to-r from-red-500 to-rose-600" : "bg-gradient-to-r from-[#0E7490] to-[#0891B2]"}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="inline-block px-3 py-1 bg-white/20 text-white text-xs font-medium rounded-full backdrop-blur-sm">
                      Oylik maosh
                    </span>
                    <h2 className="text-3xl md:text-4xl font-bold text-white mt-3">
                      {sal.salary_amount?.toLocaleString()}{" "}
                      <span className="text-lg font-normal opacity-80">so'm</span>
                    </h2>
                    <p className="text-white/70 text-sm mt-1">
                      Har oyning {sal.payment_day}-sanasida hisoblanadi
                    </p>
                  </div>
                  <div className="hidden md:block">
                    <div className="w-20 h-20 bg-white/10 rounded-2xl backdrop-blur-sm flex items-center justify-center">
                      <Wallet className="w-10 h-10 text-white" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-4">
                {/* Qoldiq / Qarz */}
                <div className={`p-4 rounded-xl border ${
                  isDebt
                    ? "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/30"
                    : isPositive
                    ? "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/30"
                    : "bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700"
                }`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className={`text-xs font-medium ${
                        isDebt ? "text-red-600 dark:text-red-400" : isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-gray-500"
                      }`}>
                        {isDebt ? "Qarz (avans olgan)" : isPositive ? "To'lanishi kerak" : "Hisob"}
                      </p>
                      <p className={`text-2xl font-bold ${
                        isDebt ? "text-red-700 dark:text-red-300" : isPositive ? "text-emerald-700 dark:text-emerald-300" : "text-gray-600 dark:text-gray-300"
                      }`}>
                        {isDebt ? "" : "+"}{haveToPay.toLocaleString()} so'm
                      </p>
                    </div>
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                      isDebt ? "bg-red-100 dark:bg-red-900/30" : isPositive ? "bg-emerald-100 dark:bg-emerald-900/30" : "bg-gray-100 dark:bg-gray-800"
                    }`}>
                      <Wallet className={`w-6 h-6 ${
                        isDebt ? "text-red-500" : isPositive ? "text-emerald-500" : "text-gray-400"
                      }`} />
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex justify-between text-sm font-medium text-gray-600 dark:text-gray-400 mb-2">
                    <span>To'lov kunigacha</span>
                    <span className="text-purple-600 dark:text-purple-400">
                      {salaryProgress.daysRemaining} kun qoldi
                    </span>
                  </div>
                  <div className="w-full h-3 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isDebt ? "bg-gradient-to-r from-red-500 to-rose-500" : "bg-gradient-to-r from-[#0E7490] to-[#0891B2]"
                      }`}
                      style={{ width: `${salaryProgress.progress}%` }}
                    />
                  </div>
                  <p className="text-gray-400 text-xs mt-1.5">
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
          width={440}
          title={
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-r from-[#0E7490] to-[#0891B2] flex items-center justify-center">
                <Edit3 className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-800 dark:text-white m-0">
                  Profilni tahrirlash
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 m-0">
                  Foydalanuvchi ma'lumotlarini yangilang
                </p>
              </div>
            </div>
          }
        >
          <Form form={form} layout="vertical" onFinish={handleUpdate} className="mt-6">
            <Form.Item
              label={
                <span className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                  <User className="w-4 h-4" />
                  Ism
                </span>
              }
              name="name"
              className="mb-4"
            >
              <Input
                placeholder="Ismini kiriting"
                size="large"
                className="rounded-lg"
              />
            </Form.Item>

            <Form.Item
              label={
                <span className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                  <Phone className="w-4 h-4" />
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
                className="rounded-lg"
              />
            </Form.Item>

            {(user.role === "market" || user.role === "courier") && (
              <>
                <Form.Item
                  label={
                    <span className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                      <Briefcase className="w-4 h-4" />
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
                    className="rounded-lg"
                    formatter={(value) =>
                      `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    }
                  />
                </Form.Item>
                <Form.Item
                  label={
                    <span className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                      <Home className="w-4 h-4" />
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
                    className="rounded-lg"
                    formatter={(value) =>
                      `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                    }
                  />
                </Form.Item>
              </>
            )}

            {user.role === "market" && (
              <Form.Item
                label={
                  <span className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                    <Truck className="w-4 h-4" />
                    Yetkazib berish turi
                  </span>
                }
                name="default_tariff"
                className="mb-4"
              >
                <Select
                  size="large"
                  className="w-full"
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
                  <span className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                    <Shield className="w-4 h-4" />
                    Rol
                  </span>
                }
                name="role"
                className="mb-4"
              >
                <Select
                  size="large"
                  className="w-full"
                  options={[
                    { value: "admin", label: "Admin" },
                    { value: "registrator", label: "Registrator" },
                  ]}
                />
              </Form.Item>
            )}

            <Form.Item
              label={
                <span className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                  <Lock className="w-4 h-4" />
                  Yangi parol
                </span>
              }
              name="password"
              className="mb-6"
            >
              <Input.Password
                placeholder="Yangi parol kiriting"
                size="large"
                className="rounded-lg"
              />
            </Form.Item>

            {/* Salary fields — faqat superadmin uchun, maosh oladigan rollar */}
            {currentUserRole === "superadmin" && ["admin", "registrator", "logist"].includes(user?.role) && (
              <div className="mb-6 p-4 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/15 dark:to-orange-900/15 border border-amber-200/60 dark:border-amber-800/30">
                <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-amber-200/40 dark:border-amber-700/30">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center shadow-sm">
                    <Wallet className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Maosh sozlamalari</p>
                    <p className="text-[10px] text-amber-600/70 dark:text-amber-400/60">Faqat superadmin o'zgartira oladi</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <Form.Item
                    label={<span className="text-xs font-medium text-amber-700 dark:text-amber-400">Oylik maosh</span>}
                    name="salary"
                    className="mb-0"
                  >
                    <InputNumber
                      placeholder="3,000,000"
                      size="large"
                      className="w-full! rounded-xl! border-transparent! bg-white/60! dark:bg-white/5! dark:text-white! [&_.ant-input-number-handler-wrap]:hidden!"
                      min={0}
                      suffix={<span className="text-amber-500 text-xs">so'm</span>}
                      formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
                      parser={(value) => Number(value?.replace(/,/g, "") || 0) as 0}
                    />
                  </Form.Item>

                  <Form.Item
                    label={<span className="text-xs font-medium text-amber-700 dark:text-amber-400">To'lov sanasi</span>}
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
                      className="w-full! rounded-xl! border-transparent! bg-white/60! dark:bg-white/5! dark:[&_.ant-picker-input>input]:text-white! dark:[&_.ant-picker-input>input]:placeholder-gray-400! dark:[&_.ant-picker-suffix]:text-amber-500!"
                    />
                  </Form.Item>
                </div>

                <Form.Item
                  label={<span className="text-xs font-medium text-amber-700 dark:text-amber-400">Hozirgi qoldiq</span>}
                  name="have_to_pay"
                  className="mb-0"
                  extra={<span className="text-[10px] text-amber-600/60 dark:text-amber-400/50">Manfiy = qarz (avans olgan), Musbat = yig'ilgan maosh</span>}
                >
                  <InputNumber
                    placeholder="0"
                    size="large"
                    className="w-full! rounded-xl! border-transparent! bg-white/60! dark:bg-white/5! dark:text-white! [&_.ant-input-number-handler-wrap]:hidden!"
                    suffix={<span className="text-amber-500 text-xs">so'm</span>}
                    formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
                    parser={(value) => Number(value?.replace(/,/g, "") || 0)}
                  />
                </Form.Item>
              </div>
            )}

            <div className="flex gap-3 pt-4 border-t border-gray-100 dark:border-gray-700">
              <Button
                onClick={() => setOpen(false)}
                size="large"
                className="flex-1 rounded-lg font-medium"
              >
                Bekor qilish
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                loading={updateUser.isPending}
                className="flex-1 rounded-lg font-medium bg-[#0E7490] hover:bg-[#0E7490]!"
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
