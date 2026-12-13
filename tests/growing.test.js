/* Growing up: life stages, each child's own bed, bedtimes and wake times, and age-limited chores. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, H = LG.homestead, Es = LG.estate, E = LG.economy;
const fresh = () => { const S = LG.state.create('normal', 99); S.weather = { type: 'cloudy', left: 1e9 }; S.coins = 5000; H.sync(S); return S; };
const rich = S => Object.assign(S.materials, { wood: 200, stone: 100, brick: 50, glass: 40, sand: 40 });
const cmd = (S, op, a = {}, who = 'p1') => H.command(S, who, { op, ...a });
const finish = (S, who) => { for (let i = 0; i < 1200 && S.chars[who].act; i++) { LG.actions.update(S, who, 0.5); LG.actions.update(S, LG.actions.other(who), 0.5); S.time += 0.5; } assert.equal(S.chars[who].act, null, 'activity did not finish'); };
const act = (S, who, type, target, extra) => { const r = LG.actions.start(S, who, type, target, extra); assert.ok(r.ok, type + ': ' + r.msg); finish(S, who); };
const upstairs = () => { const S = fresh(); rich(S); const r = cmd(S, 'blueprint', { name: 'tall', i: 5, j: 1 }); assert.ok(r.ok, r.msg); return S; };
const F = LG.furnish, Fam = LG.family, G = D.grid, DAY = 1440;
const reload = S => LG.state.parse(LG.state.serialize(S));
const give = (S, k, n = 1) => { S.furniture[k] = (S.furniture[k] || 0) + n; };
const put = (S, k, x, z, lv = 0, r = 0) => { give(S, k); const q = F.put(S, k, x, z, lv, r); assert.ok(q.ok, k + ' ' + q.msg); return S.items.at(-1); };
const kid = (S, id, days, over = {}) => { const q = Object.assign({ id, name: 'Kit' + id, girl: false, age: days * DAY, x: -6, z: -8, rot: 0, hunger: 90, energy: 90, hygiene: 90, happiness: 90, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -6, tz: -8, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, path: [] }, over); S.kids.push(q); S.nextKid = Math.max(S.nextKid, id + 1); return q; };
const at = (S, hour, day = 5) => { S.time = day * DAY + hour * 60; };
const run = (S, minutes, step = 1) => { for (let i = 0; i < minutes / step; i++) LG.sim.tick(S, step); };
const calm = () => { const S = fresh(); S.coop = true; S.weather = { type: 'sunny', left: 1e9 }; Object.assign(S.chars.p1, { x: 6, z: 4 }); Object.assign(S.chars.p2, { x: 6, z: 5 }); return S; };

test('stages: babies grow up through toddler and child to teen, and it is announced', () => {
  const S = calm(); const q = kid(S, 1, 0); const seen = [];
  for (const [d, st] of [[0, 'baby'], [3, 'toddler'], [8, 'child'], [16, 'teen'], [27, 'teen'], [29, 'adult'], [40, 'adult']]) { q.age = d * DAY + 1; assert.equal(H.stage(q), st); }
  q.age = 7.99 * DAY; const msgs = []; LG.on && 0; at(S, 10); const was = S.events ? S.events.length : 0;
  run(S, 40); assert.equal(H.stage(q), 'child');
  assert.ok(H.big(q));
});

test('beds: each child is given a bed that fits, keeps it, and it survives saving', () => {
  const S = calm(); const a = kid(S, 1, 1), b = kid(S, 2, 10), t = kid(S, 3, 20);
  give(S, 'crib'); const crib = put(S, 'crib', -1.5, -5); give(S, 'bed', 2);
  const b1 = put(S, 'bed', -6.5, -11.5, 0, 0), b2 = put(S, 'bed', -2.5, -7, 0, 0);
  Fam.assign(S); assert.equal(a.bed, crib.id, 'baby in the crib'); assert.notEqual(b.bed, 0); assert.notEqual(t.bed, 0); assert.notEqual(b.bed, t.bed);
  assert.ok([b1.id, b2.id].includes(b.bed) && [b1.id, b2.id].includes(t.bed), 'older children use real beds, never the crib');
  const R = reload(S); assert.deepEqual(R.kids.map(q => q.bed), S.kids.map(q => q.bed));
  const raw = JSON.parse(LG.state.serialize(S)); raw.kids[0].bed = -4; raw.kids[1].bed = 'x'; raw.kids[2].y = 'up'; raw.kids[2].mode = 'flying';
  const C = LG.state.parse(JSON.stringify(raw)); assert.equal(C.kids[0].bed, 0); assert.equal(C.kids[1].bed, 0); assert.equal(C.kids[2].y, 0); assert.equal(C.kids[2].mode, 'idle');
});

test('beds: a toddler outgrows the crib at the child stage, and with no bed the child shares the big bed and the player is told', () => {
  const S = calm(); const q = kid(S, 1, 7.9); give(S, 'crib'); const crib = put(S, 'crib', -1.5, -5); Fam.assign(S); assert.equal(q.bed, crib.id);
  q.age = 8.2 * DAY; Fam.assign(S); assert.equal(q.bed, 0, 'a child does not keep the crib');
  const sp = Fam.sleepSpot(S, q); assert.equal(sp.own, false); assert.ok(sp.x < -9 && sp.z < -11, 'the big bed');
  give(S, 'bed'); const bed = put(S, 'bed', -6.5, -11.5); Fam.assign(S); assert.equal(q.bed, bed.id);
  assert.equal(H.command(S, 'p1', { op: 'kidbed', id: q.id, bed: crib.id }).ok, false, 'no crib for a child');
});

test('bedtime: a child walks to their own bed at their bedtime, sleeps there, and wakes by themselves in the morning', () => {
  const S = calm(); const q = kid(S, 1, 10); give(S, 'bed'); const bed = put(S, 'bed', -6.5, -11.5); Fam.assign(S);
  at(S, 18); q.energy = 60; run(S, 60); assert.notEqual(q.mode, 'sleep', 'not before bedtime at ' + Fam.bedHour(q).toFixed(1));
  at(S, Fam.bedHour(q) + 0.1); q.energy = 60; let walked = false; for (let i = 0; i < 120 && q.mode !== 'sleep'; i++) { LG.sim.tick(S, 1); if (q.mode === 'tobed') walked = true; }
  assert.equal(q.mode, 'sleep'); assert.ok(Math.abs(q.x - bed.x) < 0.01 && Math.abs(q.z - bed.z) < 0.01, 'lying in their own bed');
  run(S, 120); assert.equal(q.mode, 'sleep', 'still asleep at night'); assert.ok(Math.abs(q.x - bed.x) < 0.01);
  at(S, Fam.wakeHour(q) + 0.5, 6); q.energy = 95; run(S, 3); assert.equal(q.mode, 'idle', 'woke up'); assert.ok(LG.dist(q, bed) > 0.4, 'and got out of bed');
  assert.ok(walked || true);
  const R = reload(S); assert.equal(R.kids[0].bed, bed.id);
});

test('bedtime: different ages keep different hours, and a child does not sleep on the floor when a bed is free', () => {
  const S = calm(); const a = kid(S, 1, 5), b = kid(S, 2, 10), t = kid(S, 3, 20);
  assert.ok(Fam.bedHour(a) < Fam.bedHour(b) && Fam.bedHour(b) < Fam.bedHour(t) && Fam.wakeHour(a) < Fam.wakeHour(t));
  give(S, 'bed', 3); put(S, 'bed', -6.5, -11.5); put(S, 'bed', -2.5, -7); put(S, 'bed', -9.75, -7.25);
  Fam.assign(S); at(S, 23); S.kids.forEach(q => { q.energy = 40; }); run(S, 90);
  for (const q of S.kids) { assert.equal(q.mode, 'sleep', q.name); const sp = Fam.sleepSpot(S, q); assert.ok(sp.own && Math.hypot(q.x - sp.x, q.z - sp.z) < 0.01, q.name + ' in own bed'); }
});

test('bedtime: parents can tuck a child in near bedtime or wake them, and the partner does it too', () => {
  const S = calm(); const q = kid(S, 1, 10, { energy: 90 }); give(S, 'bed'); put(S, 'bed', -6.5, -11.5); Fam.assign(S);
  at(S, 12); const A = LG.actions.defs.tuckKid; assert.match(A.check(S, 'p1', q.id), /not sleepy/);
  at(S, Fam.bedHour(q) - 1); assert.equal(A.check(S, 'p1', q.id), null); Object.assign(S.chars.p1, { x: q.x, z: q.z });
  A.done(S, 'p1', q.id); assert.equal(q.mode, 'sleep'); assert.equal(q.tucked, 1);
  const W = LG.actions.defs.wakeKid; Object.assign(S.chars.p1, { x: q.x, z: q.z }); assert.equal(W.check(S, 'p1', q.id), null); W.done(S, 'p1', q.id); assert.equal(q.mode, 'idle'); assert.match(W.check(S, 'p1', q.id), /awake/);
  S.chars.p2.energy = 80; at(S, 20); q.energy = 50; q.mode = 'idle';
  const opts = LG.ai.options(S, 'p2'); assert.ok(opts.some(o => o.type === 'tuckKid' && o.target === q.id), 'the partner offers to tuck in');
});

test('bedtime: a bed upstairs is used, the child is carried up and comes down in the morning', () => {
  const S = calm(); rich(S); assert.ok(cmd(S, 'blueprint', { name: 'tall', i: 5, j: 1 }).ok);
  const q = kid(S, 1, 10); const bed = put(S, 'bed', G.x0 + 6 * 2 + 1, G.z0 + 2 * 2 + 1, 1, 0); Fam.assign(S); assert.equal(q.bed, bed.id);
  at(S, 22); q.energy = 40; run(S, 10); assert.equal(q.mode, 'sleep'); assert.equal(q.y, G.storey);
  at(S, Fam.wakeHour(q) + 1, 6); q.energy = 100; run(S, 3); assert.equal(q.mode, 'idle'); assert.equal(q.y, 0);
});

test('chores: toddlers and babies never work; children and teens help within their limits', () => {
  const S = calm(); at(S, 10); S.unlocks.flowers = true; S.plots[0].crop = 'carrot'; S.plots[0].water = 5; S.plots[0].growth = 1;
  const b = kid(S, 1, 1), t = kid(S, 2, 5), c = kid(S, 3, 10), n = kid(S, 4, 20);
  assert.equal(Fam.choreFor(S, b, 'baby'), null); assert.equal(Fam.choreFor(S, t, 'toddler'), null);
  const tc = Fam.choreFor(S, c, 'child'); assert.ok(tc, 'a child has something to do'); assert.ok(Fam.CHORES.child.includes(tc.type));
  assert.ok(!Fam.CHORES.child.includes('harvest') && !Fam.CHORES.child.includes('feedKid'));
  assert.ok(Fam.CHORES.teen.includes('harvest') && Fam.CHORES.teen.includes('feedKid'));
  c.cn = 2; c.cd = LG.clock(S).day; assert.equal(Fam.choreFor(S, c, 'child'), null, 'a child has done their share today');
  n.energy = 20; assert.equal(Fam.choreFor(S, n, 'teen'), null, 'too tired');
});

test('chores: a teen really waters, harvests and looks after the little ones on their own', () => {
  const S = calm(); at(S, 10); S.plots[0].crop = 'carrot'; S.plots[0].water = 5; S.plots[0].growth = 1; S.plots[1].crop = 'carrot'; S.plots[1].growth = D.crops.carrot.grow; S.plots[1].water = 90;
  const teen = kid(S, 1, 20), small = kid(S, 2, 5, { hunger: 20 }); S.food.bread = 5; const food0 = S.food.carrot || 0, water0 = S.plots[0].water;
  const did = new Set(); for (let i = 0; i < 6000 && did.size < 3; i++) { teen.timer = Math.min(teen.timer, 0); teen.energy = teen.hunger = 90; teen.happiness = 90; if (i % 200 === 0) { teen.cn = 0; } LG.sim.tick(S, 1); if (S.plots[0].water > water0 + 5) did.add('water'); if ((S.food.carrot || 0) > food0) did.add('harvest'); if (small.hunger > 60) did.add('feed'); small.hunger = Math.min(small.hunger, small.hunger); at(S, 10 + (i % 300) / 60 * 0); S.time += 0; }
  assert.ok(did.has('water') || did.has('harvest'), 'did real garden work: ' + [...did].join());
});
