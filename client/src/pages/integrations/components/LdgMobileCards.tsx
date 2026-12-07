import type { ReactNode } from "react";
import { Empty, Spin } from "antd";
import type { ColumnsType } from "antd/es/table";

type Column<T> = ColumnsType<T>[number];

/**
 * Ustun qiymati — antd Table bilan aynan bir xil: `render` bo'lsa o'sha
 * (o'sha tugmalar, o'sha handlerlar), aks holda `dataIndex` qiymati.
 */
function cellOf<T>(col: Column<T>, row: T, index: number): ReactNode {
  const record = row as unknown as Record<string, unknown>;
  const dataIndex: unknown = "dataIndex" in col ? col.dataIndex : undefined;
  const value = typeof dataIndex === "string" ? record[dataIndex] : undefined;
  if (col.render) return col.render(value, row, index) as ReactNode;
  return value as ReactNode;
}

const titleOf = <T,>(col: Column<T>): ReactNode =>
  typeof col.title === "function" ? null : col.title;

interface Props<T> {
  columns: ColumnsType<T>;
  rows: T[];
  rowKey: keyof T & string;
  loading?: boolean;
}

/**
 * «Okean» — telefonda (< 768) jadval o'rniga kartalar (dizayn tizimi →
 * «Jadval»: telefonda ro'yxat kartalari). Ma'lumot va amallar jadvaldagi
 * ustunlarning o'zidan olinadi: birinchi ustun — karta sarlavhasi,
 * `key: "action"` ustuni — o'ng yuqori burchak, qolganlari «nom — qiymat»
 * qatorlari. Sahifalash jadvalning o'zida qoladi (jadval tanasi telefonda
 * yashiriladi, sahifalash ko'rinadi).
 */
export function LdgMobileCards<T>({ columns, rows, rowKey, loading }: Props<T>) {
  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Spin />
      </div>
    );
  }

  if (rows.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  const [head, ...rest] = columns;
  const action = rest.find((c) => c.key === "action");
  const body = rest.filter((c) => c !== action);

  return (
    <div className="flex flex-col gap-2.5">
      {rows.map((row, index) => (
        <article
          key={String((row as unknown as Record<string, unknown>)[rowKey])}
          className="rounded-bp-in border border-bp-border bg-bp-card p-3.5 shadow-bp-card"
        >
          <div className="flex min-h-10 items-center justify-between gap-3 border-b border-bp-border pb-2.5">
            <div className="min-w-0 text-sm font-semibold text-bp-text">
              {head && cellOf(head, row, index)}
            </div>
            {action && (
              <div className="shrink-0 [&_.ant-btn]:h-10! [&_.ant-btn]:w-10!">
                {cellOf(action, row, index)}
              </div>
            )}
          </div>
          <dl className="m-0 mt-2.5 flex flex-col gap-2">
            {body.map((col, i) => (
              <div
                key={String(col.key ?? i)}
                className="flex items-start justify-between gap-3"
              >
                <dt className="shrink-0 pt-0.5 text-xs text-bp-muted">
                  {titleOf(col)}
                </dt>
                <dd className="m-0 min-w-0 text-right text-[13px] text-bp-text [&_.ant-tag]:me-0">
                  {cellOf(col, row, index)}
                </dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </div>
  );
}

export default LdgMobileCards;
