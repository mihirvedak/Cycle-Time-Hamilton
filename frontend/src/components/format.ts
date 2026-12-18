import type { ColumnFormat } from "@/config/columns";
import type { Row } from "@/services/iosense";

export type CellValue = Row[string] | undefined;

const EMPTY = "—";
const NAIVE_DATETIME = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatDateTime(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

/** Value for an <input type="datetime-local">, in the browser's timezone. */
export function toLocalInput(date: Date): string {
  return formatDateTime(date).slice(0, 16).replace(" ", "T");
}

export function toNumber(value: CellValue): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function formatCell(value: CellValue, format: ColumnFormat): string {
  if (value === null || value === undefined || value === "") return EMPTY;

  if (format === "datetime") {
    // Already a wall-clock string with no timezone: show it as stored.
    if (typeof value === "string" && NAIVE_DATETIME.test(value)) {
      return value.replace("T", " ");
    }
    if (typeof value === "string" || typeof value === "number") {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) return formatDateTime(date);
    }
    return String(value);
  }

  if (format === "integer" || format === "decimal") {
    const number = toNumber(value);
    if (number === null) return String(value);
    return format === "decimal" ? number.toFixed(2) : String(number);
  }

  return String(value);
}

export function compareCells(a: CellValue, b: CellValue): number {
  const aEmpty = a === null || a === undefined || a === "";
  const bEmpty = b === null || b === undefined || b === "";
  if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : aEmpty ? -1 : 1;

  const aNumber = toNumber(a);
  const bNumber = toNumber(b);
  if (aNumber !== null && bNumber !== null) return aNumber - bNumber;

  return String(a).localeCompare(String(b), undefined, { numeric: true });
}
