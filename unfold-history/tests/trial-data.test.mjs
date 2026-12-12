import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url));
const json = path => JSON.parse(read(path));
const hash = value => createHash('sha256').update(value).digest('hex');
const gsm = json('../src/trials/data/gsm8k.json');
const arc = json('../src/trials/data/arc.json');
const os = json('../src/trials/data/osworld.json');
const lock = json('../src/trials/data/SOURCES.json');
const SHA256 = /^[0-9a-f]{64}$/;

// Independently derived from the official files at the commits in SOURCES.json.
// These hashes protect original records and full ARC demonstrations, including
// answers; changing labels/translations or JSON indentation does not affect them.
const GSM_RECORDS = [
  { id: 'train:0', answer: '72', hash: 'e880dec1c0da9391ca7c7657d2d4fa5c03714e3e38815606d7b386da34565db3' },
  { id: 'train:1', answer: '10', hash: '239ff1c1c5ecce781a78e3487cab5aa76a5ab80076f77e578bd2529d31c1ced1' },
  { id: 'train:2', answer: '5', hash: '3c0af857cb8851bcb0f9b5e470a4707e297f140402c43f4f76be02c0bed2bcd6' },
];
const ARC_RECORDS = {
  '0d3d703e': { trainCount: 4, hash: '0784834300ec978b79dd132b0af71d7d1a3eb748f0eeccbfb8629dabe9dd55e3' },
  '3c9b0459': { trainCount: 4, hash: '4d4c39ebf197720d3fe8c4efa7d689ffda33abf816fa2e7ac0b008b67ebfaa33' },
  '5582e5ca': { trainCount: 3, hash: '7d309b2de9601dd6b7ccb80a742c9b949737d43d52ce4167d2732baf4f8f66f7' },
};

test('the playable selection contains three levels per family and nine distinct progress IDs', () => {
  for (const levels of [gsm.levels, arc.levels, os]) {
    assert.equal(levels.length, 3);
    for (const level of levels) assert.ok(typeof level.id === 'string' && level.id.length > 0);
  }
  const levels = [...gsm.levels, ...arc.levels, ...os];
  assert.equal(new Set(levels.map(level => level.id)).size, 9, 'progress IDs must not collide across families');
  const sourceKeys = levels.map(level => `${level.source.url}:${level.sourceId ?? level.source.id}`);
  assert.equal(new Set(sourceKeys).size, 9, 'each playable level must identify a distinct source task');
  assert.equal(new Set(gsm.levels.map(level => level.source.recordSha256)).size, 3);
  assert.equal(new Set([...arc.levels, ...os].map(level => level.source.sha256)).size, 6);
});

test('GSM8K preserves exact upstream records and the official final numeric answers', () => {
  assert.equal(gsm.dataset, 'GSM8K');
  assert.equal(gsm.split, 'train');
  assert.equal(gsm.source.commit, '3101c7d5072418e28b9008a6636bde82a006892c');
  for (const [index, level] of gsm.levels.entries()) {
    const expected = GSM_RECORDS[index];
    assert.equal(level.sourceId, expected.id);
    assert.equal(level.source.rowIndex, index);
    assert.equal(level.source.line, index + 1);
    assert.equal(typeof level.answer, 'string');
    assert.equal(level.answer, expected.answer);
    assert.equal(level.solution.match(/^####\s+([^\r\n]+)$/m)?.[1], level.answer);
    // These selected upstream lines are ASCII JSON with Python's default spaces.
    const originalLine = `{"question": ${JSON.stringify(level.question)}, "answer": ${JSON.stringify(level.solution)}}`;
    assert.equal(hash(originalLine), expected.hash, `${level.sourceId}: original question or solution changed`);
    assert.equal(level.source.recordSha256, expected.hash);
  }
});

test('ARC keeps every official example and answer with rectangular, supported grids', () => {
  assert.equal(arc.dataset, 'ARC-AGI-1');
  assert.equal(arc.split, 'training');
  assert.equal(arc.source.commit, '399030444e0ab0cc8b4e199870fb20b863846f34');
  assert.deepEqual(arc.levels.map(level => level.sourceId).sort(), Object.keys(ARC_RECORDS).sort());
  for (const level of arc.levels) {
    const expected = ARC_RECORDS[level.sourceId];
    assert.equal(level.train.length, expected.trainCount, `${level.sourceId}: missing demonstration`);
    assert.equal(level.test.length, 1);
    const originalTask = { train: level.train, test: level.test };
    assert.equal(hash(JSON.stringify(originalTask)), expected.hash, `${level.sourceId}: upstream grid content changed`);
    for (const pair of [...level.train, ...level.test]) {
      assert.deepEqual(Object.keys(pair).sort(), ['input', 'output']);
      for (const grid of Object.values(pair)) {
        assert.ok(Array.isArray(grid) && grid.length >= 1 && grid.length <= 8);
        const width = grid[0]?.length;
        assert.ok(Number.isInteger(width) && width >= 1 && width <= 8);
        for (const row of grid) {
          assert.ok(Array.isArray(row));
          assert.equal(row.length, width);
          for (const cell of row) assert.ok(Number.isInteger(cell) && cell >= 0 && cell <= 9);
        }
      }
    }
  }
});

test('GSM8K and ARC provenance matches the source lock and exact upstream license bytes', () => {
  for (const [key, data] of [['gsm8k', gsm], ['arc', arc]]) {
    const pinned = lock.sources[key];
    assert.equal(data.schemaVersion, 1);
    for (const field of ['repository', 'commit', 'license', 'licenseSha256', 'licenseLocalPath']) {
      assert.equal(data.source[field], pinned[field]);
    }
    assert.match(data.source.commit, /^[0-9a-f]{40}$/);
    assert.match(data.source.licenseSha256, SHA256);
    assert.equal(hash(read(`../src/trials/data/${data.source.licenseLocalPath}`)), pinned.licenseSha256);
    assert.equal(data.source.licenseUrl, `${pinned.repository}/blob/${pinned.commit}/${pinned.licensePath}`);
    for (const level of data.levels) {
      const file = pinned.files.find(entry => entry.path === level.source.path);
      assert.ok(file, `${level.id}: source path is not pinned`);
      assert.match(level.source.sha256, SHA256);
      assert.equal(level.source.sha256, file.sha256);
      const fragment = key === 'gsm8k' ? `#L${level.source.line}` : '';
      assert.equal(level.source.url, `${pinned.repository}/blob/${pinned.commit}/${file.path}${fragment}`);
      assert.equal(level.source.rawUrl, `https://raw.githubusercontent.com/${pinned.repository.slice('https://github.com/'.length)}/${pinned.commit}/${file.path}`);
    }
  }
  assert.equal(gsm.source.license, 'MIT');
  assert.equal(arc.source.license, 'Apache-2.0');
});

test('OSWorld adaptations keep distinct pinned task IDs, evaluators and the complete copy fixture set', () => {
  const revision = 'fc31a9049664292fcb35d6e501ee1dc839f2cf6d';
  const expectedSources = {
    rename: { id: 'e0df059f-28a6-4169-924f-b9623e7184cc', category: 'os', sha: '25813c0c4fac15dafe8721a899b9a8f01582c8f2cce56c3b3d9c7ef8ac6a1dfb' },
    search: { id: 'bb5e4c0d-f964-439c-97b6-bdb9747de3f4', category: 'chrome', sha: '810d924383e9723f8e59cef2ddf03a0ea4858cd40e1f2c801d4b110d6a4ae684' },
    copy: { id: '23393935-50c7-4a86-aeea-2b78fd089c5c', category: 'os', sha: '9682045d7f9f3e73ecd29dafd485aa4376b02d75de13502d2a3eeb0f42341bf5' },
  };
  assert.deepEqual(os.map(level => level.kind).sort(), Object.keys(expectedSources).sort());
  for (const level of os) {
    const expected = expectedSources[level.kind];
    assert.equal(level.id, expected.id);
    assert.equal(level.source.id, expected.id);
    assert.equal(level.source.revision, revision);
    assert.equal(level.source.sha256, expected.sha);
    assert.match(level.source.sha256, SHA256);
    assert.equal(level.source.url, `https://github.com/xlang-ai/OSWorld/blob/${revision}/evaluation_examples/examples/${expected.category}/${expected.id}.json`);
    assert.equal(level.source.license, 'Apache-2.0');
    assert.equal(level.adapted, true);
    assert.ok(typeof level.originalInstruction === 'string' && level.originalInstruction.length > 0);
    assert.equal(level.instruction, level.originalInstruction);
    assert.ok(typeof level.originalEvaluator?.func === 'string');
  }
  const copy = os.find(level => level.kind === 'copy');
  assert.equal(copy.fixtures.length, 5);
  const paths = copy.fixtures.map(fixture => fixture.path);
  assert.equal(new Set(paths).size, 5);
  for (const path of paths) {
    assert.ok(path.startsWith('/home/user/Desktop/photos/'));
    assert.ok(!path.split('/').includes('..'));
  }
  const filenames = paths.map(path => path.slice(path.lastIndexOf('/') + 1));
  assert.equal(new Set(filenames).size, 5, 'flat copy destination must not overwrite duplicate names');
  assert.equal(filenames.filter(name => name.endsWith('.png')).length, 1);
  assert.deepEqual(filenames.filter(name => name.endsWith('.jpg')).sort(), copy.originalEvaluator.expected.rules.expected.toSorted());
  assert.equal(copy.originalEvaluator.expected.rules.expected.length, 4);
});
