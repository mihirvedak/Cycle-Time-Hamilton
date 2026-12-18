"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { TIME_KEY, type Column } from "@/config/columns";
import type { Row } from "@/services/iosense";
import DataTable, { type Sort } from "./DataTable";
import LogoutButton from "./LogoutButton";
import Pagination from "./Pagination";
import TableToolbar, { RANGE_PRESETS, type RangeMode } from "./TableToolbar";
import { buildMatcher, type Filters, type Matcher } from "./filters";
import { compareCells, formatCell, toLocalInput } from "./format";
import { resolveColumns } from "./resolveColumns";
import { useDeviceNames } from "./useDeviceNames";
import { useRows, type RowsQuery } from "./useRows";

const DEFAULT_MODE = "24h" satisfies RangeMode;
const HOUR_MS = 60 * 60 * 1000;
/** Text columns with at most this many distinct values filter with a dropdown. */
const MAX_FILTER_OPTIONS = 30;

function presetQuery(mode: Exclude<RangeMode, "custom">): RowsQuery {
  const preset = RANGE_PRESETS.find((item) => item.id === mode);
  const end = new Date();
  const start = new Date(end.getTime() - (preset?.hours ?? 24) * HOUR_MS);
  return { start: start.toISOString(), end: end.toISOString() };
}

function distinctValues(rows: Row[], key: string): string[] {
  const values = new Set<string>();
  for (const row of rows) {
    const value = row[key];
    if (value !== null && value !== undefined && value !== "") {
      values.add(String(value));
    }
  }
  return [...values].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
}

const noopSubscribe = () => () => {};

/** Renders only in the browser: the default range depends on the local clock. */
export default function CycleTimeDashboard({ deviceId }: { deviceId: string }) {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  if (!mounted) return <DashboardSkeleton />;
  return <Dashboard deviceId={deviceId} />;
}

export function DashboardSkeleton() {
  return (
    <div className="px-4 py-16 text-center text-sm text-gray-500">Loading…</div>
  );
}

function Dashboard({ deviceId }: { deviceId: string }) {
  const [initial] = useState(() => presetQuery(DEFAULT_MODE));
  const [query, setQuery] = useState<RowsQuery>(initial);
  const [rangeMode, setRangeMode] = useState<RangeMode>(DEFAULT_MODE);
  const [from, setFrom] = useState(() => toLocalInput(new Date(initial.start)));
  const [to, setTo] = useState(() => toLocalInput(new Date(initial.end)));
  const [customError, setCustomError] = useState<string | null>(null);

  const [filters, setFilters] = useState<Filters>({});
  const [sort, setSort] = useState<Sort>({ key: TIME_KEY, direction: "desc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { rows, sensors, truncated, error, loading } = useRows(query);

  const { columns, machineKey, timeKey, source } = useMemo(
    () => resolveColumns(rows, sensors),
    [rows, sensors],
  );

  // Text columns with few distinct values (Machine, Product type) get a dropdown.
  const filterOptions = useMemo(() => {
    const options: Record<string, string[]> = {};
    for (const column of columns) {
      if (column.format !== "text") continue;
      const values = distinctValues(rows, column.key);
      if (values.length > 0 && values.length <= MAX_FILTER_OPTIONS) {
        options[column.key] = values;
      }
    }
    return options;
  }, [rows, columns]);

  // The Machine column stores device IDs; show their device names instead.
  const nameIds = useMemo(
    () => [deviceId, ...(machineKey ? distinctValues(rows, machineKey) : [])],
    [deviceId, rows, machineKey],
  );
  const deviceNames = useDeviceNames(nameIds);

  const visible = useMemo(() => {
    const shown = (row: Row, column: Column) =>
      (column.key === machineKey && deviceNames[String(row[column.key])]) ||
      formatCell(row[column.key], column.format);

    const active: { column: Column; matches: Matcher }[] = [];
    for (const column of columns) {
      const value = filters[column.key] ?? "";
      const options = filterOptions[column.key];
      // A picked value that is absent from the loaded range behaves as "All".
      if (options && !options.includes(value)) continue;
      const matches = buildMatcher(value, column.format, Boolean(options));
      if (matches) active.push({ column, matches });
    }

    const filtered =
      active.length === 0
        ? rows
        : rows.filter((row) =>
            active.every(({ column, matches }) =>
              matches(row[column.key], shown(row, column)),
            ),
          );

    const sortColumn = columns.find((column) => column.key === sort.key);
    if (!sortColumn) return { rows: filtered, activeFilters: active.length };

    const factor = sort.direction === "asc" ? 1 : -1;
    // Sorting by Machine follows what is shown (the device name).
    const sortValue = (row: Row) =>
      sortColumn.key === machineKey
        ? shown(row, sortColumn)
        : row[sortColumn.key];
    // Ties keep a fixed sequence: newest snapshot first, and inside one
    // snapshot the machines in device ID order (A1 ... G2), the same every time.
    const sorted = [...filtered].sort(
      (a, b) =>
        factor * compareCells(sortValue(a), sortValue(b)) ||
        (timeKey && sortColumn.key !== timeKey
          ? compareCells(b[timeKey], a[timeKey])
          : 0) ||
        (machineKey ? compareCells(a[machineKey], b[machineKey]) : 0),
    );
    return { rows: sorted, activeFilters: active.length };
  }, [
    rows,
    columns,
    filters,
    filterOptions,
    machineKey,
    timeKey,
    sort,
    deviceNames,
  ]);

  const pageCount = Math.max(1, Math.ceil(visible.rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const firstIndex = (currentPage - 1) * pageSize;
  const pageRows = visible.rows.slice(firstIndex, firstIndex + pageSize);

  function applyCustom() {
    const start = new Date(from);
    const end = new Date(to);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setCustomError("Choose both a From and a To time.");
      return;
    }
    if (start >= end) {
      setCustomError("From must be earlier than To.");
      return;
    }
    setCustomError(null);
    setPage(1);
    setQuery({ start: start.toISOString(), end: end.toISOString() });
  }

  function changeRangeMode(mode: RangeMode) {
    setRangeMode(mode);
    setCustomError(null);
    if (mode === "custom") return; // Wait for Apply.
    setPage(1);
    setQuery(presetQuery(mode));
  }

  function refresh() {
    if (rangeMode === "custom") applyCustom();
    else setQuery(presetQuery(rangeMode));
  }

  function changeSort(key: string) {
    setPage(1);
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" },
    );
  }

  function changeFilter(key: string, value: string) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function clearFilters() {
    setPage(1);
    setFilters({});
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-4">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">
            Cycle Time Tracker
          </h1>
          <p className="text-sm text-gray-600">
            {deviceNames[deviceId] ?? (
              <>
                Device <span className="font-mono">{deviceId}</span>
              </>
            )}
          </p>
        </div>
        <LogoutButton />
      </header>

      <TableToolbar
        rangeMode={rangeMode}
        onRangeMode={changeRangeMode}
        from={from}
        to={to}
        onFrom={setFrom}
        onTo={setTo}
        onApplyCustom={applyCustom}
        customError={customError}
        shownCount={visible.rows.length}
        totalCount={rows.length}
        activeFilters={visible.activeFilters}
        onClearFilters={clearFilters}
        loading={loading}
        onRefresh={refresh}
      />

      {truncated && (
        <p className="mx-4 mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          This range has more rows than can be loaded at once, so only part of
          it is shown. Choose a shorter time range to see everything.
        </p>
      )}
      {source === "assumed" && rows.length > 0 && (
        <p className="mx-4 mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Column names could not be read from the device, so an assumed column
          order is used. Values may sit under the wrong heading.
        </p>
      )}
      {source === "raw" && (
        <p className="mx-4 mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Column names could not be read from the device and its rows do not use
          the expected fields, so the raw fields are shown.
        </p>
      )}

      {error ? (
        <div role="alert" className="px-4 py-12 text-center">
          <p className="text-sm font-medium text-red-700">
            Could not load rows
          </p>
          <p className="mt-1 text-sm text-gray-700">{error}</p>
          <button
            type="button"
            onClick={refresh}
            className="mt-4 rounded border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-50"
          >
            Try again
          </button>
        </div>
      ) : loading && rows.length === 0 ? (
        <DashboardSkeleton />
      ) : rows.length === 0 ? (
        <p className="px-4 py-16 text-center text-sm text-gray-600">
          No rows in this time range. Try a longer range.
        </p>
      ) : (
        <div
          className={`flex min-h-0 flex-1 flex-col ${loading ? "opacity-60" : ""}`}
          aria-busy={loading}
        >
          <DataTable
            columns={columns}
            rows={pageRows}
            firstIndex={firstIndex + 1}
            sort={sort}
            onSort={changeSort}
            filters={filters}
            onFilter={changeFilter}
            filterOptions={filterOptions}
            valueLabels={
              machineKey ? { key: machineKey, labels: deviceNames } : undefined
            }
            empty={
              <>
                No rows match the column filters.{" "}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="font-medium text-blue-700 underline hover:text-blue-900"
                >
                  Clear filters
                </button>
              </>
            }
          />
          <Pagination
            page={currentPage}
            pageSize={pageSize}
            total={visible.rows.length}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </div>
      )}
    </>
  );
}
