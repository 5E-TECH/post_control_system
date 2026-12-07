import { memo } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { Bell, Camera, ChevronRight } from "../../ui/icons";
import type { RootState } from "../../../app/store";
import { useExtraCost } from "../../api/hooks/useExtraCost";

/**
 * KURYERGA QAROR HAQIDA XABAR — banner.
 *
 * ⚠️ NEGA BANNER, TELEGRAM EMAS. Tizimda kuryerga Telegram orqali xabar
 * yuborishning hech qanday yo'li YO'Q: `users.telegram_id` faqat MARKET va
 * OPERATOR rollari uchun to'ldiriladi (kod boshqa rollarni ochiq rad etadi),
 * WebSocket gateway esa amalda o'lik (server hech qachon emit qilmaydi,
 * frontendda `socket.io-client` o'rnatilmagan ham).
 *
 * Shu sababli kuryer qarorni bilishining YAGONA ishonchli yo'li — u kuniga
 * bir necha marta ochadigan ekranlarda ko'rinadigan belgi.
 *
 * Banner `seen_by_courier_at` bilan boshqariladi: kuryer so'rovlar sahifasini
 * ochsa, u yopiladi va qayta chiqmaydi.
 */
const ExtraCostDecisionBanner = () => {
  const navigate = useNavigate();
  const role = useSelector((s: RootState) => s.roleSlice.role);
  const { getCourierCounts } = useExtraCost();

  const { data } = getCourierCounts(role === "courier");
  const unseen = Number(data?.unseen ?? 0);
  const needProof = Number(data?.awaiting_proof ?? 0);

  if (role !== "courier" || (unseen <= 0 && needProof <= 0)) return null;

  /**
   * ⚠️ ISBOT TALABI BIRINCHI O'RINDA.
   *
   * Ko'rilmagan qaror — shunchaki xabar. Isbot biriktirmaslik esa PUL
   * YO'QOTISH: so'rov marketga umuman yuborilmaydi va 24 soatdan keyin
   * bekor bo'ladi. Shuning uchun ikkalasi bir vaqtda bo'lsa, bannerda
   * isbot haqidagi matn ko'rsatiladi.
   */
  const urgent = needProof > 0;

  return (
    <button
      type="button"
      onClick={() => navigate("/my-extra-cost")}
      className={`bp-focus flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-bp-in border px-3.5 py-3 text-left transition-colors ${
        urgent
          ? "border-orange-600 bg-orange-100 text-orange-700 hover:bg-orange-200/60 dark:border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:bg-orange-500/25"
          : "border-amber-600 bg-amber-100 text-amber-800 hover:bg-amber-200/60 dark:border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-bp-card">
          {urgent ? (
            <Camera className="size-[18px]" />
          ) : (
            <Bell className="size-[18px]" />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="text-sm font-semibold">
            {urgent
              ? `${needProof} ta xarajatga isbot biriktirish kerak`
              : `${unseen} ta qo'shimcha xarajat so'rovingiz bo'yicha qaror bor`}
          </div>
          <div className="text-xs">
            {urgent
              ? "Biriktirilmasa 24 soatdan keyin bekor bo'ladi"
              : "Ko'rish uchun bosing"}
          </div>
        </div>
      </div>
      <ChevronRight className="size-[18px] shrink-0" />
    </button>
  );
};

export default memo(ExtraCostDecisionBanner);
