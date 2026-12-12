import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, createSceneData } from '../index.js';

const story = () => ({
  title: 'The final stop', role: 'Driver', goal: 'Choose where the train stops',
  nodes: [
    { title: 'Tracks', text: 'The line forks.', choices: [
      { label: 'Go west', effect: 'The carriage turns.', to: 1 },
      { label: 'Go east', effect: 'A window opens.', to: 2 },
    ] },
    { title: 'Plains', text: 'You see wildflowers.', choices: [] },
    { title: 'Shore', text: 'You hear waves.', choices: [] },
  ],
});

test('a choices-only host can package a short game without relaxing generated-story validation', () => {
  const engine = createEngine({ artworks: ['plain'] });
  const plot = story();
  assert.throws(() => engine.validateStory(plot));
  assert.throws(() => engine.storyPack(plot));
  const pack = engine.storyPack(plot, undefined, { authored: true });
  assert.equal(pack.art, 'plain');
  assert.deepEqual(engine.graph(engine.validatePack(pack)), plot);
  assert.throws(() => engine.validatePack({ ...pack, art: 'missing' }));
  assert.deepEqual(engine.sceneFor(plot, 0), {});
  const game = engine.restore(plot);
  assert.equal(engine.collect(game), false);
  assert.equal(engine.choose(game, 1), true);
  assert.equal(engine.current(game).node.title, 'Shore');
  assert.equal(engine.rewind(game), true);
  assert.equal(engine.choose(game, 0), true);
  assert.equal(engine.current(game).node.title, 'Plains');
  assert.deepEqual(game.found, [2, 1]);
  assert.deepEqual(engine.restore(plot, { path: [0, 2], found: [2] }), engine.restore(plot));
});

test('authored graphs still reject unreachable scenes, loops and duplicate destinations', () => {
  const engine = createEngine({ artworks: ['plain'] });
  for (const change of [
    plot => plot.nodes[0].choices.pop(),
    plot => { plot.nodes[0].choices[0].to = 0; },
    plot => { plot.nodes[0].choices[0].to = 2; },
    plot => { plot.nodes[0].choices[1].label = ' Go west  '; },
  ]) {
    const plot = story();
    change(plot);
    assert.throws(() => engine.validateStory(plot, { authored: true }));
  }
});

test('asset vocabularies are independent and published scene data contains only whitelisted fields', () => {
  const places = ['cabin'], covers = ['light', 'dark'];
  const sceneData = createSceneData({
    places, heroes: ['pilot'], weather: ['haze'], characters: ['passenger'], props: ['ticket', 'switch'],
  });
  const train = createEngine({ artworks: covers, defaultArt: 'dark', sceneData });
  const other = createEngine({ artworks: ['light'], sceneData: createSceneData({ places: ['platform'] }) });
  places.push('platform');
  covers.push('unregistered');
  assert.equal(train.sceneData({ place: 'platform' }, 0), null);
  assert.deepEqual(other.sceneData({ place: 'platform' }, 0), { place: 'platform' });
  assert.deepEqual(train.artworks, ['light', 'dark']);
  const plot = story();
  plot.draft = 'private';
  const scene = plot.nodes[0].scene = {
    place: 'cabin', hero: 'pilot', weather: 'haze', script: 'private',
    targets: [{ name: 'Guest', kind: 'passenger' }, { name: 'Lever', kind: 'switch', url: 'private' }],
    item: { name: 'Pass', kind: 'ticket', unlock: 1, note: 'Printed in blue.', data: 'private' },
  };
  const pack = train.storyPack(plot, undefined, { authored: true });
  assert.equal(pack.art, 'dark');
  assert.doesNotMatch(JSON.stringify(pack), /private/);
  assert.deepEqual(train.sceneFor(plot, 0), pack.nodes[0].scene);
  assert.throws(() => other.validateStory(plot, { authored: true }));
  assert.equal(sceneData({ targets: scene.targets }, 1), null);
  assert.equal(sceneData({ item: { ...scene.item, kind: 'passenger' } }, 2), null);
  assert.equal(sceneData({ item: { ...scene.item, unlock: 2 } }, 2), null);
  assert.equal(sceneData({ place: '__proto__' }, 2), null);
  const game = train.restore(pack);
  assert.equal(train.choose(game, 1), false);
  assert.equal(train.collect(game), true);
  const resumed = train.restore(pack, JSON.parse(JSON.stringify(game)));
  assert.equal(train.choose(resumed, 1), true);
  assert.equal(resumed.itemAt, undefined);
  train.rewind(resumed);
  assert.equal(train.choose(resumed, 1), false);
  assert.equal(train.choose(resumed, 0), true);
});

test('inferred pickups use the selected artwork for both play and save restoration', () => {
  const engine = createEngine({
    artworks: ['open', 'closed'],
    sceneFor: (plot, index, art) => index === 0 && art === 'closed' ? { item: { unlock: 0 } } : {},
  });
  const plot = story();
  const game = engine.restore(plot);
  assert.equal(engine.collect(game), false);
  assert.equal(engine.choose(game, 0, 'closed'), false);
  assert.equal(engine.collect(game, 'closed'), true);
  assert.equal(engine.restore(plot, game).itemAt, undefined);
  assert.equal(engine.restore(plot, game, 'closed').itemAt, 0);
  const old = engine.restore(plot, { path: [0], found: [0, 1, 1, 99] }, 'closed');
  assert.deepEqual(old.found, [1]);
  assert.equal(engine.current(old).steps[0].action.effect, 'The carriage turns.');
});
