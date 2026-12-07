import { Eye, EyeOff, Banknote, CreditCard, Wallet } from "../../../shared/ui/icons";
import CountUp from "react-countup";
import logo from "../../../shared/assets/logo.svg";
import { useTranslation } from "react-i18next";

type Props = {
  role: string;
  name: string;
  raw: number;
  balanceCash?: number;
  balanceCard?: number;
  show: boolean;
  setShow: React.Dispatch<React.SetStateAction<boolean>>;
  isMainCashbox?: boolean; // Faqat asosiy kassa uchun Naqd/Karta ko'rsatiladi
  onCardsClick?: () => void; // "Kartalar" qutisi bosilganda (kartalar boshqaruvi)
};

export const CashboxCard = ({
  raw,
  name,
  balanceCash = 0,
  balanceCard = 0,
  show,
  setShow,
  isMainCashbox = false,
  onCardsClick,
}: Props) => {
  const { t } = useTranslation("payment");

  return (
    <div className="w-full">
      <div
        className={`bp-hero relative overflow-hidden rounded-bp-card shadow-bp-brand ${
          isMainCashbox ? "h-auto min-h-[220px]" : "h-auto min-h-[160px]"
        }`}
      >
        {/* Background pattern */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -right-[70px] -top-[100px] size-[230px] rounded-full bg-white/8" />
          <div className="absolute -bottom-[90px] -left-[60px] size-[180px] rounded-full bg-white/6" />
        </div>

        <div className="relative flex h-full flex-col gap-5 p-5 md:gap-[22px] md:px-6 md:py-[22px]">
          {/* Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-bp-seg bg-white/15">
                <img src={logo} alt="logo" className="size-6" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h1 className="m-0 text-[17px] font-bold leading-tight tracking-[0.08em] text-white">BEEPOST</h1>
                {name && (
                  <p className="m-0 max-w-[180px] truncate text-xs text-white/70">
                    {name}
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={() => setShow((prev) => !prev)}
              className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-white/15 text-white transition-colors hover:bg-white/25"
              aria-label={show ? "Hide balance" : "Show balance"}
            >
              {show ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>

          {/* Main Balance */}
          <div className="flex flex-col gap-1.5">
            <p className="m-0 flex items-center gap-2 text-[13px] text-white/75">
              <Wallet size={16} />
              {t("umumiyBalans")}
            </p>
            <p className="m-0 text-[28px] font-bold leading-tight tracking-[-0.02em] tabular-nums md:text-[34px]">
              {show ? (
                <CountUp
                  end={raw}
                  duration={0.5}
                  separator=" "
                  suffix=" UZS"
                />
              ) : (
                "●●●●●●● UZS"
              )}
            </p>
          </div>

          {/* Naqd va Karta - faqat asosiy kassa uchun */}
          {isMainCashbox && (
            <div className="grid grid-cols-2 gap-2.5 md:gap-3">
              {/* Naqd */}
              <div className="flex min-w-0 flex-col gap-2 rounded-bp-in border border-white/12 bg-white/10 px-3 py-3 md:px-3.5">
                <div className="flex items-center gap-2">
                  <div className="flex size-[30px] shrink-0 items-center justify-center rounded-bp-seg bg-green-500/20">
                    <Banknote size={16} className="text-green-300" />
                  </div>
                  <span className="truncate text-xs font-semibold uppercase tracking-[0.06em] text-white/70">
                    {t("cash") || "Naqd"}
                  </span>
                </div>
                <p className="m-0 text-base font-bold tabular-nums md:text-[19px]">
                  {show ? (
                    <CountUp
                      end={balanceCash}
                      duration={0.5}
                      separator=" "
                      suffix=" UZS"
                    />
                  ) : (
                    "●●●●"
                  )}
                </p>
              </div>

              {/* Karta/Click (O'tkazma) — bosilsa kartalar boshqaruvi ochiladi */}
              <div
                onClick={onCardsClick}
                className={`flex min-w-0 flex-col gap-2 rounded-bp-in border border-white/12 bg-white/10 px-3 py-3 transition-colors md:px-3.5 ${
                  onCardsClick
                    ? "cursor-pointer hover:border-white/25 hover:bg-white/15"
                    : ""
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="flex size-[30px] shrink-0 items-center justify-center rounded-bp-seg bg-yellow-500/20">
                    <CreditCard size={16} className="text-yellow-300" />
                  </div>
                  <span className="truncate text-xs font-semibold uppercase tracking-[0.06em] text-white/70">
                    {t("kartalar") || "Kartalar"}
                  </span>
                </div>
                <p className="m-0 text-base font-bold tabular-nums md:text-[19px]">
                  {show ? (
                    <CountUp
                      end={balanceCard}
                      duration={0.5}
                      separator=" "
                      suffix=" UZS"
                    />
                  ) : (
                    "●●●●"
                  )}
                </p>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
