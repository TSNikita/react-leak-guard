import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer } from 'ws';
const production = process.env.BROWSER_PRODUCTION === '1';
const root = resolve('browser-tests/dist');
const vite = production ? null : await createViteServer({ root: 'browser-tests/fixture', configFile: false, server: { middlewareMode: true }, appType: 'spa' });
const server = createServer(async (req, res) => {
  if (req.url === '/stream') { res.writeHead(200, {'content-type':'text/plain'}); res.write('first'); const timer = setTimeout(() => res.end('last'), 30000); req.on('close', () => clearTimeout(timer)); return; }
  if (vite) return vite.middlewares(req, res);
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = pathname === '/worker.js' ? resolve('browser-tests/fixture/worker.js') : resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (pathname !== '/worker.js' && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  try { const data = await readFile(file); res.writeHead(200, {'content-type': file.endsWith('.html') ? 'text/html' : 'application/javascript'}); res.end(data); }
  catch { res.writeHead(404).end(); }
});
const sockets = new WebSocketServer({ server });
sockets.on('connection', socket => socket.send('connected'));
server.listen(18766, '127.0.0.1', () => console.log('Browser test server ready'));
