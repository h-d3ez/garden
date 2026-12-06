/* Soil, disease, bridges, storage buildings, upper floors, redecorating and growing animals. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, H = LG.homestead, Es = LG.estate, E = LG.economy;
const fresh = () => { const S = LG.state.create('normal', 99); S.weather = { type: 'cloudy', left: 1e9 }; S.coins = 5000; H.sync(S); return S; };
const rich = S => Object.assign(S.materials, { wood: 200, stone: 100, brick: 50, glass: 40, sand: 40 });
const cmd = (S, op, a = {}, who = 'h') => H.command(S, who, { op, ...a });
const finish = (S, who) => { for (let i = 0; i < 1200 && S.chars[who].act; i++) { LG.actions.update(S, who, 0.5); LG.actions.update(S, LG.actions.other(who), 0.5); S.time += 0.5; } assert.equal(S.chars[who].act, null, 'activity did not finish'); };
const act = (S, who, type, target, extra) => { const r = LG.actions.start(S, who, type, target, extra); assert.ok(r.ok, type + ': ' + r.msg); finish(S, who); };
const upstairs = () => { const S = fresh(); rich(S); const r = cmd(S, 'blueprint', { name: 'tall', i: 5, j: 1 }); assert.ok(r.ok, r.msg); return S; };
const stairs = S => S.build.find(b => b.p === 'stairs');
const reload = S => LG.state.parse(LG.state.serialize(S));

test('soil: each plot has ground of its own, which can be changed and survives a harvest', () => {
  const S = fresh(); rich(S);
  assert.equal(Es.soilOf(0, S.plots[0]), 'sandy'); assert.equal(Es.soilOf(4, S.plots[4]), 'clay');
  assert.equal(LG.actions.start(S, 'h', 'amend', 0, 'sandy').ok, false, 'already sandy');
  act(S, 'h', 'amend', 0, 'clay'); assert.equal(S.plots[0].soil, 'clay');
  act(S, 'h', 'amend', 0, 'compost'); assert.equal(S.plots[0].compost, 3); assert.equal(S.supplies.compost, 0);
  act(S, 'h', 'plant', 0, 'carrot'); assert.equal(S.plots[0].soil, 'clay');
  S.plots[0].growth = D.crops.carrot.grow; act(S, 'h', 'harvest', 0);
  assert.equal(S.plots[0].crop, null); assert.equal(S.plots[0].soil, 'clay'); assert.equal(S.plots[0].compost, 2);
  assert.equal(LG.actions.start(S, 'h', 'amend', 0, '__proto__').ok, false);
});
test('soil: the right soil grows faster, sandy soil dries sooner than clay', () => {
  const S = fresh(); S.coop = true;
  for (const i of [0, 4]) Object.assign(S.plots[i], { crop: 'carrot', water: 80, immune: 1e9 });
  LG.sim.advance(S, 120);
  assert.ok(S.plots[0].growth > S.plots[4].growth); assert.ok(S.plots[0].water < S.plots[4].water);
});
test('disease: weakens a plant, spreads, can be treated, and never happens while away', () => {
  const S = fresh(); S.coop = true; S.difficulty = 'relaxed';
  Object.assign(S.plots[0], { crop: 'tomato', water: 80, sick: 'blight' }); Object.assign(S.plots[1], { crop: 'tomato', water: 80 });
  let spread = false;
  for (let i = 0; i < 200 && !spread; i++) { for (const p of [S.plots[0], S.plots[1]]) { p.water = 80; p.health = 100; } LG.sim.advance(S, 200); spread = !!S.plots[1].sick; }
  assert.ok(spread, 'it never spread');
  S.plots[0].sick = 'blight'; S.plots[0].health = 90; LG.sim.advance(S, 100); assert.ok(S.plots[0].health < 90);
  S.supplies.remedy = 0; assert.equal(LG.actions.start(S, 'h', 'treat', 0).ok, false);
  assert.ok(cmd(S, 'shop', { kind: 'supplies', k: 'remedy', n: 1 }).ok);
  act(S, 'h', 'treat', 0); assert.equal(S.plots[0].sick, ''); assert.ok(S.plots[0].immune > 1000); assert.equal(S.supplies.remedy, 0);
  const T = fresh(); T.offline = true; Object.assign(T.plots[0], { crop: 'tomato', water: 100, sick: 'pests', health: 60 });
  for (let i = 0; i < 2000; i++) { T.plots[0].water = 100; Es.disease(T, 0, T.plots[0], 1); }
  assert.equal(T.plots[0].health, 60);
});
test('disease turns up by itself over a few days, and the partner treats it', () => {
  const S = fresh(); let n = 0;
  for (let i = 0; i < 20000; i++) { const p = S.plots[2]; Object.assign(p, { crop: 'tomato', water: 80, growth: 100, health: 100 }); Es.disease(S, 2, p, 1); if (p.sick) { n++; p.sick = ''; } }
  assert.ok(n > 0 && n < 5, 'cases in two weeks on one plot: ' + n);
  const T = fresh(); Object.assign(T.plots[3], { crop: 'tomato', water: 90, sick: 'mildew' }); T.chars.l.creativity = 100;
  assert.ok(LG.ai.options(T, 'l', false).some(o => o.type === 'treat' && o.target === 3));
});
test('bridge: the meadow is closed until a bridge is built, then everything there is reachable', () => {
  const S = fresh(), north = D.nodes.map((n, i) => [n, i]).filter(([n]) => n.z < D.river.z0);
  assert.ok(north.length >= 6);
  for (const [n] of north) assert.equal(LG.nav.path(S.chars.h, { x: n.sx, z: n.sz }), null);
  S.materials.wood = 0; assert.equal(LG.actions.start(S, 'h', 'bridge', 1).ok, false);
  rich(S); const wood = S.materials.wood; act(S, 'h', 'bridge', 1);
  assert.ok(S.bridges[1]); assert.equal(S.materials.wood, wood - D.BRIDGE_COST.wood);
  assert.equal(LG.actions.start(S, 'h', 'bridge', 1).ok, false, 'only once');
  for (const [n] of north) assert.ok(LG.nav.path(S.chars.h, { x: n.sx, z: n.sz }), 'no path to ' + n.type);
  Object.assign(S.materials, { wood: 20, stone: 10 }); const iron = S.materials.iron, i = north.find(([n]) => n.type === 'ore')[1];
  act(S, 'h', 'gather', i); assert.ok(S.materials.iron >= iron + 3);
  const T = reload(S); assert.deepEqual(T.bridges, [false, true]);
});
test('nobody is left standing in the stream', () => {
  const S = fresh(); S.chars.h.z = -22.5; S.chars.h.x = 0; Es.settle(S); assert.ok(S.chars.h.z > D.river.z1);
});
test('storage buildings add room and cannot be removed while they hold it', () => {
  const S = fresh(); rich(S); const base = E.cap(S, 'materials');
  assert.ok(cmd(S, 'place', { p: 'shed', i: 2, j: 2, lv: 0, side: 0 }).ok);
  assert.equal(E.cap(S, 'materials'), base + 250); assert.equal(E.cap(S, 'food'), E.CAP.food);
  assert.ok(cmd(S, 'place', { p: 'pantry', i: 4, j: 2, lv: 0, side: 0 }).ok); assert.equal(E.cap(S, 'food'), E.CAP.food + 100);
  S.materials.wood = E.cap(S, 'materials') - E.total(S, 'materials') + S.materials.wood;
  const id = S.build.find(b => b.p === 'shed').id;
  assert.equal(cmd(S, 'unplace', { id }).ok, false);
  S.materials.wood = 10; assert.ok(cmd(S, 'unplace', { id }).ok);
  assert.equal(cmd(S, 'place', { p: 'barn', i: 6, j: 2, lv: 1, side: 0 }).ok, false);
});
test('upper floors: walk up the stairs, use furniture there, and come back down', () => {
  const S = upstairs(), st = stairs(S), G = D.grid;
  S.furniture.bed = 1; const bed = cmd(S, 'place', { p: 'bed', i: 5, j: 3, lv: 1, side: 0 }); assert.ok(bed.ok, bed.msg);
  S.chars.h.x = -8; S.chars.h.z = 16.5; S.chars.h.energy = 40;
  const target = Es.climbTarget(S, st, true);
  const r = LG.net.exec(S, 'h', 'action', { type: 'walk', target }); assert.ok(r.ok, r.msg);
  let between = false;
  for (let i = 0; i < 600 && S.chars.h.act; i++) { LG.actions.update(S, 'h', 0.1); if (S.chars.h.y > 0.2 && S.chars.h.y < 1.3) between = true; Es.settle(S); }
  assert.equal(S.chars.h.y, G.storey); assert.ok(between, 'never seen on the stairs');
  const id = S.build.find(b => b.p === 'bed').id;
  act(S, 'h', 'bunk', id); assert.equal(S.chars.h.y, G.storey); assert.ok(S.chars.h.energy > 90);
  const down = LG.net.exec(S, 'h', 'action', { type: 'walk', target: Es.groundTarget(S, 'h') }); assert.ok(down.ok, down.msg); finish(S, 'h'); assert.equal(S.chars.h.y, 0);
  Object.assign(S.chars.h, Es.climbTarget(S, st, true));
  act(S, 'h', 'drink'); assert.equal(S.chars.h.y, 0, 'came down for water');
});
test('upper floors: the partner can follow, and walls and missing floors are respected', () => {
  const S = upstairs(), st = stairs(S), G = D.grid;
  const top = Es.climbTarget(S, st, true); Object.assign(S.chars.h, top);
  S.chars.l.x = -8; S.chars.l.z = 16.5; S.rel.argument = false;
  const r = LG.actions.start(S, 'l', 'hug'); assert.ok(r.ok, r.msg); S.coop = false; finish(S, 'l');
  assert.equal(S.chars.l.y, G.storey); assert.equal(S.chars.h.y, G.storey);
  assert.equal(LG.net.exec(S, 'h', 'action', { type: 'walk', target: { x: 10, z: 25, y: G.storey } }).ok, false, 'no floor there');
  assert.equal(LG.net.exec(S, 'h', 'action', { type: 'walk', target: { x: 10, z: 25, y: 'up' } }).ok, false);
  const x0 = G.x0 + 5 * 2, z0 = G.z0 + 2;
  assert.ok(LG.nav.blocked(x0, z0 + 1, G.storey), 'upstairs wall is solid');
  assert.equal(cmd(S, 'unplace', { id: st.id }).ok, false, 'stairs stay while someone is up there');
});
test('upper floors: every square of a two-storey house can be reached', () => {
  const S = upstairs(), G = D.grid, from = { x: -8, z: 16.5, y: 0 };
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    const to = { x: G.x0 + (5 + a) * 2 + 1, z: G.z0 + (1 + b) * 2 + 1, y: G.storey };
    const p = LG.nav.path(from, to); assert.ok(p, 'no way to ' + a + ',' + b);
    const end = p[p.length - 1]; assert.equal(end.y, G.storey); assert.ok(LG.dist(end, to) < 0.7, 'ended elsewhere ' + a + ',' + b);
    assert.ok(LG.nav.path(end, from), 'no way back from ' + a + ',' + b);
  }
});
test('upper floors: saved, sent to the other player, and repaired if the floor is gone', () => {
  const S = upstairs(), st = stairs(S), G = D.grid;
  Object.assign(S.chars.h, Es.climbTarget(S, st, true));
  let T = reload(S); H.sync(T); Es.settle(T); assert.equal(T.chars.h.y, G.storey);
  const U = reload(S); assert.ok(LG.net.applyLight(U, JSON.parse(JSON.stringify(LG.net.light(S))))); assert.equal(U.chars.h.y, G.storey);
  T.build = []; H.sync(T); Es.settle(T); assert.equal(T.chars.h.y, 0);
});
test('stairs work whichever sides of them are walled in', () => {
  for (const walls of [[2], [2, 3], [2, 3, 1], [3, 1], [0, 2]]) {
    const S = fresh(); rich(S);
    for (const side of walls) assert.ok(cmd(S, 'place', { p: 'woodwall', i: 6, j: 3, lv: 0, side }).ok);
    assert.ok(cmd(S, 'place', { p: 'stairs', i: 6, j: 3, lv: 0, side: 0 }).ok);
    assert.ok(cmd(S, 'place', { p: 'floor', i: 7, j: 3, lv: 1, side: 0 }).ok || cmd(S, 'place', { p: 'floor', i: 6, j: 3, lv: 1, side: 0 }).ok);
    const st = stairs(S); S.chars.h.x = -8; S.chars.h.z = 16.5;
    for (const up of [true, false]) { const r = LG.net.exec(S, 'h', 'action', { type: 'walk', target: Es.climbTarget(S, st, up) }); assert.ok(r.ok, walls + (up ? ' up: ' : ' down: ') + r.msg); finish(S, 'h'); assert.equal(S.chars.h.y, up ? D.grid.storey : 0, walls + ' ' + up); }
  }
});
test('someone called away halfway up the stairs is not left standing inside them', () => {
  const S = upstairs(), st = stairs(S), p = S.chars.h; p.x = -8; p.z = 16.5;
  assert.ok(LG.actions.start(S, 'h', 'walk', Es.climbTarget(S, st, true)).ok);
  let n = 0; while (!(p.y > 0.1 && p.y < D.grid.storey / 2) && n++ < 4000) LG.actions.update(S, 'h', 0.05);
  assert.ok(p.y > 0.1, 'caught on the stairs'); p.act = null; Es.settle(S);
  assert.equal(LG.nav.blocked(p.x, p.z, p.y), false); assert.ok(p.y === 0 || p.y === D.grid.storey);
});
test('plant protection on an empty square survives saving', () => {
  const S = fresh(); S.plots[2].immune = 500; assert.equal(reload(S).plots[2].immune, 500);
});
test('stairs cannot go on the top storey', () => {
  const S = fresh(); rich(S);
  assert.equal(cmd(S, 'place', { p: 'stairs', i: 2, j: 2, lv: D.grid.levels - 1, side: 0 }).ok, false);
});
test('redecorating: paint costs coins, furniture moves in and out of the house', () => {
  const S = fresh(), coins = S.coins;
  assert.ok(cmd(S, 'paint', { what: 'wall', c: 2 }).ok); assert.equal(S.house.wall, 2); assert.equal(S.coins, coins - D.PAINT_COST.wall);
  assert.ok(cmd(S, 'paint', { what: 'floor', id: 3, c: 1 }).ok); assert.ok(cmd(S, 'paint', { what: 'furn', id: 'sofa', c: 2 }).ok);
  for (const bad of [{ what: '__proto__', c: 0 }, { what: 'floor', id: 99, c: 1 }, { what: 'furn', id: 'x', c: 1 }, { what: 'wall', c: -1 }]) assert.equal(cmd(S, 'paint', bad).ok, false);
  assert.equal(cmd(S, 'decor', { slot: 0, k: 'plant' }).ok, false, 'none owned');
  S.furniture.plant = 1; S.furniture.crib = 1;
  assert.ok(cmd(S, 'decor', { slot: 0, k: 'plant' }).ok); assert.equal(S.furniture.plant, 0);
  assert.ok(cmd(S, 'decor', { slot: 0, k: 'crib' }).ok); assert.equal(S.furniture.plant, 1); assert.equal(H.command(S, 'h', { op: 'decor', slot: 1, k: 'bathtub' }).ok, false);
  const T = reload(S); assert.deepEqual([T.house.wall, T.house.floors[3], T.house.tint.sofa, T.house.decor[0]], [2, 1, 2, 'crib']);
  assert.ok(cmd(S, 'decor', { slot: 0, k: '' }).ok); assert.equal(S.furniture.crib, 1);
});
test('animals are born small, grow when cared for, and only adults lay eggs', () => {
  const S = fresh(); S.coop = true; S.difficulty = 'relaxed'; LG.economy.buy(S, 'pet', 'chicken');
  const p = S.pets[0]; assert.equal(Es.petStage(p), 0); assert.ok(Es.petSize(p) < 0.6);
  const keep = n => { for (let i = 0; i < n; i += 60) { Object.assign(p, { hunger: 90, thirst: 90, health: 100, clean: 90, happiness: 80 }); LG.sim.advance(S, 60); } };
  keep(1500); assert.equal(p.hasEgg, false);
  keep(1500); assert.equal(Es.petStage(p), 1); keep(4400); assert.equal(Es.petStage(p), 2); assert.equal(Es.petSize(p), 1);
  keep(1500); assert.equal(p.hasEgg, true);
  const q = { type: 'dog', age: 0, hunger: 10, thirst: 10, health: 30 }; Es.grow(S, q, 100); assert.ok(q.age < 50);
});
test('older saves load: grown animals, natural soil, no bridges, original house', () => {
  const S = fresh(); LG.economy.buy(S, 'pet', 'dog'); const raw = JSON.parse(LG.state.serialize(S));
  delete raw.pets[0].age; delete raw.bridges; raw.house = { clean: 50 }; delete raw.chars.h.y;
  for (const p of raw.plots) { delete p.soil; delete p.sick; delete p.compost; delete p.immune; }
  const T = LG.state.parse(JSON.stringify(raw));
  assert.equal(Es.petStage(T.pets[0]), 2); assert.deepEqual(T.bridges, [false, false]); assert.equal(T.house.wall, 0); assert.equal(T.house.floors.length, D.rooms.length); assert.equal(T.plots[0].soil, ''); assert.equal(T.chars.h.y, 0);
  raw.plots[0] = { crop: 'carrot', sick: 'plague', soil: 'gold', compost: 99 }; raw.house.decor = ['bathtub'];
  const U = LG.state.parse(JSON.stringify(raw)); assert.equal(U.plots[0].sick, ''); assert.equal(U.plots[0].soil, ''); assert.equal(U.plots[0].compost, 3); assert.equal(U.house.decor[0], '');
});
test('the other player’s requests for the new things are checked', () => {
  const S = fresh(); const x = (type, target, extra) => LG.net.exec(S, 'l', 'action', { type, target, extra });
  assert.equal(x('bridge', 9).ok, false); assert.equal(x('bridge', -1).ok, false); assert.equal(x('amend', 0, 'lava').ok, false); assert.equal(x('treat', 500).ok, false); assert.equal(x('amend', 'a', 'clay').ok, false);
});
