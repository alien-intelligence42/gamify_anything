import test from 'node:test';
import assert from 'node:assert/strict';
import { runMechanicsBenchmarks } from '../benchmarks/mechanics.mjs';

const report = runMechanicsBenchmarks();
for (const result of report.cases) {
  test(`${result.id}: ${result.title}`, () => {
    assert.equal(result.status, 'pass', `${result.details}\n${JSON.stringify(result.metrics, null, 2)}`);
  });
}
