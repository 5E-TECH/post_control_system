import { memo, type ReactElement } from "react";
import { Select as AntSelect } from "antd";
import { ChevronDown } from "../../../../shared/ui/icons";

interface Props<T = string> {
  text: string;
  name?: T;
  value?: string | null;
  options?: { value: string; label: string }[];
  onChange?: (name: T, value: string) => void;
}

const Select = <T extends string | number = string>({
  text,
  name,
  value = null,
  options = [],
  onChange,
}: Props<T>) => {
  return (
    <div className="relative inline-block rounded-bp-ctl border border-bp-line bg-bp-card transition hover:border-bp-line-hover">
      <AntSelect
        value={value ?? undefined}
        placeholder={text}
        suffixIcon={
          <ChevronDown className="size-4 text-bp-faint" />
        }
        options={options}
        className="w-full [&_.ant-select-selection-placeholder]:text-sm [&_.ant-select-selection-placeholder]:text-bp-faint"
        style={{
          border: "none",
          boxShadow: "none",
          height: "45px",
        }}
        onChange={(val) => onChange?.(name as T, val)}
      />
    </div>
  );
};

export default memo(Select) as <T extends string | number = string>(
  props: Props<T>
) => ReactElement;
