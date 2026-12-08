import React, { memo, useState } from "react";
import dayjs, { Dayjs } from "dayjs";
import { useTranslation } from "react-i18next";
import { CalendarDays } from "../../ui/icons";

/** Sana maydoni (brend FIELD ko'rinishi) va ochiladigan oyna uchun klasslar. */
const INPUT =
  "w-full h-10 rounded-bp-ctl border border-bp-line bg-bp-card pl-9 pr-3 text-sm text-bp-text placeholder:text-bp-faint outline-none transition cursor-pointer hover:border-bp-focus focus:border-bp-focus focus:shadow-bp-ring";
const INPUT_ICON =
  "pointer-events-none absolute left-3 top-5 size-4 -translate-y-1/2 text-bp-faint";
const NAV_BTN =
  "w-8 h-8 flex items-center justify-center rounded-bp-seg text-bp-muted hover:bg-bp-sub hover:text-bp-text transition";

type CalendarProps = {
  from: Dayjs | null;
  to: Dayjs | null;
  setFrom: (date: Dayjs | null) => void;
  setTo: (date: Dayjs | null) => void;
};

const CustomCalendar: React.FC<CalendarProps> = memo(
  ({ from, to, setFrom, setTo }) => {
    const { t } = useTranslation("payment");

    const [isFromOpen, setIsFromOpen] = useState(false);
    const [isToOpen, setIsToOpen] = useState(false);

    const [currentMonth, setCurrentMonth] = useState(dayjs());
    const [currentMonthTo, setCurrentMonthTo] = useState(dayjs());

    const toggleFrom = () => {
      setIsFromOpen(!isFromOpen);
      setIsToOpen(false);
    };
    const toggleTo = () => {
      setIsToOpen(!isToOpen);
      setIsFromOpen(false);
    };

    const closeAll = () => {
      setIsFromOpen(false);
      setIsToOpen(false);
    };

    const handlePrevMonth = (isFrom: boolean) => {
      if (isFrom) setCurrentMonth(currentMonth.subtract(1, "month"));
      else setCurrentMonthTo(currentMonthTo.subtract(1, "month"));
    };

    const handleNextMonth = (isFrom: boolean) => {
      if (isFrom) setCurrentMonth(currentMonth.add(1, "month"));
      else setCurrentMonthTo(currentMonthTo.add(1, "month"));
    };

    const daysInMonth = (month: Dayjs) => month.daysInMonth();

    // Oyning birinchi kunini olish (Dushanba = 0, Yakshanba = 6)
    const getStartDayOfWeek = (month: Dayjs) => {
      const day = month.startOf("month").day(); // 0 = Yakshanba, 1 = Dushanba, ...
      // Dushanbadan boshlanadigan formatga o'zgartirish
      return day === 0 ? 6 : day - 1;
    };

    const generateCalendarDays = (month: Dayjs) => {
      const days: (Dayjs | null)[] = [];
      const startDay = getStartDayOfWeek(month);
      const totalDays = daysInMonth(month);

      for (let i = 0; i < startDay; i++) days.push(null);
      for (let i = 1; i <= totalDays; i++) days.push(month.date(i));

      return days;
    };

    const handleDayClick = (day: Dayjs, isFrom: boolean) => {
      if (isFrom) {
        setFrom(day);
        if (to && day.isAfter(to)) setTo(day);
        setIsFromOpen(false);
        setIsToOpen(true);
        setCurrentMonthTo(day);
      } else {
        setTo(day);
        setIsToOpen(false);
      }
    };

    const weekDays = ["D", "S", "Ch", "P", "J", "Sh", "Y"];

    return (
      <div className="w-full relative">
        {/* Backdrop */}
        {(isFromOpen || isToOpen) && (
          <div
            className="fixed inset-0 z-40 bg-black/10"
            onClick={closeAll}
          />
        )}

        <div className="w-full">
          <div className="flex flex-row gap-2 w-full">
            {/* From Input */}
            <div className="relative flex-1">
              <input
                type="text"
                readOnly
                onClick={toggleFrom}
                value={from ? from.format("YYYY-MM-DD") : ""}
                placeholder={`${t("start")}`}
                className={INPUT}
              />
              <CalendarDays aria-hidden="true" className={INPUT_ICON} />
              {isFromOpen && (
                <div className="fixed left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 sm:absolute sm:left-0 sm:translate-x-0 sm:top-full sm:translate-y-0 bg-bp-card text-bp-text border border-bp-border mt-0 sm:mt-2 rounded-bp-card shadow-bp-pop z-50 p-4 w-[calc(100vw-32px)] sm:w-[280px] max-w-[320px]">
                  {/* Label */}
                  <div className="text-center mb-3 pb-2 border-b border-bp-border">
                    <span className="text-sm font-semibold text-bp-brand-ink">
                      Qachondan
                    </span>
                  </div>
                  <div className="flex justify-between items-center mb-3">
                    <button
                      type="button"
                      onClick={() => handlePrevMonth(true)}
                      className={NAV_BTN}
                    >
                      {"<"}
                    </button>
                    <span className="font-semibold text-bp-text">
                      {currentMonth.format("MMMM YYYY")}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleNextMonth(true)}
                      className={NAV_BTN}
                    >
                      {">"}
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs mb-2">
                    {weekDays.map((d) => (
                      <div key={d} className="font-semibold text-bp-faint py-1">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {generateCalendarDays(currentMonth).map((day, idx) => {
                      const isSelected = day && from && day.isSame(from, "day");
                      const isToday = day && day.isSame(dayjs(), "day");
                      return (
                        <button
                          type="button"
                          key={idx}
                          disabled={!day}
                          onClick={() => day && handleDayClick(day, true)}
                          className={`w-9 h-9 rounded-bp-ctl text-sm font-medium transition relative ${
                            isSelected
                              ? "bp-gradient text-white shadow-bp-brand"
                              : isToday
                              ? "bg-bp-brand-soft text-bp-brand-ink ring-2 ring-bp-focus"
                              : day ? "hover:bg-bp-sub text-bp-text" : ""
                          }`}
                        >
                          {day ? day.date() : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* To Input */}
            <div className="relative flex-1">
              <input
                type="text"
                readOnly
                onClick={toggleTo}
                value={to ? to.format("YYYY-MM-DD") : ""}
                placeholder={`${t("end")}`}
                className={INPUT}
              />
              <CalendarDays aria-hidden="true" className={INPUT_ICON} />
              {isToOpen && (
                <div className="fixed left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 sm:absolute sm:right-0 sm:left-auto sm:translate-x-0 sm:top-full sm:translate-y-0 bg-bp-card text-bp-text border border-bp-border mt-0 sm:mt-2 rounded-bp-card shadow-bp-pop z-50 p-4 w-[calc(100vw-32px)] sm:w-[280px] max-w-[320px]">
                  {/* Label */}
                  <div className="text-center mb-3 pb-2 border-b border-bp-border">
                    <span className="text-sm font-semibold text-bp-ok">
                      Qachongacha
                    </span>
                  </div>
                  <div className="flex justify-between items-center mb-3">
                    <button
                      type="button"
                      onClick={() => handlePrevMonth(false)}
                      className={NAV_BTN}
                    >
                      {"<"}
                    </button>
                    <span className="font-semibold text-bp-text">
                      {currentMonthTo.format("MMMM YYYY")}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleNextMonth(false)}
                      className={NAV_BTN}
                    >
                      {">"}
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs mb-2">
                    {weekDays.map((d) => (
                      <div key={d} className="font-semibold text-bp-faint py-1">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {generateCalendarDays(currentMonthTo).map((day, idx) => {
                      const isSelected = day && to && day.isSame(to, "day");
                      const isToday = day && day.isSame(dayjs(), "day");
                      const isBeforeFrom =
                        day && from ? day.isBefore(from, "day") : false;
                      return (
                        <button
                          type="button"
                          key={idx}
                          disabled={!day || isBeforeFrom}
                          onClick={() => day && handleDayClick(day, false)}
                          className={`w-9 h-9 rounded-bp-ctl text-sm font-medium transition ${
                            isSelected
                              ? "bp-gradient text-white shadow-bp-brand"
                              : isToday && !isBeforeFrom
                              ? "bg-bp-brand-soft text-bp-brand-ink ring-2 ring-bp-focus"
                              : day && !isBeforeFrom ? "hover:bg-bp-sub text-bp-text" : "text-bp-faint opacity-40"
                          }`}
                        >
                          {day ? day.date() : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>
      </div>
    );
  }
);

export default CustomCalendar;
