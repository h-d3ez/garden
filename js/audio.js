/* Sound made in the browser with Web Audio: no files to download. Reads state; never changes it. */
(function (LG) {
  'use strict';
  const KEY = 'lg-sound';
  const TUNES = { good: [[523, 0], [659, 0.08], [784, 0.16]], coin: [[988, 0], [1319, 0.07]], talk: [[440, 0], [554, 0.09]], sad: [[330, 0], [262, 0.22], [196, 0.44]], pop: [[600, 0]] };
  function create(storage, Ctx = globalThis.AudioContext || globalThis.webkitAudioContext) {
    let ctx = null, master, rain, on = true, nextChirp = 0;
    try { on = storage.getItem(KEY) !== '0'; } catch (e) { /* default on */ }
    function tone(freq, at, len, vol, type = 'sine', to) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.02);
    }
    /* browsers only allow sound after a tap or key press */
    function unlock() {
      if (!Ctx || !on) return;
      try {
        if (!ctx) {
          ctx = new Ctx(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
          const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(); src.buffer = buf; src.loop = true; low.type = 'lowpass'; low.frequency.value = 1400;
          rain = ctx.createGain(); rain.gain.value = 0; src.connect(low); low.connect(rain); rain.connect(master); src.start();
        }
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { ctx = null; }
    }
    function play(name) { if (!on || !ctx || ctx.state !== 'running') return; (TUNES[name] || TUNES.pop).forEach(([f, at]) => tone(f, at, 0.18, 0.12, 'triangle')); }
    /* rain, birds by day, crickets by night */
    function ambient(S) {
      if (!on || !ctx || ctx.state !== 'running') return;
      const type = S.weather.type, wet = type === 'storm' ? 0.16 : type === 'rain' ? 0.09 : type === 'windy' ? 0.025 : 0;
      rain.gain.setTargetAtTime(wet, ctx.currentTime, 0.8);
      if (ctx.currentTime < nextChirp) return;
      const h = LG.clock(S).hour, season = LG.clock(S).season, night = h >= 20 || h < 5;
      nextChirp = ctx.currentTime + (night ? 1.4 : 3) + Math.random() * (night ? 1.5 : 5);
      if (wet > 0.05 || season === 3) return;
      if (night) { for (let i = 0; i < 4; i++) tone(4200, i * 0.07, 0.04, 0.012); }
      else { const f = 2000 + Math.random() * 1400; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) tone(f, i * 0.13, 0.1, 0.025, 'sine', f * (1.2 + Math.random() * 0.4)); }
    }
    function set(v) { on = !!v; try { storage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* this visit only */ } if (on) unlock(); else if (ctx) ctx.suspend(); }
    function pause(hidden) { if (!ctx) return; if (hidden) ctx.suspend(); else if (on) ctx.resume(); }
    return { unlock, play, ambient, set, pause, enabled: () => on, available: () => !!Ctx };
  }
  LG.audio = { create };
})(globalThis.LG = globalThis.LG || {});
