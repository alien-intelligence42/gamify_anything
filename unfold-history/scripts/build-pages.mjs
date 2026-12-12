import { mkdir, readFile, writeFile, cp, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { escape } from '../src/core/chrome.js';
import { graph } from '../src/core/game.js';
import { renderHall } from '../src/pages/hall.js';
import { listGames, project } from './packs.mjs';
import { browserOptions } from './browser.mjs';

const games = await listGames();
const output = join(project, '_site');
const work = await mkdtemp(join(project, '.site-build-'));
const from = path => readFile(join(project, path), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 16);
const assetStyle = `@font-face{font-family:Brush;src:url('./brush.woff2') format("woff2");font-display:swap}
:root{--landscape:url('./mountains.webp');--scenes:url('./scenes.webp')}`;

async function bundle(entry) {
  const result = await build({ ...browserOptions, absWorkingDir: project, entryPoints: [entry] });
  return result.outputFiles[0].text;
}

async function emit(path, contents) {
  const file = join(work, path);
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, contents);
}

function page(title, description, body, style = '') {
  return `<!doctype html>
<html lang="zh-CN" data-pages>
<head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${escape(title)} · 开卷</title>
<meta name="description" content="${escape(description)}">
<link rel="icon" href="data:,">
${style ? `<link rel="stylesheet" href="${style}">` : ''}
</head>
<body>${body}</body></html>`;
}

async function publishGame({ meta, pack, main }, shell, reader) {
  const { id, title, description, art } = meta;
  const dir = 'games/' + id;
  if (pack) {
    const story = graph(pack);
    const revision = digest(JSON.stringify(story));
    const data = JSON.stringify({ story, revision, art }).replaceAll('<', '\\u003c');
    await emit(dir + '/index.html', page(title, description, `<div id="app"></div>
<script id="game" type="application/json">${data}</script>
<script src="../../assets/${reader}"></script>`, '../../assets/reader.css'));
  } else {
    const js = await bundle(main);
    const filename = 'play-' + digest(js) + '.js';
    await emit(dir + '/' + filename, js);
    await emit(dir + '/index.html', shell
      .replace(/<title>.*?<\/title>/, () => `<title>${escape(title)} · 开卷</title>`)
      .replace(/<meta name="description".*?>/, () => `<meta name="description" content="${escape(description)}">`)
      .replace('<div class="boot-mark">鸿门</div>', () => `<div class="boot-mark">${escape(title)}</div>`)
      .replace('<!--APP-->', `<script src="./${filename}"></script>`));
  }
}

// Build a fresh allowlisted artifact. Do not publish drafts, .env, source
// directories, server files or any extra files in a game's directory.
try {
  await mkdir(join(work, 'assets'));
  await cp(join(project, 'src/core/scenery'), join(work, 'assets/scenery'), {
    recursive: true, filter: path => path.endsWith('scenery') || path.endsWith('.webp'),
  });
  for (const name of ['scenes.webp', 'mountains.webp', 'brush.woff2', 'OFL.txt']) {
    await cp(join(project, 'src/ink/assets', name), join(work, 'assets', name));
  }
  const catalog = games.map(g => g.meta);
  await emit('assets/hall.css', assetStyle + await from('src/pages/hall.css'));
  await emit('index.html', page('游戏大厅', '选择一个故事，直接在浏览器里玩。', renderHall(catalog), './assets/hall.css'));
  await emit('catalog.json', JSON.stringify(catalog, null, 2) + '\n');
  await emit('assets/reader.css', assetStyle + await from('src/core/theme.css'));
  const player = await bundle('src/pages/play.js');
  const reader = 'reader-' + digest(player) + '.js';
  await emit('assets/' + reader, player);
  const shell = await from('src/index.html');
  for (const game of games) await publishGame(game, shell, reader);

  // The workshop stays self-contained so exported games work offline too.
  const studio = (await bundle('src/ink/studio.js')).replace(/<\/script/gi, '<\\/script');
  await emit('studio/index.html', page('文字游戏工坊', '把一段文字改编成有不同结局的游戏。',
    `<div id="app"></div><script id="kaijuan-app">${studio}</script>`));

  await rm(output, { recursive: true, force: true });
  await rename(work, output);
  console.log('已构建游戏大厅、创作工坊和 ' + catalog.length + ' 款游戏');
  for (const { title, id } of catalog) console.log(`  games/${id}/ · ${title}`);
} finally {
  await rm(work, { recursive: true, force: true });
}
