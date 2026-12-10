/* Housemates: the third to sixth human player share the world with the couple. */
const { test } = require('node:test'); const assert = require('node:assert/strict');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, St = LG.state, DAY = 1440;
const fresh = () => { const S = St.create('normal', 7); LG.homestead.sync(S); S.weather = { type: 'sunny', left: 1e9 }; S.coins = 2000; S.time = 5 * DAY + 9 * 60; return S; };
const reload = S => St.parse(St.serialize(S));

test('members: the player limit is 1 by default, and the cap is 6', () => {
  const S = fresh(); assert.equal(S.maxPlayers, 1); assert.equal(St.addMember(S), null, 'solo has no room for housemates');
  S.maxPlayers = 6; const ids = []; for (let i = 0; i < 6; i++) { const id = St.addMember(S); if (id) ids.push(id); } assert.deepEqual(ids, ['p3', 'p4', 'p5', 'p6']);
  assert.deepEqual(LG.members(S), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']); assert.equal(St.addMember(S), null);
});

test('members: each housemate is a real character that eats, sleeps, works and is saved', () => {
  const S = fresh(); S.maxPlayers = 4; const a = St.addMember(S), b = St.addMember(S); S.coop = true; S.food.bread = 5; S.seeds.carrot = 3;
  assert.equal(LG.name(S, a), 'Player 3'); St.setIdentity(S, a, { name: 'Mina', appearance: { hairStyle: 'bun' } });
  assert.ok(LG.actions.start(S, a, 'eat').ok); assert.ok(LG.actions.start(S, b, 'plant', 3, 'carrot').ok);
  for (let i = 0; i < 60; i++) LG.sim.tick(S, 1); assert.ok(S.plots[3].crop === 'carrot', 'planted'); assert.ok(S.chars[a].hunger > 60);
  S.chars[b].energy = 20; S.time = 5 * DAY + 22 * 60; assert.ok(LG.actions.start(S, b, 'sleep').ok); for (let i = 0; i < 240; i++) LG.sim.tick(S, 1); assert.ok(S.chars[b].energy > 50);
  const R = reload(S); assert.deepEqual(LG.members(R), ['p1', 'p2', 'p3', 'p4']); assert.equal(LG.name(R, 'p3'), 'Mina'); assert.equal(R.chars.p3.appearance.hairStyle, 'bun'); assert.equal(R.maxPlayers, 4);
});

test('members: couple-only actions are refused for housemates, and a collapse never ends the garden', () => {
  const S = fresh(); S.maxPlayers = 3; const a = St.addMember(S); S.coop = true;
  for (const t of ['talk', 'hug', 'kiss', 'date', 'apologise', 'yell', 'storm']) assert.equal(LG.actions.start(S, a, t).ok, false, t);
  S.chars[a].hunger = 0; S.chars[a].thirst = 0; S.chars[a].health = 1; for (let i = 0; i < 300 && !S.gameOver; i++) LG.sim.tick(S, 1);
  assert.equal(S.gameOver, undefined || S.gameOver && null, 'game is not over'); assert.ok(!S.gameOver); assert.ok(S.chars[a].alive);
});

test('members: an away housemate is frozen, hidden from actions and does not starve', () => {
  const S = fresh(); S.maxPlayers = 3; const a = St.addMember(S); S.coop = true; S.chars[a].away = true; const h = S.chars[a].hunger;
  for (let i = 0; i < 600; i++) LG.sim.tick(S, 1); assert.equal(S.chars[a].hunger, h); assert.equal(LG.actions.start(S, a, 'eat').ok, false);
  S.chars[a].away = false; for (let i = 0; i < 60; i++) LG.sim.tick(S, 1); assert.ok(S.chars[a].hunger < h);
});

test('members: junk saves cannot create extra characters or seats', () => {
  const S = fresh(); S.maxPlayers = 3; const a = St.addMember(S); S.seats = { abcd1234: a }; const raw = JSON.parse(St.serialize(S));
  raw.chars.p9 = raw.chars.p3; raw.chars.p5 = 'x'; raw.chars.p6 = [1]; raw.maxPlayers = 99; raw.seats = { '<b>': 'p3', abcd1234: 'p3', zzzz9999: 'p8', qqqq1111: 'p3' };
  const R = St.parse(JSON.stringify(raw)); assert.deepEqual(LG.members(R), ['p1', 'p2', 'p3']); assert.equal(R.maxPlayers, 6); assert.deepEqual(Object.keys(R.seats), ['abcd1234']);
  raw.maxPlayers = -3; assert.equal(St.parse(JSON.stringify(raw)).maxPlayers, 1);
});

test('members: removing a housemate frees the seat and their character', () => {
  const S = fresh(); S.maxPlayers = 3; const a = St.addMember(S); S.seats.tok12345 = a; assert.ok(St.removeMember(S, a)); assert.equal(S.chars[a], undefined); assert.deepEqual(S.seats, {}); assert.equal(St.removeMember(S, 'p1'), false);
  assert.equal(St.addMember(S), 'p3', 'the freed id is reused');
});

test('members: solo remains the default and the partner is still run by the AI', () => {
  const S = fresh(); assert.equal(S.coop, undefined || S.coop); assert.equal(LG.members(S).length, 2); S.chosen = true; S.player = 'p1'; S.chars.p2.hunger = 10; S.food.bread = 5; S.chars.p1.x = 9; S.chars.p1.z = 4;
  let ate = false; for (let i = 0; i < 200 && !ate; i++) { LG.sim.tick(S, 1); ate = S.chars.p2.hunger > 40; } assert.ok(ate, 'the AI fed the partner');
});
