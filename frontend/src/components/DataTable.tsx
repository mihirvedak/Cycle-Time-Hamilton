import type { ReactNode } from "react";
import type { Column } from "@/config/columns";
import type { Row } from "@/services/iosense";
import { filterPlaceholder, type Filters } from "./filters";
import { formatCell } from "./format";

export type Sort = { key: string; direction: "asc" | "desc" };

type Props = {
  columns: Column[];
  rows: Row[];
  /** Serial number of the first row on this page. */
  firstIndex: number;
  sort: Sort;
  onSort: (key: string) => void;
  filters: Filters;
  onFilter: (key: string, value: string) => void;
  /** Columns listed here filter by picking one of these values; others by typing. */
  filterOptions: Record<string, string[]>;
  /** Shows a friendly label instead of the stored value in one column. */
  valueLabels?: { key: string; labels: Record<string, string> };
  /** Shown in place of the rows when there are none. */
  empty: ReactNode;
};

const FILTER_FIELD =
  "w-full min-w-28 rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-normal text-gray-900 placeholder:text-gray-400";

export default function DataTable({
  columns,
  rows,
  firstIndex,
  sort,
  onSort,
  filters,
  onFilter,
  filterOptions,
  valueLabels,
  empty,
}: Props) {
  const label = (column: Column, value: string) =>
    (column.key === valueLabels?.key && valueLabels.labels[value]) || value;

  return (
    // Scrolls in both directions; the header rows stay pinned to its top.
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full min-w-[960px] border-collapse text-left text-sm">
        <thead className="sticky top-0 z-10 whitespace-nowrap bg-gray-100 text-gray-900 shadow-[0_2px_0_0_var(--color-gray-200)]">
          <tr>
            <th scope="col" className="w-16 px-3 py-4 font-semibold">
              Sr No.
            </th>
            {columns.map((column) => {
              const active = sort.key === column.key;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    active
                      ? sort.direction === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                  className="p-0 font-semibold"
                >
                  <button
                    type="button"
                    onClick={() => onSort(column.key)}
                    className={`flex w-full items-center gap-1.5 px-3 py-4 text-left hover:bg-gray-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${
                      active ? "bg-gray-200" : ""
                    }`}
                  >
                    {column.label}
                    <span aria-hidden className="w-3 text-xs text-gray-500">
                      {active ? (sort.direction === "asc" ? "▲" : "▼") : ""}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
          <tr>
            <td className="px-3 pb-3" />
            {columns.map((column) => {
              const options = filterOptions[column.key];
              const value = filters[column.key] ?? "";
              return (
                <td key={column.key} className="px-3 pb-3">
                  {options ? (
                    <select
                      aria-label={`Filter ${column.label}`}
                      data-filter={column.key}
                      value={options.includes(value) ? value : ""}
                      onChange={(event) =>
                        onFilter(column.key, event.target.value)
                      }
                      className={FILTER_FIELD}
                    >
                      <option value="">All</option>
                      {options.map((option) => (
                        <option key={option} value={option}>
                          {label(column, option)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="search"
                      aria-label={`Filter ${column.label}`}
                      data-filter={column.key}
                      value={value}
                      onChange={(event) =>
                        onFilter(column.key, event.target.value)
                      }
                      placeholder={filterPlaceholder(column.format)}
                      className={FILTER_FIELD}
                    />
                  )}
                </td>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={columns.length + 1}
                className="px-4 py-16 text-center text-sm text-gray-600"
              >
                {empty}
              </td>
            </tr>
          )}
          {rows.map((row, index) => (
            <tr
              key={typeof row._id === "string" ? row._id : firstIndex + index}
              className="border-b border-gray-200 hover:bg-gray-50"
            >
              <td className="px-3 py-4 tabular-nums text-gray-700">
                {firstIndex + index}
              </td>
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`px-3 py-4 ${
                    column.format === "text" ? "" : "tabular-nums"
                  } ${column.format === "datetime" ? "whitespace-nowrap" : ""}`}
                >
                  {(column.key === valueLabels?.key &&
                    valueLabels.labels[String(row[column.key])]) ||
                    formatCell(row[column.key], column.format)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
