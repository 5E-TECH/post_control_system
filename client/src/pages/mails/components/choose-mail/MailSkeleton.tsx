import { memo } from "react";

const MailSkeleton = () => {
  return (
    <div className="w-full mt-6">
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] md:gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="flex animate-pulse flex-col gap-3.5 rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card"
          >
            <div className="h-[38px] w-[38px] rounded-[10px] bg-bp-skel"></div>
            <div className="h-4 w-3/5 rounded-md bg-bp-skel"></div>
            <div className="h-[60px] w-full rounded-bp-in bg-bp-skel"></div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default memo(MailSkeleton);
