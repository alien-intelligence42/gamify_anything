// Game-level validation. These are player practice results, not AI benchmark scores.
export const PROGRESS_KEY = 'gamify-trials-v1';

export function normalizeNumber(value) {
  const text = String(value ?? '').normalize('NFKC').trim();
  if (!text || text.length > 100 || !/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) return null;
  const clean = text.replaceAll(',', '');
  const negative = clean.startsWith('-');
  const [whole, fraction = ''] = clean.replace(/^[+-]/, '').split('.');
  const digits = BigInt(whole + fraction).toString();
  if (digits === '0') return '0';
  const padded = digits.padStart(fraction.length + 1, '0');
  const split = padded.length - fraction.length;
  const canonical = fraction.length ? `${padded.slice(0, split)}.${padded.slice(split)}`.replace(/0+$/, '').replace(/\.$/, '') : padded;
  return (negative ? '-' : '') + canonical;
}

export function judgeNumber(answer, expected) {
  const actual = normalizeNumber(answer), target = normalizeNumber(expected);
  return actual !== null && target !== null && actual === target;
}

export function judgeGrid(actual, expected) {
  return Array.isArray(actual) && Array.isArray(expected) && expected.length > 0 && actual.length === expected.length
    && expected.every((row, r) => Array.isArray(row) && row.length > 0 && Array.isArray(actual[r]) && actual[r].length === row.length
      && row.every((color, c) => Number.isInteger(actual[r][c]) && actual[r][c] >= 0 && actual[r][c] <= 9 && actual[r][c] === color));
}

export function blankGrid(rows, cols) {
  if (![rows, cols].every(n => Number.isInteger(n) && n >= 1 && n <= 12)) throw new Error('Grid dimensions must be 1–12.');
  return Array.from({ length: rows }, () => Array(cols).fill(0));
}

export function readProgress(storage, ids) {
  const result = { version: 1, solved: [], attempts: {} };
  try {
    const parsed = JSON.parse(storage.getItem(PROGRESS_KEY));
    if (parsed?.version !== 1) return result;
    const allowed = new Set(ids);
    result.solved = [...new Set((Array.isArray(parsed.solved) ? parsed.solved : []).filter(id => allowed.has(id)))];
    for (const id of ids) {
      const n = parsed.attempts?.[id];
      if (Number.isSafeInteger(n) && n >= 0 && n <= 99999) result.attempts[id] = n;
    }
  } catch { /* Storage can be unavailable in private/file browser contexts. */ }
  return result;
}

export function recordAttempt(progress, id, correct) {
  return { version: 1,
    solved: correct ? [...new Set([...progress.solved, id])] : [...progress.solved],
    attempts: { ...progress.attempts, [id]: Math.min(99999, (progress.attempts[id] || 0) + 1) },
  };
}

export function saveProgress(storage, progress) {
  try { storage.setItem(PROGRESS_KEY, JSON.stringify(progress)); return true; } catch { return false; }
}
