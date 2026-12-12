import test from 'node:test';
import assert from 'node:assert/strict';
import { adapt } from '../src/ink/adapt.js';
import { examples } from '../src/ink/examples.js';
import { sceneData, sceneFor } from '../src/core/scene.js';
import { validateStory } from '../src/core/story.js';
import { collect, choose, current, graph, restore, rewind, storyPack, validatePack } from '../src/core/game.js';

test('all 48 authored scenes survive publication with one target per action', () => {
  const first = [
    ['court', 'envoy', '秦王', '舆图', '国书'],
    ['river', 'fisher', '桃树', '渔船', '藤条'],
    ['radio', 'keeper', '旧电台', '船台', '频道表'],
  ];
  for (const [i, { story, art }] of examples.entries()) {
    const published = graph(validatePack(storyPack(story, art)));
    assert.deepEqual(published, story);
    assert.equal(story.nodes.length, 16);
    const start = sceneFor(published, 0, art);
    assert.deepEqual([start.place, start.hero, ...start.targets.map(t => t.name), start.item.name], first[i]);
    assert.equal(start.item.unlock, 1);
    for (const [index, node] of story.nodes.entries()) {
      const scene = sceneFor(published, index, art);
      assert.deepEqual(scene, node.scene);
      assert.equal(scene.targets.length, node.choices.length);
      assert.notEqual(scene.targets, node.scene.targets);
    }
  }
});

test('inferred scenes follow the episode, time, environment and objects in the choices', () => {
  const visit = adapt('三顾茅庐');
  const first = sceneFor(visit, 0);
  assert.equal(first.place, 'village');
  assert.equal(first.hero, 'envoy');
  assert.deepEqual(first.targets.map(t => t.name), ['诸葛亮', '书童']);
  assert.equal(first.item.name, '名帖');
  assert.equal(sceneFor(visit, 3).place, 'study');
  for (const [raw, place, weather] of [
    ['宇航员在空间站寻找氧气。', 'orbit', 'stars'],
    ['侦探在下雨的地铁站找到了钥匙。', 'city', 'rain'],
    ['守塔人在电台收到来自海上的信号。', 'radio'],
    ['小岚在雾里的海边寻找怀表。', 'pier', 'mist'],
    ['风', 'study'],
    ['负荆请罪', 'gate'],
    ['鸿门宴', 'court'],
    ['渔夫在河边的桃花树下寻找渔船。', 'river', 'petals'],
    ['Alice found a map in the snowy forest.', 'forest', 'snow'],
  ]) {
    const story = adapt(raw);
    const original = structuredClone(story);
    assert.equal(sceneFor(story, 0).place, place, raw);
    if (weather) assert.equal(sceneFor(story, 0).weather, weather, raw);
    for (const [index, node] of story.nodes.entries()) {
      const scene = sceneFor(story, index);
      assert.deepEqual(sceneData(scene, node.choices.length), scene);
      if (index) assert.ok(!scene.item);
    }
    assert.deepEqual(story, original);
  }
});

test('partial scene overrides keep inference but do not add unrequested pickups', () => {
  const story = adapt('三顾茅庐');
  story.nodes[0].scene = { weather: 'snow' };
  const scene = sceneFor(validateStory(story), 0, 'sea');
  assert.equal(scene.weather, 'snow');
  assert.equal(scene.place, 'village');
  assert.equal(scene.targets.length, 2);
  assert.ok(!scene.item);
  const generic = { ...story, title: '归途', role: '旅人', goal: '回家', nodes: [
    { title: '归途', text: '你停了下来。', choices: [{ label: '走' }, { label: '留' }, { label: '等' }] },
  ] };
  assert.equal(sceneFor(generic, 0, 'sea').place, 'pier');
  const three = sceneFor(generic, 0, 'palace');
  assert.equal(three.place, 'court');
  assert.equal(new Set(three.targets.map(t => t.name)).size, 3);
});

test('an item only unlocks its own action, and is consumed on a successful move or rewind', () => {
  for (const { story, art } of [...examples, { story: adapt('三顾茅庐'), art: 'valley' }]) {
    const game = restore(story);
    assert.equal(choose(game, 1, art), false);
    assert.deepEqual(game.path, []);
    assert.equal(collect(game, art), true);
    assert.equal(game.itemAt, 0);
    assert.equal(collect(game, art), false);
    assert.equal(choose(game, 5, art), false);
    const resumed = restore(story, JSON.parse(JSON.stringify(game)));
    assert.equal(resumed.itemAt, 0);
    assert.equal(choose(resumed, 1, art), true);
    assert.equal(resumed.itemAt, undefined);
    assert.equal(collect(resumed, art), false);
    assert.equal(rewind(game), true);
    assert.equal(choose(game, 1, art), false);
    assert.equal(choose(game, 0, art), true);
    assert.equal(restore(story, { path: [0], found: [], itemAt: 0 }).itemAt, undefined);
    const legacy = restore(story, { path: [1], found: [] });
    assert.equal(current(legacy).at, story.nodes[0].choices[1].to);
  }
});

test('an authored item can unlock the first action on a later scene, even with a single choice', () => {
  const item = { name: '提灯', kind: 'lamp', note: '灯下浮现了通往渡口的足迹。', unlock: 0 };
  const story = validatePack({ type: 'story', art: 'sea', description: '旅途', title: '灯火', role: '旅人', goal: '回乡', nodes: [
    { title: '相见', text: '你走到桥边。', choices: [{ label: '过桥', effect: '暮色四合。', to: 1 }] },
    { title: '夜渡', text: '路在哪里？', scene: { item }, choices: [{ label: '寻路', effect: '眼前出现一条小路。', to: 2 }] },
    { title: '归家', text: '远处传来了狗叫声。', choices: [] },
  ] });
  const game = restore(story);
  assert.equal(choose(game, 0), true);
  assert.equal(choose(game, 0), false);
  assert.equal(collect(game), true);
  assert.equal(restore(story, game).itemAt, 1);
  assert.equal(choose(game, 0), true);
  assert.equal(current(game).at, 2);
  assert.equal(collect(game), false);
  assert.equal(rewind(game, 1), true);
  assert.equal(choose(game, 0), false);
});

test('invalid visual fields and impossible unlocks fail validation, extra fields never reach the player', () => {
  const { story } = examples[0];
  for (const change of [
    s => { s.hero = 'constructor'; },
    s => { s.weather = 'storm'; },
    s => { s.place = '__proto__'; },
    s => { s.targets.pop(); },
    s => { s.targets[0].name = '<b>'; },
    s => { s.targets[0].name = '字'.repeat(7); },
    s => { s.targets[0].kind = 'html'; },
    s => { s.item.kind = 'king'; },
    s => { s.item.name = ''; },
    s => { s.item.note = '<script>'; },
    s => { s.item.note = '字'.repeat(71); },
    s => { s.item.unlock = '1'; },
    s => { s.item.unlock = -1; },
    s => { s.item.unlock = 2; },
  ]) {
    const invalid = structuredClone(story);
    change(invalid.nodes[0].scene);
    assert.throws(() => validateStory(invalid), /故事结构不完整/, String(change));
  }
  const extra = structuredClone(story);
  const scene = extra.nodes[0].scene;
  scene.targets[0].className = scene.item.url = scene.script = 'untrusted';
  assert.deepEqual(graph(validateStory(extra)), story);
  assert.deepEqual(sceneFor(extra, 0), story.nodes[0].scene);
});
