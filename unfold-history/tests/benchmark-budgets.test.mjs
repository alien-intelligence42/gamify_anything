import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateBudgets } from '../benchmarks/validate-budgets.mjs';

const valid = () => JSON.parse(readFileSync(new URL('../benchmarks/budgets.json', import.meta.url), 'utf8'));

test('the checked-in budgets are valid and validation does not mutate them', () => {
  const budgets = valid(), original = structuredClone(budgets);
  assert.equal(validateBudgets(budgets), budgets);
  assert.deepEqual(budgets, original);
});

test('missing, textual and nonfinite performance targets cannot silently pass', () => {
  for (const field of ['maxBootMs', 'maxP95FrameMs']) {
    for (const value of [undefined, null, '33ms', '33.4', NaN, Infinity, -Infinity, 0, -1]) {
      const budgets = valid(); budgets.profiles[0][field] = value;
      assert.throws(() => validateBudgets(budgets), new RegExp(field));
    }
  }
});

test('an empty suite or duplicate artifact IDs cannot produce an empty successful run', () => {
  for (const profiles of [undefined, null, [], {}]) {
    const budgets = valid(); budgets.profiles = profiles;
    assert.throws(() => validateBudgets(budgets), /profiles/);
  }
  for (const id of ['desktop-high-gate', 'DESKTOP-HIGH-GATE']) {
    const budgets = valid(); budgets.profiles[1].id = id;
    assert.throws(() => validateBudgets(budgets), /duplicates/);
  }
});

test('unsafe IDs, unsupported quality and unknown scenes are rejected', () => {
  for (const id of ['', '../outside', '/absolute', 'path/name', 'with space', 123]) {
    const budgets = valid(); budgets.profiles[0].id = id;
    assert.throws(() => validateBudgets(budgets), /\.id/);
  }
  for (const [field, value] of [['quality', 'ultra'], ['quality', undefined], ['scene', 'battle'], ['scene', undefined]]) {
    const budgets = valid(); budgets.profiles[0][field] = value;
    assert.throws(() => validateBudgets(budgets), new RegExp(field));
  }
});

test('sampling and repetition counts must be positive integers within the supported range', () => {
  for (const field of ['warmupMs', 'sampleMs', 'repeats']) {
    for (const value of [undefined, NaN, Infinity, '2', 0, -1, 1.5]) {
      const budgets = valid(); budgets[field] = value;
      assert.throws(() => validateBudgets(budgets), new RegExp(field));
    }
  }
  const budgets = valid(); budgets.repeats = 11;
  assert.throws(() => validateBudgets(budgets), /repeats/);
});

test('viewport dimensions and touch settings are validated before opening a browser', () => {
  for (const field of ['width', 'height']) {
    for (const value of [undefined, null, '800', Infinity, 0, -100, 390.5]) {
      const budgets = valid(); budgets.profiles[0].viewport[field] = value;
      assert.throws(() => validateBudgets(budgets), new RegExp(`viewport\\.${field}`));
    }
  }
  const budgets = valid(); budgets.profiles[0].touch = 'false';
  assert.throws(() => validateBudgets(budgets), /touch/);
});

test('malformed root and profile values fail with useful configuration errors', () => {
  for (const value of [null, [], 'budgets']) assert.throws(() => validateBudgets(value), /budgets must be an object/);
  const budgets = valid(); budgets.profiles[0] = null;
  assert.throws(() => validateBudgets(budgets), /profiles\[0\] must be an object/);
});
