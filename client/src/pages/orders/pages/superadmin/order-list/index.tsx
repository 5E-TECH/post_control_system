import { memo, useEffect } from "react";
import Filter from "../../../components/filter";
import OrderView from "../../../components/order-view";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";
import { togglePermission } from "../../../../../shared/lib/features/add-order-permission";
import { useTranslation } from "react-i18next";
import { ShoppingBag } from "../../../../../shared/ui/icons";
import { PageHeader } from "../../../../../shared/ui/bp";

const OrderList = () => {
  const { t } = useTranslation("orderList");
  const permission = useSelector(
    (state: RootState) => state.togglePermission.value
  );

  const dispatch = useDispatch();
  useEffect(() => {
    return () => {
      dispatch(togglePermission(false));
    };
  }, [dispatch]);

  useEffect(() => {
    return () => {
      localStorage.removeItem("market");
      localStorage.removeItem("customer");
    };
  }, []);

  return !permission ? (
    <div className="flex flex-col gap-4 lg:gap-5">
      <PageHeader icon={<ShoppingBag />} title={t("title")} />
      <div>
        <Filter />
      </div>
      <OrderView />
    </div>
  ) : (
    <div className="flex justify-center items-center h-[65vh]">
      <div className="text-bp-danger text-lg font-semibold mt-5 text-[25px]">
        {t("noPermission")}
      </div>
    </div>
  );
};

export default memo(OrderList);
