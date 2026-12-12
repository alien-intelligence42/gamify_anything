import { icon } from './art.js';

export const escape = value => String(value).replace(/[&<>"']/g, char => '&#' + char.charCodeAt(0) + ';');
// A published story can span up to 999 choices.
export function chapterLabel(depth) {
  const n = depth + 1, digits = '零一二三四五六七八九';
  const hundreds = Math.floor(n / 100), tens = Math.floor(n / 10) % 10, ones = n % 10;
  let label = hundreds ? digits[hundreds] + '百' : '';
  if (tens) label += (tens === 1 && !hundreds ? '' : digits[tens]) + '十';
  else if (hundreds && ones) label += '零';
  return '第' + label + (ones ? digits[ones] : '') + '幕';
}
export const button = (action, label, glyph) => `<button type="button" data-do="${escape(action)}" aria-label="${escape(label)}" title="${escape(label)}">${icon(glyph)}</button>`;

export function setupChrome(app, { soundKey = 'game-sound' } = {}) {
  const $ = selector => app.querySelector(selector);
  const dialog = $('dialog');
  let sound = true, audio;
  try { sound = localStorage.getItem(soundKey) !== 'off'; } catch { /* session only */ }

  function playTone(end = false) {
    if (!sound || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      const now = audio.currentTime;
      for (const [i, hz] of (end ? [392, 493.9, 587.3, 784] : [523.25, 784]).entries()) {
        const osc = audio.createOscillator(), gain = audio.createGain();
        const start = now + i * (end ? .13 : .065);
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(.045 / (i + 1), start + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, start + 1.15);
        osc.connect(gain).connect(audio.destination);
        osc.start(start); osc.stop(start + 1.2);
      }
    } catch { /* audio is optional */ }
  }

  function setSound() {
    const el = $('[data-do="sound"]');
    if (!el) return;
    el.title = sound ? '关闭音效' : '开启音效';
    el.setAttribute('aria-label', el.title);
    el.innerHTML = icon(sound ? 'sound' : 'mute');
  }
  setSound();

  function modal(title, content) {
    dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${escape(title)}</h2>${button('close', '关闭', 'close')}</div>${content}`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
  });

  app.addEventListener('click', e => {
    const action = e.target.closest('button')?.dataset.do;
    if (action === 'close') dialog.close();
    if (action === 'sound') {
      sound = !sound;
      try { localStorage.setItem(soundKey, sound ? 'on' : 'off'); } catch { /* session only */ }
      setSound(); playTone();
    }
  });
  return { dialog, modal, playTone };
}
