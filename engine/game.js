import { follow } from './story.js';

// A pickup belongs only to the current scene. Replaying an older save never
// requires reconstructing items from scenes that have already been left.
export function createSession(sceneFor) {
  function restore(story, progress, art) {
    const fresh = { story, path: [], found: [] };
    if (!Array.isArray(progress?.path) || !Array.isArray(progress?.found)) return fresh;
    let at;
    try { at = follow(story, progress.path).at; }
    catch { return fresh; }
    const found = [...new Set(progress.found.filter(i => Number.isInteger(i) && story.nodes[i]?.choices.length === 0))];
    const game = { story, path: [...progress.path], found };
    if (progress.itemAt === at && sceneFor(story, at, art)?.item) game.itemAt = at;
    return game;
  }

  function current(game) {
    const state = follow(game.story, game.path);
    if (!state.node.choices.length && !game.found.includes(state.at)) game.found.push(state.at);
    return state;
  }

  function collect(game, art) {
    const { at } = follow(game.story, game.path);
    if (game.itemAt === at || !sceneFor(game.story, at, art)?.item) return false;
    game.itemAt = at;
    return true;
  }

  function choose(game, index, art) {
    const { node, at } = follow(game.story, game.path);
    if (!Number.isInteger(index) || !node.choices[index]) return false;
    if (game.itemAt !== at && sceneFor(game.story, at, art)?.item?.unlock === index) return false;
    game.path.push(index);
    delete game.itemAt;
    return true;
  }

  function rewind(game, index = 0) {
    if (!Number.isInteger(index) || index < 0 || index > game.path.length) return false;
    game.path.length = index;
    delete game.itemAt;
    return true;
  }

  return { restore, current, collect, choose, rewind };
}
