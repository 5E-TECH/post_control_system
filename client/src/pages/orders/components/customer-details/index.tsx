import { memo, useEffect } from "react";
import { useOrder } from "../../../../shared/api/hooks/useOrder";
import { Pagination, type PaginationProps } from "antd";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { useParamsHook } from "../../../../shared/hooks/useParams";
import TableSkeleton from "../ordersTabelSkeleton/ordersTableSkeleton";
import { useTranslation } from "react-i18next";
import { setCustomers } from "../../../../shared/lib/features/customerSlice";
import { Card, TABLE, cx } from "../../../../shared/ui/bp";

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
    <Card className="flex w-full flex-col overflow-hidden">
      <h1 className="m-0 border-b border-bp-border px-5 py-4 text-base font-bold tracking-[-0.02em] text-bp-text">
        {t("customerDetails.title")}
      </h1>

      <div className={TABLE.wrap}>
      <table className={TABLE.table}>
        <thead>
          <tr className={TABLE.headRow}>
            <th className={TABLE.th}>
              {t("customerDetails.table.customerName")}
            </th>
            <th className={TABLE.th}>
              {t("customerDetails.table.phoneNumber")}
            </th>
            <th className={TABLE.th}>
              {t("customerDetails.table.district")}
            </th>
            <th className={cx(TABLE.th, "text-right")}>
              {t("customerDetails.table.total")}
            </th>
            <th className={TABLE.th}>
              {t("customerDetails.table.comment")}
            </th>
          </tr>
        </thead>
        {isLoading ? (
          <TableSkeleton rows={10} columns={5} />
        ) : (
          <tbody>
            {myNewOrders?.map((order: any) => (
              <tr key={order?.id} className={TABLE.row}>
                <td
                  className={cx("data-cell", TABLE.td)}
                  data-cell="ISMI"
                >
                  <span className="font-semibold text-bp-text">
                    {order?.customer?.name}
                  </span>
                </td>
                <td
                  className={cx("data-cell", TABLE.td)}
                  data-cell="TELEFON RAQAMI"
                >
                  <span className="whitespace-nowrap text-bp-muted bp-num">
                    {order?.customer?.phone_number.replace(
                      /^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/,
                      "+$1 $2 $3 $4 $5"
                    )}
                  </span>
                </td>
                <td
                  className={cx("data-cell", TABLE.td)}
                  data-cell="TUMANI"
                >
                  <span className="text-bp-text">
                    {order?.district?.name || order?.customer?.district?.name}
                  </span>
                </td>

                <td
                  className={cx("data-cell", TABLE.td, TABLE.num)}
                  data-cell="SUMMA"
                >
                  <span className="font-semibold text-bp-text">
                    {new Intl.NumberFormat("uz-UZ").format(order?.total_price)}{" "}
                    <span className="text-xs font-medium text-bp-muted">uzs</span>
                  </span>
                </td>

                <td
                  className={cx("data-cell", TABLE.td)}
                  data-cell="IZOH"
                >
                  <span className="text-bp-muted">
                    {order?.comment ? order?.comment : t("noComment")}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        )}
      </table>
      </div>

      <div className="flex justify-center border-t border-bp-border px-4 py-3.5">
        <Pagination
          showSizeChanger
          current={page}
          total={total}
          pageSize={limit}
          onChange={onChange}
          className="bp-num [&_.ant-pagination-item-active]:bg-bp-primary! [&_.ant-pagination-item-active]:border-bp-primary! [&_.ant-pagination-item-active_a]:text-white!"
        />
      </div>
    </Card>
  );
};

export default memo(CustomerDetails);
