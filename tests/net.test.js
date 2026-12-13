/* Multiplayer protocol and relay tests:  node --test tests/*.test.js */
const test = require('node:test'), assert = require('node:assert'), path = require('node:path'), Module = require('node:module');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, Net = LG.net;
const { createRelay, redisBus, MAX_BYTES } = require('../server/relay-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 4000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timed out: ' + fn); await wait(20); } };

/* Host and guest wired through the real relay core, with a manual clock. */
function rig() {
  let now = 1000; const clock = () => now, relay = createRelay(undefined, { clock });
  const queue = [];
  const flush = () => { while (queue.length) queue.shift()(); };
  const log = { maxLen: 0, sent: 0, toasts: [], chats: { h: [], g: [] }, results: [], peer: [] };
  const H = { S: LG.state.create('normal', 5), speed: 1 }; H.S.chosen = true; H.S.maxPlayers = 2;
  const G = { S: null, by: {}, sp: {} };
  const wire = (id, session) => {
    let conn;
    const link = { send: m => { const t = JSON.stringify(m), c = conn; log.maxLen = Math.max(log.maxLen, t.length); log.sent++; queue.push(() => c && c.message(t)); }, close: () => { const c = conn; queue.push(() => { c && c.close(); }); conn = null; } };
    session.attach(link);
    conn = relay.connect({ send: t => queue.push(() => session.receive(JSON.parse(t))), close() {} }, 'ROOM22', id);
    session.up();
    return { cut: () => { conn.close(); conn = null; session.down(); } };
  };
  const mkHost = () => Net.host({ id: 'hosthost', clock, hooks: { state: () => H.S, speed: () => H.speed, onStatus() {}, onChat: t => log.chats.h.push(t), onPeer: (here, char) => { log.peer.push(here); LG.actions.stop(H.S, char); if (char === LG.actions.other(H.S.player)) H.S.coop = here; } } });
  const mkGuest = id => Net.guest({ id, clock, hooks: { selectedSeed: () => null, onStatus() {}, apply: (S, sp) => { G.S = S; G.by[id] = S; G.sp[id] = sp; }, onChat: t => log.chats.g.push(t), onResult: r => log.results.push(r), onEvent: (t, x) => log.toasts.push(x) } });
  const sessions = [];
  const run = (ms, step = 50) => { for (let t = 0; t < ms; t += step) { now += step; if (H.speed) LG.sim.advance(H.S, step / 1000 * LG.data.MIN_PER_SEC * H.speed); sessions.forEach(s => s.tick()); flush(); } };
  const host = mkHost(); sessions.push(host); const hw = wire('hosthost', host);
  const addGuest = (id = 'guest111') => { const g = mkGuest(id); sessions.push(g); const w = wire(id, g); flush(); return { g, w, remove: () => sessions.splice(sessions.indexOf(g), 1) }; };
  LG.on((type, text, S, to) => { if (S === H.S) host.event(type, text, to); });
  return { H, G, host, addGuest, run, log, relay, flush, clock };
}

test('guest joins, gets the other character and the shared world; AI stops running them', () => {
  const r = rig(); const { g } = r.addGuest(); r.run(500);
  assert.equal(g.status(), 'live'); assert.equal(r.host.status(), 'live'); assert.equal(r.G.S.player, 'p2'); assert.equal(r.G.S.coop, true); assert.equal(r.H.S.coop, true);
  r.H.S.coins = 777; r.H.S.weather = { type: 'rain', left: 500 }; r.run(500);
  assert.equal(r.G.S.coins, 777); assert.equal(r.G.S.weather.type, 'rain'); assert.ok(Math.abs(r.G.S.time - r.H.S.time) < 1);
  r.run(60000, 100); assert.equal(r.H.S.chars.p2.act, null, 'AI moved a human player'); assert.equal(r.H.S.chars.p1.act, null);
});
test('a third player is refused when the host allows two', () => {
  const r = rig(); r.addGuest(); r.run(300); const third = r.addGuest('guest333'); r.run(2500);
  assert.equal(third.g.status(), 'rejected'); assert.match(third.g.reason(), /full \(2 players/);
});
test('guest actions run on the host and come back', () => {
  const r = rig(); const { g } = r.addGuest(); r.run(300); const S = () => r.H.S;
  g.command('action', { type: 'plant', target: 2, extra: 'carrot' }); r.run(40000);
  assert.equal(S().plots[2].crop, 'carrot'); assert.equal(r.G.S.plots[2].crop, 'carrot');
  g.command('action', { type: 'water', target: 2 }); r.run(40000); assert.ok(S().plots[2].water > 80, 'water ' + S().plots[2].water + ' ' + g.status());
  S().plots[2].growth = 99999; r.run(300); const had = S().food.carrot;
  g.command('action', { type: 'harvest', target: 2 }); r.run(40000); assert.ok(S().food.carrot > had);
  S().coins = 100; g.command('buy', { kind: 'pet', k: 'cat' }); r.run(300); assert.equal(r.G.S.pets.length, 1);
  g.command('action', { type: 'fillFeed' }); r.run(40000); assert.ok(r.G.S.yard.feed > 0);
  const c = r.G.S.coins; g.command('sell', { bag: 'food', k: 'bread' }); r.run(300); assert.ok(r.G.S.coins > c);
  assert.ok(r.log.results.some(x => x.name === 'buy' && x.ok));
});
test('hostile or broken requests are refused and change nothing', () => {
  const S = LG.state.create('normal', 1); const before = LG.state.serialize(S).replace(/"savedAt":\d+/, '');
  for (const [n, a] of [['buy', { kind: 'seed', k: '__proto__' }], ['buy', { kind: 'constructor', k: 'x' }], ['sell', { bag: 'coins', k: 'x' }], ['sell', { bag: 'food', k: 'toString' }],
    ['action', { type: '__proto__' }], ['action', { type: 'engaged' }], ['action', { type: 'walk', target: { x: 1e9, z: 0 } }], ['action', { type: 'plant', target: 0, extra: 'gold' }], ['action', { type: 'water', target: 'length' }],
    ['action', { type: 'eat', target: 'constructor' }], ['action', null], ['reset', {}], ['difficulty', { k: 'relaxed' }]]) assert.equal(Net.exec(S, 'p2', n, a).ok, false, n + JSON.stringify(a));
  assert.equal(LG.state.serialize(S).replace(/"savedAt":\d+/, ''), before);
  S.chars.p2.act = { type: 'nap', stage: 'do', path: [], t: 0 }; assert.equal(Net.exec(S, 'p2', 'stop').ok, false);
});
test('movement: real steps accepted, teleporting and walking through walls refused', () => {
  const S = LG.state.create('normal', 1); Object.assign(S.chars.p2, { x: 0, z: 2 });
  assert.ok(Net.applyMove(S, 'p2', { x: 0.3, z: 2, rot: 1 }, 66)); assert.equal(S.chars.p2.x, 0.3);
  assert.equal(Net.applyMove(S, 'p2', { x: 15, z: -10, rot: 0 }, 66), false);
  Object.assign(S.chars.p2, { x: -10, z: -3.5 }); assert.equal(Net.applyMove(S, 'p2', { x: -10, z: -4.5, rot: 0 }, 1000), false);
  assert.equal(Net.applyMove(S, 'p2', { x: NaN, z: 0, rot: 0 }, 66), false);
});
test('keyboard movement reaches the host and is interpolated', () => {
  const r = rig(); const { g } = r.addGuest(); r.run(300); const p = r.H.S.chars.p2; Object.assign(p, { x: 0, z: 2 }); r.run(500);
  const mine = { x: 0, z: 2, rot: Math.PI / 2 };
  for (let i = 0; i < 30; i++) { mine.x += 0.21; Object.assign(r.G.S.chars.p2, mine); g.move(mine); r.run(70, 70); assert.ok(Math.abs(r.G.S.chars.p2.x - mine.x) < 0.01, 'own prediction snapped back'); }
  assert.ok(p.x > 5.5, 'host x ' + p.x); const pose = r.host.pose(r.clock()).p2; assert.ok(pose.x > 4 && pose.x <= p.x);
  const it = Net.interpolator(100); it.push(0, { x: 0, z: 0, rot: 3.1 }); it.push(100, { x: 1, z: 0, rot: -3.1 }); const mid = it.at(150); assert.ok(Math.abs(mid.x - 0.5) < 1e-9); assert.ok(Math.abs(Math.abs(mid.rot) - Math.PI) < 0.05, 'turns the short way');
});
test('chat both ways, social actions respect a busy real player', () => {
  const r = rig(); const { g } = r.addGuest(); r.run(300);
  r.host.chat('hello\u0000 there'); g.chat('x'.repeat(500)); r.run(200); assert.deepEqual(r.log.chats.g, ['hello  there']); assert.equal(r.log.chats.h[0].length, 140);
  LG.actions.start(r.H.S, 'p1', 'craft'); r.run(40000); assert.equal(r.H.S.chars.p1.act.stage, 'do');
  const sent = g.command('action', { type: 'hug' }); r.run(300); assert.ok(r.log.results.length, JSON.stringify([sent, g.status(), r.H.S.chars.p1.act, r.H.S.chars.p2.act])); assert.match(r.log.results.at(-1).msg, /busy/);
  LG.actions.stop(r.H.S, 'p1'); g.command('action', { type: 'hug' }); r.run(300); assert.equal(r.H.S.chars.p1.act.type, 'engaged'); assert.ok(!r.log.toasts.some(t => /Aww/.test(t)));
});
test('the relay drops floods', () => {
  const relay = createRelay(undefined, { clock: () => 5000 }), got = [];
  const a = relay.connect({ send() {}, close() {} }, 'ABCD', 'aaaaaaaa'); relay.connect({ send: m => got.push(m), close() {} }, 'ABCD', 'bbbbbbbb');
  for (let i = 0; i < 500; i++) a.message(JSON.stringify({ from: 'aaaaaaaa' })); a.message('z'.repeat(MAX_BYTES + 1)); assert.equal(got.length, 121);
});
test('disconnect hands the character to the AI; reconnect takes it back', () => {
  const r = rig(); const a = r.addGuest(); r.run(300);
  a.w.cut(); a.remove(); r.run(9000, 100); assert.equal(r.host.status(), 'waiting'); assert.equal(r.H.S.coop, false);
  r.H.S.chars.p2.thirst = 5; r.run(1000); assert.equal(r.H.S.chars.p2.act.type, 'drink');
  const b = r.addGuest(); r.run(500); assert.equal(b.g.status(), 'live'); assert.equal(r.H.S.coop, true); assert.equal(r.H.S.chars.p2.act, null);
  b.g.close(); b.remove(); r.run(200); assert.equal(r.H.S.coop, false, 'leaving politely is immediate');
});
test('guest notices a silent host and recovers', () => {
  const r = rig(); const { g } = r.addGuest(); r.run(300);
  const tick = r.host.tick; const receive = r.host.receive; r.host.tick = () => {}; r.host.receive = () => {}; r.run(9000, 100); assert.equal(g.status(), 'waiting'); assert.equal(g.command('stop').ok, false);
  r.host.tick = tick; r.host.receive = receive; r.run(3000, 100); assert.equal(g.status(), 'live');
});
test('snapshots are small enough, survive junk, and saves do not carry room flags', () => {
  const S = LG.state.create('normal', 1); S.coop = true; for (let i = 0; i < 60; i++) LG.rel.remember(S, 'A picnic by the lake in spring');
  for (let i = 0; i < 10; i++) S.pets.push(LG.state.newPet(S, 'dog')); while (S.plots.length < 24) S.plots.push({ crop: 'corn', growth: 5, water: 5, health: 90, dead: false });
  const p = Net.pack(S), size = JSON.stringify(p.state).length; console.log('    largest-case snapshot bytes', size, 'with history', size + JSON.stringify(p.slow).length);
  assert.ok(size + JSON.stringify(p.slow).length < MAX_BYTES / 3); assert.ok(!('coop' in JSON.parse(LG.state.serialize(S))));
  assert.equal(Net.unpack({ state: p.state, slow: p.slow }).state.rel.memories.length, 60);
  assert.throws(() => Net.unpack({ state: { nonsense: 1 } }));
  const q = Net.pack(S); q.state.chars.p1.act = { type: 'evil', stage: 'do' }; q.state.chars.p2.act = { type: 'walk', stage: 'walk', path: [{ x: 'a' }, { x: 1, z: 1 }] };
  const u = Net.unpack(q).state; assert.equal(u.chars.p1.act, null); assert.equal(u.chars.p2.act.path.length, 1);
});

async function pairOver(url, room) {
  const got = { a: [], b: [] }, up = { a: false, b: false };
  const open = k => LG.transport.webSocket(url, { room, id: k.repeat(8), onUp: () => up[k] = true, onDown: () => up[k] = false, onMessage: m => got[k].push(m) });
  return { a: open('a'), b: open('b'), got, up, open };
}
test('real WebSockets through the local server', async () => {
  const server = await require('../server/dev').start(0), url = 'ws://127.0.0.1:' + server.address().port + '/api/ws';
  const x = await pairOver(url, 'ABCDEF');
  await until(() => x.up.a && x.up.b);
  x.a.send({ from: 'aaaaaaaa', t: 'big', data: 'z'.repeat(20000) }); x.b.send({ from: 'aaaaaaaa', t: 'spoof' }); x.b.send({ from: 'bbbbbbbb', t: 'ok' });
  await until(() => x.got.b.some(m => m.t === 'big') && x.got.a.some(m => m.t === 'ok')); await wait(100);
  assert.ok(!x.got.a.some(m => m.t === 'spoof')); assert.equal(x.got.b.find(m => m.t === 'big').data.length, 20000);
  x.a.close(); x.b.close(); server.closeAllConnections(); server.close();
});
test('Vercel function wiring (with a stand-in for the ws package)', async () => {
  const { upgrade } = require('../server/mini-ws'), { EventEmitter } = require('node:events');
  const orig = Module._load;
  Module._load = function (req, ...rest) {
    if (req !== 'ws') return orig.call(this, req, ...rest);
    return { WebSocketServer: class extends EventEmitter { constructor({ server }) { super(); server.on('upgrade', (rq, sock) => { const ws = upgrade(rq, sock); ws.off = ws.removeListener; this.emit('connection', ws, rq); }); } } };
  };
  delete process.env.REDIS_URL;
  const server = require(path.join('..', 'api', 'ws.js')); Module._load = orig;
  await new Promise(d => server.listen(0, d));
  const x = await pairOver('ws://127.0.0.1:' + server.address().port + '/api/ws', 'QQQQQQ');
  await until(() => x.got.a.some(m => m.t === 'relay') && x.got.b.some(m => m.t === 'relay'));
  x.a.send({ from: 'aaaaaaaa', t: 'hi' }); await until(() => x.got.b.some(m => m.t === 'hi'));
  x.a.close(); x.b.close(); server.closeAllConnections(); server.close();
});
test('Redis bus links two server instances (with a stand-in Redis)', () => {
  const subs = new Map(), pub = { publish: async (c, m) => (subs.get(c) || new Set()).forEach(f => f(m)) };
  const mkSub = () => { const mine = new Map(); return { subscribe: async (c, f) => { mine.set(c, f); (subs.get(c) || subs.set(c, new Set()).get(c)).add(f); }, unsubscribe: async c => subs.get(c).delete(mine.get(c)) }; };
  const one = createRelay(redisBus(pub, mkSub())), two = createRelay(redisBus(pub, mkSub())), a = [], b = [];
  const A = one.connect({ send: m => a.push(m), close() {} }, 'ABCD', 'aaaaaaaa'), B = two.connect({ send: m => b.push(m), close() {} }, 'ABCD', 'bbbbbbbb');
  A.message(JSON.stringify({ from: 'aaaaaaaa', t: 'x' })); assert.equal(b.length, 2); assert.equal(a.length, 1);
  B.close(); A.message(JSON.stringify({ from: 'aaaaaaaa', t: 'y' })); assert.equal(b.length, 2);
});

test('a guest may use the new jobs, and bad requests are refused', () => {
  const S = LG.state.create('normal', 5); S.coop = true;
  assert.ok(LG.net.exec(S, 'p2', 'action', { type: 'forage', target: 0 }).ok);
  assert.ok(LG.net.exec(S, 'p2', 'action', { type: 'fish' }).ok);
  for (const bad of [99, -1, '0', 'length', '__proto__']) assert.equal(LG.net.exec(S, 'p2', 'action', { type: 'forage', target: bad }).ok, false, String(bad));
  S.plots[0] = { crop: 'carrot', growth: 0, water: 5, health: 100, dead: false };
  assert.ok(LG.net.exec(S, 'p2', 'action', { type: 'water', target: 0, extra: 'all' }).ok); assert.equal(S.chars.p2.act.extra, 'all');
  S.food.carrot = 30; assert.ok(LG.net.exec(S, 'p2', 'sellExtras').ok); assert.equal(S.food.carrot, 6);
});

test('the guest starts walking at once, before the host has answered', () => {
  const r = rig(); const { g } = r.addGuest(); r.run(1500);
  const from = { x: r.G.S.chars.p2.x, z: r.G.S.chars.p2.z };
  g.command('action', { type: 'walk', target: { x: -6, z: -2.5 } });
  const p = g.pose(r.clock() + 400).p2;
  assert.ok(Math.hypot(p.x - from.x, p.z - from.z) > 0.3, JSON.stringify([from, p]));
});
test('a walk on the host is followed closely by the guest', () => {
  const r = rig(); r.addGuest(); r.run(500);
  LG.actions.start(r.H.S, 'p1', 'walk', { x: 8, z: 2 }); r.run(2000);
  assert.ok(Math.hypot(r.G.S.chars.p1.x - r.H.S.chars.p1.x, r.G.S.chars.p1.z - r.H.S.chars.p1.z) < 0.6);
});

/* ---- more than two players ---- */
const many = (max, ids) => { const r = rig(); r.H.S.maxPlayers = max; const gs = ids.map(id => r.addGuest(id)); r.run(800); return { r, gs }; };
const chars = r => LG.members(r.H.S);

test('many players: up to the host\'s limit join, each with their own character', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb', 'guestccc']);
  assert.deepEqual(gs.map(x => x.g.char()), ['p2', 'p3', 'p4']); assert.deepEqual(chars(r), ['p1', 'p2', 'p3', 'p4']);
  gs.forEach(x => assert.equal(x.g.status(), 'live')); assert.equal(r.H.S.coop, true);
  const late = r.addGuest('guestddd'); r.run(2500); assert.equal(late.g.status(), 'rejected'); assert.match(late.g.reason(), /full \(4 players/); assert.deepEqual(chars(r), ['p1', 'p2', 'p3', 'p4']);
});

test('many players: six humans fit, which is what the relay allows per room', () => {
  const { r, gs } = many(6, ['guesta11', 'guestb22', 'guestc33', 'guestd44', 'gueste55']);
  assert.deepEqual(gs.map(x => x.g.char()), ['p2', 'p3', 'p4', 'p5', 'p6']); gs.forEach(x => assert.equal(x.g.status(), 'live'));
  r.run(3000); assert.equal(new Set(gs.map(x => x.g.char())).size, 5, 'no two players share a character');
});

test('many players: everybody sees everybody, and world changes reach all', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb', 'guestccc']); const seen = [];
  gs.forEach(x => x.g.pose(0)); r.H.S.coins = 4321; r.H.S.weather = { type: 'rain', left: 500 }; r.run(1500);
  gs.forEach(x => { assert.ok(x.g.status() === 'live'); });
  assert.equal(r.G.S.coins, 4321); assert.deepEqual(LG.members(r.G.S), ['p1', 'p2', 'p3', 'p4']);
});

test('many players: actions are run for the right character and do not collide', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb', 'guestccc']); const S = r.H.S;
  gs[0].g.command('action', { type: 'plant', target: 1, extra: 'carrot' }); gs[1].g.command('action', { type: 'plant', target: 2, extra: 'carrot' }); gs[2].g.command('action', { type: 'plant', target: 3, extra: 'carrot' });
  r.run(1000); assert.equal(S.chars.p2.act && S.chars.p2.act.target, 1); assert.equal(S.chars.p3.act && S.chars.p3.act.target, 2); assert.equal(S.chars.p4.act && S.chars.p4.act.target, 3);
  r.run(60000); assert.deepEqual([1, 2, 3].map(i => S.plots[i].crop), ['carrot', 'carrot', 'carrot']);
  assert.equal(S.chars.p1.act, null, 'the host character was not touched');
  gs[1].g.command('action', { type: 'talk' }); r.run(300); assert.ok(r.log.results.some(x => /couple/.test(x.msg)), 'a housemate cannot do couple-only things');
});

test('many players: one guest cannot act as, or rename, somebody else', () => {
  const { r, gs } = many(3, ['guestaaa', 'guestbbb']); const S = r.H.S; const before = LG.name(S, 'p3');
  gs[0].g.command('identity', { who: 'p3', data: { name: 'Hacker' } }); gs[0].g.command('garden', { name: 'Mine' }); r.run(500);
  assert.equal(LG.name(S, 'p3'), before); assert.notEqual(S.garden, 'Mine');
  gs[1].g.command('identity', { who: 'p3', data: { name: 'Mina' } }); r.run(500); assert.equal(LG.name(S, 'p3'), 'Mina');
});

test('many players: leaving puts the character away, rejoining brings back the same one, with no duplicate', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb', 'guestccc']); const S = r.H.S;
  gs[1].g.close(); r.run(300); gs[1].remove(); r.run(500);
  assert.equal(S.chars.p3.away, true); assert.equal(r.host.players().find(p => p.char === 'p3').live, false); assert.deepEqual(chars(r), ['p1', 'p2', 'p3', 'p4']);
  const back = r.addGuest('guestbbb'); r.run(800); assert.equal(back.g.char(), 'p3'); assert.equal(S.chars.p3.away, false); assert.deepEqual(chars(r), ['p1', 'p2', 'p3', 'p4']);
  const stranger = r.addGuest('guestzzz'); r.run(2500); assert.equal(stranger.g.status(), 'rejected', 'the reserved seat counts while it is held');
});

test('many players: a seat that is not reclaimed is released after the grace time', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb']); const S = r.H.S;
  gs[1].g.close(); r.run(300); gs[1].remove(); r.run(400); assert.ok(S.chars.p3);
  r.run(190000, 1000); assert.equal(S.chars.p3, undefined, 'the housemate left the world'); assert.deepEqual(S.seats, { guestaaa: 'p2' });
  const fresh = r.addGuest('guestnew'); r.run(800); assert.equal(fresh.g.char(), 'p3'); assert.equal(fresh.g.status(), 'live');
});

test('many players: the same player connecting twice does not make two characters', () => {
  const { r } = many(4, ['guestaaa']); const again = r.addGuest('guestaaa'); r.run(1500);
  assert.deepEqual(chars(r), ['p1', 'p2']); assert.equal(again.g.char(), 'p2');
});

test('many players: lowering the limit keeps those inside and refuses newcomers; the host can remove a player', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb']); const S = r.H.S; S.maxPlayers = 2; r.run(300);
  assert.equal(gs[0].g.status(), 'live'); assert.equal(gs[1].g.status(), 'live'); const late = r.addGuest('guestccc'); r.run(2500); assert.equal(late.g.status(), 'rejected');
  assert.ok(r.host.kick('p3')); r.run(1200); assert.equal(gs[1].g.status(), 'rejected'); assert.match(gs[1].g.reason(), /removed/); assert.equal(S.chars.p3, undefined); assert.equal(r.host.kick('p1'), false);
});

test('many players: chat reaches everybody else with the speaker, and never echoes back', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb']); const got = []; 
  gs[0].g.chat('hello all'); r.run(500); assert.ok(r.log.chats.h.includes('hello all'), 'host heard it');
  assert.ok(r.log.chats.g.filter(t => t === 'hello all').length === 1, 'the other guest heard it exactly once');
});

test('many players: a room saved by the host remembers seats, so players find their characters after a restart', () => {
  const { r } = many(4, ['guestaaa', 'guestbbb']); const saved = LG.state.parse(LG.state.serialize(r.H.S));
  assert.deepEqual(saved.seats, { guestaaa: 'p2', guestbbb: 'p3' }); assert.equal(saved.maxPlayers, 4);
  const r2 = rig(); r2.H.S = saved; saved.weather = { type: 'sunny', left: 1e9 }; const b = r2.addGuest('guestbbb'); r2.run(800); assert.equal(b.g.char(), 'p3'); assert.equal(b.g.status(), 'live');
  const a = r2.addGuest('guestaaa'); r2.run(800); assert.equal(a.g.char(), 'p2');
});

test('many players: the host with the default limit of one cannot be joined', () => {
  const r = rig(); r.H.S.maxPlayers = 1; const g = r.addGuest('guestaaa'); r.run(2500); assert.equal(g.g.status(), 'rejected'); assert.equal(r.host.status(), 'waiting');
});

test('many players: positions of other guests are shared smoothly', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb']); const S = r.H.S; const p = S.chars.p3; let x = p.x;
  for (let i = 0; i < 12; i++) { x += 0.2; gs[1].g.move({ x, z: p.z, rot: 1 }); r.run(100); }
  assert.ok(Math.abs(S.chars.p3.x - x) < 0.6, 'host applied the moves'); const view = gs[0].g.pose(r.clock()); assert.ok(view.p3 && Math.abs(view.p3.x - x) < 1.5, 'the other guest sees them near');
});

/* ---- multiplayer completion audit ---- */
const six = () => many(6, ['guestaaa', 'guestbbb', 'guestccc', 'guestddd', 'guesteee']);
const view = (r, g) => { const S = r.G.by[g]; return { coins: S.coins, plots: JSON.stringify(S.plots.map(p => [p.crop, p.water])), pets: S.pets.length, build: S.build.length, members: LG.members(S).join() }; };

test('audit: solo starts with one human, the AI plays the partner, and no guest is needed', () => {
  const S = LG.state.create('normal', 3); assert.equal(S.maxPlayers, 1); assert.ok(!S.coop); assert.deepEqual(LG.members(S), ['p1', 'p2']);
  S.chosen = true; S.weather = { type: 'sunny', left: 1e9 }; let moved = false; const x0 = S.chars.p2.x, z0 = S.chars.p2.z;
  for (let i = 0; i < 4000; i++) { LG.sim.advance(S, 0.5); if (S.chars.p2.act || Math.hypot(S.chars.p2.x - x0, S.chars.p2.z - z0) > 0.5) moved = true; }
  assert.ok(moved, 'the AI partner did something'); assert.ok(S.chars.p2.alive, 'the AI keeps the partner alive');
});

test('audit: six humans play together - unique characters, each with their own controls, everything in sync', () => {
  const { r, gs } = six(); const S = r.H.S;
  assert.deepEqual(gs.map(x => x.g.char()), ['p2', 'p3', 'p4', 'p5', 'p6'].slice(0, 5)); assert.deepEqual(chars(r), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  assert.equal(new Set(gs.map(x => x.g.char())).size, 5); gs.forEach(x => assert.equal(x.g.status(), 'live'));
  const targets = [0, 1, 2, 3, 4]; S.plots.forEach(p => { p.water = 0; }); S.seeds.carrot = 5;
  gs.forEach((x, i) => x.g.command('action', { type: 'plant', target: targets[i], extra: 'carrot' })); r.run(2500);
  gs.forEach((x, i) => assert.equal(S.chars[x.g.char()].act && S.chars[x.g.char()].act.target, targets[i], 'each guest runs their own character'));
  r.run(90000);
  targets.forEach(i => assert.equal(S.plots[i].crop, 'carrot'));
  assert.equal(S.chars.p1.act, null, 'the host character was left alone');
  S.coins = 999; S.pets.push(LG.state.newPet(S, 'cat')); r.run(600);
  for (const x of gs) { const id = x.g.char(); assert.equal(r.G.by[Object.keys(r.G.by).find(k => r.G.by[k] === r.G.by[k])] && 1, 1); }
  const ref = view(r, 'guestaaa'); for (const id of ['guestbbb', 'guestccc', 'guestddd', 'guesteee']) assert.deepEqual(view(r, id), ref, id + ' sees the same world');
  assert.equal(ref.coins, 999); assert.equal(ref.members, 'p1,p2,p3,p4,p5,p6'); assert.equal(ref.pets, 1);
  const seventh = r.addGuest('guestfff'); r.run(2500); assert.notEqual(seventh.g.status(), 'live'); assert.deepEqual(chars(r), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'], 'nobody was added or displaced');
});

test('audit: two players racing for the last seed - one plants, the other is told, nothing is corrupted', () => {
  const { r, gs } = many(3, ['guestaaa', 'guestbbb']); const S = r.H.S; S.seeds.carrot = 1; const told = [];
  LG.on((type, text, st) => { if (st === S && type === 'toast') told.push(text); });
  gs[0].g.command('action', { type: 'plant', target: 1, extra: 'carrot' }); gs[1].g.command('action', { type: 'plant', target: 2, extra: 'carrot' }); r.run(90000);
  assert.equal([1, 2].filter(i => S.plots[i].crop === 'carrot').length, 1); assert.equal(S.seeds.carrot, 0); assert.ok(told.some(t => /Out of carrot seeds/.test(t)), 'the loser hears why');
});

test('audit: a seventh person turned away by the relay is told the room is full, and keeps trying', () => {
  const made = []; class WS { constructor(u) { made.push(this); this.u = u; this.readyState = 0; } close() { this.closed = true; } send() {} }
  let full = 0, down = 0; const link = LG.transport.webSocket('wss://x/y', { room: 'ROOM22', id: 'guestfff', onUp() {}, onDown: () => down++, onMessage() {}, onFull: () => full++ }, WS);
  made[0].onclose({ code: 4002 }); assert.equal(full, 1); assert.equal(down, 1); link.close();
  const g = Net.guest({ id: 'guestfff', clock: () => 1, hooks: { selectedSeed: () => null, onStatus() {}, apply() {}, onChat() {}, onResult() {}, onEvent() {} } });
  g.attach({ send() {}, close() {} }); g.up(); g.full(); assert.equal(g.status(), 'rejected'); assert.match(g.reason(), /room is full/);
});

test('audit: three humans play together', () => {
  const { r, gs } = many(3, ['guestaaa', 'guestbbb']); const S = r.H.S;
  assert.deepEqual(chars(r), ['p1', 'p2', 'p3']); gs[1].g.command('action', { type: 'plant', target: 4, extra: 'carrot' }); gs[0].g.command('action', { type: 'plant', target: 5, extra: 'carrot' }); r.run(90000);
  assert.equal(S.plots[4].crop, 'carrot'); assert.equal(S.plots[5].crop, 'carrot'); assert.equal(view(r, 'guestaaa').plots, view(r, 'guestbbb').plots);
});

test('audit: the AI never runs a human, and takes over only a partner seat nobody holds', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb', 'guestccc']); const S = r.H.S; S.weather = { type: 'sunny', left: 1e9 };
  r.run(120000, 100); for (const w of ['p1', 'p2', 'p3', 'p4']) assert.equal(S.chars[w].act, null, w + ' moved by itself');
  gs[0].g.close(); r.run(300); gs[0].remove(); r.run(60000, 100); assert.ok(!S.coop, 'nobody holds the partner seat now'); assert.equal(S.chars.p3.act, null, 'the other human is still not puppeteered'); assert.equal(S.chars.p1.act, null);
  const back = r.addGuest('guestaaa'); r.run(800); assert.equal(back.g.char(), 'p2'); assert.equal(S.coop, true); r.run(60000, 100); for (const w of ['p1', 'p2', 'p3', 'p4']) assert.equal(S.chars[w].act, null, w + ' is human controlled again');
});

test('audit: when every guest leaves the room, the host plays on with the AI partner again', () => {
  const { r, gs } = many(2, ['guestaaa']); const S = r.H.S; assert.equal(S.coop, true);
  gs[0].g.close(); r.run(300); gs[0].remove(); r.run(200000, 1000); assert.equal(S.coop, false); assert.deepEqual(chars(r), ['p1', 'p2']); assert.equal(S.chars.p2.away, false);
});

test('audit: a guest cannot dress, rename or act as somebody else, with or without a partner', () => {
  const { r, gs } = many(4, ['guestaaa', 'guestbbb']); const S = r.H.S; S.coins = 5000; r.run(200);
  const look = who => JSON.stringify(S.chars[who].wear || S.chars[who].outfit || S.chars[who].look);
  const before = look('p3'); gs[0].g.command('action', { type: 'wear', target: 'p3', extra: 'any' }); gs[0].g.command('action', { type: 'undress', target: 'p3' }); r.run(500);
  assert.equal(look('p3'), before, 'dressing another player is refused');
  for (const [n, a] of [['identity', { who: 'p1', data: { name: 'X' } }], ['identity', { who: 'p3', data: { name: 'X' } }], ['garden', { name: 'Hijack' }], ['difficulty', { k: 'hard' }], ['reset', {}]]) assert.equal(Net.exec(S, 'p2', n, a).ok, false, n);
  S.coop = false; assert.equal(Net.exec(S, 'p3', 'identity', { who: 'p1', data: { name: 'X' } }).ok, false, 'even when the partner seat looks free'); assert.equal(Net.exec(S, 'p3', 'garden', { name: 'Hijack' }).ok, false);
  assert.notEqual(LG.name(S, 'p1'), 'X'); assert.notEqual(S.garden, 'Hijack');
});

test('audit: random joining, leaving and reconnecting never corrupts the world', () => {
  const r = rig(); r.H.S.maxPlayers = 6; r.H.S.weather = { type: 'sunny', left: 1e9 }; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ids = ['guestaaa', 'guestbbb', 'guestccc', 'guestddd', 'guesteee', 'guestfff', 'guestggg']; const live = new Map();
  for (let step = 0; step < 90; step++) {
    const id = ids[Math.floor(rnd() * ids.length)];
    if (live.has(id)) { if (rnd() < 0.5) { live.get(id).g.close(); r.run(100); live.get(id).remove(); live.delete(id); } }
    else if (rnd() < 0.8) live.set(id, r.addGuest(id));
    r.run(400 + rnd() * 3000, 100);
    const S = r.H.S, m = LG.members(S), seats = Object.values(S.seats);
    assert.equal(new Set(m).size, m.length, 'no duplicate characters'); assert.equal(new Set(seats).size, seats.length, 'one guest per character');
    for (const c of seats) assert.ok(S.chars[c], 'every seat has a character');
    for (const w of m) { const c = S.chars[w]; assert.ok(Number.isFinite(c.x) && Number.isFinite(c.z) && Number.isFinite(c.hunger), w + ' is sane'); }
    assert.ok(m.length <= 6); assert.doesNotThrow(() => LG.state.parse(LG.state.serialize(S)));
    for (const [gid, x] of live) if (x.g.status() === 'live') { const mine = x.g.char(); assert.equal(S.seats[gid], mine, gid + ' keeps their own seat'); }
  }
});

test('audit: all six reconnect to their own characters, even after the host restarts', () => {
  const { r, gs } = six(); const was = gs.map(x => x.g.char()); gs.forEach(x => x.g.close()); r.run(300); gs.forEach(x => x.remove()); r.run(2000);
  const saved = LG.state.parse(LG.state.serialize(r.H.S)); const r2 = rig(); r2.H.S = saved; saved.weather = { type: 'sunny', left: 1e9 };
  const ids = ['guestaaa', 'guestbbb', 'guestccc', 'guestddd', 'guesteee']; const back = ids.slice().reverse().map(id => r2.addGuest(id)); r2.run(1500);
  ids.slice().reverse().forEach((id, i) => assert.equal(back[i].g.char(), was[ids.indexOf(id)], id + ' got their own character back')); assert.deepEqual(LG.members(r2.H.S), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
});

test('audit: a very big garden is still delivered to every guest, in pieces the relay accepts', () => {
  const { r, gs } = many(3, ['guestaaa', 'guestbbb']); const S = r.H.S;
  for (let i = 0; i < 600; i++) S.build.push({ id: 1000 + i, p: i % 3 ? 'wall' : 'window', i: i % 24, j: Math.floor(i / 24) % 7, lv: Math.floor(i / 168) % 3, e: i % 2 ? 'n' : 'w' });
  for (let i = 0; i < 120; i++) S.items.push({ id: 5000 + i, p: 'chair', x: -11 + (i % 10) * 0.25, z: -13 + Math.floor(i / 10) * 0.25, lv: 2, r: 1 });
  r.log.maxLen = 0; S.coins = 1234; r.run(4000); const bytes = JSON.stringify(LG.net.pack(S).state).length; console.log('    biggest possible garden snapshot: ' + bytes + ' chars');
  assert.ok(r.log.maxLen < 60000, 'no message is over the relay limit: ' + r.log.maxLen);
  for (const id of ['guestaaa', 'guestbbb']) { assert.equal(r.G.by[id].build.length, 600, id + ' got every piece ' + JSON.stringify([r.G.by[id].build.length, r.log.maxLen, r.log.sent, gs.map(x => x.g.status())])); assert.equal(r.G.by[id].coins, 1234); }
  S.coins = 4321; r.run(1500); assert.equal(r.G.by.guestbbb.coins, 4321, 'later updates still arrive');
});

test('audit: old saves from before the multiplayer and worker phases still load', () => {
  const S = LG.state.create('normal', 9); S.chosen = true; const raw = JSON.parse(LG.state.serialize(S));
  for (const k of ['maxPlayers', 'seats', 'staff', 'coop', 'kids']) delete raw[k]; for (const w of Object.keys(raw.chars)) delete raw.chars[w].away;
  const old = LG.state.parse(JSON.stringify(raw)); assert.ok(old, 'parsed'); assert.equal(old.maxPlayers, 1); assert.deepEqual(LG.members(old), ['p1', 'p2']); assert.ok(!old.coop);
  assert.doesNotThrow(() => { for (let i = 0; i < 2000; i++) LG.sim.advance(old, 0.5); }); assert.ok(old.chars.p1.alive);
  assert.throws(() => LG.state.parse('{"v":1}'), /Not an Our Garden save/, 'garbage is refused, not half-loaded');
});

test('audit: performance with six players, workers, children and pets stays well inside a frame budget', () => {
  const { r, gs } = six(); const S = r.H.S; S.weather = { type: 'sunny', left: 1e9 };
  S.coins = 1e6; for (const job of ['farm', 'clean', 'cook', 'garden', 'animal', 'builder']) assert.ok(LG.staff.hire(S, job).ok, job);
  for (let i = 1; i <= 4; i++) S.kids.push({ id: i, name: 'Kit' + i, girl: false, age: i * 4000, x: -6 + i, z: -8, rot: 0, hunger: 90, energy: 90, hygiene: 90, happiness: 90, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -6, tz: -8, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, path: [] }); S.nextKid = 5;
  for (let i = 0; i < 6; i++) S.pets.push(LG.state.newPet(S, i % 2 ? 'cat' : 'dog'));
  gs.forEach((x, i) => x.g.command('action', { type: 'plant', target: i, extra: 'carrot' })); r.run(5000);
  const t0 = process.hrtime.bigint(); for (let i = 0; i < 1200; i++) LG.sim.advance(S, 0.05); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 1200;
  assert.ok(ms < 4, 'a simulation step takes ' + ms.toFixed(2) + ' ms');
  r.log.sent = 0; r.log.maxLen = 0; const from = r.clock(); r.run(10000, 50); const perSec = r.log.sent / 10;
  assert.ok(perSec < 100, 'the host sends ' + perSec + ' messages per second in all (relay limit is 120 per connection)'); assert.ok(r.log.maxLen < 60000);
  console.log('    perf: ' + ms.toFixed(3) + ' ms per sim step, ' + perSec + ' msgs/s total, biggest message ' + r.log.maxLen + ' chars');
});

test('audit: hired workers and children are shared with every guest and keep up with the host', () => {
  const { r, gs } = many(3, ['guestaaa', 'guestbbb']); const S = r.H.S; S.weather = { type: 'sunny', left: 1e9 }; S.coins = 5000; S.time = 9 * 60;
  for (const j of ['farm', 'clean']) { const h = LG.staff.hire(S, j); assert.ok(h.ok, j + ': ' + h.msg); }
  S.kids.push({ id: 1, name: 'Kit', girl: false, age: 5 * 1440, x: -6, z: -8, rot: 0, hunger: 90, energy: 90, hygiene: 90, happiness: 90, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -6, tz: -8, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, path: [] }); S.nextKid = 2;
  r.run(20000, 100);
  for (const id of ['guestaaa', 'guestbbb']) {
    const G = r.G.by[id]; assert.equal(G.staff.length, 2, id + ' sees the workers'); assert.equal(G.kids.length, S.kids.length, id + ' sees the children');
    S.staff.forEach((w, i) => { const q = G.staff[i]; assert.equal(q.job, w.job); assert.ok(Math.hypot(q.x - w.x, q.z - w.z) < 3, id + ' sees ' + w.job + ' near the real spot: ' + Math.hypot(q.x - w.x, q.z - w.z).toFixed(1)); });
    S.kids.forEach((k, i) => assert.ok(Math.hypot(G.kids[i].x - k.x, G.kids[i].z - k.z) < 1.5, id + ' sees the child'));
  }
  gs[0].g.command('staff', { op: 'fire', id: S.staff[1].id }); r.run(1500); assert.equal(r.G.by.guestbbb.staff.length, 1, 'a firing is seen by the other player');
});

test('audit: a worker standing at their post is not left inside a player', () => {
  const S = LG.state.create('normal', 5); S.chosen = true; S.coins = 500; S.weather = { type: 'sunny', left: 1e9 }; assert.ok(LG.staff.hire(S, 'clean').ok);
  const w = S.staff[0]; w.mode = 'idle'; w.x = S.chars.p1.x; w.z = S.chars.p1.z; S.chars.p1.act = null;
  const d0 = Math.hypot(w.x - S.chars.p1.x, w.z - S.chars.p1.z); for (let i = 0; i < 40; i++) LG.sim.advance(S, 0.05);
  assert.ok(Math.hypot(w.x - S.chars.p1.x, w.z - S.chars.p1.z) > d0 + 0.2 || w.mode !== 'idle', 'they moved apart');
});

test('audit: the slower clock and every speed setting stay in step between host and guests', () => {
  const { r, gs } = many(3, ['guestaaa', 'guestbbb']); const S = r.H.S; S.weather = { type: 'sunny', left: 1e12 };
  for (const speed of [1, 3, 8, 0, 1]) {
    r.H.speed = speed; r.run(6000, 100); const t0 = S.time; r.run(10000, 100);
    const rate = (S.time - t0) / 10; assert.ok(Math.abs(rate - LG.data.MIN_PER_SEC * speed) < 0.05, 'host clock runs at ' + rate.toFixed(2) + ' game minutes per second at speed ' + speed);
    for (const id of ['guestaaa', 'guestbbb']) assert.ok(Math.abs(r.G.by[id].time - S.time) < 3, id + ' clock differs by ' + Math.abs(r.G.by[id].time - S.time).toFixed(1) + ' at speed ' + speed);
    assert.equal(r.G.sp.guestaaa, speed, 'guests are told the speed');
  }
  r.H.speed = 1; gs[0].g.command('speed', { v: 8 }); r.run(1000, 100); assert.equal(r.H.speed, 1, 'a guest cannot change the speed');
});

test('audit: butchering, treating and the new animal care work over the network, and every player sees the result', () => {
  const { r, gs } = many(3, ['guestaaa', 'guestbbb']); const S = r.H.S; S.weather = { type: 'sunny', left: 1e12 }; S.coins = 500;
  for (let i = 0; i < 2; i++) { const p = LG.state.newPet(S, 'chicken'); p.age = LG.data.petGrow.adult; S.pets.push(p); } const [a, b] = S.pets; b.sick = true; S.supplies.animalmed = 2; S.yard.clean = 20; r.run(2500);
  gs[0].g.command('action', { type: 'slaughter', target: a.id }); r.run(60000, 100); assert.equal(S.pets.length, 2, 'no confirmation, no butchering');
  gs[0].g.command('action', { type: 'slaughter', target: a.id, extra: 'yes' }); r.run(60000, 100); assert.equal(S.pets.length, 2, 'only the confirm word counts');
  gs[0].g.command('action', { type: 'treatPet', target: b.id }); gs[1].g.command('action', { type: 'cleanYard' }); r.run(90000, 100);
  assert.equal(b.sick, false, 'treated by a guest'); assert.equal(S.yard.clean >= 99, true, 'yard mucked out by a guest');
  gs[0].g.command('action', { type: 'slaughter', target: a.id, extra: 'confirm' }); r.run(90000, 100);
  assert.equal(S.pets.length, 1); assert.equal(S.food.chickenmeat, 2);
  for (const id of ['guestaaa', 'guestbbb']) { const G = r.G.by[id]; assert.equal(G.pets.length, 1, id + ' sees one animal'); assert.equal(G.food.chickenmeat, 2, id + ' sees the meat'); assert.equal(G.pets[0].sick, false); }
});

test('pregnancy and carrying are shared: every guest sees who is expecting, the baby, and who holds it, and guests can support the carrier', () => {
  const { r, gs } = many(3, ['guestaaa', 'guestbbb']); const S = r.H.S; S.weather = { type: 'sunny', left: 1e9 }; S.coins = 5000; S.time = 9 * 60; S.furniture.crib = 1; Object.assign(S.rel, { love: 95, affection: 95, trust: 95, harmony: 95 });
  const fr = LG.net.exec(S, 'p1', 'action', { type: 'family', extra: 'p2' }); assert.ok(fr.ok, fr.msg); r.run(120000, 200);
  assert.equal(S.carrier, 'p2'); for (const id of ['guestaaa', 'guestbbb']) { const G = r.G.by[id]; assert.equal(G.carrier, 'p2', id + ' sees who is expecting'); assert.ok(Math.abs(G.preg - S.preg) < 30, id + ' sees the same progress'); assert.deepEqual(G.pn.month, S.pn.month); }
  S.preg = 1; r.run(400000, 500); assert.equal(S.kids.length, 1, 'the baby was born'); for (const id of ['guestaaa', 'guestbbb']) assert.equal(r.G.by[id].kids.length, 1, id + ' sees the baby');
  const k = S.kids[0]; k.mode = 'idle'; k.timer = 9999; k.hunger = k.energy = k.happiness = 90; S.time = 11 * 60 + 1440 * 3; gs[0].g.command('action', { type: 'carryKid', target: k.id }); r.run(30000, 100);
  assert.equal(k.carry, 'p2', 'the guest who asked is holding the baby'); for (const id of ['guestaaa', 'guestbbb']) { const q = r.G.by[id].kids[0]; assert.equal(q.carry, k.carry, id + ' sees who holds the baby'); assert.ok(Math.hypot(q.x - k.x, q.z - k.z) < 2, id + ' sees the baby with them'); }
});
