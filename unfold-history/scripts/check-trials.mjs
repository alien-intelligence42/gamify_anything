// Real-input acceptance check for the playable levels; not a public benchmark score.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baseURL = process.env.TRIALS_URL || new URL('../benchmark-results/archive.html', import.meta.url).href;
const outDir = resolve(root, 'benchmark-results', `playable-trials-${new Date().toISOString().replace(/[:.]/g, '-')}`);
await mkdir(outDir, { recursive: true });
const read = async name => JSON.parse(await readFile(resolve(root, `src/trials/data/${name}.json`), 'utf8'));
const math = (await read('gsm8k')).levels, arc = (await read('arc')).levels, os = await read('osworld');
const browser = await chromium.launch({ headless: true, channel: process.env.BENCH_BROWSER_CHANNEL || 'chrome' });
const result = { cases: [], evidence: [], startedAt: new Date().toISOString() };
const shot = async (page, name) => { await page.screenshot({ path: resolve(outDir, `${name}.png`), timeout: 20000 }); result.evidence.push(`${name}.png`); };
const click = (page, selector) => page.locator(selector).first().click();
const passed = async page => { await page.locator('.trial-feedback[data-status="success"]').waitFor(); };
const rejected = async page => { await page.locator('.trial-feedback[data-status="error"]').waitFor(); };
const current = page => page.locator('.trial-total b').innerText();
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await context.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${baseURL}?q=fast`);
  await page.locator('[data-a="trials"]').waitFor();
  await page.evaluate(() => localStorage.setItem('hongmen-v2', 'existing-story-save-sentinel'));
  await click(page, '[data-a="trials"]');
  await page.locator('[data-family="gsm8k"]').waitFor();
  await page.waitForTimeout(500); await shot(page, 'lobby');
  await click(page, '[data-family="gsm8k"]');
  await page.locator('[name="answer"]').fill('not a number');
  await click(page, '[data-check]'); await rejected(page); assert.equal(await current(page), '0');
  await page.locator('#trial-scratch').fill('72 = 48 + 24');
  await page.locator('#trial-scratch').press('End'); await page.keyboard.type(' verified');
  assert.match(await page.locator('#trial-scratch').inputValue(), / verified$/);
  for (const [index, level] of math.entries()) {
    await page.locator('[name="answer"]').fill(level.answer);
    await page.locator('[name="answer"]').press('Enter'); await passed(page);
    assert.equal(await current(page), String(index + 1));
    if (!index) await shot(page, 'math-solved');
    await click(page, '[data-next]');
  }
  result.cases.push({ id: 'GSM8K', status: 'pass', levels: 3, wrongAnswerRejected: true, typingUnaffected: true });

  await click(page, '[data-family="arc"]');
  await click(page, '[data-check]'); await rejected(page); assert.equal(await current(page), '3');
  await page.locator('[data-rows]').fill('2'); await click(page, '[data-resize]');
  await click(page, '[data-check]'); await rejected(page);
  await page.locator('[data-rows]').fill('3'); await click(page, '[data-resize]');
  for (const [index, level] of arc.entries()) {
    const expected = level.test[0].output;
    for (let r = 0; r < expected.length; r++) for (let c = 0; c < expected[r].length; c++) {
      await click(page, `[data-color="${expected[r][c]}"]`); await click(page, `[data-cell="${r},${c}"]`);
    }
    await click(page, '[data-check]'); await passed(page); assert.equal(await current(page), String(4 + index));
    if (!index) await shot(page, 'arc-solved');
    await click(page, '[data-next]');
  }
  result.cases.push({ id: 'ARC-AGI', status: 'pass', levels: 3, wrongDimensionsRejected: true, wrongGridRejected: true });

  await click(page, '[data-family="osworld"]');
  await click(page, '[data-check]'); await rejected(page);
  await click(page, '[data-action="open-files"]');
  const folder = page.getByRole('checkbox', { name: '选择 todo_list_Jan_1', exact: true });
  await folder.focus(); await folder.press('Space'); await page.keyboard.press('F2');
  await page.locator('[data-input="rename"]').fill('temporary-name');
  await page.locator('[data-input="rename"]').press('Escape');
  assert.equal(await page.locator('.desktop-sim').count(), 1, 'Escape in dialog exited the level');
  assert.equal(await page.locator('[role="dialog"]').count(), 0);
  await click(page, '[data-action="begin-rename"]');
  await page.locator('[data-input="rename"]').fill('todo_list_Jan_2');
  await page.locator('[data-input="rename"]').press('Enter');
  await click(page, '[data-check]'); await passed(page); await shot(page, 'desktop-rename');
  await click(page, '[data-next]');
  await click(page, '[data-action="open-browser"]');
  await click(page, '[data-action="browser-menu"]');
  await click(page, '[data-page="settings"]');
  await click(page, '[data-page="search-engine"]');
  await click(page, '[data-action="change-engine"]');
  await page.locator('[data-input="engine"][value="Bing"]').check();
  await page.locator('[data-form="engine"] button[type="submit"]').click();
  await click(page, '[data-check]'); await passed(page); await shot(page, 'desktop-settings');
  await click(page, '[data-next]');
  await click(page, '[data-action="open-files"]');
  const copyLevel = os.find(level => level.kind === 'copy');
  const photos = copyLevel.fixtures.filter(file => file.path.endsWith('.jpg')).map(file => file.path.replace('/home/user/Desktop', '/Desktop'));
  const groups = Map.groupBy(photos, path => path.slice(0, path.lastIndexOf('/')));
  for (const [directory, files] of groups) {
    await click(page, '[data-action="navigate"][data-path="/Desktop/photos"]');
    let path = '/Desktop/photos';
    for (const segment of directory.slice(path.length).split('/').filter(Boolean)) {
      path += `/${segment}`; await click(page, `[data-action="navigate"][data-path="${path}"]`);
    }
    for (const file of files) await page.locator(`[data-select="${file}"]`).check();
    await click(page, '[data-action="copy"]');
    await click(page, '[data-action="navigate"][data-path="/Desktop/cpjpg"]');
    await click(page, '[data-action="paste"]');
  }
  await click(page, '[data-check]'); await passed(page); assert.equal(await current(page), '9');
  await shot(page, 'desktop-copy'); await click(page, '[data-next]');
  await page.locator('.trial-victory').waitFor(); await page.waitForTimeout(300); await shot(page, 'exit-open');
  result.cases.push({ id: 'OSWorld', status: 'pass', levels: 3, keyboardRename: true, escapeCancelsDialog: true, recursiveCopy: true });
  assert.equal(await page.evaluate(() => localStorage.getItem('hongmen-v2')), 'existing-story-save-sentinel');
  await page.reload(); await page.locator('[data-a="trials"]').waitFor(); await click(page, '[data-a="trials"]');
  assert.equal(await current(page), '9');
  await click(page, '[data-family="gsm8k"]'); await click(page, '[data-reset]');
  assert.equal(await page.locator('[name="answer"]').inputValue(), ''); assert.equal(await current(page), '9');
  await click(page, '[data-exit]'); await page.locator('[data-a="breach"]').waitFor();
  await click(page, '[data-a="breach"]');
  await page.waitForFunction(() => window.__game?.breach?.phase === 'gate', null, { timeout: 20000 });
  assert.equal(await page.evaluate(() => window.__game.input.enabled), true);
  assert.deepEqual(errors, []);
  result.cases.push({ id: 'progress-and-return', status: 'pass', persisted: true, storySaveUnchanged: true, originalGameStarts: true, pageErrors: errors });
  await context.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  await mobile.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
  const phone = await mobile.newPage();
  await phone.goto(`${baseURL}?scene=trials&q=fast`); await phone.locator('[data-family="gsm8k"]').waitFor();
  const noOverflow = async () => assert.ok(await phone.locator('.trial-content').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Horizontal overflow');
  await noOverflow(); await shot(phone, 'mobile-lobby');
  await phone.locator('[data-family="gsm8k"]').tap();
  await phone.locator('[name="answer"]').fill('72'); await phone.locator('[data-check]').tap(); await passed(phone); await noOverflow();
  await shot(phone, 'mobile-math');
  await phone.locator('[data-back]').tap(); await phone.locator('[data-family="arc"]').tap();
  await phone.locator('[data-color="2"]').tap(); await phone.locator('[data-cell="0,0"]').tap();
  assert.equal(await phone.locator('[data-cell="0,0"]').innerText(), '2'); await noOverflow(); await shot(phone, 'mobile-arc');
  await phone.locator('[data-back]').tap(); await phone.locator('[data-family="osworld"]').tap();
  await phone.locator('[data-action="open-files"]').first().tap(); await noOverflow(); await shot(phone, 'mobile-desktop');
  result.cases.push({ id: 'mobile', status: 'pass', viewport: '390×844', touch: true, horizontalOverflow: false });
  await mobile.close();
  result.status = 'pass';
} catch (error) { result.status = 'fail'; result.error = error.stack; process.exitCode = 1; console.error(error); }
finally {
  result.finishedAt = new Date().toISOString();
  await writeFile(resolve(outDir, 'results.json'), JSON.stringify(result, null, 2));
  await browser.close(); console.log(JSON.stringify({ status: result.status, cases: result.cases, outDir }, null, 2));
}
