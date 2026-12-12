import { createSession } from './game.js';
import { createStories, follow } from './story.js';

export { follow } from './story.js';
export { createSceneData } from './scene.js';

// Each application owns its resources and optional inference rules. No
// renderer, storage backend or global registration is required to play.
export function createEngine({ artworks, defaultArt = artworks?.[0], sceneData = () => null, sceneFor } = {}) {
  if (!Array.isArray(artworks) || !artworks.length || !artworks.includes(defaultArt) ||
      artworks.some(id => typeof id !== 'string' || !id.trim())) {
    throw new TypeError('artworks 应包含至少一个有效名称和默认封面');
  }
  if (typeof sceneData !== 'function' || (sceneFor !== undefined && typeof sceneFor !== 'function')) {
    throw new TypeError('sceneData 和 sceneFor 必须是函数');
  }
  const covers = Object.freeze([...artworks]);
  function resolveScene(story, index, art = story.art ?? defaultArt) {
    if (sceneFor) return sceneFor(story, index, art);
    const { scene, choices } = story.nodes[index];
    return scene === undefined ? {} : sceneData(scene, choices.length) || {};
  }
  return {
    artworks: covers, defaultArt, sceneData, sceneFor: resolveScene, follow,
    ...createStories(covers, defaultArt, sceneData),
    ...createSession(resolveScene),
  };
}
