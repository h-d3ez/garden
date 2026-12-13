/* Sound made in the browser with Web Audio: no files to download. Reads state; never changes it. */
(function (LG) {
  'use strict';
  const KEY = 'lg-sound';
  const TUNES = { good: [[523, 0], [659, 0.08], [784, 0.16]], coin: [[988, 0], [1319, 0.07]], talk: [[440, 0], [554, 0.09]], sad: [[330, 0], [262, 0.22], [196, 0.44]], pop: [[600, 0]] };
  function create(storage, Ctx = globalThis.AudioContext || globalThis.webkitAudioContext) {
    let ctx = null, master, rain, warm, noise, on = true, nextChirp = 0;
    let music = true, tune = null, nextBar = 0, bar = 0;
    try { on = storage.getItem(KEY) !== '0'; music = storage.getItem(KEY + '-music') !== '0'; } catch (e) { /* default on */ }
    const wanted = () => on || music;
    /* gentle generated music: a slow chord loop with a wandering melody, brighter by day and slower at night */
    const CHORDS = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
    const hz = n => 261.63 * Math.pow(2, n / 12);
    function soft(freq, at, len, vol, type) { const o = ctx.createOscillator(), g = ctx.createGain(), t = Math.max(ctx.currentTime, at); o.type = type; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.5, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(tune); o.start(t); o.stop(t + len + 0.05); }
    function play_music(S) {
      if (!music || !ctx || ctx.state !== 'running') return;
      if (ctx.currentTime < nextBar - 0.8) return;
      const h = LG.clock(S).hour, night = h >= 20 || h < 6, winter = LG.clock(S).season === 3, len = night ? 5.2 : 3.8, at = Math.max(ctx.currentTime + 0.05, nextBar);
      const chord = CHORDS[bar % 4], shift = winter ? -3 : night ? -5 : 0;
      chord.forEach(n => soft(hz(n + shift - 12), at, len * 1.15, 0.045, 'sine'));
      const notes = night ? 3 : 5;
      for (let i = 0; i < notes; i++) if (Math.random() < 0.75) soft(hz(PENTA[(bar * 3 + i * 2 + Math.floor(Math.random() * 3)) % PENTA.length] + shift), at + i * len / notes, 1.1, 0.035, 'triangle');
      nextBar = at + len; bar++;
    }
    function tone(freq, at, len, vol, type = 'sine', to) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.02);
    }
    /* browsers only allow sound after a tap or key press */
    function unlock() {
      if (!Ctx || !wanted()) return;
      try {
        if (!ctx) {
          ctx = new Ctx(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); tune = ctx.createGain(); tune.gain.value = 0.7;
          /* the music passes through a warm low-pass filter, so it stays soft and never sharp */
          warm = ctx.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 1500; warm.Q.value = 0.6; tune.connect(warm); warm.connect(ctx.destination);
          noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); { const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; }
          const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(); src.buffer = buf; src.loop = true; low.type = 'lowpass'; low.frequency.value = 1400;
          rain = ctx.createGain(); rain.gain.value = 0; src.connect(low); low.connect(rain); rain.connect(master); src.start();
        }
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { ctx = null; }
    }
    /* procedural foley: short bursts of filtered noise and thumps, no sound files */
    function burst(len, type, freq, vol, q = 1, delay = 0) {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + delay;
      src.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * 0.8); src.stop(t + len + 0.02);
    }
    const foleys = {
      grass: () => { burst(0.09, 'lowpass', 700 + Math.random() * 300, 0.07); burst(0.05, 'highpass', 3500, 0.012, 1, 0.01); },
      wood: () => { burst(0.05, 'bandpass', 260 + Math.random() * 60, 0.16, 2); tone(95 + Math.random() * 15, 0, 0.09, 0.09, 'sine', 70); },
      axe: () => { burst(0.07, 'bandpass', 1700, 0.2, 1.5); tone(110, 0, 0.12, 0.14, 'sine', 60); },
      pick: () => { burst(0.04, 'highpass', 2500, 0.16); tone(1450 + Math.random() * 200, 0, 0.14, 0.05, 'triangle'); tone(2900, 0, 0.08, 0.02, 'sine'); },
      splash: () => { burst(0.18, 'bandpass', 1300 + Math.random() * 600, 0.1, 0.8); burst(0.1, 'highpass', 4200, 0.03, 1, 0.04); },
      sizzle: () => { burst(0.14, 'highpass', 5200, 0.03 + Math.random() * 0.03); },
      coin: () => { [[1319, 0], [1760, 0.07], [2637, 0.14]].forEach(([f, at]) => { tone(f, at, 0.35, 0.07, 'sine'); tone(f * 2.76, at, 0.18, 0.015, 'sine'); }); }
    };
    const last = {}, wait = {}; let walked = { p1: null, p2: null };
    const inHouse = p => p.x > -17.5 && p.x < 0.8 && p.z > -14.8 && p.z < -2.8;
    /* called every frame: footsteps by distance walked (wood indoors and upstairs, grass outside) and work sounds while a task is under way */
    function foley(S, dt) {
      if (!on || !ctx || ctx.state !== 'running' || !noise) return;
      const me = S.chars[S.player];
      for (const id of LG.members(S)) {
        const p = S.chars[id], w = walked[id], near = LG.dist(p, me) < 14; if (!near) { walked[id] = null; continue; }
        if (w) { const d = Math.hypot(p.x - w.x, p.z - w.z); if (d > 0 && d < 1.5) { w.acc += d; if (w.acc > 0.75) { w.acc = 0; foleys[(p.y || 0) > 0.5 || inHouse(p) ? 'wood' : 'grass'](); } } w.x = p.x; w.z = p.z; } else walked[id] = { x: p.x, z: p.z, acc: 0 };
        const a = p.act; if (!a || a.stage !== 'do') continue;
        const kind = a.type === 'water' || a.type === 'fish' || a.type === 'fishAt' || a.type === 'fillWater' || a.type === 'washPet' ? ['splash', 0.45]
          : a.type === 'cook' || a.type === 'cookAt' || a.type === 'campCook' ? ['sizzle', 0.16]
          : a.type === 'felltree' ? ['axe', 1.0] : a.type === 'gather' ? [['ore', 'stone'].includes(D_nodeKind(a.target)) ? 'pick' : ['wood', 'oldwood'].includes(D_nodeKind(a.target)) ? 'axe' : 'grass', 0.9] : a.type === 'build' ? ['wood', 0.8] : null;
        if (!kind || wait[id] > 0) { wait[id] = (wait[id] || 0) - dt; if (!kind) continue; if (wait[id] > 0) continue; }
        foleys[kind[0]](); wait[id] = kind[1] * (0.85 + Math.random() * 0.3);
      }
    }
    const D_nodeKind = i => { const n = LG.data.nodes[i]; return n && n.type; };
    function play(name) { if (!on || !ctx || ctx.state !== 'running') return; if (name === 'coin') return foleys.coin(); (TUNES[name] || TUNES.pop).forEach(([f, at]) => tone(f, at, 0.18, 0.12, 'triangle')); }
    /* rain, birds by day, crickets by night */
    function ambient(S) {
      play_music(S);
      yard(S);
      if (!ctx || ctx.state !== 'running') return;
      if (!on) { rain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); return; }
      const type = S.weather.type, wet = type === 'storm' ? 0.16 : type === 'rain' ? 0.09 : type === 'windy' ? 0.025 : 0;
      rain.gain.setTargetAtTime(wet, ctx.currentTime, 0.8);
      if (ctx.currentTime < nextChirp) return;
      const h = LG.clock(S).hour, season = LG.clock(S).season, night = h >= 20 || h < 5;
      nextChirp = ctx.currentTime + (night ? 1.4 : 3) + Math.random() * (night ? 1.5 : 5);
      if (wet > 0.05 || season === 3) return;
      if (night) { for (let i = 0; i < 4; i++) tone(4200, i * 0.07, 0.04, 0.012); }
      else { const f = 2000 + Math.random() * 1400; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) tone(f, i * 0.13, 0.1, 0.025, 'sine', f * (1.2 + Math.random() * 0.4)); }
    }
    function set(v) { on = !!v; try { storage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* this visit only */ } if (wanted()) unlock(); else if (ctx) ctx.suspend(); }
    function setMusic(v) { music = !!v; try { storage.setItem(KEY + '-music', music ? '1' : '0'); } catch (e) { /* this visit only */ } if (ctx && tune) tune.gain.value = music ? 0.7 : 0; nextBar = 0; if (wanted()) { unlock(); if (tune) tune.gain.value = music ? 0.7 : 0; } else if (ctx) ctx.suspend(); }
    function pause(hidden) { if (!ctx) return; if (hidden) ctx.suspend(); else if (wanted()) ctx.resume(); }
    /* made-up syllables for a voice, when the browser has no speech of its own */
    function babble(base, n) { if (!ctx || ctx.state !== 'running') return; for (let i = 0; i < n; i++) { const f = base * (0.85 + Math.random() * 0.45); tone(f, i * 0.11, 0.095, 0.07, 'triangle', f * (0.85 + Math.random() * 0.35)); } }
    const CALLS = { cat: [[650, 0, 0.18, 900], [900, 0.18, 0.28, 480]], dog: [[340, 0, 0.1, 170], [360, 0.2, 0.12, 160]], duck: [[430, 0, 0.09, 320], [420, 0.13, 0.09, 310], [400, 0.26, 0.12, 290]], chicken: [[720, 0, 0.06, 560], [740, 0.11, 0.06, 570], [900, 0.24, 0.16, 620]], bunny: [[1500, 0, 0.05, 1900], [1600, 0.09, 0.05, 2000]] };
    /* young animals sound higher */
    function animal(type, size = 1) { if (!on || !ctx || ctx.state !== 'running') return; const k = 1 + (1 - size) * 0.9, wave = type === 'bunny' ? 'sine' : type === 'chicken' || type === 'dog' ? 'square' : 'sawtooth'; (CALLS[type] || []).forEach(([f, at, len, to]) => tone(f * k, at, len, type === 'bunny' ? 0.04 : 0.05, wave, to * k)); }
    function cry() { if (!on || !ctx || ctx.state !== 'running') return; [0, 0.45, 0.9].forEach(at => { tone(520, at, 0.22, 0.07, 'triangle', 720); tone(720, at + 0.2, 0.18, 0.05, 'triangle', 460); }); }
    let nextCall = 0;
    function yard(S) { if (!on || !ctx || ctx.state !== 'running' || !S.pets.length || ctx.currentTime < nextCall) return; nextCall = ctx.currentTime + 9 + Math.random() * 14; const p = S.pets[Math.floor(Math.random() * S.pets.length)]; if (p.mode !== 'sleep') animal(p.type, LG.estate.petSize(p)); }
    return { foley, babble, animal, cry, yard, setMusic, musicOn: () => music, unlock, play, ambient, set, pause, enabled: () => on, available: () => !!Ctx };
  }
  LG.audio = { create };
})(globalThis.LG = globalThis.LG || {});
