import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listGames as scan } from '@gamify/engine/build';
import { engine } from '../src/history/runtime.js';

export { checkId } from '@gamify/engine/build';
export const project = fileURLToPath(new URL('../', import.meta.url));
export const gameRoot = join(project, 'games');
export const listGames = (dir = gameRoot) => scan(dir, engine);
