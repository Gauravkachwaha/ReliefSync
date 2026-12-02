import React from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Skeleton } from "./Spinner";

const PRIORITY_CLASS = { 1: "", 2: "hidden lg:table-cell", 3: "hidden xl:table-cell" };
const ALIGN = { left: "text-left", right: "text-right", center: "text-center" };
const RAIL = {
  critical: "border-l-critical",
  high: "border-l-high",
  medium: "border-l-medium",
  low: "border-l-border-strong",
};

const keyOf = (row, index, getRowKey) => (getRowKey ? getRowKey(row) : (row._id ?? row.id ?? index));
const valueOf = (column, row) => (column.cell ? column.cell(row) : row[column.key]);

/**
 * Real <table> from tablet up; stacked list on phones.
 *
 * columns: [{ key, header, cell?(row), align?, priority?, sortable? }]
 *   priority 1 = always shown (default), 2 = from lg, 3 = from xl.
 *   On phones the first column is the row title and the second its subtitle;
 *   the other priority-1 columns follow as label/value pairs.
 * getRowTone(row) -> "critical" | "high" | "medium" | "low" draws the severity rail.
 */
export function DataTable({
  columns,
  rows = [],
  caption,
  loading = false,
  skeletonRows = 6,
  empty = null,
  getRowKey,
  getRowHref,
  onRowClick,
  getRowTone,
  sort,
  onSort,
  className = "",
}) {
  const interactive = Boolean(getRowHref || onRowClick);
  const mobileColumns = columns.filter((c) => (c.priority ?? 1) === 1);
  const [titleCol, subtitleCol, ...restCols] = mobileColumns;

  if (!loading && rows.length === 0 && empty) return empty;

  const railClass = (row) => (getRowTone && RAIL[getRowTone(row)] ? `border-l-[3px] ${RAIL[getRowTone(row)]}` : "border-l-[3px] border-l-transparent");

  const renderRowLink = (row, children) => {
    if (getRowHref) {
      return (
        <Link to={getRowHref(row)} className="block focus-visible:outline-offset-[-2px]">
          {children}
        </Link>
      );
    }
    return children;
  };

  return (
    <div className={`bg-surface border border-border rounded-lg overflow-hidden ${className}`}>
      {/* Tablet and up */}
      <table className="hidden md:table w-full text-sm" aria-busy={loading || undefined}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-surface-subtle border-b border-border">
          <tr>
            {columns.map((column) => {
              const sortable = column.sortable && onSort;
              const active = sort?.key === column.key;
              const ariaSort = active ? (sort.direction === "asc" ? "ascending" : "descending") : sortable ? "none" : undefined;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={ariaSort}
                  className={`px-4 py-2.5 eyebrow font-semibold ${ALIGN[column.align] || ALIGN.left} ${PRIORITY_CLASS[column.priority ?? 1]}`}
                >
                  {sortable ? (
                    <button type="button" onClick={() => onSort(column.key)} className="inline-flex items-center gap-1 uppercase tracking-[0.08em] hover:text-ink">
                      {column.header}
                      {active && (sort.direction === "asc" ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />)}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {loading
            ? Array.from({ length: skeletonRows }).map((_, i) => (
                <tr key={i} className="h-12">
                  {columns.map((column) => (
                    <td key={column.key} className={`px-4 py-3 ${PRIORITY_CLASS[column.priority ?? 1]}`}>
                      <Skeleton className="h-4 w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row, index) => (
                <tr
                  key={keyOf(row, index, getRowKey)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  tabIndex={onRowClick && !getRowHref ? 0 : undefined}
                  onKeyDown={
                    onRowClick && !getRowHref
                      ? (event) => {
                          if (event.key === "Enter" && event.target === event.currentTarget) onRowClick(row);
                        }
                      : undefined
                  }
                  className={`min-h-12 ${interactive ? "cursor-pointer hover:bg-surface-subtle" : ""}`}
                >
                  {columns.map((column, ci) => (
                    <td
                      key={column.key}
                      className={`px-4 py-3 align-middle ${ALIGN[column.align] || ALIGN.left} ${PRIORITY_CLASS[column.priority ?? 1]} ${ci === 0 ? railClass(row) : ""}`}
                    >
                      {ci === 0 && getRowHref ? (
                        <Link to={getRowHref(row)} className="hover:underline underline-offset-2">
                          {valueOf(column, row)}
                        </Link>
                      ) : (
                        valueOf(column, row)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>

      {/* Phones */}
      <ul className="md:hidden divide-y divide-border" aria-busy={loading || undefined} aria-label={caption}>
        {loading
          ? Array.from({ length: Math.min(skeletonRows, 4) }).map((_, i) => (
              <li key={i} className="p-4 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </li>
            ))
          : rows.map((row, index) => (
              <li key={keyOf(row, index, getRowKey)} className={railClass(row)}>
                {renderRowLink(
                  row,
                  <div
                    role={onRowClick && !getRowHref ? "button" : undefined}
                    tabIndex={onRowClick && !getRowHref ? 0 : undefined}
                    onClick={onRowClick && !getRowHref ? () => onRowClick(row) : undefined}
                    onKeyDown={
                      onRowClick && !getRowHref
                        ? (event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              onRowClick(row);
                            }
                          }
                        : undefined
                    }
                    className="p-4 min-h-11"
                  >
                    {titleCol && <div className="font-medium text-ink break-words">{valueOf(titleCol, row)}</div>}
                    {subtitleCol && <div className="text-sm text-ink-secondary mt-0.5 break-words">{valueOf(subtitleCol, row)}</div>}
                    {restCols.length > 0 && (
                      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                        {restCols.map((column) => (
                          <div key={column.key} className="min-w-0">
                            <dt className="eyebrow">{column.header}</dt>
                            <dd className="text-ink break-words">{valueOf(column, row)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>,
                )}
              </li>
            ))}
      </ul>
    </div>
  );
}

export default DataTable;
