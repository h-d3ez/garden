/* Chores: one list of jobs that need doing around the property, found from the real state, and carried out with the game's own
   actions (watering, planting, harvesting, eggs, cooking, gathering, child care). Hired staff and older children both use it, so
   what they do changes real plots, animals, food and children.
   Pure simulation: no window, document or THREE. */
(function () {
  const LG = globalThis.LG, D = LG.data, E = LG.economy, Sp = D.spots;
  const defs = () => LG.actions.defs;

  /* the game's actions take a character id. A helper is not one of the two characters, so a stand-in stands where they stand
     for the moment the action runs. Nothing about the stand-in is kept. */
  function as(S, who, fn) {
    const prev = S.chars.wk;
    S.chars.wk = { id: 'wk', name: who.name, pronouns: 'they', appearance: {}, voice: {}, x: who.x, z: who.z, y: who.y || 0, rot: who.rot || 0, alive: true, hunger: 100, thirst: 100, energy: 100, hygiene: 100, social: 70,
      happiness: 70, health: 100, creativity: 50, temper: 0, buffs: {}, act: null, depressed: false, lowMood: 0, goodMood: 0, thought: '' };
    try { return fn('wk'); } finally { if (prev) S.chars.wk = prev; else delete S.chars.wk; }
  }

  /* a task: where to stand, how long it takes, whether it is still worth doing, and how to do it */
  function task(type, target, extra, label, score, S, who) {
    const d = defs()[type]; if (!d) return null;
    let bad = true, sp = null;
    as(S, who, w => { bad = d.check(S, w, target, extra); sp = d.spot(S, w, target, extra); });
    if (bad || !sp) return null;
    const t = { type, target, extra, label, score, key: type + ':' + target, spot: { x: sp.x, z: sp.z, y: sp.y || 0, face: sp.face }, dur: d.dur === Infinity ? 20 : d.dur || 10 };
    t.face = facing(S, t, { x: sp.x, z: sp.z }); return t;
  }
  const moving = t => /Kid$|Pet$|^collect$/.test(t.type) || t.type === 'patrol' && !!(t.extra && t.extra.ref);
  /* where a task's object is, so the worker can look at it: the plot, tree, animal, child, resource or station itself */
  function aim(S, t) {
    const n = t.target, T = t.type;
    if (/^(plant|water|harvest|clear|treat|fertilize)$/.test(T)) return D.plotPos(n);
    if (T === 'pickTree' || T === 'waterTree') return D.orchardPos(n);
    if (/Pet$|^collect$/.test(T)) { const p = S.pets.find(q => q.id === n); return p || null; }
    if (/Kid$/.test(T)) { const q = S.kids.find(k => k.id === n); return q || null; }
    if (T === 'gather') return D.nodes[n] || null;
    if (T === 'tidyUp') return STATIONS[n] ? STATIONS[n].at : null;
    if (T === 'patrol' && t.extra && t.extra.ref) { const r = t.extra.ref, o = (r.k === 'pet' ? S.pets : S.kids).find(q => q.id === r.id); return o || t.extra.at; }
    if (T === 'patrol' && t.extra && t.extra.at) return t.extra.at;
    return null;
  }
  /* the angle to face: at the object if it is known, else the way the spot is meant to be faced, else unchanged */
  function facing(S, t, from) {
    const a = aim(S, t); if (a && Math.hypot(a.x - from.x, a.z - from.z) > 0.05) return Math.atan2(a.x - from.x, a.z - from.z);
    if (t.spot && t.spot.face !== undefined) return t.spot.face;
    return undefined;
  }
  const stillOk = (S, who, t) => { let bad = true; as(S, who, w => { bad = defs()[t.type].check(S, w, t.target, t.extra); }); return !bad; };
  const perform = (S, who, t) => as(S, who, w => { defs()[t.type].done(S, w, t.target, t.extra); });

  const wet = S => S.weather.type === 'rain' || S.weather.type === 'storm';
  const seedFor = (S, i, flowers) => {
    const winter = LG.clock(S).season === 3, cover = i >= 200 && LG.estate.sheltered(S, i);
    let best = null, n = 0;
    for (const k in D.crops) {
      const c = D.crops[k]; if (!!c.flower !== !!flowers || !(S.seeds[k] > 0) || (winter && !cover && !c.hardy && !c.flower)) continue;
      if (S.seeds[k] > n) { best = k; n = S.seeds[k]; }
    }
    return best;
  };

  /* every plot a given set of indices offers up */
  function plotJobs(S, who, ids, flowers, out) {
    for (const [i, p] of LG.allPlots(S)) {
      if (!ids(i)) continue;
      const covered = i >= 200 && LG.estate.sheltered(S, i);
      if (p.crop && p.dead) out.push(task('clear', i, undefined, 'Clearing a dead plant', 66, S, who));
      else if (p.crop && p.sick) out.push(task('treat', i, undefined, 'Treating a sick plant', 82, S, who) || task('clear', i, undefined, 'Pulling up a sick plant', 40, S, who));
      else if (p.crop && p.growth >= D.crops[p.crop].grow) out.push(task('harvest', i, undefined, 'Harvesting', 90, S, who));
      else if (p.crop && p.water < 45 && (!wet(S) || covered)) out.push(task('water', i, undefined, 'Watering', 60 + (45 - p.water) / 3, S, who));
      else if (!p.crop) { const k = seedFor(S, i, i >= 100 && i < 200 || flowers); if (k) out.push(task('plant', i, k, 'Planting ' + D.crops[k].n.toLowerCase(), 48, S, who)); }
    }
  }
  function orchardJobs(S, who, out) {
    if (!S.unlocks.orchard) return;
    S.orchard.forEach((t, i) => {
      if (!t.kind) return;
      if (LG.homestead.ripeTree(t)) out.push(task('pickTree', i, undefined, 'Picking fruit', 70, S, who));
      else if (t.water < 35 && !wet(S)) out.push(task('waterTree', i, undefined, 'Watering a tree', 52, S, who));
    });
  }
  function animalJobs(S, who, out) {
    if (S.yard.feed < 8) out.push(task('fillFeed', 0, undefined, 'Filling the feeder', 74, S, who));
    if (S.yard.water < 40) out.push(task('fillWater', 0, undefined, 'Filling the water bowl', 74, S, who));
    if (S.yard.clean < 65) out.push(task('cleanYard', 0, undefined, 'Mucking out the yard', 56 + (65 - S.yard.clean) / 5, S, who));
    for (const p of S.pets) {
      if (p.sick) out.push(task('treatPet', p.id, undefined, 'Treating ' + p.name, 80, S, who));
      if (p.hasEgg) out.push(task('collect', p.id, undefined, 'Collecting an egg', 68, S, who));
      else if (p.clean < 40 && !D.pets[p.type].companion) out.push(task('washPet', p.id, undefined, 'Washing ' + p.name, 44, S, who));
      else if (p.happiness < 45 && !D.pets[p.type].companion) out.push(task('playPet', p.id, undefined, 'Playing with ' + p.name, 38, S, who));
    }
  }
  /* cleaning goes round the house station by station, each one an object a cleaner can stand at and face */
  const STATIONS = [
    { n: 'Wiping the kitchen counter', s: Sp.counter, at: { x: Sp.counter.x, z: Sp.counter.z - 1 } },
    { n: 'Cleaning the sink', s: Sp.sink, at: { x: Sp.sink.x, z: Sp.sink.z - 1 } },
    { n: 'Clearing the dining table', s: { x: -6, z: -6.1 }, at: { x: -6, z: -7 } },
    { n: 'Plumping the sofa', s: { x: -9.1, z: -6.6 }, at: { x: -10.2, z: -6.6 } },
    { n: 'Making the bed', s: { x: -10.4, z: -10.6 }, at: { x: -10.4, z: -12.2 } },
    { n: 'Scrubbing the bath', s: Sp.bath, at: { x: Sp.bath.x, z: Sp.bath.z - 1 } },
    { n: 'Dusting the workbench', s: Sp.bench, at: { x: Sp.bench.x, z: Sp.bench.z - 1 } },
    { n: 'Sweeping the floor', s: Sp.tidy, at: { x: Sp.tidy.x, z: Sp.tidy.z + 1 } }
  ];
  defs().tidyUp = {
    label: 'Tidying the house', anim: 'garden', dur: 14, spot: (S, w, i) => { const st = STATIONS[i]; return st ? { x: st.s.x, z: st.s.z } : null; },
    check: (S, w, i, x) => !STATIONS[i] ? 'No such place' : S.house.clean > (x || 70) ? 'Tidy enough' : null,
    done: S => { S.house.clean = LG.clamp(S.house.clean + 12); S.chores.done.clean = true; }
  };
  const cleanJobs = (S, who, lim, out, score = 64) => STATIONS.forEach((st, i) => out.push(task('tidyUp', i, lim, st.n, score + (lim - S.house.clean) / 4, S, who)));
  /* rounds: what a worker does when there is nothing to fix, so they are never just standing about. They go to a real thing in their workplace and look after it. */
  defs().patrol = {
    label: 'Looking around', anim: 'garden', dur: 7, spot: (S, w, i, x) => x ? { x: x.x, z: x.z } : null, check: (S, w, i, x) => x ? null : 'Nowhere to go',
    done: (S, w, i, x) => { if (x && x.fx) x.fx(S); }
  };
  const stop = (S, who, out, key, label, at, from, fx, ref) => { const t = task('patrol', key, { x: from.x, z: from.z, at: { x: at.x, z: at.z }, fx, ref }, label, 10 + (who.last && who.last['patrol:' + key] ? -8 : 0), S, who); if (t) out.push(t); };
  const rounds = {
    farm: (S, w, o) => { for (const [i, p] of LG.allPlots(S)) if ((i < 100 || i >= 200) && p.crop) { const q = D.plotPos(i); stop(S, w, o, 'plot' + i, 'Checking the crops', q, { x: q.x, z: q.z + 0.95 }, () => { p.health = LG.clamp((p.health || 0) + 5); }); } },
    garden: (S, w, o) => { for (const [i, p] of LG.allPlots(S)) if (i >= 100 && i < 200 && p.crop) { const q = D.plotPos(i); stop(S, w, o, 'bed' + i, 'Weeding the flowers', q, { x: q.x, z: q.z + 0.95 }, () => { p.health = LG.clamp((p.health || 0) + 5); }); }
      if (S.unlocks.orchard) S.orchard.forEach((t, i) => { if (t.kind) { const q = D.orchardPos(i); stop(S, w, o, 'tree' + i, 'Pruning a tree', q, { x: q.x, z: q.z + 1.5 }); } }); },
    animal: (S, w, o) => { for (const p of S.pets) stop(S, w, o, 'pet' + p.id, 'Checking on ' + p.name, p, { x: p.x + 0.9, z: p.z }, () => { p.happiness = LG.clamp((p.happiness || 0) + 3); }, { k: 'pet', id: p.id }); },
    clean: (S, w, o) => STATIONS.forEach((st, i) => stop(S, w, o, 'st' + i, 'Dusting: ' + st.n.toLowerCase(), st.at, st.s)),
    cook: (S, w, o) => [STATIONS[0], STATIONS[1]].forEach((st, i) => stop(S, w, o, 'st' + i, 'Wiping down the kitchen', st.at, st.s)),
    nanny: (S, w, o) => { for (const q of S.kids) stop(S, w, o, 'kid' + q.id, 'Keeping an eye on ' + q.name, q, { x: q.x + 0.9, z: q.z }, undefined, { k: 'kid', id: q.id }); },
    builder: (S, w, o) => { for (const b of S.build) { if (b.lv) continue; const q = { x: D.grid.x0 + b.i * 2 + 1, z: D.grid.z0 + b.j * 2 + 1 }; stop(S, w, o, 'b' + b.id, 'Checking the ' + ((D.furn[b.p] || D.pieces[b.p] || {}).n || b.p).toLowerCase(), q, { x: q.x, z: q.z - 1.6 }); } }
  };
  rounds.helper = (S, w, o) => { rounds.clean(S, w, o); rounds.farm(S, w, o); };
  function roundsFor(S, who) { const o = []; if (rounds[who.job]) rounds[who.job](S, who, o); return o.filter(Boolean).sort((a, b) => b.score - a.score); }
  function cookJobs(S, who, out) {
    const have = id => S.food[id] || 0;
    for (const id in D.dishes) { if (have(id) >= 3) continue; const t = task('cookAt', id, undefined, 'Cooking ' + D.dishes[id].n.toLowerCase(), 50 + (3 - have(id)) * 6, S, who); if (t) out.push(t); }
  }
  function gatherJobs(S, who, out) {
    D.nodes.forEach((n, i) => { if (['wood', 'stone', 'sand', 'clay'].includes(n.type) || n.type === 'oldwood' || n.type === 'ore') { const t = task('gather', i, undefined, 'Gathering ' + n.type, 55, S, who); if (t) out.push(t); } });
  }
  /* care for the children: the same actions the parents use */
  function kidJobs(S, who, out, bedtime) {
    const H = LG.homestead;
    for (const q of S.kids) {
      if (q.mode === 'sleep') continue;
      const st = H.stage(q);
      if (q.hunger < 55) out.push(task('feedKid', q.id, undefined, 'Feeding ' + q.name, 86 + (55 - q.hunger) / 3, S, who));
      if (q.hygiene < 40) out.push(task('washKid', q.id, undefined, 'Bathing ' + q.name, 60, S, who));
      if (bedtime(q)) out.push(task('tuckKid', q.id, undefined, 'Putting ' + q.name + ' to bed', 92, S, who));
      if (q.happiness < 50) out.push(task('playKid', q.id, undefined, 'Playing with ' + q.name, 45, S, who));
      if ((st === 'baby' || st === 'toddler') && q.happiness < 80) out.push(task('storyKid', q.id, undefined, 'Reading to ' + q.name, 36, S, who));
      if ((st === 'child' || st === 'teen') && q.learning < 100 && LG.clock(S).hour >= 9 && LG.clock(S).hour < 17) out.push(task('teachKid', q.id, undefined, 'Helping ' + q.name + ' study', 30, S, who));
    }
  }

  const JOBS = {
    farm:    { e: '🧑‍🌾', n: 'Farm worker', wage: 18, d: 'Waters, plants, harvests and clears the vegetable plots and greenhouse beds.', outfit: '#9a7b3c',
      find: (S, w, o) => plotJobs(S, w, i => i < 100 || i >= 200, false, o) },
    garden:  { e: '🌷', n: 'Gardener', wage: 16, d: 'Looks after the flower beds and the orchard trees.', outfit: '#d77fa1',
      find: (S, w, o) => { plotJobs(S, w, i => i >= 100 && i < 200, true, o); orchardJobs(S, w, o); } },
    animal:  { e: '🐔', n: 'Animal caretaker', wage: 16, d: 'Fills the feeder and bowl, collects eggs, washes and plays with the animals.', outfit: '#6fa86a',
      find: (S, w, o) => animalJobs(S, w, o) },
    clean:   { e: '🧹', n: 'House cleaner', wage: 14, d: 'Keeps the house clean.', outfit: '#6aa5d9',
      find: (S, w, o) => cleanJobs(S, w, 97, o) },
    cook:    { e: '🍳', n: 'Cook', wage: 22, d: 'Cooks dishes from the food in your storage and keeps a few of each ready.', outfit: '#f2f2f2',
      find: (S, w, o) => cookJobs(S, w, o) },
    builder: { e: '🔨', n: 'Builder and maintenance', wage: 24, d: 'Gathers wood, stone and other materials, and keeps the house and animal bowls in order.', outfit: '#c9772f',
      find: (S, w, o) => { gatherJobs(S, w, o); cleanJobs(S, w, 70, o, 40); if (S.yard.feed < 8) o.push(task('fillFeed', 0, undefined, 'Filling the feeder', 60, S, w)); } },
    helper:  { e: '🧺', n: 'Household helper', wage: 12, d: 'A bit of everything: tidying, watering thirsty plants, filling animal bowls.', outfit: '#b08cd6',
      find: (S, w, o) => { cleanJobs(S, w, 65, o, 45); plotJobs(S, w, i => true, false, o.length ? [] : o); const keep = o.filter(t => t && (t.type === 'water' || t.type === 'tidyUp')); o.length = 0; o.push(...keep); if (S.yard.feed < 6) o.push(task('fillFeed', 0, undefined, 'Filling the feeder', 55, S, w)); if (S.yard.water < 30) o.push(task('fillWater', 0, undefined, 'Filling the water bowl', 55, S, w)); } },
    nanny:   { e: '🧸', n: 'Childcare assistant', wage: 26, d: 'Feeds, bathes, plays with, teaches and puts the children to bed.', outfit: '#f0a35e',
      find: (S, w, o, bedtime) => kidJobs(S, w, o, bedtime || (() => false)) }
  };

  /* what a worker could do now, best first. Targets another worker has already taken are left out. */
  function find(S, who, taken, bedtime) {
    const out = []; JOBS[who.job].find(S, who, out, bedtime);
    return out.filter(t => t && !taken.has(t.key)).map(t => { if (who.last && who.last[t.key] > S.time - 180) t.score -= 40; return t; }).sort((a, b) => b.score - a.score);
  }

  /* where each job is based: a post at its workplace, where its worker starts the shift and rests afterwards, and the area it covers */
  const POSTS = {
    farm:    { n: 'the vegetable field', at: () => ({ x: 2.2, z: -5.6, face: Math.PI / 2 }) },
    garden:  { n: 'the flower beds', at: () => { const b = D.bedPos(0); return { x: b.x - 1.6, z: b.z, face: Math.PI / 2 }; } },
    animal:  { n: 'the animal yard', at: () => ({ x: -10.5, z: 5.2, face: Math.PI }) },
    clean:   { n: 'the house', at: () => ({ x: -6, z: -4.6, face: 0 }) },
    helper:  { n: 'the house', at: () => ({ x: -4.6, z: -4.6, face: 0 }) },
    cook:    { n: 'the kitchen', at: () => ({ x: -3, z: -6.6, face: Math.PI }) },
    nanny:   { n: 'the living room', at: () => ({ x: -8, z: -6, face: Math.PI / 2 }) },
    builder: { n: 'the building site', at: () => ({ x: D.grid.x0 + 24, z: D.grid.z0 - 1.2, face: 0 }) }
  };
  /* a spot nobody is standing in: the post, nudged aside for a second worker of the same kind */
  function post(S, who) {
    const P = POSTS[who.job], a = P.at(), n = (S.staff || []).filter(w => w.job === who.job && w.id < who.id).length, c = { x: a.x + n * 1.1, z: a.z, face: a.face };
    return LG.nav.blocked(c.x, c.z, 0) ? { x: a.x, z: a.z, face: a.face } : c;
  }

  LG.chores = { as, task, find, stillOk, perform, JOBS, seedFor, aim, facing, moving, rounds: roundsFor, STATIONS, POSTS, post };
})();
