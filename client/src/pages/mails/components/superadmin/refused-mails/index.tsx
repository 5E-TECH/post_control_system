import { memo, useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePost, post } from "../../../../../shared/api/hooks/usePost";
import { useTranslation } from "react-i18next";
import { ChevronRight, AlertTriangle, User } from "../../../../../shared/ui/icons";
import { IconTile, TONE_SOFT, cx } from "../../../../../shared/ui/bp";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../../../../../shared/api";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";

/** Viloyat kartalari: kompyuter/planshetda 230px dan, telefonda bitta ustun. */
const GRID =
  "grid grid-cols-1 gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] md:gap-4";

const RefusedMails = () => {
  useTranslation("mails");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const role = useSelector((state: RootState) => state.roleSlice.role);
  const canSeePrice = role === "superadmin" || role === "admin";
  const { getAllPosts } = usePost();
  const { data, refetch, isLoading } = getAllPosts("rejected");
  const posts = Array.isArray(data?.data) ? data?.data : [];

  // Prefetch post data on hover
  const prefetchPost = useCallback((postId: string) => {
    queryClient.prefetchQuery({
      queryKey: [post, "rejected", postId],
      queryFn: () => api.get(`post/orders/rejected/${postId}`).then((res) => res.data),
      staleTime: 1000 * 60 * 3,
    });
  }, [queryClient]);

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

  if (loading || isLoading) {
    // Skelet kartalar — haqiqiy karta o'lchamida (dizayn «MailsRefusedLoad»).
    return (
      <div className={GRID}>
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="flex animate-pulse flex-col gap-3.5 rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card max-md:[&:nth-child(n+4)]:hidden"
          >
            <div className="flex items-center gap-2">
              <div className="size-[38px] shrink-0 rounded-[10px] bg-bp-skel" />
              <div className="h-[22px] w-[92px] rounded-bp-pill bg-bp-skel" />
            </div>
            <div className="h-4 w-3/5 rounded-md bg-bp-skel" />
            <div className="h-[30px] w-full rounded-bp-in bg-bp-skel" />
            <div className="flex flex-col gap-2 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5">
              <div className="h-2.5 w-full rounded-md bg-bp-skel" />
              <div className="h-2.5 w-full rounded-md bg-bp-skel" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!posts?.length) {
    return (
      <div className="px-6 py-14">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
            <AlertTriangle className="size-7" />
          </span>
          <h3 className="m-0 text-base font-bold text-bp-text">
            Rad etilgan pochtalar yo'q
          </h3>
          <p className="m-0 max-w-md leading-normal text-bp-muted">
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
            onMouseEnter={() => prefetchPost(post?.id)}
            onClick={() =>
              navigate(`/mails/refused/mails/${post?.id}`, {
                state: { regionName: post?.region?.name },
              })
            }
            className="group flex cursor-pointer flex-col gap-3.5 rounded-bp-card border border-bp-border bg-bp-card p-4 text-bp-text shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover"
          >
            <div className="flex items-center gap-2">
              <IconTile icon={<AlertTriangle />} tone="red" />
              <div className="contents">
                <span className={cx("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold md:h-[22px]", TONE_SOFT.red)}>
                  <AlertTriangle className="size-3" />
                  Rad etilgan
                </span>
                <ChevronRight className="ml-auto size-[18px] shrink-0 text-bp-faint transition-transform group-hover:translate-x-0.5 md:size-4" />
              </div>
            </div>

            <h3 className="m-0 truncate text-base font-bold tracking-[-0.01em] text-bp-text">
              {post?.region?.name}
            </h3>

            {post?.courier?.name && (
              <div className="flex items-center gap-2 rounded-bp-in bg-bp-sub px-2.5 py-1.5 text-[13px] font-medium text-bp-text">
                <User className="size-3.5 shrink-0 text-bp-muted" />
                <span className="truncate">{post.courier.name}</span>
              </div>
            )}

            <div className="mt-auto flex flex-col gap-1.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-bp-muted">Buyurtmalar:</span>
                <span className="font-bold text-bp-text tabular-nums">{post?.order_quantity} ta</span>
              </div>
              {canSeePrice && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-bp-muted">Summa:</span>
                  <span className="whitespace-nowrap font-bold text-bp-text tabular-nums">
                    {new Intl.NumberFormat("uz-UZ").format(Number(post?.post_total_price) || 0)} so'm
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default memo(RefusedMails);
