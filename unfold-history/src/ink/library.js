import { follow, validateStory, MAX_SOURCE } from '../history/runtime.js';

const key = 'kaijuan-books-v1';

// Recheck imported browser storage at the same boundary as a generated game.
// Broken entries must not make other books inaccessible.
function load() {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]').filter(book => {
      try {
        if (!book.source.trim() || book.source.length > MAX_SOURCE || !Array.isArray(book.path)) return false;
        follow(validateStory(book.story), book.path);
        return Array.isArray(book.found) && book.found.every(i => Number.isInteger(i) && !book.story.nodes[i].choices.length);
      } catch { return false; }
    });
  } catch { return []; }
}

export const books = document.getElementById('edition') ? [] : load();

export function save(book, remove = false) {
  const old = books.indexOf(book);
  if (old >= 0) books.splice(old, 1);
  if (!remove) {
    if (book.mode === 'edition') return false;
    books.unshift(book);
  }
  try {
    localStorage.setItem(key, JSON.stringify(books));
    return true;
  } catch { return false; }
}

export function openBook(source, story, mode) {
  const recent = books.find(b => b.source === source && b.mode === mode && mode !== 'model');
  if (recent) return recent;
  return { source, story, path: [], found: [], mode };
}
