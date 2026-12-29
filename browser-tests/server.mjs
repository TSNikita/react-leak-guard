import { createServer } from 'node:http';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer } from 'ws';
const vite = await createViteServer({ root: 'browser-tests/fixture', configFile: false, server: { middlewareMode: true }, appType: 'spa' });
const server = createServer((req, res) => {
  if (req.url === '/stream') { res.writeHead(200, {'content-type':'text/plain'}); res.write('first'); const timer = setTimeout(() => res.end('last'), 30000); req.on('close', () => clearTimeout(timer)); return; }
  vite.middlewares(req, res);
});
const sockets = new WebSocketServer({ server });
sockets.on('connection', socket => socket.send('connected'));
server.listen(18766, '127.0.0.1', () => console.log('Browser test server ready'));
