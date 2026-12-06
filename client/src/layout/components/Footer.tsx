import { memo } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import {
  closeSidebar,
  openSidebar,
} from "../../shared/lib/features/sidebarSlice";
import { ArrowLeft } from "../../shared/ui/icons";
import { Socials } from "../shell/parts";

/**
 * Footer (planshet va kompyuter; telefonda yo'q — havolalar «Menyu»
 * varaqasida). Kompyuterda chapda menyuni yig'ish / yoyish tugmasi.
 */
const Footer = () => {
  const { t } = useTranslation(["header"]);
  const dispatch = useDispatch();
  const isOpen = useSelector((state: RootState) => state.sidebar.isOpen);

  // Menyu holati redux'da — tugma o'shandan o'qiydi. Avval alohida
  // `useState(true)` nusxa bor edi va menyu ochiq turganda birinchi bosish
  // hech narsa qilmasdi (ochiqni yana «ochardi»).
  const handleToggle = () => {
    dispatch(isOpen ? closeSidebar() : openSidebar());
  };

  const label = isOpen ? t("collapse_menu") : t("expand_menu");

  return (
    <footer className="hidden h-12 shrink-0 items-center gap-4 px-4 text-[13px] text-bp-muted md:flex lg:px-6">
      <span className="hidden w-[72px] lg:block">
        <button
          type="button"
          onClick={handleToggle}
          aria-label={label}
          title={label}
          aria-expanded={isOpen}
          className="bp-focus flex h-8 w-9 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip"
        >
          <ArrowLeft
            size={18}
            className={`transition-transform duration-300 ${isOpen ? "rotate-0" : "rotate-180"}`}
          />
        </button>
      </span>

      <span className="flex-1 text-center">
        <Trans
          i18nKey="footer.madeWith"
          components={{ bold: <span className="font-semibold" /> }}
        >
          © 2025, Made with ❤️ by <span className="font-semibold">Ye77i group</span>
        </Trans>
      </span>

      <Socials className="hidden lg:flex" />
    </footer>
  );
};

export default memo(Footer);
