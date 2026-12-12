// The world uses percentages of a single, responsive walkable plane. The host
// supplies a validated scene, story actions and a callback to leave this room.
import { escape } from './chrome.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = x => Math.max(5, Math.min(95, x));
const physicalKeys = ['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'];
const distance = (a, b) => Math.abs(a - b);
const marker = '<i aria-hidden="true"></i>';

function object(target, place, drawTarget) {
  const { name, kind, x, index, item } = target;
  const { sprite, person, large } = drawTarget(target, place);
  return `<button type="button" data-target="${index}" data-kind="${escape(kind)}"
    class="encounter ${person ? 'person pawn' : 'thing'}${large ? ' large' : ''}${item ? ' pickup' : ''}"
    style="left:${x}%" aria-label="${item ? '拾取' : '走近'}${escape(name)}">
    <span class="sprite${person && x > 50 ? ' mirror' : ''}" aria-hidden="true">${sprite}</span>
    <span class="tag">${item ? '<b>+</b>' : ''}${escape(name)}${marker}</span>
  </button>`;
}

// Keep the particles independent of character motion. Short, angled rain,
// drifting petals, pulsing fireflies and distant stars have distinct rhythms.
function atmosphere(type) {
  if (!type || reduced()) return '';
  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({length: type === 'rain' ? 72 : type === 'mist' ? 5 : 36}, () =>
    `<i style="left:${(random() * 100).toFixed(1)}%;top:${(random() * 96).toFixed(1)}%;animation-delay:-${(random() * 18).toFixed(1)}s;--speed:${(.65 + random()).toFixed(2)}"></i>`
  ).join('');
}

export function createStage(root, {
  scene, node, backdrop, actor, drawTarget, pick, playTone = () => {}, paused = () => false, hasItem, collect,
}) {
  const { hero = '', place = '', weather = '', targets = [], item } = scene;
  const stage = root.querySelector('.stage');
  const dock = root.querySelector('.controls');
  const positions = [[], [77], [18, 82], [14, 50, 86]][targets.length];
  const objects = targets.map((t, index) => ({ ...t, index, x: positions[index] }));
  if (item) objects.push({ ...item, index: -1, item: true, x: targets.length === 3 ? 67 : 61 });
  let x = item ? 39 : targets.length === 3 ? 32 : 50;
  let owns = !!item && hasItem;
  const eventScope = new AbortController();
  const on = (elem, event, cb) => elem.addEventListener(event, cb, { signal: eventScope.signal });
  stage.dataset.place = place;
  if (backdrop) stage.style.setProperty('--backdrop', 'url("' + backdrop + '")');
  stage.insertAdjacentHTML('beforeend', `
    <div class="atmosphere ${escape(weather)}" aria-hidden="true">${atmosphere(weather)}</div>
    <div class="walkway choices">
      ${objects.map(t => object(t, place, drawTarget)).join('')}
      <div class="player pawn" data-hero="${escape(hero)}" style="left:${x}%" aria-hidden="true">
        <span class="sprite">${actor(hero)}</span><span class="pointer"></span>
      </div>
    </div>`);
  const pawn = stage.querySelector('.player');
  const buttons = Array.from(stage.querySelectorAll('[data-target]'));
  const target = i => objects.find(t => t.index === i);
  const locked = t => item && !owns && t.index === item.unlock;
  let aim = null, direction = 0, focus = null, chosen = null, last = 0;
  let raf, timer, busy = false, lastPickup = false;
  const available = () => objects.filter(o => !o.item || !owns);

  function label() {
    for (const button of buttons) {
      const t = target(Number(button.dataset.target));
      button.hidden = !!t.item && owns;
      button.classList.toggle('close', focus === t);
      button.classList.toggle('locked', !!locked(t));
      button.setAttribute('aria-pressed', String(focus === t));
    }
    const pocket = root.querySelector('.pocket');
    if (pocket && item) {
      pocket.hidden = !owns;
      pocket.textContent = '已取得 · ' + item.name;
    }
    if (!dock) return;
    if (lastPickup) {
      dock.innerHTML = '<span class="acquired">' + escape(item.note) + '</span>';
    } else if (focus?.item) {
      dock.innerHTML = `<button data-collect><kbd>E</kbd>拾取${escape(item.name)}</button>`;
    } else if (focus && locked(focus)) {
      dock.innerHTML = `<button data-find>需要${escape(item.name)} · 前往拾取 <span>→</span></button>`;
    } else if (focus) {
      dock.innerHTML = `<button data-choice="${focus.index}"><kbd>E</kbd>${escape(node.choices[focus.index].label)}<span>→</span></button>`;
    } else {
      dock.innerHTML = '<span class="directions">点场景移动，走近发光的目标</span><span class="bindings"><kbd>A</kbd><kbd>D</kbd> 移动 <kbd>E</kbd> 互动</span>';
    }
  }
  function reach(t) {
    if (busy || !t || paused() || (t.item && owns)) return;
    if (locked(t)) return approach(target(-1));
    direction = 0;
    aim = null;
    chosen = null;
    busy = true;
    pawn.classList.remove('walking');
    pawn.classList.add('acting');
    pawn.classList.toggle('west', x > t.x);
    stage.classList.add('responding');
    if (t.item) {
      owns = true;
      collect();
      focus = null;
      lastPickup = true;
      label();
      playTone(true);
    } else {
      buttons[t.index].classList.add('used');
    }
    timer = setTimeout(() => {
      if (!t.item) return pick(t.index);
      busy = false;
      pawn.classList.remove('acting');
      stage.classList.remove('responding');
    }, reduced() ? 0 : 420);
  }
  function update(now) {
    raf = 0;
    if (busy) return;
    const dt = Math.min((now - (last || now - 16)) / 1000, .065);
    last = now;
    if (paused()) { stop(); return; }
    const sign = direction || (aim == null ? 0 : Math.sign(aim - x));
    const step = dt * (stage.clientWidth < 600 ? 60 : 44);
    if (sign) pawn.classList.toggle('west', sign < 0);
    if (aim != null && (distance(x, aim) <= step || reduced())) {
      x = aim;
      aim = null;
    } else x = clamp(x + sign * step);
    pawn.style.left = x + '%';
    const moving = !!direction || aim != null;
    pawn.classList.toggle('walking', moving);
    const near = available().filter(t => distance(x, t.x) <= 14)
      .sort((a, b) => distance(x, a.x) - distance(x, b.x))[0];
    const next = (!moving && chosen) || (aim == null && near) || null;
    if (next !== focus || (lastPickup && sign)) {
      focus = next;
      lastPickup = false;
      label();
    }
    if (!moving) {
      if (focus) pawn.classList.toggle('west', x > focus.x);
      const auto = chosen?.item && chosen === focus;
      chosen = null;
      if (auto) reach(focus);
      return;
    }
    raf = requestAnimationFrame(update);
  }
  function run() {
    if (!raf) { last = 0; raf = requestAnimationFrame(update); }
  }
  function approach(t) {
    if (!t || busy || paused() || (t.item && owns)) return;
    if (focus === t && aim == null) return reach(t);
    chosen = t;
    direction = 0;
    // Always stand to the inside of outer targets; leave room for the actor.
    const fromLeft = t.x >= 80 || (t.x > 20 && x <= t.x);
    aim = clamp(t.x + (fromLeft ? -1 : 1) * (stage.clientWidth < 600 ? 12 : 8));
    run();
  }
  function stop() {
    direction = 0;
    aim = chosen = null;
    pawn.classList.remove('walking');
  }

  on(stage, 'click', e => {
    if (busy || paused()) return;
    const el = e.target.closest('button');
    if (el) {
      if (el.hasAttribute('data-target')) approach(target(Number(el.dataset.target)));
      return;
    }
    const bounds = stage.getBoundingClientRect();
    direction = 0;
    chosen = null;
    aim = clamp((e.clientX - bounds.left) / bounds.width * 100);
    run();
  });
  if (dock) on(dock, 'click', e => {
    const el = e.target.closest('button');
    if (!el) return;
    if (el.hasAttribute('data-find')) approach(target(-1));
    else reach(focus);
  });
  on(window, 'blur', stop);
  on(document, 'keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || paused() || busy) return;
    if (e.target.isContentEditable || e.target.matches?.('input, textarea, select')) return;
    if (physicalKeys.includes(e.key)) {
      e.preventDefault();
      aim = chosen = null;
      direction = ['ArrowLeft', 'a', 'A'].includes(e.key) ? -1 : 1;
      run();
    } else if (!e.repeat && ['e', 'E'].includes(e.key)) {
      reach(focus);
    } else if (!e.repeat && ['1','2','3'].includes(e.key)) {
      approach(target(Number(e.key) - 1));
    }
  });
  on(document, 'keyup', e => {
    if (physicalKeys.includes(e.key) && direction) { direction = 0; run(); }
  });
  label();
  return () => {
    if (eventScope.signal.aborted) return;
    eventScope.abort();
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    stage.querySelector('.walkway')?.remove();
    stage.querySelector('.atmosphere')?.remove();
    if (backdrop) stage.style.removeProperty('--backdrop');
    stage.classList.remove('responding');
  };
}
