import { memo, useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useCashBox } from "../../../../shared/api/hooks/useCashbox";
import { DatePicker } from "antd";
import { CashboxCard } from "../../components/CashCard";
import { CashboxHistory } from "../../components/paymentHistory";
import dayjs from "dayjs";
import { useSelector } from "react-redux";
import type { RootState } from "../../../../app/store";
import { useTranslation } from "react-i18next";
import CustomCalendar from "../../../../shared/components/customDate";
import { Wallet, Clock, X, ArrowLeftRight, List } from "../../../../shared/ui/icons";
import { useExtraCost } from "../../../../shared/api/hooks/useExtraCost";
import LoadErrorBanner from "../../../../shared/components/load-error-banner";
import { Card, IconTile, PageHeader, cx } from "../../../../shared/ui/bp";

const { RangePicker } = DatePicker;

/*
 * «Okean» joylashuvi. Telefon va planshetda bitta ustun: sarlavha, karta,
 * (kuryer) «Tasdiq kutilmoqda», sana filtri, tablar, tarix. Kompyuterda
 * (≥ 1024) ikki rolning tasdiqlangan dizayni farq qiladi — DOM bir xil,
 * faqat klasslar:
 *  - market («MkCashBox»): chapda 400 px — sarlavha, karta, sana filtri va
 *    tablar; o'ngda kirim/chiqim va tarix. Ustunlar `lg:contents` bo'lib
 *    bitta gridga tushadi; tarix 1-qatordan oxirgigacha cho'ziladi, oxirgi
 *    `1fr` qator chap ustundagi qatorlar cho'zilib ketmasligi uchun.
 *  - kuryer («CourierCashBoxDesk»): chapda 480 px — sarlavha, karta,
 *    «Tasdiq kutilmoqda»; o'ngda sana filtri, tablar va tarix.
 */
const LAYOUT = {
  market: {
    wrap: "lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:grid-rows-[repeat(4,auto)_1fr] lg:items-start lg:gap-x-6 lg:gap-y-5",
    left: "lg:contents",
    right: "lg:contents",
    hist: "lg:col-start-2 lg:row-[1/-1]",
  },
  courier: {
    wrap: "lg:flex-row lg:items-start lg:gap-8",
    left: "lg:w-[480px] lg:shrink-0",
    right: "lg:flex-1",
    hist: "",
  },
} as const;
const COL = "flex min-w-0 flex-col gap-4";

const CashDetailMarketCourier = () => {
  const { t } = useTranslation("payment");
  const { id } = useParams();

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const [form, setForm] = useState({
    from: "",
    to: "",
    order: "",
    payment: "",
    summa: "",
    market: "",
    comment: "",
  });
  const [historyTab, setHistoryTab] = useState<"all" | "payments">("all");

  const params: any = {
    fromDate: form.from,
    toDate: form.to,
  };
  if (historyTab === "payments") {
    params.sourceTypes = "courier_payment,market_payment";
  }

  useEffect(() => {
    if (form.payment != "click_to_market") {
      setForm((prev) => ({ ...prev, market: "" }));
    }
  }, [form.payment]);

  const [show, setShow] = useState(true);

  const user = useSelector((state: RootState) => state.roleSlice);
  const role = user.role;
  const { getCashboxMyCashbox } = useCashBox();

  const { data, refetch, isError: cashBoxError } = getCashboxMyCashbox(params);

  useEffect(() => {
    if (role === "superadmin" || role === "admin") {
      refetch();
    }
  }, [id]);

  const raw = Number(data?.data?.myCashbox?.balance || 0);

  // ⚠️ KURYER KAMOMADI MUAMMOSI. Xarajat tasdiqlanmaguncha pul kassaga
  // yozilmaydi, ya'ni kuryer balansi "to'liq qarz" ko'rsatadi va u kassirga
  // borganda raqamlar to'g'ri kelmagandek tuyuladi. Shu qator aynan o'sha
  // farqni tushuntiradi.
  const { getCourierRequests } = useExtraCost();
  const { data: myRequests } = getCourierRequests(
    { limit: 1 },
    role === "courier",
  );
  const pendingExtraCost = Number(myRequests?.pending_total ?? 0);

  return (
    <div className="min-h-full px-4 pb-6 pt-[18px] text-bp-text md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <LoadErrorBanner show={cashBoxError} onRetry={() => refetch()} />
      <div className={cx("mx-auto flex w-full max-w-screen-2xl flex-col gap-4", LAYOUT[role === "market" ? "market" : "courier"].wrap)}>
        {/* Left Section - Card */}
        <div className={cx(COL, LAYOUT[role === "market" ? "market" : "courier"].left)}>
          {/* Header */}
          <PageHeader
            icon={<Wallet />}
            title={t("cashbox")}
            subtitle={role === "market" ? "Market kassasi" : "Kuryer kassasi"}
          />

          <CashboxCard
            role={role === "market" ? "market" : "courier"}
            name={data?.data?.myCashbox?.user?.name}
            raw={raw}
            show={show}
            setShow={setShow}
          />

          {role === "courier" && pendingExtraCost > 0 && (
            <div className="flex flex-col gap-1.5 rounded-bp-card border border-amber-600 bg-amber-100 p-3.5 text-amber-800 dark:border-amber-300 dark:bg-amber-500/15 dark:text-amber-300">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">
                  Tasdiq kutilmoqda
                </span>
                <span className="whitespace-nowrap text-lg font-bold tabular-nums">
                  {pendingExtraCost.toLocaleString("uz-UZ")} so'm
                </span>
              </div>
              <p className="m-0 text-xs leading-[1.45]">
                Bu summa hali balansingizga kirmagan. Market tasdiqlagandan
                keyin hisobingizga o'tkaziladi — naqdni kassaga{" "}
                <b>to'liq</b> topshirasiz.
              </p>
            </div>
          )}
        </div>

        {/* Right Section - Filters & History */}
        <div className={cx(COL, LAYOUT[role === "market" ? "market" : "courier"].right)}>
          {/* Modern Filter Card */}
          <Card className="flex flex-col gap-3.5 p-3.5 md:px-5 md:py-[18px]">
            {/* Header with date info */}
            <div className="flex items-center justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <IconTile icon={<Clock />} tone="brand" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  {form.from === "" ? (
                    <>
                      <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text md:text-base">{t("today")}</h3>
                      <p className="m-0 text-xs text-bp-muted">Bugungi operatsiyalar</p>
                    </>
                  ) : form.from === form.to ? (
                    <>
                      <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text tabular-nums md:text-base">{form.from}</h3>
                      <p className="m-0 text-xs text-bp-muted">{t("day")} operatsiyalari</p>
                    </>
                  ) : (
                    <>
                      <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-bp-text tabular-nums md:text-base">
                        {form.from} - {form.to}
                      </h3>
                      <p className="m-0 text-xs text-bp-muted">{t("o'tkazmalar")}</p>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Date Range Filter */}
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                {isMobile ? (
                  <CustomCalendar
                    from={form.from ? dayjs(form.from) : null}
                    to={form.to ? dayjs(form.to) : null}
                    setFrom={(date: any) =>
                      setForm((prev) => ({
                        ...prev,
                        from: date.format("YYYY-MM-DD"),
                      }))
                    }
                    setTo={(date: any) =>
                      setForm((prev) => ({
                        ...prev,
                        to: date.format("YYYY-MM-DD"),
                      }))
                    }
                  />
                ) : (
                  <RangePicker
                    value={[
                      form.from ? dayjs(form.from) : null,
                      form.to ? dayjs(form.to) : null,
                    ]}
                    onChange={(dates) => {
                      setForm((prev) => ({
                        ...prev,
                        from: dates?.[0] ? dates[0].format("YYYY-MM-DD") : "",
                        to: dates?.[1] ? dates[1].format("YYYY-MM-DD") : "",
                      }));
                    }}
                    placeholder={[`${t("start")}`, `${t("end")}`]}
                    format="YYYY-MM-DD"
                    size="large"
                    className="w-full"
                  />
                )}
              </div>
              {(form.from || form.to) && (
                <button
                  onClick={() => setForm((prev) => ({ ...prev, from: "", to: "" }))}
                  aria-label="Sanani tozalash"
                  className="bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-danger-line bg-bp-bad-soft text-bp-danger transition-colors hover:border-bp-danger"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </Card>

          {/* History Tabs */}
          <div
            role="tablist"
            aria-label="Tarix turi"
            className="grid grid-cols-2 gap-1 rounded-bp-ctl border border-bp-border bg-bp-seg-bg p-1 lg:grid-cols-[repeat(2,minmax(170px,1fr))] lg:self-start lg:justify-self-start"
          >
            <button
              role="tab"
              aria-selected={historyTab === "all"}
              onClick={() => setHistoryTab("all")}
              className={`bp-focus flex h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-3.5 text-sm font-semibold transition ${
                historyTab === "all"
                  ? "bp-primary shadow-bp-brand"
                  : "text-bp-muted hover:text-bp-text"
              }`}
            >
              <List size={16} />
              Barcha tarix
            </button>
            <button
              role="tab"
              aria-selected={historyTab === "payments"}
              onClick={() => setHistoryTab("payments")}
              className={`bp-focus flex h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-bp-seg px-3.5 text-sm font-semibold transition ${
                historyTab === "payments"
                  ? "bp-primary shadow-bp-brand"
                  : "text-bp-muted hover:text-bp-text"
              }`}
            >
              <ArrowLeftRight size={16} />
              Oldi-berdi
            </button>
          </div>

          {/* History Section */}
          <div className={cx("min-w-0", LAYOUT[role === "market" ? "market" : "courier"].hist)}>
            <CashboxHistory
              form={form}
              income={data?.data?.income}
              outcome={data?.data?.outcome}
              cashboxHistory={data?.data?.cashboxHistory}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(CashDetailMarketCourier);
