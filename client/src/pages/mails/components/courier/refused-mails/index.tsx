import { memo, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePost } from "../../../../../shared/api/hooks/usePost";
import { useDispatch } from "react-redux";
import {
  setHideSend,
  setRegionName,
} from "../../../../../shared/lib/features/regionSlice";
import { useTranslation } from "react-i18next";
import { ChevronRight, Calendar, AlertTriangle } from "../../../../../shared/ui/icons";
import { TONE_SOFT, cx } from "../../../../../shared/ui/bp";

/** Pochta kartalari: telefonda bitta ustun, planshetda 2, kompyuterda 3–4. */
const GRID =
  "grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4";
/** Karta ichidagi «Buyurtmalar / Summa» bloki. */
const IN_BOX =
  "flex flex-col gap-1.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 text-sm";

const CourierRefusedMails = () => {
  useTranslation("mails");

  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { getRejectedPostsCourier } = usePost();
  const { data, refetch, isLoading } = getRejectedPostsCourier();
  const posts = Array.isArray(data?.data) ? data?.data : [];

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        await refetch();
      } catch (err) {
        console.error("Refetch error:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [refetch]);

  const handleNavigate = (post: any) => {
    navigate(`/courier-mails/${post?.id}`);
    dispatch(setRegionName(post?.region?.name));
    dispatch(setHideSend(true));
  };

  const formatDate = (timestamp: string | number) => {
    if (!timestamp) return "-";
    return new Date(Number(timestamp)).toLocaleString("uz-UZ", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (loading || isLoading) {
    // Skelet kartalar — haqiqiy karta o'lchamida (dizayn «CourierMailsLoadingMob»).
    return (
      <div className={GRID}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="flex animate-pulse flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card max-sm:[&:nth-child(n+4)]:hidden"
          >
            <div className="flex items-start justify-between">
              <div className="size-12 rounded-[10px] bg-bp-skel" />
              <div className="h-[26px] w-24 rounded-bp-pill bg-bp-skel" />
            </div>
            <div className="h-3.5 w-[55%] rounded-md bg-bp-skel" />
            <div className="flex flex-col gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5">
              <div className="h-3 w-full rounded-md bg-bp-skel" />
              <div className="h-3 w-full rounded-md bg-bp-skel" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!posts?.length) {
    return (
      <div className="rounded-bp-card border border-bp-border bg-bp-card px-6 py-14 shadow-bp-card">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="mb-1 flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
            <AlertTriangle className="size-7" />
          </span>
          <h3 className="m-0 text-base font-bold text-bp-text">
            Rad etilgan pochtalar yo'q
          </h3>
          <p className="m-0 max-w-[300px] text-sm leading-normal text-bp-muted">
            Hozircha rad etilgan pochtalar mavjud emas
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Posts Grid */}
      <div className={GRID}>
        {posts.map((post: any) => (
          <div
            key={post?.id}
            onClick={() => handleNavigate(post)}
            className="group flex cursor-pointer flex-col gap-3 rounded-bp-card border border-bp-border bg-bp-card p-4 text-bp-text shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover"
          >
            <div className="flex items-start justify-between gap-2">
              <div className={cx("flex size-12 shrink-0 items-center justify-center rounded-[10px]", TONE_SOFT.red)}>
                <AlertTriangle className="size-6" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className={cx("inline-flex h-[26px] items-center gap-1 whitespace-nowrap rounded-bp-pill px-2.5 text-xs font-semibold", TONE_SOFT.red)}>
                  <AlertTriangle className="size-3" />
                  Rad etilgan
                </span>
                <ChevronRight className="size-[18px] shrink-0 text-bp-faint transition-transform group-hover:translate-x-0.5" />
              </div>
            </div>

            <div className="flex items-center gap-2 text-[13px] text-bp-muted tabular-nums">
              <Calendar className="size-4 shrink-0" />
              {formatDate(post?.created_at)}
            </div>

            <div className={IN_BOX}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-bp-muted">Buyurtmalar:</span>
                <span className="font-bold text-bp-text tabular-nums">{post?.order_quantity} ta</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-bp-muted">Summa:</span>
                <span className="whitespace-nowrap font-bold text-bp-text tabular-nums">
                  {new Intl.NumberFormat("uz-UZ").format(Number(post?.post_total_price) || 0)} so'm
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default memo(CourierRefusedMails);
