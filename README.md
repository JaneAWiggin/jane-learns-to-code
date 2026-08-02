# Port Monitor Dashboard

Small Node.js 20+ dashboard that checks TCP ports and HTTP health endpoints from the server host.

## Run

```sh
npm install
npm start
```

Open `http://localhost:3000`. Use `PORT` to change the port and `HOST` to change the bind address, for example `PORT=8080 HOST=127.0.0.1 npm start`.

## Configure

Edit `config/targets.json` and restart the server. It must contain a non-empty JSON array. Every target needs a unique `id`, `name`, `type` (`tcp` or `http`), and integer `port` from 1 through 65535. TCP targets may omit `host` and default to `127.0.0.1`; HTTP targets require a hostname or IP and a `path` beginning with `/`.

Example:

```json
[
  { "id": "postgres", "name": "PostgreSQL", "type": "tcp", "port": 5432 },
  { "id": "website", "name": "Internal website", "type": "http", "host": "app.internal", "port": 8080, "path": "/health" }
]
```

Invalid JSON or schema values stop startup with a non-zero exit code. Checks use a five-second timeout. HTTP responses from 200 through 399 are `UP`; all other responses and connection failures are `DOWN`.

## Test

```sh
npm test
```
