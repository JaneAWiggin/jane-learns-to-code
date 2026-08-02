import { checkTarget } from './checks.js';

export function createStatusChecker(targets, probe = checkTarget) {
  return async function checkStatus() {
    const results = await Promise.all(targets.map(async (target) => {
      try {
        const result = await probe(target);
        return { ...target, ...result, status: result.status === 'up' ? 'up' : 'down' };
      } catch (error) {
        return { ...target, status: 'down', error: error.message || 'check failed' };
      }
    }));
    return { checkedAt: new Date().toISOString(), targets: results };
  };
}
