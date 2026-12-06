import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Trophy,
  Medal,
  Crown,
  Flame,
  TrendingUp,
  Star,
  ChevronDown,
  ChevronUp,
} from "../../ui/icons";
import { Button, Card, EmptyState, TONE_SOFT, type Tone } from "../../ui/bp";

interface LeaderboardItem {
  id?: string;
  name: string;
  totalOrders: number;
  successfulOrders: number;
  successRate: number;
}

interface LeaderboardProps {
  title: string;
  data: LeaderboardItem[];
  type: "markets" | "couriers" | "operators";
  showPodium?: boolean;
  currentUserId?: string | null;
}

// Podium ranglari: halqa (avatar chegarasi), o'rin belgisi va shohsupa bloki
const PODIUM_COLORS = {
  gold: {
    ring: "border-yellow-500",
    badge: "bg-yellow-500",
    block: "bg-amber-200 text-yellow-600 dark:bg-yellow-500/20 dark:text-yellow-400",
  },
  silver: {
    ring: "border-zinc-400",
    badge: "bg-zinc-400",
    block: "bg-zinc-200 text-zinc-500 dark:bg-zinc-400/20 dark:text-zinc-300",
  },
  bronze: {
    ring: "border-orange-700",
    badge: "bg-orange-700",
    block: "bg-orange-200 text-orange-700 dark:bg-orange-600/20 dark:text-orange-400",
  },
};

// Avatar ranglari (och fon + to'q harf)
const AVATAR_COLORS: string[] = (
  ["violet", "blue", "green", "orange", "violet", "teal", "rose", "amber"] as Tone[]
).map((tone) => TONE_SOFT[tone]);

// Ism qisqartirish (avatar uchun)
const getInitials = (name: string) => {
  if (!name) return "?";
  const words = name.trim().split(" ");
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
};

// Podium Card - Top 3 uchun
const PodiumCard = memo(
  ({
    item,
    position,
    isCurrentUser,
  }: {
    item: LeaderboardItem;
    position: 1 | 2 | 3;
    isCurrentUser?: boolean;
  }) => {
    const { t } = useTranslation(["dashboard"]);
    const colorKey =
      position === 1 ? "gold" : position === 2 ? "silver" : "bronze";
    const colors = PODIUM_COLORS[colorKey];
    const avatarColor = AVATAR_COLORS[position % AVATAR_COLORS.length];

    // Podium balandligi
    const podiumHeight =
      position === 1 ? "h-[104px] sm:h-[120px]" : position === 2 ? "h-[72px] sm:h-[88px]" : "h-14 sm:h-[68px]";
    const cardOrder = position === 1 ? "order-2" : position === 2 ? "order-1" : "order-3";
    const cardMarginTop = position === 1 ? "mt-0" : position === 2 ? "mt-6 sm:mt-8" : "mt-10 sm:mt-12";

    return (
      <div
        className={`flex flex-col items-center gap-1 ${cardOrder} ${cardMarginTop} flex-1 min-w-0`}
      >
        {/* Crown for #1 */}
        {position === 1 && (
          <div>
            <Crown className="size-6 sm:size-[26px] text-yellow-500" />
          </div>
        )}

        {/* Avatar */}
        <div className="relative mb-1">
          <div
            className={`
              size-12 sm:size-14 rounded-full
              ${avatarColor}
              flex items-center justify-center
              font-bold text-sm sm:text-base
              border-[3px] ${colors.ring}
            `}
          >
            {getInitials(item.name)}
          </div>
          {/* Medal badge */}
          <div
            className={`
              absolute -bottom-1 -right-1
              size-5 sm:size-[22px] rounded-full
              ${colors.badge}
              flex items-center justify-center
              text-white font-bold text-[11px]
              ring-2 ring-bp-card
            `}
          >
            {position}
          </div>
        </div>

        {/* "Bu siz" badge */}
        {isCurrentUser && (
          <div className="px-2 py-px bg-blue-600 text-white text-[10px] font-bold rounded-full">
            Bu siz!
          </div>
        )}

        {/* Ism */}
        <p
          className={`m-0 font-semibold text-center text-xs sm:text-[13px] max-w-full truncate ${isCurrentUser ? "text-blue-700 dark:text-blue-300" : "text-bp-text"}`}
          title={item.name}
        >
          {item.name}
        </p>

        {/* Success rate */}
        <div className="flex items-center gap-1">
          <TrendingUp className="size-3 sm:size-3.5 text-bp-ok" />
          <span className="text-bp-ok font-bold text-xs sm:text-[13px]">
            {item.successRate}%
          </span>
        </div>

        {/* Stats */}
        <div className="text-[11px] text-bp-muted text-center tabular-nums">
          {item.successfulOrders}/{item.totalOrders} {t("ordersShort")}
        </div>

        {/* Podium */}
        <div
          className={`
            w-full ${podiumHeight} mt-1.5
            ${colors.block}
            rounded-t-bp-in
            flex items-center justify-center
          `}
        >
          {position === 1 && (
            <Trophy className="size-[22px] sm:size-6" />
          )}
          {position === 2 && (
            <Medal className="size-[22px] sm:size-6" />
          )}
          {position === 3 && (
            <Star className="size-[22px] sm:size-6" />
          )}
        </div>
      </div>
    );
  }
);

// Oddiy ro'yxat elementi (4-10 o'rinlar uchun)
const LeaderboardRow = memo(
  ({
    item,
    position,
    isExpanded,
    isCurrentUser,
  }: {
    item: LeaderboardItem;
    position: number;
    isExpanded?: boolean;
    isCurrentUser?: boolean;
  }) => {
    const { t } = useTranslation(["dashboard"]);
    const avatarColor = AVATAR_COLORS[position % AVATAR_COLORS.length];

    // Animatsiya uchun delay
    const animationDelay = `${(position - 4) * 100}ms`;

    return (
      <div
        className={`
          flex items-center gap-2.5 sm:gap-3 px-2.5 py-2.5 sm:px-3 sm:py-[9px]
          rounded-bp-in
          transition-colors duration-300
          ${isCurrentUser
            ? "bg-blue-100 dark:bg-blue-500/15 border-2 border-blue-600 dark:border-blue-300"
            : "bg-bp-card-2 border border-bp-border hover:bg-bp-sub"
          }
          ${isExpanded ? "animate-slideIn" : ""}
        `}
        style={{ animationDelay }}
      >
        {/* Position */}
        <div
          className={`
            size-7 rounded-full
            bg-bp-sub
            flex items-center justify-center
            font-bold text-xs text-bp-muted
            flex-shrink-0
          `}
        >
          {position}
        </div>

        {/* Avatar */}
        <div
          className={`
            size-[34px] sm:size-9 rounded-full
            ${avatarColor}
            flex items-center justify-center
            font-bold text-xs
            flex-shrink-0
          `}
        >
          {getInitials(item.name)}
        </div>

        {/* Info */}
        <div className="flex flex-1 min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <p className={`m-0 text-sm sm:text-[13px] truncate ${isCurrentUser ? "text-blue-700 dark:text-blue-300 font-bold" : "font-semibold text-bp-text"}`}>{item.name}</p>
            {isCurrentUser && (
              <span className="flex-shrink-0 px-1.5 py-px bg-blue-600 text-white text-[10px] font-bold rounded-full">
                Siz
              </span>
            )}
          </div>
          <p className="m-0 text-[11px] text-bp-muted tabular-nums">
            {item.successfulOrders}/{item.totalOrders} {t("ordersShort")}
          </p>
        </div>

        {/* Success Rate */}
        <div className="flex flex-col items-end gap-[5px] flex-shrink-0">
          <div className="flex items-center gap-1">
            <Flame
              className={`size-3.5 ${
                item.successRate >= 80
                  ? "text-bp-ok"
                  : item.successRate >= 60
                  ? "text-bp-warn"
                  : "text-bp-muted"
              }`}
            />
            <span
              className={`font-bold text-sm sm:text-[13px] ${
                item.successRate >= 80
                  ? "text-bp-ok"
                  : item.successRate >= 60
                  ? "text-bp-warn"
                  : "text-bp-muted"
              }`}
            >
              {item.successRate}%
            </span>
          </div>
          {/* Progress bar */}
          <div className="w-[52px] sm:w-[60px] h-[5px] bg-bp-sub rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                item.successRate >= 80
                  ? "bg-bp-ok"
                  : item.successRate >= 60
                  ? "bg-bp-warn"
                  : "bg-bp-faint"
              }`}
              style={{ width: `${item.successRate}%` }}
            />
          </div>
        </div>
      </div>
    );
  }
);

// Asosiy Leaderboard komponenti
const Leaderboard = memo(
  ({ title, data, type, showPodium = true, currentUserId }: LeaderboardProps) => {
    const { t } = useTranslation(["dashboard"]);
    const [isExpanded, setIsExpanded] = useState(false);

    // Data formatlash - turli formatlarni qo'llab-quvvatlash
    const formattedData: LeaderboardItem[] = (data || []).map((item: any) => ({
      id: item.market_id || item.courier_id || item.operator_id || item.id,
      name: item.market_name || item.courier_name || item.operator_name || item.name || "Unknown",
      totalOrders: Number(item.total_orders || item.totalOrders) || 0,
      successfulOrders: Number(item.successful_orders || item.successfulOrders) || 0,
      successRate: Number(item.success_rate || item.successRate) || 0,
    }));

    const top3 = formattedData.slice(0, 3);
    const rest = formattedData.slice(3);
    const visibleRest = isExpanded ? rest : rest.slice(0, 4);

    if (formattedData.length === 0) {
      return (
        <Card className="flex min-w-0 flex-col gap-4 p-4 sm:px-5 sm:py-[18px]">
          <h3 className="m-0 flex items-center gap-2 text-[15px] font-bold tracking-[-0.02em] text-bp-text">
            <Trophy className="size-[18px] shrink-0 text-amber-600 dark:text-amber-300" />
            {title}
          </h3>
          <EmptyState
            className="py-8"
            icon={<Medal />}
            title={t("noData")}
          />
        </Card>
      );
    }

    return (
      <Card className="flex min-w-0 flex-col gap-4 p-4 sm:px-5 sm:py-[18px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2.5">
          <h3 className="m-0 flex min-w-0 items-center gap-2 text-[15px] font-bold tracking-[-0.02em] text-bp-text">
            <Trophy className="size-[18px] shrink-0 text-amber-600 dark:text-amber-300" />
            <span className="truncate">{title}</span>
          </h3>
          <div className="flex h-6 items-center gap-1 text-xs text-bp-muted bg-bp-sub px-2.5 rounded-bp-pill flex-shrink-0">
            <Flame className="size-3 text-orange-500" />
            <span className="hidden sm:inline">{t("last30Days")}</span>
            <span className="sm:hidden">30 {t("daysShort")}</span>
          </div>
        </div>

        {/* Podium - Top 3 */}
        {showPodium && top3.length >= 3 && (
          <div className="flex items-end justify-center gap-1.5 sm:gap-2.5 sm:px-3">
            {/* 2nd place */}
            <PodiumCard item={top3[1]} position={2} isCurrentUser={currentUserId === top3[1].id} />
            {/* 1st place */}
            <PodiumCard item={top3[0]} position={1} isCurrentUser={currentUserId === top3[0].id} />
            {/* 3rd place */}
            <PodiumCard item={top3[2]} position={3} isCurrentUser={currentUserId === top3[2].id} />
          </div>
        )}

        {/* Mobile: Simplified top 3 cards when less than 3 items */}
        {showPodium && top3.length > 0 && top3.length < 3 && (
          <div className="flex flex-col gap-2">
            {top3.map((item, idx) => (
              <LeaderboardRow
                key={item.id || idx}
                item={item}
                position={idx + 1}
                isCurrentUser={currentUserId === item.id}
              />
            ))}
          </div>
        )}

        {/* Rest of the list */}
        {rest.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-px flex-1 bg-bp-border" />
              <span className="text-[11px] sm:text-xs text-bp-muted">
                {t("otherParticipants")}
              </span>
              <div className="h-px flex-1 bg-bp-border" />
            </div>

            {visibleRest.map((item, idx) => (
              <LeaderboardRow
                key={item.id || idx + 4}
                item={item}
                position={idx + 4}
                isExpanded={isExpanded && idx >= 4}
                isCurrentUser={currentUserId === item.id}
              />
            ))}

            {/* Show more/less button */}
            {rest.length > 4 && (
              <Button
                variant="ghost"
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full"
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    {t("showLess")}
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    {t("showMore")} ({rest.length - 4})
                  </>
                )}
              </Button>
            )}
          </div>
        )}

        {/* Motivational footer */}
        <div className="p-3 bg-bp-brand-soft rounded-bp-in">
          <p className="m-0 text-xs leading-[1.45] sm:text-[13px] text-center text-bp-text">
            {type === "couriers" ? (
              <>
                <Star className="size-3.5 inline-block align-[-2px] text-yellow-500 mr-1.5" />
                {t("courierMotivation")}
              </>
            ) : type === "operators" ? (
              <>
                <Flame className="size-3.5 inline-block align-[-2px] text-orange-500 mr-1.5" />
                {t("operatorMotivation", "Eng yaxshi operatorlar reytingi!")}
              </>
            ) : (
              <>
                <TrendingUp className="size-3.5 inline-block align-[-2px] text-bp-ok mr-1.5" />
                {t("marketMotivation")}
              </>
            )}
          </p>
        </div>
      </Card>
    );
  }
);

// CSS animatsiyasi uchun
const styles = `
@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateX(-20px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

.animate-slideIn {
  animation: slideIn 0.3s ease-out forwards;
}
`;

// Style qo'shish
if (typeof document !== "undefined") {
  const styleElement = document.createElement("style");
  styleElement.textContent = styles;
  document.head.appendChild(styleElement);
}

export default Leaderboard;
