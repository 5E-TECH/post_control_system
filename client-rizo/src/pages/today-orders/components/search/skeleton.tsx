import { memo } from "react";

/**
 * «Bugungi buyurtmalar» yuklanayotganda — statistika kartalari va jadval
 * qatorlari o'lchamidagi skelet (sahifa yuklangach sakramaydi).
 * `stats` — nechta statistika kartasi (0 — umuman yo'q).
 */
const Skeleton = ({ stats = 0 }: { stats?: number }) => {
  return (
    <div aria-busy="true" className="flex flex-col gap-4 md:gap-5">
      {stats > 0 && (
        <div
          aria-hidden="true"
          className={`grid grid-cols-2 gap-2.5 md:gap-4 ${stats > 2 ? "lg:grid-cols-3" : ""}`}
        >
          {[...Array(stats)].map((_, i) => (
            <div
              key={i}
              className={`flex animate-pulse flex-wrap items-center gap-x-3 gap-y-2.5 rounded-bp-card border border-bp-border bg-bp-card p-3.5 shadow-bp-card md:flex-nowrap md:gap-3.5 md:px-[18px] md:py-4 lg:p-[18px] ${
                i === 2 ? "col-span-2 lg:col-span-1" : ""
              }`}
            >
              <span className="size-[38px] shrink-0 rounded-[10px] bg-bp-skel md:size-11" />
              <span className="flex flex-[1_1_110px] flex-col gap-2">
                <span className="h-3 w-1/2 rounded-md bg-bp-skel" />
                <span className="h-5 w-3/4 rounded-lg bg-bp-skel" />
              </span>
            </div>
          ))}
        </div>
      )}

      <div
        aria-hidden="true"
        className="animate-pulse overflow-hidden rounded-bp-card border border-bp-border bg-bp-card shadow-bp-card"
      >
        <div className="hidden h-10 bg-bp-head md:block" />
        {[...Array(8)].map((_, i) => (
          <div key={i} className="border-t border-bp-border max-md:first:border-t-0">
            {/* kompyuter / planshet — jadval qatori */}
            <div className="hidden h-14 items-center gap-4 px-4 md:flex">
              <span className="h-3 w-[18px] rounded-md bg-bp-skel" />
              <span className="flex flex-1 items-center gap-2.5">
                <span className="size-8 rounded-bp-seg bg-bp-skel" />
                <span className="h-3 w-[120px] rounded-md bg-bp-skel" />
              </span>
              <span className="h-3 w-[130px] rounded-md bg-bp-skel" />
              <span className="h-3 w-[100px] rounded-md bg-bp-skel" />
              <span className="h-[22px] w-14 rounded-full bg-bp-skel" />
              <span className="size-4 rounded bg-bp-skel" />
            </div>
            {/* telefon — karta */}
            <div className="flex flex-col gap-3 px-4 py-3.5 md:hidden">
              <span className="flex items-center gap-3">
                <span className="size-[38px] shrink-0 rounded-[10px] bg-bp-skel" />
                <span className="flex flex-1 flex-col gap-2">
                  <span className="h-3.5 w-[55%] rounded-md bg-bp-skel" />
                  <span className="h-3 w-[42%] rounded-md bg-bp-skel" />
                </span>
              </span>
              <span className="flex justify-between pl-[50px]">
                <span className="h-6 w-14 rounded-full bg-bp-skel" />
                <span className="h-3.5 w-24 rounded-md bg-bp-skel" />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default memo(Skeleton);
