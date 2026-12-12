import { readdir, readFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

export const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 16);

// Only the projected graph changes the save revision. Metadata edits leave
// current games intact. Escape '<' for inline application/json script tags.
export function serializeGame(pack, engine) {
  const story = engine.graph(pack);
  const revision = digest(JSON.stringify(story));
  return JSON.stringify({ story, revision, art: pack.art }).replaceAll('<', '\\u003c');
}

export function checkId(id) {
  if (typeof id !== 'string' || id.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw Error('游戏目录名请用 1 至 64 位小写英文字母、数字或单连字符');
  }
  return id;
}

export async function listGames(dir, engine) {
  const games = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.isFile()) continue;
    const id = checkId(entry.name);
    try {
      const folder = join(dir, id);
      if (!entry.isDirectory()) throw Error('请使用真实目录');
      const file = join(folder, 'game.json');
      if (!(await lstat(file)).isFile()) throw Error('需要 game.json');
      const pack = engine.validatePack(JSON.parse(await readFile(file, 'utf8')));
      const { title, description, type, art, order = 100 } = pack;
      const meta = { id, title, description, type, art, order };
      if (type === 'custom') {
        const main = join(folder, 'index.js');
        if (!(await lstat(main)).isFile()) throw Error('需要 index.js 入口');
        games.push({ meta, main });
      } else {
        meta.endings = pack.nodes.filter(n => !n.choices.length).length;
        meta.role = pack.role;
        games.push({ meta, pack });
      }
    } catch (e) {
      throw new Error(`games/${id} · ${e.message}`);
    }
  }
  if (!games.length) throw Error('未找到可发布的游戏');
  return games.sort((a, b) => a.meta.order - b.meta.order || a.meta.id.localeCompare(b.meta.id, 'en'));
}
