import { COLUMNS, MACHINE_KEY, TIME_KEY, type Column } from "@/config/columns";
import type { Row, Sensor } from "@/services/iosense";

export type ResolvedColumns = {
  columns: Column[];
  /** Field holding the machine name, or null if there is none to filter on. */
  machineKey: string | null;
  /** Field holding the snapshot time, or null if there is none. */
  timeKey: string | null;
  /**
   * device: names come from the device's configuration.
   * assumed: device configuration unavailable, COLUMNS order is assumed.
   * raw: rows do not match COLUMNS either, fields are shown as they are.
   */
  source: "device" | "assumed" | "raw";
};

function normalise(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function labelOf(key: string): string {
  return normalise(COLUMNS.find((column) => column.key === key)?.label ?? "");
}

const MACHINE_LABEL = labelOf(MACHINE_KEY);
const TIME_LABEL = labelOf(TIME_KEY);

function keyByLabel(columns: Column[], label: string): string | null {
  return (
    columns.find((column) => normalise(column.label) === label)?.key ?? null
  );
}

function fromSensors(sensors: Sensor[]): ResolvedColumns {
  const byLabel = new Map(
    sensors.map((sensor) => [normalise(sensor.label), sensor]),
  );
  const matched = COLUMNS.map((column) => ({
    column,
    sensor: byLabel.get(normalise(column.label)),
  }));

  let columns: Column[];
  if (matched.every((match) => match.sensor)) {
    // Every expected column exists on the device: show exactly those, in order.
    columns = matched.map(({ column, sensor }) => ({
      key: sensor!.key,
      label: sensor!.label,
      format: column.format,
    }));
  } else {
    // Names differ from what is expected: show every device field as named there.
    const formats = new Map(
      COLUMNS.map((column) => [normalise(column.label), column.format]),
    );
    columns = sensors.map((sensor) => ({
      key: sensor.key,
      label: sensor.label,
      format:
        formats.get(normalise(sensor.label)) ??
        (sensor.key === TIME_KEY ? "datetime" : "text"),
    }));
  }

  return {
    columns,
    machineKey: keyByLabel(columns, MACHINE_LABEL),
    timeKey:
      keyByLabel(columns, TIME_LABEL) ??
      (columns.some((column) => column.key === TIME_KEY) ? TIME_KEY : null),
    source: "device",
  };
}

export function resolveColumns(
  rows: Row[],
  sensors: Sensor[] | null,
): ResolvedColumns {
  if (sensors && sensors.length > 0) return fromSensors(sensors);

  const assumed: ResolvedColumns = {
    columns: COLUMNS,
    machineKey: MACHINE_KEY,
    timeKey: TIME_KEY,
    source: "assumed",
  };
  if (rows.length === 0) return assumed;

  const keys = new Set<string>();
  for (const row of rows.slice(0, 50)) {
    for (const key of Object.keys(row)) keys.add(key);
  }
  if (COLUMNS.some((column) => keys.has(column.key))) return assumed;

  keys.delete("_id");
  return {
    columns: [...keys].map((key) => ({ key, label: key, format: "text" })),
    machineKey: null,
    timeKey: null,
    source: "raw",
  };
}
