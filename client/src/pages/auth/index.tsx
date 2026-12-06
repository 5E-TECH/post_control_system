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
      <div>
        <Suspensee />
      </div>
    );

  if (loadError)
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-sm text-center space-y-3">
          <p className="text-lg font-semibold text-gray-800 dark:text-white">
            Server bilan aloqa yo'q
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Internet aloqasini tekshiring yoki birozdan keyin qayta urinib
            ko'ring. Tizimdan chiqarilmadingiz.
          </p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="px-4 py-2 rounded-lg bg-[#0E7490] text-white font-medium"
          >
            Qayta urinish
          </button>
        </div>
      </div>
    );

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
