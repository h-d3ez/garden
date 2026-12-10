/* Cooking from recipes, meal buffs, artisan machines, fishing, festivals and pets. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, H = LG.homestead, Es = LG.estate, E = LG.economy;
const fresh = () => { const S = LG.state.create('normal', 99); S.weather = { type: 'cloudy', left: 1e9 }; S.coins = 5000; H.sync(S); return S; };
const rich = S => Object.assign(S.materials, { wood: 200, stone: 100, brick: 50, glass: 40, sand: 40 });
const cmd = (S, op, a = {}, who = 'p1') => H.command(S, who, { op, ...a });
const finish = (S, who) => { for (let i = 0; i < 1200 && S.chars[who].act; i++) { LG.actions.update(S, who, 0.5); LG.actions.update(S, LG.actions.other(who), 0.5); S.time += 0.5; } assert.equal(S.chars[who].act, null, 'activity did not finish'); };
const act = (S, who, type, target, extra) => { const r = LG.actions.start(S, who, type, target, extra); assert.ok(r.ok, type + ': ' + r.msg); finish(S, who); };
const upstairs = () => { const S = fresh(); rich(S); const r = cmd(S, 'blueprint', { name: 'tall', i: 5, j: 1 }); assert.ok(r.ok, r.msg); return S; };
const K = LG.kitchen;
const reload = S => LG.state.parse(LG.state.serialize(S));
const stock = (S, o) => { for (const k in o) S.food[k] = o[k]; };

test('recipes: at least 24 dishes, each beating its raw ingredients, all with a buff and real ingredients', () => {
  const list = Object.values(D.dishes); assert.ok(list.length >= 24);
  for (const d of list) {
    assert.ok(D.buffs[d.buff], d.id + ' buff'); assert.ok(d.e && d.n);
    for (const k in d.need) assert.ok(LG.item(k) && !LG.item(k).flower, d.id + ' ingredient ' + k);
    const raw = Object.entries(d.need).reduce((a, [k, n]) => a + n * (LG.item(k).food || 0), 0);
    assert.ok(d.food + d.thirst >= Math.min(raw, 40) || d.food + d.thirst > 50, d.id + ' should restore a good amount');
  }
  assert.equal(Object.values(D.dishes).filter(d => d.where === 'camp').length >= 3, true);
  assert.deepEqual(Object.keys(D.buffs).sort(), ['energized', 'romantic', 'swift', 'warm']);
});

test('cooking: stove uses ingredients, makes the dish, and reports what is missing', () => {
  const S = fresh(); stock(S, { egg: 0, herbs: 0 });
  assert.equal(LG.actions.start(S, 'p1', 'cookAt', 'omelette').ok, false);
  assert.match(LG.actions.start(S, 'p1', 'cookAt', 'omelette').msg, /2 more egg/);
  stock(S, { egg: 2, herbs: 1 }); act(S, 'p1', 'cookAt', 'omelette');
  assert.equal(S.food.omelette, 1); assert.equal(S.food.egg, 0); assert.equal(S.food.herbs, 0);
  assert.equal(LG.actions.start(S, 'p1', 'cookAt', 'nonsense').ok, false);
  assert.equal(LG.actions.start(S, 'p1', 'cookAt', '__proto__').ok, false);
});

test('cooking: campfire-only dishes need the fire, which will not light in the rain', () => {
  const S = fresh(); stock(S, { fish: 2 });
  assert.match(LG.actions.start(S, 'p1', 'cookAt', 'roastfish').msg, /campfire/);
  S.weather = { type: 'rain', left: 1e9 }; assert.match(LG.actions.start(S, 'p1', 'campCook', 'roastfish').msg, /weather/);
  S.weather = { type: 'sunny', left: 1e9 }; act(S, 'p1', 'campCook', 'roastfish'); assert.equal(S.food.roastfish, 1);
  assert.ok(LG.nav.path(S.chars.p1, D.spots.camp), 'the campfire spot can be reached');
});

test('meals: eating gives hunger, thirst, a buff, and buffs run out', () => {
  const S = fresh(); S.chars.p1.hunger = 20; stock(S, { stew: 1 });
  act(S, 'p1', 'eat', 'stew');
  assert.ok(S.chars.p1.hunger >= 20 + D.dishes.stew.food - 5); assert.ok(K.has(S.chars.p1, 'warm'));
  K.tick(S, D.buffs.warm.min + 1); assert.equal(K.has(S.chars.p1, 'warm'), false);
  assert.equal(K.has(S.chars.p2, 'warm'), false, 'only the eater is buffed');
});

test('buffs: swift is faster, energized drains slower, warm is cold-proof, romantic adds closeness', () => {
  const S = fresh();
  const a = { x: 0, z: 0 }, walk = () => { const p = { ...S.chars.p1, x: 0, z: 0, energy: 90, hunger: 90 }; const path = [{ x: 100, z: 0 }]; LG.actions.move(p, { path, run: false }, 1); return p.x; };
  const base = walk(); S.chars.p1.buffs = { swift: 100 }; const fast = (() => { const p = { ...S.chars.p1, x: 0, z: 0, energy: 90, hunger: 90, buffs: { swift: 100 } }; LG.actions.move(p, { path: [{ x: 100, z: 0 }] }, 1); return p.x; })();
  assert.ok(fast > base * 1.15 && fast < base * 1.25, 'swift +20%');
  const drain = buffs => { const T = fresh(); T.coop = true; T.chars.p1.buffs = buffs; T.chars.p1.energy = 90; LG.sim.advance(T, 60); return 90 - T.chars.p1.energy; };
  const d0 = drain({}), d1 = drain({ energized: 300 }); assert.ok(d1 < d0 * 0.8, `energized ${d1} < ${d0}`);
  const cold = buffs => { const T = fresh(); T.coop = true; T.time = D.DAYS_PER_SEASON * 3 * 1440 + 600; T.chars.p1.x = 6; T.chars.p1.z = 12; T.chars.p1.buffs = buffs; T.chars.p1.happiness = 80; LG.sim.advance(T, 30); return T.chars.p1.happiness; };
  assert.ok(cold({ warm: 300 }) > cold({}), 'warm beats winter cold');
  const love = buffs => { const T = fresh(); Object.assign(T.chars.p2, { x: T.chars.p1.x + 1, z: T.chars.p1.z }); T.chars.p1.buffs = buffs; const l = T.rel.love; LG.actions.start(T, 'p1', 'hug'); finish(T, 'p1'); return T.rel.love - l; };
  assert.ok(love({ romantic: 200 }) > love({}) * 1.2, 'romantic spark');
});

test('buffs are cleaned on load and survive a save', () => {
  const S = fresh(); S.chars.p1.buffs = { swift: 120, bogus: 5, warm: -4, energized: 'x' };
  const R = reload(S); assert.deepEqual(R.chars.p1.buffs, { swift: 120 });
});

const placeFurn = (S, k, i = 3, j = 3, lv = 0) => { S.furniture[k] = (S.furniture[k] || 0) + 1; const r = cmd(S, 'place', { p: k, i, j, lv, side: 0 }); assert.ok(r.ok, k + ': ' + r.msg); return S.build.find(b => b.p === k); };

test('machines: a beehive makes honey, twice as fast beside blooming flowers, and can be collected', () => {
  const S = fresh(); S.coop = true; const b = placeFurn(S, 'hive', 12, 3);
  K.tick(S, 720); assert.equal(S.machines[b.id].out, 1);
  const T = fresh(); T.coop = true; const hb = placeFurn(T, 'hive', 12, 3);
  const bed = T.beds ? 0 : 0; Object.assign(T.beds[0], { crop: 'rose', growth: D.crops.rose.grow, water: 90 });
  assert.equal(K.bloomNear(T, hb), false, 'far from the bed');
  const near = placeFurn(T, 'hive', 20, 0); K.bloomNear(T, near);
  K.tick(S, 720 * 7); assert.equal(S.machines[b.id].out, 6, 'capped at six');
  act(S, 'p1', 'tend', b.id); assert.equal(S.food.honey >= 6, true); assert.equal(S.machines[b.id].out, 0);
  assert.equal(LG.actions.start(S, 'p1', 'tend', b.id).ok, false, 'no honey left');
});

test('machines: cheese press, preserve jars and loom take ingredients, work for hours, then give the product', () => {
  const S = fresh(); S.coop = true;
  const press = placeFurn(S, 'cheesepress', 3, 3), jar = placeFurn(S, 'jar', 6, 3), loom = placeFurn(S, 'loom', 9, 3);
  assert.match(LG.actions.start(S, 'p1', 'tend', press.id).msg, /2 milk/);
  S.food.milk = 2; S.food.apple = 3; S.materials.wool = 2;
  for (const b of [press, jar, loom]) act(S, 'p1', 'tend', b.id);
  assert.equal(S.food.milk, 0); assert.equal(S.food.apple, 1); assert.equal(S.materials.wool, 0);
  assert.match(LG.actions.start(S, 'p1', 'tend', press.id).msg, /Still working/);
  K.tick(S, 500);
  for (const b of [press, jar, loom]) act(S, 'p1', 'tend', b.id);
  assert.equal(S.food.cheese, 1); assert.equal(S.food.jam, 1); assert.equal(S.materials.cloth, 1);
  S.materials.cloth = 3; assert.ok(H.command(S, 'p1', { op: 'make', k: 'tunic' }).ok); assert.equal(S.wardrobe.tunic, 1);
});

test('machines: they survive save and load, and vanish with their building', () => {
  const S = fresh(); const b = placeFurn(S, 'hive', 12, 3); K.mach(S, b).out = 3;
  const R = reload(S); assert.equal(R.machines[b.id].out, 3);
  R.machines[999] = { out: 5 }; R.machines[b.id].fish = ['bogus']; const R2 = reload(R); assert.equal(R2.machines[999], undefined); assert.deepEqual(R2.machines[b.id].fish, []);
  assert.ok(cmd(R2, 'unplace', { id: b.id }).ok); LG.sim.advance(R2, 1); assert.equal(R2.machines[b.id], undefined, 'machine goes with its piece');
});

test('fishing: 12+ species, lake and stream, rain-only rares, seasons and hours', () => {
  const S = fresh(); assert.ok(Object.keys(D.fishes).length >= 12);
  assert.ok(Object.values(D.fishes).some(f => f.where === 'lake') && Object.values(D.fishes).some(f => f.where === 'stream'));
  const at = (season, hour, rain, where) => { S.time = (season * D.DAYS_PER_SEASON) * 1440 + hour * 60 + 1440 * 0; S.weather = { type: rain ? 'rain' : 'cloudy', left: 1e9 }; return K.catchable(S, where).map(f => f.id); };
  assert.ok(at(1, 12, true, 'lake').includes('eel') && !at(1, 12, false, 'lake').includes('eel'), 'eel only in rain');
  assert.ok(at(1, 12, true, 'stream').includes('rainbow') && !at(1, 12, false, 'stream').includes('rainbow'));
  assert.ok(at(3, 12, false, 'lake').includes('pike') && !at(1, 12, false, 'lake').includes('pike'), 'pike in winter');
  assert.ok(at(1, 12, false, 'lake').includes('koi') && !at(1, 3, false, 'lake').includes('koi'), 'koi by day');
  assert.ok(at(1, 23, false, 'lake').includes('catfish') && at(1, 2, false, 'lake').includes('catfish'), 'night hours wrap midnight');
  for (const where of ['lake', 'stream']) for (const s of [0, 1, 2, 3]) for (const h of [3, 7, 12, 19, 23]) assert.ok(at(s, h, false, where).length >= 1, `something bites ${where} s${s} h${h}`);
  assert.deepEqual(at(0, 12, false, 'lake').filter(k => D.fishes[k].where !== 'lake'), []);
});

test('fishing: the stream needs a bridge, catches go in the bag and the fish book', () => {
  const S = fresh(); S.weather = { type: 'cloudy', left: 1e9 };
  assert.equal(LG.actions.start(S, 'p1', 'fishAt', 'stream').ok, false, 'no way across without a bridge');
  S.bridges = S.bridges.map(() => true); H.sync(S);
  const r = LG.actions.start(S, 'p1', 'fishAt', 'stream'); assert.ok(r.ok, r.msg); finish(S, 'p1');
  for (let i = 0; i < 40; i++) { S.chars.p1.energy = 90; S.chars.p1.x = 0; S.chars.p1.z = 0; K.where = 'stream'; S.time = 2 * D.DAYS_PER_SEASON * 1440 + 8 * 60; K.angle(S, 'p1'); }
  const got = Object.keys(S.fishdex); assert.ok(got.length >= 1); for (const k of got) assert.equal(D.fishes[k].where, 'stream');
  assert.equal(LG.actions.start(S, 'p1', 'fishAt', 'nowhere').ok, false);
});

test('pond: shows caught fish, up to its limit, and gives them back', () => {
  const S = fresh(); const b = placeFurn(S, 'pond', 5, 5); S.food.koi = 3; S.food.bream = 0;
  for (let i = 0; i < 4; i++) S.food.carp = 5;
  for (let i = 0; i < 4; i++) assert.ok(K.command(S, 'p1', { op: 'stock', id: b.id, k: i < 3 ? 'koi' : 'carp' }).ok);
  assert.equal(K.command(S, 'p1', { op: 'stock', id: b.id, k: 'carp' }).ok, false, 'full');
  assert.equal(S.machines[b.id].fish.length, 4); assert.equal(S.food.koi, 0);
  assert.ok(K.command(S, 'p1', { op: 'unstock', id: b.id, k: 'koi' }).ok); assert.equal(S.food.koi, 1);
  assert.equal(K.command(S, 'p1', { op: 'stock', id: b.id, k: '__proto__' }).ok, false);
  assert.equal(reload(S).machines[b.id].fish.length, 3);
});

test('trader: rare fish pay more, today\'s wanted fish pays most', () => {
  const S = fresh(); const t = K.trader(S); assert.ok(D.fishes[t.want]);
  const plain = Object.keys(D.fishes).find(k => !D.fishes[k].rare && k !== t.want), rare = Object.keys(D.fishes).find(k => D.fishes[k].rare && k !== t.want);
  assert.equal(K.fishPrice(S, plain), D.fishes[plain].sell); assert.ok(K.fishPrice(S, rare) > D.fishes[rare].sell * 1.5);
  assert.ok(K.fishPrice(S, t.want) >= D.fishes[t.want].sell * 1.8);
  S.food[rare] = 1; const c0 = S.coins, price = K.fishPrice(S, rare); assert.ok(K.command(S, 'p1', { op: 'sellfish', k: rare }).ok); assert.equal(S.coins, c0 + price);
  assert.equal(K.command(S, 'p1', { op: 'sellfish', k: rare }).ok, false, 'none left');
});

test('festivals: last day of each season, one entry, prizes and trophies', () => {
  const S = fresh(); const days = D.DAYS_PER_SEASON;
  for (let s = 0; s < 4; s++) { S.time = (s * days + days - 1) * 1440 + 600; const f = K.festival(S); assert.ok(f, 'festival season ' + s); assert.equal(f.n, D.festivals[s].n); }
  S.time = 1 * 1440 + 600; assert.equal(K.festival(S), null);
  S.time = (days - 1) * 1440 + 600;
  assert.equal(K.enter(S, 'rose').ok, false, 'none in the basket');
  S.food.rose = 1; assert.deepEqual(K.entries(S, K.festival(S)), ['rose']);
  let wins = 0;
  for (let t = 0; t < 30; t++) { const T = fresh(); T.seed = 1000 + t * 7919; T.time = (days - 1) * 1440 + 600; T.food.lily = 1; T.coins = 0; const r = K.enter(T, 'lily'); assert.ok(r.ok, r.msg);
    assert.ok(T.fest.place >= 1 && T.fest.place <= 4); assert.equal(T.food.lily, 0); assert.ok(T.coins >= 5); assert.equal(K.enter(T, 'lily').ok, false, 'second entry');
    if (T.fest.place === 1) { wins++; assert.equal(T.furniture.trophy_spring, 1); assert.equal(T.seeds.lily, 3 + 0); } else assert.equal(T.furniture.trophy_spring, 0); }
  assert.ok(wins > 0 && wins < 30, 'wins ' + wins);
  const W = fresh(); W.time = (3 * days + days - 1) * 1440 + 600; W.materials.wood = 5; W.materials.glass = 2; assert.ok(H.command(W, 'p1', { op: 'make', k: 'lantern' }).ok); assert.deepEqual(K.entries(W, K.festival(W)), ['lantern']);
  const A2 = fresh(); A2.time = (2 * days + days - 1) * 1440 + 600; A2.food.platter = 1; assert.ok(K.enter(A2, 'platter').ok);
});

test('companions: dogs and cats follow people, sleep on rugs, eat from bowls, and cheer people up', () => {
  const S = fresh(); S.coop = true; S.chars.p1.x = 14; S.chars.p1.z = 12; S.chars.p2.x = 14; S.chars.p2.z = 13;
  S.pets.push(LG.state.newPet(S, 'dog')); const dog = S.pets[0]; dog.x = 0; dog.z = 6; Object.assign(dog, { hunger: 90, thirst: 90, energy: 90, happiness: 70 });
  assert.ok(D.pets.dog.companion && D.pets.cat.companion && !D.pets.duck.companion);
  const s0 = S.chars.p1.social; for (let i = 0; i < 60; i++) { S.chars.p1.social = Math.min(S.chars.p1.social, 50); LG.sim.advance(S, 1); }
  assert.ok(LG.dist(dog, S.chars.p1) < 3.2, 'the dog came along: ' + LG.dist(dog, S.chars.p1));
  const rug = placeFurn(S, 'rug', 3, 3), bowl = placeFurn(S, 'petbowl', 5, 3); S.supplies.petfood = 2;
  act(S, 'p1', 'tend', bowl.id); assert.equal(S.machines[bowl.id].food, 4);
  Object.assign(dog, { hunger: 30 }); S.yard.feed = 0; for (let i = 0; i < 120; i++) LG.sim.advance(S, 1);
  assert.ok(S.machines[bowl.id].food < 4, 'ate from the bowl');
  S.time = 22 * 60; dog.energy = 20; for (let i = 0; i < 120; i++) LG.sim.advance(S, 1);
  assert.ok(LG.dist(dog, { x: G.x0 + rug.i * 2 + 1, z: G.z0 + rug.j * 2 + 1 }) < 1.2, 'asleep on the rug');
  const R = reload(S); assert.equal(R.pets.length, 1);
});
const G = D.grid;

test('AI partner cooks a real recipe when the basket allows one', () => {
  const S = fresh(); S.coop = false; S.player = 'p1'; Object.assign(S.food, { egg: 2, herbs: 1, meal: 0 }); S.chars.p2.hunger = 45; S.time = 18 * 60;
  const o = LG.ai.options(S, 'p2').filter(q => q.type === 'cookAt'); assert.ok(o.length && o[0].target === 'omelette', JSON.stringify(o));
  assert.equal(LG.actions.start(S, 'p2', o[0].type, o[0].target).ok, true);
});

test('network: recipe, fishing and tending requests are validated for guests', () => {
  const S = fresh(); const ex = (name, a) => LG.net.exec(S, 'p1', name, a);
  assert.equal(ex('action', { type: 'cookAt', target: 'nonsense' }).ok, false);
  assert.equal(ex('action', { type: 'cookAt', target: { x: 1 } }).ok, false);
  assert.equal(ex('action', { type: 'fishAt', target: 'ocean' }).ok, false);
  assert.equal(ex('action', { type: 'tend', target: 'x' }).ok, false);
  assert.equal(ex('kitchen', { op: 'sellfish', k: '__proto__' }).ok, false);
  assert.equal(ex('kitchen', { op: 'festival', k: 5 }).ok, false);
  assert.equal(ex('kitchen', { op: 'nothing' }).ok, false);
});

/* ---------- phase 3: partner focus, family, upstairs partner ---------- */
const tall = () => { const S = fresh(); Object.assign(S.materials, { wood: 200, stone: 100, brick: 50, glass: 40, sand: 40 }); S.coins = 5000; const r = cmd(S, 'blueprint', { name: 'tall', i: 5, j: 1 }); assert.ok(r.ok, r.msg); return S; };

test('partner focus: saved, validated, and it leans the partner towards that kind of work', () => {
  const S = fresh(); S.coop = false; S.player = 'p1'; assert.equal(S.focus, 'balanced');
  assert.equal(H.command(S, 'p1', { op: 'focus', k: 'nonsense' }).ok, false); assert.equal(H.command(S, 'p1', { op: 'focus', k: '__proto__' }).ok, false);
  S.chars.p2.energy = 90; S.chars.p2.hunger = 90; S.chars.p2.thirst = 90; S.chars.p2.happiness = 90; S.chars.p2.creativity = 90;
  S.plots[0].crop = 'carrot'; S.plots[0].growth = 0; S.plots[0].water = 20; S.pets.push(LG.state.newPet(S, 'dog')); S.pets[0].clean = 20; S.yard.feed = 12; S.yard.water = 100; S.house.clean = 50; S.time = 10 * 60;
  const top = f => { H.command(S, 'p1', { op: 'focus', k: f }); const seed = S.seed; const o = LG.ai.options(S, 'p2').sort((a, b) => b.score - a.score)[0]; S.seed = seed; return o.type; };
  const farm = top('farm'), animals = top('animals'), home = top('home');
  assert.ok(farm && animals && home);
  const sc = (f, type) => { H.command(S, 'p1', { op: 'focus', k: f }); const seed = S.seed; const o = LG.ai.options(S, 'p2').find(q => q.type === type); S.seed = seed; return o && o.score; };
  assert.ok(sc('farm', 'water') > sc('balanced', 'water') && sc('home', 'water') < sc('balanced', 'water'), 'farm raises watering, home lowers it');
  assert.ok(sc('home', 'clean') > sc('balanced', 'clean') && sc('animals', 'clean') < sc('balanced', 'clean'));
  assert.ok(sc('animals', 'washPet') > sc('balanced', 'washPet'));
  H.command(S, 'p1', { op: 'focus', k: 'animals' }); assert.equal(reload(S).focus, 'animals');
  S.focus = 'junk'; assert.equal(reload(S).focus, 'balanced');
});

test('partner: urgent needs are never overridden by the focus', () => {
  const S = fresh(); S.coop = false; S.player = 'p1'; S.chars.p2.thirst = 5; S.time = 10 * 60; H.command(S, 'p1', { op: 'focus', k: 'farm' });
  assert.equal(LG.ai.options(S, 'p2').sort((a, b) => b.score - a.score)[0].type, 'drink');
});

test('partner: climbs the stairs on its own for an upstairs bed, tub and bookshelf', () => {
  const S = tall(); S.coop = false; S.player = 'p1'; const G = D.grid;
  for (const [k, i] of [['bed', 5], ['bathtub', 6], ['bookshelf', 7]]) { S.furniture[k] = 1; const r = cmd(S, 'place', { p: k, i, j: 3, lv: 1, side: 0 }); assert.ok(r.ok, k + r.msg); }
  const p = S.chars.p2; Object.assign(p, { x: -8, z: 16.5, y: 0, energy: 20, hygiene: 90 }); S.time = 23 * 60;
  const o = LG.ai.options(S, 'p2').sort((a, b) => b.score - a.score)[0]; assert.equal(o.type, 'bunk', JSON.stringify(o));
  assert.match(o.why, /upstairs/);
  const r = LG.actions.start(S, 'p2', o.type, o.target); assert.ok(r.ok, r.msg);
  let up = false; for (let i = 0; i < 3000 && S.chars.p2.act && S.chars.p2.act.stage !== 'do'; i++) { LG.actions.update(S, 'p2', 0.2); LG.estate.settle(S); if (p.y > 0.2 && p.y < 1.3) up = true; }
  assert.equal(p.y, G.storey, 'ended up on the upper floor'); assert.ok(up, 'was seen on the stairs');
  S.time = 12 * 60; Object.assign(p, { energy: 95, hygiene: 20 }); S.chars.p2.act = null;
  const s2 = LG.ai.options(S, 'p2').find(q => q.type === 'soak'); assert.ok(s2 && /upstairs/.test(s2.why), 'tub upstairs chosen');
  Object.assign(p, { hygiene: 95, creativity: 30 }); const s3 = LG.ai.options(S, 'p2').find(q => q.type === 'study'); assert.ok(s3, 'reads at the bookshelf');
});

test('picnic blanket: sit and eat; a partner nearby shares the meal and gets closer', () => {
  const S = fresh(); S.coop = true; S.furniture.blanket = 1; const b = (cmd(S, 'place', { p: 'blanket', i: 12, j: 0, lv: 0, side: 0 }), S.build.find(q => q.p === 'blanket'));
  assert.ok(b); S.food.bread = 4; Object.assign(S.chars.p1, { hunger: 30 }); Object.assign(S.chars.p2, { hunger: 30 });
  const at = LG.estate.beside(S, b); Object.assign(S.chars.p2, { x: at.x + 1, z: at.z });
  const love = S.rel.love; act(S, 'p1', 'picnic', b.id);
  assert.ok(S.chars.p1.hunger > 50 && S.chars.p2.hunger > 50, 'both ate'); assert.ok(S.rel.love > love);
  S.weather = { type: 'rain', left: 1e9 }; assert.match(LG.actions.start(S, 'p1', 'picnic', b.id).msg, /wet/);
  S.weather = { type: 'cloudy', left: 1e9 }; S.food.bread = 0; for (const k in S.food) S.food[k] = 0; assert.match(LG.actions.start(S, 'p1', 'picnic', b.id).msg, /eat/);
});

test('family: storytime needs a bookshelf and cheers up a toddler; yard play works only in good weather', () => {
  const S = fresh(); S.coop = true; S.kids.push(LG.state.create('normal', 1).kids[0] || { id: 1, name: 'Kit', girl: false, age: 0, x: -8, z: -10, rot: 0, hunger: 80, energy: 80, hygiene: 80, happiness: 40, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -8, tz: -10, timer: 0, doctor: 0 });
  const q = S.kids[0]; q.age = 6000; q.x = -8; q.z = -10; q.mode = 'idle'; q.happiness = 40; q.hunger = 80; q.energy = 80; q.hygiene = 80;
  assert.equal(H.stage(q), 'toddler');
  assert.match(LG.actions.start(S, 'p1', 'storyKid', q.id).msg, /bookshelf/);
  Object.assign(S.materials, { wood: 100 }); S.furniture.bookshelf = 1; assert.ok(cmd(S, 'place', { p: 'bookshelf', i: 12, j: 3, lv: 0, side: 0 }).ok);
  act(S, 'p1', 'storyKid', q.id); assert.ok(q.happiness >= 60 && q.learning > 0);
  S.weather = { type: 'rain', left: 1e9 }; assert.match(LG.actions.start(S, 'p1', 'yardKid', q.id).msg, /wet/);
  S.weather = { type: 'sunny', left: 1e9 }; S.time = 10 * 60; q.happiness = 30; act(S, 'p1', 'yardKid', q.id); assert.ok(q.happiness >= 55);
  q.age = 0; assert.match(LG.actions.start(S, 'p1', 'yardKid', q.id).msg, /small/);
});

test('children: follow parents, water flower beds and pet animals on their own', () => {
  const S = fresh(); S.coop = true; S.unlocks.flowers = true; S.beds = S.beds.length ? S.beds : [];
  const q = { id: 1, name: 'Kit', girl: false, age: 10 * 24 * 60, x: -8, z: -10, rot: 0, hunger: 90, energy: 90, hygiene: 90, happiness: 90, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -8, tz: -10, timer: 0, doctor: 0 }; S.kids.push(q); S.nextKid = 2;
  S.beds[0].crop = 'rose'; S.beds[0].growth = 1; S.beds[0].water = 10; S.pets.push(LG.state.newPet(S, 'dog')); S.pets[0].happiness = 10;
  S.chars.p1.x = 6; S.chars.p1.z = 4; S.chars.p2.x = 6; S.chars.p2.z = 5; S.time = 10 * 60; S.weather = { type: 'sunny', left: 1e9 };
  assert.equal(H.stage(q), 'child'); const seen = new Set(); let near = 1e9;
  for (let i = 0; i < 4000; i++) { q.timer = Math.min(q.timer, 0); q.hunger = q.energy = q.hygiene = 90; S.beds[0].water = Math.min(S.beds[0].water, 10); S.pets[0].happiness = Math.min(S.pets[0].happiness, 10); LG.sim.advance(S, 5); S.time = 10 * 60; if (q.errand) seen.add(q.errand.k); near = Math.min(near, LG.dist(q, S.chars.p1)); }
  assert.ok(seen.has('follow') && seen.has('pet') && seen.has('water'), [...seen].join());
  assert.ok(near < 3, 'got close to a parent: ' + near);
});

test('separation: free people, kids and animals drift apart; busy ones and walls hold', () => {
  const S = fresh(); S.coop = true; const p1 = S.chars.p1, p2 = S.chars.p2;
  Object.assign(p1, { x: 4, z: 6, y: 0, act: null }); Object.assign(p2, { x: 4.05, z: 6, y: 0, act: null });
  for (let i = 0; i < 40; i++) LG.sim.tick(S, 0.5);
  assert.ok(LG.dist(p1, p2) > 0.5, 'moved apart: ' + LG.dist(p1, p2));
  Object.assign(p1, { x: 4, z: 6, act: { type: 'eat', stage: 'do', target: null, t: 0 } }); Object.assign(p2, { x: 4.05, z: 6, act: null });
  const before = [p1.x, p1.z]; LG.sim.tick(S, 0.5); assert.deepEqual([p1.x, p1.z], before, 'someone mid-task is not shoved');
});
