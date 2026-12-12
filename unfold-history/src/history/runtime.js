import { createEngine } from '@gamify/engine';
import * as history from './scene.js';

export const MAX_SOURCE = 10000;
export { places, heroes, weather, characters, props } from './scene.js';

export const engine = createEngine(history);
export const {
  validateStory, follow, restore, current, choose, collect, rewind, graph,
  storyPack, validatePack, artworks, defaultArt, sceneFor, sceneData,
} = engine;
