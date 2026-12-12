import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { resolve, join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { writeReport } from './report.mjs';
import { validateBudgets } from './validate-budgets.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(`Hongmen project benchmarks
  npm run benchmark -- [options]
  --only=mechanics,gameplay,performance,visual  (default: all)
  --channel=chrome          use installed Chrome instead of Playwright Chromium
  --repeats=2               performance repetitions, 1–10
  --out=<directory>         output directory (default: benchmark-results/<run-id>)
  --update-baseline         explicitly replace visual comparison references
  --strict-performance     budget warnings cause nonzero exit
  --strict-visual           missing/incompatible/changed references cause nonzero exit
  --headed                  show the isolated test browser
Initial baselines describe the current build, not artistic approval. No source, reports or screenshots are uploaded.`);
  process.exit(0);
}
const flags = new Set(['--update-baseline', '--strict-performance', '--strict-visual', '--headed']);
const keys = new Set(['--only', '--channel', '--repeats', '--out']);
for (const arg of args) if (!flags.has(arg) && !(arg.includes('=') && keys.has(arg.split('=')[0]))) throw new Error(`Unknown option: ${arg}. Use --help.`);
const value = (key) => args.find((a) => a.startsWith(`${key}=`))?.slice(key.length + 1);
const groups = (value('--only') || 'mechanics,gameplay,performance,visual').split(',');
if (groups.some((s) => !['mechanics', 'gameplay', 'performance', 'visual'].includes(s))) throw new Error('Invalid --only group');
const budgets = validateBudgets(JSON.parse(await readFile(join(root, 'benchmarks/budgets.json'), 'utf8')));
const repeats = Number(value('--repeats') || budgets.repeats);
if (!Number.isInteger(repeats) || repeats < 1 || repeats > 10) throw new Error('--repeats must be an integer from 1 to 10');
const updateBaseline = args.includes('--update-baseline');
if (updateBaseline && !groups.includes('visual')) throw new Error('--update-baseline requires visual benchmarks');
const runId = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = resolve(root, value('--out') || `benchmark-results/${runId}`);
await mkdir(outDir, { recursive: true });
const git = (...a) => { try { return execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return 'unavailable'; } };
let bundle = null;
try { bundle = await readFile(join(root, 'dist/index.html')); } catch { /* mechanics-only needs no bundle */ }
const report = {
  schema: 1, runId, startedAt: new Date().toISOString(),
  source: { commit: git('rev-parse', 'HEAD'), dirty: git('status', '--porcelain').length > 0, bundleSha256: bundle ? createHash('sha256').update(bundle).digest('hex') : null },
  environment: { platform: process.platform, arch: process.arch, node: process.version, cpu: os.cpus()[0]?.model, logicalCpus: os.cpus().length, memoryGiB: Math.round(os.totalmem() / 1024 ** 3) },
  options: { groups, repeats, headless: !args.includes('--headed'), channel: value('--channel') || process.env.BENCH_BROWSER_CHANNEL || 'chromium', updateBaseline },
  budgets, cases: [],
};
async function recordCase(id, run) {
  const began = performance.now(); let result;
  try { result = { id, status: 'pass', ...(await run()) }; }
  catch (error) { result = { id, status: 'fail', error: error.stack || String(error), details: error.message || String(error),
    evidence: Array.isArray(error.evidence) ? error.evidence : [] }; }
  result.durationMs = performance.now() - began;
  report.cases.push(result);
  console.log(`${result.status.toUpperCase().padEnd(12)} ${id} ${(result.durationMs / 1000).toFixed(1)}s${result.status === 'fail' ? ` — ${result.details}` : ''}`);
  await writeFile(join(outDir, 'progress.json'), JSON.stringify(report, null, 2));
  return result;
}
const capture = async (page, name) => {
  const file = `${String(name).replace(/[^a-zA-Z0-9_.-]/g, '-')}.png`;
  await page.screenshot({ path: join(outDir, file), timeout: 20000 });
  return file;
};
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
let browser, server;
try {
  if (groups.includes('mechanics')) {
    const { runMechanicsBenchmarks } = await import('./mechanics.mjs');
    const mechanics = await runMechanicsBenchmarks();
    for (const c of mechanics.cases) { report.cases.push(c); console.log(`${c.status.toUpperCase().padEnd(12)} ${c.id}`); }
  }
  if (groups.some((g) => g !== 'mechanics')) {
    if (!bundle) throw new Error('Missing dist/index.html. Run npm run build first.');
    const dist = join(root, 'dist');
    server = createServer(async (req, res) => {
      try {
        const url = new URL(req.url, 'http://localhost');
        const path = resolve(dist, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
        if (!path.startsWith(dist + sep) || !(await stat(path)).isFile()) { res.writeHead(404).end(); return; }
        res.writeHead(200, { 'content-type': path.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(await readFile(path));
      } catch { res.writeHead(404).end(); }
    });
    await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
    const baseURL = `http://127.0.0.1:${server.address().port}`;
    const { chromium } = await import('playwright');
    const channel = value('--channel') || process.env.BENCH_BROWSER_CHANNEL;
    browser = await chromium.launch({ headless: report.options.headless, ...(channel ? { channel } : {}) });
    report.environment.browser = browser.version();
    if (groups.includes('gameplay')) {
      const { runGameplayScenarios } = await import('./scenarios.mjs');
      await runGameplayScenarios({ browser, baseURL, outDir, recordCase, capture });
    }
    if (groups.includes('performance')) {
      const { runPerformanceScenarios } = await import('./performance.mjs');
      await runPerformanceScenarios({ browser, baseURL, outDir, recordCase, budgets, repeats });
    }
    if (groups.includes('visual')) {
      const { runVisualBenchmarks } = await import('./visual.mjs');
      report.visual = await runVisualBenchmarks({ browser, baseUrl: baseURL, outputDir: outDir, baselineDir: join(root, 'benchmarks/baselines'), updateBaseline,
        sourceFingerprint: report.source, onProgress: ({ id, status }) => console.log(`VISUAL       ${id} ${status}`) });
      const manualReview = JSON.parse(await readFile(report.visual.manualReview.path, 'utf8'));
      report.visual.manualReview = { ...manualReview, path: 'visual/manual-review.json' };
      for (const c of report.visual.captures || []) {
        const status = c.status === 'unchanged' ? 'pass' : ['error', 'regression'].includes(c.status) ? 'fail' : 'review';
        const result = { id: `visual.${c.id || c.name}`, status, visualStatus: c.status,
          details: c.reason || c.error || `${c.label || c.id}: ${c.status}. Pixel reference only; realism requires manual review.`,
          metrics: { diffRatio: c.diffRatio, differentPixels: c.differentPixels },
          evidence: [c.actual, c.baseline, c.diff].filter(Boolean) };
        report.cases.push(result);
        console.log(`${status.toUpperCase().padEnd(12)} ${result.id} (${c.status})`);
      }
    }
  }
} catch (error) {
  report.cases.push({ id: 'infrastructure', status: 'fail', details: error.message, error: error.stack });
  console.error(error.message);
  if (/Executable doesn't exist|browserType.launch/.test(error.message)) console.error('Install the pinned browser: npm run benchmark:install. Or use --channel=chrome for installed Chrome.');
} finally {
  await browser?.close().catch(() => {});
  if (server?.listening) await new Promise((r) => { server.close(r); server.closeAllConnections?.(); });
  report.finishedAt = new Date().toISOString();
  report.hasFailures = report.cases.some((c) => c.status === 'fail' || c.status === 'error');
  const performanceFail = args.includes('--strict-performance') && report.cases.some((c) => c.id.startsWith('performance.') && c.status !== 'pass');
  const visualFail = args.includes('--strict-visual') && report.cases.some((c) => c.id.startsWith('visual.') && c.status !== 'pass');
  report.exitCode = report.hasFailures || performanceFail || visualFail ? 1 : 0;
  await writeReport(report, outDir);
  console.log(`\nReport: ${join(outDir, 'report.html')}\nJSON:   ${join(outDir, 'report.json')}`);
  process.exitCode = report.exitCode;
}
