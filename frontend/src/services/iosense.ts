import "server-only";

/**
 * IOsense calls. Server-only: the user ID that authenticates data requests
 * never reaches the browser. Every route used here is tracked in /iosense.md.
 */

function baseUrl(value: string | undefined, fallback: string): string {
  return (value || fallback).replace(/\/+$/, "");
}

/** Connector: SSO exchange. */
const CONNECTOR_URL = baseUrl(
  process.env.IOSENSE_BASE_URL,
  "https://connector.iosense.io",
);
/** Data service: table rows (getRows3). */
const DATA_URL = baseUrl(
  process.env.IOSENSE_DATA_URL,
  "https://datads.iosense.io",
);
const ORGANISATION = process.env.IOSENSE_ORGANISATION ?? "https://iosense.io";

export const DEVICE_ID =
  process.env.CYCLE_TIME_DEVICE_ID ?? "Cycle_Time_Tracker";

const PAGE_LIMIT = 500;
const MAX_PAGES = 80;
const CONCURRENCY = 5;
const MONGO_ID = /^[0-9a-f]{24}$/i;

export type Row = Record<string, string | number | boolean | null>;

/** A field of the device as configured in IOsense, e.g. { key: "D1", label: "Machine" }. */
export type Sensor = { key: string; label: string };

export type RowsResult = {
  rows: Row[];
  /** Field names from the device's configuration; null if they could not be read. */
  sensors: Sensor[] | null;
  totalPages: number;
  truncated: boolean;
};

export class IosenseError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "IosenseError";
    this.status = status;
  }
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorText(body: unknown, fallback: string): string {
  if (isObject(body) && Array.isArray(body.errors) && body.errors.length > 0) {
    return body.errors
      .map((e) => (typeof e === "string" ? e : JSON.stringify(e)))
      .join("; ");
  }
  return fallback;
}

/**
 * `label` names the call in errors and logs. It is used instead of the URL
 * because the SSO exchange URL contains the SSO token.
 */
async function request(
  label: string,
  url: string,
  init: RequestInit,
): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store" });
  } catch (error) {
    throw new IosenseError(
      502,
      `Could not reach IOsense (${label}): ${error instanceof Error ? error.message : "network error"}`,
    );
  }

  const text = await res.text().catch(() => "");
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Non-JSON body (e.g. an HTML 404 page). Handled by the status check below.
  }

  // IOsense commonly reports failures as HTTP 200 with success:false.
  const failed = !res.ok || (isObject(body) && body.success === false);
  if (!failed) return body;

  console.warn(
    `IOsense ${label} failed: HTTP ${res.status} ${text.slice(0, 300)}`,
  );
  const message = errorText(
    body,
    `IOsense returned HTTP ${res.status} for ${label}`,
  );
  throw new IosenseError(res.status === 401 ? 401 : 502, message);
}

function decodeJwtPayload(token: string): Json {
  try {
    const payload = token.replace(/^bearer\s+/i, "").split(".")[1];
    if (!payload) return {};
    const parsed: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    return isObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

const USER_ID_KEYS = ["userId", "userID", "user_id", "_id", "id"];
const TOKEN_KEYS = ["token", "accessToken", "authorization"];

/** The user's ID, from the exchange response or else from the token itself. */
function pickUserId(body: unknown): string | null {
  if (!isObject(body)) return null;
  const data = isObject(body.data) ? body.data : {};
  const sources: Json[] = [body, data];
  for (const holder of [body, data]) {
    if (isObject(holder.user)) sources.push(holder.user);
  }
  for (const holder of [body, data]) {
    for (const key of TOKEN_KEYS) {
      const token = holder[key];
      if (typeof token === "string") sources.push(decodeJwtPayload(token));
    }
  }

  for (const source of sources) {
    for (const key of USER_ID_KEYS) {
      const value = source[key];
      if (typeof value === "string" && MONGO_ID.test(value)) return value;
    }
  }
  return null;
}

/**
 * GET {connector}/api/retrieve-sso-token/{ssoToken} — exchanges an SSO token
 * from the IOsense portal and returns the signed-in user's ID.
 */
export async function exchangeSsoToken(ssoToken: string): Promise<string> {
  let body: unknown;
  try {
    body = await request(
      "SSO exchange",
      `${CONNECTOR_URL}/api/retrieve-sso-token/${encodeURIComponent(ssoToken)}`,
      {
        method: "GET",
        headers: {
          organisation: ORGANISATION,
          "ou-id": process.env.IOSENSE_OU_ID ?? "",
        },
      },
    );
  } catch (error) {
    // A rejected SSO token arrives as HTTP 400 / success:false; surface it as a 401.
    if (error instanceof IosenseError && error.status === 502) {
      throw new IosenseError(401, error.message);
    }
    throw error;
  }

  const userId = pickUserId(body);
  if (!userId) {
    const keys = isObject(body) ? Object.keys(body).join(", ") : typeof body;
    throw new IosenseError(
      502,
      `SSO exchange succeeded but no user ID was found (response keys: ${keys}). Update pickUserId in services/iosense.ts.`,
    );
  }
  return userId;
}

function flattenRow(raw: unknown): Row | null {
  if (!isObject(raw)) return null;
  const source = isObject(raw.data) ? raw.data : raw;
  const row: Row = {};
  for (const [key, value] of Object.entries(source)) {
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      row[key] = value;
    } else if (value !== undefined) {
      row[key] = JSON.stringify(value);
    }
  }
  if (typeof raw._id === "string") row._id = raw._id;
  return row;
}

/** Timezone of the wall-clock times stored in the table. */
const TABLE_TIMEZONE = process.env.IOSENSE_TIMEZONE ?? "Asia/Kolkata";

/** getRows3 takes startTime/endTime as `YYYY-MM-DD HH:mm:ss` in the table's timezone. */
const tableTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TABLE_TIMEZONE,
  dateStyle: "short",
  timeStyle: "medium",
});

async function fetchRowsPage(
  userId: string,
  page: number,
  start: Date,
  end: Date,
): Promise<{ rows: Row[]; totalPages: number }> {
  const body = await request(
    "getRows3",
    `${DATA_URL}/api/table/getRows3/${page}/${PAGE_LIMIT}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", userID: userId },
      body: JSON.stringify({
        devID: DEVICE_ID,
        startTime: tableTime.format(start),
        endTime: tableTime.format(end),
        rawData: true,
      }),
    },
  );

  const data = isObject(body) ? body.data : null;
  const rawRows = isObject(data) && Array.isArray(data.rows) ? data.rows : [];
  const totalPages =
    isObject(data) && typeof data.totalPages === "number" ? data.totalPages : 1;

  return {
    rows: rawRows.map(flattenRow).filter((row): row is Row => row !== null),
    totalPages,
  };
}

/**
 * GET {data}/api/getDeviceData/{userId}?devID= — the device's configured
 * fields. Returns null on any failure so rows still load without it.
 */
async function fetchSensors(userId: string): Promise<Sensor[] | null> {
  try {
    const body = await request(
      "device metadata",
      `${DATA_URL}/api/getDeviceData/${userId}?devID=${encodeURIComponent(DEVICE_ID)}`,
      { method: "GET" },
    );
    const data = isObject(body) ? body.data : null;
    const list =
      isObject(data) && Array.isArray(data.sensors) ? data.sensors : [];
    const sensors = list.flatMap((item): Sensor[] =>
      isObject(item) &&
      typeof item.sensorId === "string" &&
      typeof item.sensorName === "string"
        ? [{ key: item.sensorId, label: item.sensorName }]
        : [],
    );
    if (sensors.length === 0) {
      console.warn(
        `IOsense device metadata had no sensors (data keys: ${isObject(data) ? Object.keys(data).join(", ") : typeof data})`,
      );
      return null;
    }
    return sensors;
  } catch (error) {
    console.warn("Could not read device metadata", error);
    return null;
  }
}

function deviceName(item: unknown): string | null {
  return isObject(item) &&
    typeof item.devName === "string" &&
    item.devName.trim() !== ""
    ? item.devName.trim()
    : null;
}

/**
 * Names of the given device IDs, from each device's metadata
 * (GET {data}/api/metaData/device/{devID}). IDs with no name are left out;
 * failures are logged and never fail the page.
 */
export async function fetchDeviceNames(
  userId: string,
  ids: string[],
): Promise<Record<string, string>> {
  const names: Record<string, string> = {};

  for (let i = 0; i < ids.length; i += CONCURRENCY) {
    await Promise.all(
      ids.slice(i, i + CONCURRENCY).map(async (id) => {
        try {
          const body = await request(
            "device details",
            `${DATA_URL}/api/metaData/device/${encodeURIComponent(id)}`,
            { method: "GET", headers: { userID: userId } },
          );
          const name = deviceName(isObject(body) ? body.data : null);
          if (name) names[id] = name;
        } catch {
          // Already logged by request(); the ID stays unnamed.
        }
      }),
    );
  }

  return names;
}

/**
 * PUT {data}/api/table/getRows3/{page}/{limit} — every page for the device in
 * the given time range (capped at MAX_PAGES), plus the device's field names.
 */
export async function fetchRows(
  userId: string,
  start: Date,
  end: Date,
): Promise<RowsResult> {
  const [first, sensors] = await Promise.all([
    fetchRowsPage(userId, 1, start, end),
    fetchSensors(userId),
  ]);
  const lastPage = Math.min(first.totalPages, MAX_PAGES);
  const rows = [...first.rows];

  for (let page = 2; page <= lastPage; page += CONCURRENCY) {
    const batch = [];
    for (let p = page; p < page + CONCURRENCY && p <= lastPage; p += 1) {
      batch.push(fetchRowsPage(userId, p, start, end));
    }
    for (const result of await Promise.all(batch)) rows.push(...result.rows);
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(
      `IOsense getRows3 ok: ${rows.length} rows, ${first.totalPages} pages; ` +
        `fields ${JSON.stringify(sensors)}; newest-page sample row ${JSON.stringify(rows[0] ?? null)}`,
    );
  }

  return {
    rows,
    sensors,
    totalPages: first.totalPages,
    truncated: first.totalPages > MAX_PAGES,
  };
}
