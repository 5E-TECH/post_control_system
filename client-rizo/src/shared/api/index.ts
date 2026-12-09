import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { BASE_URL } from "../const";
import { getDeviceId } from "../lib/device";
import {
    isPasswordChangeRequired,
    notifyPasswordChangeRequired,
} from "./password-change";

export const api = axios.create({
    baseURL: BASE_URL,
    withCredentials: true,
    paramsSerializer: {
        indexes: null  // Creates ?status=paid&status=sold instead of status[0]=paid
    }
})

// Track refresh state to prevent multiple simultaneous refresh requests
let isRefreshing = false;
let failedQueue: Array<{
    resolve: (token: string) => void;
    reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
    failedQueue.forEach(({ resolve, reject }) => {
        if (token) {
            resolve(token);
        } else {
            reject(error);
        }
    });
    failedQueue = [];
};

api.interceptors.request.use((config) => {
    const token = localStorage.getItem("x-auth-token")

    if (token) {
        config.headers.Authorization = `Bearer ${token}`
    }
    // Barqaror qurilma-ID — audit-log har bir amalда qaysi qurilmadan
    // qilinganini yozib borishi uchun (backend metadata.device_id).
    config.headers["X-Device-Id"] = getDeviceId()
    return config
})

/**
 * 401 -> `user/refresh` -> qayta urinish. Muvaffaqiyatsiz bo'lsa: tokenlar
 * tozalanadi va foydalanuvchi login sahifasiga chiqariladi.
 *
 * Bloklash: `JwtGuard` foydalanuvchi holatini bazadan tekshiradi (30 soniya
 * kesh), `user/refresh` esa market darvozasidan (`isMarketUsable`) ham
 * o'tadi. Bloklangan foydalanuvchi birinchi 401 dayoq shu blok orqali
 * tashqariga chiqariladi.
 */
/**
 * Kirish sahifasi — ilova `/admin/` ostida ishlaydi (vite `base`).
 *
 * ⚠️ Avval `window.location.href = "/login"` edi: bu ilovadan TASHQARIDAGI
 * `/login` manziliga olib chiqardi (oq yoki "topilmadi" sahifa), foydalanuvchi
 * kirish sahifasini o'zi qidirib topishi kerak edi (audit client-8).
 */
export const LOGIN_URL = `${import.meta.env.BASE_URL || "/"}login`;

const redirectToLogin = () => {
    localStorage.removeItem("x-auth-token");
    localStorage.removeItem("refresh_token_expires_at");
    window.location.href = LOGIN_URL;
};

/**
 * Kirish so'rovlarining o'zi. Ularning 401 javobi "token eskirdi" EMAS,
 * balki "parol/Telegram tasdiqlanmadi" degani — refresh va login'ga
 * yo'naltirish ularga qo'llanmaydi, xato chaqiruvchiga qaytadi.
 *
 * ⚠️ `user/telegram/signin` avval bu ro'yxatda yo'q edi: Telegram'ga hali
 * bog'lanmagan do'kon 401 olganda interceptor refresh'ga urinib, keyin
 * `/login` ga otib yuborardi — bot ichidagi "telefon + parol" formasi
 * hech qachon ko'rinmasdi (audit client-6).
 */
const AUTH_ENDPOINTS = ['user/refresh', 'user/signin', 'user/telegram/signin'];
const isAuthEndpoint = (url?: string) =>
    !!url && AUTH_ENDPOINTS.some((p) => url.includes(p));

api.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
        const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
        const status = error.response?.status;

        if (isAuthEndpoint(originalRequest?.url)) {
            return Promise.reject(error);
        }

        // Parolni admin qo'ygan — yangi parol o'rnatilmaguncha server boshqa
        // so'rovlarni yopadi. Sessiya tirik: chiqarib yuborilmaydi, `Auth`
        // «Yangi parol o'rnating» ekranini ochadi.
        if (isPasswordChangeRequired(status, error.response?.data)) {
            notifyPasswordChangeRequired();
            return Promise.reject(error);
        }

        // Only attempt refresh for 401 errors on non-auth requests
        if (
            status === 401 &&
            originalRequest &&
            !originalRequest._retry
        ) {
            if (isRefreshing) {
                // If already refreshing, queue this request
                return new Promise<string>((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                }).then((token) => {
                    originalRequest.headers.Authorization = `Bearer ${token}`;
                    return api(originalRequest);
                });
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                const response = await axios.post(
                    `${BASE_URL}user/refresh`,
                    {},
                    {
                        withCredentials: true,
                        headers: { "X-Device-Id": getDeviceId() },
                    }
                );

                const newToken = response.data?.data?.access_token;
                if (!newToken) {
                    throw new Error('No access token in refresh response');
                }

                localStorage.setItem("x-auth-token", newToken);
                originalRequest.headers.Authorization = `Bearer ${newToken}`;

                processQueue(null, newToken);
                return api(originalRequest);
            } catch (refreshError) {
                processQueue(refreshError, null);
                redirectToLogin();
                return Promise.reject(refreshError);
            } finally {
                isRefreshing = false;
            }
        }

        // For non-401 errors or already retried requests, reject normally
        if (status === 401) {
            redirectToLogin();
        }

        return Promise.reject(error);
    }
);
