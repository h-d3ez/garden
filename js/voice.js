/* Voices. Uses the browser's own speech where it has voices, and a soft synthetic murmur where it does not.
   Reads state; never changes it. */
(function (LG) {
  'use strict';
  const KEY = 'lg-voice';
  const STYLE = { h: { pitch: 0.8, rate: 1 }, l: { pitch: 1.3, rate: 1 }, kid: { pitch: 1.8, rate: 1.08 } };
  const FEMALE = /female|samantha|victoria|zira|susan|karen|moira|tessa|fiona|veena|serena|martha/i, MALE = /\bmale\b|daniel|david|alex\b|fred|george|\bmark\b|rishi|arthur|oliver/i;
  /* “Liqah: “Aww 🤗”” -> { who: 'l', text: 'Aww' }. Narration without a speaker is left silent. */
  function parse(message) {
    const m = /^(Hamdhan|Liqah): ?(.+)$/s.exec(String(message));
    if (!m) return null;
    const text = m[2].replace(/[\p{Extended_Pictographic}‍️“”"]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 160);
    return /[\p{L}\p{N}]/u.test(text) ? { who: m[1] === 'Hamdhan' ? 'h' : 'l', text } : null;
  }
  function create(storage, audio, synth = globalThis.speechSynthesis, Utter = globalThis.SpeechSynthesisUtterance, clock = Date.now) {
    let on = true, last = -1e9, thought = '';
    const kidWhen = {};
    try { on = storage.getItem(KEY) !== '0'; } catch (e) { /* default on */ }
    const voices = () => { try { return synth ? synth.getVoices() : []; } catch (e) { return []; } };
    function voiceFor(who) {
      const all = voices(), english = all.filter(v => /^en/i.test(v.lang)), list = english.length ? english : all;
      const want = who === 'h' ? MALE : FEMALE;
      return list.find(v => want.test(v.name)) || list[who === 'h' ? 0 : list.length - 1] || null;
    }
    function speak(who, text) {
      if (!on || !text) return false;
      last = clock();
      if (synth && Utter && voices().length) {
        try {
          if (synth.pending) synth.cancel(); // never fall far behind what is on screen
          const u = new Utter(text), style = STYLE[who] || STYLE.l, v = voiceFor(who);
          if (v) { u.voice = v; u.lang = v.lang; }
          u.pitch = style.pitch; u.rate = style.rate; u.volume = 0.9; synth.speak(u); return true;
        } catch (e) { /* fall back to the murmur */ }
      }
      if (audio) audio.babble(who, Math.min(14, Math.ceil(text.length / 4)));
      return true;
    }
    function line(message) { const p = parse(message); return p ? speak(p.who, p.text) : false; }
    /* the computer partner thinks aloud when close by, and children speak up for themselves */
    function watch(S, show) {
      if (!on || S.gameOver) return;
      const now = clock(), me = S.chars[S.player], who = S.player === 'h' ? 'l' : 'h', o = S.chars[who];
      if (!S.coop && o.alive && o.thought && o.thought !== thought) {
        thought = o.thought;
        const asleep = o.act && (o.act.type === 'sleep' || o.act.type === 'nap');
        if (!asleep && now - last > 25000 && LG.dist(me, o) < 12) speak(who, thought);
      }
      for (const q of S.kids) {
        const st = LG.homestead.stage(q), want = q.mode === 'sleep' ? '' : q.hunger < 40 ? 'I’m hungry!' : q.happiness < 40 ? 'Will you play with me?' : q.hygiene < 25 ? 'I’m all muddy!' : '';
        if (!want || now - (kidWhen[q.id] || -1e9) < 60000 || now - last < 8000 || LG.dist(me, q) > 14) continue;
        kidWhen[q.id] = now;
        if (st === 'baby') { last = now; if (audio) audio.cry(); show(q.name + ' is crying'); } else { speak('kid', want); show(q.name + ': “' + want + '”'); }
      }
    }
    function set(v) { on = !!v; try { storage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* this visit only */ } if (!on && synth) try { synth.cancel(); } catch (e) { /* nothing to stop */ } }
    return { line, speak, watch, set, enabled: () => on, spoken: () => !!(synth && Utter && voices().length) };
  }
  LG.voice = { create, parse };
})(globalThis.LG = globalThis.LG || {});
