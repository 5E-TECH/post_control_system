import { memo } from "react";
import { DatePicker } from "antd";
import dayjs from "dayjs";

const { RangePicker } = DatePicker;

interface Props {
  from?: string; // YYYY-MM-DD
  to?: string;
  onChange: (from?: string, to?: string) => void;
}

// Investor sahifalari uchun sana oralig'i filtri (AntD RangePicker, YYYY-MM-DD).
const DateRangeFilter = ({ from, to, onChange }: Props) => {
  return (
    <RangePicker
      value={[from ? dayjs(from) : null, to ? dayjs(to) : null]}
      onChange={(dates) =>
        onChange(
          dates?.[0] ? dates[0].format("YYYY-MM-DD") : undefined,
          dates?.[1] ? dates[1].format("YYYY-MM-DD") : undefined,
        )
      }
      className="w-full sm:w-72 dark:bg-[#123349]! dark:border-[#1F4A64]!"
      allowClear
    />
  );
};

export default memo(DateRangeFilter);
