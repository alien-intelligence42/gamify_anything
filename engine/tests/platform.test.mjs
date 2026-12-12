import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEngine } from '@gamify/engine';
import { createSaveSlot } from '@gamify/engine/browser';
import { listGames, serializeGame } from '@gamify/engine/build';

const engine = createEngine({ artworks: ['grid', 'dots'] });
const pack = {
  type: 'story', art: 'grid', description: 'A single move', title: 'Tiles',
  role: 'Walker', goal: 'Cross the grid', source: 'private draft',
  nodes: [
    { title: 'Start', text: 'Step </script> forward.', choices: [{ label: 'Go', to: 1, effect: 'Moved.' }] },
    { title: 'Done', text: 'Across.', choices: [] },
  ],
};

test('a project can scan and serialize its own packs without shipping private fields', async t => {
  const root = await mkdtemp(join(tmpdir(), 'engine-packs-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'tiles'));
  await writeFile(join(root, 'tiles/game.json'), JSON.stringify(pack));
  const [game] = await listGames(root, engine);
  assert.equal(game.meta.id, 'tiles');
  assert.equal(game.meta.endings, 1);
  const json = serializeGame(game.pack, engine);
  assert.doesNotMatch(json, /private draft|<\/script>/);
  const { revision, story } = JSON.parse(json);
  assert.deepEqual(story.nodes, pack.nodes);
  const version = changes => JSON.parse(serializeGame({ ...pack, ...changes }, engine)).revision;
  assert.equal(version({ art: 'dots', description: 'Revised' }), revision);
  assert.notEqual(version({ goal: 'Revised' }), revision);
  await assert.rejects(listGames(root, createEngine({ artworks: ['sky'] })), /games\/tiles/);
});

test('independent projects and revisions share storage without sharing state', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const slot = createSaveSlot('a/tiles', '1', storage);
  assert.equal(slot.load(), null);
  assert.equal(slot.save({ story: pack, path: [0], found: [1] }), true);
  assert.deepEqual(slot.load(), { revision: '1', path: [0], found: [1] });
  assert.equal(createSaveSlot('b/tiles', '1', storage).load(), null);
  assert.equal(createSaveSlot('a/tiles', '2', storage).load(), null);
  data.set('a/tiles', 'broken');
  assert.equal(slot.load(), null);
  const denied = createSaveSlot('a/tiles', '1', {});
  assert.equal(denied.save({ path: [], found: [] }), false);
  assert.equal(denied.load(), null);
});
