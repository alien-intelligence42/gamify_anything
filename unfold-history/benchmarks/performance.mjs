import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join, basename } from 'node:path';

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] ?? null;
};
export function summarizeFrames(frames) {
  const intervals = frames.map((f) => f.intervalMs).filter((v) => Number.isFinite(v) && v > 0);
  if (!intervals.length) throw new Error('No frame samples; performance cannot be evaluated.');
  return {
    frames: intervals.length,
    meanFrameMs: intervals.reduce((sum, v) => sum + v, 0) / intervals.length,
    p50FrameMs: percentile(intervals, .5), p95FrameMs: percentile(intervals, .95), p99FrameMs: percentile(intervals, .99),
    framesOver50Ms: intervals.filter((v) => v > 50).length,
    p95RenderSubmitMs: percentile(frames.map((f) => f.submitMs), .95),
    p95DrawCallsAllPasses: percentile(frames.map((f) => f.drawCalls), .95),
    p95TrianglesAllPasses: percentile(frames.map((f) => f.triangles), .95),
    maxGeometries: Math.max(...frames.map((f) => f.geometries)),
    maxTextures: Math.max(...frames.map((f) => f.textures)),
  };
}

export async function runPerformanceScenarios({ browser, baseURL, outDir, recordCase, budgets, repeats = budgets.repeats }) {
  for (const profile of budgets.profiles) {
    await recordCase(`performance.${profile.id}`, async () => {
      const runs = [], warnings = [], allErrors = [];
      let environment;
      for (let iteration = 0; iteration < repeats; iteration++) {
        const context = await browser.newContext({ viewport: profile.viewport, deviceScaleFactor: 1, hasTouch: !!profile.touch });
        const page = await context.newPage();
        try {
          await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
          await context.addInitScript(() => {
            let seed = 626;
            Math.random = () => { seed = Math.imul(1664525, seed) + 1013904223 | 0; return (seed >>> 0) / 4294967296; };
          });
          const errors = [];
          page.on('pageerror', (e) => errors.push(e.message));
          page.on('console', (msg) => {
            if (msg.type() === 'error' && /THREE|WebGL|shader|GL_INVALID/i.test(msg.text())) errors.push(msg.text());
          });
          const began = performance.now();
          await page.goto(`${baseURL}/?q=${profile.quality}`, { waitUntil: 'domcontentloaded' });
          await page.waitForFunction(() => window.__game && document.querySelector('#boot')?.classList.contains('done'), null, { timeout: 90000 });
          const bootMs = performance.now() - began;
          environment = await page.evaluate((scene) => {
            const g = window.__game, gl = g.stage.renderer.getContext();
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            g.ui.closeMenu();
            if (scene === 'hall') {
              g.breachDetail.setOpen(1, true);
              g.cast.fankuai.place(-34, .6, -Math.PI / 2);
              g.shot([-30, 1.8, 2.5], [-48, 1.4, -.5], { fov: 45 });
            } else g.shot([-10, 1.9, 3], [-17, 1.4, 0], { fov: 48 });
            g.stage.renderer.domElement.addEventListener('webglcontextlost', () => { window.__benchContextLost = true; });
            return {
              renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
              vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
              userAgent: navigator.userAgent, dpr: devicePixelRatio,
              quality: g.stage.quality, rendererPixelRatio: g.stage.renderer.getPixelRatio(),
              viewport: { width: innerWidth, height: innerHeight },
              drawingBuffer: { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight },
              note: 'Synthetic fixed-view idle workload with live effects. Mobile is desktop-browser touch/viewport emulation, not a phone GPU.',
            };
          }, profile.scene);
          assert.equal(environment.quality, profile.quality, 'The requested rendering quality was not applied.');
          await page.waitForTimeout(budgets.warmupMs);
          const raw = await page.evaluate(async (sampleMs) => {
            const g = window.__game, stage = g.stage, info = stage.renderer.info;
            const original = stage.render, oldAutoReset = info.autoReset;
            const frames = []; let previous = null, firstFrame = null, finish;
            let watchdog;
            const sampled = new Promise((resolve, reject) => {
              finish = resolve;
              watchdog = setTimeout(() => reject(new Error('Rendering stopped before the sampling window completed.')), sampleMs + 30000);
            });
            info.autoReset = false;
            stage.render = function (dt) {
              info.reset();
              const start = performance.now();
              original.call(this, dt);
              const end = performance.now();
              firstFrame ??= start;
              if (previous !== null) frames.push({
                intervalMs: start - previous, submitMs: end - start,
                drawCalls: info.render.calls, triangles: info.render.triangles,
                geometries: info.memory.geometries, textures: info.memory.textures,
              });
              previous = start;
              // End on an observed frame, not a timer: a long final stall must
              // enter the interval series instead of disappearing at the cutoff.
              if (start - firstFrame >= sampleMs) finish(start - firstFrame);
            };
            const longTasks = [];
            let observer, longTasksSupported = false;
            try {
              longTasksSupported = PerformanceObserver.supportedEntryTypes.includes('longtask');
              if (longTasksSupported) {
                observer = new PerformanceObserver((list) => { for (const e of list.getEntries()) longTasks.push(e.duration); });
                observer.observe({ type: 'longtask', buffered: false });
              }
            } catch { longTasksSupported = false; }
            try {
              const sampledDurationMs = await sampled;
              for (const entry of observer?.takeRecords() || []) longTasks.push(entry.duration);
              return { frames, sampledDurationMs, longTasks, longTasksSupported, contextLost: !!window.__benchContextLost, visibility: document.visibilityState, fatal: document.querySelector('#fatal')?.textContent || null };
            } finally { clearTimeout(watchdog); stage.render = original; info.autoReset = oldAutoReset; observer?.disconnect(); }
          }, budgets.sampleMs);
          assert.equal(raw.visibility, 'visible', 'Hidden tab performance is not comparable.');
          assert.equal(raw.contextLost, false, 'WebGL context was lost.');
          assert.equal(raw.fatal, null, raw.fatal || 'Fatal runtime error');
          assert.ok(raw.frames.length >= 20, 'Too few frame samples to evaluate.');
          allErrors.push(...errors);
          const metrics = { bootMs, sampledDurationMs: raw.sampledDurationMs, ...summarizeFrames(raw.frames), longTasksSupported: raw.longTasksSupported,
            longTasks: raw.longTasksSupported ? raw.longTasks.length : null, maxLongTaskMs: raw.longTasksSupported ? Math.max(0, ...raw.longTasks) : null };
          runs.push({ iteration: iteration + 1, metrics, rawFrames: raw.frames, longTasks: raw.longTasks });
        } finally { await context.close(); }
      }
      assert.equal(allErrors.length, 0, allErrors.join('\n'));
      // Use the worst repeated p95; preserve every run so a single good sample cannot hide a bad one.
      const maxBootMs = Math.max(...runs.map((r) => r.metrics.bootMs));
      const worstP95FrameMs = Math.max(...runs.map((r) => r.metrics.p95FrameMs));
      if (maxBootMs > profile.maxBootMs) warnings.push(`Boot ${maxBootMs.toFixed(0)}ms exceeds ${profile.maxBootMs}ms target`);
      if (worstP95FrameMs > profile.maxP95FrameMs) warnings.push(`Worst p95 frame ${worstP95FrameMs.toFixed(2)}ms exceeds ${profile.maxP95FrameMs}ms target`);
      const file = join(outDir, `${profile.id}.frames.json`);
      await writeFile(file, JSON.stringify({ profile, environment, warmupMs: budgets.warmupMs, sampleMs: budgets.sampleMs, runs }, null, 2));
      return {
        status: warnings.length ? 'warn' : 'pass',
        metrics: { maxBootMs, worstP95FrameMs, repeats, runs: runs.map((r) => r.metrics), environment },
        details: warnings.length ? warnings.join('; ') : 'Within the explicitly configured project budgets.',
        evidence: [basename(file)],
      };
    });
  }
}
