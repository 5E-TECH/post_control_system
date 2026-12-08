import { Select, Spin } from "antd";
import {
  memo,
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
} from "react";
import { useDispatch, useSelector } from "react-redux";
import { setCustomerData } from "../../../../shared/lib/features/customer_and_market-id";
import { useRegion } from "../../../../shared/api/hooks/useRegion/useRegion";
import type { RootState } from "../../../../app/store";
import { useTranslation } from "react-i18next";
import { debounce } from "../../../../shared/helpers/DebounceFunc";
import { useUser } from "../../../../shared/api/hooks/useRegister";
import {
  User,
  Phone,
  MapPin,
  Home,
  Search,
  History,
  Package,
  Calendar,
  ChevronRight,
  X,
  UserCheck,
  Loader2,
  AlertTriangle,
} from "../../../../shared/ui/icons";
import {
  Button,
  Card,
  FIELD,
  IconTile,
  TONE_SOFT,
  cx,
} from "../../../../shared/ui/bp";

export interface ICustomer {
  id?: string;
  phone_number: string;
  extra_number?: string;
  region_id?: string | null;
  district_id?: string | null;
  name: string;
  address?: string;
}

export const initialState: ICustomer = {
  phone_number: "+998 ",
  extra_number: "",
  region_id: null,
  district_id: null,
  name: "",
  address: "",
};

interface SuggestedCustomer {
  id: string;
  name: string;
  phone_number: string;
  extra_number?: string;
  address?: string;
  district_id?: string;
  district?: {
    id: string;
    name: string;
    region?: {
      id: string;
      name: string;
    };
  };
}

interface OrderHistoryItem {
  id: string;
  status: string;
  total_price: number;
  created_at: number;
  where_deliver: string;
  market_name: string;
  items: {
    product_name: string;
    quantity: number;
  }[];
}

// «Okean» forma bo'laklari: yorliq 12/600 muted; maydon 40 px,
// telefonda 48 px va 16 px shrift (iOS avtomatik kattalashtirmaydi).
const LABEL =
  "mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-bp-muted";
const INPUT = cx(FIELD, "w-full max-md:h-12 max-md:text-base");
const SELECT =
  "w-full md:text-sm! md:[&_.ant-select-selection-search-input]:text-sm! max-md:h-12! max-md:[&_.ant-select-selection-search-input]:h-full!";

const CustomerInfocomp = () => {
  const { t } = useTranslation("createOrder");
  const [formData, setFormData] = useState<ICustomer>(initialState);
  const [phoneSearch, setPhoneSearch] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null
  );
  const [showHistory, setShowHistory] = useState(false);

  const { getRegions, getRegionsById } = useRegion();
  const { data: allRegions } = getRegions();
  const dispatch = useDispatch();
  const { role } = useSelector((state: RootState) => state.roleSlice);

  // Get market_id from localStorage
  const market = JSON.parse(localStorage.getItem("market") ?? "null");
  const market_id = market?.id;

  // Customer suggestion hook
  const { suggestCustomer, getCustomerOrderHistory } = useUser();
  const { data: suggestionsData, isLoading: suggestionsLoading } =
    suggestCustomer(phoneSearch, market_id);
  const suggestions: SuggestedCustomer[] = suggestionsData?.data || [];

  // Customer order history - mijoz tanlanganda doim fetch qilinadi (yangi buyurtmalar ogohlantirishini tekshirish uchun)
  const { data: historyData, isLoading: historyLoading } =
    getCustomerOrderHistory(selectedCustomerId || "", market_id, !!selectedCustomerId);
  const orderHistory: OrderHistoryItem[] = historyData?.data?.orders || [];

  // Shu marketda "new" holatdagi buyurtmalar bormi tekshirish
  const newStatusOrders = orderHistory.filter((o) => o.status === "new");
  const hasNewOrders = newStatusOrders.length > 0;

  const regions = allRegions?.data?.map((item: any) => ({
    value: item.id,
    label: item.name,
  }));

  const debouncedPhoneSearch = useCallback(
    debounce((value: string) => {
      const cleanPhone = value.replace(/\D/g, "");
      setPhoneSearch(cleanPhone);
      // Show suggestions when we have at least 9 digits (998 + 6 more)
      if (cleanPhone.length >= 9) {
        setShowSuggestions(true);
      } else {
        setShowSuggestions(false);
      }
    }, 300),
    []
  );

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const updated = { ...formData, [name]: value };
    setFormData(updated);
    dispatch(setCustomerData(updated));
  };

  const handleSelectChange = useCallback(
    (name: keyof ICustomer, value: string | null) => {
      setFormData((prev) => {
        const updated = { ...prev, [name]: value };
        dispatch(setCustomerData(updated));
        return updated;
      });
    },
    [dispatch]
  );

  // Handle region change - also resets district
  const handleRegionChange = useCallback(
    (value: string | null) => {
      setFormData((prev) => {
        const updated = { ...prev, region_id: value, district_id: null };
        dispatch(setCustomerData(updated));
        return updated;
      });
    },
    [dispatch]
  );

  const handlePhoneChange = (e: ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, "");
    if (val.startsWith("998")) val = val.slice(3);
    let formatted = "+998 ";
    if (val.length > 0) {
      formatted += val
        .replace(/(\d{2})(\d{0,3})(\d{0,2})(\d{0,2}).*/, (_, a, b, c, d) =>
          [a, b, c, d].filter(Boolean).join(" ")
        )
        .trim();
    }

    const updated = { ...formData, phone_number: formatted };
    setFormData(updated);
    dispatch(setCustomerData(updated));

    // Trigger phone search for suggestions
    debouncedPhoneSearch(formatted);
    setSelectedCustomerId(null);
  };

  const handleExtraPhoneChange = (e: ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.replace(/\D/g, "");
    if (raw.startsWith("998")) raw = raw.slice(3);

    if (!raw) {
      const updated = { ...formData, extra_number: "" };
      setFormData(updated);
      dispatch(setCustomerData(updated));
      return;
    }

    let formatted = "+998 ";
    formatted += raw
      .replace(/(\d{2})(\d{0,3})(\d{0,2})(\d{0,2}).*/, (_, a, b, c, d) =>
        [a, b, c, d].filter(Boolean).join(" ")
      )
      .trim();

    const updated = { ...formData, extra_number: formatted };
    setFormData(updated);
    dispatch(setCustomerData(updated));
  };

  // Format raw phone number to display format
  const formatPhoneDisplay = (raw: string | undefined | null): string => {
    if (!raw) return "";
    let digits = raw.replace(/\D/g, "");
    if (digits.startsWith("998")) digits = digits.slice(3);
    if (!digits) return "";
    let formatted = "+998 ";
    formatted += digits
      .slice(0, 9)
      .replace(/(\d{2})(\d{0,3})(\d{0,2})(\d{0,2}).*/, (_, a, b, c, d) =>
        [a, b, c, d].filter(Boolean).join(" ")
      )
      .trim();
    return formatted;
  };

  // Select a suggested customer
  const handleSelectCustomer = (customer: SuggestedCustomer) => {
    const updated: ICustomer = {
      id: customer.id,
      phone_number: formatPhoneDisplay(customer.phone_number),
      name: customer.name,
      address: customer.address || "",
      district_id: customer.district_id || null,
      region_id: customer.district?.region?.id || null,
      extra_number: formatPhoneDisplay(customer.extra_number),
    };
    setFormData(updated);
    dispatch(setCustomerData(updated));
    setSelectedCustomerId(customer.id);
    setShowSuggestions(false);
    setPhoneSearch("");
  };

  const customerData = useSelector(
    (state: RootState) => state.setCustomerData.customerData
  );

  useEffect(() => {
    if (customerData) {
      setFormData({
        ...initialState,
        ...customerData,
        extra_number: customerData.extra_number || "",
      });
      if (customerData.id) {
        setSelectedCustomerId(customerData.id);
      }
    } else {
      setFormData(initialState);
      setSelectedCustomerId(null);
    }
  }, [customerData]);

  const { data } = getRegionsById(
    formData?.region_id as string,
    !!formData?.region_id
  );

  const specificDistrictsByRegion = data?.data?.districts?.map(
    (district: any) => ({
      value: district?.id,
      label: district?.name,
    })
  );

  const formatFullName = (value: string) => {
    if (!value) return "";
    return value
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString("uz-UZ", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const formatPrice = (price: number) => {
    return price?.toLocaleString("uz-UZ") + " so'm";
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      new: TONE_SOFT.blue,
      received: TONE_SOFT.violet,
      "on the road": TONE_SOFT.orange,
      sold: TONE_SOFT.green,
      cancelled: TONE_SOFT.red,
      paid: TONE_SOFT.emerald,
    };
    return colors[status] || TONE_SOFT.neutral;
  };

  return (
    <Card>
      {/* Header */}
      <div className="border-b border-bp-border px-4 py-4 md:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <IconTile icon={<User />} tone="gradient" />
            <div className="min-w-0">
              <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                {t("customerInfo")}
              </h2>
              {selectedCustomerId && (
                <p className="m-0 flex items-center gap-1 text-xs text-bp-ok">
                  <UserCheck className="size-3" />
                  Mavjud mijoz tanlangan
                </p>
              )}
            </div>
          </div>

          {selectedCustomerId && (
            <Button
              variant="soft"
              onClick={() => setShowHistory(!showHistory)}
              className="max-md:h-11 md:h-9 md:px-3.5"
            >
              <History className="size-4" />
              Buyurtmalar tarixi
              <ChevronRight
                className={`size-4 transition-transform ${showHistory ? "rotate-90" : ""}`}
              />
            </Button>
          )}
        </div>
      </div>

      {/* Yangi holatdagi buyurtmalar ogohlantirilishi */}
      {selectedCustomerId && hasNewOrders && (
        <div className="mx-4 mt-4 rounded-bp-in bg-bp-warn-soft px-4 py-3.5 md:mx-5">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-bp-card text-bp-warn">
              <AlertTriangle className="size-[18px]" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h4 className="m-0 text-[13px] font-bold text-bp-warn">
                Diqqat! Bu mijozda yangi holatdagi buyurtma mavjud
              </h4>
              <p className="m-0 text-xs text-bp-warn">
                Shu marketda bu mijoz uchun {newStatusOrders.length} ta "yangi" holatdagi buyurtma bor. Takroriy buyurtma yaratmasligingizga ishonch hosil qiling.
              </p>
              <div className="mt-2 flex flex-col gap-1.5">
                {newStatusOrders.slice(0, 3).map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 rounded-bp-ctl bg-bp-card px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Package className="size-3.5 shrink-0 text-bp-warn" />
                      <span className="text-xs text-bp-text">
                        {order.items.map((i) => `${i.product_name} x${i.quantity}`).join(", ")}
                      </span>
                    </div>
                    <span className="ml-auto whitespace-nowrap text-xs font-bold text-bp-warn bp-num">
                      {order.total_price?.toLocaleString()} so'm
                    </span>
                  </div>
                ))}
                {newStatusOrders.length > 3 && (
                  <p className="m-0 text-center text-xs text-bp-warn">
                    va yana {newStatusOrders.length - 3} ta...
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Form Content */}
      <div className="flex flex-col gap-4 p-4 md:p-5">
        {/* Phone Number with Suggestions */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {/* Main Phone */}
          <div className="relative min-w-0">
            <label className={LABEL}>
              <Phone className="size-3.5" />
              {t("customerForm.phone")} <span className="text-bp-danger">*</span>
            </label>
            <div className="relative">
              <input
                name="phone_number"
                value={formData.phone_number}
                onChange={handlePhoneChange}
                onFocus={() => phoneSearch.length >= 9 && setShowSuggestions(true)}
                placeholder="+998 90 123 45 67"
                className={INPUT}
              />
              {suggestionsLoading && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <Loader2 className="size-4 animate-spin text-bp-brand" />
                </div>
              )}
            </div>

            {/* Suggestions Dropdown */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-bp-in border border-bp-line bg-bp-card shadow-bp-pop md:right-auto md:w-[340px] md:max-w-[90vw]">
                <div className="flex items-center justify-between border-b border-bp-border py-1 pl-3 pr-1.5">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-bp-muted">
                    <Search className="size-3" />
                    Topilgan mijozlar ({suggestions.length})
                  </span>
                  <button
                    onClick={() => setShowSuggestions(false)}
                    className="bp-focus flex size-7 cursor-pointer items-center justify-center rounded-bp-ctl text-bp-faint hover:bg-bp-sub max-md:size-10"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                {suggestions.map((customer) => (
                  <button
                    key={customer.id}
                    onClick={() => handleSelectCustomer(customer)}
                    className="flex w-full cursor-pointer flex-col gap-1 border-b border-bp-border px-3 py-2.5 text-left text-bp-text transition-colors last:border-0 hover:bg-bp-sub"
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="m-0 text-[13px] font-semibold text-bp-text">
                          {customer.name}
                        </p>
                        <p className="m-0 text-xs text-bp-muted bp-num">
                          {customer.phone_number}
                        </p>
                      </div>
                      {customer.district && (
                        <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-bp-brand-soft px-2 text-xs font-medium text-bp-brand-ink">
                          {customer.district.name}
                        </span>
                      )}
                    </div>
                    {customer.address && (
                      <p className="m-0 w-full truncate text-xs text-bp-faint">
                        {customer.address}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Extra Phone */}
          <div className="min-w-0">
            <label className={LABEL}>
              <Phone className="size-3.5" />
              {t("extraPhone")}
            </label>
            <input
              name="extra_number"
              value={formData.extra_number || ""}
              onChange={handleExtraPhoneChange}
              placeholder="+998 "
              className={INPUT}
            />
          </div>

          {/* Name */}
          <div className="min-w-0">
            <label className={LABEL}>
              <User className="size-3.5" />
              {t("customerForm.name")} <span className="text-bp-danger">*</span>
            </label>
            <input
              name="name"
              value={formData.name}
              onChange={(e) => {
                const rawValue = e.target.value;
                const updated = { ...formData, name: formatFullName(rawValue) };
                setFormData(updated);
                dispatch(setCustomerData(updated));
              }}
              placeholder={t("placeholder.name")}
              className={INPUT}
            />
          </div>
        </div>

        {/* Region and District */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div className="min-w-0">
            <label className={LABEL}>
              <MapPin className="size-3.5" />
              {t("customerForm.region")}
            </label>
            <Select
              size="large"
              value={formData.region_id}
              onChange={handleRegionChange}
              placeholder={t("placeholder.selectRegion")}
              className={SELECT}
              options={regions}
              showSearch
              optionFilterProp="label"
              filterOption={(input, option) =>
                String(option?.label ?? "")
                  .toLowerCase()
                  .includes(input.toLowerCase())
              }
              allowClear
            />
          </div>

          <div className="min-w-0">
            <label className={LABEL}>
              <MapPin className="size-3.5" />
              {t("customerForm.district")} <span className="text-bp-danger">*</span>
            </label>
            <Select
              size="large"
              value={formData.district_id}
              onChange={(value) => handleSelectChange("district_id", value)}
              placeholder={t("placeholder.selectDistrict")}
              className={SELECT}
              options={formData?.region_id ? specificDistrictsByRegion : []}
              showSearch
              optionFilterProp="label"
              filterOption={(input, option) =>
                String(option?.label ?? "")
                  .toLowerCase()
                  .includes(input.toLowerCase())
              }
              allowClear
            />
          </div>
        </div>

        {/* Address */}
        <div>
          <label className={LABEL}>
            <Home className="size-3.5" />
            {t("customerForm.address")}
          </label>
          <input
            name="address"
            value={formData.address}
            onChange={handleChange}
            placeholder={t("placeholder.address")}
            className={INPUT}
          />
        </div>
      </div>

      {/* Order History Panel */}
      {showHistory && selectedCustomerId && (
        <div className="border-t border-bp-border">
          <div className="flex flex-col gap-3 px-4 pb-5 pt-[18px] md:px-5">
            <div className="flex items-center gap-2">
              <History className="size-[18px] text-bp-brand-ink" />
              <h3 className="m-0 text-[15px] font-bold text-bp-text">
                Buyurtmalar tarixi
              </h3>
              {historyData?.data?.total_orders > 0 && (
                <span className="inline-flex h-[22px] items-center rounded-full bg-bp-brand-soft px-2 text-xs font-semibold text-bp-brand-ink bp-num">
                  {historyData.data.total_orders} ta
                </span>
              )}
            </div>

            {historyLoading ? (
              <div className="flex items-center justify-center py-8">
                <Spin />
              </div>
            ) : orderHistory.length === 0 ? (
              <p className="m-0 p-5 text-center text-bp-muted">
                Bu mijozda hali buyurtma yo'q
              </p>
            ) : (
              <div className="grid max-h-80 grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2 md:gap-3">
                {orderHistory.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
                        <span
                          className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${getStatusColor(order.status)}`}
                        >
                          {order.status}
                        </span>
                        <span className="flex items-center gap-1 whitespace-nowrap text-xs text-bp-faint bp-num">
                          <Calendar className="size-3" />
                          {formatDate(order.created_at)}
                        </span>
                      </div>
                      <span className="whitespace-nowrap font-bold text-bp-text bp-num">
                        {formatPrice(order.total_price)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      {order.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 text-[13px]"
                        >
                          <span className="flex min-w-0 items-center gap-1.5 text-bp-muted">
                            <Package className="size-3.5 shrink-0 text-bp-faint" />
                            {item.product_name}
                          </span>
                          <span className="whitespace-nowrap text-bp-faint bp-num">
                            {item.quantity} dona
                          </span>
                        </div>
                      ))}
                    </div>

                    {role !== "market" && order.market_name && (
                      <div className="border-t border-bp-border pt-2">
                        <span className="text-xs text-bp-faint">
                          Market: {order.market_name}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};

export default memo(CustomerInfocomp);
