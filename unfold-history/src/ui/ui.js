// HUD, subtitles, choices, menus. Everything the story awaits returns a Promise.
import css from './ui.css';
import { StoryPanels } from '../story/panels.js';

const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor(root) {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    this.root = root;
    this.settings = { textSpeed: 1, closeup: 'paint', ...this.loadSettings() };
    this.panels = new StoryPanels();

    // HUD
    this.hud = h('div', 'hud');
    this.obj = h('div', 'h-obj', '<div class="k">目标</div><div class="h-obj-t"></div><div class="h-obj-s"></div>');
    this.act = h('div', 'h-act', `<div class="k-mono">HONGMEN · 206 BC</div><div class="h-act-t"></div>
      <div class="h-danger"><div class="k">杀机</div><div class="h-danger-bar"><i></i><b style="left:65%"></b></div></div><div class="h-clues"></div>`);
    this.loc = h('div', 'loc-card', '<div class="k-mono"></div><b></b><span></span>');
    this.promptEl = h('div', 'h-prompt', '<span class="key">E</span><span class="h-prompt-v"></span><span class="h-prompt-t"></span>');
    this.toasts = h('div', 'toasts');
    this.hud.append(this.obj, this.act, this.loc, this.promptEl, this.toasts);

    // comms + choices
    this.comms = h('div', 'comms', '<div class="comms-who"></div><div class="comms-t"></div><div class="comms-skip">点击 / 空格 继续</div>');
    this.choiceEl = h('div', 'choice');

    // combat
    this.cb = h('div', 'cb', `
      <div class="cb-dance"><div class="k">项庄 · 剑舞</div><div class="bar"><i></i></div><div class="cb-foes"></div></div>
      <div class="cb-hp"><div class="k">樊哙</div><div class="bar"><i></i></div><div class="bar st"><i></i></div></div>
      <div class="cb-keys"><span class="key">J</span><span>盾撞</span><span class="key">K</span><span>剑击</span><span class="key">空格</span><span>闪避</span><span class="key">L</span><span>怒喝 · 气满</span></div>
      <div class="cb-msg"></div>`);
    this.qteEl = h('div', 'qte', '<div class="qte-ring"><span class="key">空格</span></div><div class="k">闪身</div>');
    // stealth
    this.st = h('div', 'st', '<div class="st-pips"></div><div class="st-eye"><div class="k">警觉</div><div class="bar"><i></i></div><div class="st-hide"></div></div>');

    // touch
    this.touch = h('div', 'touch', `<div class="t-stick"><i></i></div>
      <div class="t-btns"><button class="t-btn" data-k="act">交互</button><button class="t-btn" data-k="crouch">蹲伏</button><button class="t-btn" data-k="bash">盾撞</button><button class="t-btn" data-k="dodge">闪避</button></div>
      <button class="btn t-top" data-k="pause">暂停</button>`);

    this.menuEl = h('div', 'menu');
    this.breachEl = h('div', 'breach-hint', '<div class="breach-task"></div><div class="breach-controls"></div>');
    root.append(this.hud, this.cb, this.st, this.qteEl, this.panels.el, this.comms, this.choiceEl, this.touch, this.breachEl, this.menuEl);

    this.lines = new Set();
    this.choiceResolve = null;
    this.choiceSel = 0;
    addEventListener('keydown', (e) => this.onKey(e), true);
    this.comms.addEventListener('pointerdown', () => this.skip());
    this.comms.style.pointerEvents = 'auto';
    this.dangerVal = 30;
  }

  loadSettings() { try { return JSON.parse(localStorage.getItem('hongmen-settings') || '{}'); } catch { return {}; } }
  saveSettings() { try { localStorage.setItem('hongmen-settings', JSON.stringify(this.settings)); } catch { /* storage unavailable */ } }

  // ------------------------------------------------------------ HUD
  breachHint(task, controls) {
    this.breachEl.querySelector('.breach-task').textContent = task;
    this.breachEl.querySelector('.breach-controls').textContent = controls;
    this.breachEl.classList.toggle('on', !!task);
  }
  caption(who, text, panel) {
    this.line(who, text, { panel });
    this.comms.querySelector('.comms-skip').style.visibility = 'hidden';
  }
  showHud(on = true) { this.hud.classList.toggle('on', on); }
  objective(t, s = '') {
    const tt = this.obj.querySelector('.h-obj-t');
    if (tt.textContent === t) { this.obj.querySelector('.h-obj-s').textContent = s; return; }
    tt.textContent = t;
    this.obj.querySelector('.h-obj-s').textContent = s;
    this.obj.classList.remove('flash'); void this.obj.offsetWidth; this.obj.classList.add('flash');
    this.obj.style.visibility = t ? 'visible' : 'hidden';
  }
  setAct(t) { this.act.querySelector('.h-act-t').textContent = t; }
  setDanger(v) {
    const d = this.act.querySelector('.h-danger');
    this.act.querySelector('.h-danger-bar i').style.width = `${v}%`;
    d.classList.toggle('hot', v >= 65);
    if (v > this.dangerVal + 0.5) { d.classList.remove('pulse'); void d.offsetWidth; d.classList.add('pulse'); }
    this.dangerVal = v;
  }
  setClues(n, total) { this.act.querySelector('.h-clues').textContent = `线索 ${n} / ${total} · TAB`; }
  location(kicker, title, sub, ms = 4200) {
    this.loc.querySelector('.k-mono').textContent = kicker;
    this.loc.querySelector('b').textContent = title;
    this.loc.querySelector('span').textContent = sub;
    this.loc.classList.remove('on'); void this.loc.offsetWidth; this.loc.classList.add('on');
    clearTimeout(this.locT);
    this.locT = setTimeout(() => this.loc.classList.remove('on'), ms);
  }
  prompt(verb, target = '', key = 'E') {
    if (!verb) { this.promptEl.classList.remove('on'); return; }
    this.promptEl.querySelector('.key').textContent = key;
    this.promptEl.querySelector('.h-prompt-v').textContent = verb;
    this.promptEl.querySelector('.h-prompt-t').textContent = target;
    this.promptEl.classList.add('on');
  }
  toast(kicker, text, ms = 3600) {
    const t = h('div', 'toast', `<div class="k-mono">${esc(kicker)}</div><b>${esc(text)}</b>`);
    this.toasts.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 700); }, ms);
  }

  // ------------------------------------------------------------ comms
  line(who, text, { whisper = false, narr = false, panel }) {
    this.panels.show(panel, this.settings.closeup === 'paint');
    const w = this.comms.querySelector('.comms-who');
    w.textContent = who || '';
    w.style.display = who ? '' : 'none';
    w.classList.toggle('whisper', whisper);
    const t = this.comms.querySelector('.comms-t');
    if (panel) {
      // Prefer line breaks at punctuation without inserting spaces in the text.
      t.replaceChildren(...text.split(/(?<=[，。！？])/u).map(phrase => {
        const span = h('span');
        span.textContent = phrase;
        return span;
      }));
    } else t.textContent = text;
    t.classList.toggle('narr', narr);
    this.comms.classList.add('on');
  }
  // say(who, text) — resolves when read (time scales with length) or skipped
  say(who, text, opts = {}) {
    this.line(who, text, opts);
    const ms = opts.hold || Math.min(9000, 1400 + text.length * 115) / this.settings.textSpeed;
    return new Promise(resolve => this.lines.add({ elapsed: 0, ms, resolve }));
  }
  // Keep the page and the spoken line together while the player is in settings.
  advanceDialogue(dt, skip = false) {
    for (const line of this.lines) {
      line.elapsed += dt * 1000;
      if (line.elapsed >= line.ms || (skip && line.elapsed >= 250)) {
        this.lines.delete(line);
        line.resolve();
      }
    }
  }
  hideComms() {
    this.comms.classList.remove('on');
    this.panels.show(null, false);
  }
  skip() { if (!this.menuOpen) this.advanceDialogue(0, true); }

  // ------------------------------------------------------------ choices
  choose(prompt, options, { timeout = 0 } = {}) {
    this.hideComms();
    const el = this.choiceEl;
    el.innerHTML = '';
    if (prompt) el.appendChild(h('div', 'choice-p', esc(prompt)));
    options.forEach((o, i) => {
      const b = h('button', 'opt' + (o.need ? ' need' : ''), `<span class="key">${i + 1}</span><span><div class="opt-l">${esc(o.label)}</div><div class="opt-g">${esc(o.gloss ?? '')}</div></span>`);
      b.addEventListener('click', () => this.pick(i));
      b.addEventListener('pointerenter', () => this.highlight(i));
      el.appendChild(b);
    });
    let bar = null;
    if (timeout) { bar = h('div', 'choice-timer', '<i></i>'); el.appendChild(bar); }
    el.classList.add('on');
    this.choiceN = options.length;
    this.highlight(0);
    return new Promise((resolve) => {
      this.choiceResolve = resolve;
      if (timeout) {
        const i = bar.querySelector('i');
        i.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: timeout, fill: 'forwards' });
        this.choiceTimer = setTimeout(() => this.pick(options.length - 1), timeout);
      }
    });
  }
  highlight(i) {
    this.choiceSel = i;
    [...this.choiceEl.querySelectorAll('.opt')].forEach((b, k) => b.classList.toggle('sel', k === i));
  }
  pick(i) {
    if (!this.choiceResolve) return;
    clearTimeout(this.choiceTimer);
    const r = this.choiceResolve;
    this.choiceResolve = null;
    this.choiceEl.classList.remove('on');
    r(i);
  }

  onKey(e) {
    if (this.choiceResolve) {
      const n = Number(e.key);
      if (n >= 1 && n <= this.choiceN) { this.pick(n - 1); e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { this.highlight((this.choiceSel + 1) % this.choiceN); e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { this.highlight((this.choiceSel + this.choiceN - 1) % this.choiceN); e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === 'Enter') { this.pick(this.choiceSel); e.preventDefault(); e.stopPropagation(); return; }
      return;
    }
    if ((e.key === ' ' || e.key === 'Enter') && !this.menuOpen && this.comms.classList.contains('on') && this.lines.size && !this.combatActive) {
      this.skip();
      e.preventDefault();
    }
  }

  // ------------------------------------------------------------ combat / stealth widgets
  combat(on) { this.cb.classList.toggle('on', on); this.combatActive = on; }
  combatStats({ hp, stamina, dance, foes }) {
    this.cb.querySelector('.cb-hp .bar i').style.width = `${Math.max(0, hp) * 100}%`;
    this.cb.querySelector('.cb-hp .bar.st i').style.width = `${Math.max(0, stamina) * 100}%`;
    this.cb.querySelector('.cb-hp').classList.toggle('low', hp < 0.3);
    this.cb.querySelector('.cb-dance .bar i').style.width = `${Math.min(1, dance) * 100}%`;
    this.cb.querySelector('.cb-foes').textContent = foes;
  }
  combatMsg(t, color) {
    const m = this.cb.querySelector('.cb-msg');
    m.textContent = t; m.style.color = color || '';
    m.classList.remove('on'); void m.offsetWidth; m.classList.add('on');
  }
  qte(state, dur = 0.9) {
    const q = this.qteEl;
    q.classList.remove('on', 'hit', 'miss');
    if (!state) return;
    void q.offsetWidth;
    q.style.setProperty('--qd', `${dur}s`);
    q.classList.add('on');
    if (state === 'hit' || state === 'miss') q.classList.add(state);
  }
  stealth(on) { this.st.classList.toggle('on', on); }
  stealthStats({ level, alert, hidden, pips }) {
    this.st.querySelector('.bar i').style.width = `${Math.min(1, level) * 100}%`;
    this.st.querySelector('.st-eye').classList.toggle('alert', alert);
    this.st.querySelector('.st-hide').textContent = hidden;
    const box = this.st.querySelector('.st-pips');
    while (box.children.length < pips.length) box.appendChild(h('div', 'st-pip'));
    [...box.children].forEach((p, i) => {
      const d = pips[i];
      if (!d) { p.style.opacity = 0; return; }
      const r = Math.min(innerWidth, innerHeight) * 0.22;
      p.style.opacity = 0.25 + d.level * 0.75;
      p.style.background = d.level > 0.85 ? 'var(--alarm)' : 'var(--signal)';
      p.style.transform = `rotate(${d.angle}rad) translateY(${-r}px)`;
    });
  }
  touchMode(on) { this.touch.classList.toggle('on', on); }
  touchButtons(names) { this.touch.querySelectorAll('.t-btn').forEach((b) => b.classList.toggle('hide', !names.includes(b.dataset.k))); }

  // ------------------------------------------------------------ menus
  menu(html, { dim = false } = {}) {
    this.menuEl.className = 'menu' + (dim ? ' m-dim' : '');
    this.menuEl.innerHTML = html;
    void this.menuEl.offsetWidth;
    this.menuEl.classList.add('on');
    return this.menuEl;
  }
  closeMenu() { this.menuEl.classList.remove('on'); }
  get menuOpen() { return this.menuEl.classList.contains('on'); }
}

export { esc };
