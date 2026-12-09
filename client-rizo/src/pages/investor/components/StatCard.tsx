import { memo, type ReactNode } from "react";
import { Card, IconTile, Pill, type Tone } from "../../../shared/ui/bp";

interface StatCardProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  tone: Tone; // belgi kvadrati ohangi (Okean), masalan "emerald"
  suffix?: string;
  badge?: string;
}

// Investor sahifalarining ko'rsatkich kartasi («Okean»): telefon va planshetda
// ixcham (belgi 32, qiymat 18px), kompyuterda belgi 38, qiymat 22px.
const StatCard = ({ icon, label, value, tone, suffix, badge }: StatCardProps) => {
  return (
    <Card className="flex min-w-0 flex-col gap-2 p-3.5 lg:gap-3 lg:p-[18px]">
      <div className="flex items-center justify-between gap-1.5">
        <IconTile
          icon={icon}
          tone={tone}
          size="sm"
          className="lg:size-[38px] lg:rounded-[10px] lg:[&_svg]:size-[18px]"
        />
        {badge && (
          <Pill tone="neutral">
            {badge}
          </Pill>
        )}
      </div>
      <p className="m-0 text-xs leading-[1.35] text-bp-muted lg:text-[13px] lg:leading-normal">
        {label}
      </p>
      <p className="m-0 text-lg font-bold leading-tight tracking-[-0.02em] tabular-nums text-bp-text break-words lg:text-[22px]">
        {typeof value === "number" ? value.toLocaleString("uz-UZ") : value}
        {suffix && (
          <span className="ml-1 text-xs font-medium text-bp-muted lg:text-[13px]">{suffix}</span>
        )}
      </p>
    </Card>
  );
};

export default memo(StatCard);
