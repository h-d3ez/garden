/* Wider world: gathering, orchard, flowers, shops, building, family, saving, and the light multiplayer messages. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, H = LG.homestead;
const fresh = () => { const S = LG.state.create('normal', 99); S.weather = { type: 'sunny', left: 1e9 }; S.coins = 2000; LG.nav.setExtra([]); H.sync(S); return S; };
const cmd = (S, op, a = {}, who = 'p1') => H.command(S, who, { op, ...a });
const finish = (S, who, max = 900) => { for (let i = 0; i < max && S.chars[who].act; i++) { LG.actions.update(S, who, 1); LG.actions.update(S, LG.actions.other(who), 1); S.time += 1; } assert.equal(S.chars[who].act, null, 'activity did not finish'); };
/* nine months end in labour: the baby arrives once the labour is over */
const born = S => { S.preg = Math.min(S.preg, 1); H.tick(S, 2); for (let i = 0; i < 600 && S.labor > 0; i++) LG.sim.advance(S, 1); };
const act = (S, who, type, target, extra) => { const r = LG.actions.start(S, who, type, target, extra); assert.ok(r.ok, type + ': ' + r.msg); finish(S, who); };

test('every resource, orchard spot and flower bed can be walked to', () => {
  const S = fresh();
  const spots = [...D.nodes.filter(n => n.z > D.river.z1).map(n => ({ x: n.sx, z: n.sz })), ...Array.from({ length: D.ORCHARD }, (_, i) => ({ x: D.orchardPos(i).x, z: D.orchardPos(i).z + 1.5 })), ...Array.from({ length: D.BEDS }, (_, i) => ({ x: D.bedPos(i).x, z: D.bedPos(i).z + 0.95 }))];
  for (const t of spots) { assert.ok(!LG.nav.blocked(t.x, t.z), 'blocked ' + JSON.stringify(t)); assert.ok(LG.nav.path(S.chars.p1, t), 'no path ' + JSON.stringify(t)); }
});
test('gathering gives materials and the spot has to recover', () => {
  const S = fresh(), i = D.nodes.findIndex(n => n.type === 'wood'), before = S.materials.wood;
  act(S, 'p1', 'gather', i); assert.ok(S.materials.wood >= before + 5);
  assert.equal(LG.actions.start(S, 'p1', 'gather', i).ok, false);
});
test('orchard: locked, then plant, grow and pick', () => {
  const S = fresh(); S.seeds.apple = 1;
  assert.equal(LG.actions.start(S, 'p1', 'plantTree', 0, 'apple').ok, false);
  assert.ok(cmd(S, 'unlock', { k: 'orchard' }).ok); assert.equal(cmd(S, 'unlock', { k: 'orchard' }).ok, false);
  act(S, 'p1', 'plantTree', 0, 'apple'); assert.equal(S.orchard[0].kind, 'apple'); assert.equal(S.seeds.apple, 0);
  Object.assign(S.orchard[0], { age: D.fruits.apple.grow, fruit: D.fruits.apple.cycle });
  act(S, 'p1', 'pickTree', 0); assert.equal(S.food.apple, D.fruits.apple.yield); assert.equal(S.orchard[0].fruit, 0);
});
test('flowers can be grown in the beds once the garden is open', () => {
  const S = fresh(); S.seeds.rose = 1;
  assert.equal(LG.actions.start(S, 'p1', 'plant', 100, 'rose').ok, false);
  cmd(S, 'unlock', { k: 'flowers' });
  assert.equal(LG.actions.start(S, 'p1', 'plant', 100, 'carrot').ok, false, 'beds are for flowers');
  act(S, 'p1', 'plant', 100, 'rose'); S.beds[0].growth = D.crops.rose.grow; act(S, 'p1', 'harvest', 100); assert.ok(S.food.rose > 0); assert.equal(S.beds[0].crop, null);
});
test('shops, trader, transfers, clothes and crafting keep honest counts', () => {
  const S = fresh();
  let coins = S.coins; assert.ok(cmd(S, 'shop', { kind: 'furniture', k: 'chair', n: 1 }).ok); assert.equal(S.furniture.chair, 1); assert.equal(S.coins, coins - D.furn.chair.cost);
  assert.equal(cmd(S, 'shop', { kind: 'furniture', k: 'chair', n: -5 }).ok, false);
  assert.equal(cmd(S, 'shop', { kind: 'general', k: 'pearl', n: 1 }).ok, false, 'rare finds are not sold');
  assert.equal(cmd(S, 'shop', { kind: '__proto__', k: 'x', n: 1 }).ok, false);
  const o = H.offers(S)[0]; S[o.give[0]][o.give[1]] = o.give[2]; assert.ok(cmd(S, 'trade', { n: 0 }).ok); assert.equal(cmd(S, 'trade', { n: 0 }).ok, false);
  S.food.carrot = 2; const seed = S.seeds.carrot; assert.ok(cmd(S, 'transfer', { how: 'seed', bag: 'food', k: 'carrot' }).ok); assert.equal(S.food.carrot, 1); assert.equal(S.seeds.carrot, seed + 1);
  S.wardrobe.coat = 1; S.wardrobe.parka = 1; cmd(S, 'wear', { who: 'p1', k: 'coat' }); cmd(S, 'wear', { who: 'p1', k: 'parka' }); assert.equal(S.wear.p1.top, 'parka'); assert.equal(S.wardrobe.coat, 1);
  assert.ok(cmd(S, 'undress', { who: 'p1', slot: 'top' }).ok); assert.equal(S.wardrobe.parka, 1);
  S.materials.stone = 3; const brick = S.materials.brick; assert.ok(cmd(S, 'make', { k: 'brick' }).ok); assert.equal(S.materials.brick, brick + 3); assert.equal(cmd(S, 'make', { k: 'brick' }).ok, false);
});
test('building uses materials, needs support, refunds, and blocks walking', () => {
  const S = fresh(); S.materials.wood = 50;
  assert.equal(cmd(S, 'place', { p: 'floor', i: 3, j: 2, lv: 1, side: 0 }).ok, false, 'no floating upper floor');
  assert.ok(cmd(S, 'place', { p: 'woodwall', i: 3, j: 2, lv: 0, side: 0 }).ok); assert.equal(S.materials.wood, 48);
  assert.equal(cmd(S, 'place', { p: 'woodwall', i: 3, j: 1, lv: 0, side: 2 }).ok, false, 'the same edge from the other cell');
  const x = D.grid.x0 + 7, z = D.grid.z0 + 4; assert.ok(LG.nav.blocked(x, z));
  assert.ok(cmd(S, 'unplace', { id: S.build[0].id }).ok); assert.equal(S.materials.wood, 50); assert.ok(!LG.nav.blocked(x, z));
  assert.equal(cmd(S, 'place', { p: 'floor', i: -1, j: 0, lv: 0, side: 0 }).ok, false);
});
test('ready-made houses can be entered and make room for children', () => {
  const S = fresh(); Object.assign(S.materials, { wood: 200, stone: 100, brick: 50, glass: 50 });
  assert.equal(H.maxKids(S), 1);
  const r = cmd(S, 'blueprint', { name: 'medium', i: 4, j: 2 }); assert.ok(r.ok, r.msg);
  assert.ok(H.home(S).size >= 2); assert.equal(H.maxKids(S), 3);
  const inside = { x: D.grid.x0 + 4 * 2 + 3, z: D.grid.z0 + 2 * 2 + 3 };
  assert.ok(LG.nav.path(S.chars.p1, inside), 'the door lets people in');
  assert.equal(cmd(S, 'blueprint', { name: 'small', i: 4, j: 2 }).ok, false);
});
test('furniture can be used where it was placed', () => {
  const S = fresh(); S.furniture.bathtub = 1; S.chars.p1.hygiene = 10;
  assert.ok(cmd(S, 'place', { p: 'bathtub', i: 12, j: 1, lv: 0, side: 0 }).ok);
  act(S, 'p1', 'soak', S.build[0].id); assert.ok(S.chars.p1.hygiene > 80);
});
test('family: requirements, birth, care, growing up', () => {
  const S = fresh(); S.rel.love = S.rel.affection = S.rel.trust = S.rel.harmony = 30;
  assert.match(H.familyBlock(S), /crib/); S.furniture.crib = 1; assert.match(H.familyBlock(S), /closer/);
  S.rel.love = S.rel.affection = S.rel.trust = S.rel.harmony = 95; assert.equal(H.familyBlock(S), null);
  act(S, 'p1', 'family'); assert.ok(S.preg > 0); born(S); assert.equal(S.kids.length, 1);
  const k = S.kids[0]; assert.equal(H.stage(k), 'baby'); k.hunger = 20; const coins = S.coins; act(S, 'p1', 'feedKid', k.id); assert.ok(k.hunger > 55); assert.equal(S.coins, coins - 3);
  k.age = 12000; assert.equal(H.stage(k), 'child'); k.energy = 80; k.hunger = 80; Object.assign(S.chars.p1, { energy: 80 }); act(S, 'p1', 'teachKid', k.id); assert.ok(k.learning > 0);
  assert.ok(cmd(S, 'rename', { id: k.id, name: '<b>Sami</b>' }).ok); assert.equal(k.name, 'bSamib');
});
test('a neglected child is never lost', () => {
  const S = fresh(); S.preg = 1; H.tick(S, 2); for (let i = 0; i < 400; i++) { S.time += 30; H.tick(S, 30); }
  assert.equal(S.kids.length, 1); assert.ok(S.kids[0].health >= 15);
});
test('everything new survives saving, and bad data is thrown out', () => {
  const S = fresh(); Object.assign(S.materials, { wood: 200, stone: 100, brick: 50, glass: 50 }); cmd(S, 'unlock', { k: 'orchard' }); cmd(S, 'blueprint', { name: 'small', i: 1, j: 1 });
  S.orchard[2] = { kind: 'mango', age: 5, water: 50, fruit: 0 }; S.preg = 1; S.carrier = 'p2'; born(S); S.wear.p2.hat = 'crown';
  const T = LG.state.parse(LG.state.serialize(S));
  for (const k of ['build', 'orchard', 'unlocks', 'wear', 'materials']) assert.deepEqual(T[k], S[k], k);
  assert.equal(T.kids[0].name, S.kids[0].name);
  const raw = JSON.parse(LG.state.serialize(S)); raw.build.push({ id: 999, p: 'rocket', i: 0, j: 0, lv: 0, e: '' }); raw.orchard[0] = { kind: 'constructor' }; raw.wear.p1.hat = 'boots'; raw.materials.wood = -4;
  const U = LG.state.validate(raw); assert.ok(!U.build.some(b => b.p === 'rocket')); assert.equal(U.orchard[0].kind, null); assert.equal(U.wear.p1.hat, null); assert.equal(U.materials.wood, 0);
});
test('older saves without the new parts still load', () => {
  const raw = JSON.parse(LG.state.serialize(fresh()));
  for (const k of ['materials', 'furniture', 'wardrobe', 'general', 'wear', 'unlocks', 'orchard', 'beds', 'nodes', 'build', 'kids', 'preg', 'traded']) delete raw[k];
  const S = LG.state.validate(raw); assert.equal(S.beds.length, D.BEDS); assert.deepEqual(S.kids, []);
});
test('a household with an orchard and a child keeps running for ten days', () => {
  const S = fresh(); cmd(S, 'unlock', { k: 'orchard' }); S.orchard[0] = { kind: 'apple', age: 9999, water: 80, fruit: 0 }; S.preg = 1; S.food.bread = 20; S.coins = 500;
  for (let i = 0; i < 1440 * 10 && !S.gameOver; i++) { LG.sim.tick(S, 1); LG.ai.think(S, 'p1', true); LG.ai.think(S, 'p2', true); }
  assert.ok(!S.gameOver, S.gameOver); assert.ok(Number.isFinite(S.kids[0].x));
});
test('multiplayer ticks are small and reproduce movement exactly', () => {
  const S = fresh(); LG.actions.start(S, 'p1', 'walk', { x: 8, z: 2 });
  const G = LG.state.parse(LG.state.serialize(S)); G.chars.p1.x = 0;
  LG.sim.advance(S, 3);
  const msg = JSON.stringify(LG.net.light(S)), full = JSON.stringify(LG.net.pack(S).state);
  assert.ok(msg.length < 900, 'tick is ' + msg.length); assert.ok(msg.length * 5 < full.length);
  assert.ok(LG.net.applyLight(G, JSON.parse(msg))); assert.ok(Math.abs(G.chars.p1.x - S.chars.p1.x) < 0.02); assert.equal(G.chars.p1.act.type, 'walk');
  assert.equal(LG.net.applyLight(G, { time: 'x' }), false);
});
test('walking ahead of the last message moves along the path without touching the original', () => {
  const S = fresh(); LG.actions.start(S, 'p1', 'walk', { x: 8, z: 2 });
  const p = S.chars.p1, before = JSON.stringify(p), q = LG.net.ahead(p, p.act, 400, 1);
  assert.ok(LG.dist(p, q) > 0.3); assert.equal(JSON.stringify(p), before);
});
test('the other player can build, shop and care through the same checked requests', () => {
  const S = fresh();
  assert.ok(LG.net.exec(S, 'p2', 'home', { op: 'place', p: 'floor', i: 0, j: 0, lv: 0, side: 0 }).ok);
  assert.equal(LG.net.exec(S, 'p2', 'home', { op: 'toString' }).ok, false);
  assert.equal(LG.net.exec(S, 'p2', 'action', { type: 'gather', target: 9999 }).ok, false);
  assert.equal(LG.net.exec(S, 'p2', 'action', { type: 'feedKid', target: 'x' }).ok, false);
});
test('the partner walking over for a hug keeps valid numbers', () => {
  const S = fresh(); Object.assign(S.chars.p1, { x: 5, z: 2 }); S.time += 300; const r = LG.actions.start(S, 'p1', 'date'); assert.ok(r.ok, r.msg); assert.equal(S.chars.p2.act.stage, 'walk');
  for (let i = 0; i < 5; i++) LG.actions.update(S, 'p2', 1);
  assert.ok(Number.isFinite(S.chars.p2.act.walked));
});
