// 开卷 · 鸿门 — boot, title, pause, journal, settings, ending; the frame loop.
import './ui/fonts.js';
import { Stage } from './render/stage.js';
import { UI, esc } from './ui/ui.js';
import { Audio } from './audio/audio.js';
import { Game } from './game/game.js';
import { run, ORDER } from './story/script.js';
import { prepareBreach, runBreach } from './story/breach.js';
import * as S from './story/state.js';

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

// The standalone page navigates to sibling games. Only the offline edition
// supplies a second world for the existing shared animation loop.
export function startHongmen(options) {
  return boot(options).catch(error => {
    fatal(error);
    if (options.hallUrl) {
      const link = document.createElement('a');
      link.href = options.hallUrl; link.textContent = '回到游戏大厅'; link.className = 'btn';
      $('#boot').replaceChildren('无法启动鸿门宴，请使用支持 WebGL 2 的浏览器。', link);
    }
  });
}

async function boot({ createTide, hallUrl, studioUrl, tideUrl }) {
  const hall = hallUrl ? `<a class="btn" data-a="hall" href="${esc(hallUrl)}">回到游戏大厅</a>` : '';
  const returnToTitle = () => { location.href = hallUrl ? location.pathname : '?scene=hongmen'; };
  const canvas = $('#view');
  const ui = new UI($('#ui'));
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch) {
    document.documentElement.classList.add('is-touch');
    ui.comms.querySelector('.comms-skip').textContent = '轻触对白继续';
  }
  const quality = params.get('q') || ui.settings.quality || (touch ? 'fast' : 'high');
  ui.settings.quality = quality;

  await step(8, '铺开竹简');
  let stage;
  try { stage = new Stage(canvas, { quality }); }
  catch (e) { fatal(new Error('这个浏览器无法启动 WebGL 2。请换用新版 Chrome、Edge、Safari 或 Firefox。')); throw e; }
  await step(24, '夯土，立栅');
  const audio = new Audio();
  audio.muted = !!ui.settings.muted;
  const unlockAudio = () => { if (audio.ctx?.state === 'suspended') audio.ctx.resume().catch(() => {}); };
  addEventListener('pointerdown', unlockAudio, { passive: true });
  addEventListener('keydown', unlockAudio);
  const game = new Game({ stage, ui, audio, quality });
  window.__game = game;
  await step(64, '点燃火盆');
  stage.renderer.compile(stage.scene, stage.camera);
  await step(88, '等雨落下');

  prepareBreach(game);

  let last = performance.now(), trials = null;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    try {
      if (trials) trials.render(dt);
      else {
        game.update(dt);
        // The illustrated page is opaque. Keep the game clock and audio alive
        // but don't spend a full WebGL frame rendering behind a still.
        if (!ui.panels.el.hasAttribute('data-speaker')) stage.render(dt);
      }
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
        <nav class="m-portals" aria-label="游戏导航">
          ${hall}
          ${studioUrl ? `<a href="${esc(studioUrl)}" data-a="studio">创作工坊</a>` : '<button data-a="studio">创作工坊</button>'}
          ${tideUrl ? `<a href="${esc(tideUrl)}" data-a="trials">退潮之前</a>` : createTide ? '<button data-a="trials">退潮之前</button>' : ''}
        </nav>
        <section class="m-prologue">
          <div class="m-eyebrow">汉元年冬　·　鸿门</div>
          <h1 class="m-word">鸿门宴<span aria-hidden="true">开卷</span></h1>
          <p class="m-premise">项庄舞剑，意在沛公。<br>你是樊哙，须在剑落之前闯进大帐。</p>
          <div class="m-actions">
            <button class="btn primary" data-a="breach">闯入军门 <span class="btn-detail">约 1 分钟</span></button>
            ${saved && saved.checkpoint !== 'arrive' && saved.checkpoint !== 'end' ? `<button class="btn" data-a="cont">继续 · ${esc(actName[saved.checkpoint] || '')}</button>` : ''}
            <button class="btn" data-a="new">完整故事</button>
          </div>
          <div class="m-tools"><button data-a="keys">操作</button><button data-a="set">设置</button></div>
        </section>
        <div class="m-note">据《史记·项羽本纪》改编</div>
      </div>`);
    m.classList.add('breach-title');
    m.querySelector('[data-a="breach"]').onclick = () => startBreach();
    if (createTide) m.querySelector('[data-a="trials"]').onclick = startTrials;
    m.querySelector('[data-a="new"]').onclick = () => start('arrive', S.newState());
    m.querySelector('[data-a="cont"]')?.addEventListener('click', () => start(saved.checkpoint, saved));
    m.querySelector('[data-a="keys"]').onclick = () => keys(title);
    if (!studioUrl) m.querySelector('[data-a="studio"]').onclick = () => { location.href = location.pathname; };
    m.querySelector('[data-a="set"]').onclick = () => settings(title);
    m.querySelector('.btn.primary').focus();
  }

  function startTrials() {
    if (playing || trials) return;
    ui.closeMenu(); ui.showHud(false); ui.hideComms(); ui.touchMode(false);
    game.input.releaseLock(); game.input.enabled = false;
    game.input.down.clear(); game.input.edges.clear();
    game.paused = true;
    const exitTrials = () => {
      trials?.dispose(); trials = null;
      game.input.enabled = true; game.input.down.clear(); game.input.edges.clear();
      game.paused = false; last = performance.now();
      title(); ui.menuEl.querySelector('[data-a="trials"]').focus();
    };
    trials = createTide({ root: $('#app'), quality, muted: !!ui.settings.muted, onExit: exitTrials });
  }

  function keys(back) {
    const m = ui.menu(`<div class="m-panel">
      <div class="k-mono">CONTROLS</div><div class="m-h">操作</div>
      <div class="m-keys">
        ${touch ? `
        <span class="key">左侧摇杆</span><span>移动</span>
        <span class="key">滑动画面</span><span>转动视角</span>
        <span class="key">右下角</span><span>盾撞、闪避，或按剧情提示交互</span>
        <span class="key">右上角</span><span>暂停</span>` : `
        <span class="key">WASD</span><span>移动（Shift 疾行）</span>
        <span class="key">鼠标</span><span>转动视角（点击画面锁定鼠标，Esc 释放）</span>
        <span class="key">空格</span><span>闪避</span>
        <span class="key">J / 左键</span><span>樊哙：盾撞（卫士出手前撞他，必倒）</span>
        <span class="key">K / 右键</span><span>樊哙：剑击（打断）</span>
        <span class="key">Esc / P</span><span>暂停</span>`}
      </div>
      <p class="m-note">${touch ? '完整故事中，轻触选项回应人物对白。' : '完整故事另有：E 交互、C 蹲伏、1–3 选择对白、L 气满怒喝、Tab 手记。'}短篇闯帐中，走到帐帘前会自动推帘。</p>
      <div class="m-actions"><button class="btn primary" data-a="back">返回</button></div></div>`, { dim: true });
    m.querySelector('[data-a="back"]').onclick = back;
  }

  function settings(back) {
    const s = ui.settings;
    const seg = (key, opts) => `<span class="seg">${opts.map(([v, l]) => `<button data-k="${key}" data-v="${v}" class="${String(s[key] ?? '') === String(v) ? 'on' : ''}">${l}</button>`).join('')}</span>`;
    const m = ui.menu(`<div class="m-panel">
      <div class="k-mono">SETTINGS</div><div class="m-h">设置</div>
      <div class="m-row"><span>画质</span>${seg('quality', [['high', '精细'], ['fast', '流畅']])}</div>
      <div class="m-row"><span>剧情特写</span>${seg('closeup', [['paint', '绘卷'], ['scene', '三维']])}</div>
      <div class="m-row"><span>完整故事对白速度</span>${seg('textSpeed', [[0.75, '慢'], [1, '中'], [1.5, '快']])}</div>
      <div class="m-row"><span>声音</span>${seg('muted', [[false, '开'], [true, '关']])}</div>
      <div class="m-actions"><button class="btn primary" data-a="back">返回</button></div></div>`, { dim: true });
    m.querySelectorAll('.seg button').forEach((b) => b.onclick = () => {
      const k = b.dataset.k; let v = b.dataset.v;
      if (k === 'textSpeed') v = Number(v);
      if (k === 'muted') v = v === 'true';
      s[k] = v; ui.saveSettings();
      if (k === 'quality') stage.setQuality(v);
      if (k === 'closeup') ui.panels.show(ui.panels.key, v === 'paint');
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
        <div class="k-mono">PAUSED · ${game.breach ? '闯帐' : esc(actName[game.state.checkpoint] || '')}</div><div class="m-h">暂停</div>
        <div class="m-actions col">
          <button class="btn primary" data-a="resume">继续</button>
          ${game.breach ? '' : '<button class="btn" data-a="journal">手记</button>'}
          <button class="btn" data-a="keys">操作</button>
          <button class="btn" data-a="set">设置</button>
          <button class="btn" data-a="quit">回到扉页</button>
          ${hall}
        </div></div>`, { dim: true });
      m.querySelector('[data-a="resume"]').onclick = () => pause(false);
      m.querySelector('[data-a="journal"]')?.addEventListener('click', () => journal(() => { game.paused = false; pause(true); }));
      m.querySelector('[data-a="keys"]').onclick = () => keys(() => { game.paused = false; pause(true); });
      m.querySelector('[data-a="set"]').onclick = () => settings(() => { game.paused = false; pause(true); });
      m.querySelector('[data-a="quit"]').onclick = returnToTitle;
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
    if (e.code === 'Tab' && !game.breach) { e.preventDefault(); if (!game.paused) { pause(true); journal(() => pause(false)); } }
  });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing && game.player.enabled && !game.paused && !ui.choiceResolve) pause(true); });
  ui.touch.querySelector('[data-k="pause"]').addEventListener('click', () => pause(true));

  // ------------------------------------------------------------------ play
  let playing = false;
  async function startBreach() {
    if (playing) return;
    ui.closeMenu(); audio.start(); playing = true;
    ui.touchMode(game.input.touch);
    const result = await runBreach(game);
    playing = false; game.player.enabled = false; game.input.wantLock = false;
    game.input.releaseLock(); ui.touchMode(false); ui.showHud(false);
    const m = ui.menu(`<div class="breach-result">
      <div class="m-eyebrow">开卷 · 鸿门</div>
      <h1>${result.won ? '此迫矣。' : '再进一步。'}</h1>
      <p>${result.won ? '臣请入，与之同命。' : '贴近卫士，等他举戟，再侧盾撞开。'}</p>
      <div class="breach-result-note">${result.won ? '你已闯过军门。故事才刚刚开始。' : '帐内的剑舞，还没有停。'}</div>
      <div class="m-actions"><button class="btn primary" data-a="replay">${result.won ? '再闯一次' : '重试'}</button><button class="btn" data-a="title">返回扉页</button>${hall}</div>
      <div class="m-note">本次 ${result.seconds} 秒 · 短篇体验不影响完整故事存档</div>
    </div>`);
    m.querySelector('[data-a="replay"]').onclick = () => { const u = new URL(location.href); u.searchParams.set('scene', 'breach'); u.searchParams.set('play', '1'); location.href = u.href; };
    m.querySelector('[data-a="title"]').onclick = returnToTitle;
    m.querySelector('.btn.primary').focus();
  }
  async function start(from, state) {
    if (playing) return;
    game.breachDetail.group.visible = false;
    game.systems.delete(game.breachDetail);
    game.systems.delete(game.breachGrounding);
    game.breachLights.visible = false;
    game.actors.forEach((a) => { a.group.visible = true; a.path = null; a.lookAt = null; a.stop(0.01); a.stance = 'stand'; a.sitW = 0; a.fall = 0; });
    game.patrolMen.forEach((a) => { a.group.visible = false; });
    ui.comms.querySelector('.comms-skip').style.visibility = '';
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
          ${hall}
        </div>
      </div>`);
    m.querySelector('[data-a="again"]').onclick = () => { try { localStorage.setItem('hongmen-autostart', '1'); } catch { /* */ } location.reload(); };
    m.querySelector('[data-a="title"]').onclick = returnToTitle;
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
  if (createTide && params.get('scene') === 'trials') startTrials();
  else if (params.get('scene') === 'breach' && params.get('play') === '1') startBreach();
  else if (jump && ORDER.includes(jump)) {
    let st = S.newState();
    for (const c of (params.get('clues') || '').split(',').filter(Boolean)) st = S.addClue(st, c);
    start(jump, st);
  } else if (autostart) start('arrive', S.newState());
  else title();
}
