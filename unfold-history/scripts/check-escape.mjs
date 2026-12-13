// Input-driven playthrough, with read-only scene projections to locate 3D controls.
// No position, puzzle or completion state is written by this harness.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baseURL = process.env.TRIALS_URL || new URL('../benchmark-results/archive.html', import.meta.url).href;
const outDir = resolve(root, 'benchmark-results', `escape-${new Date().toISOString().replace(/[:.]/g, '-')}`);
await mkdir(outDir, { recursive: true });
const math = JSON.parse(await readFile(resolve(root, 'src/trials/data/gsm8k.json'), 'utf8')).levels;
const arc = JSON.parse(await readFile(resolve(root, 'src/trials/data/arc.json'), 'utf8')).levels;
const os = JSON.parse(await readFile(resolve(root, 'src/trials/data/osworld.json'), 'utf8'));
const browser = await chromium.launch({ headless: true, channel: process.env.BENCH_BROWSER_CHANNEL || 'chrome' });
const result = { cases: [], screenshots: [], startedAt: new Date().toISOString() };
const snapshot = page => page.evaluate(() => window.__escape.snapshot());
const position = page => page.evaluate(() => window.__escape.position());
const shot = async (page, name) => { await page.screenshot({ path: resolve(outDir, `${name}.png`) }); result.screenshots.push(`${name}.png`); };
const phase = (page, expected) => page.waitForFunction(p => window.__escape?.snapshot().phase === p, expected);
async function point(page, id) {
  const p = await page.evaluate(id => window.__escape.project(id), id);
  assert.ok(p && Number.isFinite(p.x) && Number.isFinite(p.y), `Missing scene target ${id}: ${JSON.stringify(p)}`);
  assert.ok(p.reachable, `Out-of-reach target ${id}: ${JSON.stringify(p)}`);
  assert.ok(p.x > 0 && p.x < 1440 && p.y > 0 && p.y < 1000, `Offscreen target ${id}: ${JSON.stringify(p)}`);
  return p;
}
async function clickObject(page, id) {
  const p = await point(page, id); await page.mouse.click(p.x, p.y); await page.waitForTimeout(70);
}
async function focusObject(page, id) {
  const p = await point(page, id); await page.mouse.move(p.x, p.y); await page.keyboard.press('KeyF');
  await page.locator('.escape-focused').waitFor(); await page.waitForTimeout(650);
}
// Walking uses world axes while the free-view camera faces its initial direction.
// Focused machine views restore this heading when left.
async function walkAxis(page, axis, target) {
  let lastDistance = Infinity, stalled = 0;
  for (let step = 0; step < 150; step++) {
    const p = await position(page), distance = target - p[axis];
    if (Math.abs(distance) < .14) return;
    const key = axis === 'x' ? distance > 0 ? 'KeyD' : 'KeyA' : distance > 0 ? 'KeyS' : 'KeyW';
    await page.keyboard.down(key); await page.waitForTimeout(Math.min(130, Math.max(35, Math.abs(distance) * 250))); await page.keyboard.up(key);
    if (Math.abs(Math.abs(distance) - lastDistance) < .005) stalled++; else stalled = 0;
    assert.ok(stalled < 20, `Walk blocked at ${JSON.stringify(p)}, desired ${axis}=${target}`);
    lastDistance = Math.abs(distance);
  }
  assert.fail(`Walk timeout ${axis}=${target}, at ${JSON.stringify(await position(page))}`);
}
async function walk(page, x, z) { await walkAxis(page, 'x', x); await walkAxis(page, 'z', z); }
async function desktopTask(page, run) {
  if (run === 0) {
    await page.locator('[data-action="open-files"]').first().click();
    await page.getByRole('checkbox', { name: '选择 todo_list_Jan_1', exact: true }).check();
    await page.keyboard.press('F2');
    await page.locator('[data-input="rename"]').fill('temporary');
    // Leaving with a modal open must not trap Escape in the 3D world.
    await page.locator('[data-close-terminal]').click(); await page.keyboard.press('Escape');
    await page.locator('[data-resume]').waitFor(); await page.locator('[data-resume]').click();
    await clickObject(page, 'terminal'); await page.locator('[data-input="rename"]').press('Escape');
    assert.equal(await page.locator('.escape-terminal').isVisible(), true);
    await page.locator('[data-action="begin-rename"]').click();
    await page.locator('[data-input="rename"]').fill('todo_list_Jan_2');
    assert.equal((await snapshot(page)).door, false, 'Unsaved rename opened the door');
    await page.locator('[data-input="rename"]').press('Enter');
  } else if (run === 1) {
    await page.locator('[data-action="open-browser"]').first().click();
    await page.locator('[data-action="browser-menu"]').click(); await page.locator('[data-page="settings"]').click();
    await page.locator('[data-page="search-engine"]').first().click(); await page.locator('[data-action="change-engine"]').click();
    await page.locator('[data-input="engine"][value="Bing"]').check();
    assert.equal((await snapshot(page)).door, false, 'Unsaved setting opened the door');
    await page.locator('[data-form="engine"] button[type="submit"]').click();
  } else {
    await page.locator('[data-action="open-files"]').first().click();
    const photos = os[run].fixtures.filter(f => f.path.endsWith('.jpg')).map(f => f.path.replace('/home/user/Desktop', '/Desktop'));
    for (const [directory, files] of Map.groupBy(photos, p => p.slice(0, p.lastIndexOf('/')))) {
      await page.locator('aside [data-action="navigate"][data-path="/Desktop/photos"]').click();
      let path = '/Desktop/photos';
      for (const segment of directory.slice(path.length).split('/').filter(Boolean)) {
        path += `/${segment}`; await page.locator(`[data-action="navigate"][data-path="${path}"]`).click();
      }
      for (const f of files) await page.locator(`[data-select="${f}"]`).check();
      await page.locator('[data-action="copy"]').click();
      await page.locator('aside [data-action="navigate"][data-path="/Desktop/cpjpg"]').click(); await page.locator('[data-action="paste"]').click();
    }
  }
  await phase(page, 'escape');
  assert.equal((await snapshot(page)).won, false, 'Opening door should not complete the journey');
}
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${baseURL}?scene=trials&q=fast`); await page.locator('[data-begin]').waitFor();
  await page.evaluate(() => localStorage.setItem('hongmen-v2', 'escape-isolation-sentinel'));
  await shot(page, 'intro'); await page.locator('[data-begin]').click();
  for (let run = 0; run < Number(process.env.ESCAPE_RUNS || 3); run++) {
    await phase(page, 'power');
    await page.locator('.escape-waypoint[data-id="fuse"]').waitFor();
    await walk(page, -1.4, 7.4); await clickObject(page, 'fuse');
    assert.equal((await snapshot(page)).fuse, 'held');
    await page.locator('.escape-waypoint[data-id="socket"]').waitFor();
    await walk(page, 0, 3.1); await walkAxis(page, 'x', -1.75); await clickObject(page, 'socket'); await phase(page, 'ballast');
    await walk(page, 1.4, 3.4); await focusObject(page, 'wheel-tens');
    assert.ok(await page.locator('.escape-waypoint').isHidden());
    await page.locator('[data-fold]').click();
    await clickObject(page, 'launch'); assert.equal((await snapshot(page)).bridge, false);
    const digits = math[run].answer.padStart(2, '0').split('').map(Number);
    for (let i = 0; i < 2; i++) for (let step = 0; step < digits[i]; step++) await clickObject(page, i ? 'wheel-ones' : 'wheel-tens');
    assert.deepEqual((await snapshot(page)).digits, digits);
    if (!run) await shot(page, 'physical-controls');
    await clickObject(page, 'launch'); await phase(page, 'signal');
    await walk(page, 0, 1.1);
    await page.waitForFunction(() => { const h = window.__escape.hazard(); return !h.warning && !h.active && h.until > 5; }, null, { timeout: 25000 });
    await walkAxis(page, 'z', -6.2);
    await walk(page, -1.5, -8.5); await focusObject(page, 'arc-4');
    await clickObject(page, 'arc-check'); assert.equal((await snapshot(page)).arcSolved, false);
    for (const [index, color] of arc[run].test[0].output.flat().entries()) { await clickObject(page, `ink-${color}`); await clickObject(page, `arc-${index}`); }
    if (!run) await shot(page, 'physical-signal');
    await clickObject(page, 'arc-check'); await phase(page, 'terminal');
    await walk(page, 1.5, -9); await clickObject(page, 'terminal');
    await page.locator('.escape-terminal').waitFor({ state: 'visible' }); if (!run) await shot(page, 'station-terminal');
    await desktopTask(page, run);
    await walk(page, 0, -13.0);
    // The ending stops movement immediately after crossing the exit threshold.
    await page.keyboard.down('KeyW');
    try { await phase(page, 'won'); } finally { await page.keyboard.up('KeyW'); }
    assert.ok((await position(page)).z < -15.8, 'Won without walking through the exit');
    await page.locator('.escape-ending').waitFor();
    result.cases.push({ id: `journey-${run + 1}`, status: 'pass', physicalMovement: true, wrongSettingsRejected: true, worldDevicesClicked: true, desktopStateChecked: true, walkedThroughExit: true });
    if (run < Number(process.env.ESCAPE_RUNS || 3) - 1) await page.locator('[data-next-run]').click();
  }
  await shot(page, 'extracted');
  assert.equal(await page.evaluate(() => localStorage.getItem('hongmen-v2')), 'escape-isolation-sentinel');
  assert.deepEqual(errors, []); result.cases.push({ id: 'no-runtime-errors-or-story-save-changes', status: 'pass' });
  await context.close();
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const phone = await mobile.newPage(); await phone.goto(`${baseURL}?scene=trials&q=fast`); await phone.locator('[data-begin]').tap();
  await phone.locator('.escape-hud').waitFor({ state: 'visible' });
  await phone.locator('.escape-waypoint[data-id="fuse"][data-dir="left"]').waitFor();
  assert.ok(await phone.locator('.escape-controls').isHidden(), 'Touch HUD showed keyboard controls');
  const up = await phone.locator('[data-move="up"]').boundingBox();
  await phone.mouse.move(up.x + up.width / 2, up.y + up.height / 2); await phone.mouse.down(); await phone.waitForTimeout(500); await phone.mouse.up();
  assert.ok((await position(phone)).z < 7.8, 'Mobile movement pad did not move');
  assert.equal(await phone.locator('.escape').evaluate(e => e.scrollWidth <= e.clientWidth), true);
  await shot(phone, 'mobile-world');
  result.cases.push({ id: 'mobile', status: 'pass', viewport: '390×844', movementPad: true, noOverflow: true });
  await mobile.close(); result.status = 'pass';
} catch (error) {
  result.status = 'fail'; result.error = error.stack; process.exitCode = 1; console.error(error);
  for (const context of browser.contexts()) for (const page of context.pages()) {
    await shot(page, 'failure').catch(() => {});
    console.error('State', await snapshot(page).catch(() => null), 'Position', await position(page).catch(() => null));
  }
} finally {
  result.finishedAt = new Date().toISOString(); await writeFile(resolve(outDir, 'results.json'), JSON.stringify(result, null, 2));
  await browser.close(); console.log(JSON.stringify({ status: result.status, cases: result.cases, outDir }, null, 2));
}
