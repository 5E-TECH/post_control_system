import { Button } from "antd";
import { returnStageDisplay } from "../../../../shared/lib/returnStage";
import { AlertCircle } from "../../../../shared/ui/icons";
import { memo, type FC } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  data: any[];
}

const statusColors: Record<string, string> = {
  new: "bg-blue-500",
  received: "bg-green-500",
  // Server qiymatlari bo'shliq bilan keladi (Order_status enum).
  "on the road": "bg-yellow-500",
  on_the_road: "bg-yellow-500",
  waiting: "bg-orange-500",
  sold: "bg-purple-500",
  cancelled: "bg-red-500",
  paid: "bg-cyan-500",
  partly_paid: "bg-pink-500",
  "cancelled (sent)": "bg-gray-500",
  cancelled_sent: "bg-gray-500",
  closed: "bg-black",
};

const OrderTableComp: FC<Props> = ({ data }) => {
  const { t: st } = useTranslation("status");
  return (
    <div>
      <table className="w-full">
        <thead className="bg-[#f6f7fb] h-[56px] text-[13px] text-[#0F2233E5] text-center dark:bg-[#17384F] dark:text-[#E6F1F7E5]">
          <tr>
            <th>
              <div className="flex items-center gap-10 ml-10">
                <span>#</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
                <span>CUSTOMER</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
                <span>PHONE</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
                <span>ADDRESS</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
                <span>MARKET</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
                <span>STATUS</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
                <span>PRICE</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
                <span>STOCK</span>
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
              </div>
            </th>
            <th>
              <div className="flex items-center justify-center gap-30">
                <span>ACTIONS</span>
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          {data?.map((item: any, inx: number) => (
            <tr
              key={item?.id}
              className="h-[56px] hover:bg-[#f6f7fb] dark:hover:bg-[#17384F] cursor-pointer"
            >
              <td className="pl-10">{inx + 1}</td>
              <td className="pl-10 text-[#0F2233E5] text-[15px] dark:text-[#C5D8E4]">
                {item?.customer?.name}
              </td>
              <td className="pl-10 text-[#0F2233B2] text-[15px] dark:text-[#C5D8E4]">
                {item?.customer?.phone_number}
              </td>
              <td className="pl-10 text-[#0F2233E5] text-[15px] dark:text-[#C5D8E4]">
                {item?.district?.name || item?.customer?.district?.name}
              </td>
              <td className="pl-10 text-[#0F2233B2] text-[15px] dark:text-[#C5D8E4]">
                {item?.market?.name}
              </td>
              <td className="pl-10">
                {/* ⚠️ Bekor-qaytarish zanjirida XOM status yarim haqiqat:
                    `cancelled (sent)` "yo'lda" degan ma'noni beradi, holbuki
                    posilka markazda bo'lishi mumkin. Kuryer o'z posilkasining
                    markazga yetib kelganini SHU yorliqdan ko'radi. */}
                {(() => {
                  const stage = returnStageDisplay(item);
                  return stage ? (
                    <span
                      title={st(stage.titleKey)}
                      className={`rounded-2xl px-3 py-2 text-[13px] font-semibold ${stage.tone}`}
                    >
                      {st(stage.labelKey)}
                    </span>
                  ) : (
                    <span
                      className={`py-2 px-3 rounded-2xl text-[13px] text-white ${
                        statusColors[item.status] || "bg-slate-400"
                      }`}
                    >
                      {item.status.toUpperCase()}
                    </span>
                  );
                })()}
              </td>
              <td className="pl-10 text-[#0F2233B2] text-[15px] dark:text-[#C5D8E4]">
                {new Intl.NumberFormat("uz-UZ").format(item?.total_price)}
              </td>
              <td className="pl-15 text-[#0F2233B2] text-[15px] dark:text-[#C5D8E4]">
                {item?.items.length}
              </td>
              <td className="text-[#0F2233B2] text-[15px] dark:text-[#C5D8E4]">
                {item?.status === "sold" || item?.status === "cancelled" ? (
                  <Button>
                    <AlertCircle />
                  </Button>
                ) : (
                  <div className="flex gap-3">
                    <Button className="bg-[var(--color-bg-sy)]! text-[#ffffff]! border-none! hover:opacity-80">
                      Sotish
                    </Button>
                    <Button className="bg-red-500! text-[#ffffff]! border-none! hover:opacity-80">
                      Bekor qilish
                    </Button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default memo(OrderTableComp);
