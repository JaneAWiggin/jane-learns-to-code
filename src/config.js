import fs from 'node:fs';
import net from 'node:net';

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const HOST_PATTERN = /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

function fail(message) {
  throw new Error(`Invalid target configuration: ${message}`);
}

function validateHost(host) {
  if (typeof host !== 'string' || !host || host.includes('/') || (net.isIP(host) === 0 && !HOST_PATTERN.test(host))) {
    fail('host must be a hostname or IP address, not a URL');
  }
}

export function validateConfig(config) {
  if (!Array.isArray(config) || config.length === 0) {
    fail('configuration must be a non-empty array');
  }

  const ids = new Set();
  return config.map((target, index) => {
    if (!target || typeof target !== 'object' || Array.isArray(target)) fail(`target ${index + 1} must be an object`);
    for (const field of ['id', 'name', 'type']) {
      if (typeof target[field] !== 'string' || !target[field].trim()) fail(`target ${index + 1} ${field} must be a non-empty string`);
    }
    if (!ID_PATTERN.test(target.id)) fail(`target ${index + 1} id is invalid`);
    if (ids.has(target.id)) fail(`target id must be unique: ${target.id}`);
    ids.add(target.id);
    if (!['tcp', 'http'].includes(target.type)) fail(`target ${target.id} type must be tcp or http`);
    if (!Number.isInteger(target.port) || target.port < 1 || target.port > 65535) fail(`target ${target.id} port must be an integer from 1 through 65535`);

    const host = target.host ?? (target.type === 'tcp' ? '127.0.0.1' : undefined);
    if (target.type === 'http' && host === undefined) fail(`target ${target.id} requires host`);
    if (host !== undefined) validateHost(host);
    if (target.type === 'http') {
      if (typeof target.path !== 'string' || !target.path.startsWith('/')) fail(`target ${target.id} path must start with /`);
    } else if (target.path !== undefined) {
      fail(`target ${target.id} path is only allowed for HTTP`);
    }
    return { ...target, host };
  });
}

export function loadConfig(filePath) {
  let text;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    throw new Error(`Unable to read configuration: ${error.message}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`Unable to parse configuration JSON: ${error.message}`);
  }
  return validateConfig(parsed);
}
