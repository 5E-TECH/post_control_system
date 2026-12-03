import { memo, useEffect, useState } from "react";
import { FaInstagram, FaLinkedin, FaTelegram } from "react-icons/fa";
import { Trans, useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import {
  closeSidebar,
  openSidebar,
} from "../../shared/lib/features/sidebarSlice";
import { ArrowLeft } from "lucide-react";

const Footer = () => {
  useTranslation();
  const dispatch = useDispatch();
  const sidebarRedux = useSelector((state: RootState) => state.sidebar);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);

  // Ekran kattaligini kuzatish
  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // 768 dan past bo‘lsa sidebar yopiladi
  useEffect(() => {
    if (windowWidth <= 768 && sidebarRedux.isOpen) {
      dispatch(closeSidebar());
    }
  }, [windowWidth, sidebarRedux.isOpen, dispatch]);

  // 649 dan past bo‘lsa footer umuman chiqmasin
  if (windowWidth <= 649) return null;

  // Menyu holati redux'da — tugma o'shandan o'qiydi. Avval alohida
  // `useState(true)` nusxa bor edi va menyu ochiq turganda birinchi bosish
  // hech narsa qilmasdi (ochiqni yana «ochardi»).
  const handleDispatch = () => {
    dispatch(sidebarRedux.isOpen ? closeSidebar() : openSidebar());
  };

  return (
    <footer className="fixed bottom-0 left-0 flex h-[48px] w-full items-center justify-between bg-bp-page px-4 text-bp-muted">
      <div className="flex items-center gap-2">
        {/* ArrowLeft faqat 768 dan katta bo‘lsa chiqadi */}
        {windowWidth > 768 && (
          <button
            type="button"
            onClick={handleDispatch}
            aria-label={sidebarRedux.isOpen ? "Menyuni yig'ish" : "Menyuni yoyish"}
            aria-expanded={sidebarRedux.isOpen}
            className="bp-focus flex h-8 w-9 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition hover:bg-bp-sub"
          >
            <ArrowLeft
              className={`size-[18px] transition-transform duration-300 ${
                !sidebarRedux.isOpen ? "rotate-180" : "rotate-0"
              }`}
            />
          </button>
        )}
      </div>

      {/* Footer yozuvlari va iconlar */}
      <div className="flex items-center gap-4 text-[13px] text-bp-muted">
        <span>
          <Trans
            i18nKey="footer.madeWith"
            components={{ bold: <span className="font-semibold" /> }}
          >
            © 2025, Made with ❤️ by{" "}
            <span className="font-semibold">Ye77i group</span>
          </Trans>
        </span>
        <a
          href="https://www.instagram.com/ye77i.tech?igsh=eHpwaDVhb2R5dWtq"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-pink-500"
        >
          <FaInstagram size={20} />
        </a>
        <a
          href="https://t.me/yetti_tech"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-sky-500"
        >
          <FaTelegram size={20} />
        </a>
        <a
          href="https://linkedin.com/in/faxriddin_maripov"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-blue-600"
        >
          <FaLinkedin size={20} />
        </a>
      </div>

      <div className="w-[72px]" />
    </footer>
  );
};

export default memo(Footer);
