import test from 'node:test';
import assert from 'node:assert/strict';
import { PROGRESS_KEY, normalizeNumber, judgeNumber, judgeGrid, blankGrid, readProgress, recordAttempt, saveProgress } from '../src/trials/logic.js';

test('numeric answers accept equivalent formatting without accepting expressions or malformed values', () => {
  for (const value of ['1,234', '001234.00', '１２３４', '+1234']) assert.ok(judgeNumber(value, '1234'));
  assert.ok(judgeNumber('-0.50', '-0.5'));
  assert.ok(judgeNumber('0.000', '0'));
  for (const value of ['', 'Infinity', 'NaN', '1,23,4', '1234 dollars', '617*2', '1234oops', '1e3']) assert.equal(judgeNumber(value, '1234'), false);
  assert.equal(normalizeNumber('99999999999999999999'), '99999999999999999999');
  assert.equal(judgeNumber('99999999999999999998', '99999999999999999999'), false);
});

test('ARC needs exact dimensions and every color, and editing a cell does not mutate another row', () => {
  const correct = [[1, 2], [3, 4]];
  assert.ok(judgeGrid(correct, correct));
  for (const grid of [[[1, 2]], [[1, 2, 0], [3, 4, 0]], [[1, 2], [3, 0]], [['1', 2], [3, 4]], null]) assert.equal(judgeGrid(grid, correct), false);
  const grid = blankGrid(2, 2); grid[0][0] = 4;
  assert.equal(grid[1][0], 0);
  assert.throws(() => blankGrid(0, 4));
});

test('wrong attempts cannot unlock a level, replay is idempotent, and unrelated story storage stays intact', () => {
  const values = new Map([['hongmen-v2', 'story-save']]);
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  let p = readProgress(storage, ['math-1', 'arc-1']);
  p = recordAttempt(p, 'math-1', false);
  assert.deepEqual(p.solved, []);
  p = recordAttempt(p, 'math-1', true);
  p = recordAttempt(p, 'math-1', true);
  assert.deepEqual(p.solved, ['math-1']); assert.equal(p.attempts['math-1'], 3);
  assert.ok(saveProgress(storage, p));
  assert.deepEqual(readProgress(storage, ['math-1', 'arc-1']), p);
  assert.equal(values.get('hongmen-v2'), 'story-save');
  values.set(PROGRESS_KEY, JSON.stringify({ version: 1, solved: ['unknown', 'math-1', 'math-1'], attempts: { 'math-1': -5 } }));
  assert.deepEqual(readProgress(storage, ['math-1']), { version: 1, solved: ['math-1'], attempts: {} });
  values.set(PROGRESS_KEY, '{broken');
  assert.deepEqual(readProgress(storage, ['math-1']).solved, []);
});
