/* Greenhouse: glass pieces, the ready-made blueprint, planter beds as real plots, and winter frost. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, H = LG.homestead, Es = LG.estate, E = LG.economy;
const fresh = () => { const S = LG.state.create('normal', 99); S.weather = { type: 'cloudy', left: 1e9 }; S.coins = 5000; H.sync(S); return S; };
const rich = S => Object.assign(S.materials, { wood: 300, stone: 200, brick: 50, glass: 100, sand: 40 });
const cmd = (S, op, a = {}, who = 'p1') => H.command(S, who, { op, ...a });
const finish = (S, who) => { for (let i = 0; i < 1200 && S.chars[who].act; i++) { LG.actions.update(S, who, 0.5); LG.actions.update(S, LG.actions.other(who), 0.5); S.time += 0.5; } assert.equal(S.chars[who].act, null, 'activity did not finish'); };
const act = (S, who, type, target, extra) => { const r = LG.actions.start(S, who, type, target, extra); assert.ok(r.ok, type + ': ' + r.msg); finish(S, who); };
const G = D.grid, reload = S => LG.state.parse(LG.state.serialize(S));
const build = () => { const S = fresh(); rich(S); const r = cmd(S, 'blueprint', { name: 'greenhouse', i: 2, j: 4 }); assert.ok(r.ok, r.msg); return S; };
const winterNight = S => { S.time = (D.DAYS_PER_SEASON * 3) * 1440 + 23 * 60; H.sync(S); };
const tickPlots = (S, n) => { for (let k = 0; k < n; k++) { S.time += 1; LG.sim.step ? LG.sim.step(S, 1) : null; } };

test('greenhouse: the blueprint costs wood, stone and glass and builds a sealed glass room with planter beds', () => {
  const cost = H.planCost('greenhouse'); assert.ok(cost.wood > 0 && cost.stone > 0 && cost.glass > 0);
  const S = fresh(); const poor = cmd(S, 'blueprint', { name: 'greenhouse', i: 2, j: 4 }); assert.equal(poor.ok, false); assert.match(poor.msg, /need/);
  const B = build(); const gp = Object.keys(B.gplots); assert.equal(gp.length, 3);
  for (const k of gp) assert.equal(Es.sheltered(B, +k + 200), true, 'sealed');
  assert.ok(B.build.some(b => b.p === 'door') && B.build.some(b => b.p === 'glasswall') && B.build.some(b => b.p === 'glassroof'));
  assert.equal(H.home(B).cells, 0, 'a greenhouse is not a home');
});

test('greenhouse: breaking the glass or the door removes the shelter; planters outside are open to frost', () => {
  const S = build(); const k = +Object.keys(S.gplots)[0] + 200; assert.equal(Es.sheltered(S, k), true);
  const wall = S.build.find(b => b.p === 'glasswall' && b.e === 'w'); assert.ok(cmd(S, 'unplace', { id: wall.id }).ok);
  assert.equal(Es.sheltered(S, k), false, 'a gap lets the frost in');
  const T = fresh(); rich(T); assert.ok(cmd(T, 'place', { p: 'foundation', i: 10, j: 1, lv: 0, side: 0 }).ok);
  const r = cmd(T, 'place', { p: 'planter', i: 10, j: 1, lv: 0, side: 0 }); assert.ok(r.ok, r.msg); const id = +Object.keys(T.gplots)[0] + 200;
  assert.equal(Es.sheltered(T, id), false);
});

test('greenhouse: planter rules (floor needed, south side open, not upstairs, limited number)', () => {
  const S = fresh(); rich(S); const p = (i, j, lv = 0) => cmd(S, 'place', { p: 'planter', i, j, lv, side: 0 });
  assert.match(p(10, 1).msg, /floor/);
  cmd(S, 'place', { p: 'foundation', i: 10, j: 1, lv: 0, side: 0 }); cmd(S, 'place', { p: 'glasswall', i: 10, j: 2, lv: 0, side: 0 });
  assert.match(p(10, 1).msg, /south/);
  for (let i = 0; i < 9; i++) { cmd(S, 'place', { p: 'foundation', i: 12 + i % 6, j: 3 + Math.floor(i / 6), lv: 0, side: 0 }); }
  let n = 0, last; for (let i = 0; i < 9; i++) { last = p(12 + i % 6, 3 + Math.floor(i / 6)); if (last.ok) n++; } assert.ok(n <= D.GH_MAX);
});

test('greenhouse: a planter is a real plot, and anything can be planted there, flowers included', () => {
  const S = build(); const i = +Object.keys(S.gplots)[0] + 200; assert.ok(LG.plotAt(S, i)); assert.ok(LG.allPlots(S).some(([k]) => k === i));
  S.seeds.tomato = 2; S.seeds.sunflower = 1; const pos = D.plotPos(i); assert.ok(pos.x !== 0 && pos.z !== 0);
  for (const crop of ['tomato', 'sunflower']) { const j = +Object.keys(S.gplots).find(k => !S.gplots[k].crop) + 200; assert.equal(LG.actions.defs.plant.check(S, 'p1', j, crop), null, crop); LG.actions.defs.plant.done(S, 'p1', j, crop); assert.equal(LG.plotAt(S, j).crop, crop); }
  const r = cmd(S, 'unplace', { id: i - 200 }); assert.equal(r.ok, false); assert.match(r.msg, /growing/);
  assert.equal(LG.net.exec(S, 'p2', 'action', { type: 'water', target: i }).ok !== undefined, true);
  assert.equal(LG.net.exec(S, 'p2', 'action', { type: 'water', target: 999 + 200 }).ok, false, 'no such plot');
});

test('greenhouse: plots survive save and load, and junk plots are dropped', () => {
  const S = build(); const i = +Object.keys(S.gplots)[0]; S.gplots[i].crop = 'tomato'; S.gplots[i].growth = 50;
  const R = reload(S); assert.equal(R.gplots[i].crop, 'tomato'); assert.equal(Object.keys(R.gplots).length, 3);
  const raw = JSON.parse(LG.state.serialize(S)); raw.gplots[99999] = { crop: 'tomato' }; raw.gplots[i].crop = 'nonsense';
  const C = LG.state.parse(JSON.stringify(raw)); assert.equal(C.gplots[99999], undefined); assert.equal(C.gplots[i].crop, null);
});

test('greenhouse: winter frost kills tender crops outdoors but not hardy ones, greenhouse crops are safe', () => {
  const S = build(); S.difficulty = 'normal'; S.coop = true; S.weather = { type: 'cloudy', left: 1e9 }; winterNight(S);
  const gi = +Object.keys(S.gplots)[0]; Object.assign(S.gplots[gi], { crop: 'tomato', water: 90, growth: 100 });
  Object.assign(S.plots[0], { crop: 'tomato', water: 90, growth: 100 }); S.chars.p1.energy = S.chars.p2.energy = 100; Object.assign(S.plots[1], { crop: 'carrot', water: 90, growth: 100 });
  let low = [100, 100, 100];
  for (let k = 0; k < 1440; k++) { LG.sim.tick(S, 1); [S.plots[0], S.plots[1], S.gplots[gi]].forEach(q => { q.water = 90; }); [S.plots[0], S.plots[1], S.gplots[gi]].forEach((q, n) => { low[n] = Math.min(low[n], q.health); }); }
  assert.ok(low[0] < 50, 'tender crop outdoors was hurt by the frost: ' + low[0]); assert.ok(low[1] > 90, 'carrot is hardy ' + low + ' ' + S.plots[1].sick + S.plots[1].crop); assert.ok(low[2] > 90, 'greenhouse crop is safe');
});

test('greenhouse: rain does not water the planters, and the partner plants in an empty greenhouse bed', () => {
  const S = build(); S.weather = { type: 'rain', left: 1e9 }; const gi = +Object.keys(S.gplots)[0]; Object.assign(S.gplots[gi], { crop: 'tomato', water: 30 });
  S.time = 10 * 60; for (let k = 0; k < 30; k++) LG.sim.tick ? LG.sim.tick(S, 1) : 0; assert.ok(S.gplots[gi].water < 30, 'drying inside the glass');
  const T = build(); T.seeds.carrot = 3; T.chars.p2.energy = 90; T.time = 9 * 60; const o = LG.ai.options(T, 'p2').find(q => q.type === 'plant' && q.target >= 200); assert.ok(o, 'greenhouse planting option');
});
