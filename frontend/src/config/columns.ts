export type ColumnFormat = "datetime" | "text" | "integer" | "decimal";

export type Column = {
  /** Key in the getRows3 row (`rawData: true` returns D0, D1, ...). */
  key: string;
  label: string;
  format: ColumnFormat;
};

/**
 * Column order of the Cycle_Time_Tracker table. The D-index of each column is
 * assumed from the table layout; adjust the keys here if a column shows the
 * wrong value.
 */
export const COLUMNS: Column[] = [
  { key: "D0", label: "Snap Shot Time", format: "datetime" },
  { key: "D1", label: "Machine", format: "text" },
  { key: "D2", label: "Product type", format: "text" },
  { key: "D3", label: "Last 5 min Prod", format: "integer" },
  { key: "D4", label: "Actual Cycle Time", format: "decimal" },
  { key: "D5", label: "Rate Cycle Time", format: "decimal" },
  { key: "D6", label: "Performance", format: "decimal" },
  { key: "D7", label: "Stoppage Time Elapsed", format: "integer" },
];

export const TIME_KEY = "D0";
export const MACHINE_KEY = "D1";
