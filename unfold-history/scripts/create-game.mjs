import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { checkId, project, gameRoot } from './packs.mjs';
import { storyPack, validatePack } from '../src/history/runtime.js';

const [, , name, input] = process.argv;
try {
  if (!name) throw Error('用法 · npm run game:new -- <目录名> [game.json 或原文.txt]');
  const id = checkId(name);
  const file = input || join(project, 'templates/story/game.json');
  const data = await readFile(file, 'utf8');
  let pack;
  if (extname(file).toLowerCase() === '.json') {
    pack = validatePack(JSON.parse(data));
    if (pack.type !== 'story') throw Error('这里仅接受文字游戏包，定制游戏请参阅 games/README.md');
  } else {
    const { adapt } = await import('../src/ink/adapt.js');
    pack = storyPack(adapt(data.trim()));
  }
  const folder = join(gameRoot, id);
  await mkdir(folder); // intentionally exclusive, never overwrite an existing game
  await writeFile(join(folder, 'game.json'), JSON.stringify(pack, null, 2) + '\n', { flag: 'wx' });
  console.log(`已创建 games/${id}/game.json，运行 npm run preview:pages 即可试玩。`);
} catch (error) {
  console.error(error.code === 'EEXIST' ? '该游戏目录已存在，请换一个名字。' : error.message);
  process.exitCode = 1;
}
