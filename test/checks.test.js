import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { checkHttp, checkTcp } from '../src/checks.js';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function close(server) {
  return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

test('TCP probe reports reachable and refused ports', async () => {
  const server = net.createServer();
  const port = await listen(server);
  try {
    assert.deepEqual(await checkTcp({ host: '127.0.0.1', port }), { status: 'up' });
    assert.equal((await checkTcp({ host: '127.0.0.1', port: port + 1 })).status, 'down');
  } finally {
    await close(server);
  }
});

test('HTTP probe treats 2xx and 3xx as up and 4xx as down', async () => {
  const server = http.createServer((request, response) => {
    if (request.url === '/redirect') {
      response.writeHead(302, { location: '/ok' });
    } else if (request.url === '/missing') {
      response.writeHead(404);
    } else {
      response.writeHead(200);
    }
    response.end();
  });
  const port = await listen(server);
  try {
    assert.deepEqual(await checkHttp({ host: '127.0.0.1', port, path: '/ok' }), { status: 'up' });
    assert.deepEqual(await checkHttp({ host: '127.0.0.1', port, path: '/redirect' }), { status: 'up' });
    assert.equal((await checkHttp({ host: '127.0.0.1', port, path: '/missing' })).status, 'down');
  } finally {
    await close(server);
  }
});

test('HTTP probe reports connection failures as down', async () => {
  const result = await checkHttp({ host: '127.0.0.1', port: 1, path: '/' });
  assert.equal(result.status, 'down');
  assert.equal(typeof result.error, 'string');
});
