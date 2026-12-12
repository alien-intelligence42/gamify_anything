import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
};

// Only serve explicitly mounted directories. Use the most specific prefix so
// an unbundled example can import the engine without exposing the repository.
export async function preview({ port, mounts, routes = {} }) {
  const roots = await Promise.all(Object.entries(mounts).map(async ([url, dir]) => {
    if (!url.startsWith('/') || !url.endsWith('/')) throw Error('Use a directory URL for each mount');
    return [url, await realpath(dir)];
  }));
  roots.sort(([a], [b]) => b.length - a.length);
  const server = createServer({ requestTimeout: 15_000, headersTimeout: 15_000 }, async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (Object.hasOwn(routes, path)) return await routes[path](req, res);
      if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
      const match = roots.find(([prefix]) => path.startsWith(prefix));
      if (!match) return res.writeHead(404).end();
      const [prefix, dir] = match;
      const name = path.slice(prefix.length) + (path.endsWith('/') ? 'index.html' : '');
      const file = await realpath(resolve(dir, name));
      if (!file.startsWith(dir + sep)) return res.writeHead(404).end();
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  return server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port + '/'));
}
