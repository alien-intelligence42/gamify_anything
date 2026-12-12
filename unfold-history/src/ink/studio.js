import { downloadEdition, downloadPack } from './download.js';
import css from '../core/theme.css';
import { setupChrome, button, escape, chapterLabel } from '../core/chrome.js';
import { createReader, count } from '../core/reader.js';
import { artworks, storyPack } from '../core/game.js';
import mountains from './assets/mountains.webp';
import scenes from './assets/scenes.webp';
import brush from './assets/brush.woff2';
import license from './assets/OFL.txt';
import { icon, seal } from '../core/art.js';
import { examples } from './examples.js';
import { scenery } from '../core/scenery/index.js';
import { adapt } from './adapt.js';
import { MAX_SOURCE, follow, validateStory } from '../core/story.js';
import { books, save, openBook } from './library.js';

const edition = document.getElementById('edition');
const hosted = !edition && document.documentElement.hasAttribute('data-pages');
const style = document.createElement('style');
style.textContent = `@font-face{font-family:Brush;src:url("${brush}") format("woff2");font-display:swap}
  :root{--landscape:url("${mountains}");--scenes:url("${scenes}")}` + css;
document.head.append(style);
const app = document.getElementById('app');
app.className = 'studio';
const $ = selector => app.querySelector(selector);
const tags = ['历史典故', '古典文学', '悬疑故事'];
const modes = { local: '本地改编', sample: '精选剧本', model: '模型改编', edition: '独立游戏' };
const modeOf = book => modes[book.mode] || modes.local;
const art = book => {
  const sample = examples.find(e => e.source === book.source);
  if (sample) return artworks.indexOf(sample.art);
  const text = book.story.title + book.source;
  if (/雾海来信|灯塔|大海|海岛|海上|太空|空间站|侦探|风暴|海岸|星球|飞船|星际/.test(text)) return 2;
  return /桃花源记|村|森|桃|山|田|花|诗|树|溪|春|草堂|隆中|三顾|竹|溪|湖/.test(text) ? 1 : 0;
};
let book, modelReady = false;
app.innerHTML = `<header class="mast">
  <button class="brand" data-do="home" aria-label="开卷，返回创作页">${seal}开卷</button>
  <nav aria-label="主菜单">
    <button data-do="library">${icon('shelf')}我的书架</button>
    ${hosted ? `<a href="../">${icon('scroll')}游戏大厅</a>` : `<button data-do="classic">${icon('scroll')}经典游戏</button>`}
    <i></i>${button('sound', '关闭音效', 'sound')}${button('help', '玩法说明', 'help')}
  </nav>
</header>
<main class="workshop">
  <div class="writing">
    <h1>落笔成境<span class="stamp">入戏</span></h1>
    <p class="subtitle">把一段文字，化作一场由你抉择的冒险。</p>
    <form class="composer">
      <label class="sr" for="source">故事原文</label>
      <textarea id="source" maxlength="${MAX_SOURCE}" spellcheck="false" placeholder="输入或粘贴一段故事、历史典故……"></textarea>
      <div class="toolbar">
        <input type="file" hidden accept=".txt,.md,text/plain,text/markdown" id="upload">
        <button type="button" data-do="file">${icon('file')}导入文本</button>
        <span class="counter">0 / 10000</span>
        <button class="primary generate" type="submit">生成游戏${icon('arrow')}</button>
      </div>
    </form>
    <label class="use-model" hidden><input id="model" type="checkbox">使用模型改编（会将原文发送至已配置的模型服务）</label>
    <div class="sampler">
      <h2><i></i>试试这些故事</h2>
      <div class="samples">${examples.map(({ story, art }, i) => `
        <button class="sample art-${artworks.indexOf(art)}" data-sample="${i}" title="填入《${escape(story.title)}》原文">
          <span class="picture"></span><span class="sample-name"><small>${tags[i]}</small>${escape(story.title)}</span>
        </button>`).join('')}
      </div>
    </div>
  </div>
</main>
<main class="reader" hidden></main>
<dialog aria-labelledby="dialog-title"></dialog>
<div role="status" class="notice" hidden></div>`;
const editor = $('#source'), form = $('form');
const chrome = setupChrome(app);
const { dialog, modal, playTone } = chrome;
const reader = createReader(app, chrome);

if (!hosted && !edition && location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname)) {
  fetch('/api/story').then(r => r.ok && r.json()).then(data => {
    modelReady = data?.enabled === true;
    $('.use-model').hidden = !modelReady;
  }).catch(() => {});
}

let timer;
function notice(message) {
  clearTimeout(timer);
  const el = $('.notice');
  el.textContent = message;
  el.hidden = false;
  timer = setTimeout(() => { el.hidden = true; }, 3400);
}
function updateCount() {
  $('.notice').hidden = true;
  $('.counter').textContent = editor.value.length + ' / ' + MAX_SOURCE;
  app.querySelectorAll('[data-sample]').forEach((el, i) =>
    el.setAttribute('aria-pressed', editor.value === examples[i].source ? 'true' : 'false'));
}
function fill(text) {
  editor.value = text;
  updateCount();
  editor.scrollTop = 0;
}
editor.addEventListener('input', updateCount);
editor.addEventListener('paste', e => {
  const data = e.clipboardData?.getData('text/plain');
  if (data && data.length + editor.value.length - (editor.selectionEnd - editor.selectionStart) > MAX_SOURCE) {
    e.preventDefault();
    notice('原文超过 10000 字，请分段粘贴。');
  }
});
$('#upload').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 4 * MAX_SOURCE + 3) return notice('文件过大，请导入 10000 字以内的文本。');
    const text = (await file.text()).replace(/\r\n?/g, '\n');
    if (text.length > MAX_SOURCE) return notice('原文超过 10000 字，请分段导入。');
    if (!text.trim() || /[\u0000\ufffd]/.test(text)) return notice('请导入非空的 UTF-8 纯文本文件。');
    fill(text);
  } catch { notice('未能读取文件，请直接粘贴原文。'); }
});

function home() {
  book = null;
  reader.close();
  $('.workshop').hidden = false;
  app.scrollTop = 0;
  document.title = '开卷 · 文字游戏工坊';
}

function showGame() {
  $('.notice').hidden = true;
  $('.workshop').hidden = true;
  reader.open(book, {
    art: art(book),
    image: place => scenery[place],
    links: edition ? '<span>独立游戏</span>' : `
      <button data-do="home">${icon('back')}返回创作</button>
      <span>${escape(modeOf(book))}</span>
      <button data-do="source">${icon('book')}原文</button>
      <button data-do="export">${icon('download')}导出</button>`,
    ending: edition ? '' : '<button class="secondary" data-do="edit">改写原文</button>',
    persist: b => edition ? '结局记录在关闭后清除' : save(b) ? '已存入我的书架' : '无法保存到本机，进度仅在本页有效',
  });
}

function library() {
  modal('我的书架', books.length ? `<p class="hint">进度保存在当前浏览器，点选故事继续游玩。</p>
    <div class="book-list">${books.map((b, i) => {
      const { node } = follow(b.story, b.path);
      return `<div class="book-row">
        <button data-book="${i}" class="book-item art-${art(b)}"><span class="thumb"><span class="picture"></span></span>
        <span>${escape(b.story.title)}<small>${escape(b.story.role)} · ${node.choices.length ? chapterLabel(b.path.length) : '结局'} · ${b.found.length}/${count(b)} 已解锁</small></span></button>
        <button data-delete="${i}" aria-label="删除《${escape(b.story.title)}》">${icon('delete')}</button></div>`;
    }).join('')}</div>` :
    `<div class="empty">${icon('book')}<p>书架上还没有故事。</p><button class="primary" data-do="home">去创作</button></div>`);
}

async function fromModel(source) {
  const controller = new AbortController();
  modal('正在改编', '<p class="hint">正在根据原文编排人物和分支，最多需等待约 90 秒。</p><button data-do="close" class="secondary">取消生成</button>');
  const abort = () => controller.abort();
  dialog.addEventListener('close', abort, { once: true });
  const timeout = setTimeout(abort, 95000);
  try {
    const response = await fetch('/api/story', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source }), signal: controller.signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '生成失败');
    return validateStory(result.story);
  } catch (e) {
    if (!dialog.open) return null;
    throw new Error(controller.signal.aborted ? '生成超时，请重试或使用本地改编。' : e.message);
  } finally {
    clearTimeout(timeout);
    dialog.removeEventListener('close', abort);
    if (dialog.open) dialog.close();
  }
}
form.addEventListener('submit', async e => {
  e.preventDefault();
  const source = editor.value.trim();
  if (!source) { notice('先写下一段文字，或选一个故事试试。'); editor.focus(); return; }
  const generate = $('.generate');
  if (generate.disabled) return;
  generate.disabled = true;
  try {
    const remote = modelReady && $('#model').checked;
    const story = remote ? await fromModel(source) : adapt(source);
    if (!story) return;
    const mode = remote ? 'model' : examples.some(e => e.story === story) ? 'sample' : 'local';
    book = openBook(source, story, mode);
    if (book.path.length) {
      modal('书架上已有这段故事', `<p class="hint">《${escape(book.story.title)}》 · 已解锁 ${book.found.length} 个结局</p>
        <div class="resume"><button class="primary" data-do="resume">继续上次进度</button><button class="secondary" data-do="again">从头开始</button></div>`);
    } else showGame();
  } catch (e) { notice(e.message || '改编失败，请重试。'); }
  finally { generate.disabled = false; }
});

app.addEventListener('click', e => {
  const el = e.target.closest('button');
  if (!el) return;
  const { do: action, sample, book: index, delete: drop, confirm } = el.dataset;
  if (sample !== undefined) {
    fill(examples[sample].source);
    playTone();
    form.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (drop !== undefined) {
    modal('删除故事', `<p class="hint">将从本机删除《${escape(books[drop].story.title)}》的原文、进度和结局记录。</p>
      <div class="resume"><button class="secondary" data-do="library">取消</button><button class="primary" data-confirm="${drop}">确认删除</button></div>`);
    return;
  }
  if (confirm !== undefined) {
    const removed = books[confirm];
    if (book === removed) home();
    if (editor.value.trim() === removed.source) fill('');
    if (!save(removed, true)) { dialog.close(); notice('本机存储不可用，未能更新书架。'); return; }
    return library();
  }
  if (index !== undefined) {
    dialog.close();
    book = books[index];
    fill(book.source);
    return showGame();
  }
  switch (action) {
    case 'export':
      modal('导出游戏', `<p class="hint">将《${escape(book.story.title)}》保存为可离线游玩的 HTML，或导出 game.json 加入游戏大厅。两种格式都从第一幕开始。</p>
        <p class="hint">文件包含所有分支和结局，可能引用原文片段。不会附上原文文件、书架或你的进度。</p>
        <p class="hint">发布时，将 JSON 文件放在 games/你的游戏名/game.json。</p>
        <div class="resume"><button class="primary" data-do="download">${icon('download')}离线 HTML</button>
          <button class="secondary" data-do="pack">JSON 游戏包</button></div>`);
      break;
    case 'pack': downloadPack(storyPack(book.story, artworks[art(book)])); dialog.close(); break;
    case 'download': downloadEdition(book.story); dialog.close(); break;
    case 'home': dialog.close(); home(); break;
    case 'edit':
    case 'revise': dialog.close(); fill(book.source); home(); editor.focus(); break;
    case 'file': $('#upload').click(); break;
    case 'library': library(); break;
    case 'classic':
      modal('经典游戏', `<p class="hint">两部独立制作的三维游戏，需浏览器支持 WebGL 2。</p>
        <a class="classic art-0" href="?scene=hongmen"><span class="picture"></span><b>鸿门宴</b><span>闯帐短篇 · 四幕完整故事</span></a>
        <a class="classic art-2" href="?scene=trials"><span class="picture"></span><b>退潮之前</b><span>第一人称 · 海上站逃生</span></a>`);
      break;
    case 'help':
      if (edition) {
        modal('玩法说明', `<div class="guide"><p>点地面或按 A、D 移动，点人物与物件可走近。点击行动或按 E 确认。带加号的道具可以拾取。用「足迹」回到之前的抉择，尝试不同结局。本篇包含虚构情节。</p>
          <details><summary>字体许可 · Ma Shan Zheng</summary><pre>${escape(license)}</pre></details></div>`);
        break;
      }
      modal('玩法说明', `<div class="guide"><h3>写下故事</h3>
        <p>粘贴文字、导入 UTF-8 的 TXT 或 Markdown 文件，或用下方示例填入原文。可以单独写一行标题，接着写一行「角色：姓名」指定主角。</p>
        <h3>亲历抉择</h3><p>点地面或按 A、D 移动。点人物与物件或按数字 1 至 3 走近目标，点击行动或按 E 确认。拾取带加号的道具能开启新行动。打开「足迹」可以回到之前的选择。每局会自动存入本机书架，也可用「导出」保存独立的网页游戏。</p>
        <h3>关于改编</h3><p>本地模式按人物、场景和原文片段套用分支剧本，三个示例配有专门编写的剧情。故事包含虚构推演。原文只保存在当前浏览器。配置模型后，也可以主动选择将原文发送给模型服务改编。</p>
        <details><summary>字体许可 · Ma Shan Zheng</summary><pre>${escape(license)}</pre></details></div>`);
      break;
    case 'source':
      modal('故事原文', `<p class="hint">${escape(modeOf(book))} · 游戏包含虚构情节</p><p class="original">${escape(book.source)}</p>
        <button class="secondary" data-do="revise">${icon('pen')}改写原文</button>`);
      break;
    case 'again': if (dialog.open) { book.path = []; delete book.itemAt; dialog.close(); showGame(); } break;
    case 'resume': dialog.close(); showGame(); break;
  }
});
document.addEventListener('keydown', e => {
  if (e.isComposing || dialog.open || e.repeat) return;
  if (e.target === editor && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); form.requestSubmit(); }
});

if (edition) {
  const story = validateStory(JSON.parse(edition.textContent));
  book = { source: '', story, mode: 'edition', path: [], found: [] };
  $('.mast nav').replaceChildren($('[data-do="sound"]'), $('[data-do="help"]'));
  $('.brand').outerHTML = `<span class="brand">${seal}开卷</span>`;
  showGame();
}
