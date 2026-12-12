import { actor } from './actors.js';
import { prop } from './props.js';

export { actor };

const people = new Set(['king', 'scribe', 'elder']);
const large = new Set(['boat', 'tree', 'gate']);

export function drawTarget({ name, kind, item }, place) {
  if (people.has(kind)) return { sprite: actor(kind), person: true };
  let drawing = kind;
  if (kind === 'tree' && item) drawing = 'vine';
  else if (kind === 'tree' && name.includes('桃')) drawing = 'peach';
  if (kind === 'console' && ['radio', 'pier'].includes(place)) drawing = 'ship-radio';
  return { sprite: prop(drawing), person: false, large: large.has(kind) };
}
