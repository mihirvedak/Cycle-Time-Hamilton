# IOsense API tracking

All calls are made server-side from `frontend/src/services/iosense.ts`. The browser only
talks to this app's own routes (`/api/auth/*`, `/api/rows`); the IOsense user ID that
authenticates data calls is kept in an httpOnly cookie (`frontend/src/auth/session.ts`).

The app is shown embedded inside the IOsense portal (the platform allows framing only by
`https://iosense.io`), so the session cookie is `SameSite=None; Secure; Partitioned`. A
`SameSite=Lax` cookie is dropped by browsers in that embedded frame, which sends every visit
back to the token page.

Hosts: connector `IOSENSE_BASE_URL` (default `https://connector.iosense.io`), data service
`IOSENSE_DATA_URL` (default `https://datads.iosense.io`).

| # | Purpose | Method + route | Used by | Status |
|---|---------|----------------|---------|--------|
| 1 | Exchange SSO token, get user ID | `GET {connector}/api/retrieve-sso-token/{ssoToken}` | `exchangeSsoToken()` → `/api/auth/sso` | Works with a real token (redirected to the dashboard); response fields not inspected |
| 2 | Rows of an event device (table) | `PUT {data}/api/table/getRows3/{page}/{limit}` | `fetchRows()` → `/api/rows` | Works with a real session (500 rows/page returned) |
| 3 | Field names of the device | `GET {data}/api/getDeviceData/{userId}?devID=` | `fetchSensors()` → `/api/rows` | Works with a real session (the eight expected names matched) |
| 4 | Device name, one device | `GET {data}/api/metaData/device/{devID}` | `fetchDeviceNames()` → `/api/device-names` | Works with a real session (14 of 14 names resolved) |

## 1. SSO login

Two ways in, both ending at the same exchange:

- Link: open the app as `/?token=<SSO token>` → `/api/auth/sso` exchanges it, sets the session
  cookie and redirects to `/` with the token removed from the URL.
- Form: paste the SSO token on `/login`.

Exchange call:

- Headers: `organisation: <IOSENSE_ORGANISATION>` (default `https://iosense.io`) and
  `ou-id: <IOSENSE_OU_ID>` (empty by default). Whether a successful exchange needs either
  header is unconfirmed; a bad token is rejected the same way with or without them.
- Failure: HTTP 400 with `{"success":false,"errors":["Invalid or expired token."]}`
- Success: the app needs the user's ID (a 24-hex Mongo ID). `pickUserId()` looks for `userId`,
  `userID`, `user_id`, `_id`, `id` on the response, its `data` and `user` objects, and finally
  inside the returned JWT's payload; if none is found the error lists the response keys.
- SSO tokens expire (whether they are also single-use is unconfirmed): a rejected token sends
  the user back to `/login` with an error.

## 2. getRows3

- Resource: device ID `Cycle_Time_Tracker` (`CYCLE_TIME_DEVICE_ID`)
- Header: `userID: <user ID from the SSO exchange>` (this route is not on the connector and
  does not take the Bearer token; `{connector}/api/account/table/getRows3/...` returns 404)
- Body: `{ "devID": "Cycle_Time_Tracker", "startTime": "YYYY-MM-DD HH:mm:ss", "endTime": "YYYY-MM-DD HH:mm:ss", "rawData": true }`
  (`devID` and `rawData` are required by the route's validator). Times are wall-clock in the
  table's timezone (`IOSENSE_TIMEZONE`, default `Asia/Kolkata`); epoch milliseconds and ISO 8601
  are rejected with 422 `Invalid value`.
- Paging: `{page}` from 1, `{limit}` = 500; all pages up to 80 are fetched (40,000 rows, about
  ten days at the table's ~3,850 rows/day).
- Response: `{ data: { rows, totalCount, totalPages, currentPage } }`; each row flattens to
  `D0 … D10`, `fromVMS`, `_id`.
- Validation errors: HTTP 422 with `{ "errors": [{ "<field>": "<message>" }] }`
- Source of the contract: Faclon's `io_connect` SDK 1.8.1 (`EventsHandler.get_mongo_data`),
  corrected by real calls.

## 3. Device field names

- `GET {data}/api/getDeviceData/{userId}?devID=Cycle_Time_Tracker` (SDK:
  `EventsHandler.get_device_metadata`). Expected `data.sensors: [{ sensorId, sensorName }]`.
- Used to label columns from the device's own configuration (`components/resolveColumns.ts`):
  if all eight expected names exist, exactly those are shown in the expected order; otherwise
  every device field is shown under its configured name.
- If the call fails, the assumed mapping below is used and the page says so.
- Fallback column mapping (`frontend/src/config/columns.ts`), assumed from the table's column
  order (D0 = Snap Shot Time confirmed):

  | Key | Column |
  |-----|--------|
  | D0 | Snap Shot Time |
  | D1 | Machine |
  | D2 | Product type |
  | D3 | Last 5 min Prod |
  | D4 | Actual Cycle Time |
  | D5 | Rate Cycle Time |
  | D6 | Performance |
  | D7 | Stoppage Time Elapsed |

## 4. Device names

The Machine column stores device IDs (e.g. `HHPLUNSL1_A1`). The UI shows device names instead
(e.g. "Pipe Cutting Machine"): in the Machine column, its filter, and the page header.

- Header: `userID`. Name is read from `data.devName`. Source: `io_connect` SDK
  (`DataAccess.get_device_metadata`).
- One call per device ID, five at a time. `GET {data}/api/metaData/allDevices` was tried and
  dropped: its entries carry only `devID` and `devTypeID`.
- An ID with no name found keeps showing as the ID. Failures never block the table.

## Filtering

Column filters, sorting and pagination run in the browser over the rows getRows3 returned for
the selected time range (presets or a custom From/To).

Every column has a filter under its heading (`components/filters.ts`):

- Machine and Product type (text columns with at most 30 distinct values): pick from a list.
- Number columns: `>50`, `<=7`, `=12`, `12`, or a range `10-20`.
- Snap Shot Time and anything else: the shown text contains what was typed (e.g. `15:35`).

Row order: newest snapshot first; inside one snapshot the machines are in name order (A1 … G2),
so every 5-minute block repeats the same machine sequence. The same tie-break applies when
sorting by any other column.
