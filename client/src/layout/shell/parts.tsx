import { useTranslation } from "react-i18next";
import { RiInstagramFill, RiLinkedinBoxFill, RiTelegramFill } from "react-icons/ri";
import logo from "../../shared/assets/logo.svg";
import { cx } from "../../shared/ui/bp";

/** Okean belgisi + «Beepost» yozuvi. */
export const Brand = ({
  size = 30,
  textClass = "text-[19px]",
  onNavy = false,
  hideTextBelow400 = false,
}: {
  size?: number;
  textClass?: string;
  onNavy?: boolean;
  hideTextBelow400?: boolean;
}) => (
  <span className="flex items-center gap-2.5">
    <img src={logo} alt="" width={size} height={size} className="shrink-0" />
    <span
      className={cx(
        "font-bold tracking-[-0.01em]",
        textClass,
        onNavy ? "text-white" : "text-bp-text",
        hideTextBelow400 && "max-[400px]:hidden",
      )}
    >
      Beepost
    </span>
  </span>
);

const LANGS = [
  { value: "uz", label: "Uz" },
  { value: "ru", label: "Ру" },
  { value: "en", label: "En" },
] as const;

/**
 * Til tanlash — segment. `navy` — planshet panelining to'q fonida.
 * `size="lg"` — telefonda (bosish maydoni 40 px).
 */
export const LanguageSwitch = ({
  navy = false,
  size = "md",
}: {
  navy?: boolean;
  size?: "md" | "lg";
}) => {
  const { t, i18n } = useTranslation(["header"]);
  // Aniqlagich «en-US» kabi to'liq kod qaytarishi mumkin — boshini solishtiramiz.
  const current = (i18n.resolvedLanguage || i18n.language || "").toLowerCase();
  return (
    <div
      role="group"
      aria-label={t("language")}
      className={cx(
        "flex items-center gap-0.5 rounded-bp-ctl p-[3px]",
        navy ? "bg-white/10" : "border border-bp-border bg-bp-seg-bg",
      )}
    >
      {LANGS.map((lang) => {
        const on = current.startsWith(lang.value);
        return (
          <button
            key={lang.value}
            type="button"
            onClick={() => i18n.changeLanguage(lang.value)}
            aria-pressed={on}
            className={cx(
              "bp-focus cursor-pointer rounded-bp-seg text-sm font-semibold transition-colors",
              size === "lg" ? "h-10 min-w-11 px-3" : "h-8 px-3",
              navy
                ? on
                  ? "bg-white text-bp-nav-bg"
                  : "text-bp-nav hover:text-white"
                : on
                  ? "bg-bp-seg-on text-bp-seg-on-ink shadow-bp-seg"
                  : "text-bp-muted hover:text-bp-text",
            )}
          >
            {lang.label}
          </button>
        );
      })}
    </div>
  );
};

const SOCIALS = [
  {
    href: "https://www.instagram.com/ye77i.tech?igsh=eHpwaDVhb2R5dWtq",
    label: "Instagram",
    Icon: RiInstagramFill,
  },
  { href: "https://t.me/yetti_tech", label: "Telegram", Icon: RiTelegramFill },
  {
    href: "https://linkedin.com/in/faxriddin_maripov",
    label: "LinkedIn",
    Icon: RiLinkedinBoxFill,
  },
] as const;

/** Ijtimoiy tarmoq havolalari (footer va telefon menyusi). */
export const Socials = ({ size = 20, className }: { size?: number; className?: string }) => (
  <span className={cx("flex items-center gap-4", className)}>
    {SOCIALS.map(({ href, label, Icon }) => (
      <a
        key={label}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        title={label}
        className="bp-focus rounded-md text-bp-muted transition-colors hover:text-bp-brand-ink"
      >
        <Icon size={size} aria-hidden="true" />
      </a>
    ))}
  </span>
);
