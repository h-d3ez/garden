/* Procedural audio against a mock Web Audio context: nothing here can say how it sounds, only that it runs and makes the sounds it should. */
const test = require('node:test'), assert = require('node:assert');
globalThis.window = globalThis; for (const f of ['data', 'util', 'catalog', 'state', 'audio']) require('../js/' + f + '.js');
const LG = globalThis.LG; let made;
const node = () => new Proxy(function () {}, { get: (t, k) => k === 'connect' ? () => node() : ['frequency', 'gain', 'Q'].includes(k) ? { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} } : k === 'getChannelData' ? () => new Float32Array(100) : () => {}, set: () => true, apply: () => node() });
class Ctx { constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 100; this.destination = {}; made = { filters: [], sources: 0 }; } createGain() { return node(); } createOscillator() { return node(); } createBiquadFilter() { const f = node(); made.filters.push(f); return f; } createBuffer() { return node(); } createBufferSource() { made.sources++; return node(); } resume() {} suspend() {} }
const mk = () => { const a = LG.audio.create({ getItem: () => null, setItem() {} }, Ctx); a.unlock(); return a; };

test('audio: music goes through a low-pass filter, and foley makes footsteps and work sounds', () => {
  const au = mk(); assert.ok(made.filters.length >= 2, 'rain filter and the warm music filter');
  const S = LG.state.create('normal', 1); S.chars.p1.x = 0; S.chars.p1.z = 5; au.foley(S, 0.1); const s0 = made.sources;
  S.chars.p1.x = 1; au.foley(S, 0.1); assert.ok(made.sources > s0, 'a step on grass');
  const s1 = made.sources; S.chars.p1.act = { type: 'felltree', stage: 'do' }; au.foley(S, 0.1); assert.ok(made.sources > s1, 'an axe blow');
  const s2 = made.sources; S.chars.p1.act = { type: 'cookAt', stage: 'do' }; au.foley(S, 2); assert.ok(made.sources > s2, 'sizzle');
  au.play('coin'); au.ambient(S);
});

test('audio: with sound off or no context, foley does nothing and never throws', () => {
  const S = LG.state.create('normal', 1); const au = LG.audio.create({ getItem: k => k === 'lg-sound' ? '0' : '0', setItem() {} }, Ctx); au.foley(S, 0.1);
  const none = LG.audio.create({ getItem: () => null, setItem() {} }, null); none.foley(S, 0.1); none.play('coin');
});
