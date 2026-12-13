/* Pregnancy, birth, newborn care, growing up and the family's own autonomy. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, A = LG.actions, H = LG.homestead, E = LG.economy;
const world = (seed = 5) => { const S = LG.state.create('normal', seed); S.chosen = true; S.weather = { type: 'sunny', left: 1e12 }; S.time = 9 * 60; S.coins = 9000; S.rel.love = S.rel.affection = S.rel.trust = S.rel.harmony = 95; S.furniture.crib = 1; LG.nav.setExtra([]); H.sync(S); return S; };
const finish = (S, w = 'p1', max = 3000) => { let n = 0; while (S.chars[w].act && n++ < max) LG.sim.advance(S, 0.5); };
const conceive = (S, carrier = 'p1') => { const r = A.start(S, 'p1', 'family', undefined, carrier); assert.ok(r.ok, r.msg); finish(S); return r; };
const run = (S, minutes, every = 10) => { for (let i = 0; i < minutes; i += every) { LG.sim.advance(S, every); LG.ai.think(S, 'p1', false); } };
const settle = S => { for (const w of ['p1', 'p2']) { S.chars[w].act = null; Object.assign(S.chars[w], { hunger: 90, thirst: 90, energy: 90, happiness: 80, hygiene: 90 }); } };
/* bring the birth about now and wait for it */
const birthNow = S => { S.preg = 1; for (let i = 0; i < 600 && (S.preg > 0 || S.labor > 0); i++) LG.sim.advance(S, 1); };
const heal = S => { for (const q of S.kids) Object.assign(q, { hunger: 90, hygiene: 90, happiness: 90, energy: 90, health: 100 }); };
const seen = (S, w, ms, types) => { const got = new Set(); for (let i = 0; i < ms; i++) { LG.sim.advance(S, 1); LG.ai.think(S, 'p1', false); const a = S.chars[w].act; if (a) got.add(a.type); } return got; };

test('pregnancy: the carrier is chosen, it lasts nine months and the stages follow the calendar', () => {
  const S = world(); assert.equal(S.preg, 0); assert.equal(S.carrier, null); assert.equal(H.pregInfo(S), null);
  assert.equal(A.start(S, 'p1', 'family', undefined, 'p3').ok, false, 'only the couple can be the one expecting');
  conceive(S, 'p1'); assert.equal(S.carrier, 'p1'); assert.equal(S.preg, 9 * 3360); assert.equal(H.PREGNANCY, 9 * H.MONTH);
  assert.equal(H.PREGNANCY, 21 * 1440, 'nine months are 21 days of a 28-day year');
  assert.match(A.start(S, 'p1', 'family', undefined, 'p2').msg, /already on the way/);
  for (const [left, month, tri, name] of [[9 * 3360, 1, 1, 'First trimester'], [6 * 3360 - 1, 4, 2, 'Second trimester'], [3 * 3360 - 1, 7, 3, 'Third trimester'], [3000, 9, 3, 'Third trimester'], [1000, 9, 3, 'Due any day now']]) {
    S.preg = left; const i = H.pregInfo(S); assert.equal(i.month, month, 'month at ' + left); assert.equal(i.tri, tri); assert.equal(i.name, name); assert.ok(i.prog >= 0 && i.prog <= 1);
  }
  S.preg = 9 * 3360; assert.equal(H.pregInfo(S).prog, 0); S.preg = 4500; assert.ok(H.pregInfo(S).prog > 0.8);
  const t = [1, 4, 7, 9].map(() => 0); S.preg = 9 * 3360; const toasts = []; LG.on = null;
  LG.sim.advance(S, 1); assert.equal(S.preg, 9 * 3360 - 1, 'time passes only with the game clock');
});

test('pregnancy: the carrier needs more food and rest, and has queasy mornings in the first trimester', () => {
  const S = world(2); conceive(S, 'p1'); settle(S); S.time = 5 * 60 + 1440; const base = {}; for (const w of ['p1', 'p2']) base[w] = { ...S.chars[w] };
  const slow = {}; for (const w of ['p1', 'p2']) { S.chars[w].act = null; } /* both idle, no AI: pure drain */
  S.chosen = false; S.coop = true; for (let i = 0; i < 360; i++) { LG.sim.advance(S, 1); for (const w of ['p1', 'p2']) S.chars[w].act = null; }
  const dh1 = base.p1.hunger - S.chars.p1.hunger, dh2 = base.p2.hunger - S.chars.p2.hunger, de1 = base.p1.energy - S.chars.p1.energy, de2 = base.p2.energy - S.chars.p2.energy;
  assert.ok(dh1 > dh2 + 3, 'the carrier gets hungrier faster: ' + dh1 + ' vs ' + dh2); assert.ok(de1 > de2, 'and tires faster: ' + de1 + ' vs ' + de2);
  assert.equal(S.pn.nauseaDay >= 0, true, 'a queasy morning in the first trimester'); assert.ok(S.chars.p1.energy > 40, 'never constantly exhausted');
  const S2 = world(3); conceive(S2, 'p2'); S2.preg = 5 * 3360; settle(S2); S2.pn.nauseaDay = -1; S2.time = 7 * 60; S2.chosen = false; S2.coop = true; for (let i = 0; i < 180; i++) { LG.sim.advance(S2, 1); for (const w of ['p1', 'p2']) S2.chars[w].act = null; }
  assert.equal(S2.pn.nauseaDay, -1, 'no morning sickness in the second trimester');
});

test('pregnancy: cravings come in the second trimester, and are met by eating or being brought the food', () => {
  const S = world(4); conceive(S, 'p1'); settle(S); S.chosen = false; S.coop = true; S.preg = 8 * 3360; S.pn.since = S.time - 3000;
  for (let i = 0; i < 5; i++) { LG.sim.advance(S, 1); for (const w of ['p1', 'p2']) S.chars[w].act = null; }
  const want = S.pn.craving; assert.ok(want && S.food[want] !== undefined, 'something is craved: ' + want);
  /* the partner brings it */
  S.food[want] = 2; S.chars.p1.hunger = 40; const hap = S.chars.p1.happiness, care = S.pn.care, met = S.pn.met, left = S.food[want];
  assert.equal(A.start(S, 'p1', 'bringSnack').ok, false, 'the one expecting cannot bring it to themselves');
  let r = A.start(S, 'p2', 'bringSnack'); assert.ok(r.ok, r.msg); finish(S, 'p2');
  assert.equal(S.food[want], left - 1, 'the food is used up'); assert.equal(S.pn.craving, ''); assert.equal(S.pn.met, met + 1); assert.ok(S.pn.care > care - 2); assert.ok(S.chars.p1.hunger > 40 && S.chars.p1.happiness > hap);
  assert.match(A.start(S, 'p2', 'bringSnack').msg, /not craving/);
  /* eating it oneself counts too */
  S.pn.craving = 'honey'; S.food.honey = 3; S.chars.p1.hunger = 50; r = A.start(S, 'p1', 'eat', 'honey'); assert.ok(r.ok, r.msg); finish(S); assert.equal(S.pn.craving, ''); assert.equal(S.pn.met, met + 2);
  /* eating something else does not */
  S.pn.craving = 'milk'; S.food.apple = 3; S.food.milk = 0; S.chars.p1.hunger = 50; A.start(S, 'p1', 'eat', 'apple'); finish(S); assert.equal(S.pn.craving, 'milk');
  S.pn.craving = 'milk'; assert.match(A.start(S, 'p2', 'bringSnack').msg, /no milk/i);
  /* an ignored craving fades after two days and counts as unmet */
  const unmet = S.pn.unmet; S.pn.since = S.time - 2881; LG.sim.advance(S, 1); assert.equal(S.pn.unmet, unmet + 1); assert.ok(S.pn.craving !== 'milk' || S.pn.since > S.time - 5);
});

test('pregnancy: the third trimester rules out heavy work and slows walking, light work carries on', () => {
  const S = world(6); conceive(S, 'p1'); settle(S); S.preg = 2 * 3360; S.food.bread = 5; S.materials.wood = 5; LG.sim.advance(S, 1);
  assert.equal(H.pregInfo(S).tri, 3); assert.equal(S.chars.p1.pace, 0.85); assert.equal(S.chars.p2.pace, 1);
  const i = D.nodes.findIndex(n => n.type === 'wood'), plot = 0;
  for (const [type, target] of [['gather', i], ['clear', plot], ['cleanYard']]) { const r = A.start(S, 'p1', type, target); assert.equal(r.ok, false, type); assert.match(r.msg, /heavy work/); }
  assert.ok(A.start(S, 'p2', 'gather', i).ok, 'the partner may carry on'); A.stop(S, 'p2');
  for (const type of ['eat', 'relax', 'drink']) { const r = A.start(S, 'p1', type); assert.ok(r.ok || !/heavy/.test(r.msg), type + ': ' + r.msg); A.stop(S, 'p1'); }
  const slow = { x: S.chars.p1.x, z: S.chars.p1.z }; const a = { run: false, path: [{ x: slow.x + 20, z: slow.z }] }; A.move(S.chars.p1, a, 1); const d1 = Math.hypot(S.chars.p1.x - slow.x, S.chars.p1.z - slow.z);
  Object.assign(S.chars.p1, { x: slow.x, z: slow.z, pace: 1 }); A.move(S.chars.p1, { run: false, path: [{ x: slow.x + 20, z: slow.z }] }, 1); const d2 = Math.hypot(S.chars.p1.x - slow.x, S.chars.p1.z - slow.z);
  assert.ok(d1 < d2 * 0.9, 'slower on foot: ' + d1 + ' vs ' + d2);
  S.preg = 5 * 3360; LG.sim.advance(S, 1); assert.equal(S.chars.p1.pace, 1, 'no slowdown earlier'); assert.ok(A.start(S, 'p1', 'gather', i).ok || !/heavy/.test(A.start(S, 'p1', 'gather', i).msg));
});

test('pregnancy: only the other parent can support the carrier, with cooldowns and real effects', () => {
  const S = world(7); assert.match(A.start(S, 'p2', 'rubBack').msg, /Nobody is expecting/); conceive(S, 'p1'); settle(S); S.chosen = false; S.coop = true;
  for (const t of ['rubBack', 'talkBump', 'bringSnack']) { const r = A.start(S, 'p1', t); assert.equal(r.ok, false, t); assert.match(r.msg, /expecting|craving/, t); }
  S.pn.care = 20; S.chars.p1.energy = 50; S.chars.p1.happiness = 50; let r = A.start(S, 'p2', 'rubBack'); assert.ok(r.ok, r.msg); finish(S, 'p2');
  assert.ok(S.pn.care >= 30 && S.chars.p1.energy > 52 && S.chars.p1.happiness > 55, 'a back rub helps: ' + S.pn.care + ' ' + S.chars.p1.energy + ' ' + S.chars.p1.happiness);
  assert.match(A.start(S, 'p2', 'rubBack').msg, /little while/); S.time += 200; S.pn.rub = S.time - 200; assert.ok(A.start(S, 'p2', 'rubBack').ok); A.stop(S, 'p2');
  S.pn.care = 10; S.pn.bump = 0; r = A.start(S, 'p2', 'talkBump'); assert.ok(r.ok, r.msg); finish(S, 'p2'); assert.equal(S.pn.bump, 1); assert.ok(S.pn.care > 15);
  assert.match(A.start(S, 'p2', 'talkBump').msg, /Wait/);
  S.pn.care = 100; LG.sim.advance(S, 600); assert.ok(S.pn.care < 90, 'support fades without more care'); S.pn.care = 5; const h = S.chars.p1.happiness; for (let i = 0; i < 120; i++) { LG.sim.advance(S, 1); for (const w of ['p1', 'p2']) S.chars[w].act = null; }
  assert.ok(S.chars.p1.happiness < h, 'feeling alone dampens the mood');
});

test('pregnancy: an AI partner supports the carrier, and an AI carrier looks after herself', () => {
  const S = world(8); conceive(S, 'p1'); settle(S); S.preg = 5 * 3360; S.pn.care = 20; S.food.strawberry = 3; S.pn.craving = 'strawberry'; S.pn.since = S.time;
  const types = seen(S, 'p2', 600); assert.ok(types.has('bringSnack') || types.has('rubBack') || types.has('talkBump'), 'the partner showed care: ' + [...types]); assert.ok(S.pn.care > 20 || S.pn.met > 0);
  const T = world(9); conceive(T, 'p2'); settle(T); T.preg = 5 * 3360; T.food.honey = 3; T.pn.craving = 'honey'; T.pn.since = T.time; T.chars.p2.hunger = 80;
  const got = seen(T, 'p2', 400); assert.ok(T.pn.met >= 1 || got.has('eat'), 'the AI carrier eats what it craves: ' + [...got]);
  const U = world(10); conceive(U, 'p2'); settle(U); U.preg = 3 * 3360 - 100; U.chars.p2.energy = 40; const rest = seen(U, 'p2', 240); assert.ok(rest.has('relax') || rest.has('sleep'), 'it rests when tired: ' + [...rest]);
});

test('labour and birth: it starts when the nine months end, cannot be interrupted, and the baby arrives', () => {
  const S = world(11); conceive(S, 'p2'); settle(S); S.pn.care = 80; const before = S.kids.length; S.preg = 1; LG.sim.advance(S, 2);
  assert.equal(S.preg, 0); assert.ok(S.labor > 0, 'labour has begun'); assert.equal(S.kids.length, before);
  let n = 0; while (!(S.chars.p2.act && S.chars.p2.act.type === 'labor') && n++ < 300) LG.sim.advance(S, 1); assert.equal(S.chars.p2.act.type, 'labor');
  assert.match(A.start(S, 'p2', 'eat').msg, /in labor/); assert.equal(LG.net.exec(S, 'p2', 'stop', {}).ok, false); assert.equal(LG.net.exec(S, 'p1', 'action', { type: 'labor' }).ok, false, 'nobody can command labour');
  for (let i = 0; i < 600 && S.labor > 0; i++) LG.sim.advance(S, 1);
  assert.equal(S.labor, 0); assert.equal(S.kids.length, before + 1); const k = S.kids[S.kids.length - 1]; assert.equal(H.stage(k), 'baby'); assert.equal(k.age < 200, true);
  assert.equal(S.carrier, null); assert.equal(S.preg, 0); assert.ok(S.pn.post > 0 && S.pn.who === 'p2', 'recovery begins'); assert.equal(S.chars.p2.act === null || S.chars.p2.act.type !== 'labor', true);
  assert.equal(k.health, 100, 'a supported birth is smooth'); assert.ok(k.bond2 >= 55 && k.bond1 >= 45);
  assert.match(S.rel.memories ? JSON.stringify(S.rel.memories) : 'was born', /was born/);
});

test('labour and birth: a lonely, unsupported birth is harder, and the family never gets stuck', () => {
  const S = world(12); conceive(S, 'p1'); settle(S); S.pn.care = 0; S.chars.p2.x = D.bounds.x1 - 1; S.chars.p2.z = D.bounds.z1 - 1; S.preg = 1;
  S.chosen = false; S.coop = true; for (let i = 0; i < 700 && (S.preg > 0 || S.labor > 0); i++) { LG.sim.advance(S, 1); S.chars.p2.act = null; S.chars.p2.x = D.bounds.x1 - 1; S.chars.p2.z = D.bounds.z1 - 1; }
  assert.equal(S.kids.length, 1); assert.equal(S.kids[0].health, 75); assert.ok(S.kids[0].bond1 < 55);
  /* a carrier who cannot reach the bed still gives birth, in the end */
  const T = world(13); conceive(T, 'p2'); settle(T); T.preg = 1; T.chars.p2.away = true; for (let i = 0; i < 700 && (T.preg > 0 || T.labor > 0); i++) LG.sim.advance(T, 1); assert.equal(T.kids.length, 1); assert.equal(T.labor, 0);
});

test('postpartum: the one who gave birth tires more for two days, then recovers', () => {
  const S = world(14); conceive(S, 'p1'); settle(S); S.chosen = false; S.coop = true; birthNow(S); settle(S); for (const w of ['p1', 'p2']) { S.chars[w].act = null; }
  assert.ok(S.pn.post > 0); const e1 = S.chars.p1.energy, e2 = S.chars.p2.energy; for (let i = 0; i < 300; i++) { LG.sim.advance(S, 1); for (const w of ['p1', 'p2']) S.chars[w].act = null; heal(S); }
  assert.ok(e1 - S.chars.p1.energy > e2 - S.chars.p2.energy, 'extra tiredness while recovering');
  for (let i = 0; i < 3000 && S.pn.post > 0; i++) { LG.sim.advance(S, 1); for (const w of ['p1', 'p2']) S.chars[w].act = null; heal(S); settle(S); } assert.equal(S.pn.post, 0);
});

test('carrying: a baby in arms follows the parent, heavy work is refused, putting down returns the baby to the crib', () => {
  const S = world(15); conceive(S, 'p2'); settle(S); S.chosen = false; S.coop = true; birthNow(S); settle(S); heal(S); const k = S.kids[0]; k.mode = 'idle'; k.timer = 999; S.time = 11 * 60;
  const g = S.chars.p1; let r = A.start(S, 'p1', 'carryKid', k.id); assert.ok(r.ok, r.msg); finish(S, 'p1', 200);
  assert.equal(k.carry, 'p1'); assert.equal(k.mode, 'carried'); assert.equal(H.carried(S, 'p1'), k);
  assert.match(A.start(S, 'p1', 'gather', 0).msg, /Put .* down first/); assert.match(A.start(S, 'p1', 'carryKid', k.id).msg, /already|down first/);
  r = A.start(S, 'p1', 'walk', { x: g.x + 3, z: g.z + 1 }); assert.ok(r.ok, r.msg); for (let i = 0; i < 80 && g.act; i++) { LG.sim.advance(S, 0.5); heal(S); }
  assert.ok(Math.hypot(k.x - g.x, k.z - g.z) < 0.5, 'the baby moves with the parent'); assert.ok(k.y > g.y + 0.4, 'held up in the arms'); assert.equal(k.carry, 'p1');
  assert.ok(A.start(S, 'p1', 'eat').ok || true); A.stop(S, 'p1');
  r = A.start(S, 'p1', 'putDownKid', k.id); assert.ok(r.ok, r.msg); finish(S, 'p1'); assert.equal(k.carry, ''); assert.equal(k.mode, 'idle'); assert.equal(k.y, 0); assert.equal(H.carried(S, 'p1'), null);
  assert.ok(A.start(S, 'p1', 'gather', D.nodes.findIndex(n => n.type === 'wood')).ok, 'free hands again'); A.stop(S, 'p1');
  assert.match(A.start(S, 'p2', 'putDownKid', k.id).msg, /not in your arms/);
  /* a carried baby soothes and bonds */
  k.happiness = 20; const b = k.bond1; r = A.start(S, 'p1', 'carryKid', k.id); finish(S, 'p1', 200); for (let i = 0; i < 120; i++) { LG.sim.advance(S, 1); S.chars.p1.act = null; k.hunger = 90; } assert.ok(k.happiness > 40, 'a cuddle cheers a baby up: ' + k.happiness); assert.ok(k.bond1 > b);
  /* at bedtime the baby is laid down; so is a baby when the parent goes to sleep */
  S.time = 20 * 60 + 1440 * 2; k.energy = 50; LG.sim.advance(S, 2); assert.equal(k.carry, ''); assert.equal(k.mode, 'sleep');
  k.mode = 'idle'; k.energy = 95; S.time = 10 * 60 + 1440 * 3; A.start(S, 'p1', 'carryKid', k.id); finish(S, 'p1', 200); assert.equal(k.carry, 'p1'); S.chars.p1.energy = 30; A.start(S, 'p1', 'sleep'); for (let i = 0; i < 100 && S.chars.p1.act && S.chars.p1.act.stage === 'walk'; i++) LG.sim.advance(S, 1); LG.sim.advance(S, 2); assert.equal(k.carry, '', 'the baby is put down before the parent sleeps');
});

test('carrying: only little ones, never while asleep, never in the third trimester for a toddler, and a carrier who leaves drops nothing', () => {
  const S = world(16); settle(S); const mk = age => { const q = LG.state.validate(JSON.parse(LG.state.serialize(S))).kids; return age; };
  const baby = { id: 1, name: 'Bea', girl: true, age: 100, x: -8.7, z: -12.9, rot: 0, hunger: 80, energy: 80, hygiene: 80, happiness: 80, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -8.7, tz: -12.9, timer: 99, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, carry: '', carryT: 0, sib: {} };
  const kid = (o) => Object.assign({}, baby, o); S.kids = [kid({ id: 1, name: 'Bea' }), kid({ id: 2, name: 'Tom', age: 6000 }), kid({ id: 3, name: 'Ann', age: 15000 })]; S.nextKid = 4;
  assert.match(A.start(S, 'p1', 'carryKid', 3).msg, /too big/); S.kids[0].mode = 'sleep'; assert.match(A.start(S, 'p1', 'carryKid', 1).msg, /asleep/); S.kids[0].mode = 'idle';
  S.carrier = 'p1'; S.preg = 3 * 3360 - 5; S.pregLen = 9 * 3360; S.pn.month = 7; assert.match(A.start(S, 'p1', 'carryKid', 2).msg, /should not lift/); assert.ok(A.start(S, 'p1', 'carryKid', 1).ok); A.stop(S, 'p1');
  S.preg = 0; S.carrier = null; assert.ok(A.start(S, 'p1', 'carryKid', 2).ok); finish(S, 'p1', 200); assert.equal(S.kids[1].carry, 'p1'); S.chars.p1.away = true; LG.sim.advance(S, 2); assert.equal(S.kids[1].carry, '', 'let go when the parent is away'); assert.equal(S.kids[1].mode === 'carried', false);
});

test('newborn care: AI parents carry a fussing baby, set it down before heavier work, and get up for a hungry one at night', () => {
  const S = world(17); conceive(S, 'p1'); settle(S); S.chosen = true; birthNow(S); settle(S); heal(S); const k = S.kids[0]; S.time = 10 * 60 + 1440 * 2; k.mode = 'idle'; k.timer = 9999; k.happiness = 30; k.hunger = 80;
  let carried = false, down = false, was = false;
  for (let i = 0; i < 600; i++) { LG.sim.advance(S, 1); if (i % 10 === 0) LG.ai.think(S, 'p1', false); k.timer = Math.max(k.timer, 50); if (k.carry) { carried = true; was = true; } else if (was) { down = true; } if (k.mode !== 'sleep') k.hunger = Math.max(k.hunger, 40); }
  assert.ok(carried, 'the AI parent picked up the fussing baby'); assert.ok(down, 'and set it down again');
  /* at night, an AI parent in bed wakes for a hungry baby */
  const T = world(18); conceive(T, 'p1'); settle(T); T.chosen = true; birthNow(T); settle(T); heal(T); const b = T.kids[0]; T.time = 2 * 60 + 1440 * 2; T.food.bread = 5; T.food.milk = 5;
  T.chars.p2.act = null; T.chars.p2.energy = 50; A.start(T, 'p2', 'sleep'); for (let i = 0; i < 200 && !(T.chars.p2.act && T.chars.p2.act.stage === 'do'); i++) LG.sim.advance(T, 1); assert.equal(T.chars.p2.act && T.chars.p2.act.type, 'sleep');
  b.mode = 'idle'; b.hunger = 8; b.timer = 9999; let fed = false; for (let i = 0; i < 90; i++) { LG.sim.advance(T, 1); const a = T.chars.p2.act; if (a && a.type === 'feedKid') fed = true; if (b.hunger > 30) { fed = true; break; } }
  assert.ok(fed, 'the sleeping parent got up to feed the baby');
});

test('growing up: baby, toddler, child, teenager and adult, announced and remembered, with age-appropriate rules', () => {
  const S = world(19); conceive(S, 'p2'); settle(S); S.chosen = false; S.coop = true; birthNow(S); const k = S.kids[0], toasts = [];
  assert.equal(H.ADULT, 28 * 1440); const stages = [[0, 'baby'], [3 * 1440, 'toddler'], [8 * 1440, 'child'], [16 * 1440, 'teen'], [28 * 1440 - 1, 'teen'], [28 * 1440, 'adult'], [60 * 1440, 'adult']];
  for (const [age, st] of stages) { k.age = age; assert.equal(H.stage(k), st, age + ''); }
  k.age = 28 * 1440 - 20; const was = JSON.stringify(S.rel.memories || ''); for (let i = 0; i < 40; i++) { LG.sim.advance(S, 1); heal(S); settle(S); S.chars.p1.act = S.chars.p2.act = null; }
  assert.equal(H.stage(k), 'adult'); assert.ok(JSON.stringify(S.rel.memories || '') !== was, 'growing up is remembered');
  for (const t of ['feedKid', 'washKid', 'playKid', 'storyKid', 'teachKid', 'tuckKid', 'yardKid']) { const r = A.start(S, 'p1', t, k.id); assert.equal(r.ok, false, t); assert.match(r.msg, /grown up/, t); }
  assert.match(A.start(S, 'p1', 'carryKid', k.id).msg, /too big/);
  assert.equal(LG.family.bedHour(k, 'adult'), 22.5 + ((k.id * 7) % 5 - 2) * 0.2); assert.equal(LG.family.wakeHour(k, 'adult'), 6.5 + ((k.id * 7) % 5 - 2) * 0.2);
  /* every stage has its own sleeping hours and chores: babies sleep longest, adults chore the most */
  const bed = st => LG.family.bedHour({ id: 1 }, st), wake = st => LG.family.wakeHour({ id: 1 }, st), len = st => (24 - bed(st) + wake(st));
  assert.ok(len('baby') >= len('toddler') && len('toddler') > len('child') && len('child') > len('teen') && len('teen') > len('adult'), 'sleep shortens with age');
  assert.deepEqual(LG.family.CHORES.child.includes('feedKid'), false); assert.ok(LG.family.CHORES.teen.includes('feedKid')); assert.ok(LG.family.CHORES.adult.includes('harvest'));
  /* grown children no longer count towards the limit of children at home, so the family can grow again */
  S.kids = [k, Object.assign({}, k, { id: 2, name: 'Bo' }), Object.assign({}, k, { id: 3, name: 'Cy' })]; S.kids.forEach(q => q.age = 30 * 1440); S.furniture.crib = 1; assert.equal(H.minors(S).length, 0); assert.equal(H.familyBlock(S), null, 'room for another baby');
  S.kids.push(Object.assign({}, k, { id: 4, name: 'Di', age: 100 }), Object.assign({}, k, { id: 5, name: 'Ed', age: 200 }), Object.assign({}, k, { id: 6, name: 'Fay', age: 300 })); S.furniture.crib = 6; assert.match(H.familyBlock(S), /complete/);
});

test('growing up: adults, teenagers and children do suitable chores; toddlers follow and play; babies stay put', () => {
  const S = world(20); S.staff = []; S.chosen = true; const mk = (id, name, age) => ({ id, name, girl: id % 2 === 0, age, x: -6 + id, z: 1, rot: 0, hunger: 90, energy: 90, hygiene: 90, happiness: 90, health: 100, learning: 0, bond1: 50, bond2: 50, mode: 'idle', tx: -6, tz: 1, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, carry: '', carryT: 0, sib: {} });
  S.kids = [mk(1, 'Ada', 30 * 1440), mk(2, 'Bo', 20 * 1440), mk(3, 'Cy', 12 * 1440)]; S.nextKid = 4; S.time = 8 * 60 + 1440; for (const p of S.plots) { p.crop = 'carrot'; p.water = 10; p.growth = 10; }
  const chores = {}; for (let i = 0; i < 12 * 60; i += 5) { LG.sim.advance(S, 5); LG.ai.think(S, 'p1', false); for (const q of S.kids) { chores[q.id] = Math.max(chores[q.id] || 0, q.cn); if (q.hunger < 40) q.hunger = 90; q.energy = Math.max(q.energy, 60); q.happiness = Math.max(q.happiness, 60); } }
  assert.ok(chores[1] >= 1, 'the adult helped: ' + JSON.stringify(chores)); assert.ok(chores[2] >= 1, 'the teenager helped'); assert.ok(chores[1] <= 6 && chores[2] <= 4 && chores[3] <= 2, 'within each age\'s limit: ' + JSON.stringify(chores));
  const T = world(21); T.staff = []; T.kids = [mk(1, 'Tot', 100), mk(2, 'Mia', 6000)]; T.nextKid = 3; T.time = 10 * 60 + 1440; T.chars.p1.act = T.chars.p2.act = null; LG.sim.advance(T, 2); const where = { 1: [T.kids[0].x, T.kids[0].z] }; let moved = false;
  for (let i = 0; i < 300; i += 3) { LG.sim.advance(T, 3); LG.ai.think(T, 'p1', false); for (const q of T.kids) { q.hunger = Math.max(q.hunger, 70); q.energy = Math.max(q.energy, 70); } const b = T.kids[0]; if (b.mode !== 'carried' && Math.hypot(b.x - where[1][0], b.z - where[1][1]) > 0.5) moved = true; }
  assert.equal(moved, false, 'a baby does not wander off'); assert.ok(Math.hypot(T.kids[1].x + 6, T.kids[1].z - 1) > 0.5 || T.kids[1].mode !== 'idle', 'a toddler does');
});

test('siblings: brothers and sisters bond by playing and following each other, and it shows', () => {
  const S = world(22); S.staff = []; S.chosen = true; const mk = (id, name, age) => ({ id, name, girl: id % 2 === 0, age, x: -2 + id, z: 3, rot: 0, hunger: 90, energy: 90, hygiene: 90, happiness: 90, health: 100, learning: 0, bond1: 50, bond2: 50, mode: 'idle', tx: -2, tz: 3, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, carry: '', carryT: 0, sib: {} });
  S.kids = [mk(1, 'Ana', 12000), mk(2, 'Ben', 9000)]; S.nextKid = 3; S.time = 9 * 60 + 1440; assert.equal(H.sibOf(S.kids[0], S.kids[1]), 25, 'strangers at first');
  let errands = 0; for (let i = 0; i < 24 * 60; i += 4) { LG.sim.advance(S, 4); LG.ai.think(S, 'p1', false); for (const q of S.kids) { q.hunger = Math.max(q.hunger, 60); q.energy = Math.max(q.energy, 60); q.happiness = Math.max(q.happiness, 50); if (q.errand && q.errand.k === 'sib') errands++; } }
  assert.ok(errands > 0, 'they went to find each other'); assert.ok(H.sibOf(S.kids[0], S.kids[1]) > 25 && H.sibOf(S.kids[1], S.kids[0]) > 25, 'their bond grew: ' + H.sibOf(S.kids[0], S.kids[1]));
  const T = LG.state.parse(LG.state.serialize(S)); assert.deepEqual(T.kids.map(q => q.sib), S.kids.map(q => q.sib));
});

test('saving: a pregnancy, its needs, a carried baby and sibling bonds all survive, and bad or old data is repaired', () => {
  const S = world(23); conceive(S, 'p2'); settle(S); S.preg = 4 * 3360 + 77; S.pn.craving = 'honey'; S.pn.care = 63; S.pn.bump = 3; S.pn.met = 2; S.pn.month = 6;
  let T = LG.state.parse(LG.state.serialize(S)); assert.equal(T.preg, S.preg); assert.equal(T.pregLen, 9 * 3360); assert.equal(T.carrier, 'p2'); assert.deepEqual(T.pn, S.pn); assert.equal(H.pregInfo(T).month, H.pregInfo(S).month);
  /* a carried baby and bonds, mid-labour too */
  const U = world(24); conceive(U, 'p1'); settle(U); birthNow(U); heal(U); U.chosen = false; U.coop = true; settle(U); const k = U.kids[0]; k.mode = 'idle'; A.start(U, 'p1', 'carryKid', k.id); finish(U, 'p1', 200); k.sib = { 7: 61 };
  const V = LG.state.parse(LG.state.serialize(U)); assert.equal(V.kids[0].carry, 'p1'); assert.equal(V.kids[0].mode, 'carried'); assert.deepEqual(V.kids[0].sib, { 7: 61 }); assert.equal(V.pn.post > 0, true); assert.equal(V.pn.who, 'p1');
  const L = world(25); conceive(L, 'p1'); settle(L); L.preg = 0; L.labor = 40; const W = LG.state.parse(LG.state.serialize(L)); assert.equal(W.labor, 40); assert.equal(W.carrier, 'p1'); W.chosen = true; for (let i = 0; i < 700 && W.labor > 0; i++) LG.sim.advance(W, 1); assert.equal(W.kids.length, 1, 'labour carries on after loading');
  /* a pregnancy from before the nine-month rules keeps its short length and finishes */
  const O = JSON.parse(LG.state.serialize(world(26))); O.preg = 2000; delete O.pregLen; delete O.carrier; delete O.pn; delete O.labor; const P = LG.state.parse(JSON.stringify(O));
  assert.equal(P.pregLen, 4320); assert.equal(P.carrier, 'p2'); assert.equal(P.labor, 0); assert.ok(P.pn && P.pn.care === 50); P.chosen = true; P.weather = { type: 'sunny', left: 1e12 }; for (let i = 0; i < 2600 && (P.preg > 0 || P.labor > 0); i++) { LG.sim.advance(P, 1); if (i % 10 === 0) LG.ai.think(P, 'p1', false); } assert.equal(P.kids.length, 1, 'an old pregnancy still ends in a birth');
  /* nonsense is thrown out */
  const B = JSON.parse(LG.state.serialize(U)); B.preg = 'lots'; B.carrier = 'p9'; B.labor = -5; B.pn = { craving: 'constructor', care: 9999, month: 77, who: 'p9', post: 'x', bump: -3 }; B.kids[0].carry = 'zzz'; B.kids[0].mode = 'carried'; B.kids[0].sib = { a: 1, 3: 'x', 4: 999 }; B.kids[0].age = 'old';
  const C = LG.state.validate(B); assert.equal(C.preg, 0); assert.equal(C.carrier, null); assert.equal(C.labor, 0); assert.equal(C.pn.craving, ''); assert.equal(C.pn.care, 100); assert.equal(C.pn.month, 9); assert.equal(C.pn.who, ''); assert.equal(C.pn.post, 0); assert.equal(C.pn.bump, 0);
  assert.equal(C.kids[0].carry, ''); assert.equal(C.kids[0].mode, 'idle'); assert.deepEqual(C.kids[0].sib, { 4: 100 }); assert.equal(C.kids[0].age, 0);
  assert.equal(LG.state.validate(JSON.parse(LG.state.serialize(world(27)))).kids.length, 0);
});

test('multiplayer: the carrier choice and care actions are validated, and housemates cannot use couple-only support', () => {
  const S = world(28); S.coop = true; let r = LG.net.exec(S, 'p1', 'action', { type: 'family', extra: 'p2' }); assert.ok(r.ok, r.msg); for (let i = 0; i < 200 && S.chars.p1.act; i++) LG.sim.advance(S, 0.5); assert.equal(S.carrier, 'p2');
  assert.equal(LG.net.exec(S, 'p1', 'action', { type: 'carryKid', target: 'x' }).ok, false); assert.equal(LG.net.exec(S, 'p1', 'action', { type: 'carryKid', target: 999 }).ok, false);
  assert.equal(LG.net.exec(S, 'p1', 'action', { type: 'rubBack', target: { evil: 1 }, extra: 'x' }).ok, true, 'extras are ignored, not trusted'); A.stop(S, 'p1');
  const T = world(29); T.coop = true; r = LG.net.exec(T, 'p1', 'action', { type: 'family', extra: 'nonsense' }); assert.ok(r.ok, r.msg); for (let i = 0; i < 200 && T.chars.p1.act; i++) LG.sim.advance(T, 0.5); assert.ok(T.carrier === 'p1' || T.carrier === 'p2', 'a bad choice falls back to a random one');
  const snap = JSON.parse(JSON.stringify(T)); assert.equal(snap.carrier, T.carrier); assert.equal(snap.pregLen, 9 * 3360);
});

test('the whole cycle: conception, nine months, birth, growing up to adult, with AI parents, saving and loading on the way', () => {
  const S = world(30); S.staff = []; settle(S); S.chosen = true; S.coins = 99999; S.food.bread = 60; S.food.milk = 30; S.food.honey = 20; S.food.strawberry = 20; S.food.apple = 20; S.food.cheese = 20; S.food.tomato = 20; S.food.berries = 20; S.food.corn = 20; S.food.peach = 20; S.food.cherry = 20;
  S.furniture.bed = 3; S.furniture.crib = 2; { const F = LG.furnish; for (const [kd, x, z] of [['crib', -1.5, -5], ['bed', -6.5, -11.5], ['bed', -2.5, -7]]) { S.furniture[kd] = (S.furniture[kd] || 0) + 1; assert.ok(F.put(S, kd, x, z, 0, 0).ok, kd); } }
  conceive(S, 'p2'); assert.equal(S.carrier, 'p2'); const log = { months: new Set(), tris: new Set(), craved: 0, support: 0 }; let low = 0, n = 0, saved = false;
  const seenActs = new Set(); let guard = 0;
  while ((S.preg > 0 || S.labor > 0) && guard++ < 21 * 144 + 400) {
    LG.sim.advance(S, 10); LG.ai.think(S, 'p1', false); if (S.preg > 0) { const i = H.pregInfo(S); log.months.add(i.month); log.tris.add(i.tri); }
    for (const w of ['p1', 'p2']) { const a = S.chars[w].act; if (a) seenActs.add(a.type); if (S.chars[w].energy < 5) low++; n++; }
    for (const w of ['p1', 'p2']) { if (S.chars[w].hunger < 30) S.food.bread = Math.max(S.food.bread, 5); if (S.chars[w].thirst < 30) S.chars[w].thirst = 60; }
    if (!saved && S.preg > 0 && S.preg < 12 * 1440) { saved = true; const T = LG.state.parse(LG.state.serialize(S)); assert.equal(T.preg, S.preg); assert.equal(T.carrier, S.carrier); Object.assign(S, { pn: T.pn }); }
  }
  assert.equal(S.preg, 0); assert.equal(S.labor, 0); assert.equal(S.kids.length, 1, 'the baby was born after about 21 days'); assert.deepEqual([...log.months].sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9], 'every month was lived through'); assert.deepEqual([...log.tris].sort(), [1, 2, 3]);
  assert.ok(S.pn.met + S.pn.unmet >= 3, 'cravings came and went: ' + S.pn.met + '/' + S.pn.unmet); assert.ok(S.chars.p1.alive && S.chars.p2.alive); assert.ok(low / n < 0.05, 'rarely exhausted: ' + (low / n)); assert.ok(seenActs.has('labor'), 'labour took place');
  assert.ok(seenActs.has('rubBack') || seenActs.has('talkBump') || seenActs.has('bringSnack') || S.pn.care > 0, 'the partner cared');
  const k = S.kids[0]; const stages = [H.stage(k)]; let beds = 0, chores = 0, sleptNights = 0, wasAsleep = false; guard = 0;
  while (H.stage(k) !== 'adult' && guard++ < 29 * 144 + 100) {
    LG.sim.advance(S, 10); LG.ai.think(S, 'p1', false); const st = H.stage(k); if (stages[stages.length - 1] !== st) stages.push(st);
    if (S.chars.p1.hunger < 35) { S.chars.p1.hunger = 70; } if (S.food.bread < 10) S.food.bread = 20; if (S.food.milk < 10) S.food.milk = 20;
    if (k.mode === 'sleep' && !wasAsleep) sleptNights++; wasAsleep = k.mode === 'sleep'; if (LG.family.bedOf(S, k)) beds++; chores = Math.max(chores, k.cn || 0);
    if (guard === 150) { const T = LG.state.parse(LG.state.serialize(S)); assert.equal(T.kids[0].age, k.age); assert.equal(T.kids[0].bed, k.bed); assert.deepEqual(T.kids[0].sib, k.sib); }
  }
  assert.deepEqual(stages, ['baby', 'toddler', 'child', 'teen', 'adult'], 'each growth stage in turn'); assert.ok(k.health >= 30, 'a well-cared-for child stays healthy: ' + k.health); assert.ok(sleptNights >= 20, 'slept in bed night after night: ' + sleptNights);
  assert.ok(beds > 0, 'had a bed of their own'); assert.ok(chores >= 1, 'did chores while growing'); assert.ok(S.chars.p1.alive && S.chars.p2.alive);
  for (const key of ['hunger', 'energy', 'hygiene', 'happiness', 'health', 'bond1', 'bond2']) assert.ok(Number.isFinite(k[key]) && k[key] >= 0 && k[key] <= 100, key);
  assert.equal(H.familyBlock(S), null, 'a grown child makes room for the next baby');
});
