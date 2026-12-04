'use strict';
/* Local server, no dependencies:  node build.js && node server/dev.js
   Serves dist/ and the relay at /api/ws. Other devices on your Wi-Fi can use your computer's IP. */
const http = require('http'), fs = require('fs'), path = require('path');
const { createRelay } = require('./relay-core');
const { upgrade } = require('./mini-ws');

function start(port = Number(process.env.PORT) || 8787) {
  const relay = createRelay(), dist = path.join(__dirname, '..', 'dist');
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname;
    const file = p === '/' ? 'index.html' : p === '/liqahs-garden.html' ? 'liqahs-garden.html' : null;
    if (!file) { res.writeHead(404); return res.end('Not found'); }
    fs.readFile(path.join(dist, file), (e, d) => { if (e) { res.writeHead(500); return res.end('Run: node build.js'); } res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(d); });
  });
  server.on('upgrade', (req, socket) => {
    if (new URL(req.url, 'http://x').pathname !== '/api/ws') return socket.destroy();
    const ws = upgrade(req, socket); if (ws) relay.accept(ws, req.url);
  });
  return new Promise(done => server.listen(port, () => done(server)));
}
if (require.main === module) start().then(s => console.log('Liqah’s Garden on http://localhost:' + s.address().port));
module.exports = { start };
