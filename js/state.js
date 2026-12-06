/* Save structure: creation, validation, migration, persistence. */
(function (LG) {
  'use strict';
  const D = LG.data, VERSION = 2;
  const KEY = 'liqahs-garden-v2', BACKUP = KEY + '-backup', MANUAL = KEY + '-manual', V1 = 'liqahs-garden-v1';
  const zero = (obj, over = {}) => Object.assign(Object.fromEntries(Object.keys(obj).map(k => [k, 0])), over);

  const character = (x, z) => ({ x, z, y: 0, rot: 0, alive: true, hunger: 80, thirst: 80, energy: 85, hygiene: 85, social: 70, happiness: 72, health: 100,
    creativity: 60, temper: 0, act: null, depressed: false, lowMood: 0, goodMood: 0, thought: '' });

  function create(difficulty = 'normal', seed = (Date.now() >>> 0)) {
    return {
      version: VERSION, player: 'h', chosen: false, seed, difficulty: D.difficulty[difficulty] ? difficulty : 'normal',
      time: 420, weather: { type: 'sunny', left: 240 }, coins: 40,
      chars: { h: character(-6, -2.5), l: character(-9.8, -11.2) },
      rel: { love: 55, affection: 55, trust: 60, harmony: 70, argument: false, apartFor: 0, memories: [], log: [], cool: {}, recent: [] },
      food: zero({ ...D.crops, meal: 0, bread: 0, egg: 0, fish: 0, berries: 0, mushroom: 0, ...D.fruits }, { bread: 3, meal: 1 }),
      seeds: zero({ ...D.crops, ...D.fruits }, { carrot: 4, tomato: 2, sunflower: 1, potato: 1 }),
      supplies: zero({ petfood: 0, ...D.supplies }, { petfood: 4, remedy: 2, compost: 1 }),
      materials: zero(D.materials, { wood: 12, stone: 6 }), furniture: zero(D.furn), wardrobe: zero(D.clothes), general: zero(D.general),
      wear: { h: { top: null, hat: null, shoes: null }, l: { top: null, hat: null, shoes: null } },
      unlocks: { orchard: false, flowers: false }, orchard: Array.from({ length: D.ORCHARD }, emptyTree), beds: Array.from({ length: D.BEDS }, () => emptyPlot()),
      nodes: D.nodes.map(() => 0), build: [], nextBuild: 1, kids: [], nextKid: 1, preg: 0, traded: { day: 0, list: [] }, revision: 0,
      plots: Array.from({ length: D.START_PLOTS }, () => emptyPlot()),
      bushes: D.bushes.map(() => 0), // game time at which each bush is ripe again
      pets: [], nextPet: 1, yard: { feed: 0, water: 60 },
      house: { clean: 90, wall: 0, floors: D.rooms.map(() => 0), tint: zero(Object.fromEntries(D.tintable.map(k => [k, 0]))), decor: D.decorSpots.map(() => '') },
      bridges: D.bridges.map(() => false),
      chores: { day: 1, done: {}, last: null },
      selectedSeed: 'carrot', look: { scarf: false }, aidDay: 0,
      gameOver: null, savedAt: Date.now()
    };
  }
  /* soil '' means the ground's own soil; compost counts the crops it still feeds */
  function emptyPlot() { return { crop: null, growth: 0, water: 0, health: 100, dead: false, fert: false, soil: '', compost: 0, sick: '', immune: 0 }; }
  /* a plot between crops keeps its ground */
  function resetPlot(p, over) { const { soil, compost, immune } = p; return Object.assign(p, emptyPlot(), { soil, compost, immune }, over); }
  function cleanPlot(raw) {
    const q = conform(emptyPlot(), raw);
    if (!has(D.soils, q.soil)) q.soil = '';
    q.compost = Math.max(0, Math.min(3, Math.floor(q.compost))); q.immune = Math.max(0, q.immune);
    if (!has(D.crops, q.crop)) return Object.assign(emptyPlot(), { soil: q.soil, compost: q.compost, immune: q.immune });
    q.water = LG.clamp(q.water); q.health = LG.clamp(q.health); q.growth = Math.max(0, q.growth);
    if (!has(D.diseases, q.sick) || q.dead) q.sick = '';
    return q;
  }
  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  function emptyTree() { return { kind: null, age: 0, water: 0, fruit: 0 }; }

  /* Merge untrusted data onto a trusted template: wrong types and non-finite numbers fall back. */
  function conform(tpl, v) {
    if (typeof tpl === 'number') return Number.isFinite(v) ? v : tpl;
    if (typeof tpl === 'string') return typeof v === 'string' ? v : tpl;
    if (typeof tpl === 'boolean') return typeof v === 'boolean' ? v : tpl;
    if (tpl === null) return v === undefined ? null : v;
    if (Array.isArray(tpl)) return Array.isArray(v) ? v : tpl;
    const o = {};
    const src = v && typeof v === 'object' ? v : {};
    if (!Object.keys(tpl).length) return { ...src };
    for (const k in tpl) o[k] = conform(tpl[k], src[k]);
    return o;
  }
  const count = v => Number.isFinite(v) ? Math.max(0, Math.min(999999, Math.floor(v))) : 0;

  /* options.live keeps running activities (saves and multiplayer snapshots) */
  function validate(raw, options = {}) {
    if (!raw || typeof raw !== 'object' || raw.version !== VERSION || !raw.chars || !Array.isArray(raw.plots)) throw new Error('Not a Liqah’s Garden save');
    const tpl = create('normal', 1), S = conform(tpl, raw), c = LG.clamp;
    if (!D.difficulty[S.difficulty]) S.difficulty = 'normal';
    if (S.player !== 'l') S.player = 'h';
    if (!D.weather[S.weather.type]) S.weather = tpl.weather;
    S.time = Math.max(0, S.time);
    S.coins = count(S.coins);
    for (const bag of ['food', 'seeds', 'supplies', 'materials', 'furniture', 'wardrobe', 'general']) for (const k in S[bag]) S[bag][k] = count(S[bag][k]);
    for (const id of ['h', 'l']) {
      const p = S.chars[id];
      for (const k of ['hunger', 'thirst', 'energy', 'hygiene', 'social', 'happiness', 'health', 'creativity', 'temper']) p[k] = c(p[k]);
      p.x = c(p.x, D.bounds.x0, D.bounds.x1); p.z = c(p.z, D.bounds.z0, D.bounds.z1); p.y = c(p.y, 0, (D.grid.levels - 1) * D.grid.storey);
      p.act = options.live ? liveAct(raw.chars[id] && raw.chars[id].act) : null;
    }
    for (const k of ['love', 'affection', 'trust', 'harmony']) S.rel[k] = c(S.rel[k]);
    S.rel.memories = S.rel.memories.filter(m => m && typeof m.t === 'string').slice(-60);
    S.rel.log = S.rel.log.filter(m => m && typeof m.t === 'string').slice(-30);
    S.plots = S.plots.slice(0, D.MAX_PLOTS).map(cleanPlot);
    while (S.plots.length < D.START_PLOTS) S.plots.push(emptyPlot());
    S.pets = S.pets.filter(p => p && D.pets[p.type]).slice(0, D.MAX_PETS).map(p => {
      const q = conform(newPet(tpl, p.type), p); q.age = Number.isFinite(p.age) ? Math.max(0, p.age) : D.petGrow.adult; // animals from older saves are grown
      q.acc = p.acc === 'collar' || p.acc === 'bow' ? p.acc : null;
      for (const k of ['hunger', 'thirst', 'happiness', 'health', 'energy', 'affection', 'clean']) q[k] = c(q[k]);
      return q;
    });
    S.beds = tpl.beds.map((_, i) => cleanPlot(S.beds[i]));
    S.orchard = tpl.orchard.map((_, i) => { const t = conform(emptyTree(), S.orchard[i]); if (!Object.prototype.hasOwnProperty.call(D.fruits, t.kind)) return emptyTree(); t.water = c(t.water); t.age = Math.max(0, t.age); t.fruit = Math.max(0, t.fruit); return t; });
    S.nodes = D.nodes.map((_, i) => Number.isFinite(S.nodes[i]) ? Math.max(0, S.nodes[i]) : 0);
    const int = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
    S.build = S.build.filter(b => b && (has(D.pieces, b.p) || has(D.furn, b.p)) && Number.isInteger(b.id) && int(b.i, D.grid.cols + 1) && int(b.j, D.grid.rows + 1) && int(b.lv, D.grid.levels) && ['', 'n', 'w'].includes(b.e)).slice(0, 600).map(b => ({ id: b.id, p: b.p, i: b.i, j: b.j, lv: b.lv, e: b.e }));
    S.nextBuild = Math.max(S.nextBuild, ...S.build.map(b => b.id + 1), 1);
    for (const id of ['h', 'l']) for (const slot in S.wear[id]) { const k = S.wear[id][slot]; if (!has(D.clothes, k) || D.clothes[k].slot !== slot) S.wear[id][slot] = null; }
    S.kids = S.kids.filter(k => k && Number.isInteger(k.id) && typeof k.name === 'string').slice(0, 3).map(k => {
      const q = conform({ id: k.id, name: '', girl: false, age: 0, x: -8.7, z: -12.9, rot: 0, hunger: 80, energy: 80, hygiene: 80, happiness: 80, health: 100, learning: 0, bondH: 40, bondL: 40, mode: 'idle', tx: -8.7, tz: -12.9, timer: 0, doctor: 0 }, k);
      q.name = q.name.slice(0, 16); for (const n of ['hunger', 'energy', 'hygiene', 'happiness', 'health', 'learning', 'bondH', 'bondL']) q[n] = c(q[n]);
      q.x = c(q.x, D.bounds.x0, D.bounds.x1); q.z = c(q.z, D.bounds.z0, D.bounds.z1);
      q.path = Array.isArray(k.path) ? k.path.filter(t => t && Number.isFinite(t.x) && Number.isFinite(t.z)).slice(0, 100) : [];
      return q;
    });
    S.nextKid = Math.max(S.nextKid, ...S.kids.map(k => k.id + 1), 1); S.preg = Math.max(0, S.preg);
    if (!Array.isArray(S.traded.list)) S.traded = { day: 0, list: [] };
    S.nextPet = Math.max(S.nextPet, ...S.pets.map(p => p.id + 1), 1);
    if (!D.crops[S.selectedSeed]) S.selectedSeed = 'carrot';
    S.yard.feed = c(S.yard.feed, 0, 20); S.yard.water = c(S.yard.water);
    S.house.clean = c(S.house.clean);
    const pick = (v, list) => Number.isInteger(v) && v >= 0 && v < list.length ? v : 0;
    S.house.wall = pick(S.house.wall, D.paints.wall);
    S.house.floors = D.rooms.map((_, i) => pick(S.house.floors[i], D.paints.floor));
    for (const k in S.house.tint) S.house.tint[k] = pick(S.house.tint[k], D.paints.furn);
    S.house.decor = D.decorSpots.map((_, i) => D.decorKinds.includes(S.house.decor[i]) ? S.house.decor[i] : '');
    S.bridges = D.bridges.map((_, i) => S.bridges[i] === true);
    S.bushes = D.bushes.map((_, i) => Number.isFinite(S.bushes[i]) ? Math.max(0, S.bushes[i]) : 0);
    if (S.gameOver && typeof S.gameOver !== 'string') S.gameOver = null;
    return S;
  }

  function liveAct(a) {
    if (!a || typeof a !== 'object' || !Object.prototype.hasOwnProperty.call(LG.actions.defs, a.type) || (a.stage !== 'walk' && a.stage !== 'do')) return null;
    const path = Array.isArray(a.path) ? a.path.filter(q => q && Number.isFinite(q.x) && Number.isFinite(q.z)).slice(0, 200).map(q => Number.isFinite(q.y) ? { x: q.x, z: q.z, y: q.y } : { x: q.x, z: q.z }) : [];
    const o = { type: a.type, stage: a.stage, path, t: Number.isFinite(a.t) ? a.t : 0, target: a.target === undefined ? null : a.target, extra: typeof a.extra === 'string' ? a.extra : null,
      social: a.social === true, run: a.run === true, walked: Number.isFinite(a.walked) ? a.walked : 0 };
    if (Number.isFinite(a.face)) o.face = a.face;
    return o;
  }

  function newPet(S, type) {
    const id = S.nextPet++;
    return { id, type, name: D.pets[type].n + ' ' + id, hunger: 70, thirst: 70, happiness: 70, health: 100, energy: 80, affection: 30, clean: 90,
      x: -10.5 + (id % 5 - 2) * 1.2, z: 9, rot: 0, mode: 'idle', tx: -10.5, tz: 9, timer: 0, egg: 0, hasEgg: false, found: 0, age: 0 };
  }

  /* Bring a save from the original single-file game across. */
  function migrateV1(o) {
    const S = create('normal');
    S.coins = count(o.coins);
    for (const k of ['carrot', 'tomato', 'strawberry', 'sunflower']) {
      S.seeds[k] = count(o.seeds && o.seeds[k]);
      S.food[k] = count(o.crops && o.crops[k]);
    }
    const t = { carrot: 15, tomato: 25, strawberry: 35, sunflower: 30 };
    (o.plots || []).slice(0, D.START_PLOTS).forEach((p, i) => {
      if (p && D.crops[p.c]) S.plots[i] = Object.assign(emptyPlot(), { crop: p.c, growth: Math.min(1, (p.p || 0) / t[p.c]) * D.crops[p.c].grow, water: 70 });
    });
    if (Number.isFinite(o.hunger)) S.chars.h.hunger = LG.clamp(Math.max(40, o.hunger));
    if (Number.isFinite(o.joy)) S.chars.h.happiness = LG.clamp(Math.max(40, o.joy));
    (o.pets || []).forEach(p => { if (p && D.pets[p.k] && S.pets.length < D.MAX_PETS) S.pets.push(Object.assign(newPet(S, p.k), { age: D.petGrow.adult })); });
    return S;
  }

  const serialize = S => { S.savedAt = Date.now(); return JSON.stringify(S, (k, v) => k === 'quiet' || k === 'offline' || k === 'coop' ? undefined : v); };
  const parse = text => validate(JSON.parse(text), { live: true }); // a loaded game carries on with whatever each was doing

  /* Pick which of the two you play; the other one is run by the AI from then on. */
  function choose(S, who) {
    if (who !== 'h' && who !== 'l') return false;
    if (S.chosen && S.player !== who) for (const w of ['h', 'l']) LG.actions.stop(S, w);
    S.player = who; S.chosen = true;
    for (const w of ['h', 'l']) S.chars[w].thought = '';
    return true;
  }

  /* storage is injected (window.localStorage in the browser, a stub in tests) */
  function save(S, storage, key = KEY) {
    try {
      const next = serialize(S);
      parse(next); // never write something we could not read back
      const prev = storage.getItem(key);
      if (prev && key === KEY) { try { parse(prev); storage.setItem(BACKUP, prev); } catch (e) { /* keep older backup */ } }
      storage.setItem(key, next);
      return true;
    } catch (e) { return false; }
  }
  function load(storage) {
    const problems = [];
    for (const key of [KEY, BACKUP]) {
      try {
        const t = storage.getItem(key);
        if (t) return { state: parse(t), source: key === KEY ? 'save' : 'backup', problems };
      } catch (e) {
        problems.push(key + ': ' + e.message);
        try { storage.setItem(key + '-damaged', storage.getItem(key)); } catch (x) { /* storage full */ }
      }
    }
    try { const old = storage.getItem(V1); if (old) return { state: migrateV1(JSON.parse(old)), source: 'v1', problems }; }
    catch (e) { problems.push(V1 + ': ' + e.message); }
    return { state: create(), source: 'new', problems };
  }

  LG.state = { emptyTree, liveAct, choose, VERSION, KEY, BACKUP, MANUAL, V1, create, validate, migrateV1, save, load, parse, serialize, newPet, emptyPlot, resetPlot };
})(globalThis.LG = globalThis.LG || {});
