import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConfig } from '../src/config.js';

const tcp = { id: 'db_1', name: 'Database', type: 'tcp', port: 5432 };
const http = { id: 'site', name: 'Website', type: 'http', host: 'example.test', port: 8080, path: '/health?full=1' };

test('validates TCP and HTTP targets and applies the TCP host default', () => {
  const result = validateConfig([tcp, http]);
  assert.deepEqual(result[0], { ...tcp, host: '127.0.0.1' });
  assert.deepEqual(result[1], http);
});

test('rejects an empty or non-array configuration', () => {
  for (const value of [null, {}, [], 'targets']) {
    assert.throws(() => validateConfig(value), /configuration must be a non-empty array/i);
  }
});

test('rejects duplicate or malformed IDs', () => {
  assert.throws(() => validateConfig([{ ...tcp }, { ...tcp }]), /unique/i);
  assert.throws(() => validateConfig([{ ...tcp, id: 'bad id' }]), /id/i);
});

test('rejects invalid target fields and HTTP/TCP-specific fields', () => {
  assert.throws(() => validateConfig([{ ...tcp, port: 0 }]), /port/i);
  assert.throws(() => validateConfig([{ ...tcp, port: 1.5 }]), /port/i);
  assert.throws(() => validateConfig([{ ...tcp, path: '/not-tcp' }]), /path/i);
  assert.throws(() => validateConfig([{ ...http, path: 'health' }]), /path/i);
  assert.throws(() => validateConfig([{ ...http, host: undefined }]), /host/i);
  assert.throws(() => validateConfig([{ ...http, host: 'http://example.test' }]), /host/i);
});
