import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA = 1;
const STAGING_VERSION = 'hongmen-visual-staging-v1';
const STAGED_FRAMES = 60;
const STEP_SECONDS = 1 / 60;
const RENDER_FRAMES = 3;

// These are authored inspection views, NOT a replay or evidence of successful play.
export const VISUAL_VIEWS = Object.freeze({
  gate: {
    label: '军门 · 人物接地、盾与手、戟杆接触、雨景',
    camera: [-8.0, 1.65, 3.15], look: [-15.2, 1.2, 0], fov: 44,
    hero: [-11.8, 0.65, -Math.PI / 2], interior: false,
  },
  hero: {
    label: '樊哙近景 · 面部、手指、盾牌、衣甲材质',
    camera: [-47.1, 1.62, -1.45], look: [-44.5, 1.60, 0.65], fov: 34,
    hero: [-44.5, 0.65, -Math.PI / 2], interior: true,
  },
  king: {
    label: '宴帐 · 项羽、席位、材质与明暗层次',
    camera: [-47.0, 1.35, 0.1], look: [-50.5, 1.26, -1.4], fov: 35,
    hero: [-44.5, 0.65, -Math.PI / 2], interior: true,
  },
  title: {
    label: '移动端扉页 · 文案、按钮、裁切与可读性',
    camera: [-2.4, 2.3, 6.3], look: [-16, 1.6, -0.5], fov: 40,
    interior: false, title: true,
  },
});

/** Runs before the app: deterministic random geometry and no uncontrolled RAF ticks. */
function installVisualClock({ seed }) {
  let randomState = seed >>> 0;
  Math.random = () => {
    randomState = (randomState + 0x6D2B79F5) >>> 0;
    let t = randomState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const queue = new Map();
  let nextId = 1;
  const clock = { now: 0, queuedFrames: () => queue.size, evidence: 'staged-visual-only' };
  Object.defineProperty(performance, 'now', { configurable: true, value: () => clock.now });
  window.requestAnimationFrame = (callback) => { const id = nextId++; queue.set(id, callback); return id; };
  window.cancelAnimationFrame = (id) => queue.delete(id);
  window.__visualBenchmarkClock = clock;
}

function canonicalJSON(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJSON).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJSON(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

function hash(value) {
  return createHash('sha256').update(canonicalJSON(value)).digest('hex');
}

async function readJSONIfPresent(filename) {
  try { return JSON.parse(await readFile(filename, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function differences(a, b, prefix = '') {
  const result = [];
  for (const key of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (a?.[key] && b?.[key] && typeof a[key] === 'object' && typeof b[key] === 'object' && !Array.isArray(a[key]) && !Array.isArray(b[key])) {
      result.push(...differences(a[key], b[key], name));
    } else if (canonicalJSON(a?.[key]) !== canonicalJSON(b?.[key])) result.push(name);
  }
  return result;
}

export async function compareVisualCapture({ currentPath, baselinePath, baselineMetadataPath, metadata,
  diffPath, updateBaseline = false, maxDiffRatio = 0.005, pixelThreshold = 0.12 }) {
  const currentBuffer = await readFile(currentPath);
  const current = PNG.sync.read(currentBuffer);
  const previous = await readJSONIfPresent(baselineMetadataPath);
  if (updateBaseline) {
    await mkdir(path.dirname(baselinePath), { recursive: true });
    await writeFile(baselinePath, currentBuffer);
    await writeFile(baselineMetadataPath, `${JSON.stringify({ ...metadata, acceptance: 'pixel-reference-only; realism still requires manual review' }, null, 2)}\n`);
    return { status: previous ? 'baseline-updated' : 'baseline-created', differentPixels: null, diffRatio: null };
  }
  if (!previous) return { status: 'needs-baseline', reason: 'No accepted pixel baseline. Run explicitly with --update-baseline after inspecting the captures.' };
  const changed = differences(previous.fingerprint, metadata.fingerprint);
  if (previous.schemaVersion !== SCHEMA) changed.push('schemaVersion');
  if (changed.length) return { status: 'incomparable', reason: 'Capture environment or staging changed; pixel comparison skipped.', incompatibleFields: changed };
  let baselineBuffer;
  try { baselineBuffer = await readFile(baselinePath); }
  catch (error) {
    if (error.code === 'ENOENT') return { status: 'needs-baseline', reason: 'Baseline metadata exists but its PNG is missing.' };
    throw error;
  }
  const baseline = PNG.sync.read(baselineBuffer);
  if (baseline.width !== current.width || baseline.height !== current.height) {
    return { status: 'incomparable', reason: 'PNG dimensions differ.', incompatibleFields: ['pngDimensions'] };
  }
  const diff = new PNG({ width: current.width, height: current.height });
  const differentPixels = pixelmatch(baseline.data, current.data, diff.data, current.width, current.height,
    { threshold: pixelThreshold, includeAA: false, diffColor: [255, 0, 80], aaColor: [255, 185, 0] });
  const diffRatio = differentPixels / (current.width * current.height);
  await mkdir(path.dirname(diffPath), { recursive: true });
  await writeFile(diffPath, PNG.sync.write(diff));
  return { status: diffRatio > maxDiffRatio ? 'regression' : 'unchanged', differentPixels, diffRatio,
    maxDiffRatio, pixelThreshold, antialiasPixelsIncluded: false, diffPath };
}

async function captureView({ browser, baseUrl, quality, profile, viewId, seed, timeoutMs, screenshotPath }) {
  const view = VISUAL_VIEWS[viewId];
  const mobile = profile === 'mobile';
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile,
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai', colorScheme: 'dark', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  const consoleErrors = [];
  const blockedExternalRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  try {
    const origin = new URL(baseUrl).origin;
    // Optional network fonts cannot silently change the pixel baseline.
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== origin) {
        blockedExternalRequests.push(url.href);
        return route.abort();
      }
      return route.continue();
    });
    await page.addInitScript(installVisualClock, { seed });
    const url = new URL(baseUrl);
    url.search = '';
    url.searchParams.set('q', quality);
    await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    // Poll with wall-clock timers; app RAF is intentionally held by the visual harness.
    await page.waitForFunction(() => Boolean(window.__game && document.querySelector('#boot.done') && document.querySelector('[data-a="breach"]')),
      null, { polling: 100, timeout: timeoutMs });
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' });
    const staged = await page.evaluate(({ view, viewId, frames, stepSeconds, renderFrames }) => {
      const g = window.__game;
      const clock = window.__visualBenchmarkClock;
      if (!g || !clock) throw new Error('Visual staging requires the game and deterministic clock.');
      g.paused = false;
      g.player.enabled = false;
      g.player.vel.set(0, 0, 0);
      g.rig.shake = 0;
      g.timeScale = 1;
      g.hitstopT = 0;
      g.flash = 0;
      for (const a of g.actors) { a.path = null; a.lookAt = null; }
      if (!view.title) {
        g.ui.closeMenu();
        g.ui.hideComms();
        g.ui.showHud(false);
        g.ui.breachHint('', '');
        g.cast.fankuai.place(...view.hero);
        g.cast.fankuai.base = 'guard';
        g.cast.xiangzhuang.stop(0.01);
        g.cast.xiangzhuang.base = 'stand';
        g.breachDetail.setOpen(view.interior ? 1 : 0, true);
        g.letterboxWant = 0.10;
        g.letterboxV = 0.10;
      }
      g.shot(view.camera, view.look, { fov: view.fov });
      // Advance simulation directly, with no input, no fight and no story completion.
      // Rendering is deliberately separate from this loop to keep QA affordable.
      for (let i = 0; i < frames; i++) {
        clock.now = (i + 1) * stepSeconds * 1000;
        g.update(stepSeconds);
      }
      g.paused = true;
      for (let i = 0; i < renderFrames; i++) g.stage.render(0);
      const gl = g.stage.renderer.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = {
        vendor: gl.getParameter(gl.VENDOR), renderer: gl.getParameter(gl.RENDERER),
        unmaskedVendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null,
        unmaskedRenderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
        webglVersion: gl.getParameter(gl.VERSION), shadingLanguageVersion: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
      };
      return {
        evidence: 'staged-visual-only', gameplaySuccessProven: false, viewId,
        gameTime: g.time, paused: g.paused, queuedRafCallbacks: clock.queuedFrames(),
        pipelineFrame: g.stage.pipeline.frame, activeFight: Boolean(g.fight),
        activeStory: g.breach?.phase ?? null, renderer,
        viewport: { width: innerWidth, height: innerHeight }, dpr: devicePixelRatio,
        drawingBuffer: { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight },
        rendererPixelRatio: g.stage.renderer.getPixelRatio(), quality: g.stage.quality,
        userAgent: navigator.userAgent, platform: navigator.platform,
        camera: { position: g.camera.position.toArray(), fov: g.camera.fov, aspect: g.camera.aspect },
        fatal: document.querySelector('#fatal')?.textContent ?? null,
        titleLayout: view.title ? {
          viewportWidth: innerWidth, documentWidth: document.documentElement.scrollWidth,
          primaryButton: (() => { const r = document.querySelector('[data-a="breach"]').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; })(),
        } : null,
      };
    }, { view, viewId, frames: STAGED_FRAMES, stepSeconds: STEP_SECONDS, renderFrames: RENDER_FRAMES });
    if (staged.fatal || errors.length) throw new Error(staged.fatal || errors.join('\n'));
    const shaderErrors = consoleErrors.filter((message) => /THREE\.WebGLProgram|Shader Error|VALIDATE_STATUS|CONTEXT_LOST|GL_INVALID_OPERATION/i.test(message));
    if (shaderErrors.length) throw new Error(`WebGL rendering errors:\n${shaderErrors.join('\n')}`);
    // A paused app still normally renders on every RAF. Holding RAF is what freezes
    // shader frame jitter as well as simulation here.
    await page.screenshot({ path: screenshotPath, fullPage: false, animations: 'disabled', caret: 'hide', timeout: timeoutMs });
    const fingerprint = {
      stagingVersion: STAGING_VERSION, viewId, cameraSpec: view, simulationFrames: STAGED_FRAMES,
      stepSeconds: STEP_SECONDS, renderFrames: RENDER_FRAMES, pipelineFrame: staged.pipelineFrame,
      seed, quality, profile, viewport: staged.viewport, dpr: staged.dpr,
      drawingBuffer: staged.drawingBuffer, rendererPixelRatio: staged.rendererPixelRatio,
      browserVersion: browser.version(), userAgent: staged.userAgent, platform: staged.platform,
      renderer: staged.renderer, locale: 'zh-CN', timezone: 'Asia/Shanghai',
      fonts: 'system-fallback-external-network-blocked', colorScheme: 'dark',
    };
    return { schemaVersion: SCHEMA, evidence: 'staged-visual-only', gameplaySuccessProven: false,
      label: view.label, fingerprint, fingerprintHash: hash(fingerprint), staged, consoleErrors,
      blockedExternalRequests, networkPolicy: 'External requests deliberately blocked; their resource errors are expected.' };
  } finally {
    await context.close();
  }
}

/**
 * Each view gets a clean page. A visual baseline is only a pixel reference, never an
 * automatic approval of anatomy, historical accuracy, realism or gameplay quality.
 */
export async function runVisualBenchmarks({ browser, baseUrl, outputDir,
  baselineDir = path.join(HERE, 'baselines', 'visual'), updateBaseline = false,
  seed = 261129238, timeoutMs = 60000, qualities = ['high', 'fast'],
  views = ['gate', 'hero', 'king'], includeMobile = true,
  maxDiffRatio = 0.005, pixelThreshold = 0.12, sourceFingerprint = null, onProgress = () => {} }) {
  if (!browser || !baseUrl || !outputDir) throw new Error('browser, baseUrl and outputDir are required.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Visual seed must be a uint32.');
  if (qualities.some((q) => !['high', 'fast'].includes(q))) throw new Error('Visual quality must be high or fast.');
  if (views.some((v) => !VISUAL_VIEWS[v] || v === 'title')) throw new Error('Desktop visual views: gate, hero, king.');
  if (![maxDiffRatio, pixelThreshold].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) throw new Error('Visual thresholds must be finite numbers from zero to one.');
  const artifactDir = path.resolve(outputDir, 'visual');
  await mkdir(artifactDir, { recursive: true });
  const captures = [];
  const jobs = qualities.flatMap((quality) => views.map((viewId) => ({ quality, viewId, profile: 'desktop' })));
  if (includeMobile) jobs.push({ quality: 'fast', viewId: 'title', profile: 'mobile' });
  if (!jobs.length) throw new Error('At least one visual capture must be selected.');
  for (const job of jobs) {
    const id = `${job.profile}-${job.quality}-${job.viewId}`;
    const screenshotPath = path.join(artifactDir, `${id}.png`);
    const metadataPath = path.join(artifactDir, `${id}.json`);
    const baselinePath = path.resolve(baselineDir, `${id}.png`);
    const baselineMetadataPath = path.resolve(baselineDir, `${id}.json`);
    const diffPath = path.join(artifactDir, `${id}.diff.png`);
    await onProgress({ suite: 'visual', id, status: 'capturing' });
    try {
      const metadata = await captureView({ browser, baseUrl, ...job, seed, timeoutMs, screenshotPath });
      metadata.sourceFingerprint = sourceFingerprint;
      await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`);
      const comparison = await compareVisualCapture({ currentPath: screenshotPath, baselinePath, baselineMetadataPath,
        metadata, diffPath, updateBaseline, maxDiffRatio, pixelThreshold });
      // Keep report artifacts portable even when the accepted reference lives elsewhere.
      let baselineArtifactPath = null;
      try {
        const reference = await readFile(baselinePath);
        baselineArtifactPath = path.join(artifactDir, `${id}.baseline.png`);
        await writeFile(baselineArtifactPath, reference);
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      captures.push({ id, label: metadata.label, evidence: 'staged-visual-only', gameplaySuccessProven: false,
        screenshotPath, metadataPath, baselinePath, ...comparison, titleLayout: metadata.staged.titleLayout,
        actual: path.relative(outputDir, screenshotPath),
        baseline: baselineArtifactPath ? path.relative(outputDir, baselineArtifactPath) : null,
        diff: comparison.diffPath ? path.relative(outputDir, comparison.diffPath) : null,
        consoleErrors: metadata.consoleErrors, blockedExternalRequests: metadata.blockedExternalRequests });
      await onProgress({ suite: 'visual', id, status: comparison.status });
    } catch (error) {
      captures.push({ id, evidence: 'staged-visual-only', status: 'error', error: error.stack || String(error) });
      await onProgress({ suite: 'visual', id, status: 'error', error: error.message });
    }
  }
  const review = JSON.parse(await readFile(path.join(HERE, 'visual-review.json'), 'utf8'));
  const manualReviewPath = path.join(artifactDir, 'manual-review.json');
  await writeFile(manualReviewPath, `${JSON.stringify({ ...review, captures: captures.map(({ id, screenshotPath }) => ({ id, screenshotPath })) }, null, 2)}\n`);
  const statuses = captures.map((c) => c.status);
  const status = statuses.includes('error') ? 'error' : statuses.includes('regression') ? 'regression'
    : statuses.includes('incomparable') ? 'incomparable' : statuses.includes('needs-baseline') ? 'needs-baseline'
      : updateBaseline ? 'baseline-updated' : 'unchanged';
  const report = {
    suite: 'visual', schemaVersion: SCHEMA, status, evidence: 'staged-visual-only', gameplaySuccessProven: false,
    realism: 'not-automatically-assessed', manualReview: { status: 'required', path: manualReviewPath },
    seed, updateBaseline, thresholds: { maxDiffRatio, pixelThreshold, includeAA: false },
    captures, artifactDir,
    limitations: [
      'Canonical scene staging changes actor positions and camera; it proves no playable path, success or timing.',
      'Pixel equality only detects changes against the chosen baseline; unchanged anatomy or clipping can remain wrong.',
      'Browser, GPU/driver, viewport, DPR, quality, seed or staging changes make baselines incomparable.',
      'System font versions are not fully fingerprinted; inspect text-only differences after an OS/font update.',
      'Mobile capture checks the title layout only; touch gameplay requires separate interactive tests.',
    ],
  };
  await writeFile(path.join(artifactDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  return report;
}
