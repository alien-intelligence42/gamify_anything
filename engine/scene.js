// Snapshot the application's allowed resource IDs. Each result is a fresh
// projection of known fields, safe to publish without editor-only metadata.
export function createSceneData({ places = [], heroes = [], weather = [], characters = [], props = [] } = {}) {
  const fields = {
    place: new Set(places),
    hero: new Set(heroes),
    weather: new Set(weather),
  };
  const people = new Set(characters);
  const kinds = new Set([...people, ...props]);
  const validObject = t => typeof t?.kind === 'string' && kinds.has(t.kind) &&
    typeof t.name === 'string' && /^[\p{L}\p{N}· -]{1,6}$/u.test(t.name) && t.name.trim().length > 0;

  return function sceneData(scene, count) {
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return null;
    const data = {};
    for (const [key, allowed] of Object.entries(fields)) {
      const value = scene[key];
      if (value === undefined) continue;
      if (typeof value !== 'string' || !allowed.has(value)) return null;
      data[key] = value;
    }
    const { targets, item } = scene;
    if (targets !== undefined) {
      if (!Array.isArray(targets) || targets.length !== count) return null;
      data.targets = [];
      for (const t of targets) {
        if (!validObject(t) || data.targets.some(other => other.name === t.name.trim())) return null;
        data.targets.push({ name: t.name.trim(), kind: t.kind });
      }
    }
    if (item !== undefined) {
      if (!validObject(item) || people.has(item.kind)) return null;
      const { name, kind, note, unlock } = item;
      if (typeof note !== 'string' || !note.trim() || [...note].length > 70 || /[<>]/.test(note) ||
          !Number.isInteger(unlock) || unlock < 0 || unlock >= count) return null;
      data.item = { name: name.trim(), kind, note: note.trim(), unlock };
    }
    return Object.keys(data).length ? data : null;
  };
}
