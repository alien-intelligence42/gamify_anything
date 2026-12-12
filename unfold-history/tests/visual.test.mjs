import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import { compareVisualCapture } from '../benchmarks/visual.mjs';

function solidPNG(value) {
  const png = new PNG({ width: 20, height: 20 });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = png.data[i + 1] = png.data[i + 2] = value;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

async function fixture(t, { accepted = false } = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), 'hongmen-visual-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const options = {
    currentPath: path.join(directory, 'current.png'),
    baselinePath: path.join(directory, 'baseline.png'),
    baselineMetadataPath: path.join(directory, 'baseline.json'),
    diffPath: path.join(directory, 'diff.png'),
    metadata: {
      schemaVersion: 1,
      fingerprint: {
        quality: 'high', seed: 11, renderer: { name: 'test-renderer' },
        viewport: { width: 20, height: 20 }, dpr: 1,
      },
    },
  };
  await writeFile(options.currentPath, solidPNG(255));
  if (accepted) await compareVisualCapture({ ...options, updateBaseline: true });
  return options;
}

test('visual comparison reports a missing baseline without accepting the current image', async (t) => {
  const options = await fixture(t);
  const result = await compareVisualCapture(options);
  assert.equal(result.status, 'needs-baseline');
  await assert.rejects(readFile(options.baselinePath), { code: 'ENOENT' });
  await assert.rejects(readFile(options.baselineMetadataPath), { code: 'ENOENT' });
});

test('visual comparison creates a baseline only when explicitly requested', async (t) => {
  const options = await fixture(t);
  const result = await compareVisualCapture({ ...options, updateBaseline: true });
  assert.equal(result.status, 'baseline-created');
  assert.deepEqual(await readFile(options.baselinePath), await readFile(options.currentPath));
  const saved = JSON.parse(await readFile(options.baselineMetadataPath, 'utf8'));
  assert.deepEqual(saved.fingerprint, options.metadata.fingerprint);
});

test('identical images in a compatible environment report no visual change', async (t) => {
  const options = await fixture(t, { accepted: true });
  const result = await compareVisualCapture(options);
  assert.equal(result.status, 'unchanged');
  assert.equal(result.differentPixels, 0);
  assert.equal(result.diffRatio, 0);
});

test('an incompatible capture environment skips pixel comparison', async (t) => {
  const options = await fixture(t, { accepted: true });
  const result = await compareVisualCapture({
    ...options,
    metadata: {
      ...options.metadata,
      fingerprint: { ...options.metadata.fingerprint, quality: 'fast', renderer: { name: 'different-renderer' } },
    },
  });
  assert.equal(result.status, 'incomparable');
  assert.ok(result.incompatibleFields.includes('quality'));
  assert.ok(result.incompatibleFields.includes('renderer.name'));
  assert.equal(result.differentPixels, undefined);
  await assert.rejects(readFile(options.diffPath), { code: 'ENOENT' });
});

test('a visible pixel regression writes a diff and preserves the accepted baseline', async (t) => {
  const options = await fixture(t, { accepted: true });
  const accepted = await readFile(options.baselinePath);
  await writeFile(options.currentPath, solidPNG(0));
  const result = await compareVisualCapture(options);
  assert.equal(result.status, 'regression');
  assert.equal(result.differentPixels, 400);
  assert.equal(result.diffRatio, 1);
  const diff = PNG.sync.read(await readFile(options.diffPath));
  assert.equal(diff.width, 20);
  assert.equal(diff.height, 20);
  assert.deepEqual(await readFile(options.baselinePath), accepted);
});
