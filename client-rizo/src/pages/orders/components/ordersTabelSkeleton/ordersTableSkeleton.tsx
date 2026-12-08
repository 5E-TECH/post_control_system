const TableSkeleton = ({
  rows = 5,
  columns = 8,
}: {
  rows?: number;
  columns?: number;
}) => {
  return (
    <tbody>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr
          key={rIdx}
          className="h-14 animate-pulse border-b border-bp-border"
        >
          {Array.from({ length: columns }).map((_, cIdx) => (
            <td key={cIdx} className="px-4">
              <div className="h-3 w-24 max-w-full rounded-md bg-bp-skel"></div>
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
};

export default TableSkeleton;
