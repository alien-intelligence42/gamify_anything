// Save only state that can be replayed against this revision. Callers own the
// key, so several projects can share one origin without sharing progress.
export function createSaveSlot(key, revision, storage) {
  const store = () => storage ?? globalThis.localStorage;
  return {
    load() {
      try {
        const progress = JSON.parse(store().getItem(key));
        return progress?.revision === revision ? progress : null;
      } catch { return null; }
    },
    save({ path, found, itemAt }) {
      try {
        store().setItem(key, JSON.stringify({ revision, path, found, itemAt }));
        return true;
      } catch { return false; }
    },
  };
}
