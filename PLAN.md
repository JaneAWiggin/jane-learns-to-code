# Port Monitoring Dashboard Implementation Plan

## Scope and Decisions

- Build one Node.js project that performs checks from the server's network and serves the dashboard UI.
- Support two target types: raw TCP ports and HTTP endpoints.
- Read targets from a JSON file at startup. Restart the server after editing the file; live config reload is not required.
- Show current status only. Do not persist checks, calculate uptime, or add a database.
- Use one binary status per card: `up` (green) or `down` (red).
- Do not add authentication. The server is intended for a private network.
- Use Node.js 20+ and built-in `node:http`, `node:net`, and global `fetch`; no frontend build step is required.

## File Structure

```text
.
├── package.json
├── server.js                 # HTTP server, static files, API route, polling loop
├── config/
│   └── targets.json          # Operator-edited target list
├── src/
│   ├── config.js             # Config loading and schema validation
│   ├── checks.js             # TCP and HTTP probe implementations
│   └── status.js              # Concurrent check orchestration and response model
├── public/
│   ├── index.html             # Dashboard shell
│   ├── app.js                 # Fetches status and renders cards
│   └── styles.css             # Responsive dashboard styling
└── README.md                 # Setup, config, and operation instructions
```

`server.js` owns the process lifecycle and should remain small. Keep check behavior in `src/checks.js` so it can be tested independently, and keep browser assets under `public/` so the backend can serve them directly.

## Configuration Schema

Create `config/targets.json` as a JSON array. Every entry has a stable `id`, display `name`, a `type`, and a numeric `port`. HTTP entries additionally have `host` and `path`.

```json
[
  {
    "id": "postgres",
    "name": "PostgreSQL",
    "type": "tcp",
    "port": 5432
  },
  {
    "id": "website",
    "name": "Internal website",
    "type": "http",
    "host": "app.internal",
    "port": 8080,
    "path": "/health"
  }
]
```

Schema rules:

- The root value must be a non-empty array.
- `id`, `name`, and `type` must be non-empty strings; `id` must be unique and contain only letters, numbers, `_`, or `-`.
- `type` must be exactly `tcp` or `http`.
- `port` must be an integer from `1` through `65535`.
- `host` is optional for TCP and defaults to `127.0.0.1`; when provided, it must be a hostname or IP address, not a URL. HTTP requires `host`.
- `path` is required for HTTP, must start with `/`, and may include a query string. It is not allowed for TCP.
- Reject invalid configuration at startup with a clear error and a non-zero exit code rather than silently skipping a target.

The implementation may accept an optional `timeoutMs` top-level server setting later, but the first version should use a code constant (`5000` ms) to keep the operator-facing schema minimal.

## Backend API

### `GET /api/status`

Run all configured checks concurrently and return the current result. Do not cache results between requests: each API request represents a fresh check cycle. The frontend polls this endpoint every 10 seconds, and the server should reject overlapping cycles by returning the in-flight cycle's result or by serializing requests; the simpler implementation is to share the in-flight promise.

Successful response: `200 application/json`

```json
{
  "checkedAt": "2026-08-02T12:34:56.789Z",
  "targets": [
    {
      "id": "postgres",
      "name": "PostgreSQL",
      "type": "tcp",
      "host": "127.0.0.1",
      "port": 5432,
      "status": "up"
    },
    {
      "id": "website",
      "name": "Internal website",
      "type": "http",
      "host": "app.internal",
      "port": 8080,
      "path": "/health",
      "status": "down"
    }
  ]
}
```

`status` is always exactly `up` or `down`. The API may include a non-sensitive `error` string for operator troubleshooting, but the UI must not depend on it and should still render only the binary state. Do not return credentials, request bodies, or arbitrary exception stacks.

Return `500` with `{ "error": "..." }` only for server/configuration failures. A failed target check is not an API failure; it is a normal `200` response with that target marked `down`.

Other backend behavior:

- `GET /` serves `public/index.html`.
- Serve only known files under `public/`; prevent path traversal and return `404` for unknown paths.
- Return `404` for unsupported API paths and `405` for non-`GET` methods.
- Bind to `0.0.0.0` by default, with `PORT` (default `3000`) and optional `HOST` environment variables.

## Port-Checking Logic

### TCP probe

1. Create a `net.createConnection({ host: target.host ?? "127.0.0.1", port })` socket.
2. Resolve `up` on the socket's `connect` event.
3. Set a 5-second timeout; timeout, DNS errors, connection refusal, and other socket errors resolve to `down`.
4. Always destroy the socket after the result so checks do not leave open connections.

### HTTP probe

1. Construct `http://${host}:${port}${path}`. Do not support HTTPS in the first version; use `https` as a future explicit config capability rather than guessing.
2. Call global `fetch` with `method: "GET"`, `redirect: "manual"`, an `AbortSignal.timeout(5000)`, and no request body. Treat a returned `3xx` response as `up` without following it.
3. Mark the target `up` for any HTTP response with status `200` through `399`; mark it `down` for `4xx`, `5xx`, aborts, DNS failures, connection failures, malformed URLs, or other exceptions.
4. Do not read or retain the response body beyond what `fetch` requires; cancel/consume it as appropriate to release the connection.

Both probe functions return a normalized internal result such as `{ status: "up" }` or `{ status: "down", error: "timeout" }`. `src/status.js` maps results back to the target order from the config and uses `Promise.all`, ensuring one failed target cannot prevent other cards from rendering.

## Frontend Structure

Use plain HTML, CSS, and browser JavaScript. No React, bundler, or client-side router is needed for this small private dashboard.

- `index.html` contains the page title, a header with the last checked time, a refresh button, an empty `#targets` grid, and an accessible loading/error region.
- `app.js` calls `GET /api/status` on initial load, then every 10 seconds. Ignore stale responses using a request sequence number, render targets in API order, and show a page-level error only when the API request itself fails.
- Each target card includes its configured name, target address (`host:port`, plus HTTP path where applicable), and a large status indicator labeled `UP` or `DOWN`. Use semantic status text in addition to color so green/red is not the only signal.
- The refresh button triggers an immediate fetch and is disabled while that request is active.
- `styles.css` uses a responsive CSS grid: multiple cards on desktop and one-column cards on narrow screens. Keep the visual system deliberately simple: neutral page background, high-contrast cards, green `up` accent, red `down` accent, and a clear empty/loading state.

## Runtime Flow

1. `server.js` loads and validates `config/targets.json` before opening the listener.
2. A browser requests `/`; the server serves the static dashboard.
3. The browser requests `/api/status`.
4. The backend starts one TCP or HTTP probe per target from the server host, with a 5-second per-target timeout.
5. The backend returns the normalized JSON response, and the browser replaces the grid contents.
6. The browser repeats the check every 10 seconds. No state is written to disk.

## Running It

Prerequisites: Node.js 20 or newer.

```sh
npm install
npm start
```

Open `http://localhost:3000`. To listen on another port:

```sh
PORT=8080 npm start
```

Edit `config/targets.json` and restart `npm start` to apply changes. For a private-server deployment, run it under the host's process supervisor (for example, systemd), expose only the chosen private interface/firewall zone, and let the dashboard's checks originate from that server. The initial `package.json` should provide at least:

```json
{
  "name": "port-monitor-dashboard",
  "private": true,
  "type": "module",
  "engines": { "node": ">=20" },
  "scripts": {
    "start": "node server.js"
  }
}
```

## Verification Checklist

- Start with one reachable and one unreachable TCP target; confirm cards show `UP` and `DOWN` independently.
- Start an HTTP target returning `200`, a target returning `404`, and an unreachable target; confirm only `2xx`/`3xx` are green.
- Confirm a slow or unreachable target returns within 5 seconds and does not block other cards.
- Test invalid JSON, duplicate IDs, invalid ports, and missing HTTP paths; confirm startup fails clearly.
- Edit the config, restart, and confirm the new card appears.
- Check desktop and narrow viewport rendering, manual refresh, polling, and API failure states.
