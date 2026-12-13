/* The free indoor grid: placing, turning, moving, putting away, collisions, floors above, saving. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, H = LG.homestead, Es = LG.estate, E = LG.economy;
const fresh = () => { const S = LG.state.create('normal', 99); S.weather = { type: 'cloudy', left: 1e9 }; S.coins = 5000; H.sync(S); return S; };
const rich = S => Object.assign(S.materials, { wood: 200, stone: 100, brick: 50, glass: 40, sand: 40 });
const cmd = (S, op, a = {}, who = 'p1') => H.command(S, who, { op, ...a });
const finish = (S, who) => { for (let i = 0; i < 1200 && S.chars[who].act; i++) { LG.actions.update(S, who, 0.5); LG.actions.update(S, LG.actions.other(who), 0.5); S.time += 0.5; } assert.equal(S.chars[who].act, null, 'activity did not finish'); };
const act = (S, who, type, target, extra) => { const r = LG.actions.start(S, who, type, target, extra); assert.ok(r.ok, type + ': ' + r.msg); finish(S, who); };
const upstairs = () => { const S = fresh(); rich(S); const r = cmd(S, 'blueprint', { name: 'tall', i: 5, j: 1 }); assert.ok(r.ok, r.msg); return S; };
const F = LG.furnish, G = D.grid;
const reload = S => LG.state.parse(LG.state.serialize(S));
const give = (S, k, n = 1) => { S.furniture[k] = (S.furniture[k] || 0) + n; };
const put = (S, k, x, z, lv = 0, r = 0) => { give(S, k); return F.put(S, k, x, z, lv, r); };

const up = () => { const S = fresh(); rich(S); assert.ok(cmd(S, 'blueprint', { name: 'tall', i: 5, j: 1 }).ok); return S; };
const CX = G.x0 + 6 * 2 + 1, CZ = G.z0 + 2 * 2 + 1;   // middle of an upstairs room cell (6,2)

test('free grid: a piece goes on any free floor, snaps to the quarter grid and leaves the bag', () => {
  const S = fresh(); give(S, 'plant'); const r = F.put(S, 'plant', -8.8, -13.4, 0, 0); assert.ok(r.ok, r.msg);
  assert.equal(S.items.length, 1); assert.equal(S.furniture.plant, 0); assert.ok(Number.isInteger(S.items[0].x * 4) && Number.isInteger(S.items[0].z * 4));
  assert.equal(F.put(S, 'plant', -8.8, -13.4, 0, 0).ok, false, 'none left, and the spot is taken');
  const n = F.put(S, 'lamp', -6, -11, 0, 0); assert.equal(n.ok, false, 'not owned'); give(S, 'lamp'); assert.ok(F.put(S, 'lamp', -6.1, -11.1, 0, 0).ok);
});

test('free grid: walls, doorways, built-in furniture, the edge of the house and other pieces stop a placement', () => {
  const S = fresh(); const bad = (k, x, z, lv, r, re) => { give(S, k); const q = F.put(S, k, x, z, lv, r || 0); assert.equal(q.ok, false, `${k} ${x},${z}`); assert.match(q.msg, re, q.msg); };
  bad('bed', -11.7, -10, 0, 0, /floor/); bad('table', -20, -8, 0, 0, /floor/); bad('chair', -6.0, -4.6, 0, 0, /doorway/);
  bad('table', -8, -12, 0, 0, /wall|doorway/); bad('sofa', -10.9, -6.6, 0, 0, /already/); bad('plant', 5, 5, 0, 0, /floor/);
  bad('plant', -8.8, -13.4, 2, 0, /floor/); bad('plant', NaN, 1, 0, 0, /Not a place/); bad('nonsense', -8, -8, 0, 0, /indoors/); bad('plant', -8.8, -13.4, 0, 9, /Not a place/);
  bad('plant', -8.8, -13.4, 0, 1.5, /Not a place/);
  assert.ok(put(S, 'cabinet', -6, -11).ok); bad('cabinet', -6, -11.1, 0, 0, /already/);
  assert.ok(put(S, 'rug', -6, -11).ok, 'a rug lies under a cabinet'); bad('rug', -6, -11, 0, 0, /already/);
});

test('free grid: turning swaps the footprint and fails when there is no room', () => {
  const S = fresh(); assert.ok(put(S, 'bookshelf', -6, -11.3).ok); const o = S.items[0];
  assert.deepEqual(F.size('bookshelf', 0), [1.2, 0.4]); assert.deepEqual(F.size('bookshelf', 1), [0.4, 1.2]);
  assert.ok(F.rotate(S, o.id).ok); assert.equal(o.r, 1); const bb = F.boxOf(o); assert.ok(Math.abs((bb[2] - bb[0]) - 0.4) < 1e-9);
  for (let i = 0; i < 3; i++) F.rotate(S, o.id); assert.equal(o.r, 0);
  assert.ok(put(S, 'bookshelf', -6, -10.7).ok);
  const r = F.rotate(S, o.id); assert.equal(r.ok, false, r.msg); assert.equal(o.r, 0);
  assert.equal(F.rotate(S, 9999).ok, false);
});

test('free grid: moving checks the new place, keeps the old one on failure, and putting away returns the piece', () => {
  const S = fresh(); assert.ok(put(S, 'plant', -6, -11).ok); const o = S.items[0];
  assert.equal(F.move(S, o.id, -10.9, -6.6, 0).ok, false); assert.equal(o.x, -6);
  assert.ok(F.move(S, o.id, -6, -10, 0).ok); assert.deepEqual([o.x, o.z], [-6, -10]);
  assert.ok(F.move(S, o.id, -6, -10, 0, 3).ok); assert.equal(o.r, 3);
  assert.ok(F.stow(S, o.id).ok); assert.equal(S.items.length, 0); assert.equal(S.furniture.plant, 1);
  assert.equal(F.stow(S, o.id).ok, false);
});

test('free grid: nothing lands on a person, solid pieces block walking, rugs do not', () => {
  const S = fresh(); Object.assign(S.chars.p1, { x: -6, z: -11, y: 0 }); give(S, 'table');
  assert.match(F.put(S, 'table', -6, -11, 0, 0).msg, /standing/);
  Object.assign(S.chars.p1, { x: -6, z: -6 }); assert.ok(F.put(S, 'table', -6, -11, 0, 0).ok);
  assert.equal(LG.nav.blocked(-6, -11, 0), true, 'solid');
  assert.ok(put(S, 'rug', -9.8, -5).ok); assert.equal(LG.nav.blocked(-9.8, -5, 0), false, 'rugs are walked over');
});

test('free grid: upper floors need a built floor; stairs cells are off limits; a floor under furniture stays', () => {
  const S = up(); assert.ok(put(S, 'bed', CX, CZ, 1, 0).ok, 'bed upstairs'); const bed = S.items.at(-1);
  assert.equal(put(S, 'bed', CX + 9, CZ + 9, 1).ok, false, 'no floor there');
  const sx = G.x0 + 7 * 2 + 1, sz = G.z0 + 1 * 2 + 1; give(S, 'plant'); assert.equal(F.put(S, 'plant', sx, sz, 1, 0).ok, false, 'above the stairs');
  const cell = S.build.find(b => b.lv === 1 && b.p === 'floor' && b.i === 6 && b.j === 2);
  const un = cmd(S, 'unplace', { id: cell.id }); assert.equal(un.ok, false, un.msg);
  assert.ok(F.stow(S, bed.id).ok);
});

test('free grid: the partner sleeps in a free bed upstairs; upper pieces are solid to navigation', () => {
  const S = up(); assert.ok(put(S, 'bed', CX, CZ, 1, 0).ok); const bed = S.items.at(-1);
  assert.equal(LG.nav.blocked(CX, CZ, G.storey), true, 'the bed blocks the upper floor');
  const sp = F.beside(S, bed); assert.equal(sp.y, G.storey); assert.equal(LG.nav.blocked(sp.x, sp.z, sp.y), false);
  const p = S.chars.p2; Object.assign(p, { x: -8, z: 16.5, y: 0, energy: 15 }); S.time = 23 * 60;
  const opts = LG.ai.options(S, 'p2'); const o = opts.filter(q => q.type === 'bunk').sort((a, b) => b.score - a.score)[0];
  assert.ok(o, 'a bunk option exists'); assert.equal(o.target, bed.id);
});

test('free grid: saved, loaded, cleaned of junk and capped', () => {
  const S = fresh(); assert.ok(put(S, 'sofa', -6, -11, 0, 1).ok);
  const R = reload(S); assert.deepEqual(R.items[0], S.items[0]); assert.ok(R.nextBuild > R.items[0].id);
  const raw = JSON.parse(LG.state.serialize(S));
  raw.items.push({ id: 1e6, p: '__proto__', x: 0, z: 0, lv: 0, r: 0 }, { id: 1e6 + 1, p: 'bed', x: 'a', z: 0, lv: 0, r: 0 }, { id: 1e6 + 2, p: 'bed', x: 0, z: 0, lv: 99, r: 0 }, { id: S.items[0].id, p: 'bed', x: 0, z: 0, lv: 0, r: 0 }, null, 5, { id: 1e6 + 3, p: 'lamp', x: -4.13, z: -6.9, lv: 0, r: 6 });
  const C = LG.state.parse(JSON.stringify(raw)); assert.equal(C.items.length, 2); const last = C.items.at(-1); assert.equal(last.r, 2); assert.equal(last.x, -4.25);
  raw.items = Array.from({ length: 500 }, (_, i) => ({ id: 2000 + i, p: 'lamp', x: -9, z: -5, lv: 0, r: 0 })); assert.equal(LG.state.parse(JSON.stringify(raw)).items.length, 120);
  S.items.length = 0; for (let i = 0; i < F.MAX_ITEMS; i++) S.items.push({ id: 5000 + i, p: 'lamp', x: -20 - i, z: 0, lv: 0, r: 0 });
  give(S, 'plant'); assert.match(F.put(S, 'plant', -6, -11, 0, 0).msg, /cannot hold/);
});

test('free grid: guests furnish through network commands, with bad input refused', () => {
  const S = fresh(); give(S, 'plant'); const ex = a => LG.net.exec(S, 'p2', 'home', a);
  assert.equal(ex({ op: 'fput', p: 'plant', x: -6, z: -11, lv: 0, r: 0 }).ok, true);
  for (const bad of [{ op: 'fput', p: 'plant', x: 'x', z: 1, lv: 0 }, { op: 'fput', p: { a: 1 }, x: 1, z: 1, lv: 0 }, { op: 'fmove', id: 'q', x: 1, z: 1, lv: 0 }, { op: 'frotate' }, { op: 'fstow', id: {} }]) assert.equal(ex(bad).ok, false);
});
