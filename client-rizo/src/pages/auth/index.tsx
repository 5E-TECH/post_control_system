import { memo, useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Navigate, Outlet } from "react-router-dom";
import type { RootState } from "../../app/store";
import { api } from "../../shared/api";
import { buildAdminPath } from "../../shared/const";
import {
  setTarif,
  setToken,
  setUserData,
} from "../../shared/lib/features/login/authSlice";
import { setId, setRegion, setRole, setName, setMarketId } from "../../shared/lib/features/roleSlice";
import Suspensee from "../../shared/ui/Suspensee";
import { Button } from "../../shared/ui/bp";
import { RefreshCw, WifiOff } from "../../shared/ui/icons";
import ForcePasswordChange from "../../shared/components/force-password-change";
import { PASSWORD_CHANGE_EVENT } from "../../shared/api/password-change";
const Auth = () => {
  const dispatch = useDispatch();
  const token = useSelector((state: RootState) => state.authSlice.token);
  const isTelegramSession = useSelector(
    (state: RootState) => state.authSlice.isTelegramSession
  );
  const [loading, setLoading] = useState(true);
  const [valid, setValid] = useState(false);
  // Server/tarmoq xatosi (token emas) — foydalanuvchi chiqarib yuborilmaydi.
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Parolni admin qo'ygan — o'zinikini qo'ymaguncha boshqa sahifa yo'q
  // (server ham boshqa API'ni yopadi: FEATURE_FORCE_PASSWORD_CHANGE).
  const [mustChangePassword, setMustChangePassword] = useState(false);

  // Sessiya davomida admin parolni reset qilsa — interceptor xabar beradi.
  useEffect(() => {
    const onRequired = () => setMustChangePassword(true);
    window.addEventListener(PASSWORD_CHANGE_EVENT, onRequired);
    return () => window.removeEventListener(PASSWORD_CHANGE_EVENT, onRequired);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(false);
    api
      .get("user/profile") // 🔑 backendda token tekshirish
      .then((res) => {
        setValid(true); // token to‘g‘ri bo‘lsa
        setMustChangePassword(res?.data?.data?.must_change_password === true);
        dispatch(setRole(res.data.data.role));
        dispatch(setId(res.data.data.id));
        dispatch(setName(res.data.data.name));
        {
          res?.data?.data?.role === "market" &&
            dispatch(setTarif(res?.data?.data?.default_tariff));
        }
        {
          res?.data?.data?.role === "market" &&
            dispatch(
              setUserData({
                name: res?.data?.data?.name,
                phone_number: res?.data?.data?.phone_number,
                require_operator_phone: res?.data?.data?.require_operator_phone || false,
                default_operator_phone: res?.data?.data?.default_operator_phone || "",
                secondary_operator_phone: res?.data?.data?.secondary_operator_phone || "",
                // Qo'shimcha xarajat nazorati — bu ro'yxat OQ RO'YXAT: bu
                // yerda sanab o'tilmagan maydon reduxga UMUMAN tushmaydi.
                extra_cost_proof_required:
                  res?.data?.data?.extra_cost_proof_required || false,
                extra_cost_auto_approve_under: Number(
                  res?.data?.data?.extra_cost_auto_approve_under || 0,
                ),
              }),
            );
        }
        {
          res?.data?.data?.region?.name
            ? dispatch(setRegion(res?.data?.data?.region?.name))
            : "";
        }
        // Operator uchun market_id va market ma'lumotlarini saqlash
        if (res?.data?.data?.market_id) {
          dispatch(setMarketId(res.data.data.market_id));
          // Operator uchun market ning require_operator_phone sozlamasini saqlash
          if (res?.data?.data?.market) {
            dispatch(
              setUserData({
                name: res.data.data.market.name,
                phone_number: res.data.data.market.phone_number,
                require_operator_phone: res.data.data.market.require_operator_phone || false,
                default_operator_phone: res.data.data.market.default_operator_phone || "",
                secondary_operator_phone: res.data.data.market.secondary_operator_phone || "",
                extra_cost_proof_required:
                  res.data.data.market.extra_cost_proof_required || false,
                extra_cost_auto_approve_under: Number(
                  res.data.data.market.extra_cost_auto_approve_under || 0,
                ),
              }),
            );
          }
        }
      })
      .catch((err) => {
        /**
         * ⚠️ FAQAT "token yaroqsiz" bo'lsa chiqarib yuboriladi.
         *
         * Avval HAR QANDAY xato (server qayta ishga tushayotgani, internet
         * bir lahza uzilgani, 500) tokenni o'chirib, login sahifasiga
         * otardi: har deploy paytida hamma qayta parol kiritardi, parolini
         * unutgan kuryer esa ishlay olmay qolardi (audit client-9).
         * 401 ni interceptor o'zi hal qiladi (refresh yoki login).
         */
        const status = err?.response?.status;
        if (status === 401 || status === 403) {
          dispatch(setToken(null));
          setValid(false);
        } else {
          setLoadError(true);
        }
      })
      .finally(() => setLoading(false));
  }, [token, dispatch, attempt]);

  if (loading)
    return (
      <div className="min-h-dvh bg-bp-page">
        <Suspensee />
      </div>
    );

  if (loadError)
    return (
      <div className="flex min-h-dvh flex-col bg-bp-page px-4 pt-4 pb-6 text-bp-text md:items-center md:justify-center md:p-6">
        {/* Telefonda tugma pastda, kompyuter/planshetda karta ichida (dizayn). */}
        <div className="flex flex-1 flex-col gap-4 md:w-[400px] md:max-w-full md:flex-none md:items-center md:gap-0 md:rounded-bp-card md:border md:border-bp-border md:bg-bp-card md:px-8 md:pt-9 md:pb-8 md:shadow-bp-card">
          <div className="flex flex-1 items-center md:flex-none">
            <div className="flex w-full flex-col items-center gap-3 rounded-bp-card border border-bp-border bg-bp-card px-5 pt-8 pb-7 text-center shadow-bp-card md:border-0 md:bg-transparent md:p-0 md:shadow-none">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-bp-warn-soft text-bp-warn">
                <WifiOff className="size-[26px]" />
              </span>
              <p className="m-0 mt-1 text-lg font-bold tracking-[-0.01em]">
                Server bilan aloqa yo'q
              </p>
              <p className="m-0 text-sm leading-[1.55] text-bp-muted">
                Internet aloqasini tekshiring yoki birozdan keyin qayta urinib
                ko'ring. Tizimdan chiqarilmadingiz.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            onClick={() => setAttempt((n) => n + 1)}
            className="md:mt-5 max-md:h-12 max-md:w-full max-md:px-5 max-md:text-[15px] max-md:[&_svg]:size-[18px]"
          >
            <RefreshCw />
            Qayta urinish
          </Button>
        </div>
      </div>
    );

  if (valid && mustChangePassword)
    return <ForcePasswordChange onDone={() => setMustChangePassword(false)} />;

  // Telegram WebApp session: foydalanuvchi faqat buyurtma yaratish sahifasini
  // ko'rishi mumkin. URL'ni qo'lda o'zgartirib boshqa sahifalarga kirib bo'lmaydi.
  if (valid && isTelegramSession) {
    return <Navigate replace to={buildAdminPath("authtelegram")} />;
  }

  return valid ? (
    <Outlet />
  ) : (
    <Navigate replace to={buildAdminPath("login")} />
  );
};
// test

export default memo(Auth);
