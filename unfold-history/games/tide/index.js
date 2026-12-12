import { Escape } from '../../src/trials/escape.js';

const root = document.querySelector('#app');
root.replaceChildren();
const quality = new URLSearchParams(location.search).get('q') || (matchMedia('(pointer: coarse)').matches ? 'fast' : 'high');
// Escape owns its canvas, input and resize listeners. No other world is running.
const game = new Escape({ root, quality, onExit: () => location.assign('../../') });

// Intro, pause and ending all recreate the overlay and its exit action.
function labelExit() {
  const exit = game.overlay.querySelector('[data-leave]');
  if (exit) exit.textContent = '回到游戏大厅';
}
labelExit();
new MutationObserver(labelExit).observe(game.overlay, { childList: true });

let last = performance.now();
function frame(now) {
  game.render(Math.min(0.05, (now - last) / 1000));
  last = now;
  requestAnimationFrame(frame);
}
if (game.world) requestAnimationFrame(frame);
