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
    return { type, target, extra, label, score, key: type + ':' + target, spot: { x: sp.x, z: sp.z, y: sp.y || 0 }, dur: d.dur === Infinity ? 20 : d.dur || 10 };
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
    for (const p of S.pets) {
      if (p.hasEgg) out.push(task('collect', p.id, undefined, 'Collecting an egg', 68, S, who));
      else if (p.clean < 40 && !D.pets[p.type].companion) out.push(task('washPet', p.id, undefined, 'Washing ' + p.name, 44, S, who));
      else if (p.happiness < 45 && !D.pets[p.type].companion) out.push(task('playPet', p.id, undefined, 'Playing with ' + p.name, 38, S, who));
    }
  }
  /* cleaning is a task of its own, since the game's cleaning action is timed rather than instant */
  defs().tidyUp = {
    label: 'Tidying the house', anim: 'garden', dur: 35, spot: () => Sp.tidy, check: (S, w, i, x) => S.house.clean > (x || 70) ? 'Tidy enough' : null,
    done: S => { S.house.clean = LG.clamp(S.house.clean + 45); S.chores.done.clean = true; }
  };
  const cleanJobs = (S, who, lim, out, score = 64) => { out.push(task('tidyUp', 0, lim, 'Tidying the house', score + (lim - S.house.clean) / 4, S, who)); };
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
      find: (S, w, o) => cleanJobs(S, w, 80, o) },
    cook:    { e: '🍳', n: 'Cook', wage: 22, d: 'Cooks dishes from the food in your storage and keeps a few of each ready.', outfit: '#f2f2f2',
      find: (S, w, o) => cookJobs(S, w, o) },
    builder: { e: '🔨', n: 'Builder and maintenance', wage: 24, d: 'Gathers wood, stone and other materials, and keeps the house and animal bowls in order.', outfit: '#c9772f',
      find: (S, w, o) => { gatherJobs(S, w, o); cleanJobs(S, w, 60, o, 40); if (S.yard.feed < 8) o.push(task('fillFeed', 0, undefined, 'Filling the feeder', 60, S, w)); } },
    helper:  { e: '🧺', n: 'Household helper', wage: 12, d: 'A bit of everything: tidying, watering thirsty plants, filling animal bowls.', outfit: '#b08cd6',
      find: (S, w, o) => { cleanJobs(S, w, 65, o, 45); plotJobs(S, w, i => true, false, o.length ? [] : o); const keep = o.filter(t => t && (t.type === 'water' || t.type === 'tidyUp')); o.length = 0; o.push(...keep); if (S.yard.feed < 6) o.push(task('fillFeed', 0, undefined, 'Filling the feeder', 55, S, w)); if (S.yard.water < 30) o.push(task('fillWater', 0, undefined, 'Filling the water bowl', 55, S, w)); } },
    nanny:   { e: '🧸', n: 'Childcare assistant', wage: 26, d: 'Feeds, bathes, plays with, teaches and puts the children to bed.', outfit: '#f0a35e',
      find: (S, w, o, bedtime) => kidJobs(S, w, o, bedtime || (() => false)) }
  };

  /* what a worker could do now, best first. Targets another worker has already taken are left out. */
  function find(S, who, taken, bedtime) {
    const out = []; JOBS[who.job].find(S, who, out, bedtime);
    return out.filter(t => t && !taken.has(t.key)).sort((a, b) => b.score - a.score);
  }

  LG.chores = { as, task, find, stillOk, perform, JOBS, seedFor };
})();
