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
 * Kirish paneli bezagi — haqiqiy pochta belgilari: forma avia-konvert
 * chegarasida, fonda esa bugungi sana bosilgan pochta muhri va to'lqinli
 * so'ndirish chiziqlari (franking). Hammasi ingichka, bir xil qalinlikdagi
 * «gravyura» chiziqlari — nuqta, yoy va emoji yo'q. Faqat ko'rinish,
 * ekran o'quvchidan yashirin.
 */

// Muhr markazi va o'lchamlari (SVG ichidagi birliklar).
const PM_C = 170;
const PM_R_OUT = 150;
const PM_R_IN = 104;
const PM_TEXT_R = 120;
const PM_BAR = 26; // sana chizig'i markazdan shuncha yuqori va past
const PM_BAR_HALF = Math.sqrt(PM_R_IN ** 2 - PM_BAR ** 2);

// So'ndirish to'lqinlari: muhrdan o'ngga 6 ta parallel sinusoida.
const WAVES = Array.from({ length: 6 }, (_, i) => {
  const y = 95 + i * 30;
  return `M335 ${y}` + " q17.5 -18 35 0" + " t35 0".repeat(21);
}).join(" ");

const pad2 = (n: number) => String(n).padStart(2, "0");

const Postmark = ({ className }: { className: string }) => {
  const now = new Date();
  const date = `${pad2(now.getDate())}.${pad2(now.getMonth() + 1)}.${now.getFullYear()}`;
  const ringPath = `M${PM_C - PM_TEXT_R} ${PM_C}a${PM_TEXT_R} ${PM_TEXT_R} 0 1 1 ${PM_TEXT_R * 2} 0a${PM_TEXT_R} ${PM_TEXT_R} 0 1 1 ${-PM_TEXT_R * 2} 0`;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1100 340"
      fill="none"
      className={`pointer-events-none absolute stroke-white ${className}`}
    >
      <defs>
        <path id="login-pm-ring" d={ringPath} />
      </defs>
      <g transform={`rotate(-5 ${PM_C} ${PM_C})`}>
        <g
          style={{ transformOrigin: `${PM_C}px ${PM_C}px`, transformBox: "view-box" }}
          className="motion-safe:animate-[bp-stamp_520ms_cubic-bezier(.2,.8,.2,1)_120ms_both]"
        >
          <g opacity={0.24}>
            <circle cx={PM_C} cy={PM_C} r={PM_R_OUT} strokeWidth={3} />
            <circle cx={PM_C} cy={PM_C} r={PM_R_IN} strokeWidth={1.5} />
            <text
              className="fill-white stroke-none text-[21px] font-extrabold"
              style={{ letterSpacing: "0.02em" }}
            >
              <textPath href="#login-pm-ring" textLength={2 * Math.PI * PM_TEXT_R - 8} lengthAdjust="spacing">
                BEEPOST · BEEPOST · BEEPOST · BEEPOST ·
              </textPath>
            </text>
            <path
              d={`M${PM_C - PM_BAR_HALF} ${PM_C - PM_BAR}H${PM_C + PM_BAR_HALF}M${PM_C - PM_BAR_HALF} ${PM_C + PM_BAR}H${PM_C + PM_BAR_HALF}`}
              strokeWidth={1.5}
            />
            <text
              x={PM_C}
              y={PM_C}
              textAnchor="middle"
              dominantBaseline="central"
              className="bp-num fill-white stroke-none text-[30px] font-extrabold"
            >
              {date}
            </text>
            {/* Mamlakat kodi — haqiqiy xalqaro muhrlardagidek sana ostida. */}
            <text
              x={PM_C}
              y={PM_C + PM_BAR + 30}
              textAnchor="middle"
              dominantBaseline="central"
              className="fill-white stroke-none text-[20px] font-extrabold"
              style={{ letterSpacing: "0.2em" }}
            >
              UZ
            </text>
            {/* Beepost qutisi — logodagi belgi, muhr ichida. */}
            <path
              transform={`translate(${PM_C} 108) scale(2) translate(-16 -16)`}
              d="M9.5 12.2 16 8.5l6.5 3.7v7.6L16 23.5l-6.5-3.7z M9.5 12.2 16 16l6.5-3.8 M16 16v7.5"
              strokeWidth={1.4}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
          <path d={WAVES} opacity={0.14} strokeWidth={2.5} strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
};

/*
 * Avia-konvert chegarasi: qahrabo va dengiz rangli qiya chiziqlar, oralig'i
 * qog'oz (karta) rangida. Tungi rejimda ikkinchi chiziq ochroq (moviy) —
 * aks holda qahrabo + to'q fon «ogohlantirish lentasi»ga o'xshab qoladi.
 */
const AIRMAIL: React.CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(-45deg, var(--bp-logo-bg) 0 13px, var(--bp-card) 13px 20px, var(--air-b) 20px 33px, var(--bp-card) 33px 40px)",
};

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
        {/* Telefonda forma ostida, planshetda pastda, kompyuterda chap ustun o'rtasida. */}
        <Postmark className="bottom-6 -left-3 h-[198px] w-[640px] md:bottom-8 md:-left-6 md:h-[253px] md:w-[820px] lg:top-1/2 lg:bottom-auto lg:left-[calc(28%-195px)] lg:h-[391px] lg:w-[1265px] lg:-translate-y-1/2" />

        <div className="relative flex items-center gap-2.5 px-1 md:gap-3 md:px-0 lg:self-start">
          <img src={logo} alt="" className="size-9 shrink-0 md:size-10 lg:size-11" />
          <strong className="text-[22px] font-extrabold tracking-[-0.01em] md:text-2xl lg:text-[26px]">Beepost</strong>
        </div>

        <div
          style={AIRMAIL}
          className="relative w-full rounded-bp-main bg-bp-card p-[7px] [--air-b:var(--bp-primary)] dark:[--air-b:#22d3ee] shadow-[0_30px_80px_rgba(2,20,35,0.35)] md:w-[480px] md:max-w-full lg:w-[440px] lg:justify-self-end"
        >
          <div className="rounded-[7px] bg-bp-card px-5 pt-6 pb-5 text-bp-text md:px-8 md:pt-8 md:pb-7 lg:py-9">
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
      </div>
    </>
  );
};

export default React.memo(Login);
