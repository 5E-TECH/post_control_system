import { memo, useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePost, post } from "../../../../../shared/api/hooks/usePost";
import { useTranslation } from "react-i18next";
import { MapPin, Package, ChevronRight, Sparkles, Search } from "../../../../../shared/ui/icons";
import { IconTile, TONE_SOFT, cx } from "../../../../../shared/ui/bp";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../../../../../shared/api";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../../app/store";

/** Viloyat kartalari: kompyuter/planshetda 230px dan, telefonda bitta ustun. */
const GRID =
  "grid grid-cols-1 gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] md:gap-4";
/** Karta ichidagi «Buyurtmalar / Summa» bloki. */
const IN_BOX =
  "flex flex-col gap-1.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 text-[13px]";
const STAT_PILL_BASE =
  "inline-flex h-8 items-center gap-1 rounded-bp-pill px-3 tabular-nums";
const STAT_PILL = cx(STAT_PILL_BASE, "bg-bp-sub text-bp-text");

const TodayMails = () => {
  useTranslation("mails");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const role = useSelector((state: RootState) => state.roleSlice.role);
  const canSeePrice = role === "superadmin" || role === "admin";
  const { getAllPosts } = usePost();
  const { data, refetch, isLoading } = getAllPosts("new");
  const posts = Array.isArray(data?.data) ? data?.data : [];

  // Prefetch post data on hover
  const prefetchPost = useCallback((postId: string) => {
    queryClient.prefetchQuery({
      queryKey: [post, postId, "", undefined],
      queryFn: () => api.get(`post/orders/${postId}`).then((res) => res.data),
      staleTime: 1000 * 60 * 3,
    });
  }, [queryClient]);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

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
    // Skelet kartalar — haqiqiy karta o'lchamida (sahifa sakramaydi).
    return (
      <div className={GRID}>
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="flex animate-pulse flex-col gap-3.5 rounded-bp-card border border-bp-border bg-bp-card p-4 shadow-bp-card max-md:[&:nth-child(n+4)]:hidden"
          >
            <div className="flex items-center gap-2">
              <div className="size-[38px] shrink-0 rounded-[10px] bg-bp-skel" />
              <div className="h-[22px] w-[72px] rounded-bp-pill bg-bp-skel" />
            </div>
            <div className="h-4 w-3/5 rounded-md bg-bp-skel" />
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
      <div className="rounded-bp-card border border-bp-border bg-bp-card px-5 py-10 shadow-bp-card md:px-6 md:py-16">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
            <Package className="size-7" />
          </span>
          <h3 className="m-0 text-base font-bold text-bp-text">
            Yangi pochtalar yo'q
          </h3>
          <p className="m-0 max-w-md leading-normal text-bp-muted">
            Hozircha jo'natilishi kerak bo'lgan pochtalar mavjud emas
          </p>
        </div>
      </div>
    );
  }

  // Viloyat nomi bo'yicha qidiruv (client-side — barcha postlar bir martada
  // yuklanadi, shuning uchun darhol filtrlaymiz).
  const query = search.trim().toLowerCase();
  const filteredPosts = query
    ? posts.filter((p: any) =>
        (p?.region?.name || "").toLowerCase().includes(query),
      )
    : posts;

  // Calculate totals (qidiruv natijasi bo'yicha)
  const totalOrders = filteredPosts.reduce((sum: number, p: any) => sum + (Number(p.order_quantity) || 0), 0);
  const totalPrice = filteredPosts.reduce((sum: number, p: any) => sum + (Number(p.post_total_price) || 0), 0);

  return (
    <div className="flex flex-col gap-4">
      {/* Qidiruv + jami (kompyuterda bir qatorda: qidiruv chapda, jami o'ngda) */}
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
        {/* Qidiruv */}
        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-bp-faint md:size-4" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Viloyat nomi bo'yicha qidirish..."
            className="h-11 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-base text-bp-text placeholder:text-bp-faint outline-none transition hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring md:h-10 md:text-sm"
          />
        </div>

        {/* Stats - simplified */}
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className={STAT_PILL}>
            <span className="font-bold text-bp-text">{filteredPosts.length}</span> viloyat
          </span>
          <span className={STAT_PILL}>
            <span className="font-bold text-bp-text">{totalOrders}</span> buyurtma
          </span>
          {canSeePrice && (
            <span className={cx(STAT_PILL_BASE, TONE_SOFT.emerald)}>
              <span className="font-bold">{totalPrice.toLocaleString()}</span> so'm
            </span>
          )}
        </div>
      </div>

      {filteredPosts.length === 0 ? (
        <div className="px-6 py-14">
          <div className="flex flex-col items-center gap-2.5 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
              <Search className="size-7" />
            </span>
            <p className="m-0 text-bp-muted">
              "{search}" bo'yicha viloyat topilmadi
            </p>
          </div>
        </div>
      ) : (
      /* Posts Grid */
      <div className={GRID}>
        {filteredPosts.map((post: any) => (
          <div
            key={post?.id}
            onMouseEnter={() => prefetchPost(post?.id)}
            onClick={() =>
              navigate(`/mails/${post?.id}`, {
                state: { regionName: post?.region?.name },
              })
            }
            className="group grid cursor-pointer grid-cols-[38px_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-3 rounded-bp-card border border-bp-border bg-bp-card px-4 py-3.5 text-bp-text shadow-bp-card transition hover:border-bp-focus hover:shadow-bp-hover md:flex md:flex-col md:items-stretch md:gap-3.5 md:p-4"
          >
            {/* Telefonda sarlavha qatori: belgi · nom · «Yangi» · chevron (dizayn «CoreMailsMob») */}
            <div className="contents md:flex md:items-center md:gap-2">
              <IconTile icon={<MapPin />} tone="emerald" className="col-start-1 row-start-1" />
              <div className="col-start-3 row-start-1 flex items-center gap-2.5 md:contents">
                <span className={cx("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-bp-pill px-2 text-xs font-semibold md:h-[22px]", TONE_SOFT.emerald)}>
                  <Sparkles className="size-3" />
                  Yangi
                </span>
                <ChevronRight className="size-[18px] shrink-0 text-bp-faint transition-transform group-hover:translate-x-0.5 md:ml-auto md:size-4" />
              </div>
            </div>

            <h3 className="col-start-2 row-start-1 m-0 truncate text-base font-bold tracking-[-0.01em] text-bp-text">
              {post?.region?.name}
            </h3>

            <div className={cx(IN_BOX, "col-span-3 row-start-2")}>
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
      )}
    </div>
  );
};

export default memo(TodayMails);
