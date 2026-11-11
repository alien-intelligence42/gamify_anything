import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const read = name => readFile(join(root, 'dist', name), 'utf8');
let [html, css, engine, stories, app, landscape, seal] = await Promise.all([
  'text.html', 'style.css', 'engine.js', 'stories.js', 'app.js',
  'assets/landscape.svg', 'assets/seal.svg'
].map(read));
const svgUrl = svg => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
css = css.replace(/^@import url\([^)]*\);\s*/m, '').replaceAll('./assets/landscape.svg', svgUrl(landscape));
const script = [engine, stories, app]
  .map(source => source.replace(/^import .*;\s*$/gm, '').replace(/^export /gm, ''))
  .join('\n');
html = html
  .replace('./assets/seal.svg', svgUrl(seal))
  .replace('<link rel="stylesheet" href="./style.css" />', () => '<style>\n' + css + '\n</style>')
  .replace('<script type="module" src="./app.js"></script>', '')
  .replace(/^[ \t]+$/gm, '')
  .replace('</body>', () => '<script>\n(() => {\n' + script.replace(/<\/script/gi, '<\\/script') + '\n})();\n</script>\n</body>');
await writeFile(join(root, '开卷-文字版.html'), html);
// Preserve the old local entry point for existing bookmarks and browser saves.
await writeFile(join(root, '入局-文字版.html'), html);
console.log('已生成 开卷-文字版.html：unfold:history 的文字原型，旧入口保留兼容。');
