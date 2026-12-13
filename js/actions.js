/* Activities. The player and the computer partner both use this one system, so the rules are identical.
   spot: where to stand. check: why it is not possible (or null). tick: effect per game minute. done: effect on completion. */
(function (LG) {
  'use strict';
  const D = LG.data, E = LG.economy, R = LG.rel, c = LG.clamp, Sp = D.spots;
  const other = w => w === 'p1' ? 'p2' : 'p1';
  const gain = (p, d) => { for (const k in d) p[k] = c(p[k] + (k === 'energy' && d[k] < 0 ? d[k] * D.ENERGY.cost : d[k])); }; // one-off effort costs are eased by D.ENERGY.cost
  const joy = (p, v) => gain(p, { happiness: v * (p.depressed && v > 0 ? 0.5 : 1) });
  const pet = (S, id) => S.pets.find(p => p.id === id);
  const near = (S, t, off = 0.9) => ({ x: t.x + off, z: t.z, y: t.y || 0, face: -Math.PI / 2 });
  const plotSpot = (S, w, i) => { const p = D.plotPos(i); return { x: p.x, z: p.z + 0.95, face: Math.PI }; };
  const own = (s, w) => ({ x: s[w].x, z: s[w].z, face: s.face });
  const here = p => ({ x: p.x, z: p.z, y: p.y || 0 });
  const apart = (a, b) => LG.dist(a, b) + Math.abs((a.y || 0) - (b.y || 0)) * 3; // a floor between two people is a real distance
  const chore = (S, k) => { S.chores.done[k] = true; };
  const partnerFree = (S, w) => {
    const o = S.chars[other(w)];
    if (!o.alive) return LG.name(S, other(w)) + ' is gone';
    if (o.act && o.act.type === 'sleep' && o.act.stage === 'do') return LG.name(S, other(w)) + ' is asleep';
    if (o.act && o.act.social) return LG.name(S, other(w)) + ' is busy';
    if (S.coop && o.act && o.act.stage === 'do') return LG.name(S, other(w)) + ' is busy'; // never yank a real player out of a task
    return null;
  };
  /* The AI partner answers in words. A real partner is never given words they did not type. */
  const reply = (S, line, event) => { if (S.coop) LG.emit(S, 'toast', event); else LG.emit(S, 'say', line); };
  /* Which food should this character eat? */
  function bestFood(S, who) {
    const p = S.chars[who], need = 100 - p.hunger;
    const have = Object.keys(S.food).filter(k => S.food[k] > 0 && !(LG.item(k).flower) && !LG.item(k).raw);
    if (!have.length) return null;
    return have.sort((a, b) => Math.abs(LG.item(a).food - need) - Math.abs(LG.item(b).food - need))[0];
  }
  const ingredients = S => Object.keys(S.food).filter(k => (D.crops[k] && !D.crops[k].flower || k === 'fish' || k === 'berries') && S.food[k] > 0).flatMap(k => Array(Math.min(2, S.food[k])).fill(k)).slice(0, 2);

  /* Chance of a bite: best in rain and around dawn and dusk, poor in winter. */
  function fishOdds(S) {
    const k = LG.clock(S), wet = S.weather.type === 'rain', golden = k.hour >= 5 && k.hour < 9 || k.hour >= 17 && k.hour < 21;
    return c(0.6 + (wet ? 0.2 : 0) + (golden ? 0.2 : 0) - (k.season === 3 ? 0.25 : 0), 0.15, 0.95);
  }
  /* The nearest plot that needs this job, for "water all" and "harvest all". */
  function nextJob(S, w, type) {
    const wants = { water: q => q.crop && !q.dead && q.water < 60, harvest: q => q.crop && !q.dead && q.growth >= D.crops[q.crop].grow }[type];
    if (!wants) return -1;
    const o = S.chars[other(w)].act, taken = o && o.type === type ? o.target : -1;
    let best = -1, bd = Infinity;
    LG.allPlots(S).forEach(([i, q]) => { const d = LG.dist(S.chars[w], D.plotPos(i)); if (i !== taken && wants(q) && d < bd) { bd = d; best = i; } });
    return best;
  }
  const carryOn = (S, w, type, extra) => { if (extra !== 'all') return; const i = nextJob(S, w, type); if (i >= 0) start(S, w, type, i, 'all'); };

  const social = (def) => Object.assign({ social: true, spot: (S, w) => near(S, S.chars[other(w)]),
    check: (S, w) => partnerFree(S, w) }, def);
  function together(S, w, base, key, cool) {
    const f = R.freshness(S, key, cool) * (LG.kitchen && (LG.kitchen.has(S.chars[w], 'romantic') || LG.kitchen.has(S.chars[other(w)], 'romantic')) ? 1.25 : 1), a = S.chars[w], b = S.chars[other(w)];
    gain(a, { social: (base.social || 0) }); gain(b, { social: (base.social || 0) });
    joy(a, (base.joy || 0) * f); joy(b, (base.joy || 0) * f);
    R.change(S, { love: (base.love || 0) * f, affection: (base.affection || 0) * f, trust: (base.trust || 0) * f, harmony: (base.harmony || 0) * f });
    S.rel.apartFor = 0;
  }

  const SHOUTS = ['I’ve had enough!', 'You’re not listening to me!', 'Why is it always like this?!', 'I can’t do everything myself!', 'Just stop for a second!'];
  const turn = (S, w, away) => { const p = S.chars[w], o = S.chars[other(w)], k = away ? -1 : 1; p.rot = Math.atan2(k * (o.x - p.x), k * (o.z - p.z)); };
  const cool = (p, v) => { p.temper = c(p.temper - v); };

  const A = {
    /* anger: loud and physical, but nobody is ever hit */
    yell: { label: 'Shouting', anim: 'yell', dur: 12, spot: (S, w) => near(S, S.chars[other(w)], 1.3),
      check: (S, w) => { const o = S.chars[other(w)]; if (!o.alive) return LG.name(S, other(w)) + ' is gone'; if (o.act && o.act.type === 'sleep' && o.act.stage === 'do') return LG.name(S, other(w)) + ' is asleep';
        return S.chars[w].temper < 30 && !S.rel.argument ? LG.name(S, w) + ' is not angry enough to shout' : null; },
      begin: (S, w) => { turn(S, w); reply(S, w === S.player ? LG.name(S, w) + ' is shouting!' : LG.name(S, w) + ': “' + SHOUTS[Math.floor(LG.rand(S) * SHOUTS.length)] + '”', LG.name(S, w) + ' is shouting!'); },
      tick: (S, w) => turn(S, w),
      done: (S, w) => { const p = S.chars[w], o = S.chars[other(w)];
        if (apart(p, o) > 3.5) return cool(p, 10);
        R.startArgument(S, 'There was shouting.');
        cool(p, 35); o.temper = c(o.temper + 12); joy(o, -6); joy(p, -2);
        R.change(S, { harmony: -6, affection: -3, trust: -2 }); R.log(S, LG.name(S, w) + ' shouted at ' + LG.name(S, other(w))); } },
    stomp: { label: 'Stomping and fuming', anim: 'stomp', dur: 15, spot: (S, w) => here(S.chars[w]),
      check: (S, w) => S.chars[w].temper < 20 ? LG.name(S, w) + ' is calm' : null,
      tick: (S, w, m) => { cool(S.chars[w], m * 2.4); gain(S.chars[w], { energy: -m * 0.15 }); } },
    storm: { label: 'Storming off', anim: 'sulk', dur: 40,
      spot: (S, w) => { const o = S.chars[other(w)]; return [Sp.picnic[w], Sp.bench, Sp.trough].slice().sort((a, b) => LG.dist(b, o) - LG.dist(a, o))[0]; },
      check: (S, w) => S.chars[w].temper < 40 && !S.rel.argument ? LG.name(S, w) + ' has no reason to storm off' : null,
      begin: (S, w) => turn(S, w, true), tick: (S, w, m) => cool(S.chars[w], m * 0.9), done: S => R.change(S, { harmony: -2 }) },
    calm: { label: 'Taking a breath', anim: 'calm', dur: 20, spot: (S, w) => here(S.chars[w]),
      check: (S, w) => S.chars[w].temper < 10 ? LG.name(S, w) + ' is already calm' : null,
      tick: (S, w, m) => { cool(S.chars[w], m * 2.5); joy(S.chars[w], m * 0.1); } },
    walk: { label: 'Walking', dur: 0, spot: (S, w, t) => t },
    eat: { label: 'Eating', anim: 'eat', dur: 20, spot: (S, w) => ({ ...Sp.table[w], face: w === 'p1' ? Math.PI / 2 : -Math.PI / 2 }),
      check: (S, w, k) => { const f = k || bestFood(S, w); if (!f) return 'There is nothing to eat'; if (!E.has(S, 'food', f)) return 'None left'; if (LG.item(f).raw) return LG.item(f).n + ' is raw: cook it first'; if (S.chars[w].hunger > 96) return LG.name(S, w) + ' is full'; return null; },
      done: (S, w, k) => { const f = k && E.has(S, 'food', k) ? k : bestFood(S, w); if (!f || !E.take(S, 'food', f)) return; const it = LG.item(f), p = S.chars[w];
        gain(p, { hunger: it.food, thirst: it.thirst, energy: Math.min(8, (it.food || 0) * D.ENERGY.food) }); joy(p, it.joy); S.house.clean = c(S.house.clean - 2); LG.homestead.craved(S, w, f);
        const o = S.chars[other(w)]; if (o.act && o.act.type === 'eat' && o.act.stage === 'do') { together(S, w, { social: 12, joy: 4, harmony: 2, love: 1 }, 'meal', 240); R.log(S, 'Shared a meal'); } } },
    drink: { label: 'Drinking water', anim: 'eat', dur: 6, spot: () => Sp.sink, done: (S, w) => gain(S.chars[w], { thirst: 55 }) },
    cook: { label: 'Cooking', anim: 'build', dur: 35, spot: () => Sp.counter,
      check: S => ingredients(S).length < 2 ? 'Cooking needs two ingredients' : !E.room(S, 'food') ? 'Food storage is full' : null,
      done: (S, w) => { const ing = ingredients(S); if (ing.length < 2) return; ing.forEach(k => E.take(S, 'food', k)); E.add(S, 'food', 'meal'); chore(S, 'cook'); S.house.clean = c(S.house.clean - 4); gain(S.chars[w], { creativity: 8 }); joy(S.chars[w], 3); LG.emit(S, 'toast', LG.name(S, w) + ' cooked a meal 🍲'); } },
    sleep: { label: 'Sleeping', anim: 'sleep', dur: Infinity, spot: (S, w) => ({ ...Sp.bed[w], face: 0 }),
      check: (S, w) => S.chars[w].energy > 90 ? LG.name(S, w) + ' is not sleepy' : null,
      tick: (S, w, m) => { const p = S.chars[w]; gain(p, { energy: m * (p.depressed ? 0.17 : 0.22) }); },
      until: (S, w, a) => { const p = S.chars[w], h = LG.clock(S).hour, night = h >= 22 || h < 6, slept = a ? a.t : 0; return slept >= D.SLEEP_MIN && p.energy >= 90 || p.energy >= 99 && !night || p.hunger < 8 || p.thirst < 8; } },
    nap: { label: 'Collapsed from exhaustion', anim: 'sleep', dur: 150, spot: (S, w) => here(S.chars[w]), tick: (S, w, m) => gain(S.chars[w], { energy: m * 0.14 }), done: (S, w) => joy(S.chars[w], -6) },
    bathe: { label: 'Bathing', anim: 'bathe', dur: 25, spot: () => Sp.bath, done: (S, w) => { gain(S.chars[w], { hygiene: 80 }); joy(S.chars[w], 3); S.house.clean = c(S.house.clean - 2); } },
    relax: { label: 'Relaxing', anim: 'sit', dur: 45, spot: (S, w) => own(Sp.sofa, w), tick: (S, w, m) => { joy(S.chars[w], m * 0.18); gain(S.chars[w], { energy: m * 0.05 }); } },
    craft: { label: 'Crafting at the workbench', anim: 'build', dur: 60, spot: () => Sp.bench, check: (S, w) => S.chars[w].energy < 15 ? 'Too tired to craft' : null,
      tick: (S, w, m) => { gain(S.chars[w], { creativity: m * 0.7, energy: -m * 0.03 }); joy(S.chars[w], m * 0.1); } },
    clean: { label: 'Cleaning the house', anim: 'garden', dur: 40, spot: () => Sp.tidy, check: (S, w) => S.house.clean > 92 ? 'The house is already clean' : S.chars[w].energy < 12 ? 'Too tired to clean' : null,
      tick: (S, w, m) => { S.house.clean = c(S.house.clean + m * 1.4); gain(S.chars[w], { energy: -m * 0.08, hygiene: -m * 0.1 }); }, done: S => chore(S, 'clean') },
    plant: { label: 'Planting', anim: 'garden', dur: 10, spot: plotSpot,
      check: (S, w, i, x) => { const p = LG.plotAt(S, i); if (!p) return 'No such plot'; if (p.crop) return 'That plot is taken'; const k = x || S.selectedSeed; if (!D.crops[k]) return 'Choose a seed first'; if (i >= 100 && i < 200 && !D.crops[k].flower) return 'Flower beds are for flowers'; return E.has(S, 'seeds', x || S.selectedSeed) ? null : 'Out of ' + D.crops[x || S.selectedSeed].n.toLowerCase() + ' seeds'; },
      done: (S, w, i, x) => { const k = x || S.selectedSeed, p = LG.plotAt(S, i); if (!p || p.crop) return; if (!E.take(S, 'seeds', k)) { LG.emit(S, 'toast', 'Out of ' + D.crops[k].n.toLowerCase() + ' seeds - somebody else used the last one'); return; } LG.state.resetPlot(p, { crop: k, water: 45 }); gain(S.chars[w], { energy: -2, hygiene: -2 }); } },
    water: { label: 'Watering', anim: 'garden', dur: 8, spot: plotSpot,
      check: (S, w, i) => { const p = LG.plotAt(S, i); return !p || !p.crop || p.dead ? 'Nothing to water' : p.water > 92 ? 'The soil is already wet' : null; },
      done: (S, w, i, x) => { const p = LG.plotAt(S, i); if (!p || !p.crop || p.dead) return; p.water = 100; gain(S.chars[w], { energy: -1 }); if (!LG.allPlots(S).some(([, q]) => q.crop && !q.dead && q.water < 35)) chore(S, 'water'); carryOn(S, w, 'water', x); } },
    harvest: { label: 'Harvesting', anim: 'garden', dur: 8, spot: plotSpot,
      check: (S, w, i) => { const p = LG.plotAt(S, i); return !p || !p.crop || p.dead || p.growth < D.crops[p.crop].grow ? 'Not ready yet' : !E.room(S, 'food') ? 'Food storage is full' : null; },
      done: (S, w, i, x) => { const p = LG.plotAt(S, i); if (A.harvest.check(S, w, i)) return; const k = p.crop, n = E.add(S, 'food', k, p.health > 75 ? 2 : 1); S.coins += 1; if (p.health > 40) E.add(S, 'seeds', k); LG.state.resetPlot(p, { compost: Math.max(0, p.compost - 1) }); joy(S.chars[w], 3); gain(S.chars[w], { energy: -2, hygiene: -3 }); LG.emit(S, 'toast', LG.name(S, w) + ' harvested ' + n + ' ' + D.crops[k].e); carryOn(S, w, 'harvest', x); } },
    clear: { label: 'Pulling up a plant', anim: 'garden', dur: 8, spot: plotSpot, check: (S, w, i) => { const p = LG.plotAt(S, i); return p && p.crop && (p.dead || p.sick) ? null : 'Nothing to clear'; }, done: (S, w, i) => { const p = LG.plotAt(S, i); if (p && (p.dead || p.sick)) LG.state.resetPlot(p); gain(S.chars[w], { hygiene: -2 }); } },
    fillFeed: { label: 'Filling the feeder', anim: 'garden', dur: 8, spot: () => Sp.trough,
      check: S => S.yard.feed >= 17 ? 'The feeder is full' : !E.has(S, 'supplies', 'petfood') && !E.has(S, 'food', 'carrot') ? 'Buy pet food (or harvest carrots)' : null,
      done: S => { while (S.yard.feed <= 16 && (E.take(S, 'supplies', 'petfood') || E.take(S, 'food', 'carrot'))) { S.yard.feed += 4; } chore(S, 'pets'); } },
    fillWater: { label: 'Filling the water bowl', anim: 'garden', dur: 8, spot: () => Sp.water, check: S => S.yard.water > 90 ? 'The bowl is full' : null, done: S => { S.yard.water = 100; } },
    playPet: { label: 'Playing with a pet', anim: 'garden', dur: 20, spot: (S, w, id) => { const p = pet(S, id); return p ? near(S, p, 0.8) : null; }, check: (S, w, id) => pet(S, id) ? null : 'That animal is gone',
      done: (S, w, id) => { const p = pet(S, id); if (!p) return; gain(p, { happiness: 25, affection: 6, energy: -10 }); joy(S.chars[w], 8); gain(S.chars[w], { social: 6, energy: -3 }); } },
    washPet: { label: 'Washing a pet', anim: 'garden', dur: 15, spot: (S, w, id) => { const p = pet(S, id); return p ? near(S, p, 0.8) : null; }, check: (S, w, id) => { const p = pet(S, id); return !p ? 'That animal is gone' : p.clean > 90 ? 'Already clean' : null; },
      done: (S, w, id) => { const p = pet(S, id); if (!p) return; gain(p, { clean: 80, affection: 2 }); gain(S.chars[w], { hygiene: -6 }); } },
    collect: { label: 'Collecting an egg', anim: 'garden', dur: 6, spot: (S, w, id) => { const p = pet(S, id); return p ? near(S, p, 0.8) : null; }, check: (S, w, id) => { const p = pet(S, id); return p && p.hasEgg ? (E.room(S, 'food') ? null : 'Food storage is full') : 'No egg yet'; },
      done: (S, w, id) => { const p = pet(S, id); if (p && p.hasEgg && E.add(S, 'food', 'egg')) { p.hasEgg = false; LG.emit(S, 'toast', 'Collected an egg 🥚'); } } },

    /* butchering is deliberate: it needs the confirm word as well as the animal, and only grown poultry qualify */
    slaughter: { label: 'Butchering a bird', anim: 'build', dur: 14, spot: (S, w, id) => { const p = pet(S, id); return p ? near(S, p, 0.8) : null; },
      check: (S, w, id, x) => { const p = pet(S, id); if (!p) return 'That animal is gone'; const m = D.pets[p.type].meat; if (!m) return p.name + ' is a pet, not livestock';
        if (LG.estate.petStage(p) < 2) return p.name + ' is too young: let it grow up first'; if (x !== 'confirm') return 'Butchering has to be confirmed'; return E.room(S, 'food') < m.n ? 'Not enough room in the food basket' : null; },
      done: (S, w, id, x) => { if (A.slaughter.check(S, w, id, x)) return; const p = pet(S, id), m = D.pets[p.type].meat, n = E.add(S, 'food', m.k, m.n);
        if (p.acc) E.add(S, 'supplies', p.acc); S.pets.splice(S.pets.indexOf(p), 1); S.slaughtered = (S.slaughtered || 0) + 1;
        for (const q of S.pets) q.happiness = c(q.happiness - 4); gain(S.chars[w], { hygiene: -8, energy: -6 });
        LG.emit(S, 'toast', LG.name(S, w) + ' butchered ' + p.name + ': ' + n + ' ' + LG.item(m.k).e + ' ' + LG.item(m.k).n.toLowerCase()); R.log(S, 'Butchered ' + p.name); } },
    treatPet: { label: 'Treating an animal', anim: 'garden', dur: 12, spot: (S, w, id) => { const p = pet(S, id); return p ? near(S, p, 0.8) : null; },
      check: (S, w, id) => { const p = pet(S, id); return !p ? 'That animal is gone' : !p.sick ? p.name + ' is not sick' : !E.has(S, 'supplies', 'animalmed') ? 'Buy animal medicine first' : null; },
      done: (S, w, id) => { const p = pet(S, id); if (!p || !p.sick || !E.take(S, 'supplies', 'animalmed')) return; p.sick = false; gain(p, { health: 15, happiness: 8, affection: 3 }); LG.emit(S, 'toast', p.name + ' is feeling better 💊'); } },
    cleanYard: { label: 'Mucking out the yard', anim: 'garden', dur: 25, spot: () => Sp.trough, check: S => S.yard.clean > 85 ? 'The yard is clean' : null,
      done: S => { S.yard.clean = 100; chore(S, 'pets'); } },
    fish: { label: 'Fishing', anim: 'fish', dur: 45, spot: (S, w) => { const s = Sp.fishing[w]; return { ...s, face: Math.atan2(D.lake.x - s.x, D.lake.z - s.z) }; },
      check: (S, w) => S.weather.type === 'storm' ? 'Too stormy to fish' : S.chars[w].energy < 12 ? 'Too tired to fish' : !E.room(S, 'food') ? 'Food storage is full' : null,
      tick: (S, w, m) => { joy(S.chars[w], m * 0.1); gain(S.chars[w], { energy: -m * 0.03 }); },
      done: (S, w) => { if (LG.kitchen) { LG.kitchen.angle(S, w); return; } if (LG.rand(S) >= fishOdds(S)) { LG.emit(S, 'toast', 'Nothing was biting for ' + LG.name(S, w)); return; } const n = E.add(S, 'food', 'fish', LG.rand(S) < 0.25 ? 2 : 1); joy(S.chars[w], 5); LG.emit(S, 'toast', LG.name(S, w) + ' caught ' + n + ' 🐟'); } },
    forage: { label: 'Picking berries', anim: 'garden', dur: 12, spot: (S, w, i) => { const b = D.bushes[i]; return b ? { x: b.sx, z: b.sz, face: Math.atan2(b.x - b.sx, b.z - b.sz) } : null; },
      check: (S, w, i) => !D.bushes[i] ? 'No such bush' : LG.clock(S).season === 3 ? 'The bushes are bare in winter' : S.time < S.bushes[i] ? 'The berries are still growing back' : !E.room(S, 'food') ? 'Food storage is full' : null,
      done: (S, w, i) => { if (A.forage.check(S, w, i)) return; const n = E.add(S, 'food', 'berries', 3); S.bushes[i] = S.time + 1440; joy(S.chars[w], 3); gain(S.chars[w], { energy: -2, hygiene: -2 }); LG.emit(S, 'toast', LG.name(S, w) + ' picked ' + n + ' 🫐'); } },

    talk: social({ label: 'Chatting', anim: 'talk', dur: 25,
      begin: S => { if (S.coop) return LG.emit(S, 'toast', 'Chatting together. Use 💬 to type.'); const b = other(S.player); LG.emit(S, 'say', LG.name(S, b) + ': “' + R.line(S, b) + '”'); },
      done: (S, w) => { together(S, w, { social: 28, joy: 7, affection: 3, trust: 2, harmony: 3 }, 'talk', 180); R.log(S, 'Had a conversation'); } }),
    hug: social({ label: 'Hugging', anim: 'hug', dur: 8,
      check: (S, w) => partnerFree(S, w) || (S.rel.argument ? 'Not while you are arguing. Apologise first.' : null),
      done: (S, w) => { together(S, w, { social: 18, joy: 10, affection: 5, love: 2, harmony: 2 }, 'hug', 150); R.log(S, 'Hugged'); reply(S, LG.name(S, other(w)) + ': “Aww, I needed that hug 🤗”', LG.name(S, w) + ' and ' + LG.name(S, other(w)) + ' hugged 🤗'); } }),
    kiss: social({ label: 'Kissing', anim: 'kiss', dur: 6,
      check: (S, w) => partnerFree(S, w) || (S.rel.argument ? 'Not while you are arguing' : S.rel.affection < 45 ? 'Build more affection first (45)' : null),
      done: (S, w) => { together(S, w, { social: 10, joy: 9, affection: 3, love: 4 }, 'kiss', 240); R.log(S, 'Kissed'); } }),
    gift: social({ label: 'Giving a gift', anim: 'talk', dur: 10,
      check: (S, w, k) => partnerFree(S, w) || (!E.has(S, 'food', k) ? 'You have none to give' : LG.item(k).raw ? 'Raw meat makes a poor gift' : null),
      done: (S, w, k) => { if (!E.take(S, 'food', k)) return; const it = LG.item(k), flower = !!it.flower, v = flower ? 1.8 : k === 'strawberry' || k === 'meal' ? 1.3 : 0.7;
        together(S, w, { social: 8, joy: 9 * v, affection: 6 * v, love: 2 * v, harmony: 3 * v }, 'gift-' + k, 360); R.log(S, 'Gift: ' + it.n); if (flower) R.remember(S, LG.name(S, w) + ' gave ' + LG.name(S, other(w)) + ' a ' + it.n.toLowerCase());
        reply(S, LG.name(S, other(w)) + ': “' + (flower ? 'Flowers? I love them ' : 'For me? Thank you ') + it.e + '”', LG.name(S, w) + ' gave ' + LG.name(S, other(w)) + ' ' + it.e); } }),
    date: social({ label: 'On a lakeside picnic', anim: 'sit', dur: 90, spot: (S, w) => ({ ...Sp.picnic[w], face: w === 'p1' ? Math.PI / 2 : -Math.PI / 2 }), partnerSpot: o => ({ ...Sp.picnic[o], face: o === 'p1' ? Math.PI / 2 : -Math.PI / 2 }),
      check: (S, w) => { const h = LG.clock(S).hour; return partnerFree(S, w) || (S.rel.argument ? 'Make up first' : h < 10 || h >= 21 ? 'Picnics are between 10:00 and 21:00' : S.weather.type === 'rain' || S.weather.type === 'storm' ? 'It is raining' : S.coins < 25 && !S.food.meal ? 'Bring a home-cooked meal or 25 coins' : null); },
      begin: S => { if (!E.take(S, 'food', 'meal')) S.coins = Math.max(0, S.coins - 25); },
      done: (S, w) => { together(S, w, { social: 50, joy: 22, affection: 9, love: 7, trust: 4, harmony: 10 }, 'date', 1200); for (const k of ['p1', 'p2']) gain(S.chars[k], { hunger: 25, thirst: 25 }); R.log(S, 'Went on a picnic'); R.remember(S, 'A picnic by the lake in ' + D.seasons[LG.clock(S).season].n.toLowerCase()); } }),
    apologise: social({ label: 'Apologising', anim: 'talk', dur: 20, check: (S, w) => !S.rel.argument ? 'There is nothing to apologise for' : partnerFree(S, w),
      done: S => { if (S.rel.argument) { R.reconcile(S); reply(S, LG.name(S, other(S.player)) + ': “Thank you. I’m sorry too.”', 'You have made up 🕊️'); } } }),
    engaged: { label: 'Spending time together', dur: Infinity }
  };

  function stop(S, who) {
    const p = S.chars[who], a = p.act;
    if (!a) return;
    p.act = null;
    const o = S.chars[other(who)];
    if (a.social && o.act && o.act.type === 'engaged') o.act = null;
    if (a.type === 'engaged' && o.act && o.act.social) o.act = null;
  }
  /* The single entry point for beginning any activity. */
  function start(S, who, type, target, extra, urgent) {
    const def = A[type], p = S.chars[who];
    if (!def || !p || !p.alive || p.away || S.gameOver) return { ok: false, msg: 'Not possible right now' };
    if (who !== 'p1' && who !== 'p2' && (def.social || type === 'yell' || type === 'storm')) return { ok: false, msg: 'That is something for the couple' };
    if (p.act && p.act.type === 'nap') return { ok: false, msg: LG.name(S, who) + ' has collapsed and must rest' };
    if (p.act && p.act.type === 'labor' && type !== 'labor') return { ok: false, msg: LG.name(S, who) + ' is in labor' };
    const barred = LG.homestead && LG.homestead.gate(S, who, type); if (barred) return { ok: false, msg: barred };
    const why = def.check && def.check(S, who, target, extra);
    if (why) return { ok: false, msg: why };
    const spot = def.spot(S, who, target);
    if (!spot) return { ok: false, msg: 'Cannot reach that' };
    const path = LG.nav.path(p, spot);
    if (!path) return { ok: false, msg: 'Cannot walk there' };
    stop(S, who);
    p.act = { type, target: target === undefined ? null : target, extra: extra || null, stage: 'walk', path, face: spot.face, t: 0, social: !!def.social,
      run: !!urgent || type === 'storm', walked: 0 };
    if (def.social) {
      const o = other(who), q = S.chars[o];
      stop(S, o);
      if (S.coop) LG.emit(S, 'toast', LG.name(S, who) + ': ' + def.label.toLowerCase() + '. Press ✋ Stop to decline.', o);
      const s = def.partnerSpot && def.partnerSpot(o);
      q.act = { type: 'engaged', stage: s ? 'walk' : 'do', path: s ? LG.nav.path(q, s) || [] : [], face: s ? s.face : undefined, t: 0 };
    }
    return { ok: true, msg: def.label };
  }

  function move(p, a, minutes) {
    let speed = (a.run ? 2.2 : 1.35) * D.PACE * (p.pace || 1);
    if (p.buffs && p.buffs.swift > 0) speed *= 1.2;
    if (p.energy < 20) speed *= 0.6;
    if (p.hunger < 15 || p.health < 30) speed *= 0.7;
    if (p.depressed) speed *= 0.8;
    let left = speed * minutes; const from = left;
    while (left > 0 && a.path.length) {
      const t = a.path[0], dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      if (d > 0.001) p.rot = Math.atan2(dx, dz);
      if (d <= left) { p.x = t.x; p.z = t.z; if (t.y !== undefined) p.y = t.y; left -= d; a.path.shift(); }
      else { p.x += dx / d * left; p.z += dz / d * left; if (t.y !== undefined) p.y = (p.y || 0) + (t.y - (p.y || 0)) * left / d; left = 0; } // height follows the staircase
    }
    if (p.energy !== undefined && p.hunger !== undefined) p.energy = c(p.energy - (from - left) * D.ENERGY.walk); // a walk costs almost nothing
    a.walked = (a.walked || 0) + minutes; // the partner drawn into a hug has no starting value
    return !a.path.length;
  }

  function update(S, who, minutes) {
    const p = S.chars[who], a = p.act;
    if (!a) return;
    const def = A[a.type];
    if (a.type === 'engaged') {
      if (a.stage === 'walk') { if (move(p, a, minutes)) a.stage = 'do'; }
      else { const o = S.chars[other(who)]; if (!o.act || !o.act.social) { p.act = null; return; } if (a.face === undefined) p.rot = Math.atan2(o.x - p.x, o.z - p.z); }
      return;
    }
    if (a.stage === 'walk') {
      if (!move(p, a, minutes)) { if (a.walked > 120) stop(S, who); return; }
      if (a.type === 'walk') { p.act = null; return; }
      if (def.social) { const q = S.chars[other(who)]; if (!q.act || q.act.type !== 'engaged') { p.act = null; return; } if (q.act.stage === 'walk') return; if (!def.partnerSpot) { a.face = Math.atan2(q.x - p.x, q.z - p.z); } }
      const why = def.check && !def.social && def.check(S, who, a.target, a.extra);
      if (why) { stop(S, who); if (who === S.player || S.coop) LG.emit(S, 'toast', why, who); return; }
      a.stage = 'do';
      if (a.face !== undefined) p.rot = a.face;
      if (def.begin) def.begin(S, who, a.target);
      return;
    }
    const m = Math.min(minutes, def.dur - a.t);
    a.t += m;
    if (def.tick) def.tick(S, who, m, a.target);
    if (a.t >= def.dur || def.until && def.until(S, who, a)) {
      if (def.done) def.done(S, who, a.target, a.extra);
      const q = S.chars[other(who)];
      if (def.social && q.act && q.act.type === 'engaged') q.act = null;
      if (p.act === a) p.act = null;
    }
  }
  LG.actions = { together, move, defs: A, start, stop, update, bestFood, ingredients, nextJob, fishOdds, other };
})(globalThis.LG = globalThis.LG || {});
