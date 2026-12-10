/* Relationship values, memories, and context-aware dialogue. */
(function (LG) {
  'use strict';
  const clamp = LG.clamp;
  function change(S, d) {
    for (const k of ['love', 'affection', 'trust', 'harmony']) if (d[k]) S.rel[k] = clamp(S.rel[k] + d[k]);
  }
  const stamp = S => { const c = LG.clock(S); return 'Day ' + c.day + ' ' + c.text; };
  function log(S, text) { S.rel.log.push({ at: stamp(S), t: text }); S.rel.log = S.rel.log.slice(-30); }
  function remember(S, text) { S.rel.memories.push({ at: stamp(S), t: text }); S.rel.memories = S.rel.memories.slice(-60); }
  const score = S => Math.round((S.rel.love + S.rel.affection + S.rel.trust + S.rel.harmony) / 4);
  const status = S => S.rel.argument ? 'Upset with each other' : score(S) >= 85 ? 'Inseparable' : score(S) >= 65 ? 'Deeply in love' : score(S) >= 45 ? 'Close' : score(S) >= 25 ? 'Drifting' : 'Strained';

  /* Diminishing returns: repeating the same gesture within the cooldown is worth less. */
  function freshness(S, key, cooldown) {
    const last = S.rel.cool[key];
    S.rel.cool[key] = S.time;
    if (last === undefined || S.time - last >= cooldown) return 1;
    return Math.max(0.1, (S.time - last) / cooldown * 0.6);
  }
  const heat = (S, v) => { for (const w of ['p1', 'p2']) S.chars[w].temper = clamp(S.chars[w].temper + v); };
  function startArgument(S, why) {
    if (S.rel.argument) return;
    S.rel.argument = true; change(S, { harmony: -12, trust: -4, affection: -5 }); heat(S, 40);
    log(S, 'Argued: ' + why); remember(S, 'We argued: ' + why);
    if (S.coop) LG.emit(S, 'toast', 'Tension at home. Someone should apologise.');
    else LG.emit(S, 'say', LG.name(S, LG.actions.other(S.player)) + ': “' + LG.fill(S, '{partner}, we need to talk. ', LG.actions.other(S.player)) + why + '”');
  }
  function reconcile(S) {
    S.rel.argument = false; change(S, { harmony: 18, trust: 5, affection: 6 }); heat(S, -60);
    log(S, 'Made up'); remember(S, 'We made up after an argument');
  }

  const L = {
    any: ['How are you, really?', 'Come and see what I noticed today.', 'I was just thinking about you, {partner}.', 'Stay and talk a little?', 'What should we do next?', 'This little life of ours suits me.'],
    argument: ['I’m still upset. An apology would be a start.', 'I don’t want to fight, but I need you to listen.', 'Can we fix this, please?'],
    hungry: ['I can’t think about anything but food right now.', 'My stomach is staging a protest.', 'Could we eat something soon?', 'If you’re cooking, I’m first in line.'],
    tired: ['I’m so sleepy I might nap standing up.', 'It’s been a long one. Bed is calling.', 'Talk to me gently, I’m half asleep.'],
    sad: ['I’ve been feeling a bit low lately.', 'Stay with me for a minute?', 'Everything feels heavier today.', 'I miss how we used to laugh.'],
    unwell: ['I don’t feel well at all.', 'I need rest and a proper meal.'],
    morning: ['Good morning, {partner}. Did you sleep well?', 'The garden smells lovely this early.', 'Breakfast first, then the world.', 'I like mornings when you’re in them.'],
    afternoon: ['The plants are drinking up the sun.', 'What are you working on this afternoon?', 'We should sit by the lake later.', 'You’ve got soil on your nose.'],
    evening: ['The sky is doing that soft pink thing.', 'Tell me the best part of your day, {partner}.', 'An evening like this needs company.', 'Dinner together?'],
    night: ['It’s late, {partner}. Come to bed soon.', 'The house is so quiet at night.', 'Goodnight thoughts: I’m glad you’re here.'],
    rain: ['I love the sound of rain on the leaves.', 'No watering needed today. Thank you, sky.', 'Rainy days are for blankets.'],
    winter: ['It’s cold out. Stay warm.', 'The garden grows slowly in winter. We can wait.'],
    loved: ['I’d plant a whole field for you.', 'Home is wherever you are.', 'Every harvest tastes better with you.', 'You’re my favourite part of this place.'],
    distant: ['We hardly talk these days.', 'I wish we spent more time together.', 'Are we okay?'],
    garden: ['Did you see how much the garden has grown?', 'Fresh from our own soil. I love that.'],
    gift: ['For me? You remembered I like these.', 'That’s so sweet. Thank you.', 'I’m keeping this one close.'],
    pets: ['The little ones keep looking for you.', 'I think the animals like your voice.']
  };
  function pools(S, who) {
    const me = S.chars[who], c = LG.clock(S), out = [];
    if (S.rel.argument) return ['argument'];
    if (me.health < 35) return ['unwell'];
    if (me.hunger < 30) out.push('hungry');
    if (me.energy < 25) out.push('tired');
    if (me.happiness < 30 || me.depressed) out.push('sad');
    if (out.length) return out;
    out.push('any', c.part.toLowerCase());
    if (S.weather.type === 'rain' || S.weather.type === 'storm') out.push('rain');
    if (c.season === 3) out.push('winter');
    if (score(S) >= 65) out.push('loved'); else if (score(S) < 40) out.push('distant');
    if (S.plots.some(p => p.crop && !p.dead)) out.push('garden');
    if (S.pets.length) out.push('pets');
    const last = S.rel.log[S.rel.log.length - 1];
    if (last && /gift/i.test(last.t)) out.push('gift');
    return out;
  }
  function line(S, who = 'p2') { // the line, with names filled in
    let all = pools(S, who).flatMap(k => L[k]);
    let fresh = all.filter(t => !S.rel.recent.includes(t));
    if (!fresh.length) fresh = all.filter(t => t !== S.rel.recent[S.rel.recent.length - 1]);
    if (!fresh.length) fresh = all;
    const t = fresh[Math.floor(LG.rand(S) * fresh.length)];
    S.rel.recent.push(t); S.rel.recent = S.rel.recent.slice(-14);
    return LG.fill(S, t, who);
  }
  LG.rel = { change, log, remember, score, status, freshness, startArgument, reconcile, line };
})(globalThis.LG = globalThis.LG || {});
