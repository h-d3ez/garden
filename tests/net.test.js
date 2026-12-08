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
  const log = { toasts: [], chats: { h: [], g: [] }, results: [], peer: [] };
  const H = { S: LG.state.create('normal', 5), speed: 1 }; H.S.chosen = true;
  const G = { S: null };
  const wire = (id, session) => {
    let conn;
    const link = { send: m => { const t = JSON.stringify(m), c = conn; queue.push(() => c && c.message(t)); }, close: () => { const c = conn; queue.push(() => { c && c.close(); }); conn = null; } };
    session.attach(link);
    conn = relay.connect({ send: t => queue.push(() => session.receive(JSON.parse(t))), close() {} }, 'ROOM22', id);
    session.up();
    return { cut: () => { conn.close(); conn = null; session.down(); } };
  };
  const mkHost = () => Net.host({ id: 'hosthost', clock, hooks: { state: () => H.S, speed: () => H.speed, onStatus() {}, onChat: t => log.chats.h.push(t), onPeer: here => { log.peer.push(here); LG.actions.stop(H.S, LG.actions.other(H.S.player)); H.S.coop = here; } } });
  const mkGuest = id => Net.guest({ id, clock, hooks: { selectedSeed: () => null, onStatus() {}, apply: S => G.S = S, onChat: t => log.chats.g.push(t), onResult: r => log.results.push(r), onEvent: (t, x) => log.toasts.push(x) } });
  const sessions = [];
  const run = (ms, step = 50) => { for (let t = 0; t < ms; t += step) { now += step; if (H.speed) LG.sim.advance(H.S, step / 1000 * 1.5 * H.speed); sessions.forEach(s => s.tick()); flush(); } };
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
test('a third player is refused', () => {
  const r = rig(); r.addGuest(); r.run(300); const third = r.addGuest('guest333'); r.run(2500);
  assert.equal(third.g.status(), 'rejected'); assert.match(third.g.reason(), /two players/);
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
