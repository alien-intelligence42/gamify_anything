import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkId, listGames } from '../scripts/packs.mjs';
import { current, choose, rewind, restore, storyPack, validatePack } from '../src/history/runtime.js';
import { adapt } from '../src/ink/adapt.js';
import { renderHall } from '../src/pages/hall.js';
import { chapterLabel } from '@gamify/engine/browser';
import template from '../templates/story/game.json' with { type: 'json' };

test('chapter names also cover long custom adventures', () => {
  assert.deepEqual([0, 7, 9, 11, 19, 99, 100, 109, 998].map(chapterLabel), [
    '第一幕', '第八幕', '第十幕', '第十二幕', '第二十幕', '第一百幕',
    '第一百零一幕', '第一百一十幕', '第九百九十九幕',
  ]);
});

test('paths, endings and undo are independent for each play session', () => {
  const first = restore(template), second = restore(template);
  while (current(first).node.choices.length) assert.equal(choose(first, 0), true);
  const end = current(first).at;
  assert.deepEqual(first.found, [end]);
  assert.equal(choose(first, 0), false);
  const restored = restore(template, JSON.parse(JSON.stringify(first)));
  assert.equal(current(restored).at, end);
  assert.equal(rewind(restored, -1), false);
  assert.equal(rewind(restored, 1), true);
  assert.equal(restored.path.length, 1);
  assert.deepEqual(restored.found, [end]);
  assert.equal(current(second).at, 0);
  assert.deepEqual(restore(template, { path: [99], found: [20] }), second);
});

test('a published pack may contain a short story, without weakening generated-game validation', () => {
  const story = { ...template, nodes: [
    { title: '渡口', text: '船要开了。', choices: [{ label: '登船', effect: '船离了岸。', to: 1 }] },
    { title: '彼岸', text: '你到了。', choices: [] },
  ] };
  assert.equal(validatePack(story), story);
  assert.throws(() => storyPack(story));
  assert.throws(() => validatePack({ ...story, art: 'invalid' }));
  const exported = storyPack({ ...adapt('三顾茅庐'), draft: '不导出', source: '原文', path: [1] });
  assert.equal(validatePack(exported), exported);
  assert.equal(JSON.stringify(exported).includes('不导出'), false);
  assert.equal('source' in exported || 'path' in exported, false);
});

test('copying a template adds a new game without a registry edit and invalid nodes block publishing', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'game-packs-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const folder = join(dir, 'story-01');
  await mkdir(folder);
  const file = join(folder, 'game.json');
  await writeFile(file, JSON.stringify({ ...template, title: '<em>春</em>' }));
  const games = await listGames(dir);
  assert.deepEqual(games.map(g => g.meta.id), ['story-01']);
  const page = renderHall(games.map(g => g.meta));
  assert.ok(page.includes('./games/story-01/'));
  assert.ok(!page.includes('<em>春</em>'));
  await writeFile(file, JSON.stringify({ ...template, nodes: [template.nodes[0]] }));
  await assert.rejects(listGames(dir), /games\/story-01/);
  for (const bad of ['../abc', 'A', '-a', '', 'a/', 'a\\b', '.env', 'a--b']) assert.throws(() => checkId(bad));
});
