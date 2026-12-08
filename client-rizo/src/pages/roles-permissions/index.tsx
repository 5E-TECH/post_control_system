import React from "react";
import {
  ShieldCheck,
  Crown,
  UserCog,
  ClipboardList,
  Headphones,
  Truck,
  Store,
  Headset,
  Construction,
} from "../../shared/ui/icons";
import { TONE_SOFT } from "../../shared/ui/bp";

interface RoleInfo {
  key: string;
  label: string;
  icon: typeof Crown;
  desc: string;
  accent: string;
}

const ROLES: RoleInfo[] = [
  {
    key: "superadmin",
    label: "Superadmin",
    icon: Crown,
    desc: "To'liq nazorat — barcha sozlamalar, rollar va tizim boshqaruvi.",
    accent: TONE_SOFT.amber,
  },
  {
    key: "admin",
    label: "Admin",
    icon: UserCog,
    desc: "Kunlik boshqaruv — buyurtma, to'lov, foydalanuvchilar (cheklangan sozlamalar).",
    accent: TONE_SOFT.violet,
  },
  {
    key: "registrator",
    label: "Registrator",
    icon: ClipboardList,
    desc: "Buyurtma va pochtalarni ro'yxatga olish, qabul qilish.",
    accent: TONE_SOFT.blue,
  },
  {
    key: "logist",
    label: "Logist",
    icon: Headphones,
    desc: "O'z viloyati logistikasi va kuryerlarini muvofiqlashtirish.",
    accent: TONE_SOFT.sky,
  },
  {
    key: "courier",
    label: "Kuryer",
    icon: Truck,
    desc: "Pochtalarni qabul qilish va buyurtmalarni yetkazib berish.",
    accent: TONE_SOFT.orange,
  },
  {
    key: "market",
    label: "Market",
    icon: Store,
    desc: "Do'kon — buyurtma yaratish, kassa va operatorlarini boshqarish.",
    accent: TONE_SOFT.emerald,
  },
  {
    key: "operator",
    label: "Operator",
    icon: Headset,
    desc: "Market operatori — buyurtmalarni qabul qilish va kiritish.",
    accent: TONE_SOFT.rose,
  },
];

const RolesPermissions = () => {
  return (
    <div className="flex flex-col gap-[18px]">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="bp-primary flex size-10 shrink-0 items-center justify-center rounded-[10px]">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="m-0 text-lg font-bold leading-tight tracking-[-0.01em] text-bp-text">
            Rollar va ruxsatlar
          </h1>
          <p className="m-0 text-[13px] text-bp-muted">
            Tizim rollari va ularning vakolatlari
          </p>
        </div>
      </div>

      {/* Coming soon banner */}
      <div className="flex items-start gap-3 rounded-bp-in bg-bp-warn-soft px-4 py-3.5">
        <Construction className="mt-px size-5 shrink-0 text-bp-warn" />
        <div className="flex flex-col gap-0.5">
          <p className="m-0 text-sm font-semibold text-bp-warn">
            Ruxsatlarni tahrirlash tez orada
          </p>
          <p className="m-0 text-[13px] leading-normal text-bp-muted">
            Hozircha rollar quyida ko'rsatilgan. Kelajakda har bir rol uchun
            ruxsatlarni shu yerda sozlash mumkin bo'ladi.
          </p>
        </div>
      </div>

      {/* Roles grid — telefonda 1, planshetda 2, kengda 3 ustun */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 xl:grid-cols-3">
        {ROLES.map((role) => {
          const Icon = role.icon;
          return (
            <div
              key={role.key}
              className="flex items-start gap-3 rounded-bp-in border border-bp-border bg-bp-card-2 p-3.5 transition-shadow hover:shadow-bp-card md:p-4"
            >
              <span
                className={`w-10 h-10 rounded-[10px] flex items-center justify-center flex-shrink-0 ${role.accent}`}
              >
                <Icon className="w-5 h-5" />
              </span>
              <div className="flex min-w-0 flex-col gap-[3px]">
                <h3 className="m-0 text-sm font-semibold text-bp-text">
                  {role.label}
                </h3>
                <p className="m-0 text-[13px] leading-normal text-bp-muted md:text-xs">
                  {role.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default React.memo(RolesPermissions);
