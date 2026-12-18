export const RANGE_PRESETS = [
  { id: "1h", label: "Last 1 hour", hours: 1 },
  { id: "8h", label: "Last 8 hours", hours: 8 },
  { id: "24h", label: "Last 24 hours", hours: 24 },
  { id: "7d", label: "Last 7 days", hours: 24 * 7 },
] as const;

export type RangeMode = (typeof RANGE_PRESETS)[number]["id"] | "custom";

type Props = {
  rangeMode: RangeMode;
  onRangeMode: (mode: RangeMode) => void;
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  onApplyCustom: () => void;
  customError: string | null;
  /** Rows after column filters / rows loaded for the time range. */
  shownCount: number;
  totalCount: number;
  activeFilters: number;
  onClearFilters: () => void;
  loading: boolean;
  onRefresh: () => void;
};

const FIELD =
  "rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 disabled:bg-gray-100 disabled:text-gray-500";
const LABEL = "flex flex-col gap-1 text-xs font-medium text-gray-600";
const BUTTON =
  "rounded border border-gray-300 px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-60";

export default function TableToolbar({
  rangeMode,
  onRangeMode,
  from,
  to,
  onFrom,
  onTo,
  onApplyCustom,
  customError,
  shownCount,
  totalCount,
  activeFilters,
  onClearFilters,
  loading,
  onRefresh,
}: Props) {
  return (
    <div className="flex flex-col gap-2 px-4 py-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className={LABEL}>
          Time range
          <select
            data-testid="range-mode"
            value={rangeMode}
            onChange={(event) => onRangeMode(event.target.value as RangeMode)}
            className={FIELD}
          >
            {RANGE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
            <option value="custom">Custom range</option>
          </select>
        </label>

        {rangeMode === "custom" && (
          <>
            <label className={LABEL}>
              From
              <input
                type="datetime-local"
                value={from}
                max={to}
                onChange={(event) => onFrom(event.target.value)}
                className={FIELD}
              />
            </label>
            <label className={LABEL}>
              To
              <input
                type="datetime-local"
                value={to}
                min={from}
                onChange={(event) => onTo(event.target.value)}
                className={FIELD}
              />
            </label>
            <button
              type="button"
              onClick={onApplyCustom}
              disabled={loading}
              className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              Apply
            </button>
          </>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-3">
          <span
            className="text-sm tabular-nums text-gray-600"
            data-testid="row-count"
          >
            {activeFilters > 0
              ? `${shownCount} of ${totalCount} rows`
              : `${totalCount} rows`}
          </span>
          {activeFilters > 0 && (
            <button type="button" onClick={onClearFilters} className={BUTTON}>
              Clear filters
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className={BUTTON}
          >
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
      </div>

      {customError && (
        <p role="alert" className="text-sm text-red-700">
          {customError}
        </p>
      )}
    </div>
  );
}
