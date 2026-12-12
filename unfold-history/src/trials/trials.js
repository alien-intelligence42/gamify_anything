import css from './trials.css';
import desktopCss from './desktop.css';
import mathData from './data/gsm8k.json';
import arcData from './data/arc.json';
import mathLicense from './data/licenses/GSM8K-LICENSE.txt';
import arcLicense from './data/licenses/ARC-AGI-LICENSE.txt';
import osNotices from './data/OSWORLD-SOURCES.md';
import { OS_LEVELS, mountDesktop } from './desktop.js';
import { createTrialChamber } from './chamber.js';
import { judgeNumber, judgeGrid, blankGrid, readProgress, recordAttempt, saveProgress } from './logic.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const PALETTE = ['#26313a', '#3191dd', '#df5c53', '#43aa79', '#e5c94e', '#96a1aa', '#c864a6', '#e49249', '#65cbd3', '#8c3f54'];
const COLORS = ['黑', '蓝', '红', '绿', '黄', '灰', '品红', '橙', '青', '栗红'];
const ICONS = {
  gsm8k: '<circle cx="24" cy="24" r="17"/><path d="M16 20h16M16 28h16M24 12v24"/>',
  osworld: '<rect x="7" y="10" width="34" height="25" rx="3"/><path d="M18 41h12M24 35v6M13 17h8M13 23h20"/>',
  arc: '<path d="m24 5 17 10v18L24 43 7 33V15Z M7 15l17 10 17-10M24 25v18"/>',
};
const FAMILIES = [
  { id: 'gsm8k', label: 'GSM8K', name: '数量之锁', description: '读懂数字背后的关系，让机械环回到正确刻度。', action: '解开数量之锁', skill: '多步数学推理', levels: mathData.levels },
  { id: 'osworld', label: 'OSWorld', name: '操作之台', description: '接管一张桌面。完成真实任务，恢复通往出口的权限。', action: '接管操作之台', skill: '桌面操作 · 游戏内改编', levels: OS_LEVELS },
  { id: 'arc', label: 'ARC-AGI', name: '规律之门', description: '观察已完成的装置，在新的输入中重现同一条规律。', action: '破解规律之门', skill: '抽象规律推理', levels: arcData.levels },
];

const icon = family => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${ICONS[family]}</svg>`;
const gridHTML = (grid, editable = false) => `<div class="arc-grid ${editable ? 'arc-output' : ''}" style="--cols:${grid[0].length}" role="group" aria-label="${editable ? '待完成的输出' : '题目网格'}">${grid.flatMap((row, r) => row.map((color, c) => editable
  ? `<button type="button" class="arc-cell" data-cell="${r},${c}" style="--tile:${PALETTE[color]}" aria-label="第${r + 1}行第${c + 1}列，${COLORS[color]}色">${color}</button>`
  : `<span class="arc-cell" style="--tile:${PALETTE[color]}" aria-label="${COLORS[color]}色">${color}</span>`)).join('')}</div>`;

export class Trials {
  constructor({ root, onExit, quality = 'high', muted = false }) {
    this.onExit = onExit;
    this.muted = muted;
    this.ids = FAMILIES.flatMap(f => f.levels.map(l => l.id));
    let storage;
    try { storage = localStorage; } catch { storage = null; }
    this.storage = storage;
    this.progress = readProgress(storage, this.ids);
    this.host = document.createElement('section');
    this.host.className = 'trials';
    this.host.setAttribute('aria-label', '智境 · AI 试炼室');
    this.host.innerHTML = `<canvas class="trial-world" aria-hidden="true"></canvas><div class="trial-shade"></div><div class="trial-content"></div><div class="trial-world-label" hidden></div>`;
    this.style = document.createElement('style'); this.style.textContent = css + '\n' + desktopCss;
    document.head.append(this.style); root.append(this.host);
    this.content = this.host.querySelector('.trial-content');
    try { this.chamber = createTrialChamber(this.host.querySelector('canvas'), { quality }); }
    catch (error) { console.warn('Trial chamber preview unavailable:', error.message); this.host.classList.add('trial-world-fallback'); }
    const worldTarget = event => !this.family && this.content.querySelector('.trial-lobby')
      && (event.target === this.content || event.target.classList.contains('trial-lobby'))
      ? this.chamber?.pick(event.clientX, event.clientY) : null;
    this.content.addEventListener('click', event => {
      const id = worldTarget(event); if (!id) return;
      const family = FAMILIES.find(f => f.id === id);
      const unfinished = family.levels.findIndex(l => !this.progress.solved.includes(l.id));
      this.open(id, unfinished < 0 ? 0 : unfinished);
    });
    this.content.addEventListener('pointermove', event => {
      const id = worldTarget(event), label = this.host.querySelector('.trial-world-label');
      this.content.style.cursor = id ? 'pointer' : '';
      label.hidden = !id;
      if (!this.family) this.chamber?.setFocus(id);
      if (id) {
        label.textContent = `${FAMILIES.find(f => f.id === id).name} · 点击进入`;
        label.style.left = `${Math.min(event.clientX + 14, innerWidth - 205)}px`;
        label.style.top = `${Math.max(8, event.clientY - 42)}px`;
      }
    });
    this.onResize = () => this.chamber?.resize();
    this.onKey = e => {
      if (e.key !== 'Escape') return;
      const desktopState = this.desktop?.getState();
      if (desktopState && (desktopState.rename || desktopState.browser.engineDialog || desktopState.browser.menu)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (this.family) this.hub(); else this.exit();
    };
    addEventListener('resize', this.onResize);
    addEventListener('keydown', this.onKey, true);
    this.updateChamber(); this.hub();
  }

  render(dt) { this.chamber?.render(dt); }
  count(family) { return family.levels.filter(l => this.progress.solved.includes(l.id)).length; }
  updateChamber() { this.chamber?.setProgress(Object.fromEntries(FAMILIES.map(f => [f.id, this.count(f) / f.levels.length]))); }
  header() {
    return `<header class="trial-header"><button class="trial-brand" data-hub aria-label="返回试炼室"><span class="trial-brand-mark">智</span><span>智境 <small>THE REASONING CHAMBER</small></span></button><div class="trial-header-right"><span class="trial-total">已点亮 <b>${this.progress.solved.length}</b> / ${this.ids.length}</span><button class="trial-icon-button" data-exit aria-label="退出试炼室">退出</button></div></header>`;
  }
  bindHeader() {
    this.content.querySelector('[data-hub]').onclick = () => this.hub();
    this.content.querySelector('[data-exit]').onclick = () => this.exit();
  }
  cleanupLevel() {
    this.desktop?.destroy(); this.desktop = null; this.solvedCurrent = false;
    this.content.style.cursor = ''; this.host.querySelector('.trial-world-label').hidden = true;
  }

  hub() {
    this.cleanupLevel(); this.family = null;
    this.host.classList.remove('trial-in-level');
    this.chamber?.setFocus(null);
    const all = this.progress.solved.length === this.ids.length;
    this.content.innerHTML = `${this.header()}<main class="trial-lobby">
      <div class="trial-intro"><div class="trial-kicker">AI BENCHMARKS, NOW PLAYABLE</div><h1>将难题，<br>变成出路。</h1><p>三座装置，九道试炼。<br>用你的推理与操作，打开这间密室。</p><div class="trial-mission">${all ? '九道试炼已完成，出口已经开启。' : '点选房间里的装置，或从下方进入。解开一题，点亮一道刻印。'}</div>${all ? '<button class="trial-button primary" data-finish>走向出口</button>' : ''}</div>
      <div class="trial-families">${FAMILIES.map(f => `<button class="trial-family ${this.count(f) === f.levels.length ? 'cleared' : ''}" data-family="${f.id}"><div class="trial-family-top">${icon(f.id)}<span>${f.label}</span><b>${this.count(f)}/${f.levels.length}</b></div><h2>${f.name}</h2><p>${f.description}</p><div class="trial-family-bottom"><span>${f.skill}</span><span class="trial-family-action">${this.count(f) ? '继续探索' : '进入装置'}</span></div><div class="trial-seals" aria-hidden="true">${f.levels.map(l => `<i class="${this.progress.solved.includes(l.id) ? 'lit' : ''}"></i>`).join('')}</div></button>`).join('')}</div>
      <footer class="trial-lobby-note">公开题目化为游戏关卡 · 无需账号 · 进度保存在本机</footer>
    </main>`;
    this.bindHeader();
    this.content.querySelectorAll('[data-family]').forEach(b => b.onclick = () => {
      const f = FAMILIES.find(f => f.id === b.dataset.family);
      const index = f.levels.findIndex(l => !this.progress.solved.includes(l.id));
      this.open(f.id, index < 0 ? 0 : index);
    });
    this.content.querySelector('[data-finish]')?.addEventListener('click', () => this.finish());
  }

  open(familyId, index) {
    this.cleanupLevel();
    this.family = FAMILIES.find(f => f.id === familyId);
    this.index = index; this.level = this.family.levels[index]; this.started = performance.now();
    this.chamber?.setFocus(familyId); this.host.classList.add('trial-in-level');
    const f = this.family, l = this.level;
    const title = l.titleZh || l.title;
    this.content.innerHTML = `${this.header()}<main class="trial-play">
      <aside class="trial-brief"><button class="trial-text-button" data-back>返回试炼室</button><div class="trial-kicker">${f.label} · ${index + 1} / ${f.levels.length}</div><div class="trial-brief-icon">${icon(f.id)}</div><h1>${f.name}</h1><p>${f.description}</p><nav class="trial-levels" aria-label="${f.name}关卡">${f.levels.map((level, i) => `<button data-level="${i}" class="${i === index ? 'active' : ''}" aria-current="${i === index ? 'step' : 'false'}"><span>${this.progress.solved.includes(level.id) ? '✓' : String(i + 1).padStart(2, '0')}</span>${esc(level.titleZh || level.title)}</button>`).join('')}</nav><div class="trial-brief-foot">${f.id === 'osworld' ? '来自 OSWorld 的桌面任务，在游戏内桌面中完成。' : '保留公开原题与答案规则。中文为游戏内译文。'}</div></aside>
      <section class="trial-workspace" aria-label="${esc(title)}"><div class="trial-task-heading"><div><span class="trial-kicker">当前关卡</span><h2 tabindex="-1">${esc(title)}</h2></div><span class="trial-task-badge">${this.progress.solved.includes(l.id) ? '已点亮 · 可重玩' : '等待解锁'}</span></div><div class="trial-task-body"></div><div class="trial-verdict"><p class="trial-feedback" role="status" aria-live="polite">${f.id === 'arc' ? '观察示例。选择颜色，再点按输出装置。' : f.id === 'gsm8k' ? '准备好后，输入你的计算结果。' : '操作桌面完成目标，再检查装置。'}</p><div class="trial-task-actions"><button class="trial-button subtle" data-reset>重置本题</button><button class="trial-button primary" data-check>检查装置</button><button class="trial-button primary" data-next hidden>继续</button></div></div><div class="trial-provenance"></div></section>
    </main>`;
    this.bindHeader();
    this.content.querySelector('[data-back]').onclick = () => this.hub();
    this.content.querySelectorAll('[data-level]').forEach(b => b.onclick = () => this.open(f.id, Number(b.dataset.level)));
    this.content.querySelector('[data-reset]').onclick = () => this.open(f.id, index);
    this.content.querySelector('[data-check]').onclick = () => this.check();
    this.content.querySelector('[data-next]').onclick = () => {
      if (this.progress.solved.length === this.ids.length) this.finish();
      else if (index + 1 < f.levels.length) this.open(f.id, index + 1);
      else this.hub();
    };
    const body = this.content.querySelector('.trial-task-body');
    if (f.id === 'gsm8k') this.math(body);
    if (f.id === 'arc') this.arc(body);
    if (f.id === 'osworld') {
      body.innerHTML = `<p class="trial-question">${esc(l.prompt)}</p><div class="trial-desktop-host"></div>`;
      this.desktop = mountDesktop(body.querySelector('.trial-desktop-host'), l, { onChange: () => this.clearVerdict() });
    }
    this.source();
    this.content.querySelector('.trial-task-heading h2').focus({ preventScroll: true });
    this.content.scrollTop = 0;
  }

  source() {
    const f = this.family, l = this.level;
    const original = f.id === 'gsm8k' ? l.question : f.id === 'osworld' ? l.originalInstruction : '观察训练示例的输入与输出，为测试输入构造完整输出网格。尺寸与每一格颜色均须正确。';
    const adaptation = f.id === 'osworld' ? l.adaptation : '公开训练题的游戏练习，不是 AI 排行榜评测。';
    const license = f.id === 'gsm8k' ? mathLicense : f.id === 'arc' ? arcLicense : osNotices;
    const attribution = f.id === 'gsm8k' ? mathData.source.attribution : f.id === 'arc' ? arcData.source.attribution : 'Copyright 2024 XLANG NLP Lab. OSWorld 任务已改编为模拟桌面。';
    this.content.querySelector('.trial-provenance').innerHTML = `<details><summary>原题与来源</summary><p>${esc(original)}</p><p>${esc(typeof adaptation === 'string' ? adaptation : '本关使用游戏内模拟桌面；不操作你的真实电脑。')}</p><a href="${esc(l.source.url)}" target="_blank" rel="noopener noreferrer">${f.label} · ${esc(l.sourceId || l.source.id || l.id)}</a><p>${esc(attribution)}</p><details class="trial-license"><summary>数据许可与改编说明</summary><pre>${esc(license)}</pre></details></details>`;
  }

  math(body) {
    const l = this.level;
    body.innerHTML = `<div class="math-document"><div class="math-document-label"><span>${esc(l.titleZh)} · 留存记录</span><span>GSM8K / ${esc(l.sourceId)}</span></div><p class="trial-question">${esc(l.questionZh)}</p></div><div class="math-mechanism" aria-hidden="true"><div class="math-ring"></div><span>?</span></div><form class="math-answer-form"><label for="trial-number">输入最后的数值${l.unitZh ? `（${esc(l.unitZh)}）` : ''}</label><div class="math-input-wrap"><input id="trial-number" name="answer" type="text" inputmode="decimal" autocomplete="off" maxlength="100" placeholder="你的答案" aria-describedby="math-answer-note"><span>${esc(l.unitZh || '')}</span></div><p id="math-answer-note">可先在下方整理计算，再提交结果。</p><label class="trial-scratch-label" for="trial-scratch">草稿纸</label><textarea id="trial-scratch" rows="3" placeholder="在这里记录你的思路…"></textarea><button type="submit" hidden>提交答案</button></form><div class="math-solution" hidden></div>`;
    body.querySelector('form').onsubmit = e => { e.preventDefault(); this.check(); };
    body.querySelector('[name=answer]').oninput = () => this.clearVerdict();
  }

  arc(body) {
    const l = this.level;
    this.ink = 1; this.grid = blankGrid(l.test[0].input.length, l.test[0].input[0].length);
    body.innerHTML = `<p class="trial-question">${esc(l.instructionsZh || '对照已经完成的装置，找到共同规律。将同样的规律应用到新的输入。')}</p><h3 class="trial-subheading">已完成的示例</h3><div class="arc-examples">${l.train.map((pair, i) => `<div class="arc-example"><span class="arc-example-label">示例 ${i + 1}</span><div><figure><figcaption>输入</figcaption>${gridHTML(pair.input)}</figure><span class="arc-becomes" aria-label="变换为">→</span><figure><figcaption>输出</figcaption>${gridHTML(pair.output)}</figure></div></div>`).join('')}</div>
      <div class="arc-editing"><div class="arc-test-input"><h3 class="trial-subheading">新的输入</h3>${gridHTML(l.test[0].input)}</div><div class="arc-build"><h3 class="trial-subheading">你的输出</h3><div class="arc-dimensions"><label>行 <input type="number" min="1" max="12" value="${this.grid.length}" data-rows aria-label="输出行数"></label><label>列 <input type="number" min="1" max="12" value="${this.grid[0].length}" data-cols aria-label="输出列数"></label><button class="trial-text-button" data-resize>设置尺寸</button></div><div class="arc-edit-grid">${gridHTML(this.grid, true)}</div></div></div>
      <div class="arc-palette" role="group" aria-label="颜色选择">${PALETTE.map((color, i) => `<button type="button" data-color="${i}" style="--tile:${color}" aria-label="${COLORS[i]}色 ${i}" aria-pressed="${i === this.ink}" class="${i === this.ink ? 'selected' : ''}"><i></i><span>${i}</span></button>`).join('')}</div><p class="arc-help">选择颜色后点按格子；黑色 0 可擦除。每个格子也可用 Tab、Enter 操作。</p>`;
    body.querySelectorAll('[data-color]').forEach(b => b.onclick = () => {
      this.ink = Number(b.dataset.color);
      body.querySelectorAll('[data-color]').forEach(btn => { btn.classList.toggle('selected', btn === b); btn.setAttribute('aria-pressed', String(btn === b)); });
    });
    body.querySelector('[data-resize]').onclick = () => {
      const r = Number(body.querySelector('[data-rows]').value), c = Number(body.querySelector('[data-cols]').value);
      try { this.grid = blankGrid(r, c); } catch { this.feedback('尺寸需要是 1 到 12 的整数。', 'error'); return; }
      this.clearVerdict(); body.querySelector('.arc-edit-grid').innerHTML = gridHTML(this.grid, true); this.bindCells(body);
    };
    this.bindCells(body);
  }

  bindCells(body) {
    body.querySelectorAll('[data-cell]').forEach(button => button.onclick = () => {
      const [r, c] = button.dataset.cell.split(',').map(Number);
      this.grid[r][c] = this.ink;
      button.style.setProperty('--tile', PALETTE[this.ink]); button.textContent = this.ink;
      button.setAttribute('aria-label', `第${r + 1}行第${c + 1}列，${COLORS[this.ink]}色`);
      this.clearVerdict();
    });
  }

  feedback(text, status = '') {
    const el = this.content.querySelector('.trial-feedback'); if (!el) return;
    el.textContent = text; el.dataset.status = status;
  }
  clearVerdict() {
    if (!this.solvedCurrent) this.feedback('装置已更新，准备好后再次检查。');
    else {
      this.solvedCurrent = false;
      this.content.querySelector('[data-check]').hidden = false;
      this.content.querySelector('[data-next]').hidden = true;
      this.content.querySelector('.trial-workspace').classList.remove('is-solved');
      this.feedback('已修改当前答案，可以重新检查。');
    }
  }
  check() {
    if (this.solvedCurrent || !this.family) return;
    const f = this.family, l = this.level;
    let correct = false, message = '';
    if (f.id === 'gsm8k') correct = judgeNumber(this.content.querySelector('[name=answer]').value, l.answer);
    if (f.id === 'arc') correct = judgeGrid(this.grid, l.test[0].output);
    if (f.id === 'osworld') { const result = this.desktop.check(); correct = result.correct; message = result.message; }
    this.progress = recordAttempt(this.progress, l.id, correct);
    const stored = saveProgress(this.storage, this.progress);
    if (!correct) {
      this.feedback(message || (f.id === 'gsm8k' ? '锁环还没有对齐。再检查一遍数量关系与最后的计算。' : '门上的规律还未吻合。再比较示例中的尺寸与颜色变化。'), 'error');
      this.sound(false); return;
    }
    this.solvedCurrent = true;
    this.updateChamber(); this.chamber?.celebrate(); this.sound(true);
    this.content.querySelector('.trial-total b').textContent = this.progress.solved.length;
    this.content.querySelector('.trial-task-badge').textContent = '刻印已点亮';
    this.content.querySelector('.trial-workspace').classList.add('is-solved');
    this.content.querySelector(`[data-level="${this.index}"] span`).textContent = '✓';
    this.feedback(`装置响应了。第 ${this.progress.solved.length} 道刻印已点亮。${stored ? '' : ' 本浏览器无法保存进度，本次仍可继续游玩。'}`, 'success');
    this.content.querySelector('[data-check]').hidden = true;
    const next = this.content.querySelector('[data-next]'); next.hidden = false;
    next.textContent = this.progress.solved.length === this.ids.length ? '开启出口' : this.index + 1 < f.levels.length ? '下一道试炼' : '返回密室';
    if (f.id === 'gsm8k') {
      const solution = this.content.querySelector('.math-solution');
      solution.hidden = false; solution.innerHTML = `<h3>锁环为何打开</h3><p>${esc(l.solutionZh || l.solution)}</p>`;
      this.content.querySelector('.math-mechanism span').textContent = l.answer;
    }
  }

  finish() {
    this.cleanupLevel(); this.family = null; this.host.classList.remove('trial-in-level'); this.chamber?.setFocus(null);
    this.content.innerHTML = `${this.header()}<main class="trial-victory"><div class="trial-kicker">ALL SYSTEMS ALIGNED</div><h1>门开了。</h1><p>九道刻印，三种思考。<br>这一次，答案掌握在你手里。</p><div class="trial-victory-seals">${FAMILIES.map(f => `<div>${icon(f.id)}<b>${f.label}</b><span>${this.count(f)} / ${f.levels.length}</span></div>`).join('')}</div><div class="trial-victory-actions"><button class="trial-button primary" data-revisit>重访装置</button><button class="trial-button" data-leave>回到鸿门</button></div><p class="trial-victory-note">这是你在公开题目改编关卡中的通关记录。</p></main>`;
    this.bindHeader();
    this.content.querySelector('[data-revisit]').onclick = () => this.hub();
    this.content.querySelector('[data-leave]').onclick = () => this.exit();
  }

  sound(success) {
    if (this.muted) return;
    try {
      this.audio ??= new (window.AudioContext || window.webkitAudioContext)();
      this.audio.resume().catch(() => {});
      for (const [index, hz] of (success ? [330, 440, 660] : [130]).entries()) {
        const oscillator = this.audio.createOscillator(), gain = this.audio.createGain(), time = this.audio.currentTime + index * .08;
        oscillator.type = 'sine'; oscillator.frequency.value = hz; gain.gain.setValueAtTime(0, time);
        gain.gain.linearRampToValueAtTime(.05, time + .015); gain.gain.exponentialRampToValueAtTime(.001, time + .5);
        oscillator.connect(gain); gain.connect(this.audio.destination); oscillator.start(time); oscillator.stop(time + .51);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      }
    } catch { /* Gameplay works with audio unavailable. */ }
  }
  exit() { this.onExit(); }
  dispose() {
    this.cleanupLevel(); removeEventListener('resize', this.onResize); removeEventListener('keydown', this.onKey, true);
    this.chamber?.dispose(); this.audio?.close().catch(() => {}); this.host.remove(); this.style.remove();
  }
}
