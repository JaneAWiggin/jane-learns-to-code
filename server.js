import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './src/config.js';
import { createStatusChecker } from './src/status.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_ROOT = path.join(ROOT, 'public');
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function send(response, statusCode, body, contentType = 'text/plain; charset=utf-8') {
  response.writeHead(statusCode, { 'content-type': contentType });
  response.end(body);
}

async function serveStatic(request, response) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    send(response, 404, 'Not found');
    return;
  }
  const relativePath = pathname === '/' ? 'index.html' : pathname.slice(1);
  const filePath = path.resolve(PUBLIC_ROOT, relativePath);
  if (filePath !== PUBLIC_ROOT && !filePath.startsWith(`${PUBLIC_ROOT}${path.sep}`)) {
    send(response, 404, 'Not found');
    return;
  }
  try {
    const body = await fs.readFile(filePath);
    send(response, 200, body, CONTENT_TYPES[path.extname(filePath)] ?? 'application/octet-stream');
  } catch {
    send(response, 404, 'Not found');
  }
}

export function createServer(targets) {
  const checkStatus = createStatusChecker(targets);
  let inFlight;
  return http.createServer(async (request, response) => {
    if (request.method !== 'GET') {
      send(response, 405, 'Method not allowed');
      return;
    }
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/api/status') {
      try {
        inFlight ??= checkStatus().finally(() => { inFlight = undefined; });
        const result = await inFlight;
        send(response, 200, JSON.stringify(result), 'application/json; charset=utf-8');
      } catch (error) {
        send(response, 500, JSON.stringify({ error: error.message || 'Status check failed' }), 'application/json; charset=utf-8');
      }
      return;
    }
    if (pathname.startsWith('/api/')) {
      send(response, 404, 'Not found');
      return;
    }
    await serveStatic(request, response);
  });
}

function start() {
  const targets = loadConfig(path.join(ROOT, 'config', 'targets.json'));
  const port = Number.parseInt(process.env.PORT ?? '3000', 10);
  const host = process.env.HOST ?? '0.0.0.0';
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 through 65535');
  const server = createServer(targets);
  server.listen(port, host, () => console.log(`Port monitor listening on http://${host}:${port}`));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    start();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
