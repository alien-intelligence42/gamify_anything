import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// These are input-driven acceptance runs, not state-machine shortcuts. __game is
// read only: movement, combat, pause, dialogue and navigation use browser input.
// The fixed RNG seed stabilizes patrol/combat variation without freezing time.
const SAVE_KEY = 'hongmen-v2';
const DESKTOP = { width: 1280, height: 800 };
const POLL_MS = 90;

async function observe(page) {
  return page.evaluate(() => {
    const g = window.__game;
    if (!g) return { ready: false };
    return {
      ready: document.querySelector('#boot')?.classList.contains('done') ?? false,
      phase: g.breach?.phase ?? null,
      started: g.breach?.started ?? null,
      time: g.time,
      paused: g.paused,
      enabled: g.player.enabled,
      actor: g.player.actor?.key,
      pos: g.player.actor?.pos.toArray(),
      hp: g.fight?.hp,
      contacts: g.breach?.contacts ?? 0,
      opened: g.breach?.opened ?? false,
      gateShut: g.fight?.gateShut,
      action: g.fight?.act?.name ?? null,
      actionTime: g.fight?.act?.t ?? 0,
      guards: g.fight?.guards.map(({ state, t, a }) => ({ state, time: t, pos: a.pos.toArray() })) ?? [],
      systems: g.systems.size,
      audio: g.audio.ctx?.state ?? null,
      checkpoint: g.state.checkpoint,
      fatal: document.querySelector('#fatal')?.textContent ?? null,
    };
  });
}

async function until(page, predicate, label, { wallMs = 45000, gameSeconds = null } = {}) {
  const deadline = Date.now() + wallMs;
  let firstTime = null, last;
  while (Date.now() < deadline) {
    last = await observe(page);
    assert.ok(!last.fatal, `Runtime error while ${label}: ${last.fatal}`);
    if (predicate(last)) return last;
    if (typeof last.time === 'number') {
      firstTime ??= last.time;
      assert.ok(gameSeconds === null || last.time - firstTime < gameSeconds,
        `${label}: game-time budget exceeded; ${JSON.stringify(last)}`);
    }
    await page.waitForTimeout(POLL_MS);
  }
  throw new Error(`${label}: wall-time budget exceeded; ${JSON.stringify(last)}`);
}

function makeDriver(page, log) {
  const held = new Set();
  return {
    async keys(wanted) {
      const next = new Set(wanted);
      for (const key of held) if (!next.has(key)) {
        await page.keyboard.up(key); held.delete(key); log('key.up', { key });
      }
      for (const key of next) if (!held.has(key)) {
        await page.keyboard.down(key); held.add(key); log('key.down', { key });
      }
    },
    async press(key) { log('key.press', { key }); await page.keyboard.press(key, { delay: 30 }); },
    async click(selector, { double = false, touch = false } = {}) {
      log(touch ? 'touch.tap' : double ? 'mouse.doubleclick' : 'mouse.click', { selector });
      const locator = page.locator(selector);
      if (touch) await locator.tap();
      else if (double) await locator.dblclick({ delay: 70 });
      else await locator.click();
    },
  };
}

async function boot(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  return until(page, (s) => s.ready, 'boot', { wallMs: 90000 });
}

async function clickNavigation(page, driver, selector) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }),
    driver.click(selector),
  ]);
  return until(page, (s) => s.ready, 'reload', { wallMs: 90000 });
}

async function checkPanel(page, key, name) {
  const image = page.locator(`.story-panels[data-speaker="${key}"] img.current`);
  await image.waitFor();
  assert.equal(await image.getAttribute('data-portrait'), key);
  assert.ok(await image.evaluate(img => img.complete && img.naturalWidth > 0));
  const byline = page.locator('.comms.on .comms-who');
  assert.equal(await byline.textContent(), name);
  const box = await byline.boundingBox();
  assert.ok(box.height > box.width * 2, 'The name should be a single vertical column');
  const text = await page.locator('.comms-t').boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height < text.y && text.y + text.height <= page.viewportSize().height);
}

async function startBreach(page, driver, options) {
  await driver.click('[data-a="breach"]', options);
  if (options?.touch) {
    await checkPanel(page, 'zhangliang', '张良');
    await checkPanel(page, 'fankuai', '樊哙');
  }
  const gate = await until(page, (s) => s.phase === 'gate' && s.enabled, 'short-scene introduction', { wallMs: 45000, gameSeconds: 12 });
  assert.equal(await page.locator('.story-panels[data-speaker]').count(), 0, 'Illustration still active during play');
  return gate;
}

async function makeRealStorySave(page, driver) {
  await driver.click('[data-a="new"]');
  await until(page, (s) => s.checkpoint === 'arrive' && s.phase === null, 'full-story start');
  const saved = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
  assert.ok(saved, 'Starting the full story did not create its checkpoint save');
  assert.equal(JSON.parse(saved).checkpoint, 'arrive');
  await driver.press('KeyP');
  await until(page, (s) => s.paused, 'pause full story');
  await clickNavigation(page, driver, '[data-a="quit"]');
  return saved;
}

async function saveText(page) {
  return page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
}

async function winGate(page, driver, snap, log) {
  const initial = await observe(page), deadline = Date.now() + 100000;
  let lastBash = -100, capturedContact = false, last = initial;
  while (Date.now() < deadline) {
    last = await observe(page);
    assert.ok(!last.fatal, last.fatal ?? 'Runtime error');
    assert.notEqual(last.phase, 'failed', `The input driver lost the gate fight: ${JSON.stringify(last)}`);
    if (last.phase !== 'gate') break;
    assert.ok(last.time - initial.time < 65, `Gate did not open within 65 game seconds: ${JSON.stringify(last)}`);
    const standing = last.guards.filter((g) => g.state !== 'down');
    if (!standing.length) {
      // The authored route is west. Avoid carrying lateral steering into the reveal.
      await driver.keys(['KeyW']);
    } else {
      const target = standing.reduce((best, g) => {
        const distance = Math.hypot(g.pos[0] - last.pos[0], g.pos[2] - last.pos[2]);
        return !best || distance < best.distance ? { ...g, distance } : best;
      }, null);
      const dz = target.pos[2] - last.pos[2];
      // Camera remains at its default west-facing heading. D moves north, A south.
      const keys = [];
      if (last.pos[0] > target.pos[0] + 0.9) keys.push('KeyW');
      if (Math.abs(dz) > 0.12) keys.push(dz > 0 ? 'KeyA' : 'KeyD');
      await driver.keys(last.action ? [] : keys);
      const exposed = target.state === 'windup' && target.time < 0.35;
      const recovery = target.state === 'recover' && target.time < 0.25;
      if (!last.action && target.distance < 1.35 && last.time - lastBash > 0.9 && (exposed || recovery)) {
        await driver.press('KeyJ'); lastBash = last.time;
        log('shield.attempt', { gameTime: last.time, targetState: target.state, targetDistance: target.distance });
      }
    }
    if (!capturedContact && last.contacts > 0) {
      capturedContact = true; await snap('contact');
    }
    await page.waitForTimeout(POLL_MS);
  }
  await driver.keys([]);
  assert.equal(last.phase, 'threshold', `Expected playable gate to reach threshold: ${JSON.stringify(last)}`);
  assert.equal(last.opened, true);
  assert.ok(last.guards.every((g) => g.state === 'down'), 'The scene advanced before both gate guards fell');
  return last;
}

/**
 * Runner contract:
 * recordCase(id, callback) records callback's {metrics, details, evidence}, catches
 * failures and returns a result. capture(page, name) returns an artifact path.
 * Each case owns a fresh context; only Math.random is seeded before app startup.
 */
export async function runGameplayScenarios({ browser, baseURL, outDir, recordCase, capture }) {
  await mkdir(outDir, { recursive: true });
  const url = new URL(baseURL); url.searchParams.set('q', 'fast');
  const results = [];
  const run = async (id, scenario, { touch = false } = {}) => {
    results.push(await recordCase(id, async () => {
      const context = await browser.newContext({
        viewport: touch ? { width: 390, height: 844 } : DESKTOP,
        deviceScaleFactor: 1, hasTouch: touch, isMobile: touch,
      });
      await context.addInitScript(() => {
        let seed = 626;
        Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
      });
      await context.route('**/fonts.googleapis.com/**', (route) => route.abort());
      await context.route('**/fonts.gstatic.com/**', (route) => route.abort());
      await context.tracing.start({ screenshots: true, snapshots: true });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const actions = [], errors = [], evidence = [];
      const started = Date.now(), basename = id.replaceAll('.', '-');
      const log = (action, details = {}) => actions.push({ wallMs: Date.now() - started, action, ...details });
      const driver = makeDriver(page, log);
      const snap = async (name) => {
        const artifact = await capture(page, `${basename}-${name}`);
        if (artifact) evidence.push(artifact);
        log('capture', { name, observation: await observe(page) });
        return artifact;
      };
      const logName = `${basename}-actions.json`;
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const source = message.location().url;
        if (/fonts\.(googleapis|gstatic)\.com|favicon\.ico/.test(source)) return;
        errors.push(message.text());
      });
      let failure = false;
      try {
        const first = await boot(page, url.href);
        log('boot.ready', { observation: first });
        const result = await scenario({ page, context, driver, snap, log });
        assert.deepEqual(errors, [], 'Uncaught browser or WebGL errors');
        return {
          metrics: { wallSeconds: (Date.now() - started) / 1000, ...result?.metrics },
          details: { quality: 'fast', seed: 626, input: touch ? 'trusted touchscreen events' : 'keyboard and pointer events', ...result?.details },
          evidence: [...evidence, logName],
        };
      } catch (error) {
        failure = true;
        try { await snap('failure'); } catch { /* Preserve the original test failure. */ }
        error.evidence = [...evidence, logName, `${basename}-trace.zip`];
        error.message += `\nArtifacts: ${error.evidence.join(', ')}`;
        throw error;
      } finally {
        await driver.keys([]).catch(() => {});
        await writeFile(path.join(outDir, logName), JSON.stringify({ id, errors, actions }, null, 2));
        await context.tracing.stop(failure ? { path: path.join(outDir, `${basename}-trace.zip`) } : {});
        await context.close();
      }
    }));
  };

  await run('gameplay.complete', async ({ page, driver, snap, log }) => {
    await snap('title');
    const saved = await makeRealStorySave(page, driver);
    const gate = await startBreach(page, driver);
    await snap('gate');
    const threshold = await winGate(page, driver, snap, log);
    await snap('threshold');
    await until(page, (s) => s.phase === 'hall', 'walk through the opened curtain', { wallMs: 30000, gameSeconds: 12 });
    await snap('hall');
    await driver.keys(['KeyW']);
    await until(page, (s) => s.phase === 'confrontation', 'walk across the hall', { wallMs: 45000, gameSeconds: 25 });
    await driver.keys([]);
    await snap('king');
    await checkPanel(page, 'xiangyu', '项羽');
    const complete = await until(page, (s) => s.phase === 'complete', 'final exchange', { wallMs: 30000, gameSeconds: 15 });
    await page.locator('.breach-result').waitFor({ state: 'visible' });
    await snap('complete');
    assert.equal(await saveText(page), saved, 'Completing the short scene changed the existing full-story save');
    const witness = await page.evaluate(() => ({ x: window.__game.cast.zhangliang.pos.x, path: !!window.__game.cast.zhangliang.path }));
    assert.ok(witness.x < -30 && !witness.path, 'Zhang Liang did not enter before speaking');
    assert.ok(complete.contacts >= 2);
    assert.ok(Number.isFinite(complete.started), 'Short-scene start time is missing or invalid');
    const gameSeconds = complete.time - complete.started;
    assert.ok(Number.isFinite(gameSeconds) && gameSeconds > 0, 'Short-scene duration must be finite and positive');
    return { metrics: { gameSeconds, gateSeconds: threshold.time - gate.time, contacts: complete.contacts, remainingHP: complete.hp }, details: { phases: ['gate', 'threshold', 'hall', 'confrontation', 'complete'], existingSaveUnchanged: true, witnessEntered: true } };
  });

  await run('gameplay.pause-doubleclick', async ({ page, driver, snap }) => {
    const baseline = (await observe(page)).systems;
    const gate = await startBreach(page, driver, { double: true });
    assert.equal(gate.systems, baseline + 1, 'Double click started duplicate fight systems');
    await driver.press('KeyP');
    await until(page, (s) => s.paused && s.audio === 'suspended', 'pause and suspend audio');
    const before = await observe(page);
    await page.waitForTimeout(650);
    const after = await observe(page);
    assert.equal(after.time, before.time, 'Game time advanced while paused');
    assert.deepEqual(after.pos, before.pos, 'Player moved while paused');
    assert.deepEqual(after.guards, before.guards, 'Guard AI advanced while paused');
    assert.equal(after.hp, before.hp, 'Player took damage while paused');
    await snap('paused');
    await driver.click('[data-a="resume"]');
    const resumed = await until(page, (s) => !s.paused && s.time > before.time + 0.2 && s.audio === 'running', 'resume simulation and audio');
    assert.equal(resumed.systems, baseline + 1);
    return { metrics: { frozenWallMs: 650, activeFightSystems: resumed.systems - baseline }, details: { audioResumed: true, doubleClickSafe: true } };
  });

  await run('gameplay.defeat-retry-audio', async ({ page, driver, snap }) => {
    await startBreach(page, driver);
    await driver.keys(['KeyW']);
    await until(page, (s) => s.pos?.[0] < -13.8, 'approach the guards', { wallMs: 20000, gameSeconds: 10 });
    await driver.keys([]);
    await snap('unprotected');
    const failed = await until(page, (s) => s.phase === 'failed', 'lose naturally to guard attacks', { wallMs: 90000, gameSeconds: 65 });
    assert.ok(failed.hp <= 0, 'Defeat occurred without combat exhausting HP');
    await page.locator('[data-a="replay"]').waitFor({ state: 'visible', timeout: 15000 });
    await snap('defeat');
    await clickNavigation(page, driver, '[data-a="replay"]');
    const retry = await until(page, (s) => s.phase === 'gate', 'retry introduction', { wallMs: 45000, gameSeconds: 12 });
    assert.equal(retry.hp, 1, 'Retry did not restore player health');
    assert.equal(retry.contacts, 0, 'Retry retained contacts from the failed attempt');
    assert.ok(retry.guards.every((g) => g.state !== 'down'));
    await driver.press('KeyJ'); // Actual post-reload gesture unlocks browser audio.
    await until(page, (s) => s.audio === 'running' && s.time > retry.time + 0.1, 'unlock retry audio', { wallMs: 10000 });
    await snap('retry');
    return { metrics: { defeatHP: failed.hp, retryHP: retry.hp }, details: { retryReloaded: true, audioRunningAfterGesture: true } };
  });

  await run('gameplay.save-isolation', async ({ page, driver, snap }) => {
    const saved = await makeRealStorySave(page, driver);
    await startBreach(page, driver);
    assert.equal(await saveText(page), saved, 'Entering the short scene changed the full-story save');
    await driver.press('KeyP');
    await until(page, (s) => s.paused, 'pause short scene');
    await clickNavigation(page, driver, '[data-a="quit"]');
    assert.equal(await saveText(page), saved, 'Leaving the short scene changed the full-story save');
    await snap('returned-title');
    return { metrics: { preservedBytes: saved.length }, details: { setup: 'save earned by starting the full story through its button', entryAndQuitPreserveSave: true } };
  });

  await run('gameplay.legacy', async ({ page, driver, snap }) => {
    await driver.click('[data-a="new"]');
    const deadline = Date.now() + 45000;
    let state = await observe(page);
    while (!state.enabled && Date.now() < deadline) {
      if (await page.locator('.comms.on').count()) await driver.press('Space');
      await page.waitForTimeout(320);
      state = await observe(page);
      assert.ok(!state.fatal, state.fatal);
    }
    assert.ok(state.enabled && state.actor === 'liubang', `Full story did not hand control to Liu Bang: ${JSON.stringify(state)}`);
    const scene = await page.evaluate(() => {
      const g = window.__game;
      return { liubang: g.cast.liubang.group.visible, soldierCount: g.soldiers.filter((a) => a.group.visible).length, detail: g.breachDetail.group.visible, lights: g.breachLights.visible, shortUI: g.ui.root.classList.contains('breach-mode') };
    });
    assert.equal(scene.liubang, true); assert.ok(scene.soldierCount > 0);
    assert.equal(scene.detail, false); assert.equal(scene.lights, false); assert.equal(scene.shortUI, false);
    const x = state.pos[0];
    await driver.keys(['KeyW']);
    const moved = await until(page, (s) => s.pos[0] < x - 2, 'move in the full story', { wallMs: 15000, gameSeconds: 6 });
    await driver.keys([]);
    await snap('arrive');
    assert.ok(await saveText(page));
    return { metrics: { walkedMetres: x - moved.pos[0], visibleSoldiers: scene.soldierCount }, details: { fullStoryPlayable: true, breachSetRemoved: true } };
  });

  await run('gameplay.touch', async ({ page, context, driver, snap, log }) => {
    const button = await page.locator('[data-a="breach"]').boundingBox();
    assert.ok(button && button.y >= 0 && button.y + button.height <= 844, 'Mobile start button is outside the viewport');
    await snap('title');
    const gate = await startBreach(page, driver, { touch: true });
    assert.equal(await page.evaluate(() => window.__game.input.touch), true, 'Coarse-pointer input was not detected');
    const stick = await page.locator('.t-stick').boundingBox();
    assert.ok(stick, 'Touch joystick missing');
    const cdp = await context.newCDPSession(page);
    const x = stick.x + stick.width / 2, y = stick.y + stick.height / 2;
    const finger = (py) => ({ x, y: py, id: 1, radiusX: 10, radiusY: 10, force: 1 });
    log('touch.drag.start', { x, y });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger(y)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [finger(y - 48)] });
    let moved;
    try {
      moved = await until(page, (s) => s.pos?.[0] < gate.pos[0] - 1.5, 'move using the touch joystick', { wallMs: 15000, gameSeconds: 7 });
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      log('touch.drag.end');
    }
    await driver.click('[data-k="bash"]', { touch: true });
    await until(page, (s) => s.action === 'bash', 'shield bash with the touch button', { wallMs: 4000 });
    await snap('shield');
    await driver.click('[data-k="pause"]', { touch: true });
    const paused = await until(page, (s) => s.paused, 'pause with the touch button', { wallMs: 5000 });
    await driver.click('[data-a="resume"]', { touch: true });
    await until(page, (s) => !s.paused && s.audio === 'running' && s.time > paused.time + 0.1, 'resume by touch', { wallMs: 7000 });
    await cdp.detach();
    return { metrics: { walkedMetres: gate.pos[0] - moved.pos[0] }, details: { joystick: true, shieldButton: true, touchPauseResume: true, audioRunning: true } };
  }, { touch: true });

  return results;
}
