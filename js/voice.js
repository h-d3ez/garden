/* Voices. Uses the browser's own speech where it has voices, and a soft synthetic murmur where it does not.
   Reads state; never changes it. */
(function (LG) {
  'use strict';
  const KEY = 'lg-voice';
  const KID = { pitch: 1.8, rate: 1.08, enabled: true };
  const FEMALE = /female|samantha|victoria|zira|susan|karen|moira|tessa|fiona|veena|serena|martha/i, MALE = /\bmale\b|daniel|david|alex\b|fred|george|\bmark\b|rishi|arthur|oliver/i;
  /* “Sam: “Aww 🤗”” -> { who: 'p2', text: 'Aww' } when Sam is player two. Narration without a speaker is left silent. */
  function parse(message, S) {
    const line = String(message), who = ['p1', 'p2'].find(w => line.startsWith(LG.name(S, w) + ':'));
    if (!who) return null;
    const text = line.slice(LG.name(S, who).length + 1).replace(/[\p{Extended_Pictographic}\u200d\ufe0f“”"]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 160);
    return /[\p{L}\p{N}]/u.test(text) ? { who, text } : null;
  }
  function create(storage, audio, synth = globalThis.speechSynthesis, Utter = globalThis.SpeechSynthesisUtterance, clock = Date.now) {
    let on = true, last = -1e9, thought = '';
    const kidWhen = {};
    try { on = storage.getItem(KEY) !== '0'; } catch (e) { /* default on */ }
    const voices = () => { try { return synth ? synth.getVoices() : []; } catch (e) { return []; } };
    function voiceFor(who, S) {
      const all = voices(), english = all.filter(v => /^en/i.test(v.lang)), list = english.length ? english : all;
      const said = S && S.chars[who] && S.chars[who].pronouns, want = said === 'he' ? MALE : said === 'she' ? FEMALE : null;
      return want && list.find(v => want.test(v.name)) || list[who === 'p2' ? list.length - 1 : 0] || null;
    }
    /* who is 'p1', 'p2' or 'kid'; each adult's pitch, pace and on/off switch are their own */
    function speak(who, text, S) {
      const style = who === 'kid' ? KID : S && S.chars[who] ? S.chars[who].voice : KID;
      if (!on || !text || !style.enabled) return false;
      last = clock();
      if (synth && Utter && voices().length) {
        try {
          if (synth.pending) synth.cancel(); // never fall far behind what is on screen
          const u = new Utter(text), v = voiceFor(who, S);
          if (v) { u.voice = v; u.lang = v.lang; }
          u.pitch = style.pitch; u.rate = style.rate; u.volume = 0.9; synth.speak(u); return true;
        } catch (e) { /* fall back to the murmur */ }
      }
      if (audio) audio.babble(180 * style.pitch, Math.min(14, Math.ceil(text.length / 4)));
      return true;
    }
    function line(message, S) { const p = S && parse(message, S); return p ? speak(p.who, p.text, S) : false; }
    /* the computer partner thinks aloud when close by, and children speak up for themselves */
    function watch(S, show) {
      if (!on || S.gameOver) return;
      const now = clock(), me = S.chars[S.player], who = S.player === 'p1' ? 'p2' : 'p1', o = S.chars[who];
      if (!S.coop && o.alive && o.thought && o.thought !== thought) {
        thought = o.thought;
        const asleep = o.act && (o.act.type === 'sleep' || o.act.type === 'nap');
        if (!asleep && now - last > 25000 && LG.dist(me, o) < 12) speak(who, thought, S);
      }
      for (const q of S.kids) {
        const st = LG.homestead.stage(q), want = q.mode === 'sleep' ? '' : q.hunger < 40 ? 'I’m hungry!' : q.happiness < 40 ? 'Will you play with me?' : q.hygiene < 25 ? 'I’m all muddy!' : '';
        if (!want || now - (kidWhen[q.id] || -1e9) < 60000 || now - last < 8000 || LG.dist(me, q) > 14) continue;
        kidWhen[q.id] = now;
        if (st === 'baby') { last = now; if (audio) audio.cry(); show(q.name + ' is crying'); } else { speak('kid', want, S); show(q.name + ': “' + want + '”'); }
      }
    }
    function set(v) { on = !!v; try { storage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* this visit only */ } if (!on && synth) try { synth.cancel(); } catch (e) { /* nothing to stop */ } }
    /* try out a voice that has not been saved yet */
    function sample(who, text, draft) { return speak(who, text, { chars: { [who]: draft } }); }
    return { line, speak, sample, watch, set, enabled: () => on, spoken: () => !!(synth && Utter && voices().length) };
  }
  LG.voice = { create, parse };
})(globalThis.LG = globalThis.LG || {});
