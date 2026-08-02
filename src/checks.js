import net from 'node:net';

export const CHECK_TIMEOUT_MS = 5000;

export function checkTcp(target) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: target.host ?? '127.0.0.1', port: target.port });
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(CHECK_TIMEOUT_MS, () => finish({ status: 'down', error: 'timeout' }));
    socket.once('connect', () => finish({ status: 'up' }));
    socket.once('error', (error) => finish({ status: 'down', error: error.code ?? 'connection failed' }));
  });
}

function formatHost(host) {
  return net.isIP(host) === 6 ? `[${host}]` : host;
}

export async function checkHttp(target) {
  try {
    const response = await fetch(`http://${formatHost(target.host)}:${target.port}${target.path}`, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS)
    });
    response.body?.cancel();
    return response.status >= 200 && response.status <= 399
      ? { status: 'up' }
      : { status: 'down', error: `http ${response.status}` };
  } catch (error) {
    return { status: 'down', error: error.name === 'TimeoutError' ? 'timeout' : (error.code ?? error.name ?? 'request failed') };
  }
}

export async function checkTarget(target) {
  return target.type === 'tcp' ? checkTcp(target) : checkHttp(target);
}
