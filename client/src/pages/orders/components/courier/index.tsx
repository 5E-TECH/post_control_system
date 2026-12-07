import { Button } from "antd";
import { returnStageDisplay } from "../../../../shared/lib/returnStage";
import { AlertCircle } from "../../../../shared/ui/icons";
import { TONE_SOFT } from "../../../../shared/ui/bp";
import { memo, type FC } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  data: any[];
}

// «Okean» holat ohanglari (och fon + to'q yozuv).
const statusColors: Record<string, string> = {
  new: TONE_SOFT.sky,
  received: TONE_SOFT.green,
  // Server qiymatlari bo'shliq bilan keladi (Order_status enum).
  "on the road": TONE_SOFT.amber,
  on_the_road: TONE_SOFT.amber,
  waiting: TONE_SOFT.orange,
  sold: TONE_SOFT.violet,
  cancelled: TONE_SOFT.red,
  paid: TONE_SOFT.emerald,
  partly_paid: TONE_SOFT.teal,
  "cancelled (sent)": TONE_SOFT.zinc,
  cancelled_sent: TONE_SOFT.zinc,
  closed: TONE_SOFT.zinc,
};

const OrderTableComp: FC<Props> = ({ data }) => {
  const { t: st } = useTranslation("status");
  return (
    <div>
      <table className="w-full">
        <thead className="h-10 bg-bp-head text-center text-xs font-semibold uppercase text-bp-head-ink">
          <tr>
            <th>
              <div className="flex items-center gap-10 ml-10">
                <span>#</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="h-3.5 w-0.5 bg-bp-border"></div>
                <span>CUSTOMER</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="h-3.5 w-0.5 bg-bp-border"></div>
                <span>PHONE</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="h-3.5 w-0.5 bg-bp-border"></div>
                <span>ADDRESS</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="h-3.5 w-0.5 bg-bp-border"></div>
                <span>MARKET</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="h-3.5 w-0.5 bg-bp-border"></div>
                <span>STATUS</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="h-3.5 w-0.5 bg-bp-border"></div>
                <span>PRICE</span>
              </div>
            </th>
            <th>
              <div className="flex items-center gap-10">
                <div className="h-3.5 w-0.5 bg-bp-border"></div>
                <span>STOCK</span>
                <div className="h-3.5 w-0.5 bg-bp-border"></div>
              </div>
            </th>
            <th>
              <div className="flex items-center justify-center gap-30">
                <span>ACTIONS</span>
                <div className="h-3.5 w-0.5 bg-bp-border"></div>
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          {data?.map((item: any, inx: number) => (
            <tr
              key={item?.id}
              className="h-14 cursor-pointer border-t border-bp-border transition-colors hover:bg-bp-row-hover"
            >
              <td className="pl-10 text-bp-faint tabular-nums">{inx + 1}</td>
              <td className="pl-10 text-sm text-bp-text">
                {item?.customer?.name}
              </td>
              <td className="pl-10 text-sm text-bp-muted">
                {item?.customer?.phone_number}
              </td>
              <td className="pl-10 text-sm text-bp-text">
                {item?.district?.name || item?.customer?.district?.name}
              </td>
              <td className="pl-10 text-sm text-bp-muted">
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
                      className={`inline-flex h-6 items-center rounded-bp-pill px-2.5 text-xs font-semibold ${stage.tone}`}
                    >
                      {st(stage.labelKey)}
                    </span>
                  ) : (
                    <span
                      className={`inline-flex h-6 items-center rounded-bp-pill px-2.5 text-xs font-semibold ${
                        statusColors[item.status] || TONE_SOFT.neutral
                      }`}
                    >
                      {item.status.toUpperCase()}
                    </span>
                  );
                })()}
              </td>
              <td className="pl-10 text-sm text-bp-muted">
                {new Intl.NumberFormat("uz-UZ").format(item?.total_price)}
              </td>
              <td className="pl-15 text-sm text-bp-muted tabular-nums">
                {item?.items.length}
              </td>
              <td className="text-sm text-bp-muted">
                {item?.status === "sold" || item?.status === "cancelled" ? (
                  <Button>
                    <AlertCircle />
                  </Button>
                ) : (
                  <div className="flex gap-3">
                    <Button className="bg-bp-ok-soft! text-bp-ok! border-none! font-semibold hover:opacity-85">
                      Sotish
                    </Button>
                    <Button className="border-bp-danger-line! bg-transparent! text-bp-danger! font-semibold hover:bg-bp-danger-soft-hover!">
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
