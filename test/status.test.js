import test from 'node:test';
import assert from 'node:assert/strict';
import { createStatusChecker } from '../src/status.js';

test('runs checks concurrently, preserves config order, and returns a timestamp', async () => {
  const targets = [
    { id: 'slow', name: 'Slow', type: 'tcp', host: 'localhost', port: 1 },
    { id: 'fast', name: 'Fast', type: 'http', host: 'localhost', port: 2, path: '/' }
  ];
  const started = [];
  const check = async (target) => {
    started.push(target.id);
    await new Promise((resolve) => setTimeout(resolve, target.id === 'slow' ? 20 : 1));
    return { status: target.id === 'slow' ? 'down' : 'up' };
  };
  const checkStatus = createStatusChecker(targets, check);
  const result = await checkStatus();
  assert.deepEqual(started, ['slow', 'fast']);
  assert.match(result.checkedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(result.targets.map((target) => Object.fromEntries(
    Object.entries(target).filter(([, value]) => value !== undefined)
  )), [
    { ...targets[0], status: 'down' },
    { ...targets[1], status: 'up' }
  ]);
});

test('normalizes a rejected target check to down without failing the cycle', async () => {
  const target = { id: 'broken', name: 'Broken', type: 'tcp', host: 'localhost', port: 1 };
  const result = await createStatusChecker([target], async () => { throw new Error('secret stack'); })();
  assert.deepEqual(result.targets[0], { ...target, status: 'down', error: 'secret stack' });
});
