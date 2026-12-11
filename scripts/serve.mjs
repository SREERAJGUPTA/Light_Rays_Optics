import { createServer } from 'node:http';
import { readFile, stat, realpath } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const root = resolve(fileURLToPath(new URL('..', import.meta.url)), option('--dir', '.'));
const port = Number(option('--port', '4173'));
let base = option('--base', '/');
if (!base.startsWith('/')) base = '/' + base;
if (!base.endsWith('/')) base += '/';
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Choose a port between 1 and 65535.');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.md': 'text/plain', '.png': 'image/png', '.txt': 'text/plain' };
const realRoot = await realpath(root);
const server = createServer(async (request, response) => {
  const send = (status, body) => { response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end(body); };
  if (!['GET', 'HEAD'].includes(request.method)) { send(405, 'Method not allowed'); return; }
  try {
    const url = new URL(request.url, 'http://localhost');
    if (base !== '/' && url.pathname === base.slice(0, -1)) { response.writeHead(308, { Location: base }); response.end(); return; }
    if (!url.pathname.startsWith(base)) { send(404, 'Not found'); return; }
    let relative = decodeURIComponent(url.pathname.slice(base.length));
    if (!relative || relative.endsWith('/')) relative += 'index.html';
    const file = resolve(root, relative);
    if (!file.startsWith(root + sep)) { send(403, 'Forbidden'); return; }
    const actual = await realpath(file);
    if (!actual.startsWith(realRoot + sep)) { send(403, 'Forbidden'); return; }
    const info = await stat(actual);
    if (!info.isFile()) { send(404, 'Not found'); return; }
    response.writeHead(200, {
      'Content-Type': (mime[extname(actual)] || 'application/octet-stream') + (['.html', '.css', '.js', '.mjs', '.json', '.md', '.svg', '.txt'].includes(extname(actual)) ? '; charset=utf-8' : ''),
      'Content-Length': info.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') response.end(); else response.end(await readFile(actual));
  } catch { send(404, 'Not found'); }
});
server.listen(port, '127.0.0.1', () => console.log(`The Light Atelier is ready: http://127.0.0.1:${port}${base}`));
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
