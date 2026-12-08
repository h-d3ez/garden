/* Hired help: hiring, shifts and wages, and each job really changing the world. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, H = LG.homestead, Es = LG.estate, E = LG.economy;
const fresh = () => { const S = LG.state.create('normal', 99); S.weather = { type: 'cloudy', left: 1e9 }; S.coins = 5000; H.sync(S); return S; };
const rich = S => Object.assign(S.materials, { wood: 200, stone: 100, brick: 50, glass: 40, sand: 40 });
const cmd = (S, op, a = {}, who = 'p1') => H.command(S, who, { op, ...a });
const finish = (S, who) => { for (let i = 0; i < 1200 && S.chars[who].act; i++) { LG.actions.update(S, who, 0.5); LG.actions.update(S, LG.actions.other(who), 0.5); S.time += 0.5; } assert.equal(S.chars[who].act, null, 'activity did not finish'); };
const act = (S, who, type, target, extra) => { const r = LG.actions.start(S, who, type, target, extra); assert.ok(r.ok, type + ': ' + r.msg); finish(S, who); };
const upstairs = () => { const S = fresh(); rich(S); const r = cmd(S, 'blueprint', { name: 'tall', i: 5, j: 1 }); assert.ok(r.ok, r.msg); return S; };
const St = LG.staff, DAY = 1440;
const reload = S => LG.state.parse(LG.state.serialize(S));
const at = (S, hour, day = 5) => { S.time = day * DAY + hour * 60; };
const run = (S, minutes, step = 1) => { for (let i = 0; i < minutes / step; i++) LG.sim.tick(S, step); };
const calm = () => { const S = fresh(); S.coop = true; S.weather = { type: 'sunny', left: 1e9 }; S.coins = 3000; Object.assign(S.chars.p1, { x: 9, z: 4 }); Object.assign(S.chars.p2, { x: 9, z: 5 }); at(S, 8); return S; };
const hire = (S, job, shift = 1) => { const r = St.hire(S, job); assert.ok(r.ok, r.msg); const w = S.staff.at(-1); w.shift = shift; return w; };
const until = (S, f, minutes = 600) => { for (let i = 0; i < minutes; i++) { LG.sim.tick(S, 1); if (f()) return true; } return false; };

test('hiring: all eight jobs exist, cost an agency fee, and are capped', () => {
  assert.deepEqual(Object.keys(St.JOBS).sort(), ['animal', 'builder', 'clean', 'cook', 'farm', 'garden', 'helper', 'nanny']);
  const S = calm(); const c0 = S.coins; const w = hire(S, 'farm'); assert.equal(S.coins, c0 - w.wage);
  assert.equal(St.hire(S, 'nonsense').ok, false); assert.equal(St.hire(S, '__proto__').ok, false);
  hire(S, 'farm'); assert.equal(St.hire(S, 'farm').ok, false, 'two of a kind');
  for (const j of ['garden', 'animal', 'clean', 'cook']) hire(S, j); assert.equal(S.staff.length, 6); assert.equal(St.hire(S, 'helper').ok, false, 'six at most');
  const P = calm(); P.coins = 3; assert.match(St.hire(P, 'farm').msg, /fee/);
  assert.equal(new Set(S.staff.map(x => x.name)).size, S.staff.length, 'names differ');
});

test('hiring: guests can hire, fire and set shifts through the network; bad input is refused', () => {
  const S = calm(); const ex = a => LG.net.exec(S, 'p2', 'staff', a);
  assert.equal(ex({ op: 'hire', job: 'clean' }).ok, true); const id = S.staff[0].id;
  assert.equal(ex({ op: 'shift', id, k: 2 }).ok, true); assert.equal(S.staff[0].shift, 2);
  for (const bad of [{ op: 'shift', id, k: 9 }, { op: 'shift', id: 'x', k: 1 }, { op: 'fire', id: 99 }, { op: 'hire', job: {} }, { op: 'nope' }, null]) assert.equal(ex(bad).ok, false);
  assert.equal(ex({ op: 'fire', id }).ok, true); assert.equal(S.staff.length, 0);
});

test('shifts: workers appear for their shift only, walk in from the gate and go home afterwards', () => {
  const S = calm(); const w = hire(S, 'clean', 1); S.house.clean = 20; at(S, 7); run(S, 30); assert.equal(w.mode, 'off', 'not yet on shift');
  at(S, 8); run(S, 3); assert.notEqual(w.mode, 'off'); const seen = new Set(); for (let i = 0; i < 400; i++) { LG.sim.tick(S, 1); seen.add(w.mode); }
  assert.ok(seen.has('walk') && seen.has('work'), [...seen].join());
  at(S, 16.2); run(S, 60); assert.equal(w.mode, 'off', 'home again');
});

test('wages: paid every evening, missed pay hurts mood, and three missed days means they quit', () => {
  const S = calm(); const w = hire(S, 'helper'); const c0 = S.coins; at(S, 19.9); run(S, 30); assert.equal(S.coins, c0 - w.wage); const again = S.coins; run(S, 120); assert.equal(S.coins, again, 'once a day');
  S.coins = 0; for (let d = 6; d < 9; d++) { at(S, 19.9, d); run(S, 20); } assert.equal(S.staff.length, 0, 'quit unpaid');
});

test('work: a farm worker waters, harvests, clears and plants real plots', () => {
  const S = calm(); hire(S, 'farm'); S.seeds.tomato = 3;
  Object.assign(S.plots[0], { crop: 'carrot', water: 5, growth: 1 }); Object.assign(S.plots[1], { crop: 'carrot', water: 80, growth: D.crops.carrot.grow }); Object.assign(S.plots[2], { crop: 'carrot', dead: true, water: 0 });
  const food = S.food.carrot || 0; assert.ok(until(S, () => S.plots[0].water > 60 && (S.food.carrot || 0) > food && !S.plots[2].dead, 700), 'watered, harvested and cleared');
  assert.ok(until(S, () => S.plots.some(p => p.crop === 'tomato'), 700), 'planted something');
});

test('work: a worker will not plant tender crops in an open winter field, but will in the greenhouse', () => {
  const S = calm(); S.time = (7 * 3 + 1) * DAY + 8 * 60; for (const k in S.seeds) S.seeds[k] = 0; S.seeds.tomato = 5;
  assert.equal(LG.clock(S).season, 3); assert.equal(LG.chores.seedFor(S, 0, false), null); const hardy = Object.keys(D.crops).find(k => D.crops[k].hardy && !D.crops[k].flower); S.seeds[hardy] = 2; assert.equal(LG.chores.seedFor(S, 0, false), hardy);
});

test('work: gardener, animal caretaker, cleaner, cook, builder and helper each change the world', () => {
  let S = calm(); hire(S, 'garden'); S.unlocks.flowers = true; Object.assign(S.beds[0], { crop: 'rose', growth: 1, water: 5 }); assert.ok(until(S, () => S.beds[0].water > 60), 'gardener watered the flower bed');
  S = calm(); hire(S, 'animal'); S.yard.feed = 0; S.yard.water = 5; S.pets.push(LG.state.newPet(S, 'chicken')); S.pets[0].hasEgg = true; S.supplies.petfood = 5; const eggs = S.food.egg || 0;
  assert.ok(until(S, () => S.yard.feed > 8 && S.yard.water > 90 && (S.food.egg || 0) > eggs), 'animals were looked after');
  S = calm(); hire(S, 'clean'); S.house.clean = 10; assert.ok(until(S, () => S.house.clean > 50), 'cleaner cleaned');
  S = calm(); hire(S, 'cook'); S.food.carrot = 6; S.food.bread = 4; S.food.tomato = 6; S.food.egg = 6; S.food.milk = 4; S.food.potato = 6; const before = Object.keys(D.dishes).reduce((n, k) => n + (S.food[k] || 0), 0);
  assert.ok(until(S, () => Object.keys(D.dishes).reduce((n, k) => n + (S.food[k] || 0), 0) > before, 500), 'cook made something');
  S = calm(); hire(S, 'builder'); S.house.clean = 90; const mats = Object.values(S.materials).reduce((a, b) => a + b, 0); assert.ok(until(S, () => Object.values(S.materials).reduce((a, b) => a + b, 0) > mats, 800), 'builder gathered materials');
  S = calm(); hire(S, 'helper'); S.house.clean = 10; assert.ok(until(S, () => S.house.clean > 50), 'helper tidied');
});

test('work: a childcare assistant feeds, bathes and puts the children to bed', () => {
  const S = calm(); S.food.bread = 6; hire(S, 'nanny', 2); at(S, 14);
  const q = { id: 1, name: 'Kit', girl: false, age: 6 * DAY, x: -6, z: -8, rot: 0, hunger: 20, energy: 90, hygiene: 20, happiness: 90, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -6, tz: -8, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, path: [] }; S.kids.push(q); S.nextKid = 2;
  S.furniture.bed = 1; assert.ok(LG.furnish.put(S, 'bed', -6.5, -11.5, 0, 0).ok);
  assert.ok(until(S, () => q.hunger > 50 && q.hygiene > 60, 300), 'fed and bathed: ' + q.hunger + ' ' + q.hygiene);
  at(S, 20.2); q.energy = 60; q.hunger = q.hygiene = 90; q.happiness = 90; assert.ok(until(S, () => q.mode === 'sleep', 120), 'put to bed by the assistant or on its own');
});

test('save: staff keep job, shift, wage, skill and mood; junk workers are dropped', () => {
  const S = calm(); const w = hire(S, 'cook', 2); w.skill = 2; w.mood = 55; w.xp = 14; const R = reload(S);
  assert.equal(R.staff.length, 1); const r = R.staff[0]; assert.deepEqual([r.job, r.shift, r.wage, r.skill, r.mood, r.name], ['cook', 2, w.wage, 2, 55, w.name]); assert.equal(r.mode, 'off'); assert.equal(R.nextStaff, S.nextStaff);
  const raw = JSON.parse(LG.state.serialize(S)); raw.staff.push(null, 5, { id: 99, job: '__proto__' }, { id: 'x', job: 'farm' }, { id: 77, job: 'farm', name: '<b>x</b>', shift: 9, wage: -4, mood: 1e9, look: { skin: 'red' }, x: 'a' }, ...Array.from({ length: 10 }, (_, i) => ({ id: 100 + i, job: 'farm' })));
  const C = LG.state.parse(JSON.stringify(raw)); assert.ok(C.staff.length <= 6); const j = C.staff.find(q => q.id === 77); assert.ok(j && j.shift === 1 && j.wage >= 1 && j.mood <= 100 && /^#/.test(j.look.skin));
});
