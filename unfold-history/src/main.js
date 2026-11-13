// 开卷 · 鸿门 — boot, title, pause, journal, settings, ending; the frame loop.
import * as THREE from 'three';
import { Stage } from './render/stage.js';
import { UI, esc } from './ui/ui.js';
import { Audio } from './audio/audio.js';
import { Game } from './game/game.js';
import { run, ORDER } from './story/script.js';
import * as S from './story/state.js';
import { G } from './render/hooks.js';

const $ = (s, r = document) => r.querySelector(s);
const params = new URLSearchParams(location.search);
const bootFill = $('#boot-fill'), bootMsg = $('#boot-msg');
const step = (p, msg) => { bootFill.style.width = `${p}%`; if (msg) bootMsg.textContent = msg; return new Promise((r) => setTimeout(r, 30)); };

function fatal(e) {
  const box = $('#fatal') || Object.assign(document.createElement('div'), { id: 'fatal' });
  box.textContent = `出错了：${e?.message || e}\n${e?.stack || ''}`.slice(0, 1600);
  $('#app').appendChild(box);
}
addEventListener('error', (e) => fatal(e.error || e.message));
addEventListener('unhandledrejection', (e) => fatal(e.reason));

async function boot() {
  const canvas = $('#view');
  const ui = new UI($('#ui'));
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch) document.documentElement.classList.add('is-touch');
  const quality = params.get('q') || ui.settings.quality || (touch ? 'fast' : 'high');
  ui.settings.quality = quality;

  await step(8, '铺开竹简');
  let stage;
  try { stage = new Stage(canvas, { quality }); }
  catch (e) { fatal(new Error('这个浏览器无法启动 WebGL 2。请换用新版 Chrome、Edge、Safari 或 Firefox。')); throw e; }
  await step(24, '夯土，立栅');
  const audio = new Audio();
  audio.muted = !!ui.settings.muted;
  const game = new Game({ stage, ui, audio, quality });
  window.__game = game;
  await step(64, '点燃火盆');
  stage.renderer.compile(stage.scene, stage.camera);
  await step(88, '等雨落下');

  // title backdrop: a slow move down the road toward the camp and the sun
  game.rig.cut(new THREE.Vector3(140, 2.4, 10), new THREE.Vector3(80, 5, -1), { fov: 40, dur: 60, to: new THREE.Vector3(112, 2.0, 6.5), lookTo: new THREE.Vector3(70, 4.2, 0) });
  game.cinematic(true);
  game.letterboxWant = 0;
  game.setLight(0.02, true);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    try {
      game.update(dt);
      stage.render(dt);
    } catch (e) { fatal(e); return; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  addEventListener('resize', () => stage.resize());
  document.addEventListener('visibilitychange', () => { if (document.hidden && game.player.enabled) pause(true); });

  await step(100, '');
  $('#boot').classList.add('done');

  // ------------------------------------------------------------------ menus
  const saved = (() => { try { return S.deserialize(localStorage.getItem(S.SAVE_KEY) || ''); } catch { return null; } })();
  const actName = { arrive: '第一幕 · 赴宴', feast: '第二幕 · 谢罪', dance: '第三幕 · 剑舞', gate: '第三幕 · 闯帐', fankuai: '第三幕 · 樊哙', escape: '第四幕 · 归途', end: '尾声' };

  function title() {
    const m = ui.menu(`
      <div class="m-title">
        <div class="m-eyebrow">开卷 · 史记 · 项羽本纪</div>
        <div class="m-word">鸿门</div>
        <div class="m-sub">Hongmen · 206 BC · a feast in the rain</div>
        <div class="m-premise">项羽四十万大军驻鸿门，旦日欲击沛公。你是沛公刘邦，只带百余骑冒雨来谢罪。<br>席间有人举玦，有人舞剑。活着回到霸上。</div>
        <div class="m-actions">
          <button class="btn primary" data-a="new">${saved && saved.checkpoint !== 'arrive' ? '重新开始' : '入营'}</button>
          ${saved && saved.checkpoint !== 'arrive' && saved.checkpoint !== 'end' ? `<button class="btn" data-a="cont">继续 · ${esc(actName[saved.checkpoint] || '')}</button>` : ''}
          <button class="btn" data-a="keys">操作</button>
          <button class="btn" data-a="set">设置</button>
        </div>
        <div class="m-note">建议戴耳机。存档只保存在本浏览器。对白据《史记·项羽本纪》，部分为演绎；人物以汉代彩绘陶俑为造型。</div>
      </div>`);
    m.querySelector('[data-a="new"]').onclick = () => start('arrive', S.newState());
    m.querySelector('[data-a="cont"]')?.addEventListener('click', () => start(saved.checkpoint, saved));
    m.querySelector('[data-a="keys"]').onclick = () => keys(title);
    m.querySelector('[data-a="set"]').onclick = () => settings(title);
    m.querySelector('.btn.primary').focus();
  }

  function keys(back) {
    const m = ui.menu(`<div class="m-panel">
      <div class="k-mono">CONTROLS</div><div class="m-h">操作</div>
      <div class="m-keys">
        <span class="key">WASD</span><span>移动（Shift 疾行）</span>
        <span class="key">鼠标</span><span>转动视角（点击画面锁定鼠标，Esc 释放）</span>
        <span class="key">E</span><span>交谈、查看、入帐</span>
        <span class="key">C</span><span>蹲伏（偷听、潜行）</span>
        <span class="key">1-3</span><span>选择对白（也可点击）</span>
        <span class="key">空格</span><span>跳过对白 · 闪避</span>
        <span class="key">J / 左键</span><span>樊哙：盾撞（卫士出手前撞他，必倒）</span>
        <span class="key">K / 右键</span><span>樊哙：剑击（打断）</span>
        <span class="key">L</span><span>樊哙：气满时怒喝</span>
        <span class="key">Tab</span><span>手记（线索）</span>
        <span class="key">Esc</span><span>暂停</span>
      </div>
      <div class="m-actions"><button class="btn primary" data-a="back">返回</button></div></div>`, { dim: true });
    m.querySelector('[data-a="back"]').onclick = back;
  }

  function settings(back) {
    const s = ui.settings;
    const seg = (key, opts) => `<span class="seg">${opts.map(([v, l]) => `<button data-k="${key}" data-v="${v}" class="${String(s[key] ?? '') === String(v) ? 'on' : ''}">${l}</button>`).join('')}</span>`;
    const m = ui.menu(`<div class="m-panel">
      <div class="k-mono">SETTINGS</div><div class="m-h">设置</div>
      <div class="m-row"><span>画质</span>${seg('quality', [['high', '精细'], ['fast', '流畅']])}</div>
      <div class="m-row"><span>对白速度</span>${seg('textSpeed', [[0.75, '慢'], [1, '中'], [1.5, '快']])}</div>
      <div class="m-row"><span>声音</span>${seg('muted', [[false, '开'], [true, '关']])}</div>
      <div class="m-actions"><button class="btn primary" data-a="back">返回</button></div></div>`, { dim: true });
    m.querySelectorAll('.seg button').forEach((b) => b.onclick = () => {
      const k = b.dataset.k; let v = b.dataset.v;
      if (k === 'textSpeed') v = Number(v);
      if (k === 'muted') v = v === 'true';
      s[k] = v; ui.saveSettings();
      if (k === 'quality') stage.setQuality(v);
      if (k === 'muted') audio.setMuted(v);
      settings(back);
    });
    m.querySelector('[data-a="back"]').onclick = back;
  }

  function journal(back) {
    const st = game.state;
    const m = ui.menu(`<div class="m-panel">
      <div class="k-mono">NOTES · ${st.clues.length} / 4</div><div class="m-h">手记</div>
      ${Object.entries(S.CLUES).map(([id, c]) => S.hasClue(st, id)
        ? `<div class="m-clue"><b>${esc(c.name)}</b><p>${esc(c.text)}</p></div>`
        : '<div class="m-clue locked"><b>？？？</b><p>尚未发现。</p></div>').join('')}
      <div class="m-row"><span>杀机</span><span class="k-mono">${Math.round(st.danger)} / 100</span></div>
      <div class="m-actions"><button class="btn primary" data-a="back">返回</button></div></div>`, { dim: true });
    m.querySelector('[data-a="back"]').onclick = back;
  }

  let wasEnabled = false;
  function pause(on) {
    if (on) {
      if (game.paused || !playing) return;
      wasEnabled = game.player.enabled;
      game.paused = true;
      game.input.releaseLock();
      audio.ctx?.suspend?.();
      const m = ui.menu(`<div class="m-panel">
        <div class="k-mono">PAUSED · ${esc(actName[game.state.checkpoint] || '')}</div><div class="m-h">暂停</div>
        <div class="m-actions col">
          <button class="btn primary" data-a="resume">继续</button>
          <button class="btn" data-a="journal">手记</button>
          <button class="btn" data-a="keys">操作</button>
          <button class="btn" data-a="set">设置</button>
          <button class="btn" data-a="quit">回到扉页（保留本幕存档）</button>
        </div></div>`, { dim: true });
      m.querySelector('[data-a="resume"]').onclick = () => pause(false);
      m.querySelector('[data-a="journal"]').onclick = () => journal(() => { game.paused = false; pause(true); });
      m.querySelector('[data-a="keys"]').onclick = () => keys(() => { game.paused = false; pause(true); });
      m.querySelector('[data-a="set"]').onclick = () => settings(() => { game.paused = false; pause(true); });
      m.querySelector('[data-a="quit"]').onclick = () => location.reload();
      m.querySelector('.btn.primary').focus();
    } else {
      ui.closeMenu();
      game.paused = false;
      audio.ctx?.resume?.();
      last = performance.now();
      void wasEnabled;
    }
  }
  addEventListener('keydown', (e) => {
    if (!playing) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (game.input.locked && e.code === 'Escape') return; // the browser releases the lock first
      pause(!game.paused);
    }
    if (e.code === 'Tab') { e.preventDefault(); if (!game.paused) { pause(true); journal(() => pause(false)); } }
  });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing && game.player.enabled && !game.paused && !ui.choiceResolve) pause(true); });
  ui.touch.querySelector('[data-k="pause"]').addEventListener('click', () => pause(true));

  // ------------------------------------------------------------------ play
  let playing = false;
  async function start(from, state) {
    ui.closeMenu();
    audio.start();
    playing = true;
    game.state = { ...state, checkpoint: from };
    game.input.wantLock = true;
    ui.touchMode(game.input.touch);
    ui.touchButtons(['act', 'crouch']);
    ui.setDanger(game.state.danger);
    ui.setClues(game.state.clues.length, 4);
    try { localStorage.removeItem('hongmen-autostart'); } catch { /* */ }
    const ending = await run(game, from);
    playing = false;
    game.input.releaseLock();
    try { localStorage.setItem(S.SAVE_KEY, S.serialize({ ...game.state, checkpoint: 'arrive' })); } catch { /* */ }
    finale(ending);
  }

  function finale(ending) {
    const st = game.state, E = S.ENDINGS[ending];
    const mins = Math.round((Date.now() - st.started) / 60000);
    const m = ui.menu(`
      <div class="m-title">
        <div class="m-eyebrow">结局 · ${ending === 'escape' ? '史实' : ending === 'narrow' ? '险胜' : '架空'}</div>
        <div class="m-word" style="font-size:clamp(56px,10vw,128px)">${esc(E.title)}</div>
        <div class="m-end-lines" style="max-width:640px;margin-top:18px">${E.lines.map((l, i) => `<p style="animation-delay:${0.4 + i * 0.6}s">${esc(l)}</p>`).join('')}</div>
        <div class="m-stats" style="max-width:640px">
          <div><div class="k">杀机</div><b>${Math.round(st.danger)}</b></div>
          <div><div class="k">线索</div><b>${st.clues.length}/4</b></div>
          <div><div class="k">闯帐</div><b>${st.fight.won ? Math.round(st.fight.time) + 's' : '—'}</b></div>
          <div><div class="k">被发现</div><b>${st.stealth.spotted}</b></div>
        </div>
        <div class="m-rating"><span class="k">评</span><b>${S.grade(st)}</b><span class="k-mono">${mins} MIN</span></div>
        <div class="m-actions">
          <button class="btn primary" data-a="again">再来一次</button>
          <button class="btn" data-a="title">回到扉页</button>
        </div>
      </div>`);
    m.querySelector('[data-a="again"]').onclick = () => { try { localStorage.setItem('hongmen-autostart', '1'); } catch { /* */ } location.reload(); };
    m.querySelector('[data-a="title"]').onclick = () => location.reload();
  }

  // test hooks: ?act=feast jumps to a checkpoint; ?auto=1 plays itself (for automated checks)
  if (params.get('auto')) {
    game.autoplay = true;
    ui.settings.textSpeed = Number(params.get('auto')) || 20;
    const orig = ui.choose.bind(ui);
    ui.choose = (p, o, x) => { const r = orig(p, o, x); setTimeout(() => ui.pick(Number(params.get('pick') || 0) % o.length), 400); return r; };
  }
  let autostart = false;
  try { autostart = localStorage.getItem('hongmen-autostart') === '1'; } catch { /* */ }
  const jump = params.get('act');
  if (jump && ORDER.includes(jump)) {
    let st = S.newState();
    for (const c of (params.get('clues') || '').split(',').filter(Boolean)) st = S.addClue(st, c);
    start(jump, st);
  } else if (autostart) start('arrive', S.newState());
  else title();
  void G;
}

boot().catch(fatal);
