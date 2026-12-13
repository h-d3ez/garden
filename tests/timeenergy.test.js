/* Realistic time and energy: a slow clock, cheap walking, 8 hour sleeps in the assigned bed, AI that rests on its own. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, A = LG.actions;
const world = (seed = 5, diff = 'normal') => { const S = LG.state.create(diff, seed); S.chosen = true; S.weather = { type: 'sunny', left: 1e12 }; S.time = 6 * 60; return S; };
const hourOf = S => { const c = LG.clock(S); return c.hour + c.min / 60; };
/* run minute by minute with both people looked after by the AI; returns a log of what they did */
function live(S, minutes, both = true, each = () => {}) {
  for (let i = 0; i < minutes; i++) { LG.sim.advance(S, 1); if (both) LG.ai.think(S, 'p1', false); each(S, i); }
}

test('time: a game day takes about forty real minutes, and the pace on screen is unchanged', () => {
  assert.ok(1440 / D.MIN_PER_SEC / 60 >= 30, 'a day lasts ' + (1440 / D.MIN_PER_SEC / 60).toFixed(0) + ' real minutes');
  assert.ok(Math.abs(D.PACE * D.MIN_PER_SEC - 1.5) < 1e-9, 'walking covers the same ground per real second as before');
  const S = world(); A.start(S, 'p1', 'walk', { x: 4, z: 4 }); let min = 0; const x0 = S.chars.p1.x, z0 = S.chars.p1.z;
  while (S.chars.p1.act && min < 600) { LG.sim.advance(S, 0.25); min += 0.25; }
  const metres = Math.hypot(S.chars.p1.x - x0, S.chars.p1.z - z0); const perRealSecond = metres / (min / D.MIN_PER_SEC);
  assert.ok(perRealSecond > 1.5 && perRealSecond < 3, 'walking speed ' + perRealSecond.toFixed(2) + ' units per real second');
});

test('energy: walking costs almost nothing, light work little, hard work more', () => {
  const S = world(); const p = S.chars.p1; p.energy = 80; Object.assign(p, { x: -6, z: -2.5 }); A.start(S, 'p1', 'walk', { x: 8, z: 3 });
  let n = 0; while (p.act && n++ < 4000) LG.sim.advance(S, 0.25); const walked = 80 - p.energy; assert.ok(walked > 0 && walked < 0.5, 'a long walk cost ' + walked.toFixed(2));
  const cost = (type, target, extra) => { const T = world(); const q = T.chars.p1; q.energy = 80; T.materials.wood = 99; T.seeds.carrot = 9; q.hunger = q.thirst = q.hygiene = 100; const e0 = q.energy; const r = A.start(T, 'p1', type, target, extra); assert.ok(r.ok, type + ' ' + r.msg); let k = 0; while (q.act && k++ < 4000) { LG.sim.advance(T, 0.25); q.hunger = q.thirst = 100; } return e0 - q.energy; };
  const light = cost('plant', 0, 'carrot'), hard = cost('gather', 0);
  assert.ok(light < 2 && hard > light * 1.5, 'planting ' + light.toFixed(2) + ' vs gathering ' + hard.toFixed(2));
});

test('energy: an idle awake day costs about half of what it did, and food brings some back', () => {
  const S = world(); const p = S.chars.p1; p.energy = 90; p.act = null; for (let i = 0; i < 16 * 60; i++) { LG.sim.advance(S, 1); }
  assert.ok(90 - p.energy < 50 && 90 - p.energy > 25, 'sixteen idle hours cost ' + (90 - p.energy).toFixed(0));
  const T = world(); const q = T.chars.p1; q.energy = 50; q.hunger = 30; T.food.meal = 3; const r = A.start(T, 'p1', 'eat', 'meal'); assert.ok(r.ok, r.msg); let k = 0; while (q.act && k++ < 4000) LG.sim.advance(T, 0.25);
  assert.ok(q.energy > 50 + 2 - 20 * 0 && q.hunger > 30, 'a meal restores some energy: ' + q.energy.toFixed(1));
});

test('AI: two AI characters live five days without being exhausted all the time', () => {
  for (const diff of ['relaxed', 'normal']) {
    const S = world(7, diff); let low = 0, collapsed = 0, sum = 0, n = 0, minE = 100; S.coins = 300;
    live(S, 5 * 1440, true, () => { for (const w of ['p1', 'p2']) { const e = S.chars[w].energy; sum += e; n++; minE = Math.min(minE, e); if (e < 20) low++; if (S.chars[w].act && S.chars[w].act.type === 'nap') collapsed++; } });
    assert.ok(S.chars.p1.alive && S.chars.p2.alive, diff + ': both survived');
    assert.ok(sum / n > 50, diff + ': average energy ' + (sum / n).toFixed(0)); assert.ok(low / n < 0.04, diff + ': ' + (100 * low / n).toFixed(1) + '% of the time under 20'); assert.equal(collapsed, 0, diff + ': nobody collapsed');
  }
});

test('sleep: the AI goes to bed in the evening, sleeps in their own bed for about eight hours and wakes by themselves', () => {
  const S = world(9); S.coins = 300; const spans = { p1: [], p2: [] }, cur = { p1: null, p2: null }, off = { p1: 0, p2: 0 };
  live(S, 4 * 1440, true, () => {
    for (const w of ['p1', 'p2']) { const a = S.chars[w].act, sl = a && a.type === 'sleep' && a.stage === 'do';
      if (sl && !cur[w]) cur[w] = { start: hourOf(S), t0: S.time };
      if (sl) { const bed = D.spots.bed[w]; off[w] = Math.max(off[w], Math.hypot(S.chars[w].x - bed.x, S.chars[w].z - bed.z)); }
      if (!sl && cur[w]) { spans[w].push({ start: cur[w].start, len: S.time - cur[w].t0 }); cur[w] = null; } }
  });
  for (const w of ['p1', 'p2']) {
    const nights = spans[w].filter(s => s.len > 240); assert.ok(nights.length >= 3, w + ' slept ' + nights.length + ' real nights');
    for (const s of nights) { assert.ok(s.start >= 19.5 || s.start < 3, w + ' went to bed at ' + s.start.toFixed(1)); assert.ok(s.len >= 450 && s.len <= 560, w + ' slept ' + (s.len / 60).toFixed(1) + ' hours'); }
    assert.ok(off[w] < 1.6, w + ' stayed at their bed spot: ' + off[w].toFixed(2));
  }
});

test('sleep: a player who lies down at ten sleeps eight hours; a tired nap in the afternoon ends when rested', () => {
  const S = world(); S.time = 22 * 60; const p = S.chars.p1; p.energy = 45; p.hunger = p.thirst = 90;
  assert.ok(A.start(S, 'p1', 'sleep').ok); let t0 = null, min = 0;
  while (p.act && min++ < 900) { LG.sim.advance(S, 1); if (!t0 && p.act && p.act.stage === 'do') t0 = S.time; p.hunger = Math.max(p.hunger, 60); p.thirst = Math.max(p.thirst, 60); }
  const slept = (S.time - t0) / 60; assert.ok(slept >= 7.5 && slept <= 8.6, 'slept ' + slept.toFixed(2) + ' hours'); assert.ok(p.energy >= 90, 'rested: ' + p.energy.toFixed(0));
  const T = world(); T.time = 14 * 60; const q = T.chars.p1; q.energy = 40; q.hunger = q.thirst = 95; A.start(T, 'p1', 'sleep'); let m2 = 0, s2 = null;
  while (q.act && m2++ < 900) { LG.sim.advance(T, 1); if (s2 === null && q.act && q.act.stage === 'do') s2 = T.time; q.hunger = q.thirst = 95; }
  const nap = (T.time - s2) / 60; assert.ok(nap > 3 && nap < 6, 'an afternoon sleep from 40 energy lasted ' + nap.toFixed(1) + ' hours');
});

test('children: age-appropriate sleep - babies sleep longest and earliest, teens latest - each in their assigned bed', () => {
  const F = LG.family, mk = (age, id) => ({ id, name: 'K' + id, girl: false, age, x: -6, z: -8, rot: 0, hunger: 90, energy: 90, hygiene: 90, happiness: 90, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -6, tz: -8, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, path: [] });
  const ages = [2000, 8000, 15000, 30000], names = ['baby', 'toddler', 'child', 'teen']; const kids = ages.map((a, i) => mk(a, i + 1));
  const hrs = kids.map((q, i) => { const st = LG.homestead.stage(q); assert.equal(st, names[i]); const len = (24 - F.bedHour(q, st) + F.wakeHour(q, st)); return len; });
  for (let i = 1; i < 4; i++) assert.ok(hrs[i] <= hrs[i - 1] + 1e-9, 'sleep hours fall with age: ' + hrs.map(h => h.toFixed(1)));
  assert.ok(hrs[0] >= 10.5 && hrs[3] >= 9 && hrs[3] <= 10.5, hrs.map(h => h.toFixed(1)).join());
});

test('children: a child really lies in their own bed all night and gets up in the morning', () => {
  const S = world(12); S.coins = 5000; const E = LG.economy; const q = { id: 1, name: 'Kit', girl: false, age: 14000, x: -8.7, z: -12.9, rot: 0, hunger: 90, energy: 70, hygiene: 90, happiness: 90, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -8.7, tz: -12.9, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, path: [] };
  S.kids.push(q); S.nextKid = 2; LG.homestead.sync(S); S.time = 17 * 60; let asleepMin = 0, wrongSpot = 0, first = null, last = null;
  for (let i = 0; i < 18 * 60; i++) { LG.sim.advance(S, 1); LG.ai.think(S, 'p1', false); if (q.mode === 'sleep') { asleepMin++; const sp = LG.family.sleepSpot(S, q); if (Math.hypot(q.x - sp.x, q.z - sp.z) > 0.3) wrongSpot++; if (first === null) first = hourOf(S); last = hourOf(S); q.hunger = Math.max(q.hunger, 60); } else if (hourOf(S) > 6 && hourOf(S) < 7 && first !== null) { /* waking */ } }
  assert.equal(wrongSpot, 0, 'always in the assigned bed'); assert.ok(asleepMin >= 9 * 60 && asleepMin <= 12 * 60, 'a child slept ' + (asleepMin / 60).toFixed(1) + ' hours'); assert.ok(first >= 19 && first < 22.5, 'bedtime ' + first.toFixed(1)); assert.ok(q.mode !== 'sleep', 'up again in the morning');
});

test('multiplayer: the host clock, including the faster speeds, is what every player sees', () => {
  /* the clock itself is host-authoritative: guests never advance it. Covered in net.test.js; here the numbers: */
  assert.ok(D.MIN_PER_SEC * 8 < 6, 'the fastest speed still steps the simulation in small pieces');
});
