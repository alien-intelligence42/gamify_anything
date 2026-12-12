import { current, choose, rewind } from './game.js';
import { icon } from './art.js';
import { escape, chapterLabel } from './chrome.js';

export const count = book => book.story.nodes.filter(n => !n.choices.length).length;

// The host supplies its own navigation, artwork and persistence. No title,
// browser route or storage key is hard-coded in the renderer.
export function createReader(app, { dialog, modal, playTone }) {
  const reader = app.querySelector('.reader');
  let book, settings, lastTap = -Infinity;

  function showGame() {
    reader.hidden = false;
    app.classList.add('in-play');
    const { story } = book;
    const { node, steps } = current(book);
    const ended = !node.choices.length;
    const status = settings.persist(book);
    const part = ended ? '结局' : chapterLabel(steps.length);
    document.title = story.title + ' · ' + node.title + ' | 开卷';
    reader.innerHTML = `
      <div class="game-links">
        ${settings.links}
        <button data-do="path">${icon('route')}足迹</button>
      </div>
      <article class="chapter art-${settings.art}">
        <header class="banner">
          <div class="picture"></div>
          <div class="intro">
            <span>你是 · ${escape(story.role)}</span>
            <h1>${escape(story.title)}</h1>
            <p>${escape(story.goal)}</p>
          </div>
        </header>
        <section class="narrative">
          <h2 tabindex="-1"><small>${part}</small>${escape(node.title)}</h2>
          ${steps.length ? `<p class="result">${escape(steps.at(-1).action.effect)}</p>` : ''}
          <p class="scene-text">${escape(node.text)}</p>
          ${ended ? `<div class="end-actions">
            <p>已解锁 ${book.found.length} / ${count(book)} 个结局</p>
            <button class="primary" data-do="again">再玩一次${icon('arrow')}</button>
            ${settings.ending || ''}
          </div>` : `<div class="choices">${node.choices.map(({ label }, i) =>
            `<button data-choice="${i}"><b>${'甲乙丙'[i]}</b><span>${escape(label)}</span>${icon('link')}</button>`).join('')}</div>`}
        </section>
      </article>
      <div class="game-footer">
        <button data-do="undo" ${steps.length ? '' : 'disabled'}>${icon('undo')}上一步</button>
        <span>${escape(status)}</span>
      </div>`;
    app.scrollTop = 0;
    reader.querySelector('h2').focus({ preventScroll: true });
    playTone(ended);
  }

  function pathModal() {
    const { steps, node } = current(book);
    modal('故事足迹', `<p class="hint">选中走过的场景，回到那一次抉择。已解锁的结局会保留。</p>
      <ol class="trail">${steps.map(({node:n, action}, i) =>
        `<li><button data-step="${i}">${escape(n.title)}<small>${escape(action.label)}</small></button></li>`).join('')}
        <li>${escape(node.title)} · 此刻</li></ol>
      <h3>已解锁结局 · ${book.found.length} / ${count(book)}</h3>
      <p class="hint">${book.found.map(i => escape(book.story.nodes[i].title)).join('、') || '走到故事末尾，揭晓你的第一个结局。'}</p>`);
  }

  function pick(index) {
    const now = performance.now();
    if (now - lastTap < 280 || !choose(book, index)) return;
    lastTap = now;
    showGame();
  }

  app.addEventListener('click', e => {
    if (!book) return;
    const el = e.target.closest('button');
    if (!el) return;
    const { step, choice, do: action } = el.dataset;
    if (el.closest('dialog') === dialog && step !== undefined) {
      dialog.close();
      if (rewind(book, Number(step))) showGame();
      return;
    }
    if (!reader.contains(el)) return;
    if (choice !== undefined) return pick(Number(choice));
    if (action === 'path') pathModal();
    if (action === 'again' && rewind(book)) showGame();
    if (action === 'undo' && rewind(book, book.path.length - 1)) showGame();
  });
  document.addEventListener('keydown', e => {
    if (!book || dialog.open || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['1', '2', '3'].includes(e.key)) pick(Number(e.key) - 1);
  });

  return {
    open(session, options) {
      book = session;
      settings = options;
      lastTap = -Infinity;
      showGame();
    },
    close() {
      book = null;
      reader.hidden = true;
      reader.replaceChildren();
      app.classList.remove('in-play');
    },
  };
}
