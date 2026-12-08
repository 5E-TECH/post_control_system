/**
 * SKANER OVOZLARI — muvaffaqiyat (beep) va xato.
 *
 * ⚠️ NEGA UMUMIY. Avval har skaner o'z `new Audio(...)` nusxasini
 * yaratardi va ovoz faqat o'sha hook ichida chalinardi. Bekor pochtani
 * marketga topshirish sahifasida market QR'i (`useMarketQrScanner`)
 * o'qilganda esa ovoz umuman yo'q edi: xodim skaner o'qidimi-yo'qmi
 * ekranga qarab bilishi kerak edi. Ovoz bitta joyda — har qanday sahifa
 * `playScanSuccess` / `playScanError` ni chaqira oladi.
 *
 * Fayllar `public/sound/` da; modul yuklanganda oldindan yuklanadi
 * (birinchi skanda kechikmasin).
 */

const BASE_URL = import.meta.env.BASE_URL || "/";

const preload = (file: string, volume: number): HTMLAudioElement | null => {
  if (typeof window === "undefined" || typeof Audio === "undefined") {
    return null;
  }
  try {
    const audio = new Audio(`${BASE_URL}sound/${file}`);
    audio.volume = volume;
    audio.load();
    return audio;
  } catch {
    return null;
  }
};

const successAudio = preload("beep.mp3", 0.7);
const errorAudio = preload("error.mp3", 1.0);

const play = (audio: HTMLAudioElement | null) => {
  if (!audio) return;
  try {
    // Ketma-ket skanda oldingi ovoz tugashini kutmasdan boshidan chalinadi.
    audio.currentTime = 0;
    // Brauzer avtoplayni bloklasa — jim o'tadi, skan to'xtamaydi.
    void audio.play().catch(() => {});
  } catch {
    /* ovoz — yordamchi signal, xatosi skanni buzmasin */
  }
};

/** Skan qabul qilindi. */
export const playScanSuccess = () => play(successAudio);

/** Skan rad etildi yoki xato. */
export const playScanError = () => play(errorAudio);
