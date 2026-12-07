import { memo, useEffect } from "react";
import { Modal, Form, Input, Button, message } from "antd";
import { useProfile } from "../../../shared/api/hooks/useProfile";
import { useDispatch, useSelector } from "react-redux";
import { setEditing } from "../../../shared/lib/features/profile/profileEditSlice";
import type { RootState } from "../../../app/store";
import { User, Phone, Lock, Edit3, Save } from "../../../shared/ui/icons";
import { IconTile } from "../../../shared/ui/bp";

// «Okean» forma: yorliq 13/600, maydon 40 (telefonda 44), belgi maydon ichida.
const LABEL = "text-[13px] font-semibold text-bp-text";
const INPUT = "max-md:h-11!";
const PREFIX = "mr-1.5 size-4 text-bp-faint";

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: {
    name?: string;
    password?: string;
    phone_number?: string;
  };
  refetch: () => void;
}

interface FormValues {
  name?: string;
  phone_number?: string;
  password?: string;
  current_password?: string;
}

const EditProfileModal = ({
  open,
  onClose,
  user,
  refetch,
}: EditProfileModalProps) => {
  const [form] = Form.useForm<FormValues>();
  const { updateProfil } = useProfile();
  const dispatch = useDispatch();

  const handleSubmit = async (values: FormValues) => {
    try {
      // faqat raqamlarni olib, +998 bilan birlashtirish
      let phone_number = values.phone_number
        ? values.phone_number.replace(/\D/g, "")
        : undefined;

      if (phone_number && !phone_number.startsWith("998")) {
        phone_number = "998" + phone_number;
      }

      const cleanedValues = {
        ...values,
        phone_number: phone_number ? "+" + phone_number : undefined,
        password: values.password || undefined,
        current_password: values.current_password || undefined,
      };

      await updateProfil.mutateAsync({
        data: cleanedValues,
        id: "",
      });

      message.success("Profil muvaffaqiyatli yangilandi!");
      dispatch(setEditing(null));
      refetch();
      onClose();
      form.resetFields();
    } catch (error) {
      // Server sababini ko'rsatamiz ("Joriy parol noto'g'ri" va h.k.).
      const apiMessage = (error as { response?: { data?: { message?: unknown } } })
        ?.response?.data?.message;
      message.error(
        typeof apiMessage === "string"
          ? apiMessage
          : Array.isArray(apiMessage)
            ? apiMessage.join(", ")
            : "Xatolik yuz berdi, qayta urinib ko'ring!",
      );
      console.error(error);
    }
  };

  useEffect(() => {
    if (open) {
      form.resetFields();
      // agar mavjud bo'lsa, foydalanuvchi raqamini formatlab ko'rsatish
      if (user?.phone_number) {
        const digits = user.phone_number.replace(/\D/g, "");
        let formatted = "+998 ";
        if (digits.startsWith("998")) {
          const rest = digits.slice(3);
          formatted += rest
            .replace(
              /(\d{2})(\d{0,3})(\d{0,2})(\d{0,2}).*/,
              (_: string, a: string, b: string, c: string, d: string) =>
                [a, b, c, d].filter(Boolean).join(" ")
            )
            .trim();
        }
        form.setFieldValue("phone_number", formatted);
      } else {
        form.setFieldValue("phone_number", "+998 ");
      }
    }
  }, [open, form, user]);
  const role = useSelector((state: RootState) => state.roleSlice);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnClose
      width={480}
      title={
        <div className="-mx-6 flex items-start gap-3 border-b border-bp-border px-6 pb-4 pr-14 max-md:-mx-4 max-md:px-4 max-md:pr-14">
          <IconTile icon={<Edit3 />} tone="brand" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="m-0 text-lg font-bold leading-snug tracking-[-0.01em] text-bp-text max-md:text-[17px]">
              Profilni tahrirlash
            </h3>
            <p className="m-0 text-[13px] font-normal text-bp-muted">
              Ma'lumotlaringizni yangilang
            </p>
          </div>
        </div>
      }
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        preserve={false}
        className="pt-3"
      >
        <Form.Item
          label={
            <span className={LABEL}>
              Telefon raqam
            </span>
          }
          name="phone_number"
          className="mb-4!"
        >
          <Input
            placeholder="+998 99 000 00 00"
            maxLength={17}
            size="large"
            prefix={<Phone className={PREFIX} />}
            className={INPUT}
            onChange={(e) => {
              let val = e.target.value.replace(/\D/g, "");
              if (val.startsWith("998")) {
                val = val.slice(3);
              }

              let formatted = "+998 ";
              if (val.length > 0) {
                formatted += val
                  .replace(
                    /(\d{2})(\d{0,3})(\d{0,2})(\d{0,2}).*/,
                    (_: string, a: string, b: string, c: string, d: string) =>
                      [a, b, c, d].filter(Boolean).join(" ")
                  )
                  .trim();
              }

              form.setFieldValue("phone_number", formatted);
            }}
          />
        </Form.Item>

        {role?.role !== "market" && role?.role !== "courier" && (
          <Form.Item
            label={
              <span className={LABEL}>
                Ism
              </span>
            }
            name="name"
            className="mb-4!"
          >
            <Input
              placeholder="Ismingizni kiriting"
              size="large"
              prefix={<User className={PREFIX} />}
              className={INPUT}
            />
          </Form.Item>
        )}

        <Form.Item
          label={
            <span className={LABEL}>
              Yangi parol
            </span>
          }
          name="password"
          className="mb-4!"
          rules={[
            { min: 6, message: "Parol kamida 6 belgidan iborat bo'lishi kerak" },
          ]}
        >
          <Input.Password
            placeholder="Yangi parol kiriting"
            size="large"
            prefix={<Lock className={PREFIX} />}
            className={INPUT}
            autoComplete="new-password"
          />
        </Form.Item>

        {/* ⚠️ Parol yoki telefon o'zgarsa joriy parol majburiy (server ham
            tekshiradi) — begona odam ochiq qolgan sessiyadan egasini
            chiqarib yubora olmasin. */}
        <Form.Item
          noStyle
          shouldUpdate={(prev, cur) =>
            prev.password !== cur.password ||
            prev.phone_number !== cur.phone_number
          }
        >
          {({ getFieldValue }) => {
            const digits = (v?: string) => (v || "").replace(/\D/g, "");
            const phoneChanged =
              digits(getFieldValue("phone_number")).length > 3 &&
              digits(getFieldValue("phone_number")) !==
                digits(user?.phone_number);
            const needsCurrent = !!getFieldValue("password") || phoneChanged;
            return needsCurrent ? (
              <Form.Item
                label={
                  <span className={LABEL}>
                    Joriy parol
                  </span>
                }
                name="current_password"
                className="mb-4!"
                rules={[
                  {
                    required: true,
                    message: "Parol yoki telefonni o'zgartirish uchun joriy parolni kiriting",
                  },
                ]}
              >
                <Input.Password
                  placeholder="Hozirgi parolingiz"
                  size="large"
                  prefix={<Lock className={PREFIX} />}
                  className={INPUT}
                  autoComplete="current-password"
                />
              </Form.Item>
            ) : null;
          }}
        </Form.Item>

        {/* Pastki qator: kompyuterda o'ngda, och fonda; telefonda 2 ta teng tugma (48) */}
        <div className="-mx-6 mt-1 flex justify-end gap-2.5 border-t border-bp-border px-6 max-md:-mx-4 max-md:grid max-md:grid-cols-2 max-md:px-4 max-md:pt-3 md:-mb-5 md:rounded-b-xl md:bg-bp-strip md:py-4">
          <Button
            onClick={onClose}
            size="large"
            className="font-semibold! max-md:h-12! max-md:w-full"
          >
            Bekor qilish
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            size="large"
            loading={updateProfil.isPending}
            icon={<Save className="size-[18px]" />}
            className="font-semibold! shadow-bp-brand! max-md:h-12! max-md:w-full"
          >
            Saqlash
          </Button>
        </div>
      </Form>
    </Modal>
  );
};

export default memo(EditProfileModal);
