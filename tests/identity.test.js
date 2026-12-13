/* Who the two adults are: generic slots, names, pronouns, looks, voices, and the garden's own name. */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'util', 'catalog', 'state', 'nav', 'economy', 'relationship', 'actions', 'homestead', 'estate', 'furnish', 'kitchen', 'chores', 'family', 'staff', 'ai', 'sim', 'voice', 'transport', 'net']) require('../js/' + f + '.js');
const LG = globalThis.LG, D = LG.data, St = LG.state;
const fresh = () => St.create('normal', 7);
const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('a new garden names nobody', () => {
  const S = fresh();
  assert.deepEqual(Object.keys(S.chars), ['p1', 'p2']); assert.equal(S.player, 'p1'); assert.equal(S.garden, ''); assert.equal(LG.title(S), 'Our Garden');
  for (const id of ['p1', 'p2']) {
    const p = S.chars[id];
    assert.equal(p.id, id); assert.equal(p.name, ''); assert.equal(p.pronouns, 'they'); assert.deepEqual(p.voice, { pitch: 1, rate: 1, enabled: true });
    assert.deepEqual(Object.keys(p.appearance).sort(), ['hairColor', 'hairStyle', 'outfitColor', 'skinTone']);
    assert.deepEqual(S.wear[id], { top: null, hat: null, shoes: null });
  }
  assert.equal(LG.name(S, 'p1'), 'Player 1'); assert.equal(LG.name(S, 'p2'), 'Player 2');
  assert.ok(D.identity.names.length >= 50 && new Set(D.identity.names).size === D.identity.names.length);
});
test('identity changes are cleaned, saved and loaded', () => {
  const S = fresh();
  assert.ok(St.setIdentity(S, 'p1', { name: '  <b>Robin:\u0000  “R”  ', pronouns: 'she', appearance: { hairStyle: 'bun', skinTone: '#8D5524', hairColor: 'red;', outfitColor: '#67c18c' }, voice: { pitch: 99, enabled: false } }).ok);
  const p = S.chars.p1;
  assert.equal(p.name, 'bRobin R'); assert.equal(p.pronouns, 'she'); assert.equal(p.appearance.hairStyle, 'bun'); assert.equal(p.appearance.skinTone, '#8d5524');
  assert.equal(p.appearance.hairColor, D.identity.looks.p1.hairColor, 'a bad colour falls back'); assert.equal(p.voice.pitch, 1.9); assert.equal(p.voice.enabled, false); assert.equal(p.voice.rate, 1);
  St.setIdentity(S, 'p2', { pronouns: 'xx', appearance: { hairStyle: '__proto__' }, name: 'x'.repeat(80) });
  assert.equal(S.chars.p2.pronouns, 'they'); assert.equal(S.chars.p2.appearance.hairStyle, 'long'); assert.equal(S.chars.p2.name.length, 16);
  assert.equal(St.setIdentity(S, 'constructor', {}).ok, false); assert.equal(St.setIdentity(S, 'p1', null).ok, false);
  St.setGarden(S, '   Sunny   Acre   with a very long name indeed '); assert.equal(S.garden, 'Sunny Acre with a very l');
  const store = mem(); assert.ok(St.save(S, store)); const T = St.load(store).state;
  assert.deepEqual(T.chars.p1.appearance, p.appearance); assert.equal(T.chars.p1.name, p.name); assert.equal(T.chars.p1.voice.enabled, false); assert.equal(T.garden, S.garden);
});
test('two people cannot end up with one name', () => {
  const S = fresh(); St.setIdentity(S, 'p1', { name: 'Sam' }); St.setIdentity(S, 'p2', { name: 'sam' });
  assert.notEqual(LG.name(S, 'p1').toLowerCase(), LG.name(S, 'p2').toLowerCase());
});
test('names and pronouns fill into lines', () => {
  const S = fresh(); St.setIdentity(S, 'p1', { name: 'Rin', pronouns: 'he' }); St.setIdentity(S, 'p2', { name: 'Noor', pronouns: 'she' });
  assert.equal(LG.fill(S, '{actor} waves at {partner}. {Subj} {be} glad; {poss} day is better for {obj}.', 'p1'), 'Rin waves at Noor. She is glad; her day is better for her.');
  assert.equal(LG.subj(S, 'p1'), 'he'); assert.equal(LG.obj(S, 'p1'), 'him'); assert.equal(LG.poss(S, 'p1'), 'his');
  St.setIdentity(S, 'p2', { pronouns: 'they' }); assert.equal(LG.fill(S, '{subj} {be} here', 'p1'), 'they are here');
  for (let i = 0; i < 60; i++) { S.time += 400; assert.ok(!/[{}]/.test(LG.rel.line(S, i % 2 ? 'p1' : 'p2'))); }
});
test('messages use the chosen names', () => {
  const S = fresh(); St.setIdentity(S, 'p1', { name: 'Rin' }); St.setIdentity(S, 'p2', { name: 'Noor' }); let heard = [];
  LG.on((type, text, s) => { if (s === S) heard.push(text); });
  LG.rel.startArgument(S, 'The garden dried out'); assert.ok(heard.some(t => t.startsWith('Noor: “Rin, we need to talk.')), heard.join('|'));
  S.chars.p2.hunger = 99; assert.equal(LG.actions.start(S, 'p2', 'eat').msg, 'Noor is full');
});
test('voices follow each character', () => {
  const S = fresh(), spoken = [], murmur = [];
  St.setIdentity(S, 'p1', { name: 'Rin', voice: { pitch: 0.7, rate: 1.2 } }); St.setIdentity(S, 'p2', { name: 'Noor', voice: { enabled: false } });
  assert.deepEqual(LG.voice.parse('Rin: “Hi 🤗”', S), { who: 'p1', text: 'Hi' }); assert.equal(LG.voice.parse('Somebody: hi', S), null); assert.equal(LG.voice.parse('Rin waved', S), null);
  class U { constructor(t) { this.text = t; } }
  const V = LG.voice.create(mem(), { babble: (b, n) => murmur.push(b) }, { getVoices: () => [{ name: 'Any', lang: 'en' }], speak: u => spoken.push(u) }, U);
  assert.ok(V.line('Rin: hello', S)); assert.equal(spoken[0].pitch, 0.7); assert.equal(spoken[0].rate, 1.2);
  assert.equal(V.line('Noor: hello', S), false); assert.equal(spoken.length, 1);
  assert.ok(LG.voice.create(mem(), { babble: b => murmur.push(b) }, null, null).line('Rin: hello', S)); assert.equal(murmur[0], 180 * 0.7);
});
test('in a shared garden each player edits only themselves; the host may edit either', () => {
  const S = fresh(); S.coop = true; S.player = 'p1'; const ex = (who, name, args) => LG.net.exec(S, who, name, args);
  assert.equal(ex('p2', 'identity', { who: 'p1', data: { name: 'Nope' } }).ok, false); assert.equal(S.chars.p1.name, '');
  assert.ok(ex('p2', 'identity', { who: 'p2', data: { name: 'Mina' } }).ok); assert.equal(S.chars.p2.name, 'Mina');
  assert.ok(ex('p1', 'identity', { who: 'p2', data: { pronouns: 'he' } }).ok);
  assert.equal(ex('p2', 'garden', { name: 'Mine' }).ok, false); assert.ok(ex('p1', 'garden', { name: 'Ours' }).ok); assert.equal(S.garden, 'Ours');
  assert.equal(ex('p1', 'identity', { who: '__proto__', data: {} }).ok, false);
});
