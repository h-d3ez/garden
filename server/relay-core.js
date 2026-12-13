'use strict';
/* Transport-independent room relay. It only forwards messages between the sockets of one room;
   all game rules live in the host player's browser. A "bus" links server instances together. */
const ROOM = /^[A-Z0-9]{4,8}$/, ID = /^[a-z0-9]{6,24}$/;
const MAX_BYTES = 64 * 1024, MAX_PER_ROOM = 6, MAX_PER_SECOND = 120;

/* In-process only: fine for one server process (local play, Render, Fly, a VPS). */
const memoryBus = () => ({ kind: 'memory', publish() {}, subscribe() {}, unsubscribe() {} });

/* Redis pub/sub: needed when two players can land on different instances (Vercel).
   `pub` and `sub` are two connected node-redis (v4+) clients. */
function redisBus(pub, sub) {
  const channel = room => 'lg:room:' + room;
  const quiet = p => Promise.resolve(p).catch(e => console.error('redis:', e.message));
  return {
    kind: 'redis',
    publish: (room, envelope) => quiet(pub.publish(channel(room), envelope)),
    subscribe: (room, fn) => quiet(sub.subscribe(channel(room), fn)),
    unsubscribe: room => quiet(sub.unsubscribe(channel(room)))
  };
}

function createRelay(bus = memoryBus(), { clock = Date.now } = {}) {
  const rooms = new Map();
  const instance = Math.random().toString(36).slice(2, 10);
  let serial = 0;
  const deliver = (room, text, exceptKey) => { for (const c of rooms.get(room) || []) if (c.key !== exceptKey) { try { c.socket.send(text); } catch (e) { /* closing */ } } };

  /* socket: { send(string), close(code) }. Returns handlers, or null if refused. */
  function connect(socket, room, id) {
    if (!ROOM.test(room || '') || !ID.test(id || '')) { socket.close(4000); return null; }
    let set = rooms.get(room);
    if (!set) {
      rooms.set(room, set = new Set());
      bus.subscribe(room, envelope => { try { const e = JSON.parse(envelope); if (e.i !== instance) deliver(room, e.m); } catch (x) { /* ignore */ } });
    }
    for (const c of set) if (c.id === id) { set.delete(c); c.socket.close(4001); } // same player reconnecting
    if (set.size >= MAX_PER_ROOM) { socket.close(4002); return null; }
    const conn = { socket, id, key: ++serial, second: 0, count: 0 };
    set.add(conn);
    socket.send(JSON.stringify({ t: 'relay', bus: bus.kind }));
    return {
      message(text) {
        if (typeof text !== 'string' || text.length > MAX_BYTES) return;
        const now = Math.floor(clock() / 1000);
        if (now !== conn.second) { conn.second = now; conn.count = 0; }
        if (++conn.count > MAX_PER_SECOND) return;
        try { const m = JSON.parse(text); if (!m || m.from !== id) return; } catch (e) { return; } // no impersonating other sockets
        deliver(room, text, conn.key);
        bus.publish(room, JSON.stringify({ i: instance, m: text }));
      },
      close() {
        set.delete(conn);
        if (!set.size && rooms.get(room) === set) { rooms.delete(room); bus.unsubscribe(room); }
      }
    };
  }

  /* Shared wiring for any server object that emits ws-style 'message' / 'close' events. */
  function accept(ws, url) {
    const q = new URL(url, 'http://x').searchParams;
    const h = connect({ send: s => ws.send(s), close: code => ws.close(code) }, q.get('room'), q.get('id'));
    if (!h) return;
    ws.on('message', data => h.message(String(data)));
    ws.on('close', () => h.close());
    ws.on('error', () => h.close());
  }
  return { connect, accept, rooms };
}
module.exports = { createRelay, memoryBus, redisBus, MAX_BYTES };
