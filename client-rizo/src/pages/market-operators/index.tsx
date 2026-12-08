import { memo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "../../shared/api/hooks/useRegister";
import { useApiNotification } from "../../shared/hooks/useApiNotification";
import {
  User,
  Phone,
  Lock,
  Trash2,
  Plus,
  Loader2,
  Eye,
  EyeOff,
  Users,
  ArrowRight,
  BarChart2,
  Settings2,
  Check,
  LockOpen,
} from "../../shared/ui/icons";
import { Modal } from "antd";
import {
  Button,
  Card,
  EmptyState,
  FIELD,
  IconTile,
  PageHeader,
  cx,
} from "../../shared/ui/bp";

/**
 * «Okean» forma ko'rinishi — `users/pages/create-courier` bilan bir xil
 * (dizayn «MkOperatorsNew»): yorliq 13/600, majburiy «*» qizil; maydon
 * 40 px (telefonda 48 px / 16 px shrift); xato maydon ostida, chegara qizil.
 */
const LABEL = "mb-1.5 block text-[13px] font-semibold text-bp-text";
const ICON =
  "pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint";
const INPUT =
  "h-10 w-full rounded-bp-ctl border bg-bp-card pl-10 text-sm text-bp-text outline-none transition placeholder:text-bp-faint max-md:h-12 max-md:text-base";
const OK =
  "border-bp-line hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring";
const BAD = "border-bp-danger shadow-bp-ring-bad";
const EYE =
  "bp-focus absolute right-1 top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-bp-seg text-bp-faint transition-colors hover:text-bp-text max-md:size-10";
const ERR = "mb-0 mt-1.5 text-xs font-medium text-bp-danger";

/** Qatordagi ikonka tugmalar (dizayn «MkOperators»): 32 px, telefonda 40 px. */
const IBTN =
  "bp-focus flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-bp-seg transition-colors max-md:size-10";
/** Qatordagi belgilar (komissiya, holat): telefonda bir xil 36 px. */
const PILL =
  "inline-flex items-center whitespace-nowrap rounded-bp-pill text-xs font-semibold max-md:h-9 max-md:px-3 max-md:text-[13px]";
/** Komissiya turi — segment (tanlangani asosiy rangda); telefonda 2 ustun, 40 px. */
const SEG_BTN =
  "bp-focus h-8 cursor-pointer rounded-bp-seg px-3.5 text-[13px] font-semibold transition max-md:h-10";
const SEG_ON = "bp-primary shadow-bp-brand";
const SEG_OFF = "text-bp-muted hover:text-bp-text";

/** Tasdiqlash oynasidagi belgi: xavfli amal — qizil doira, qolgani — brend. */
const CONFIRM_ICON =
  "me-4 flex size-11 shrink-0 items-center justify-center rounded-full [&_svg]:size-[22px] max-md:me-0 max-md:size-14 max-md:[&_svg]:size-[26px]";
const CONFIRM_ICON_DANGER = "bg-bp-bad-soft text-bp-bad";
const CONFIRM_ICON_BRAND = "bg-bp-brand-soft text-bp-brand-ink";

/*
 * «Okean» tasdiqlash oynasi (dizayn «MkOperatorsDlgBlock/DlgDelete»):
 * statik `Modal.confirm` ConfigProvider mavzusini olmaydi — ko'rinish
 * tokenlar bilan shu yerda. Xavfli amal tugmasi to'la qizil
 * (`danger-solid`), «Bekor» — oq chegarali. Telefonda (< 768) pastki
 * varaqa: belgi tepada, matn markazda, tugmalar to'liq enli, amal tepada.
 */
const CONFIRM_CLS = cx(
  "[font-family:inherit]!",
  "md:[&_.ant-modal-content]:rounded-2xl! md:[&_.ant-modal-content]:p-6!",
  "[&_.ant-modal-content]:bg-bp-card! [&_.ant-modal-content]:shadow-bp-pop!",
  "[&_.ant-modal-confirm-title]:text-lg! [&_.ant-modal-confirm-title]:font-bold! [&_.ant-modal-confirm-title]:leading-snug! [&_.ant-modal-confirm-title]:text-bp-text!",
  "[&_.ant-modal-confirm-content]:text-sm! [&_.ant-modal-confirm-content]:leading-[1.55]! [&_.ant-modal-confirm-content]:text-bp-muted!",
  "[&_.ant-modal-confirm-btns]:mt-5! [&_.ant-btn]:h-10! [&_.ant-btn]:rounded-bp-ctl! [&_.ant-btn]:px-4! [&_.ant-btn]:font-semibold! [&_.ant-btn]:shadow-none!",
  "[&_.ant-btn-default:not(.ant-btn-dangerous)]:border-bp-line! [&_.ant-btn-default:not(.ant-btn-dangerous)]:bg-bp-card! [&_.ant-btn-default:not(.ant-btn-dangerous)]:text-bp-text!",
  "[&_.ant-btn-default:not(.ant-btn-dangerous):hover]:border-bp-line-hover! [&_.ant-btn-default:not(.ant-btn-dangerous):hover]:bg-bp-strip!",
  "[&_.ant-btn-dangerous]:border-transparent! [&_.ant-btn-dangerous]:bg-bp-danger-fill! [&_.ant-btn-dangerous]:text-white! [&_.ant-btn-dangerous:hover]:bg-bp-danger-hover!",
  "[&_.ant-btn-primary:not(.ant-btn-dangerous)]:bg-bp-primary! [&_.ant-btn-primary:not(.ant-btn-dangerous)]:text-white! [&_.ant-btn-primary:not(.ant-btn-dangerous):hover]:bg-bp-primary-hover!",
  "max-md:[&_.ant-modal-confirm-body]:flex-col! max-md:[&_.ant-modal-confirm-body]:items-center! max-md:[&_.ant-modal-confirm-body]:gap-3 max-md:[&_.ant-modal-confirm-body]:text-center",
  "max-md:[&_.ant-modal-confirm-paragraph]:max-w-full!",
  "max-md:[&_.ant-modal-confirm-btns]:flex! max-md:[&_.ant-modal-confirm-btns]:flex-col-reverse! max-md:[&_.ant-modal-confirm-btns]:gap-2.5",
  "max-md:[&_.ant-btn]:m-0! max-md:[&_.ant-btn]:h-12! max-md:[&_.ant-btn]:w-full max-md:[&_.ant-btn]:text-[15px]!",
);

const MarketOperators = () => {
  const navigate = useNavigate();
  const {
    createOperator,
    getMyOperators,
    deleteOperator,
    updateOperator,
    updateOperatorCommission,
  } = useUser();
  const { handleApiError, handleSuccess } = useApiNotification();

  const { data, isLoading } = getMyOperators();
  const operators = data?.data || [];

  const [showForm, setShowForm] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [commissionEdits, setCommissionEdits] = useState<
    Record<string, { type: string; value: string; show: boolean }>
  >({});

  const [formData, setFormData] = useState({
    name: "",
    phone_number: "+998 ",
    password: "",
  });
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

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = "Ism kiritilishi shart";
    if (!/^\+998 \d{2} \d{3} \d{2} \d{2}$/.test(formData.phone_number))
      newErrors.phone_number = "To'g'ri telefon raqam kiriting";
    if (!formData.password) newErrors.password = "Parol kiritilishi shart";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    createOperator.mutate(
      {
        name: formData.name,
        phone_number: formData.phone_number.split(" ").join(""),
        password: formData.password,
      },
      {
        onSuccess: () => {
          handleSuccess("Operator muvaffaqiyatli yaratildi");
          setFormData({ name: "", phone_number: "+998 ", password: "" });
          setShowForm(false);
          setIsSubmitting(false);
        },
        onError: (err: any) => {
          handleApiError(err, "Operator yaratishda xatolik");
          setIsSubmitting(false);
        },
      }
    );
  };

  /**
   * BLOKLASH / BLOKDAN CHIQARISH.
   *
   * O'chirishdan farqi tasdiq oynasida ATAYLAB tushuntiriladi — market
   * ikkalasini chalkashtirmasligi kerak: bloklash qaytariladigan,
   * o'chirish esa yo'q.
   */
  const handleToggleStatus = (op: {
    id: string;
    name: string;
    status: string;
  }) => {
    const blocking = op.status === "active";
    Modal.confirm({
      title: blocking ? "Operatorni bloklash" : "Blokdan chiqarish",
      content: blocking
        ? `${op.name} tizimga kira olmaydi va yangi buyurtmaga biriktirilmaydi. Mavjud buyurtmalari va daromadi saqlanadi.`
        : `${op.name} yana ishlay oladi.`,
      icon: (
        <span
          aria-hidden="true"
          className={cx(
            CONFIRM_ICON,
            blocking ? CONFIRM_ICON_DANGER : CONFIRM_ICON_BRAND,
          )}
        >
          {blocking ? <Lock /> : <LockOpen />}
        </span>
      ),
      okText: blocking ? "Bloklash" : "Chiqarish",
      cancelText: "Bekor",
      okButtonProps: blocking ? { danger: true } : undefined,
      centered: true,
      className: CONFIRM_CLS,
      onOk: () =>
        updateOperator.mutate(
          { id: op.id, data: { status: blocking ? "inactive" : "active" } },
          {
            onSuccess: () =>
              handleSuccess(blocking ? "Operator bloklandi" : "Blokdan chiqarildi"),
            onError: (err: unknown) =>
              handleApiError(err, "Holatni o'zgartirib bo'lmadi"),
          },
        ),
    });
  };

  const handleDelete = (id: string, name: string) => {
    Modal.confirm({
      title: "Operatorni o'chirish",
      content: `${name} ni o'chirmoqchimisiz?`,
      icon: (
        <span aria-hidden="true" className={cx(CONFIRM_ICON, CONFIRM_ICON_DANGER)}>
          <Trash2 />
        </span>
      ),
      okText: "O'chirish",
      okType: "danger",
      cancelText: "Bekor qilish",
      centered: true,
      className: CONFIRM_CLS,
      onOk: () => {
        deleteOperator.mutate(id, {
          onSuccess: () => handleSuccess("Operator o'chirildi"),
          onError: (err: any) => handleApiError(err, "Xatolik"),
        });
      },
    });
  };

  const toggleExpand = (op: any) => {
    const id = op.id;
    if (expandedId === id) {
      setExpandedId(null);
    } else {
      setExpandedId(id);
      if (!commissionEdits[id]) {
        setCommissionEdits((prev) => ({
          ...prev,
          [id]: {
            type: op.commission_type ?? "percent",
            value: op.commission_value?.toString() ?? "",
            show: op.show_earnings ?? false,
          },
        }));
      }
    }
  };

  const saveCommission = (id: string) => {
    const edit = commissionEdits[id];
    if (!edit) return;
    const payload: any = {
      show_earnings: edit.show,
    };
    if (edit.value && Number(edit.value) > 0) {
      payload.commission_type = edit.type;
      payload.commission_value = Number(edit.value);
    } else {
      payload.commission_type = null;
      payload.commission_value = null;
    }
    updateOperatorCommission.mutate(
      { id, data: payload },
      {
        onSuccess: () => {
          handleSuccess("Komissiya yangilandi");
          setExpandedId(null);
        },
        onError: (err: any) => handleApiError(err, "Xatolik"),
      }
    );
  };

  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-[18px] md:p-5 lg:gap-5 lg:px-7 lg:pb-8 lg:pt-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <PageHeader
          icon={<Users />}
          title="Operatorlar"
          subtitle="Marketingiz operatorlarini boshqaring"
        />
        <Button
          variant="primary"
          onClick={() => setShowForm(!showForm)}
          className="max-md:h-12 max-md:w-full max-md:text-[15px] max-md:[&_svg]:size-[18px]"
        >
          <Plus />
          Yangi operator
        </Button>
      </div>

      {/* Create Form */}
      {showForm && (
        <Card className="flex flex-col gap-3.5 p-5 max-md:p-4">
          <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
            Yangi operator yaratish
          </h2>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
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
                  placeholder="Operator ismi"
                />
              </div>
              {errors.name && (
                <p className={ERR}>{errors.name}</p>
              )}
            </div>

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
                  className={cx(INPUT, "pr-3.5 bp-num", errors.phone_number ? BAD : OK)}
                  placeholder="+998 XX XXX XX XX"
                />
              </div>
              {errors.phone_number && (
                <p className={ERR}>
                  {errors.phone_number}
                </p>
              )}
            </div>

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
                    setFormData((prev) => ({
                      ...prev,
                      password: e.target.value,
                    }))
                  }
                  className={cx(INPUT, "pr-10 max-md:pr-12", errors.password ? BAD : OK)}
                  placeholder="Parol"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={EYE}
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className={ERR}>{errors.password}</p>
              )}
            </div>

            <div className="flex gap-3 pt-1">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowForm(false)}
                className="flex-1 max-md:h-12 max-md:text-[15px]"
              >
                Bekor qilish
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={isSubmitting || createOperator.isPending}
                className="flex-1 max-md:h-12 max-md:text-[15px]"
              >
                {isSubmitting || createOperator.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <>
                    Yaratish
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Operators List */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="size-6 animate-spin text-bp-brand" />
          </div>
        ) : operators.length === 0 ? (
          <EmptyState
            icon={<Users />}
            title="Hech qanday operator yo'q"
            description="Yangi operator yarating"
            className="py-10!"
          />
        ) : (
          <div className="divide-y divide-bp-border">
            {operators.map((op: any) => {
              const isOpen = expandedId === op.id;
              const edit = commissionEdits[op.id] ?? {
                type: op.commission_type ?? "percent",
                value: op.commission_value?.toString() ?? "",
                show: op.show_earnings ?? false,
              };

              return (
                <div key={op.id}>
                  {/* Operator Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-bp-row-hover max-md:gap-2.5 max-md:p-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <IconTile icon={<User />} tone="blue" />
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <p className="m-0 truncate text-sm font-semibold text-bp-text">
                          {op.name}
                        </p>
                        <p className="m-0 text-xs text-bp-muted bp-num">
                          {op.phone_number}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 max-md:basis-full">
                      {/* Commission badge */}
                      {op.commission_type && op.commission_value > 0 && (
                        <span className={cx(PILL, "h-[22px] bg-bp-brand-soft px-2 text-bp-brand-ink bp-num")}>
                          {op.commission_type === "percent"
                            ? `${op.commission_value}%`
                            : `${Number(op.commission_value).toLocaleString()} so'm`}
                        </span>
                      )}
                      {/*
                        ⚠️ Belgi endi TUGMA: market operatorni vaqtincha
                        to'xtata oladi. Bu O'CHIRISH EMAS — buyurtmalari,
                        daromadi va tarixi tegilmaydi; u faqat tizimga
                        kira olmaydi va yangi buyurtmaga biriktirilmaydi.
                      */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleStatus(op);
                        }}
                        disabled={updateOperator.isPending}
                        title={
                          op.status === "active"
                            ? "Vaqtincha bloklash"
                            : "Blokdan chiqarish"
                        }
                        className={cx(
                          PILL,
                          "bp-focus h-[26px] cursor-pointer px-2.5 transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:bg-bp-dis-bg disabled:text-bp-dis-fg disabled:hover:opacity-100",
                          op.status === "active"
                            ? "bg-bp-ok-soft text-bp-ok"
                            : "bg-bp-bad-soft text-bp-bad",
                        )}
                      >
                        {op.status === "active" ? "Faol" : "Nofaol"}
                      </button>
                      <button
                        onClick={() => toggleExpand(op)}
                        className={cx(
                          IBTN,
                          "max-md:ml-auto",
                          isOpen
                            ? "bg-bp-brand-soft text-bp-brand-ink"
                            : "text-bp-faint hover:bg-bp-sub hover:text-bp-text",
                        )}
                        title="Komissiya sozlamalari"
                        aria-label="Komissiya sozlamalari"
                      >
                        <Settings2 className="size-4" />
                      </button>
                      <button
                        onClick={() =>
                          navigate(`/market-operators/${op.id}/stats`)
                        }
                        className={cx(IBTN, "text-bp-info hover:bg-bp-info-soft")}
                        title="Statistika"
                        aria-label="Statistika"
                      >
                        <BarChart2 className="size-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(op.id, op.name)}
                        className={cx(IBTN, "text-bp-danger hover:bg-bp-danger-soft-hover")}
                        title="O'chirish"
                        aria-label="O'chirish"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>

                  {/* Commission Settings Panel */}
                  {isOpen && (
                    <div className="flex flex-col gap-3.5 border-t border-bp-border bg-bp-strip px-5 pb-[18px] pt-3.5 max-md:p-3.5">
                      <p className="m-0 flex items-center gap-1.5 text-xs font-bold text-bp-brand-ink">
                        <Settings2 className="size-3.5" />
                        Komissiya sozlamalari
                      </p>

                      <div className="flex flex-wrap items-center gap-3">
                        {/* Commission Type */}
                        <div className="flex gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 max-md:grid max-md:basis-full max-md:grid-cols-2">
                          <button
                            onClick={() =>
                              setCommissionEdits((prev) => ({
                                ...prev,
                                [op.id]: { ...edit, type: "percent" },
                              }))
                            }
                            className={cx(
                              SEG_BTN,
                              edit.type === "percent" ? SEG_ON : SEG_OFF,
                            )}
                          >
                            % Foiz
                          </button>
                          <button
                            onClick={() =>
                              setCommissionEdits((prev) => ({
                                ...prev,
                                [op.id]: { ...edit, type: "fixed" },
                              }))
                            }
                            className={cx(
                              SEG_BTN,
                              edit.type === "fixed" ? SEG_ON : SEG_OFF,
                            )}
                          >
                            Aniq summa
                          </button>
                        </div>

                        {/* Commission Value */}
                        <div className="relative min-w-0 flex-[1_1_220px]">
                          <input
                            type="number"
                            min="0"
                            value={edit.value}
                            onChange={(e) =>
                              setCommissionEdits((prev) => ({
                                ...prev,
                                [op.id]: {
                                  ...edit,
                                  value: e.target.value,
                                },
                              }))
                            }
                            placeholder={
                              edit.type === "percent"
                                ? "Masalan: 5 (5%)"
                                : "Masalan: 10000 (so'm)"
                            }
                            className={cx(FIELD, "w-full bp-num max-md:h-12 max-md:text-base")}
                          />
                        </div>
                      </div>

                      {/* Show earnings toggle */}
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="m-0 text-[13px] font-semibold text-bp-text">
                            Operatorga daromadini ko'rsatish
                          </p>
                          <p className="m-0 mt-0.5 text-xs text-bp-muted">
                            Yoqilsa operator o'z balansi va to'lovlarini ko'ra oladi
                          </p>
                        </div>
                        {/* Kalit: ko'rinishi 44×24, telefonda bosish maydoni 52×44 */}
                        <button
                          onClick={() =>
                            setCommissionEdits((prev) => ({
                              ...prev,
                              [op.id]: { ...edit, show: !edit.show },
                            }))
                          }
                          aria-label="Operatorga daromadini ko'rsatish"
                          className="bp-focus flex h-6 w-11 shrink-0 cursor-pointer items-center justify-end rounded-bp-pill max-md:h-11 max-md:w-[52px]"
                        >
                          <span
                            className={cx(
                              "relative block h-6 w-11 rounded-bp-pill transition-colors",
                              edit.show ? "bg-bp-primary" : "bg-bp-line",
                            )}
                          >
                            <span
                              className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${
                                edit.show ? "left-[22px]" : "left-0.5"
                              }`}
                            />
                          </span>
                        </button>
                      </div>

                      <div className="flex gap-2.5">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setExpandedId(null);
                          }}
                          className="h-9! flex-1 max-md:h-11!"
                        >
                          Bekor
                        </Button>
                        <Button
                          variant="soft"
                          onClick={() => saveCommission(op.id)}
                          disabled={updateOperatorCommission.isPending}
                          className="h-9! flex-1 max-md:h-11!"
                        >
                          {updateOperatorCommission.isPending ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <>
                              <Check className="size-4" />
                              Saqlash
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};

export default memo(MarketOperators);
