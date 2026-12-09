import { memo, useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Outlet } from "react-router-dom";
import type { RootState } from "../../../app/store";
import { api } from "../../../shared/api";
import {
  setId,
  setRole,
  setName,
  setMarketId,
} from "../../../shared/lib/features/roleSlice";
import Suspensee from "../../../shared/ui/Suspensee";
import { setTarif } from "../../../shared/lib/features/login/authSlice";
import { Card, TONE_SOFT, cx } from "../../../shared/ui/bp";
import { AlertCircle } from "../../../shared/ui/icons";
import ForcePasswordChange from "../../../shared/components/force-password-change";
import { PASSWORD_CHANGE_EVENT } from "../../../shared/api/password-change";

const AuthTelegram = () => {
  const dispatch = useDispatch();
  const token = useSelector((state: RootState) => state.authSlice.token);

  const [loading, setLoading] = useState(true);
  const [valid, setValid] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Bot ichida telefon + parol bilan kirilgan va parolni admin bergan
  // bo'lsa (Telegram orqali avtomatik kirishda bu holat bo'lmaydi).
  const [mustChangePassword, setMustChangePassword] = useState(false);

  useEffect(() => {
    const onRequired = () => setMustChangePassword(true);
    window.addEventListener(PASSWORD_CHANGE_EVENT, onRequired);
    return () => window.removeEventListener(PASSWORD_CHANGE_EVENT, onRequired);
  }, []);

  useEffect(() => {
    if (!token) {
      setErrorMsg(
        "Tokeningiz topilmadi. Iltimos, bot WebApp tugmasi orqali qayta oching."
      );
      setLoading(false);
      return;
    }

    api
      .get("user/profile")
      .then((res) => {
        const data = res?.data?.data;
        setValid(true);
        setMustChangePassword(data?.must_change_password === true);
        if (data?.default_tariff) dispatch(setTarif(data.default_tariff));
        if (data?.role) dispatch(setRole(data.role));
        if (data?.id) dispatch(setId(data.id));
        if (data?.name) dispatch(setName(data.name));
        if (data?.market_id) dispatch(setMarketId(data.market_id));
      })
      .catch((err) => {
        const message =
          err?.response?.data?.error?.message ||
          err?.response?.data?.message ||
          "Sessiya tekshiruvi amalga oshmadi. Qaytadan urinib ko'ring.";
        setErrorMsg(message);
        setValid(false);
      })
      .finally(() => setLoading(false));
  }, [token, dispatch]);

  if (loading) return <Suspensee />;

  if (valid && mustChangePassword)
    return <ForcePasswordChange onDone={() => setMustChangePassword(false)} />;

  if (valid) return <Outlet />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-bp-page px-4 py-6 text-bp-text">
      <Card className="flex w-full max-w-md flex-col items-center gap-2.5 px-5.5 py-8 text-center">
        <span
          aria-hidden="true"
          className={cx(
            "mb-1.5 flex size-14 shrink-0 items-center justify-center rounded-bp-pill [&_svg]:size-[26px]",
            TONE_SOFT.red,
          )}
        >
          <AlertCircle />
        </span>
        <h2 className="m-0 text-xl font-bold tracking-[-0.02em] text-bp-text">Kirish amalga oshmadi</h2>
        <p className="m-0 text-sm leading-relaxed text-bp-muted">
          {errorMsg || "Iltimos, botga qaytib qayta ochishga urinib ko'ring."}
        </p>
      </Card>
    </div>
  );
};

export default memo(AuthTelegram);
