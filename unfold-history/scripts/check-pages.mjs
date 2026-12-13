// Exercise the final static artifact under a non-root path, like a project
// site or a fork. No network, model, or application server is required.
import assert from 'node:assert/strict';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { project, listGames } from './packs.mjs';
import { validatePack, sceneFor } from '../src/history/runtime.js';

const site = join(project, '_site');
const base = 'http://localhost:4174/example/project/';
const disk = href => {
  const url = new URL(href);
  assert.ok(url.href.startsWith(base), 'Unexpected external asset or absolute link ' + url.href);
  const path = decodeURIComponent(url.pathname.slice(new URL(base).pathname.length));
  const file = resolve(site, path.endsWith('/') || !path ? path + 'index.html' : path);
  assert.ok(file.startsWith(site + sep));
  return file;
};
const catalog = JSON.parse(await readFile(join(site, 'catalog.json'), 'utf8'));
assert.deepEqual(catalog, (await listGames()).map(g => g.meta));
const home = await readFile(disk(base), 'utf8');
const direct = id => base + 'games/' + id + '/';
for (const { id, type } of catalog) {
  assert.ok(home.includes('href="./games/' + id + '/"'), id);
  const page = await readFile(disk(direct(id)), 'utf8');
  if (type === 'story') {
    const data = JSON.parse(page.match(/id="game" type="application\/json">([^<]+)</)[1]);
    assert.ok(!('source' in data.story));
    assert.match(data.revision, /^[a-f0-9]{16}$/);
    const places = new Set(data.story.nodes.map((_, i) => sceneFor(data.story, i, data.art).place));
    for (const place of places) {
      assert.ok((await stat(disk(base + 'assets/scenery/' + place + '.webp'))).isFile());
    }
  }
  for (const [, ref] of page.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (!ref.startsWith('data:')) assert.ok((await stat(disk(new URL(ref, direct(id))))).isFile());
  }
}
for (const path of ['studio/', 'assets/hall.css', 'assets/scenes.webp', 'assets/brush.woff2', 'assets/mountains.webp']) {
  assert.ok((await stat(disk(base + path))).isFile());
}
console.log('Verified static catalog, links and resources for', catalog.length, 'games');
if (process.argv.includes('--static')) process.exit(0);

const { chromium } = await import('playwright');
const dir = join(project, 'benchmark-results/pages');
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];

async function checkCloseups(page) {
  await page.goto(direct('hongmen') + '?act=gate&q=fast');
  const panel = key => page.locator(`.story-panels[data-speaker="${key}"]`);
  const click = key => page.locator(`[data-a="${key}"]`).click();
  await panel('zhangliang').waitFor();
  await page.keyboard.press('KeyP');
  await click('set');
  await page.locator('[data-k=closeup][data-v=scene]').click();
  await panel('zhangliang').waitFor({ state: 'detached' });
  await page.locator('[data-k=closeup][data-v=paint]').click();
  // The full line normally ends in less than four seconds. Pause must hold it.
  await page.waitForTimeout(4000);
  assert.equal(await page.locator('.comms.on .comms-who').textContent(), '张良');
  await click('back');
  await click('resume');
  await panel('zhangliang').waitFor();
  await page.waitForTimeout(450);
  await page.keyboard.press('Space');
  await panel('fankuai').waitFor();
  await page.waitForTimeout(450);
  await page.keyboard.press('Space');
  await page.locator('.story-panels[data-speaker]').waitFor({ state: 'detached' });
  console.log('Passed illustrated dialogue, settings, pause and skip');
}
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 500 });
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      try { await route.fulfill({path:disk(url)}); }
      catch (e) { errors.push(url + ' ' + e.message); await route.abort(); }
    });
    const snap = async name => {
      await page.evaluate(() => document.fonts.ready);
      assert.ok(await page.evaluate(() => [document.documentElement, document.querySelector('#app')].every(el =>
        !el || el.scrollWidth <= el.clientWidth + 1)), 'Horizontal overflow in ' + name);
      await page.screenshot({ path: join(dir, name + '-' + width + '.png'), animations: 'disabled', fullPage: true });
    };
    await page.goto(base);
    await snap('hall');
    for (const g of catalog.filter(g => g.type === 'story')) {
      await page.click('[data-game="' + g.id + '"]');
      assert.equal(page.url(), direct(g.id));
      assert.equal(await page.locator('.intro h1').textContent(), g.title);
      assert.match(await page.locator('.narrative h2').textContent(), /第一幕/);
      await page.locator('.player .ink-actor').waitFor();
      await page.waitForFunction(() => document.querySelector('.player').offsetHeight > 40);
      await page.waitForTimeout(600);
      await snap(g.id);
      const touch = width < 500;
      const interact = selector => touch ? page.tap(selector) : page.click(selector);
      const world = page.locator('.stage');
      const start = await page.locator('.player').boundingBox();
      if (!touch) {
        await page.keyboard.down('ArrowLeft');
        await page.waitForFunction(x => document.querySelector('.player').getBoundingClientRect().x < x - 5, start.x);
        await page.keyboard.up('ArrowLeft');
      }
      let action = 0;
      const locked = page.locator('.encounter.locked');
      if (await locked.count()) {
        action = Number(await locked.getAttribute('data-target'));
        await interact('.encounter.locked');
        await interact('[data-find]');
        await page.locator('.stage:not(.responding) .pocket').waitFor();
        await page.reload();
        await page.locator('.pocket').waitFor();
        assert.equal(await locked.count(), 0);
        assert.equal(await page.locator('.pickup:visible').count(), 0);
      }
      await interact('[data-target="' + action + '"]');
      await page.locator('[data-choice="' + action + '"]').waitFor();
      await snap(g.id + '-action');
      if (touch) await interact('[data-choice="' + action + '"]');
      else await page.keyboard.press('e');
      await page.waitForFunction(() => !document.querySelector('.narrative h2').textContent.startsWith('第一幕'));
      assert.ok(await world.getAttribute('data-place'));
      const next = await page.locator('.narrative h2').textContent();
      await page.reload();
      assert.equal(await page.locator('.narrative h2').textContent(), next);
      await page.click('[data-hall]');
      assert.equal(page.url(), base);
    }
    await page.click('[href="./studio/"]');
    await page.locator('.generate').waitFor();
    await snap('studio');
    await page.fill('#source', '刘备三顾茅庐');
    await page.click('.generate');
    await page.locator('.stage[data-place="village"] .player').waitFor();
    await page.waitForTimeout(600);
    await snap('longzhong');
    await page.click('[data-do="export"]');
    const waiting = page.waitForEvent('download');
    await page.click('[data-do="pack"]');
    const pack = JSON.parse(await readFile(await (await waiting).path(), 'utf8'));
    assert.equal(validatePack(pack).role, '刘备');
    assert.ok(!('source' in pack));
    await page.click('[data-do="home"]:visible');
    await page.click('nav a[href="../"]');
    assert.equal(page.url(), base);
    if (process.argv.includes('--legacy') && width === 1440) {
      // Headless Chromium may need several seconds per software WebGL frame.
      page.setDefaultTimeout(90000);
      for (const [id, selector] of [['hongmen', '[data-a="hall"]'], ['tide', '[data-leave]']]) {
        await page.click('[data-game="' + id + '"]');
        await page.locator(selector).waitFor({ timeout: 90000 });
        assert.equal(await page.locator('#fatal').count(), 0);
        const fonts = await page.evaluate(async id => {
          const samples = id === 'hongmen'
            ? ['.breach-title h1', '.comms-t']
            : ['.escape-start h1', '.escape-radio p'];
          return Promise.all(samples.map(async selector => {
            const family = getComputedStyle(document.querySelector(selector)).fontFamily.split(',')[0];
            const loaded = await document.fonts.load(`24px ${family}`, id === 'hongmen' ? '鸿门宴' : '退潮之前');
            return loaded[0]?.family;
          }));
        }, id);
        assert.deepEqual(fonts, ['KaijuanXing', 'KaijuanSong'], id + ' title and dialogue fonts');
        await page.click(selector);
        await page.waitForURL(base);
        console.log('Returned from', id);
      }
      await checkCloseups(page);
    }
    console.log('Passed', width, '×', height);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
