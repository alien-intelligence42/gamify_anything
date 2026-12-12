// Content contract shared by the pack CLI, static publisher and browser.
import { follow, validateStory } from './story.js';
import { sceneData, sceneFor } from './scene.js';

export const artworks = ['palace', 'valley', 'sea'];

// Keep the published graph free of drafts, account data and saved choices.
export function graph({ title, role, goal, nodes }) {
  return { title, role, goal, nodes: nodes.map(({ title, text, choices, scene }) => ({
    title, text, choices: choices.map(({ label, effect, to }) => ({ label, effect, to })),
    ...(scene === undefined ? {} : { scene: sceneData(scene, choices.length) }),
  })) };
}

export function storyPack(story, art = 'valley') {
  return { type: 'story', description: story.goal, art, ...graph(validateStory(story)) };
}

export function validatePack(pack) {
  if (!pack || !['story', 'custom'].includes(pack.type)) throw Error('type 应为 story 或 custom');
  for (const [key, max] of [['title', 24], ['description', 100]]) {
    if (typeof pack[key] !== 'string' || !pack[key].trim() || pack[key].length > max) {
      throw Error(`${key} 应为 1 到 ${max} 字的文本`);
    }
  }
  if (!artworks.includes(pack.art)) throw Error('art 应为 palace、valley 或 sea');
  if (pack.order !== undefined && !Number.isSafeInteger(pack.order)) throw Error('order 应为整数');
  if (pack.type === 'story') validateStory(pack, { authored: true });
  return pack;
}

// A pickup belongs only to the current scene. Replaying an older save never
// requires reconstructing items from scenes that have already been left.
export function restore(story, progress) {
  const fresh = { story, path: [], found: [] };
  if (!Array.isArray(progress?.path) || !Array.isArray(progress?.found)) return fresh;
  try {
    const { at } = follow(story, progress.path);
    const found = [...new Set(progress.found.filter(i => Number.isInteger(i) && story.nodes[i]?.choices.length === 0))];
    const game = { story, path: [...progress.path], found };
    if (progress.itemAt === at && sceneFor(story, at).item) game.itemAt = at;
    return game;
  } catch { return fresh; }
}

export function current(game) {
  const state = follow(game.story, game.path);
  if (!state.node.choices.length && !game.found.includes(state.at)) game.found.push(state.at);
  return state;
}

export function collect(game, art) {
  const { at } = follow(game.story, game.path);
  if (game.itemAt === at || !sceneFor(game.story, at, art).item) return false;
  game.itemAt = at;
  return true;
}

export function choose(game, index, art) {
  const { node, at } = follow(game.story, game.path);
  if (!Number.isInteger(index) || !node.choices[index]) return false;
  if (game.itemAt !== at && sceneFor(game.story, at, art).item?.unlock === index) return false;
  game.path.push(index);
  delete game.itemAt;
  return true;
}

export function rewind(game, index = 0) {
  if (!Number.isInteger(index) || index < 0 || index > game.path.length) return false;
  game.path.length = index;
  delete game.itemAt;
  return true;
}
