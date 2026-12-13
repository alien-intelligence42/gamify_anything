import { browserOptions } from '@gamify/engine/build';
// Bundles src/ into one self-contained HTML file (no network needed to play):
//   dist/index.html  — for static hosting
//   开卷.html         — the same file, to double-click and share
import * as esbuild from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const watch = process.argv.includes('--watch');
const dev = watch || process.argv.includes('--dev');
const archive = process.argv.includes('--archive');
const outdir = archive ? 'benchmark-results' : 'dist';

async function emit(result) {
  const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
  const shell = await readFile(new URL('./src/index.html', import.meta.url), 'utf8');
  const html = shell.replace('<!--APP-->', () => `<script id="kaijuan-app">${js}</script>`);
  await mkdir(new URL(outdir, import.meta.url), { recursive: true });
  if (archive) {
    await writeFile(new URL('./benchmark-results/archive.html', import.meta.url), html);
  } else {
    await writeFile(new URL('./dist/index.html', import.meta.url), html);
    await writeFile(new URL('./开卷.html', import.meta.url), html);
  }
  console.log(`built ${(html.length / 1024 / 1024).toFixed(2)} MB`);
}

const options = {
  entryPoints: [archive ? 'archive/entry.js' : 'src/ink/studio.js'],
  ...browserOptions,
  minify: !dev,
  define: { __DEV__: String(dev) },
  outdir,
  plugins: [{ name: 'emit', setup(b) { b.onEnd((r) => r.errors.length || emit(r)); } }],
};

if (watch) await (await esbuild.context(options)).watch();
else await esbuild.build(options);
