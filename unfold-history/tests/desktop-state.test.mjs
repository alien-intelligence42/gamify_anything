import test from 'node:test';
import assert from 'node:assert/strict';
import { OS_LEVELS, createDesktopModel } from '../src/trials/desktop.js';

const level = (kind) => OS_LEVELS.find((item) => item.kind === kind);
const model = (kind) => createDesktopModel(level(kind));
const ROOT = '/Desktop';
const select = (sim, path) => { sim.dispatch({ type: 'navigate', path: path.slice(0, path.lastIndexOf('/')) }); sim.dispatch({ type: 'select', path }); };
const copyFile = (sim, path, mode = 'copy') => {
  select(sim, path); sim.dispatch({ type: mode });
  sim.dispatch({ type: 'navigate', path: `${ROOT}/cpjpg` }); sim.dispatch({ type: 'paste' });
};
const fixturePaths = () => level('copy').fixtures.map((fixture) => fixture.path.replace('/home/user/Desktop', ROOT));

test('all OSWorld adaptations retain original identity, pinned source and initial failure', () => {
  assert.equal(OS_LEVELS.length, 3);
  for (const item of OS_LEVELS) {
    assert.equal(item.adapted, true);
    assert.equal(item.source.id, item.id);
    assert.match(item.source.revision, /^[a-f0-9]{40}$/);
    assert.ok(item.source.url.includes(item.source.revision));
    assert.equal(item.license, 'Apache-2.0');
    const sim = createDesktopModel(item);
    assert.equal(sim.check().correct, false);
    const before = sim.getState(); sim.check(); sim.check();
    assert.deepEqual(sim.getState(), before, 'checking must never perform the task');
  }
});

test('renaming requires saving the exact target and preserves original directory identity', () => {
  const sim = model('rename'), old = `${ROOT}/todo_list_Jan_1`, next = `${ROOT}/todo_list_Jan_2`;
  const identity = sim.getState().files[old].identity;
  select(sim, old); sim.dispatch({ type: 'begin-rename' });
  sim.dispatch({ type: 'rename-input', value: 'todo_list_Jan_2' });
  assert.equal(sim.check().correct, false, 'unsaved input is not a filesystem change');
  sim.dispatch({ type: 'cancel' }); assert.ok(sim.getState().files[old]);
  sim.dispatch({ type: 'begin-rename' }); sim.dispatch({ type: 'rename-input', value: 'todo_list_Jan_2_extra' }); sim.dispatch({ type: 'save-rename' });
  assert.equal(sim.check().correct, false, 'substring matches must not pass');
  sim.dispatch({ type: 'begin-rename' }); sim.dispatch({ type: 'rename-input', value: 'todo_list_Jan_2' }); sim.dispatch({ type: 'save-rename' });
  assert.equal(sim.check().correct, true);
  assert.equal(sim.getState().files[old], undefined);
  assert.equal(sim.getState().files[next].identity, identity);
});

test('invalid or colliding names do not erase the existing directory', () => {
  const sim = model('rename'), old = `${ROOT}/todo_list_Jan_1`;
  select(sim, old); sim.dispatch({ type: 'begin-rename' });
  for (const value of ['', '..', 'bad/name', 'Documents']) {
    sim.dispatch({ type: 'rename-input', value }); sim.dispatch({ type: 'save-rename' });
    assert.ok(sim.getState().files[old]); assert.equal(sim.check().correct, false);
  }
});

test('search engine is a saved preference, survives app reopen, and cancellation discards draft', () => {
  const sim = model('search');
  sim.dispatch({ type: 'open-app', app: 'browser' }); sim.dispatch({ type: 'change-engine' });
  sim.dispatch({ type: 'engine-input', value: 'Bing' }); assert.equal(sim.check().correct, false);
  sim.dispatch({ type: 'cancel' }); assert.equal(sim.getState().browser.engine, 'Google');
  sim.dispatch({ type: 'change-engine' }); sim.dispatch({ type: 'engine-input', value: 'Bing' }); sim.dispatch({ type: 'save-engine' });
  sim.dispatch({ type: 'close-app' }); sim.dispatch({ type: 'open-app', app: 'browser' });
  sim.dispatch({ type: 'search-input', value: 'working desktop' }); sim.dispatch({ type: 'search' });
  assert.equal(sim.check().correct, true);
  assert.deepEqual(sim.getState().browser.lastSearch, { engine: 'Bing', query: 'working desktop' });
});

test('recursive photo task requires every JPG, keeps sources, and rejects PNG contamination', () => {
  const sim = model('copy');
  const paths = fixturePaths(), jpgs = paths.filter((p) => p.endsWith('.jpg'));
  for (const path of jpgs.slice(0, -1)) copyFile(sim, path);
  assert.equal(sim.check().correct, false, 'partial set cannot pass');
  copyFile(sim, jpgs.at(-1)); assert.equal(sim.check().correct, true);
  for (const path of jpgs) assert.ok(sim.getState().files[path], 'original photo retained');
  const png = paths.find((p) => p.endsWith('.png')); copyFile(sim, png);
  assert.equal(sim.check().correct, false, 'extra non-JPG file must fail');
  select(sim, `${ROOT}/cpjpg/${png.split('/').at(-1)}`); sim.dispatch({ type: 'delete' });
  assert.equal(sim.check().correct, true, 'player can repair a mistake');
});

test('cut and paste cannot satisfy a copy task even when destination names are complete', () => {
  const sim = model('copy');
  for (const path of fixturePaths().filter((p) => p.endsWith('.jpg'))) copyFile(sim, path, 'cut');
  assert.equal(sim.check().correct, false);
  assert.match(sim.check().message, /原文件/);
});

test('snapshots and clipboard remain isolated; reset removes completion and cross-level changes', () => {
  const sim = model('search');
  const snapshot = sim.getState(); snapshot.browser.engine = 'Bing';
  assert.equal(sim.check().correct, false, 'external mutation of getState cannot complete task');
  sim.dispatch({ type: 'change-engine' }); sim.dispatch({ type: 'engine-input', value: 'Bing' }); sim.dispatch({ type: 'save-engine' });
  assert.equal(model('search').check().correct, false, 'new instance is isolated');
  sim.reset(); assert.equal(sim.check().correct, false); assert.equal(sim.getState().window, null);
});
