import { icon, escape } from '@gamify/engine/browser';
import { seal } from '../history/brand.js';
import { artworks } from '../history/runtime.js';

function cover({ id, title, description, art, role, endings }) {
  const picture = artworks.includes(art) ? art : 'valley';
  return `<li>
    <a class="cover ${picture}" href="./games/${escape(encodeURIComponent(id))}/" data-game="${escape(id)}">
      <div class="painting" aria-hidden="true"></div>
      <div class="caption">
        <h3>${escape(title)}</h3>
        <p>${escape(description)}</p>
        <div class="details">
          ${role ? `<span>${icon('book')}${escape(role)}</span>` : ''}
          ${endings ? `<span>${icon('route')}${escape(endings)} 种结局</span>` : ''}
          <strong>进入${icon('arrow')}</strong>
        </div>
      </div>
    </a>
  </li>`;
}

function shelf(games, type, label, glyph) {
  const entries = games.filter(game => game.type === type);
  if (!entries.length) return '';
  return `<section class="${type}" aria-labelledby="${type}-title">
    <h2 id="${type}-title">${icon(glyph)}${label}</h2>
    <ul>${entries.map(cover).join('')}</ul>
  </section>`;
}

export function renderHall(games) {
  return `<main class="hall">
    <header>
      <div class="mast">${seal}游戏大厅</div>
      <a class="create" href="./studio/">${icon('pen')}创作工坊</a>
      <h1>开卷入戏</h1>
      <p>选一段故事，<span>走出自己的结局。</span></p>
    </header>
    ${shelf(games, 'story', '画境冒险', 'scroll')}
    ${shelf(games, 'custom', '三维探索', 'book')}
  </main>`;
}
