// Content contract shared by the pack CLI, static publisher and browser.
import { follow, validateStory } from './story.js';

export const artworks = ['palace', 'valley', 'sea'];

// Keep the published graph free of drafts, account data and saved choices.
export function graph({ title, role, goal, nodes }) {
  return { title, role, goal, nodes: nodes.map(({ title, text, choices }) => ({
    title, text, choices: choices.map(({ label, effect, to }) => ({ label, effect, to })),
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

// Paths and ending IDs are the only mutable data. They can live in memory,
// the editor's bookshelf, or a site's versioned save slot.
export function restore(story, progress) {
  const fresh = { story, path: [], found: [] };
  if (!Array.isArray(progress?.path) || !Array.isArray(progress?.found)) return fresh;
  try {
    follow(story, progress.path);
    const found = [...new Set(progress.found.filter(i => Number.isInteger(i) && story.nodes[i]?.choices.length === 0))];
    return { story, path: [...progress.path], found };
  } catch { return fresh; }
}

export function current(game) {
  const state = follow(game.story, game.path);
  if (!state.node.choices.length && !game.found.includes(state.at)) game.found.push(state.at);
  return state;
}

export function choose(game, index) {
  const { node } = follow(game.story, game.path);
  if (!Number.isInteger(index) || !node.choices[index]) return false;
  game.path.push(index);
  return true;
}

export function rewind(game, index = 0) {
  if (!Number.isInteger(index) || index < 0 || index > game.path.length) return false;
  game.path.length = index;
  return true;
}
