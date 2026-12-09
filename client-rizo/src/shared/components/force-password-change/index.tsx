import { memo } from "react";
import { Form, Input, message } from "antd";
import { useProfile } from "../../api/hooks/useProfile";
import { useSignOut } from "../../../pages/profile/service/LogOut";
import { Button, IconTile } from "../../ui/bp";
import { Lock, LockKeyhole, LogOut, ShieldCheck } from "../../ui/icons";

/**
 * «YANGI PAROL O'RNATING» — birinchi kirishda majburiy ekran.
 *
 * Parolni admin (yoki market, bot) qo'ygan: foydalanuvchi o'zinikini
 * qo'ymaguncha server boshqa API'ni yopadi (`JwtGuard`, 403
 * `PASSWORD_CHANGE_REQUIRED`), `Auth` esa boshqa sahifani ko'rsatmaydi —
 * shu ekran yoki chiqish.
 *
 * Joriy parol so'raladi: server `PATCH user/self` da parolni faqat joriy
 * parol bilan almashtiradi (ochiq qolgan sessiyadan begona odam egasini
 * chiqarib yubora olmasin).
 */

const LABEL = "text-[13px] font-semibold text-bp-text";
const INPUT = "max-md:h-11!";
const PREFIX = "mr-1.5 size-4 text-bp-faint";

interface Values {
  current_password: string;
  password: string;
  confirm: string;
}

interface Props {
  /** Parol saqlangach — chaqiruvchi cheklovni olib, ishni davom ettiradi. */
  onDone: () => void;
}

const apiErrorText = (error: unknown) => {
  const msg = (error as { response?: { data?: { message?: unknown } } })
    ?.response?.data?.message;
  if (typeof msg === "string") return msg;
  if (Array.isArray(msg)) return msg.join(", ");
  return "Parolni saqlab bo'lmadi, qayta urinib ko'ring";
};

const ForcePasswordChange = ({ onDone }: Props) => {
  const [form] = Form.useForm<Values>();
  const { updateProfil } = useProfile();
  const { mutate: signOut, isPending: signingOut } = useSignOut();

  const submit = async ({ current_password, password }: Values) => {
    try {
      await updateProfil.mutateAsync({
        id: "",
        data: { current_password, password },
      });
      message.success("Yangi parol saqlandi");
      onDone();
    } catch (error) {
      message.error(apiErrorText(error));
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bp-page px-4 pt-4 pb-6 text-bp-text md:items-center md:justify-center md:p-6">
      <div className="flex flex-1 flex-col md:w-[440px] md:max-w-full md:flex-none md:rounded-bp-card md:border md:border-bp-border md:bg-bp-card md:shadow-bp-card">
        <div className="flex items-start gap-3 border-b border-bp-border px-1 pt-2 pb-4 md:px-6 md:pt-6">
          <IconTile icon={<LockKeyhole />} tone="amber" size="lg" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-lg font-bold leading-snug tracking-[-0.01em] text-bp-text">
              Yangi parol o'rnating
            </h1>
            <p className="m-0 text-[13px] leading-[1.5] text-bp-muted">
              Hozirgi parolingizni administrator bergan. Davom etish uchun
              faqat o'zingiz biladigan yangi parol o'rnating.
            </p>
          </div>
        </div>

        {/* Padding o'ramada: antd `.ant-form` uslubi Tailwind klasslarini bosadi. */}
        <div className="flex flex-1 flex-col px-1 pt-4 md:flex-none md:px-6 md:pb-6">
        <Form
          form={form}
          layout="vertical"
          onFinish={submit}
          requiredMark={false}
          className="flex! flex-1! flex-col!"
        >
          <Form.Item
            label={<span className={LABEL}>Hozirgi parol</span>}
            name="current_password"
            className="mb-4!"
            rules={[{ required: true, message: "Hozirgi parolni kiriting" }]}
          >
            <Input.Password
              size="large"
              placeholder="Administrator bergan parol"
              prefix={<Lock className={PREFIX} />}
              className={INPUT}
              autoComplete="current-password"
              autoFocus
            />
          </Form.Item>

          <Form.Item
            label={<span className={LABEL}>Yangi parol</span>}
            name="password"
            className="mb-4!"
            dependencies={["current_password"]}
            rules={[
              { required: true, message: "Yangi parolni kiriting" },
              { min: 6, message: "Parol kamida 6 belgidan iborat bo'lishi kerak" },
              ({ getFieldValue }) => ({
                validator: (_, value) =>
                  !value || value !== getFieldValue("current_password")
                    ? Promise.resolve()
                    : Promise.reject(
                        new Error("Yangi parol hozirgisidan farq qilishi kerak"),
                      ),
              }),
            ]}
          >
            <Input.Password
              size="large"
              placeholder="Kamida 6 belgi"
              prefix={<Lock className={PREFIX} />}
              className={INPUT}
              autoComplete="new-password"
            />
          </Form.Item>

          <Form.Item
            label={<span className={LABEL}>Yangi parolni takrorlang</span>}
            name="confirm"
            className="mb-5!"
            dependencies={["password"]}
            rules={[
              { required: true, message: "Yangi parolni takrorlang" },
              ({ getFieldValue }) => ({
                validator: (_, value) =>
                  !value || value === getFieldValue("password")
                    ? Promise.resolve()
                    : Promise.reject(new Error("Parollar mos kelmadi")),
              }),
            ]}
          >
            <Input.Password
              size="large"
              placeholder="Yangi parol"
              prefix={<Lock className={PREFIX} />}
              className={INPUT}
              autoComplete="new-password"
            />
          </Form.Item>

          {/* Telefonda tugmalar pastda, kompyuterda karta ichida. */}
          <div className="mt-auto flex flex-col gap-2.5 md:mt-0">
            <Button
              type="submit"
              variant="primary"
              disabled={updateProfil.isPending}
              className="h-12 w-full text-[15px] [&_svg]:size-[18px]"
            >
              <ShieldCheck />
              {updateProfil.isPending ? "Saqlanmoqda…" : "Parolni saqlash"}
            </Button>
            <Button
              variant="ghost"
              disabled={signingOut}
              onClick={() => signOut()}
              className="h-11 w-full"
            >
              <LogOut />
              Chiqish
            </Button>
          </div>
        </Form>
        </div>
      </div>
    </div>
  );
};

export default memo(ForcePasswordChange);
