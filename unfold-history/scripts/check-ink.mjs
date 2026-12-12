// Smoke-test the actual self-contained, double-clickable build.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { examples } from '../src/ink/examples.js';
import { mkdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const url = pathToFileURL(resolve('开卷.html')).href;
const dir = 'benchmark-results/ink';
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
try {
  for (const [width, height] of [[1440, 900], [390, 844], [1024, 768], [320, 640], [1366, 768], [844, 390]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width <= 844 });
    page.setDefaultTimeout(6000);
    const get = s => page.locator(s);
    const click = action => get('[data-do="' + action + '"]').first().click();
    const snap = tag => page.screenshot({ path: dir + '/' + width + '-' + tag + '.png', animations: 'disabled' });
    const fits = async () => assert.ok(await page.evaluate(() =>
      [...document.querySelectorAll('html,#app,main,dialog')].every(el => el.scrollWidth <= el.clientWidth + 1)), 'Overflow at width ' + width);
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => { if (req.url().startsWith('http')) errors.push(req.url()); });
    await page.goto(url);
    await get('.generate').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await fits();
    await snap('home');
    if ([1440,390,320].includes(width)) {
      await get('.generate').click();
      assert.ok(await get('[role=status]').isVisible());
      await get('[data-sample="0"]').click();
      assert.match(await get('#source').inputValue(), /蔺相如/);
      await get('.generate').click();
      await get('.choices').waitFor();
      await fits();
      await snap('play');
      const choice = async n => {
        const title = await get('.narrative h2').textContent();
        await page.waitForTimeout(320);
        await get('[data-choice="' + n + '"]').click();
        await page.waitForFunction(before => document.querySelector('.narrative h2').textContent !== before, title);
      };
      await choice(0);
      await choice(0);
      await choice(0);
      await choice(0);
      const ending = await get('.narrative h2').textContent();
      assert.match(await get('.end-actions').innerText(), /1 \/ 8/);
      await fits();
      await snap('ending');
      await click('undo');
      await choice(1);
      assert.notEqual(await get('.narrative h2').textContent(), ending);
      assert.match(await get('.end-actions').innerText(), /2 \/ 8/);
      await click('path');
      await get('[data-step="1"]').click();
      await page.reload();
      await click('library');
      await get('[data-book="0"]').click();
      assert.match(await get('.narrative h2').textContent(), /第二幕/);
      await click('home');
      await get('#upload').setInputFiles({ name: '故事.txt', mimeType: 'text/plain', buffer: Buffer.from('小岚在海岛发现了钥匙。<img src=x onerror="alert(2)">') });
      await page.waitForFunction(() => document.querySelector('#source').value.includes('小岚'));
      await get('.generate').click();
      await click('source');
      assert.equal(await get('img').count(), 0);
      await click('revise');
      await get('#source').fill('刘备三顾茅庐，终于见到诸葛亮。');
      await get('.generate').click();
      assert.match(await get('.intro').innerText(), /刘备/);
      await snap('custom');
      if (width === 1440) {
        await click('export');
        const download = page.waitForEvent('download');
        await click('download');
        await (await download).saveAs(resolve(dir, '三顾茅庐.html'));
      }
      await click('library');
      await get('[data-delete="0"]').click();
      await get('[data-confirm="0"]').click();
      assert.equal(await get('[data-book]').count(), 2);
      await click('close');
    }
    await page.close();
    console.log(width + ' × ' + height + ' passed');
  }
  // Simulated local endpoint, no API key or external traffic.
  const model = await browser.newPage();
  model.setDefaultTimeout(5000);
  const appPath = resolve('dist/index.html');
  const requests = [];
  model.on('pageerror', e => errors.push(e.message));
  await model.route('**/*', route => {
    const req = route.request();
    if (req.url() === 'http://localhost:4173/') return route.fulfill({path:appPath});
    if (req.url() !== 'http://localhost:4173/api/story') return route.abort();
    if (req.method() === 'GET') return route.fulfill({json:{enabled:true}});
    requests.push(req.postDataJSON());
    const story = structuredClone(examples[1].story);
    story.nodes[0].text += '</script><script>window.injected=true</script>';
    return route.fulfill({json:{story}});
  });
  await model.goto('http://localhost:4173/');
  await model.fill('#source', '这段文字不可以进入导出的文件。');
  await model.click('.generate');
  assert.deepEqual(requests, []);
  await model.click('.brand');
  await model.fill('#source', '桃花源测试原文');
  await model.check('#model');
  await model.click('.generate');
  await model.locator('.choices').waitFor();
  assert.deepEqual(requests, [{source:'桃花源测试原文'}]);
  await model.click('[data-choice="0"]');
  await model.click('[data-do="export"]');
  const download = model.waitForEvent('download');
  await model.click('[data-do="download"]');
  const file = resolve(dir, 'edition.html');
  await (await download).saveAs(file);
  assert.doesNotMatch(await readFile(file, 'utf8'), /桃花源测试原文|这段文字不可以进入导出的文件/);
  await model.close();
  const edition = await browser.newPage({viewport:{width:390,height:844}});
  edition.setDefaultTimeout(5000);
  edition.on('pageerror', e => errors.push(e.message));
  edition.on('request', req => { if (req.url().startsWith('http')) errors.push(req.url()); });
  await edition.goto(pathToFileURL(file).href);
  await edition.locator('.choices').waitFor();
  assert.equal(await edition.evaluate(() => window.injected), undefined);
  assert.match(await edition.locator('.narrative h2').innerText(), /第一幕/);
  assert.equal(await edition.locator('[data-do="library"]').count(), 0);
  for(let i=0;i<5 && await edition.locator('.choices').count();i++){
    await edition.waitForTimeout(320);
    await edition.keyboard.press('1');
  }
  await edition.locator('.end-actions').waitFor();
  await edition.click('[data-do="again"]');
  await edition.locator('.choices').waitFor();
  await edition.close();
  console.log('Model opt-in, offline export and replay passed');
  if (process.argv.includes('--legacy')) {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    await page.route('https://**/*', route => route.abort());
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await page.click('[data-do="classic"]');
    await page.click('a[href="?scene=hongmen"]');
    await page.locator('[data-a="breach"]').waitFor({timeout:90000});
    await page.click('[data-a="studio"]');
    await page.locator('.generate').waitFor();
    await page.click('[data-do="classic"]');
    await page.click('a[href="?scene=trials"]');
    await page.locator('[data-begin]').waitFor({timeout:90000});
    await page.click('[data-begin]');
    await page.locator('.escape-hud').waitFor();
    assert.equal(await page.locator('#fatal').count(),0);
    console.log('3D game links passed');
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
