/* Headless simulation tests:  node --test tests/ */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data;
const fresh = (d = 'normal') => LG.state.create(d, 12345);
const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const finish = (S, who, max = 600) => { for (let i = 0; i < max && S.chars[who].act; i++) { LG.actions.update(S, who, 1); LG.actions.update(S, LG.actions.other(who), 1); S.time += 1; } };

test('every activity spot is reachable, through doors not walls', () => {
  const S = fresh();
  const targets = [D.spots.bed.p1, D.spots.bed.p2, D.spots.bath, D.spots.bench, D.spots.sofa.p1, D.spots.sofa.p2, D.spots.table.p1, D.spots.table.p2, D.spots.counter, D.spots.sink, D.spots.tidy, D.spots.trough, D.spots.water, D.spots.picnic.p1, D.spots.picnic.p2,
    ...Array.from({ length: D.MAX_PLOTS }, (_, i) => ({ x: D.plotPos(i).x, z: D.plotPos(i).z + 0.95 }))];
  for (const from of [S.chars.p1, S.chars.p2]) for (const t of targets) {
    assert.ok(!LG.nav.blocked(t.x, t.z), 'spot inside an obstacle ' + JSON.stringify(t));
    const p = LG.nav.path(from, t); assert.ok(p, 'no path to ' + JSON.stringify(t));
    let at = from; for (const q of p) { assert.ok(LG.nav.clear(at, q), 'path crosses an obstacle'); at = q; }
  }
});
test('character walks to the destination', () => {
  const S = fresh(); LG.actions.start(S, 'p1', 'walk', { x: 8, z: 2 }); finish(S, 'p1');
  assert.ok(LG.dist(S.chars.p1, { x: 8, z: 2 }) < 0.1);
});
test('feeding uses real food and restores hunger; none left means refusal', () => {
  const S = fresh(); S.chars.p1.hunger = 30; const before = S.food.meal;
  assert.ok(LG.actions.start(S, 'p1', 'eat', 'meal').ok); finish(S, 'p1');
  assert.ok(S.chars.p1.hunger > 75); assert.equal(S.food.meal, before - 1);
  assert.equal(LG.actions.start(S, 'p1', 'eat', 'meal').ok, false);
});
test('plant, water, grow, harvest', () => {
  const S = fresh(); const seeds = S.seeds.carrot;
  assert.ok(LG.actions.start(S, 'p1', 'plant', 0, 'carrot').ok); finish(S, 'p1');
  assert.equal(S.plots[0].crop, 'carrot'); assert.equal(S.seeds.carrot, seeds - 1);
  assert.equal(LG.actions.start(S, 'p1', 'harvest', 0).ok, false);
  assert.ok(LG.actions.start(S, 'p1', 'water', 0).ok); finish(S, 'p1'); assert.equal(S.plots[0].water, 100);
  S.plots[0].growth = D.crops.carrot.grow; const c = S.food.carrot;
  assert.ok(LG.actions.start(S, 'p1', 'harvest', 0).ok); finish(S, 'p1');
  assert.equal(S.food.carrot, c + 2); assert.equal(S.seeds.carrot, seeds, 'a healthy harvest returns a seed'); assert.equal(S.plots[0].crop, null);
});
test('unwatered plants wilt and die', () => {
  const S = fresh(); S.chars.p2.alive = false; S.chars.p1.alive = false; S.weather = { type: 'sunny', left: 1e9 };
  S.plots[0] = { crop: 'tomato', growth: 0, water: 20, health: 100, dead: false };
  LG.sim.advance(S, 1400); assert.ok(S.plots[0].dead);
});
test('a normal household can feed itself for 20 days', () => {
  for (const d of ['normal', 'survival']) {
    const S = fresh(d);
    for (let i = 0; i < 1440 * 20 && !S.gameOver; i++) { LG.sim.tick(S, 1); LG.ai.think(S, 'p1', true); }
    console.log('   ', d, S.gameOver || 'alive', 'coins', S.coins, 'food', LG.economy.total(S, 'food'), 'seeds', LG.economy.total(S, 'seeds'));
    assert.ok(!S.gameOver, S.gameOver);
  }
});
test('inventories never go negative; invalid trades refused', () => {
  const S = fresh(); S.coins = 0;
  assert.equal(LG.economy.buy(S, 'seed', 'pumpkin').ok, false); assert.equal(LG.economy.buy(S, 'pet', 'dog').ok, false);
  assert.equal(LG.economy.sell(S, 'food', 'pumpkin').ok, false); assert.equal(LG.economy.take(S, 'food', 'bread', -5), false);
  assert.equal(LG.economy.take(S, 'food', 'bread', 999), false); assert.equal(S.coins, 0); assert.ok(Object.values(S.food).every(v => v >= 0));
  S.coins = 100000; S.seeds.carrot = LG.economy.CAP.seeds; assert.equal(LG.economy.buy(S, 'seed', 'carrot').ok, false); assert.equal(S.coins, 100000);
});
test('neglect: normal difficulty kills, relaxed never does', () => {
  for (const [d, dies] of [['normal', true], ['survival', true], ['relaxed', false]]) {
    const S = fresh(d); S.chars.p2.alive = false; for (const k in S.food) S.food[k] = 0; for (const k in S.seeds) S.seeds[k] = 0; S.coins = 0; S.aidDay = 1e9;
    let t = 0; while (!S.gameOver && t < 1440 * 8) { S.aidDay = LG.clock(S).day; LG.sim.advance(S, 60); t += 60; }
    assert.equal(!S.chars.p1.alive, dies, d + ' ' + S.chars.p1.health);
    console.log('   ', d, dies ? 'died after ' + (t / 60) + ' game hours' : 'survived at health ' + S.chars.p1.health.toFixed(0));
  }
});
test('long unhappiness causes depression, recovery lifts it', () => {
  const S = fresh(); const p = S.chars.p1;
  for (let i = 0; i < 1500; i++) { p.happiness = 5; p.hunger = p.thirst = p.energy = 80; LG.sim.tick(S, 1); }
  assert.ok(p.depressed);
  for (let i = 0; i < 600; i++) { p.happiness = 80; p.hunger = p.thirst = p.energy = 80; LG.sim.tick(S, 1); }
  assert.ok(!p.depressed);
});
test('relationship: gifts and hugs help, neglect hurts, arguments can be mended', () => {
  const S = fresh(); S.food.sunflower = 1; const a = S.rel.affection;
  assert.ok(LG.actions.start(S, 'p1', 'gift', 'sunflower').ok); finish(S, 'p1'); assert.ok(S.rel.affection > a + 8);
  LG.rel.startArgument(S, 'test'); assert.equal(LG.actions.start(S, 'p1', 'hug').ok, false);
  assert.ok(LG.actions.start(S, 'p1', 'apologise').ok); finish(S, 'p1'); assert.equal(S.rel.argument, false);
  const T = fresh(); const b = T.rel.affection; T.chars.p2.x = 15; T.chars.p2.z = -15;
  for (let i = 0; i < 1440; i++) { T.rel.apartFor = 700; for (const w of ['p1', 'p2']) Object.assign(T.chars[w], { hunger: 80, thirst: 80, energy: 80 }); LG.sim.tick(T, 1); }
  assert.ok(T.rel.affection < b);
});
test('dialogue does not immediately repeat', () => {
  const S = fresh(); const l = Array.from({ length: 12 }, () => LG.rel.line(S)); l.forEach((x, i) => i && assert.notEqual(x, l[i - 1])); assert.ok(new Set(l).size >= 7);
});
test('AI priorities respond to needs', () => {
  for (const [need, type] of [['thirst', 'drink'], ['hunger', 'eat'], ['energy', 'sleep'], ['hygiene', 'bathe']]) {
    const S = fresh(); S.time = 600; S.chars.p2[need] = 5; if (need === 'hunger') S.food.meal = 3;
    LG.ai.think(S, 'p2', false); assert.equal(S.chars.p2.act.type, type, need);
  }
  const S = fresh(); S.time = 600; S.plots[3] = { crop: 'corn', growth: 10, water: 3, health: 90, dead: false }; Object.assign(S.chars.p2, { hunger: 90, thirst: 90, energy: 90, hygiene: 90, social: 90 });
  LG.ai.think(S, 'p2', false); assert.equal(S.chars.p2.act.type, 'water'); assert.equal(S.chars.p2.act.target, 3);
});
test('the computer partner lives autonomously for 7 days', () => {
  const S = fresh(); S.coins = 500; for (const k in S.seeds) S.seeds[k] = 6; LG.economy.buy(S, 'pet', 'chicken'); LG.economy.buy(S, 'pet', 'dog'); S.supplies.petfood = 30;
  const did = {}; let minH = 100;
  for (let i = 0; i < 1440 * 7; i++) {
    Object.assign(S.chars.p1, { hunger: 80, thirst: 80, energy: 80, health: 100 });
    LG.sim.tick(S, 1); const a = S.chars.p2.act; if (a && a.stage === 'do') did[a.type] = (did[a.type] || 0) + 1; minH = Math.min(minH, S.chars.p2.health);
  }
  console.log('    minutes by activity', JSON.stringify(did)); console.log('    partner min health', minH.toFixed(0), 'happiness', S.chars.p2.happiness.toFixed(0), 'pets', S.pets.length, 'coins', S.coins);
  assert.ok(S.chars.p2.alive && minH > 60);
  for (const t of ['sleep', 'eat', 'drink', 'water', 'harvest', 'plant', 'bathe', 'fillFeed']) assert.ok(did[t], 'never did ' + t);
});
test('playing as player two: player one runs on their own', () => {
  const S = fresh(); assert.ok(LG.state.choose(S, 'p2')); S.coins = 500; for (const k in S.seeds) S.seeds[k] = 6; LG.economy.buy(S, 'pet', 'dog'); S.supplies.petfood = 30;
  const did = new Set(); let said = ''; LG.on((type, text, st) => { if (st === S && type === 'say') said += text; });
  for (let i = 0; i < 1440 * 5; i++) { Object.assign(S.chars.p2, { hunger: 80, thirst: 80, energy: 80, health: 100 }); assert.ok(!S.chars.p2.act || ['engaged', 'nap'].includes(S.chars.p2.act.type) || S.chars.p2.act.social, 'AI moved the player'); LG.sim.tick(S, 1); const a = S.chars.p1.act; if (a && a.stage === 'do') did.add(a.type); }
  assert.ok(S.chars.p1.alive && S.chars.p1.health > 60); for (const t of ['sleep', 'eat', 'drink', 'water', 'harvest', 'bathe']) assert.ok(did.has(t), 'player one never did ' + t);
  assert.ok(!said.includes('Player 2: “'), said);
  S.chars.p1.act = null; S.chars.p2.act = null; said = ''; assert.ok(LG.actions.start(S, 'p2', 'talk').ok); finish(S, 'p2'); assert.ok(said.startsWith('Player 1:'), said);
  const st = mem(); LG.state.save(S, st); const r = LG.state.load(st).state; assert.equal(r.player, 'p2'); assert.equal(r.chosen, true);
});
test('save, load and corruption recovery', () => {
  const st = mem(), S = fresh(); S.coins = 321; S.plots[2] = { crop: 'corn', growth: 50, water: 50, health: 90, dead: false }; LG.economy.buy(S, 'pet', 'cat'); S.chars.p2.x = 7;
  assert.ok(LG.state.save(S, st)); let r = LG.state.load(st);
  assert.equal(r.source, 'save'); assert.equal(r.state.coins, S.coins); assert.equal(r.state.plots[2].crop, 'corn'); assert.equal(r.state.pets.length, 1); assert.equal(r.state.chars.p2.x, 7);
  S.coins = 999; LG.state.save(S, st); st.setItem(LG.state.KEY, '{broken'); r = LG.state.load(st); assert.equal(r.source, 'backup');
  const bad = JSON.parse(LG.state.serialize(fresh())); bad.food.carrot = -9; bad.coins = 'lots'; bad.chars.p1.hunger = 1e9; bad.plots = [{ crop: 'nope' }];
  const v = LG.state.validate(bad); assert.equal(v.food.carrot, 0); assert.ok(v.coins >= 0); assert.equal(v.chars.p1.hunger, 100); assert.equal(v.plots.length, 12);
  const old = mem(); old.setItem('somebody-elses-key', '{"version":2}');
  r = LG.state.load(old); assert.equal(r.source, 'new'); assert.equal(old.getItem('somebody-elses-key'), '{"version":2}', 'other saves are left alone');
  assert.throws(() => LG.state.parse('{"version":2,"chars":{},"plots":[]}'));
});
test('offline progress advances the world but never kills', () => {
  const S = fresh('survival'); LG.economy.buy(S, 'pet', 'duck'); S.coins = 0; for (const k in S.food) S.food[k] = 0;
  S.plots[0] = { crop: 'corn', growth: 0, water: 60, health: 100, dead: false }; const t = S.time; S.savedAt = Date.now() - 7 * 864e5;
  const r = LG.sim.offline(S); assert.ok(r); assert.equal(S.time - t, LG.sim.OFFLINE_CAP); assert.ok(S.chars.p1.alive && S.chars.p2.alive && !S.gameOver); assert.equal(S.pets.length, 1); assert.ok(S.plots[0].growth > 0 || S.food.corn > 0);
});
test('fuzz: random actions for 20 days keep state valid', () => {
  const S = fresh('relaxed'); let seed = 7; const rnd = n => (seed = (seed * 16807) % 2147483647) % n; const types = Object.keys(LG.actions.defs).filter(t => t !== 'engaged' && t !== 'walk'); S.coins = 2000;
  for (let i = 0; i < 28800; i++) {
    if (i % 17 === 0) { const t = types[rnd(types.length)]; const target = /gift|eat/.test(t) ? Object.keys(S.food)[rnd(10)] : /Pet|collect/.test(t) ? (S.pets[0] || {}).id : rnd(12); LG.actions.start(S, rnd(2) ? 'p1' : 'p2', t, target); }
    if (i % 211 === 0) LG.economy.buy(S, ['seed', 'pet', 'good'][rnd(3)], ['carrot', 'chicken', 'bread', 'petfood'][rnd(4)]);
    LG.sim.tick(S, 1);
  }
  const v = JSON.parse(LG.state.serialize(S)); LG.state.validate(v);
  assert.ok(S.coins >= 0); for (const b of ['food', 'seeds', 'supplies']) assert.ok(Object.values(S[b]).every(n => Number.isInteger(n) && n >= 0));
  for (const p of Object.values(S.chars)) for (const k of ['hunger', 'energy', 'health', 'happiness', 'x', 'z']) assert.ok(Number.isFinite(p[k]));
});

test('long routes are found quickly (regression: rounding once flooded the search queue)', () => {
  const a = { x: 13.422804735332171, z: -9.648507911548256 }, b = { x: -13.597709089330262, z: 13.896449131842914 };
  const t = Date.now(); for (let i = 0; i < 20; i++) assert.ok(LG.nav.path(a, b));
  assert.ok(Date.now() - t < 2000, 'took ' + (Date.now() - t) + 'ms');
});
test('berry bushes and fishing spots are reachable', () => {
  const S = fresh();
  for (const t of [...D.bushes.map(b => ({ x: b.sx, z: b.sz })), D.spots.fishing.p1, D.spots.fishing.p2]) { assert.ok(!LG.nav.blocked(t.x, t.z), JSON.stringify(t)); assert.ok(LG.nav.path(S.chars.p1, t)); }
});
test('picking berries gives food, then the bush must regrow; bare in winter', () => {
  const S = fresh(); assert.ok(LG.actions.start(S, 'p1', 'forage', 0).ok); finish(S, 'p1');
  assert.equal(S.food.berries, 3); assert.equal(LG.actions.start(S, 'p1', 'forage', 0).ok, false);
  S.time += 1441; assert.ok(LG.actions.start(S, 'p1', 'forage', 0).ok); LG.actions.stop(S, 'p1');
  S.time = 1440 * D.DAYS_PER_SEASON * 3 + 600; assert.match(LG.actions.start(S, 'p1', 'forage', 1).msg, /winter/);
  assert.equal(LG.actions.start(S, 'p1', 'forage', 99).ok, false);
});
test('fishing catches fish most of the time and never in a storm', () => {
  const S = fresh(); let caught = 0;
  for (let i = 0; i < 40; i++) { S.food.fish = 0; S.chars.p1.energy = 90; S.weather = { type: 'cloudy', left: 1e9 }; assert.ok(LG.actions.start(S, 'p1', 'fish').ok); finish(S, 'p1'); if (S.food.fish) caught++; }
  assert.ok(caught > 15 && caught < 40, 'caught ' + caught);
  S.weather.type = 'storm'; assert.equal(LG.actions.start(S, 'p1', 'fish').ok, false);
});
test('water all and harvest all work through every plot that needs it, and stop', () => {
  const S = fresh(); for (let i = 0; i < 5; i++) S.plots[i] = { crop: 'carrot', growth: 0, water: 10, health: 100, dead: false };
  assert.ok(LG.actions.start(S, 'p1', 'water', 0, 'all').ok); finish(S, 'p1');
  assert.ok(S.plots.slice(0, 5).every(p => p.water > 80)); assert.equal(S.chars.p1.act, null);
  S.plots.slice(0, 5).forEach(p => p.growth = D.crops.carrot.grow);
  assert.ok(LG.actions.start(S, 'p1', 'harvest', LG.actions.nextJob(S, 'p1', 'harvest'), 'all').ok); finish(S, 'p1');
  assert.equal(S.food.carrot, 10); assert.ok(S.plots.every(p => !p.crop));
});
test('selling spares keeps a reserve', () => {
  const S = fresh(); S.food.carrot = 20; S.food.fish = 3; const c = S.coins;
  assert.ok(LG.economy.sellExtras(S).ok); assert.equal(S.food.carrot, 6); assert.equal(S.food.fish, 3); assert.equal(S.coins, c + 14 * D.crops.carrot.sell);
  assert.equal(LG.economy.sellExtras(S).ok, false);
});
test('a tip suggests something possible without changing the game', () => {
  const S = fresh(); S.chars.p1.thirst = 10; LG.state.newPet && S.pets.push(LG.state.newPet(S, 'cat'));
  const before = LG.state.serialize(S).replace(/"savedAt":\d+/, ''); const tip = LG.ai.suggest(S);
  assert.equal(tip.type, 'drink'); assert.equal(LG.state.serialize(S).replace(/"savedAt":\d+/, ''), before);
});
test('an activity carries on after saving and loading', () => {
  const S = fresh(); S.chars.p1.energy = 30; LG.actions.start(S, 'p1', 'sleep'); finish(S, 'p1', 40);
  const T = LG.state.parse(LG.state.serialize(S)); assert.equal(T.chars.p1.act.type, 'sleep'); assert.equal(T.chars.p1.act.stage, 'do');
  const e = T.chars.p1.energy; LG.sim.advance(T, 30); assert.ok(T.chars.p1.energy > e);
});
test('an older save without the new items still loads', () => {
  const o = JSON.parse(LG.state.serialize(fresh())); delete o.bushes; delete o.food.fish; delete o.food.berries;
  const S = LG.state.parse(JSON.stringify(o)); assert.equal(S.food.fish, 0); assert.equal(S.bushes.length, D.bushes.length);
});
test('a productive garden does not starve the relationship', () => {
  for (const seed of [1, 2, 3]) {
    const S = LG.state.create('normal', seed); S.chosen = true;
    for (let i = 0; i < 1440 * 20; i++) { LG.sim.tick(S, 1); LG.ai.think(S, 'p1', true); }
    assert.ok(!S.gameOver); assert.ok(S.rel.harmony > 60 && S.rel.love > 40, 'harmony ' + S.rel.harmony + ' love ' + S.rel.love);
  }
});

test('anger: arguments heat tempers, outbursts and calm release them', () => {
  const S = fresh();
  assert.equal(LG.actions.start(S, 'p1', 'yell').ok, false, 'a calm person cannot shout');
  LG.rel.startArgument(S, 'test'); assert.ok(S.chars.p1.temper >= 40 && S.chars.p2.temper >= 40);
  const harmony = S.rel.harmony; assert.ok(LG.actions.start(S, 'p1', 'yell').ok); finish(S, 'p1');
  assert.ok(S.chars.p1.temper < 20); assert.ok(S.rel.harmony < harmony);
  for (const type of ['stomp', 'storm', 'calm']) { S.chars.p1.temper = 80; assert.ok(LG.actions.start(S, 'p1', type).ok, type); finish(S, 'p1'); assert.ok(S.chars.p1.temper < 50, type); }
  S.chars.p1.temper = 80; LG.rel.reconcile(S); assert.equal(S.chars.p1.temper, 20);
});
test('anger: the AI partner acts out, hunger irritates, old saves start calm', () => {
  const S = fresh(); LG.rel.startArgument(S, 'test'); S.chars.p2.temper = 95;
  const o = LG.ai.decide(S, 'p2', false); assert.ok(['yell', 'stomp', 'storm', 'calm'].includes(o.type), o.type);
  assert.ok(!['yell', 'stomp', 'storm'].includes((LG.ai.suggest(S) || {}).type));
  const H = fresh(); H.chars.p1.hunger = 10; LG.sim.advance(H, 120); assert.ok(H.chars.p1.temper > 5);
  const old = JSON.parse(LG.state.serialize(fresh())); delete old.chars.p1.temper; assert.equal(LG.state.parse(JSON.stringify(old)).chars.p1.temper, 0);
});
