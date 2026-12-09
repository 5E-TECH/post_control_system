import { memo } from "react";
import { Outlet } from "react-router-dom";

// Investor bo'limi konteyneri — routed sahifalar shu yerda <Outlet /> orqali chiqadi.
const Investor = () => {
  return (
    <div className="px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <Outlet />
    </div>
  );
};

export default memo(Investor);
