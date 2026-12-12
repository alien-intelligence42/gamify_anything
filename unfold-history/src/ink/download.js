import { graph } from '../history/runtime.js';

// Export only the public game graph and immutable, bundled application code.
// Rebuilding from a clean shell avoids copying drafts or other books from DOM.
export function downloadEdition(story) {
  const plot = graph(story);
  const data = JSON.stringify(plot).replaceAll('<', '\\u003c');
  const bundle = document.getElementById('kaijuan-app').textContent;
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>开卷</title><link rel="icon" href="data:,"><style>body{margin:0;background:#f9edda}</style></head>
<body><div id="app"></div>
<script type="application/json" id="edition">${data}</script>
<script id="kaijuan-app">${bundle}</script></body></html>`;
  download(new Blob([html], { type: 'text/html;charset=utf-8' }), plot.title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_') + ' · 开卷.html');
}

export function downloadPack(pack) {
  download(new Blob([JSON.stringify(pack, null, 2) + '\n'], { type: 'application/json' }), 'game.json');
}

function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
