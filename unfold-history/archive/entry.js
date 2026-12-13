// Local archive only. Keep the original query parameters for benchmark runs.
const query = new URLSearchParams(location.search);
const legacy = ['hongmen', 'trials', 'breach'].includes(query.get('scene')) ||
  ['q', 'act', 'auto'].some(k => query.has(k));

if (legacy) {
  document.title = query.get('scene') === 'trials' ? '退潮之前' : '鸿门';
  Promise.all([import('../src/main.js'), import('../src/trials/escape.js')])
    .then(([{ startHongmen }, { Escape }]) => startHongmen({ createTide: options => new Escape(options) }));
} else {
  import('../src/ink/studio.js');
}
