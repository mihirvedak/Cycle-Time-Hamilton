import type { ColumnFormat } from "@/config/columns";
import { toNumber, type CellValue } from "./format";

/** Column key → what the user typed or picked. Empty/missing means no filter. */
export type Filters = Record<string, string>;

/** `value` is the stored cell value, `shown` the text displayed for it. */
export type Matcher = (value: CellValue, shown: string) => boolean;

const NUMBER = String.raw`-?\d+(?:\.\d+)?`;
const COMPARISON = new RegExp(`^(>=|<=|>|<|=)?\\s*(${NUMBER})$`);
const RANGE = new RegExp(
  `^(${NUMBER})\\s*(?:-|to|\\.\\.)\\s*(${NUMBER})$`,
  "i",
);

function numericMatcher(filter: string): Matcher | null {
  const range = RANGE.exec(filter);
  if (range) {
    const low = Math.min(Number(range[1]), Number(range[2]));
    const high = Math.max(Number(range[1]), Number(range[2]));
    return (value) => {
      const number = toNumber(value);
      return number !== null && number >= low && number <= high;
    };
  }

  const comparison = COMPARISON.exec(filter);
  if (!comparison) return null;
  const operator = comparison[1] ?? "=";
  const target = Number(comparison[2]);
  return (value) => {
    const number = toNumber(value);
    if (number === null) return false;
    switch (operator) {
      case ">":
        return number > target;
      case ">=":
        return number >= target;
      case "<":
        return number < target;
      case "<=":
        return number <= target;
      default:
        return number === target;
    }
  };
}

/**
 * Builds the test for one column's filter, or null if the filter is empty.
 * - exact: the value was picked from a list, so it must match exactly.
 * - number columns: `>50`, `<=7`, `=12`, `12`, `10-20`.
 * - anything else: the shown text contains the typed text.
 */
export function buildMatcher(
  filter: string,
  format: ColumnFormat,
  exact: boolean,
): Matcher | null {
  if (exact) {
    return filter === "" ? null : (value) => String(value ?? "") === filter;
  }

  const typed = filter.trim();
  if (typed === "") return null;

  if (format === "integer" || format === "decimal") {
    const numeric = numericMatcher(typed);
    if (numeric) return numeric;
  }

  const needle = typed.toLowerCase();
  return (_value, shown) => shown.toLowerCase().includes(needle);
}

export function filterPlaceholder(format: ColumnFormat): string {
  if (format === "integer" || format === "decimal") return ">50 or 10-20";
  if (format === "datetime") return "e.g. 15:35";
  return "Contains…";
}
