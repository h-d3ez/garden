/* Animal husbandry and the food system: butchering, meat, recipes, cooking, eating, care and saving. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, A = LG.actions, E = LG.economy, K = LG.kitchen;
const world = (seed = 5, diff = 'normal') => { const S = LG.state.create(diff, seed); S.chosen = true; S.weather = { type: 'sunny', left: 1e12 }; S.time = 9 * 60; S.coins = 2000; return S; };
const finish = (S, w = 'p1', max = 3000) => { let n = 0; while (S.chars[w].act && n++ < max) LG.sim.advance(S, 0.5); };
const birds = (S, type, n, grown = true) => { const out = []; for (let i = 0; i < n; i++) { const p = LG.state.newPet(S, type); if (grown) p.age = D.petGrow.adult; S.pets.push(p); out.push(p); } return out; };
const butcher = (S, id, extra = 'confirm', w = 'p1') => { const r = A.start(S, w, 'slaughter', id, extra); if (r.ok) finish(S, w); return r; };

test('butchering: a grown chicken is removed and gives raw chicken meat in the basket', () => {
  const S = world(); const [hen, other] = birds(S, 'chicken', 2); hen.acc = 'bow'; other.happiness = 80; const bows = S.supplies.bow || 0;
  assert.equal(S.food.chickenmeat, 0); const r = butcher(S, hen.id); assert.ok(r.ok, r.msg);
  assert.equal(S.pets.length, 1, 'the bird is gone from the farm'); assert.ok(!S.pets.some(p => p.id === hen.id)); assert.equal(S.food.chickenmeat, 2, 'two portions of meat'); assert.equal(S.supplies.bow, bows + 1, 'its bow is returned');
  assert.ok(other.happiness < 80, 'the others are a little upset'); assert.equal(S.slaughtered, 1); assert.ok(S.chars.p1.hygiene < 100);
  assert.equal(E.total(S, 'food') >= 2, true);
});

test('butchering: only deliberately, only grown poultry, only with room for the meat', () => {
  const S = world(); const [hen] = birds(S, 'chicken', 1), [chick] = birds(S, 'chicken', 1, false), [dog] = birds(S, 'dog', 1), [cat] = birds(S, 'cat', 1);
  for (const [p, why] of [[chick, /too young/], [dog, /not livestock/], [cat, /not livestock/]]) { const r = A.start(S, 'p1', 'slaughter', p.id, 'confirm'); assert.equal(r.ok, false); assert.match(r.msg, why); }
  for (const extra of [undefined, '', 'yes', true, 'CONFIRM']) { const r = A.start(S, 'p1', 'slaughter', hen.id, extra); assert.equal(r.ok, false, String(extra)); assert.match(r.msg, /confirmed/); }
  assert.equal(A.start(S, 'p1', 'slaughter', 999, 'confirm').ok, false, 'no such animal'); assert.equal(S.pets.length, 4);
  S.food.bread = 0; for (const k of Object.keys(S.food)) S.food[k] = 0; const cap = E.room(S, 'food'); S.food.potato = cap - 1;
  assert.match(A.start(S, 'p1', 'slaughter', hen.id, 'confirm').msg, /room/); S.food.potato = 0;
  assert.equal(A.start(S, 'p1', 'slaughter', hen.id, 'confirm').ok, true); S.pets = S.pets.filter(p => p.id !== hen.id); finish(S);
  assert.equal(S.pets.some(p => p.id === hen.id), false, 'a bird that vanished mid-task is not butchered twice'); assert.equal(S.food.chickenmeat, 0);
});

test('butchering: ordinary interactions and autonomous care never kill a bird', () => {
  const S = world(6); S.staff = []; birds(S, 'chicken', 3); birds(S, 'duck', 1); const ids = S.pets.map(p => p.id); S.supplies.petfood = 40; S.coins = 5000;
  for (const type of ['playPet', 'washPet', 'collect', 'treatPet']) for (const id of ids) { const r = A.start(S, 'p1', type, id); if (r.ok) finish(S); }
  assert.ok(LG.staff.hire(S, 'animal').ok);
  for (let i = 0; i < 3 * 1440; i++) { LG.sim.advance(S, 1); LG.ai.think(S, 'p1', false); const a = S.chars.p2.act; assert.ok(!a || a.type !== 'slaughter', 'the AI never butchers'); const b = S.chars.p1.act; assert.ok(!b || b.type !== 'slaughter'); for (const w of S.staff) assert.ok(!w.task || w.task.type !== 'slaughter'); }
  assert.deepEqual(S.pets.map(p => p.id).sort(), ids.sort(), 'every animal is still there'); assert.equal(S.food.chickenmeat, 0);
});

test('meat: raw meat is not food - nobody can eat it raw, give it away or count it as a meal', () => {
  const S = world(); S.food.chickenmeat = 3; S.food.duckmeat = 1; for (const k of ['bread', 'meal']) S.food[k] = 0; S.chars.p1.hunger = 20;
  assert.match(A.start(S, 'p1', 'eat', 'chickenmeat').msg, /raw/); assert.match(A.start(S, 'p1', 'eat').msg, /nothing to eat/i, 'automatic choice skips raw meat');
  S.coop = true; assert.equal(A.start(S, 'p1', 'gift', 'chickenmeat').ok, false);
  assert.equal(E.take(S, 'food', 'chickenmeat'), true); assert.equal(S.food.chickenmeat, 2);
  assert.ok(LG.item('chickenmeat').sell > 0, 'it can be sold');
});

const MEAT = ['roastchicken', 'drumsticks', 'chickensoup', 'chickenpie', 'chickenfry', 'chickensand', 'roastduck', 'duckstew'];
test('recipes: eight meat dishes, each needs its real ingredients and cooks them away', () => {
  assert.ok(MEAT.every(id => D.dishes[id]), 'all defined'); assert.ok(MEAT.filter(id => D.dishes[id].need.chickenmeat).length >= 6);
  for (const id of MEAT) {
    const d = D.dishes[id], S = world(); for (const k of Object.keys(S.food)) S.food[k] = 0;
    assert.equal(K.canCook(S, id), false, id + ' cannot be cooked from nothing'); assert.match(A.start(S, 'p1', d.where === 'camp' ? 'campCook' : 'cookAt', id).msg, /Needs/);
    const keys = Object.keys(d.need); for (const k of keys) { const T = world(); for (const q of Object.keys(T.food)) T.food[q] = 0; for (const q of keys) T.food[q] = d.need[q]; T.food[k] = d.need[k] - 1; assert.equal(K.canCook(T, id), false, id + ' without enough ' + k); }
    for (const k of keys) S.food[k] = d.need[k] + 1; assert.equal(K.canCook(S, id), true); const type = d.where === 'camp' ? 'campCook' : 'cookAt'; const r = A.start(S, 'p1', type, id); assert.ok(r.ok, id + ': ' + r.msg); finish(S);
    assert.equal(S.food[id], 1, id + ' is in the basket'); for (const k of keys) assert.equal(S.food[k], 1, k + ' was used up by ' + id);
  }
});

test('recipes: the campfire-only dish refuses the stove and the rain; a dish beats the raw ingredient', () => {
  const S = world(); for (const k of Object.keys(S.food)) S.food[k] = 0; S.food.chickenmeat = 2;
  assert.match(A.start(S, 'p1', 'cookAt', 'drumsticks').msg, /campfire/); S.weather = { type: 'rain', left: 1e9 }; assert.match(A.start(S, 'p1', 'campCook', 'drumsticks').msg, /weather/);
  S.weather = { type: 'sunny', left: 1e9 }; assert.ok(A.start(S, 'p1', 'campCook', 'drumsticks').ok); finish(S); assert.equal(S.food.drumsticks, 1); assert.equal(S.food.chickenmeat, 1);
  for (const id of MEAT) assert.ok(D.dishes[id].food >= 56 && D.dishes[id].sell > 12, id);
});

test('eating: players and the AI eat the cooked dish, and it feeds them and gives energy', () => {
  const S = world(); for (const k of Object.keys(S.food)) S.food[k] = 0; S.food.roastchicken = 2; const p = S.chars.p1; p.hunger = 25; p.energy = 50;
  assert.ok(A.start(S, 'p1', 'eat', 'roastchicken').ok); finish(S); assert.ok(p.hunger > 90, 'fed ' + p.hunger.toFixed(0)); assert.ok(p.energy > 50, 'a hearty meal restores energy'); assert.equal(S.food.roastchicken, 1);
  const T = world(); for (const k of Object.keys(T.food)) T.food[k] = 0; T.food.chickensoup = 3; T.chars.p2.hunger = 15; let ate = false;
  for (let i = 0; i < 600 && !ate; i++) { LG.sim.advance(T, 1); LG.ai.think(T, 'p1', false); if (T.food.chickensoup < 3) ate = true; }
  assert.ok(ate, 'the AI eats the prepared food when hungry'); assert.ok(T.chars.p2.hunger > 40 || T.chars.p1.hunger > 40);
});

test('AI: with only meat and vegetables to hand, the AI cooks a meat dish and eats it', () => {
  const S = world(8); for (const k of Object.keys(S.food)) S.food[k] = 0; Object.assign(S.food, { chickenmeat: 4, herbs: 2, potato: 3, carrot: 2, onion: 2 }); S.chars.p2.hunger = 40; S.chars.p1.hunger = 40;
  let cooked = 0; const seen = new Set(); for (let i = 0; i < 1500; i++) { LG.sim.advance(S, 1); LG.ai.think(S, 'p1', false); for (const id of MEAT) if (S.food[id] > 0) seen.add(id); }
  assert.ok(seen.size >= 1, 'AI cooked: ' + [...seen]); assert.ok(S.food.chickenmeat < 4, 'it used the meat'); assert.ok(S.chars.p2.alive && S.chars.p1.alive);
});

test('workers: a hired cook makes meat dishes from the basket', () => {
  const S = world(9); for (const k of Object.keys(S.food)) S.food[k] = 0; Object.assign(S.food, { chickenmeat: 3, herbs: 2, potato: 3, carrot: 2, onion: 2 }); S.time = 8 * 60; assert.ok(LG.staff.hire(S, 'cook').ok);
  const seen = new Set(); for (let i = 0; i < 6 * 60; i++) { LG.sim.advance(S, 1); for (const id of MEAT) if (S.food[id] > 0) seen.add(id); }
  assert.ok(seen.size >= 1, 'the cook made ' + [...seen]); assert.ok(S.food.chickenmeat < 3);
});

test('care: neglect makes animals ill, medicine cures them, a clean well-fed animal recovers by itself', () => {
  const S = world(3); S.coop = true; S.staff = []; const [hen] = birds(S, 'chicken', 1); S.yard.clean = 0; S.yard.feed = 20; S.yard.water = 100; let sick = false;
  for (let i = 0; i < 40 * 60 && !sick; i++) { hen.hunger = 90; hen.thirst = 90; S.yard.feed = 20; S.yard.water = 100; LG.sim.advance(S, 1); sick = hen.sick; }
  assert.ok(sick, 'a filthy yard made the hen ill'); S.supplies.animalmed = 0; assert.match(A.start(S, 'p1', 'treatPet', hen.id).msg, /medicine/);
  S.supplies.animalmed = 2; const h0 = hen.health; assert.ok(A.start(S, 'p1', 'treatPet', hen.id).ok); finish(S); assert.equal(hen.sick, false); assert.equal(S.supplies.animalmed, 1, 'one dose used'); assert.ok(hen.health >= Math.min(100, h0 + 14));
  assert.match(A.start(S, 'p1', 'treatPet', hen.id).msg, /not sick/);
  hen.sick = true; S.yard.clean = 100; let well = false; for (let i = 0; i < 200 * 60 && !well; i++) { for (const w of ['p1', 'p2']) Object.assign(S.chars[w], { hunger: 90, thirst: 90, energy: 90, hygiene: 90 }); hen.hunger = 90; hen.thirst = 90; hen.clean = 90; S.yard.clean = 100; S.yard.feed = 20; S.yard.water = 100; LG.sim.advance(S, 1); well = !hen.sick; } assert.ok(well, 'recovered without help');
  hen.sick = true; hen.egg = 0; hen.hasEgg = false; for (let i = 0; i < 20; i++) { hen.sick = true; hen.egg = 899; hen.hunger = hen.thirst = 90; LG.sim.advance(S, 5); } assert.equal(hen.hasEgg, false, 'a sick hen does not lay');
});

test('care: an animal caretaker feeds, waters, cleans, treats and collects on their own', () => {
  const S = world(4); S.coop = true; S.coins = 9000; S.time = 7 * 60 + 30; S.supplies.petfood = 60; S.supplies.animalmed = 3; const hens = birds(S, 'chicken', 3), [dk] = birds(S, 'duck', 1);
  S.yard.feed = 0; S.yard.water = 10; S.yard.clean = 10; hens[0].sick = true; hens[1].hasEgg = true; hens[2].clean = 10; assert.ok(LG.staff.hire(S, 'animal').ok);
  const did = new Set(); for (let i = 0; i < 9 * 60; i++) { LG.sim.advance(S, 1); const w = S.staff[0]; if (w && w.task) did.add(w.task.type); hens[0].mode = hens[0].mode; }
  assert.ok(S.yard.feed >= 8 || S.supplies.petfood < 60, 'the feeder was filled'); assert.ok(S.yard.water > 50, 'water: ' + S.yard.water); assert.ok(S.yard.clean > 60, 'yard cleanliness ' + S.yard.clean.toFixed(0));
  assert.equal(hens[0].sick, false, 'the sick hen was treated'); assert.ok(S.supplies.animalmed < 3, 'medicine used'); assert.ok(S.food.egg >= 1, 'the egg was collected'); assert.ok(hens[2].clean > 40, 'the grubby hen was washed');
  assert.ok(['fillFeed', 'fillWater', 'cleanYard', 'treatPet', 'collect', 'washPet'].every(t => did.has(t)), 'tasks done: ' + [...did]);
  assert.equal(S.pets.length, 4, 'nobody was lost');
});

test('care: a well run farm keeps its animals healthy for ten days with a caretaker', () => {
  const S = world(2); S.coop = true; S.coins = 99999; S.supplies.petfood = 400; S.supplies.animalmed = 20; birds(S, 'chicken', 4); birds(S, 'duck', 2); S.time = 7 * 60; assert.ok(LG.staff.hire(S, 'animal').ok); let sickMax = 0;
  for (let i = 0; i < 10 * 1440; i++) { LG.sim.advance(S, 1); S.chars.p1.hunger = S.chars.p2.hunger = 90; S.chars.p1.thirst = S.chars.p2.thirst = 90; S.chars.p1.energy = S.chars.p2.energy = 90; if (i % 60 === 0) { S.supplies.petfood = Math.max(S.supplies.petfood, 100); sickMax = Math.max(sickMax, S.pets.filter(p => p.sick).length); } }
  assert.equal(S.pets.length, 6, 'nobody lost, ' + S.pets.length); assert.ok(S.pets.every(p => p.health > 70 && p.hunger > 20), 'all healthy: ' + S.pets.map(p => Math.round(p.health) + '/' + Math.round(p.hunger)).join(' ')); assert.ok(S.yard.clean > 30);
});

test('saving: meat, sick animals, the yard and a butchered farm survive a save and a load', () => {
  const S = world(); const [a, b, c] = birds(S, 'chicken', 3); b.sick = true; S.supplies.animalmed = 5; butcher(S, a.id); S.yard.clean = 42; S.food.roastchicken = 2; S.food.duckmeat = 1;
  const L = LG.state.parse(LG.state.serialize(S)); assert.equal(L.pets.length, 2); assert.ok(!L.pets.some(p => p.id === a.id)); assert.equal(L.pets.find(p => p.id === b.id).sick, true); assert.equal(L.pets.find(p => p.id === c.id).sick, false);
  assert.equal(L.food.chickenmeat, 2); assert.equal(L.food.duckmeat, 1); assert.equal(L.food.roastchicken, 2); assert.equal(Math.round(L.yard.clean), 42); assert.equal(L.supplies.animalmed, 5); assert.equal(L.slaughtered, 1);
  const raw = JSON.parse(LG.state.serialize(S)); delete raw.yard.clean; delete raw.supplies.animalmed; delete raw.food.chickenmeat; delete raw.food.duckmeat; for (const p of raw.pets) delete p.sick; delete raw.slaughtered;
  const old = LG.state.parse(JSON.stringify(raw)); assert.equal(old.yard.clean, 100); assert.equal(old.food.chickenmeat, 0); assert.equal(old.supplies.animalmed, 1, 'old saves get the starter dose'); assert.ok(old.pets.every(p => p.sick === false));
  assert.doesNotThrow(() => { for (let i = 0; i < 2000; i++) LG.sim.advance(old, 0.5); });
  const bad = JSON.parse(LG.state.serialize(S)); bad.food.chickenmeat = -4; bad.yard.clean = 'x'; bad.pets[0].sick = 'yes'; const fixed = LG.state.parse(JSON.stringify(bad)); assert.equal(fixed.food.chickenmeat, 0); assert.equal(fixed.yard.clean, 100); assert.equal(fixed.pets[0].sick, false);
});
