import { memo, useState } from "react";
import { Modal } from "antd";
import {
  User,
  ShieldCheck,
  Store,
  Truck,
  UserCircle,
  Users,
  Crown,
  Briefcase,
  Building2,
  Package,
  HeadphonesIcon,
  Bot,
  Check,
} from "../../ui/icons";
import { Button, IconTile } from "../../ui/bp";

// Avatar variantlari - har biri unikal ID va icon bilan
export const avatarVariants = [
  { id: "user-1", icon: User, bg: "from-blue-500 to-cyan-500" },
  { id: "user-2", icon: UserCircle, bg: "from-indigo-500 to-indigo-700" },
  { id: "user-3", icon: Users, bg: "from-green-500 to-emerald-500" },
  { id: "crown", icon: Crown, bg: "from-amber-500 to-orange-500" },
  { id: "briefcase", icon: Briefcase, bg: "from-slate-600 to-slate-800" },
  { id: "building", icon: Building2, bg: "from-teal-500 to-cyan-600" },
  { id: "package", icon: Package, bg: "from-rose-500 to-pink-500" },
  { id: "headphones", icon: HeadphonesIcon, bg: "from-indigo-500 to-indigo-700" },
  { id: "bot", icon: Bot, bg: "from-sky-500 to-blue-600" },
  { id: "shield", icon: ShieldCheck, bg: "from-[#0E7490] to-[#0B3B5C]" },
  { id: "store", icon: Store, bg: "from-emerald-500 to-green-600" },
  { id: "truck", icon: Truck, bg: "from-orange-500 to-amber-600" },
];

// Rolga qarab default avatar
export const getDefaultAvatarByRole = (role: string): string => {
  const defaults: Record<string, string> = {
    superadmin: "shield",
    admin: "crown",
    market: "store",
    courier: "truck",
    operator: "headphones",
    customer: "user-1",
  };
  return defaults[role] || "user-1";
};

// Avatar ID bo'yicha avatar ma'lumotlarini olish
export const getAvatarById = (id: string) => {
  return avatarVariants.find((a) => a.id === id) || avatarVariants[0];
};

interface AvatarDisplayProps {
  avatarId?: string | null;
  role?: string;
  size?: "sm" | "md" | "lg" | "xl";
  onClick?: () => void;
  editable?: boolean;
}

// Avatar ko'rsatish komponenti
export const AvatarDisplay = memo(
  ({ avatarId, role = "user", size = "lg", onClick, editable = false }: AvatarDisplayProps) => {
    const finalAvatarId = avatarId || getDefaultAvatarByRole(role);
    const avatar = getAvatarById(finalAvatarId);
    const Icon = avatar.icon;

    const sizeClasses = {
      sm: "w-10 h-10",
      md: "w-16 h-16",
      lg: "w-28 h-28 md:w-36 md:h-36",
      xl: "w-40 h-40",
    };

    const iconSizes = {
      sm: "w-5 h-5",
      md: "w-8 h-8",
      lg: "w-14 h-14 md:w-16 md:h-16",
      xl: "w-20 h-20",
    };

    // Okean: avatar doira, ichida oq ikonka. Kichik (header, menyu) —
    // chegarasiz; katta (profil) — karta rangidagi chegara bilan.
    const frame =
      size === "sm"
        ? ""
        : "border-4 border-bp-card shadow-bp-hover";

    return (
      <div
        onClick={onClick}
        className={`
          ${sizeClasses[size]}
          rounded-full
          bg-gradient-to-br ${avatar.bg}
          flex shrink-0 items-center justify-center
          ${frame}
          ${editable ? "cursor-pointer hover:scale-105 transition-transform relative group" : ""}
        `}
      >
        <Icon className={`${iconSizes[size]} text-white`} />
        {editable && (
          <div className="absolute inset-0 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <span className="text-white text-xs font-medium">O'zgartirish</span>
          </div>
        )}
      </div>
    );
  }
);

AvatarDisplay.displayName = "AvatarDisplay";

interface AvatarSelectorModalProps {
  open: boolean;
  onClose: () => void;
  currentAvatarId?: string | null;
  onSelect: (avatarId: string) => void;
  loading?: boolean;
}

// Avatar tanlash modali
const AvatarSelectorModal = ({
  open,
  onClose,
  currentAvatarId,
  onSelect,
  loading = false,
}: AvatarSelectorModalProps) => {
  const [selectedId, setSelectedId] = useState<string | null>(currentAvatarId || null);

  const handleSelect = () => {
    if (selectedId) {
      onSelect(selectedId);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={
        <div className="-mx-6 flex items-start gap-3 border-b border-bp-border px-6 pb-4 pr-14 max-md:-mx-4 max-md:px-4 max-md:pr-14">
          <IconTile icon={<User />} tone="brand" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="m-0 text-lg font-bold leading-snug tracking-[-0.01em] text-bp-text max-md:text-[17px]">
              Avatar tanlash
            </h3>
            <p className="m-0 text-[13px] font-normal text-bp-muted">
              O'zingizga yoqqan avatarni tanlang
            </p>
          </div>
        </div>
      }
      footer={null}
      centered
      width={480}
    >
      <div className="pt-4">
        {/* Okean: avatar doira, ichida oq ikonka; tanlangani halqa + ✓ belgisi */}
        <div className="grid grid-cols-4 gap-3 md:gap-4">
          {avatarVariants.map((avatar) => {
            const Icon = avatar.icon;
            const isSelected = selectedId === avatar.id;

            return (
              <div
                key={avatar.id}
                onClick={() => setSelectedId(avatar.id)}
                className={`
                  relative
                  aspect-square
                  rounded-full
                  bg-gradient-to-br ${avatar.bg}
                  flex items-center justify-center
                  cursor-pointer
                  transition-shadow duration-200
                  ${isSelected ? "ring-[3px] ring-bp-focus ring-offset-[3px] ring-offset-bp-card" : "hover:ring-2 hover:ring-bp-line-hover hover:ring-offset-2 hover:ring-offset-bp-card"}
                `}
              >
                <Icon className="size-7 text-white md:size-9" />
                {isSelected && (
                  <div className="bp-primary absolute right-0 top-0 flex size-6 items-center justify-center rounded-full border-2 border-bp-card">
                    <Check className="size-3.5 text-white" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Pastki qator: kompyuterda o'ngda, och fonda; telefonda 2 ta teng tugma (48) */}
        <div className="-mx-6 mt-5 flex justify-end gap-2.5 border-t border-bp-border px-6 max-md:-mx-4 max-md:grid max-md:grid-cols-2 max-md:px-4 max-md:pt-3 md:-mb-5 md:rounded-b-xl md:bg-bp-strip md:py-4">
          <Button
            variant="secondary"
            onClick={onClose}
            className="max-md:h-12 max-md:w-full max-md:text-[15px]"
          >
            Bekor qilish
          </Button>
          <Button
            variant="primary"
            onClick={handleSelect}
            disabled={!selectedId || loading}
            className="max-md:h-12 max-md:w-full max-md:text-[15px]"
          >
            {loading ? "Saqlanmoqda..." : "Saqlash"}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default memo(AvatarSelectorModal);
