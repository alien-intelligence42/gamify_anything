import { artworks, restore } from '../core/game.js';
import { setupChrome, button } from '../core/chrome.js';
import { icon, seal } from '../core/art.js';
import { createReader } from '../core/reader.js';
import license from '../ink/assets/OFL.txt';

// Each page embeds exactly one validated story. A new revision cannot pick
// up an old set of choice indices after the scene order has changed.
const { story, art, revision } = JSON.parse(document.getElementById('game').textContent);
const key = 'kaijuan:play:' + new URL('./', location.href).pathname;
let progress;
try { progress = JSON.parse(localStorage.getItem(key)); } catch { /* optional storage */ }
const game = restore(story, progress?.revision === revision ? progress : null);
const app = document.getElementById('app');
app.className = 'studio in-play';
app.innerHTML = `<header class="mast">
  <a href="../../" class="brand" aria-label="开卷，游戏大厅">${seal}开卷</a>
  <nav aria-label="主菜单">
    <a href="../../studio/">${icon('pen')}创作工坊</a>
    <i></i>${button('sound', '关闭音效', 'sound')}${button('help', '玩法说明', 'help')}
  </nav>
</header>
<main class="reader"></main>
<dialog aria-labelledby="dialog-title"></dialog>`;
const chrome = setupChrome(app);
app.querySelector('[data-do="help"]').onclick = () => {
  chrome.modal('玩法说明', `<div class="guide">
    <p>点选行动，或按数字 1 至 3 作出选择。使用「足迹」可以回到之前的场景，已解锁的结局会保留。</p>
    <p>进度只存于本机浏览器。刷新或再次打开本页即可续玩。本篇含虚构情节。</p>
    <details><summary>字体许可 · Ma Shan Zheng</summary><pre></pre></details></div>`);
  chrome.dialog.querySelector('pre').textContent = license;
};
createReader(app, chrome).open(game, {
  art: artworks.indexOf(art),
  links: `<a href="../../" data-hall>${icon('back')}游戏大厅</a><span></span>`,
  ending: '<a href="../../" class="secondary">换个故事</a>',
  persist({ path, found }) {
    try {
      localStorage.setItem(key, JSON.stringify({ revision, path, found }));
      return '已保存到本机';
    } catch { return '进度仅在本页有效'; }
  },
});
