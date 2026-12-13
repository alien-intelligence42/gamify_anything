// Keep the editor and story reader independent of WebGL, pointer lock and
// the 3D game's keyboard shortcuts. esbuild embeds both paths in the file.
const query = new URLSearchParams(location.search);
const legacy = !document.getElementById('edition') && (['hongmen', 'trials', 'breach'].includes(query.get('scene')) ||
  ['q', 'act', 'auto'].some(k => query.has(k)));

if (legacy) {
  document.title = query.get('scene') === 'trials' ? '退潮之前' : '鸿门';
  // The double-click edition can switch worlds without leaving its file.
  Promise.all([import('./main.js'), import('./trials/escape.js')])
    .then(([{ startHongmen }, { Escape }]) => startHongmen({ createTide: options => new Escape(options) }));
} else {
  import('./ink/studio.js');
}
