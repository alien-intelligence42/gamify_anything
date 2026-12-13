import '../ui/fonts.js';
import css from './escape.css';
import desktopCss from './desktop.css';
import mathData from './data/gsm8k.json';
import arcData from './data/arc.json';
import mathLicense from './data/licenses/GSM8K-LICENSE.txt';
import arcLicense from './data/licenses/ARC-AGI-LICENSE.txt';
import osNotices from './data/OSWORLD-SOURCES.md';
import { OS_LEVELS, mountDesktop } from './desktop.js';
import { createEscapeState, transition } from './escape-state.js';
import { createEscapeWorld } from './escape-world.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SAVE = 'gamify-escape-v1';
const COLORS = ['黑', '蓝', '红', '绿', '黄', '灰', '品红', '橙', '青', '栗红'];
const OBJECTIVES = { power: '找到保险芯，恢复岸侧供电', ballast: '配平吊桥，接通撤离通道', signal: '穿过栈桥，修复信号阵列', terminal: '接管终端，恢复撤离权限', escape: '门已开启，走向海侧出口', won: '你离开了中继站' };
const LANDMARKS = {
  power: ['fuse', '保险芯'], install: ['socket', '配电箱'], ballast: ['ledger', '吊运记录'],
  signal: ['arc-4', '信号阵列'], terminal: ['terminal', '值班终端'], escape: ['exit', '撤离门'],
};
const CLUES = [
  { title: '吊运清单', lines: ['第一批：48 个配重块。', '第二批：第一批的一半。', '设定两批的总吊运量，然后拉下吊桥手柄。'], unit: '配重块' },
  { title: '备用电量记录', lines: ['额定消耗：每小时 12 单位。', '中断前已运转 50 分钟。', '设定需要补回的电量，然后拉下吊桥手柄。'], unit: '电量单位' },
  { title: '液压补给记录', lines: ['启动需要 100 单位，现有一半。', '主储罐补入 15 单位。副储罐补入主储罐的两倍。', '设定还缺的量，然后拉下吊桥手柄。'], unit: '液压单位' },
];
const TERMINAL_STORY = [
  '值班日志仍停在昨天。把桌面目录 todo_list_Jan_1 改为 todo_list_Jan_2，门禁会自动重新读取交接状态。',
  '值班终端的检索设置被重置。将浏览器的默认搜索引擎设为 Bing 并保存，完成恢复流程。',
  '把 photos 各级子目录中的所有 JPG 照片复制到 cpjpg。保留原件，不要混入 PNG；归档完整后门禁会解除。',
];

/** One continuous first-person journey. Benchmark records govern physical machines. */
export class Escape {
  constructor({ root, onExit, quality = 'high', muted = false }) {
    this.onExit = onExit; this.quality = quality; this.muted = muted;
    this.keys = new Set(); this.touchMove = new Set(); this.cleanups = [];
    this.finishedRuns = [];
    try { const saved = JSON.parse(localStorage.getItem(SAVE) || '{}'); this.finishedRuns = [...new Set((Array.isArray(saved.completed) ? saved.completed : []).filter(n => Number.isInteger(n) && n >= 0 && n < 3))]; } catch { /* No storage required to play. */ }
    this.run = [0, 1, 2].find(n => !this.finishedRuns.includes(n)) ?? 0;
    this.style = document.createElement('style'); this.style.textContent = css + '\n' + desktopCss;
    document.head.append(this.style);
    this.host = document.createElement('section'); this.host.className = 'escape'; this.host.setAttribute('aria-label', '退潮之前 · 海上中继站');
    this.host.innerHTML = `<canvas class="escape-world" tabindex="0" aria-label="海上中继站。WASD 移动，拖动视角，E 操作。"></canvas><div class="escape-vignette"></div><div class="escape-wave-wash"></div><div class="escape-hud" hidden>
      <div class="escape-top"><div><div class="escape-location">NORTH RELAY / 海上中继站</div><div class="escape-objective" role="status" aria-live="polite"></div></div><div class="escape-top-actions"><span class="escape-pocket"></span><button data-dossier>档案</button><button data-pause>暂停</button></div></div>
      <div class="escape-waypoint" hidden aria-hidden="true"><span></span></div>
      <div class="escape-crosshair"></div><button class="escape-interact" hidden><kbd>E</kbd><span></span></button>
      <div class="escape-hazard" hidden><span></span><strong></strong></div>
      <div class="escape-radio" hidden role="status" aria-live="polite"><small>值班频道 / 03</small><p></p></div>
      <div class="escape-bottom"><div class="escape-controls"></div><button class="escape-focus-back" data-unfocus hidden>离开设备 · Esc</button><button class="escape-focus-back" data-focus hidden>靠近查看 · F</button></div>
      <div class="escape-touch"><div class="escape-move-pad" aria-label="移动"><button data-move="up" aria-label="向前">⌃</button><button data-move="left" aria-label="向左">‹</button><button data-move="right" aria-label="向右">›</button><button data-move="down" aria-label="向后">⌄</button></div><div class="escape-touch-look">拖动画面转身</div><div class="escape-mobile-actions"><button data-reverse aria-label="反向转动">反转</button><button data-touch-use>操作</button></div></div>
    </div><div class="escape-overlay"></div><div class="escape-note" hidden></div><div class="escape-terminal" hidden></div>`;
    root.append(this.host);
    this.canvas = this.host.querySelector('canvas'); this.hud = this.host.querySelector('.escape-hud'); this.overlay = this.host.querySelector('.escape-overlay');
    this.marker = this.hud.querySelector('.escape-waypoint');
    this.touch = matchMedia('(pointer: coarse)').matches;
    try { this.world = createEscapeWorld(this.canvas, { quality, onInteract: id => this.interact(id) }); }
    catch (error) { this.overlay.innerHTML = `<div class="escape-canvas-error">场景未能启动。${esc(error.message)}<p><button data-leave>返回</button></p></div>`; this.overlay.querySelector('[data-leave]').onclick = () => this.onExit(); return; }
    this.installInput(); this.reset(this.run); this.intro();
    // Read-only inspection for browser QA: it cannot unlock or move the player.
    window.__escape = { snapshot: () => structuredClone(this.state), position: () => this.world.getPosition(), project: id => this.world.project?.(id), hazard: () => this.world.getHazard?.() };
  }

  listen(target, event, callback, options) { target.addEventListener(event, callback, options); this.cleanups.push(() => target.removeEventListener(event, callback, options)); }
  reset(run) {
    this.run = run; this.state = createEscapeState(run); this.elapsed = 0; this.ink = null; this.focused = false; this.noteOpen = false;
    this.stepAt = this.hitUntil = this.alarmUntil = this.radioUntil = 0; this.pointer = null; this.host.classList.remove('hit');
    this.world.setState(this.worldState()); this.updateHUD();
  }
  worldState() { return { ...this.state, clue: CLUES[this.run], arcTrain: arcData.levels[this.run].train, arcInput: arcData.levels[this.run].test[0].input, ink: this.ink, alarm: this.alarmUntil > this.elapsed ? 1 : 0, ending: this.state.won }; }
  intro() {
    this.world.setPreview(true);
    this.started = false; this.world.setActive(false); this.hud.hidden = true;
    this.overlay.innerHTML = `<div class="escape-start"><div class="escape-start-copy"><div class="escape-eyebrow">海上中继站 · 03:17</div><h1>退潮之前</h1><div class="escape-english">BEFORE THE SURGE</div><p>风暴切断了最后一条撤离通道。<br>海侧还有一艘船，桥却悬在黑水上。<br><strong>找到电源，把路接回来。</strong></p><button class="escape-primary" data-begin>进入值班室</button><div class="escape-start-meta"><span>第一人称 · 短篇逃生</span><button class="escape-link" data-about>值班档案</button><button class="escape-link" data-leave>返回</button></div></div></div>`;
    this.overlay.querySelector('[data-begin]').onclick = () => this.begin();
    this.overlay.querySelector('[data-about]').onclick = () => this.dossier();
    this.overlay.querySelector('[data-leave]').onclick = () => this.onExit();
  }
  begin() {
    this.world.setPreview(false);
    this.started = true; this.overlay.innerHTML = ''; this.hud.hidden = false; this.modal = null;
    this.world.setActive(true); this.canvas.focus({ preventScroll: true }); this.startAudio(); this.setAudioActive(true);
    this.radio('左前方工作台有备用保险芯。先让桥头的配电箱通电。', 8); this.updateHUD();
  }
  updateHUD() {
    this.host.dataset.phase = this.state.phase;
    const install = this.state.fuse === 'held';
    this.host.querySelector('.escape-objective').textContent = install ? '将保险芯装入配电箱' : OBJECTIVES[this.state.phase];
    this.landmark = LANDMARKS[install ? 'install' : this.state.phase];
    this.host.querySelector('[data-unfocus]').textContent = this.touch ? '离开设备' : '离开设备 · Esc';
    this.host.querySelector('[data-focus]').textContent = this.touch ? '靠近查看' : '靠近查看 · F';
    this.host.querySelector('.escape-pocket').textContent = this.state.fuse === 'held' ? '携带：保险芯' : '';
    this.host.querySelector('.escape-controls').innerHTML = this.focused ? '点击实物操作 · 滚轮反转<br><strong>Esc 离开设备</strong>' : 'WASD 移动 · 拖动视角<br><strong>E 操作 · F 查看设备 · Esc 暂停</strong>';
    this.host.querySelector('[data-unfocus]').hidden = !this.focused;
    this.host.classList.toggle('escape-focused', this.focused);
  }
  guide(target) {
    const node = this.marker;
    const [id, name] = this.landmark || [];
    const p = !this.focused && !this.noteOpen && id && target?.id !== id && this.world.project(id);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) { node.hidden = true; return; }
    // A projection behind the camera is mirrored. Point around the edge
    // instead of painting a false target over the room in front of us.
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const edge = p.behind || p.x < 50 || p.x > w - 50;
    const left = p.behind ? p.x > w / 2 : p.x < w / 2;
    const dir = edge ? (left ? 'left' : 'right') : p.y < 85 ? 'up' : p.y > h - 50 ? 'down' : '';
    const x = edge ? (left ? 62 : w - 62) : p.x;
    const y = edge ? h * 0.47 : Math.min(h - 60, Math.max(115, p.y - 52));
    if (node.dataset.dir !== dir) node.dataset.dir = dir;
    if (node.dataset.id !== id) { node.dataset.id = id; node.firstElementChild.textContent = name; }
    node.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translate(-50%,-50%)`;
    node.hidden = false;
  }
  installInput() {
    const moveCodes = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight']);
    this.listen(window, 'keydown', e => {
      if (e.key === 'Escape') {
        if (this.modal) { e.preventDefault(); e.stopImmediatePropagation(); this.closeModal(); return; }
        const ds = this.terminalOpen ? this.desktop?.getState() : null;
        if (ds && (ds.rename || ds.browser.engineDialog || ds.browser.menu)) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (this.terminalOpen) this.closeTerminal();
        else if (this.noteOpen) this.closeNote();
        else if (this.focused) this.unfocus();
        else if (this.started && !this.state.won) this.pause();
        return;
      }
      if (!this.started || this.modal || this.terminalOpen || this.state.won || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (moveCodes.has(e.code)) { e.preventDefault(); this.keys.add(e.code); }
      if (e.repeat) return;
      if (e.code === 'KeyE') { e.preventDefault(); this.use(); }
      if (e.code === 'KeyF') { e.preventDefault(); this.focusTarget(); }
      if (e.code === 'KeyQ') { e.preventDefault(); this.use(-1); }
    }, true);
    this.listen(window, 'keyup', e => this.keys.delete(e.code));
    this.listen(window, 'blur', () => { this.clearInput(); if (this.started && !this.modal && !this.terminalOpen && !this.state.won) this.pause(); });
    this.listen(document, 'visibilitychange', () => { if (document.hidden) this.clearInput(); });
    this.listen(window, 'resize', () => this.world.resize());
    this.listen(this.canvas, 'pointerdown', e => {
      if (!this.canAct()) return;
      this.pointer = { x: e.clientX, y: e.clientY };
      this.canvas.setPointerCapture(e.pointerId); this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    });
    this.listen(this.canvas, 'pointermove', e => {
      this.pointer = { x: e.clientX, y: e.clientY };
      if (this.drag?.id !== e.pointerId || !this.canAct()) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      this.drag.moved += Math.abs(dx) + Math.abs(dy); this.drag.x = e.clientX; this.drag.y = e.clientY;
      if (!this.focused) this.world.look(dx, dy);
    });
    this.listen(this.canvas, 'pointerup', e => {
      if (this.drag?.id !== e.pointerId) return;
      const click = this.drag.moved < 7; this.drag = null;
      if (click && this.canAct()) { const target = this.world.pick(e.clientX, e.clientY); if (target) this.interact(target.id, e.shiftKey ? -1 : 1); }
    });
    this.listen(this.canvas, 'pointercancel', () => { this.drag = null; });
    this.listen(this.canvas, 'wheel', e => {
      if (!this.canAct()) return;
      const t = this.world.pick(e.clientX, e.clientY);
      if (t && /^(wheel-|arc-\d)/.test(t.id)) { e.preventDefault(); this.interact(t.id, e.deltaY > 0 ? -1 : 1, true); }
    }, { passive: false });
    this.listen(this.canvas, 'contextmenu', e => e.preventDefault());
    this.host.querySelector('.escape-interact').onclick = () => this.use();
    this.host.querySelector('[data-pause]').onclick = () => this.pause();
    this.host.querySelector('[data-dossier]').onclick = () => this.dossier();
    this.host.querySelector('[data-unfocus]').onclick = () => this.unfocus();
    this.host.querySelector('[data-focus]').onclick = () => this.focusTarget();
    this.host.querySelector('[data-touch-use]').onclick = () => this.use();
    this.host.querySelector('[data-reverse]').onclick = () => this.use(-1);
    this.host.querySelectorAll('[data-move]').forEach(b => {
      this.listen(b, 'pointerdown', e => { e.preventDefault(); if (!this.canAct()) return; b.setPointerCapture(e.pointerId); this.touchMove.add(b.dataset.move); });
      for (const name of ['pointerup','pointercancel','lostpointercapture']) this.listen(b, name, () => this.touchMove.delete(b.dataset.move));
    });
  }
  canAct() { return this.started && !this.modal && !this.terminalOpen && !this.state.won; }
  clearInput() { this.keys.clear(); this.touchMove.clear(); this.drag = null; this.world?.setMove(0, 0); }
  target() { return (!this.drag && this.pointer && this.world.pick(this.pointer.x, this.pointer.y)) || this.world.getTarget(); }
  use(direction = 1) {
    if (!this.canAct()) return;
    const t = this.target();
    if (t) this.interact(t.id, direction, direction < 0);
  }
  focusTarget() {
    if (!this.canAct() || this.focused) return;
    const t = this.target();
    const family = this.targetFamily(t?.id);
    if (family && family !== 'terminal' && this.world.focus?.(family)) {
      this.focused = true; this.clearInput(); this.updateHUD();
      if (family === 'ballast') this.showNote();
      if (family === 'arc') this.radio('上方是以往成功的信号。对照这次输入，按下色键，再调整右侧的九块陶瓷片。', 7);
    }
  }
  targetFamily(id = '') { return /^(wheel|launch|ledger|ballast)/.test(id) ? 'ballast' : /^(arc|ink)/.test(id) ? 'arc' : id === 'terminal' ? 'terminal' : null; }
  unfocus() { this.world.unfocus?.(); this.focused = false; this.closeNote(); this.clearInput(); this.updateHUD(); this.canvas.focus({ preventScroll: true }); }
  interact(id, direction = 1, rotate = false) {
    if (id === 'wave-hit') {
      this.radio('浪头打回来了。机关还在，等警灯熄灭再过桥。', 5); this.sound('wave');
      this.hitUntil = this.elapsed + .65; return;
    }
    if (!this.canAct()) return;
    if (id === 'ledger') { this.showNote(); return; }
    if (id === 'terminal') { if (this.state.arcSolved) this.openTerminal(); else this.radio('终端还没有信号。先修复左侧的阵列。'); return; }
    if (id === 'exit') { if (this.state.door) this.radio('沿门后的通道走出去，船就在下面。'); else this.radio('门禁没有放行。需要先完成值班终端的恢复。'); return; }
    if (id.startsWith('ink-')) {
      const color = Number(id.slice(4)); if (!Number.isInteger(color) || color < 0 || color > 9 || this.state.phase !== 'signal') return;
      this.ink = color; this.world.setState(this.worldState()); this.sound('click'); return;
    }
    const action = id === 'fuse' ? { type: 'pickup' } : id === 'socket' ? { type: 'install' }
      : id === 'wheel-tens' ? { type: 'dial', index: 0, delta: direction } : id === 'wheel-ones' ? { type: 'dial', index: 1, delta: direction }
      : id === 'launch' ? { type: 'launch' } : id === 'arc-check' || id === 'transmit' ? { type: 'transmit' }
      : /^arc-\d+$/.test(id) ? this.ink === null || rotate ? { type: 'rotate', index: Number(id.slice(4)), direction } : { type: 'paint', index: Number(id.slice(4)), color: this.ink } : null;
    if (action) this.act(action);
  }
  act(action) {
    const result = transition(this.state, action); this.state = result.state;
    this.world.setState(this.worldState()); this.updateHUD();
    const event = typeof result.event === 'string' ? result.event : result.event?.type;
    if (event === 'pickup') { this.radio('保险芯到手。桥头左侧的插槽还空着。'); this.sound('metal'); }
    else if (event === 'install') { this.radio('电源接上了。到右边看吊运记录，再转动两个刻度轮。', 7); this.sound('power'); }
    else if (event === 'dial' || event === 'rotate' || event === 'paint') this.sound('click');
    else if (event === 'miss') { this.alarmUntil = this.elapsed + 1.1; this.world.setState(this.worldState()); this.radio(this.state.phase === 'ballast' ? '吊机过载，保护器弹开了。对照纸上的记录重新配平。' : '信号反射回来了。再核对以前的成功记录。', 6); this.sound('error'); }
    else if (event === 'bridge') { this.unfocus(); this.radio('桥正在落下。警灯熄灭时穿过去，别停在浪里。', 8); this.sound('bridge'); }
    else if (event === 'arc') { this.unfocus(); this.radio('信号接通了。右侧终端亮了，去恢复撤离门权限。', 6); this.sound('power'); }
    else if (event === 'door') { this.closeTerminal(); this.radio('门禁解除。沿前方亮起的通道离开这里！', 7); this.sound('bridge'); }
    else if (event === 'win') this.finish();
    else if (event === 'blocked' && this.state.phase === 'power') this.radio(this.state.fuse === 'held' ? '先把保险芯装进左侧配电箱。' : '设备没有电。左前方工作台上有备用保险芯。');
    return event;
  }
  showNote() {
    const c = CLUES[this.run], note = this.host.querySelector('.escape-note'); this.noteOpen = true; note.hidden = false;
    note.innerHTML = `<small>值班记录 / 吊桥机房</small><h2>${c.title}</h2>${c.lines.map(t => `<p>${esc(t)}</p>`).join('')}<footer><span>刻度单位：${esc(c.unit)}</span><button data-fold>收起</button></footer>`;
    note.querySelector('[data-fold]').onclick = () => this.closeNote();
  }
  closeNote() { this.noteOpen = false; this.host.querySelector('.escape-note').hidden = true; }
  radio(message, seconds = 5) {
    const node = this.host.querySelector('.escape-radio'); node.querySelector('p').textContent = message; node.hidden = false; this.radioUntil = this.elapsed + seconds;
  }
  openTerminal() {
    if (!this.state.arcSolved || this.terminalOpen) return;
    this.closeNote(); this.world.focus?.('terminal'); this.terminalOpen = true; this.world.setActive(false); this.clearInput();
    const terminal = this.host.querySelector('.escape-terminal'); terminal.hidden = false;
    if (!this.desktop) {
      terminal.innerHTML = `<header><h2>值班终端 / 门禁联机</h2><button data-close-terminal>离开终端 · Esc</button></header><p class="escape-terminal-brief">${esc(TERMINAL_STORY[this.run])}</p><div class="escape-terminal-screen"></div><div class="escape-terminal-status" role="status">等待工作区状态更新。完成操作后，门禁会自动响应。</div>`;
      terminal.querySelector('[data-close-terminal]').onclick = () => this.closeTerminal();
      this.desktop = mountDesktop(terminal.querySelector('.escape-terminal-screen'), OS_LEVELS[this.run], { onChange: () => {
        const result = this.desktop?.check();
        if (result?.correct && this.state.phase === 'terminal') this.act({ type: 'terminal-check', result });
      } });
    }
    terminal.querySelector('button')?.focus({ preventScroll: true });
  }
  closeTerminal() {
    if (!this.terminalOpen) return;
    this.host.querySelector('.escape-terminal').hidden = true; this.terminalOpen = false; this.focused = false;
    this.world.unfocus?.(); this.clearInput(); this.world.setActive(this.started && !this.modal && !this.state.won); this.updateHUD(); this.canvas.focus({ preventScroll: true });
  }
  pause() {
    if (!this.started || this.state.won || this.modal) return;
    this.modal = 'pause'; this.world.setActive(false); this.clearInput(); this.setAudioActive(false);
    this.overlay.innerHTML = `<div class="escape-modal"><section class="escape-panel" role="dialog" aria-modal="true" aria-label="暂停"><div class="escape-eyebrow">值班暂停</div><h2>风暴还在外面。</h2><p>${esc(OBJECTIVES[this.state.phase])}。<br>已接通的装置会保留，海浪只把你推回桥头。</p><div class="escape-panel-actions"><button class="escape-primary" data-resume>继续</button><button class="escape-link" data-record>值班档案</button><button class="escape-link" data-leave>返回标题</button></div></section></div>`;
    this.overlay.querySelector('[data-resume]').onclick = () => this.closeModal(); this.overlay.querySelector('[data-record]').onclick = () => this.dossier(); this.overlay.querySelector('[data-leave]').onclick = () => this.onExit();
    this.overlay.querySelector('[data-resume]').focus();
  }
  dossier() {
    this.modal = 'dossier'; this.world.setActive(false); this.clearInput(); this.setAudioActive(false);
    const i = this.run, m = mathData.levels[i], a = arcData.levels[i], o = OS_LEVELS[i];
    this.overlay.innerHTML = `<div class="escape-modal"><section class="escape-panel escape-dossier" role="dialog" aria-modal="true" aria-label="值班档案"><div class="escape-eyebrow">值班档案 / 配置 ${i + 1}</div><h2>这座站里的三道故障</h2><p>推理决定机械如何响应。一路修桥、恢复信号、接管终端，最后亲自走出撤离门。</p><p class="escape-source-notice">三组故障配置，每组使用 GSM8K、ARC-AGI、OSWorld 各一条公开任务，共九条来源。它们被改编成同一场景中的机关；这不是完整基准评测或模型成绩。通关后可体验下一组。</p>
      <details><summary>吊桥配平 · GSM8K</summary><p>站内情境改编：保留原题数值与运算关系，将人物和物品换成吊桥设备。画面上的值班记录不是原题译文。</p><p>${esc(m.questionZh)}</p><p>${esc(m.question)}</p><a target="_blank" rel="noopener noreferrer" href="${esc(m.source.url)}">原题 · ${esc(m.sourceId)}</a><details><summary>数据许可 · MIT</summary><pre>${esc(mathLicense)}</pre></details></details>
      <details><summary>信号阵列 · ARC-AGI</summary><p>原训练任务 ${esc(a.sourceId)}，${a.train.length} 组训练示例与测试输入全部保留在设备上。颜色编号 0–9 保持原义，输出必须逐格完全一致。陶瓷片外观为游戏演绎。</p><a target="_blank" rel="noopener noreferrer" href="${esc(a.source.url)}">原始任务</a><details><summary>数据许可 · Apache-2.0</summary><pre>${esc(arcLicense)}</pre></details></details>
      <details><summary>值班终端 · OSWorld</summary><p>${esc(o.prompt)}</p><p>${esc(o.originalInstruction)}</p><p class="escape-source-notice">游戏内模拟桌面：保留任务要求，检查操作后的实际状态。不是官方虚拟机执行；门禁联动是新增剧情。</p><a target="_blank" rel="noopener noreferrer" href="${esc(o.source.url)}">原始任务 · ${esc(o.source.id)}</a><details><summary>来源、改编说明与许可</summary><pre>${esc(osNotices)}</pre></details></details>
      <div class="escape-panel-actions"><button class="escape-primary" data-close>收起档案</button></div></section></div>`;
    this.overlay.querySelector('[data-close]').onclick = () => this.closeModal(); this.overlay.querySelector('[data-close]').focus();
  }
  closeModal() {
    this.modal = null; this.clearInput();
    if (!this.started) { this.intro(); return; }
    if (this.state.won) { this.endingView(); return; }
    this.overlay.innerHTML = ''; this.world.setActive(!this.terminalOpen); this.setAudioActive(true); this.canvas.focus({ preventScroll: true });
  }
  finish() {
    this.clearInput(); this.world.setActive(false); this.closeNote(); this.hud.hidden = true;
    if (!this.finishedRuns.includes(this.run)) this.finishedRuns.push(this.run);
    try { localStorage.setItem(SAVE, JSON.stringify({ completed: this.finishedRuns })); } catch { /* Completion remains valid for this session. */ }
    this.sound('power'); this.endingView();
  }
  endingView() {
    const seconds = Math.floor(this.elapsed), next = (this.run + 1) % 3;
    this.overlay.innerHTML = `<div class="escape-ending"><div class="escape-start-copy"><div class="escape-eyebrow">撤离完成 / NORTH RELAY</div><h1>陆地在前面。</h1><div class="escape-english">THE LIGHT STAYS ON</div><p>桥仍在风里摇晃。<br>你身后的中继灯，终于重新亮了起来。</p><div class="escape-ending-stats"><span>用时 ${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒</span><span>已完成 ${this.finishedRuns.length} / 3 组故障配置</span></div><div class="escape-panel-actions"><button class="escape-primary" data-next-run>体验第 ${next + 1} 组故障</button><button class="escape-link" data-record>查看关卡来源</button><button class="escape-link" data-leave>返回标题</button></div></div></div>`;
    this.overlay.querySelector('[data-next-run]').onclick = () => this.restart(next); this.overlay.querySelector('[data-record]').onclick = () => this.dossier(); this.overlay.querySelector('[data-leave]').onclick = () => this.onExit();
  }
  restart(run) {
    this.desktop?.destroy(); this.desktop = null; this.terminalOpen = false; this.host.querySelector('.escape-terminal').hidden = true;
    this.world.dispose(); this.world = createEscapeWorld(this.canvas, { quality: this.quality, onInteract: id => this.interact(id) });
    this.reset(run); this.begin();
  }
  render(dt) {
    if (!this.world) return;
    const active = this.canAct();
    if (this.started && !this.modal && !this.state.won) this.elapsed += dt;
    if (active) {
      if (this.alarmUntil && this.alarmUntil <= this.elapsed) { this.alarmUntil = 0; this.world.setState(this.worldState()); }
      const held = (...codes) => codes.some(c => this.keys.has(c));
      const x = (held('KeyD','ArrowRight') || this.touchMove.has('right') ? 1 : 0) - (held('KeyA','ArrowLeft') || this.touchMove.has('left') ? 1 : 0);
      const z = (held('KeyW','ArrowUp') || this.touchMove.has('up') ? 1 : 0) - (held('KeyS','ArrowDown') || this.touchMove.has('down') ? 1 : 0);
      const speed = held('ShiftLeft','ShiftRight') ? 1.5 : 1;
      this.world.setMove(this.focused ? 0 : x * speed, this.focused ? 0 : z * speed);
      if ((x || z) && !this.focused && this.elapsed > (this.stepAt || 0)) { this.sound('step'); this.stepAt = this.elapsed + .48 / speed; }
      if (this.radioUntil < this.elapsed) this.host.querySelector('.escape-radio').hidden = true;
      this.host.classList.toggle('hit', this.elapsed < (this.hitUntil || 0));
    } else this.world.setMove(0, 0);
    this.world.render(dt);
    if (!active) { this.host.querySelector('.escape-interact').hidden = true; this.marker.hidden = true; return; }
    const t = this.target();
    this.guide(t);
    const button = this.host.querySelector('.escape-interact'); button.hidden = !t;
    if (t) {
      let label = t.label;
      if (t.id.startsWith('arc-') && /^arc-\d+$/.test(t.id) && this.ink !== null) label = `装入${COLORS[this.ink]}色片 · ${this.ink}`;
      const caption = button.querySelector('span');
      if (caption.textContent !== label) caption.textContent = label;
    }
    this.host.querySelector('.escape-crosshair').classList.toggle('ready', !!t);
    this.host.querySelector('[data-focus]').hidden = this.focused || !['arc','ballast'].includes(this.targetFamily(t?.id));
    const hazard = this.world.getHazard?.(), node = this.host.querySelector('.escape-hazard');
    node.hidden = !this.state.bridge || this.state.won;
    if (hazard) {
      node.className = `escape-hazard${hazard.active ? ' active' : hazard.warning ? ' warn' : ''}`;
      node.querySelector('span').textContent = '栈桥浪况';
      node.querySelector('strong').textContent = hazard.active ? '浪击中 · 等待' : hazard.warning ? '浪头将至 · 停步' : '间隙 · 可以穿越';
    }
    if (this.state.door && this.world.getPosition().z < -15.8) this.act({ type: 'exit' });
  }
  startAudio() {
    if (this.muted || this.audio) return;
    try {
      this.audio = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.audio.createGain(); this.master.gain.value = .7; this.master.connect(this.audio.destination);
      const buffer = this.audio.createBuffer(1, this.audio.sampleRate * 3, this.audio.sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.audio.createBufferSource(), filter = this.audio.createBiquadFilter(), gain = this.audio.createGain();
      noise.buffer = buffer; noise.loop = true; filter.type = 'lowpass'; filter.frequency.value = 350; gain.gain.value = .045;
      noise.connect(filter); filter.connect(gain); gain.connect(this.master); noise.start(); this.wind = noise;
      this.audio.resume().catch(() => {});
    } catch { /* Audio is optional. */ }
  }
  setAudioActive(value) { if (this.master) this.master.gain.setTargetAtTime(value ? .7 : 0, this.audio.currentTime, .15); }
  sound(kind) {
    if (!this.audio || this.muted) return;
    try {
      const time = this.audio.currentTime, osc = this.audio.createOscillator(), gain = this.audio.createGain();
      const settings = { click: [620, 240, .08, .022], metal: [330, 110, .2, .05], step: [85, 40, .1, .03], error: [120, 55, .4, .06], power: [120, 520, .8, .05], bridge: [75, 25, 1.6, .09], wave: [100, 30, 1, .09] }[kind] || [200, 150, .15, .02];
      const [from, to, duration, volume] = settings; osc.type = kind === 'click' ? 'triangle' : 'sine'; osc.frequency.setValueAtTime(from, time); osc.frequency.exponentialRampToValueAtTime(to, time + duration);
      gain.gain.setValueAtTime(.001, time); gain.gain.linearRampToValueAtTime(volume, time + .015); gain.gain.exponentialRampToValueAtTime(.001, time + duration);
      osc.connect(gain); gain.connect(this.master); osc.start(time); osc.stop(time + duration + .02); osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    } catch { /* Rendering is independent of audio. */ }
  }
  dispose() {
    this.clearInput(); this.cleanups.forEach(fn => fn()); this.desktop?.destroy(); this.world?.dispose();
    this.wind?.stop(); this.audio?.close().catch(() => {}); this.host.remove(); this.style.remove(); delete window.__escape;
  }
}
