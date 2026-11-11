import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root=dirname(fileURLToPath(import.meta.url));
const read=name=>readFile(join(root,'dist',name),'utf8');
const svgUrl=svg=>'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
let html=await read('video.html');
let css=await read('film.css');
css=css.replace(/^@import url\([^)]*\);\s*/m,'').replaceAll('./assets/landscape.svg',svgUrl(await read('assets/landscape.svg')));
const script=(await Promise.all(['engine.js','stories.js','film-engine.js','film-store.js','film.js'].map(read))).map(s=>s.replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'')).join('\n');
html=html.replace('./assets/seal.svg',svgUrl(await read('assets/seal.svg'))).replace('<link rel="stylesheet" href="./film.css">',()=>'<style>'+css+'</style>').replace('<script type="module" src="./film.js"></script>','').replace('</body>',()=>'<script>(()=>{\n'+script.replace(/<\/script/gi,'<\\/script')+'\n})();</script></body>');
await writeFile(join(root,'开卷.html'),html);
// Keep the old local entry point working for existing tabs and file-origin saves.
await writeFile(join(root,'入局.html'),html);
console.log('开卷 · unfold:history 已打包为 开卷.html。旧入口保留兼容；真实剧情素材尚待制作 / 导入。');
