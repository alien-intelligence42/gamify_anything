// Keep the editor and story reader independent of WebGL, pointer lock and
// the 3D game's keyboard shortcuts. esbuild embeds both paths in the file.
const query = new URLSearchParams(location.search);
const legacy = !document.getElementById('edition') && (['hongmen', 'trials', 'breach'].includes(query.get('scene')) ||
  ['q', 'act', 'auto'].some(k => query.has(k)));

if (legacy) {
  document.title = query.get('scene') === 'trials' ? '退潮之前' : '鸿门';
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;700;900&family=Noto+Sans+SC:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap';
  document.head.append(fonts);
  // The double-click edition can switch worlds without leaving its file.
  Promise.all([import('./main.js'), import('./trials/escape.js')])
    .then(([{ startHongmen }, { Escape }]) => startHongmen({ createTide: options => new Escape(options) }));
} else {
  import('./ink/studio.js');
}
