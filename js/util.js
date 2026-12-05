(function (LG) {
  'use strict';
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  /* Seeded RNG kept in the save, so simulations are reproducible in tests. */
  function rand(S) {
    S.seed = (S.seed + 0x6D2B79F5) >>> 0;
    let t = S.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const clock = S => {
    const day = Math.floor(S.time / 1440) + 1, m = Math.floor(S.time % 1440), h = Math.floor(m / 60);
    const part = h >= 5 && h < 12 ? 'Morning' : h >= 12 && h < 17 ? 'Afternoon' : h >= 17 && h < 21 ? 'Evening' : 'Night';
    return { day, hour: h, min: m % 60, part, text: String(h).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'),
      season: Math.floor((day - 1) / LG.data.DAYS_PER_SEASON) % 4 };
  };
  const listeners = [];
  /* `to` limits a message to the player controlling that character */
  const emit = (S, type, text, to) => { if (!S.quiet) listeners.forEach(f => f(type, text, S, to)); };
  Object.assign(LG, { clamp, dist, rand, clock, emit, on: f => listeners.push(f) });
})(globalThis.LG = globalThis.LG || {});
