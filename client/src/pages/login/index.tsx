import { Button, Input, message } from "antd";
import React, { useEffect, useState, type FC } from "react";

import logo from "../../shared/assets/logo.svg";
import { AlertCircle, Eye, EyeOff, Lock, Phone } from "../../shared/ui/icons";

import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { setToken, setTelegramSession } from "../../shared/lib/features/login/authSlice";
import type { ILogin } from "../../shared/types/typesLogin";
import { useLogin } from "../../shared/api/hooks/useLogin";

import { Formik, Form, Field, ErrorMessage, type FormikProps } from "formik";
import * as yup from "yup";

import { useNetworkState, usePrevious } from "@uidotdev/usehooks";
import { useTranslation } from "react-i18next";
import { buildAdminPath, MESSAGE_CONFIG } from "../../shared/const/index";

message.config(MESSAGE_CONFIG);

/*
 * «Okean» kirish paneli bezagi: nozik to'r, nuqtali yo'nalishlar va qahrabo
 * nuqtalar (dizayn: okean.py → kirish sahifasi). Faqat ko'rinish, ekran
 * o'quvchidan yashirin. Kompyuterda yo'nalishlar pastki chiziq va forma
 * atrofida — chap ustundagi yozuv ustiga tushmaydi.
 */
type Pt = [number, number];

const buildArt = (w: number, h: number, pts: Pt[], links: Pt[]) => {
  let grid = "";
  for (let x = 0; x <= w; x += 60) grid += `M${x} 0V${h} `;
  for (let y = 0; y <= h; y += 60) grid += `M0 ${y}H${w} `;
  const routes = links
    .map(([a, b]) => {
      const [x0, y0] = pts[a];
      const [x1, y1] = pts[b];
      return `M${x0} ${y0} Q${(x0 + x1) / 2} ${Math.min(y0, y1) - 60} ${x1} ${y1}`;
    })
    .join(" ");
  const dots = pts
    .map(([x, y]) => `M${x - 5} ${y}a5 5 0 1 0 10 0a5 5 0 1 0 -10 0z`)
    .join(" ");
  return { w, h, grid, routes, dots };
};

const ART_DESKTOP = buildArt(
  1440,
  900,
  [[90, 820], [330, 790], [600, 840], [800, 650], [1060, 760], [1360, 560], [1180, 110], [820, 170], [700, 80]],
  [[0, 1], [1, 2], [2, 4], [2, 3], [3, 4], [4, 5], [3, 7], [7, 6], [6, 5], [7, 8]],
);

// Planshet va telefon: nuqtalar ekranning pastki yarmida (forma orqasi va osti).
const PT_SMALL: Pt[] = [[120, 760], [380, 610], [620, 700], [840, 470], [1080, 560], [1320, 300], [980, 160], [560, 230], [260, 330]];
const LINKS_SMALL: Pt[] = [[0, 1], [1, 2], [2, 4], [1, 3], [3, 4], [4, 5], [3, 6], [6, 5], [3, 7], [7, 8], [8, 1]];
const scaledArt = (w: number, h: number) =>
  buildArt(
    w,
    h,
    PT_SMALL.map(([x, y]): Pt => [Math.round((x * w) / 1440), Math.round(h * (0.5 + y / 1800))]),
    LINKS_SMALL,
  );
const ART_TABLET = scaledArt(768, 1024);
const ART_PHONE = scaledArt(390, 960);

const LoginArt = ({ art, className }: { art: ReturnType<typeof buildArt>; className: string }) => (
  <svg
    aria-hidden="true"
    viewBox={`0 0 ${art.w} ${art.h}`}
    preserveAspectRatio="xMidYMid slice"
    fill="none"
    className={`pointer-events-none absolute inset-0 size-full stroke-white ${className}`}
  >
    <path d={art.grid} strokeOpacity={0.06} />
    <path d={art.routes} strokeOpacity={0.35} strokeWidth={2} strokeDasharray="2 12" strokeLinecap="round" />
    <path d={art.dots} stroke="none" className="fill-[var(--bp-logo-bg)]" />
  </svg>
);

/** Maydon: 50 px, 15 px yozuv (telefonda 16), chapda belgi. */
const FIELD_CLS =
  "h-[50px]! rounded-bp-ctl! px-3.5! text-[15px]! font-medium! max-md:text-base! [&_.ant-input-prefix]:me-2.5!";
/** Parolni ko'rsatish tugmasi: 38 px (telefonda 44 px) bosish maydoni. */
const PW_EYE =
  "[&_.ant-input-password-icon]:flex [&_.ant-input-password-icon]:size-[38px] [&_.ant-input-password-icon]:-me-1.5 [&_.ant-input-password-icon]:cursor-pointer [&_.ant-input-password-icon]:items-center [&_.ant-input-password-icon]:justify-center [&_.ant-input-password-icon]:rounded-bp-ctl [&_.ant-input-password-icon]:text-bp-muted [&_.ant-input-password-icon]:hover:text-bp-text max-md:[&_.ant-input-password-icon]:size-11 max-md:[&_.ant-input-password-icon]:-me-2.5";
const FIELD_ERR =
  "mt-1.5 flex items-start gap-1.5 text-[13px] leading-[1.4] font-medium text-bp-danger";
const NET_BANNER =
  "rounded-bp-ctl px-[22px] py-2.5 text-center text-sm font-semibold text-white shadow-bp-pop";

const Login: FC = () => {
  const { t } = useTranslation("login");

  const validationSchema = yup.object().shape({
    // phone_number Formik state-da +998901234567 shaklida saqlanadi,
    // shu uchun regex bilan tekshirilyapti:
    phone_number: yup
      .string()
      .required(t("required.phone_number"))
      .matches(/^\+998\d{9}$/, t("invalid.phone_number")),
    password: yup
      .string()
      .required(t("required.password"))
      .min(4, t("invalid.password_length")),
  });

  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { signinUser } = useLogin();

  const [showOnline, setShowOnline] = useState(false);

  const network = useNetworkState();
  const prevOnline = usePrevious(network.online);

  useEffect(() => {
    // faqat offline bo'lganidan keyin online bo'lsa ko'rsat
    if (prevOnline === false && network.online === true) {
      setShowOnline(true);
      const timer = setTimeout(() => {
        setShowOnline(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [network.online, prevOnline]);

  // Default qiymatni +998 bilan boshlash foydalanuvchiga qulay:
  const initialValues: ILogin = {
    phone_number: "+998", // UI-da mask bilan ko'rinadi
    password: "",
  };

  const onFinish = (values: ILogin, { setSubmitting }: any) => {
    // values.phone_number shu yerda +998901234567 formatida bo'lishi kerak
    signinUser.mutate(values, {
      onSuccess: (res) => {
        dispatch(setToken(res?.data?.data));
        dispatch(setTelegramSession(false));
        if (res?.data?.data?.refresh_token_expires_at) {
          localStorage.setItem("refresh_token_expires_at", String(res.data.data.refresh_token_expires_at));
        }
        navigate(buildAdminPath());
        setSubmitting(false);
      },
      onError: (err: any) => {
        const errorMsg =
          err?.response?.data?.error?.message ||
          err?.response?.data?.message;
        let errorDesc: string;

        switch (errorMsg) {
          case "Phone number or password incorrect":
            errorDesc = "Telefon raqam yoki parol noto'g'ri";
            break;
          case "You have been blocked by superadmin":
            errorDesc = "Siz superadmin tomonidan bloklangansiz";
            break;
          default:
            errorDesc = err?.message === "Network Error"
              ? "Serverga ulanib bo'lmadi. Internet aloqangizni tekshiring"
              : `Server xatosi: ${errorMsg || err?.message || "Noma'lum xato"}`;
            break;
        }

        message.error(errorDesc);
        setSubmitting(false);
      },
    });
  };

  return (
    <>
      <div className="fixed top-6 left-1/2 z-50 w-max max-w-[calc(100%-32px)] -translate-x-1/2 max-md:top-4">
        {!network.online ? (
          <div className={`${NET_BANNER} bg-bp-danger-fill`}>
            {t("offline")}
          </div>
        ) : (
          showOnline && (
            <div className={`${NET_BANNER} bg-green-600`}>
              {t("online")}
            </div>
          )
        )}
      </div>

      <div className="bp-hero relative flex min-h-dvh flex-col gap-7 overflow-hidden px-4 pt-8 pb-6 md:items-center md:justify-center md:gap-10 md:px-16 md:py-14 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14 lg:px-20">
        <LoginArt art={ART_PHONE} className="md:hidden" />
        <LoginArt art={ART_TABLET} className="hidden md:block lg:hidden" />
        <LoginArt art={ART_DESKTOP} className="hidden lg:block" />

        <div className="relative flex items-center gap-2.5 px-1 md:gap-3 md:px-0">
          <img src={logo} alt="" className="size-9 shrink-0 md:size-10 lg:size-11" />
          <strong className="text-[22px] font-extrabold tracking-[-0.01em] md:text-2xl lg:text-[26px]">Beepost</strong>
        </div>

        <div className="relative w-full rounded-[20px] bg-bp-card px-5 pt-7 pb-5 text-bp-text shadow-[0_30px_80px_rgba(2,20,35,0.35)] md:w-[480px] md:max-w-full md:px-9 md:pt-9 md:pb-7 lg:w-[440px] lg:justify-self-end lg:py-10">
          <Formik
            initialValues={initialValues}
            validationSchema={validationSchema}
            onSubmit={onFinish}
            enableReinitialize={false}>
            {({ handleSubmit, isSubmitting }: FormikProps<ILogin>) => (
              <Form onSubmit={handleSubmit} className="flex flex-col gap-[18px]">
                <div>
                  <p className="m-0 text-[22px] leading-tight font-extrabold tracking-[-0.01em] md:text-[26px]">{t("welcome_message")}</p>
                </div>

                {/* Phone number */}
                {/* Phone number */}
                <div className="flex flex-col">
                  <Field name="phone_number">
                    {({ field, form }: any) => (
                      <Input
                        {...field}
                        size="large"
                        placeholder="+998 90 123 45 67"
                        prefix={<Phone className="size-[18px] text-bp-faint" />}
                        className={FIELD_CLS}
                        value={(function () {
                          if (!field.value) return "+998 ";
                          let digits = field.value.replace(/\D/g, "");
                          if (digits.startsWith("998")) {
                            digits = digits.slice(3);
                          }

                          let formatted = "+998 ";
                          if (digits.length > 0) {
                            formatted += digits
                              .replace(
                                /(\d{2})(\d{0,3})(\d{0,2})(\d{0,2}).*/,
                                (_: any, a: any, b: any, c: any, d: any) =>
                                  [a, b, c, d].filter(Boolean).join(" ")
                              )
                              .trim();
                          }
                          return formatted;
                        })()}
                        onChange={(e) => {
                          let val = e.target.value.replace(/\D/g, ""); // faqat raqamlar
                          if (val.startsWith("998")) {
                            val = val.slice(3);
                          }
                          form.setFieldValue("phone_number", "+998" + val);
                        }}
                      />
                    )}
                  </Field>

                  <ErrorMessage name="phone_number">
                    {(msg) => (
                      <div className={FIELD_ERR}>
                        <AlertCircle className="mt-px size-4 shrink-0" />
                        {msg}
                      </div>
                    )}
                  </ErrorMessage>
                </div>

                {/* Password */}
                <div className="flex flex-col">
                  <Field
                    as={Input.Password}
                    name="password"
                    size="large"
                    placeholder={t("placeholder.password")}
                    prefix={<Lock className="size-[18px] text-bp-faint" />}
                    iconRender={(visible: boolean) => (
                      <span>
                        {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                      </span>
                    )}
                    className={`${FIELD_CLS} ${PW_EYE}`}
                  />
                  <ErrorMessage name="password">
                    {(msg) => (
                      <div className={FIELD_ERR}>
                        <AlertCircle className="mt-px size-4 shrink-0" />
                        {msg}
                      </div>
                    )}
                  </ErrorMessage>
                </div>

                <Button
                  loading={signinUser.isPending || isSubmitting}
                  type="primary"
                  htmlType="submit"
                  size="large"
                  className="mt-1 h-[50px]! w-full rounded-bp-ctl! text-base! font-semibold! shadow-bp-brand!">
                  {t("button.submit")}
                </Button>
              </Form>
            )}
          </Formik>
        </div>
      </div>
    </>
  );
};

export default React.memo(Login);
