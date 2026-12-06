import { memo, useEffect } from "react";
import { useOrder } from "../../../../shared/api/hooks/useOrder";
import { Pagination, type PaginationProps } from "antd";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { useParamsHook } from "../../../../shared/hooks/useParams";
import TableSkeleton from "../ordersTabelSkeleton/ordersTableSkeleton";
import { useTranslation } from "react-i18next";
import { setCustomers } from "../../../../shared/lib/features/customerSlice";

const CustomerDetails = () => {
  const { t } = useTranslation("createOrder");
  const { getOrderByMarket, getMarketsByMyNewOrders } = useOrder();
  const user = useSelector((state: RootState) => state.roleSlice);
  const role = user.role;

  const market = JSON.parse(localStorage.getItem("market") ?? "null");
  const marketId = market?.id;

  // URL’dan page olish
  const { getParam, setParam, removeParam } = useParamsHook();
  const page = Number(getParam("page") || 1);
  const limit = Number(getParam("limit") || 10);
  const { data, isLoading } =
    role === "superadmin" || role === "admin" || role === "registrator"
      ? getOrderByMarket(marketId, { page, limit })
      : getMarketsByMyNewOrders({ page, limit });

  const myNewOrders = data?.data?.data || [];
  const total = data?.data?.total || 0;

  const dispatch = useDispatch();

  useEffect(() => {
    if (myNewOrders?.length) {
      const formatted = myNewOrders.map((order: any) => ({
        phone_number: order.customer?.phone_number,
        name: order.customer?.name,
      }));
      dispatch(setCustomers(formatted));
    }
  }, [myNewOrders]);

  // Pagination onChange
  const onChange: PaginationProps["onChange"] = (newPage, limit) => {
    if (newPage === 1) {
      removeParam("page");
    } else {
      setParam("page", newPage);
    }

    if (limit === 10) {
      removeParam("limit");
    } else {
      setParam("limit", limit);
    }
  };

  return (
    <div className="w-full flex flex-col gap-5 py-5 rounded-md bg-[#ffffff] dark:bg-[#312D48] shadow-lg">
      <h1 className="px-5 font-medium text-[#0F2233E5] text-[18px] dark:text-[#E6F1F7E5]">
        {t("customerDetails.title")}
      </h1>

      <table>
        <thead className="bg-[#F6F7FB] dark:bg-[#17384F]">
          <tr>
            <th className="w-[308px] h-[56px] font-medium text-[13px] pl-[20px] text-left">
              <div className="flex items-center justify-between pr-[21px]">
                {t("customerDetails.table.customerName")}
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
              </div>
            </th>
            <th className="w-[308px] h-[56px] font-medium text-[13px] pl-[20px] text-left">
              <div className="flex items-center justify-between pr-[21px]">
                {t("customerDetails.table.phoneNumber")}
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
              </div>
            </th>
            <th className="w-[308px] h-[56px] font-medium text-[13px] pl-[20px] text-left">
              <div className="flex items-center justify-between pr-[21px]">
                {t("customerDetails.table.district")}
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
              </div>
            </th>
            <th className="w-[308px] h-[56px] font-medium text-[13px] pl-[20px] text-left">
              <div className="flex items-center justify-between pr-[21px]">
                {t("customerDetails.table.total")}
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
              </div>
            </th>
            <th className="w-[308px] h-[56px] font-medium text-[13px] pl-[20px] text-left">
              <div className="flex items-center justify-between pr-[21px]">
                {t("customerDetails.table.comment")}
                <div className="w-[2px] h-[14px] bg-[#0F22331F] dark:bg-[#2E6383]"></div>
              </div>
            </th>
          </tr>
        </thead>
        {isLoading ? (
          <TableSkeleton rows={10} columns={5} />
        ) : (
          <tbody>
            {myNewOrders?.map((order: any) => (
              <tr key={order?.id}>
                <td
                  className="data-cell w-[254px] h-[56px] pl-[20px] text-left"
                  data-cell="ISMI"
                >
                  <div className="flex items-center gap-4">
                    <span className="font-medium text-[15px] text-[#0F2233E5] dark:text-[#C5D8E4]">
                      {order?.customer?.name}
                    </span>
                  </div>
                </td>
                <td
                  className="data-cell w-[254px] h-[56px] pl-[20px] text-left"
                  data-cell="TELEFON RAQAMI"
                >
                  <span className="font-normal text-[15px] text-[#0F2233B2] dark:text-[#B1ADC7]">
                    {order?.customer?.phone_number.replace(
                      /^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/,
                      "+$1 $2 $3 $4 $5"
                    )}
                  </span>
                </td>
                <td
                  className="data-cell w-[254px] h-[56px] pl-[20px] text-left"
                  data-cell="TUMANI"
                >
                  <span className="font-normal text-[15px] text-[#0F2233E5] dark:text-[#C5D8E4]">
                    {order?.district?.name || order?.customer?.district?.name}
                  </span>
                </td>

                <td
                  className="data-cell w-[254px] h-[56px] pl-[20px] text-left"
                  data-cell="SUMMA"
                >
                  <span className="font-normal text-[15px] text-[#0F2233E5] dark:text-[#C5D8E4]">
                    {new Intl.NumberFormat("uz-UZ").format(order?.total_price)}{" "}
                    uzs
                  </span>
                </td>

                <td
                  className="data-cell w-[254px] h-[56px] pl-[20px] text-left"
                  data-cell="IZOH"
                >
                  <span className="font-normal text-[15px] text-[#0F2233E5] dark:text-[#C5D8E4]">
                    {order?.comment ? order?.comment : t("noComment")}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        )}
      </table>

      <div className="flex justify-center">
        <Pagination
          showSizeChanger
          current={page}
          total={total}
          pageSize={limit}
          onChange={onChange}
        />
      </div>
    </div>
  );
};

export default memo(CustomerDetails);
