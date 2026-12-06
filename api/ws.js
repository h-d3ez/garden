'use strict';
/* Vercel Function serving the room relay at /api/ws (WebSockets, Fluid compute).
   Set REDIS_URL in the Vercel project so players on different instances can meet. */
const http = require('http');
const { WebSocketServer } = require('ws');
const { createRelay, memoryBus, redisBus, MAX_BYTES } = require('../server/relay-core');

async function makeBus() {
  if (!process.env.REDIS_URL) return memoryBus();
  try {
    const { createClient } = require('redis');
    const pub = createClient({ url: process.env.REDIS_URL }), sub = pub.duplicate();
    pub.on('error', e => console.error('redis:', e.message)); sub.on('error', e => console.error('redis:', e.message));
    await Promise.all([pub.connect(), sub.connect()]);
    return redisBus(pub, sub);
  } catch (e) { console.error('Redis unavailable, using memory only:', e.message); return memoryBus(); }
}
const relay = makeBus().then(createRelay);

const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('Liqah’s Garden relay. Connect with a WebSocket.'); });
const wss = new WebSocketServer({ server, maxPayload: MAX_BYTES });
wss.on('connection', (ws, req) => {
  const early = [], hold = d => early.push(d);
  ws.on('message', hold); ws.on('error', () => {});
  relay.then(r => { if (ws.readyState > 1) return; ws.off('message', hold); r.accept(ws, req.url); early.forEach(d => ws.emit('message', d)); });
});
module.exports = server;
