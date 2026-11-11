import { build } from 'esbuild';
import { buildEyes } from './build-eyes.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
await mkdir(root+'dist',{recursive:true});
await buildEyes(root);
await build({entryPoints:[root+'game/main.js'],outfile:root+'dist/game.js',bundle:true,format:'iife',minify:true,target:['es2020'],legalComments:'inline',loader:{'.glb':'binary','.jpg':'dataurl'}});
const html=await readFile(root+'game/index.html','utf8'),css=(await readFile(root+'game/style.css','utf8'))+'\n'+(await readFile(root+'game/cinematic.css','utf8'))+'\n'+(await readFile(root+'game/combat.css','utf8')),js=(await readFile(root+'dist/game.js','utf8')).replace(/[ \t]+$/gm,'').replace(/^ +(?=\t)/gm,'');
// Three.js embeds GLSL source; normalize its line whitespace in generated artifacts.
await writeFile(root+'dist/game.js',js);
await writeFile(root+'dist/index.html',html);await writeFile(root+'dist/game.css',css);
const standalone=html.replace('<link rel="stylesheet" href="./game.css">',()=>'<style>'+css+'</style>').replace('<script src="./game.js"></script>',()=>'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
await writeFile(root+'开卷.html',standalone);
await writeFile(root+'入局.html','<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta http-equiv="refresh" content="0; url=开卷.html"><title>开卷</title><a href="开卷.html">打开 开卷 · unfold:history</a></html>');
console.log(`已生成网页 3D 游戏：dist/index.html 和 开卷.html（${(Buffer.byteLength(standalone)/1024/1024).toFixed(2)} MB，离线可玩）`);
