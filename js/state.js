/* Save structure: creation, validation, migration, persistence. */
(function (LG) {
  'use strict';
  const D = LG.data, ID = D.identity, VERSION = 3;
  const KEY = 'our-garden-v3', BACKUP = KEY + '-backup', MANUAL = KEY + '-manual';
  const cleanBuffs = b => { const o = {}; if (b && typeof b === 'object') for (const k in D.buffs) { const v = Number(b[k]); if (v > 0 && isFinite(v)) o[k] = Math.min(v, D.buffs[k].min * 2); } return o; };
  const num = (v, max) => Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0;
  function cleanLarder(S) {
    const mm = {}, raw = S.machines && typeof S.machines === 'object' ? S.machines : {};
    for (const b of S.build) {
      const kind = D.furn[b.p] && D.furn[b.p].machine, m = raw[b.id]; if (!kind || !m || typeof m !== 'object') continue;
      mm[b.id] = { prog: num(m.prog, 5000), out: Math.floor(num(m.out, 6)), left: num(m.left, 5000), done: m.done === true, job: ['cheese', 'jam', 'cloth'].includes(m.job) ? m.job : '', food: Math.floor(num(m.food, 12)),
        fish: Array.isArray(m.fish) ? m.fish.filter(k => Object.prototype.hasOwnProperty.call(D.fishes, k)).slice(0, D.furn[b.p].slots || 0) : [] };
    }
    S.machines = mm;
    const dex = {}; for (const k in D.fishes) if (S.fishdex && S.fishdex[k] > 0) dex[k] = Math.floor(num(S.fishdex[k], 99999)); S.fishdex = dex;
    const ft = S.fishtrade || {}; S.fishtrade = { day: Math.floor(num(ft.day, 1e6)), want: Object.prototype.hasOwnProperty.call(D.fishes, ft.want) ? ft.want : '' };
    const f = S.fest || {}; S.fest = { day: Math.floor(num(f.day, 1e6)), place: Math.floor(num(f.place, 4)), item: typeof f.item === 'string' ? f.item.slice(0, 24) : '' };
  }
  const zero = (obj, over = {}) => Object.assign(Object.fromEntries(Object.keys(obj).map(k => [k, 0])), over);

  const MAX_PLAYERS = 6, EXTRA = ['p3', 'p4', 'p5', 'p6'], HOME = { x: -6, z: -2.5 };
  /* every character in the world, the couple first */
  const members = S => ['p1', 'p2', ...EXTRA].filter(id => S.chars[id]);
  const character = (id, x, z) => ({ id, name: '', pronouns: 'they', appearance: { ...ID.looks[id] }, voice: { pitch: 1, rate: 1, enabled: true },
    x, z, y: 0, rot: 0, alive: true, away: false, hunger: 80, thirst: 80, energy: 85, hygiene: 85, social: 70, happiness: 72, health: 100, pace: 1,
    creativity: 60, temper: 0, buffs: {}, act: null, depressed: false, lowMood: 0, goodMood: 0, thought: '' });

  function create(difficulty = 'normal', seed = (Date.now() >>> 0)) {
    return {
      version: VERSION, player: 'p1', chosen: false, seed, difficulty: D.difficulty[difficulty] ? difficulty : 'normal',
      time: 420, weather: { type: 'sunny', left: 240 }, coins: 40,
      garden: '', chars: { p1: character('p1', -6, -2.5), p2: character('p2', -9.8, -11.2) },
      rel: { love: 55, affection: 55, trust: 60, harmony: 70, argument: false, apartFor: 0, memories: [], log: [], cool: {}, recent: [] },
      food: zero({ ...D.crops, meal: 0, bread: 0, egg: 0, fish: 0, berries: 0, mushroom: 0, milk: 0, honey: 0, chickenmeat: 0, duckmeat: 0, ...D.dishes, cheese: 0, jam: 0, ...D.fishes, ...D.fruits }, { bread: 3, meal: 1 }),
      seeds: zero({ ...D.crops, ...D.fruits }, { carrot: 4, tomato: 2, sunflower: 1, potato: 1 }),
      supplies: zero({ petfood: 0, ...D.supplies }, { petfood: 4, remedy: 2, compost: 1, animalmed: 1 }),
      materials: zero(D.materials, { wood: 12, stone: 6 }), furniture: zero(D.furn), wardrobe: zero(D.clothes), general: zero(D.general),
      wear: { p1: { top: null, hat: null, shoes: null }, p2: { top: null, hat: null, shoes: null } },
      unlocks: { orchard: false, flowers: false }, orchard: Array.from({ length: D.ORCHARD }, emptyTree), beds: Array.from({ length: D.BEDS }, () => emptyPlot()),
      nodes: D.nodes.map(() => 0), build: [], nextBuild: 1, kids: [], nextKid: 1, preg: 0, pregLen: 0, carrier: null, labor: 0, pn: { craving: '', since: 0, care: 50, bump: 0, met: 0, unmet: 0, nauseaDay: -1, rub: -1e9, talk: -1e9, month: 1, post: 0, who: '' }, traded: { day: 0, list: [] }, revision: 0, focus: 'balanced', items: [], machines: {}, fishdex: {}, fishtrade: { day: 0, want: '' }, fest: { day: 0, place: 0, item: '' },
      plots: Array.from({ length: D.START_PLOTS }, () => emptyPlot()), gplots: {}, staff: [], nextStaff: 1, staffPay: 0, maxPlayers: 1, seats: {},
      bushes: D.bushes.map(() => 0), // game time at which each bush is ripe again
      pets: [], nextPet: 1, slaughtered: 0, yard: { feed: 0, water: 60, clean: 100 },
      house: { clean: 90, wall: 0, floors: D.rooms.map(() => 0), tint: zero(Object.fromEntries(D.tintable.map(k => [k, 0]))) },
      bridges: D.bridges.map(() => false),
      chores: { day: 1, done: {}, last: null },
      selectedSeed: 'carrot', aidDay: 0,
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
    if (!raw || typeof raw !== 'object' || raw.version !== VERSION || !raw.chars || !Array.isArray(raw.plots)) throw new Error('Not an Our Garden save');
    const tpl = create('normal', 1), S = conform(tpl, raw), c = LG.clamp;
    if (!D.difficulty[S.difficulty]) S.difficulty = 'normal';
    if (S.player !== 'p2') S.player = 'p1';
    if (!D.weather[S.weather.type]) S.weather = tpl.weather;
    S.time = Math.max(0, S.time);
    S.coins = count(S.coins);
    for (const bag of ['food', 'seeds', 'supplies', 'materials', 'furniture', 'wardrobe', 'general']) for (const k in S[bag]) S[bag][k] = count(S[bag][k]);
    /* housemates: the third to sixth human player, each with a character of their own */
    S.maxPlayers = Math.max(1, Math.min(MAX_PLAYERS, Math.floor(Number.isFinite(S.maxPlayers) ? S.maxPlayers : 1)));
    for (const id of EXTRA) {
      const rc = raw.chars[id];
      if (rc && typeof rc === 'object' && !Array.isArray(rc)) { S.chars[id] = conform(character(id, HOME.x, HOME.z), rc); S.wear[id] = conform({ top: null, hat: null, shoes: null }, raw.wear && raw.wear[id]); }
      else { delete S.chars[id]; delete S.wear[id]; }
    }
    { const seats = {}, rs = raw.seats && typeof raw.seats === 'object' && !Array.isArray(raw.seats) ? raw.seats : {};
      for (const t of Object.keys(rs).slice(0, 12)) if (/^[a-z0-9]{4,12}$/.test(t) && typeof rs[t] === 'string' && S.chars[rs[t]] && !Object.values(seats).includes(rs[t])) seats[t] = rs[t];
      S.seats = seats; }
    for (const id of members(S)) {
      const p = S.chars[id];
      for (const k of ['hunger', 'thirst', 'energy', 'hygiene', 'social', 'happiness', 'health', 'creativity', 'temper']) p[k] = c(p[k]);
      p.buffs = cleanBuffs(p.buffs);
      p.x = c(p.x, D.bounds.x0, D.bounds.x1); p.z = c(p.z, D.bounds.z0, D.bounds.z1); p.y = c(p.y, 0, (D.grid.levels - 1) * D.grid.storey);
      p.act = options.live ? liveAct(raw.chars[id] && raw.chars[id].act) : null;
      cleanIdentity(p, id);
    }
    S.garden = cleanName(S.garden, ID.GARDEN_MAX);
    distinct(S);
    for (const k of ['love', 'affection', 'trust', 'harmony']) S.rel[k] = c(S.rel[k]);
    S.rel.memories = S.rel.memories.filter(m => m && typeof m.t === 'string').slice(-60);
    S.rel.log = S.rel.log.filter(m => m && typeof m.t === 'string').slice(-30);
    S.plots = S.plots.slice(0, D.MAX_PLOTS).map(cleanPlot);
    while (S.plots.length < D.START_PLOTS) S.plots.push(emptyPlot());
    S.pets = S.pets.filter(p => p && D.pets[p.type]).slice(0, D.MAX_PETS).map(p => {
      const q = conform(newPet(tpl, p.type), p); q.age = Number.isFinite(p.age) ? Math.max(0, p.age) : D.petGrow.adult; // animals from older saves are grown
      q.acc = p.acc === 'collar' || p.acc === 'bow' ? p.acc : null; q.sick = p.sick === true;
      for (const k of ['hunger', 'thirst', 'happiness', 'health', 'energy', 'affection', 'clean']) q[k] = c(q[k]);
      return q;
    });
    S.beds = tpl.beds.map((_, i) => cleanPlot(S.beds[i]));
    S.orchard = tpl.orchard.map((_, i) => { const t = conform(emptyTree(), S.orchard[i]); if (!Object.prototype.hasOwnProperty.call(D.fruits, t.kind)) return emptyTree(); t.water = c(t.water); t.age = Math.max(0, t.age); t.fruit = Math.max(0, t.fruit); return t; });
    S.nodes = D.nodes.map((_, i) => Number.isFinite(S.nodes[i]) ? Math.max(0, S.nodes[i]) : 0);
    const int = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
    S.build = S.build.filter(b => b && (has(D.pieces, b.p) || has(D.furn, b.p)) && Number.isInteger(b.id) && int(b.i, D.grid.cols + 1) && int(b.j, D.grid.rows + 1) && int(b.lv, D.grid.levels) && ['', 'n', 'w'].includes(b.e)).slice(0, 600).map(b => ({ id: b.id, p: b.p, i: b.i, j: b.j, lv: b.lv, e: b.e }));
    S.nextBuild = Math.max(S.nextBuild, ...S.build.map(b => b.id + 1), 1);
    { const raw = S.gplots && typeof S.gplots === 'object' ? S.gplots : {}; S.gplots = {}; for (const b of S.build) if (b.p === 'planter') S.gplots[b.id] = cleanPlot(raw[b.id]); }
    cleanLarder(S);
    { const seen = new Set(), raw = Array.isArray(S.items) ? S.items : [];
      S.items = raw.filter(o => o && typeof o === 'object' && Number.isInteger(o.id) && !seen.has(o.id) && seen.add(o.id) && Object.prototype.hasOwnProperty.call(D.indoor, o.p) && Number.isFinite(o.x) && Number.isFinite(o.z) && Number.isInteger(o.lv) && o.lv >= 0 && o.lv < D.grid.levels)
        .slice(0, 120).map(o => ({ id: o.id, p: o.p, x: Math.round(o.x * 4) / 4, z: Math.round(o.z * 4) / 4, lv: o.lv, r: Number.isInteger(o.r) ? ((o.r % 4) + 4) % 4 : 0 }));
      S.nextBuild = Math.max(S.nextBuild, ...S.items.map(o => o.id + 1)); }
    if (!Object.prototype.hasOwnProperty.call(D.focus, S.focus)) S.focus = 'balanced';
    for (const id of members(S)) for (const slot in S.wear[id]) { const k = S.wear[id][slot]; if (!has(D.clothes, k) || D.clothes[k].slot !== slot) S.wear[id][slot] = null; }
    S.kids = S.kids.filter(k => k && Number.isInteger(k.id) && typeof k.name === 'string').slice(0, 8).map(k => {
      const q = conform({ id: k.id, name: '', girl: false, age: 0, x: -8.7, z: -12.9, rot: 0, hunger: 80, energy: 80, hygiene: 80, happiness: 80, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -8.7, tz: -12.9, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0, carry: '', carryT: 0, sib: {} }, k);
      q.name = q.name.slice(0, 16); for (const n of ['hunger', 'energy', 'hygiene', 'happiness', 'health', 'learning', 'bond1', 'bond2']) q[n] = c(q[n]);
      q.x = c(q.x, D.bounds.x0, D.bounds.x1); q.z = c(q.z, D.bounds.z0, D.bounds.z1);
      for (const n of ['bed', 'cd', 'cn', 'bedWarn']) q[n] = Number.isInteger(q[n]) && q[n] > 0 ? Math.min(q[n], 1e9) : 0;
      q.tucked = q.tucked ? 1 : 0; q.y = c(Number(q.y) || 0, 0, D.grid.storey * D.grid.levels);
      q.carry = typeof q.carry === 'string' && /^p[1-6]$/.test(q.carry) && S.chars[q.carry] ? q.carry : ''; q.carryT = Number.isFinite(q.carryT) ? c(q.carryT, 0, 1e6) : 0;
      q.age = Number.isFinite(q.age) ? c(q.age, 0, 1e7) : 0;
      { const sib = {}; if (q.sib && typeof q.sib === 'object' && !Array.isArray(q.sib)) for (const id of Object.keys(q.sib).slice(0, 16)) if (/^\d{1,9}$/.test(id) && Number.isFinite(q.sib[id])) sib[id] = c(q.sib[id]); q.sib = sib; }
      if (!['idle', 'play', 'sad', 'sleep', 'tobed', 'carried'].includes(q.mode) || q.mode === 'carried' && !q.carry) q.mode = 'idle';
      q.path = Array.isArray(k.path) ? k.path.filter(t => t && Number.isFinite(t.x) && Number.isFinite(t.z)).slice(0, 100) : [];
      return q;
    });
    { const JOBS = LG.chores ? Object.keys(LG.chores.JOBS) : ['farm', 'garden', 'animal', 'clean', 'cook', 'builder', 'helper', 'nanny'], num = (v, lo, hi, d) => Number.isFinite(v) ? c(v, lo, hi) : d;
      S.staff = (Array.isArray(S.staff) ? S.staff : []).filter(w => w && Number.isInteger(w.id) && JOBS.includes(w.job)).slice(0, 6).map(w => {
        const look = w.look && typeof w.look === 'object' ? w.look : {}, hex = (v, d) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d;
        return { id: w.id, name: cleanName(w.name, 16) || 'Helper', girl: !!w.girl, job: w.job, look: { skin: hex(look.skin, '#d9a47a'), hair: hex(look.hair, '#2b1b17'), style: look.style === 'ponytail' ? 'ponytail' : 'short' },
          x: num(w.x, D.bounds.x0, D.bounds.x1, -6), z: num(w.z, D.bounds.z0, D.bounds.z1, -1.4), y: 0, rot: num(w.rot, -7, 7, 0), shift: [0, 1, 2].includes(w.shift) ? w.shift : 1, wage: num(Math.round(w.wage), 1, 99, 12),
          skill: Math.round(num(w.skill, 0, 3, 0)), xp: Math.round(num(w.xp, 0, 1e6, 0)), mood: num(w.mood, 0, 100, 70), unpaid: Math.round(num(w.unpaid, 0, 3, 0)), mode: 'off', doing: '', since: Math.round(num(w.since, 0, 1e6, 0)), path: [], timer: 0, wait: 0 };
      });
      S.nextStaff = Math.max(Number.isInteger(S.nextStaff) ? S.nextStaff : 1, ...S.staff.map(w => w.id + 1), 1); S.staffPay = Number.isInteger(S.staffPay) ? Math.max(0, S.staffPay) : 0; }
    S.nextKid = Math.max(S.nextKid, ...S.kids.map(k => k.id + 1), 1); S.preg = Number.isFinite(S.preg) ? c(S.preg, 0, 1e6) : 0;
    S.pregLen = S.preg > 0 ? (Number.isFinite(S.pregLen) && S.pregLen >= S.preg ? c(S.pregLen, 1, 1e6) : Math.max(S.preg, 4320)) : 0; /* a pregnancy from before the nine-month rules keeps its old length */
    S.labor = Number.isFinite(S.labor) ? c(S.labor, 0, 1e6) : 0;
    S.carrier = S.preg > 0 || S.labor > 0 ? (S.carrier === 'p1' || S.carrier === 'p2' ? S.carrier : 'p2') : null; /* the carrier is kept through labour too */
    { const pn = S.pn && typeof S.pn === 'object' ? S.pn : {}, num = (v, lo, hi, d) => Number.isFinite(v) ? c(v, lo, hi) : d;
      S.pn = { craving: typeof pn.craving === 'string' && has(S.food, pn.craving) ? pn.craving : '', since: num(pn.since, -1e9, 1e12, 0), care: num(pn.care, 0, 100, 50), bump: Math.round(num(pn.bump, 0, 10, 0)), met: Math.round(num(pn.met, 0, 1e6, 0)), unmet: Math.round(num(pn.unmet, 0, 1e6, 0)),
        nauseaDay: Math.round(num(pn.nauseaDay, -1, 1e9, -1)), rub: num(pn.rub, -1e9, 1e12, -1e9), talk: num(pn.talk, -1e9, 1e12, -1e9), month: Math.round(num(pn.month, 1, 9, 1)), post: num(pn.post, 0, 1e5, 0), who: pn.who === 'p1' || pn.who === 'p2' ? pn.who : '' };
      if (!S.pn.who) S.pn.post = 0; }
    if (!Array.isArray(S.traded.list)) S.traded = { day: 0, list: [] };
    S.nextPet = Math.max(S.nextPet, ...S.pets.map(p => p.id + 1), 1);
    if (!D.crops[S.selectedSeed]) S.selectedSeed = 'carrot';
    S.yard.feed = c(S.yard.feed, 0, 20); S.yard.water = c(S.yard.water); S.yard.clean = Number.isFinite(S.yard.clean) ? c(S.yard.clean) : 100;
    S.house.clean = c(S.house.clean);
    const pick = (v, list) => Number.isInteger(v) && v >= 0 && v < list.length ? v : 0;
    S.house.wall = pick(S.house.wall, D.paints.wall);
    S.house.floors = D.rooms.map((_, i) => pick(S.house.floors[i], D.paints.floor));
    for (const k in S.house.tint) S.house.tint[k] = pick(S.house.tint[k], D.paints.furn);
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
      x: -10.5 + (id % 5 - 2) * 1.2, z: 9, rot: 0, mode: 'idle', tx: -10.5, tz: 9, timer: 0, egg: 0, hasEgg: false, found: 0, age: 0, sick: false };
  }

  /* ---------- who the two adults are ---------- */
  const OTHER = { p1: 'p2', p2: 'p1' }, FALLBACK = { p1: 'Player 1', p2: 'Player 2', p3: 'Player 3', p4: 'Player 4', p5: 'Player 5', p6: 'Player 6' };
  /* names are shown in menus and spoken lines: no control characters, markup, quotes or colons */
  const cleanName = (v, max = ID.NAME_MAX) => typeof v === 'string' ? Array.from(v.replace(/[\u0000-\u001f\u007f<>:"“”]/g, '').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trim() : '';
  const colour = (v, d) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d;
  const within = (v, a, b, d) => Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d;
  function cleanIdentity(p, id) {
    const look = ID.looks[id], a = p.appearance || {}, v = p.voice || {};
    p.id = id; p.name = cleanName(p.name);
    if (!has(ID.pronouns, p.pronouns)) p.pronouns = 'they';
    p.appearance = { skinTone: colour(a.skinTone, look.skinTone), hairStyle: has(ID.hairStyles, a.hairStyle) ? a.hairStyle : look.hairStyle, hairColor: colour(a.hairColor, look.hairColor), outfitColor: colour(a.outfitColor, look.outfitColor) };
    p.voice = { pitch: within(v.pitch, 0.5, 1.9, 1), rate: within(v.rate, 0.7, 1.4, 1), enabled: v.enabled !== false };
  }
  const nameOf = (S, id) => S.chars[id].name || FALLBACK[id];
  /* two people with one name could not be told apart */
  function distinct(S) {
    const seen = new Set();
    for (const id of members(S)) { let n = nameOf(S, id); if (seen.has(n.toLowerCase())) { n = cleanName(n, ID.NAME_MAX - 2) + ' ' + id.slice(1); S.chars[id].name = n; } seen.add(n.toLowerCase()); }
  }
  /* change any part of somebody's identity; whatever is left out stays as it was */
  function setIdentity(S, who, data) {
    if (!has(FALLBACK, who) || !S.chars[who] || !data || typeof data !== 'object') return { ok: false, msg: 'Nobody to change' };
    const p = S.chars[who], obj = v => v && typeof v === 'object' ? v : {};
    if (typeof data.name === 'string') p.name = data.name;
    if (data.pronouns !== undefined) p.pronouns = data.pronouns;
    p.appearance = { ...p.appearance, ...obj(data.appearance) };
    p.voice = { ...p.voice, ...obj(data.voice) };
    cleanIdentity(p, who); distinct(S); S.revision = (S.revision || 0) + 1;
    return { ok: true, msg: 'Saved ' + nameOf(S, who) };
  }
  /* a human joins beyond the couple: a new character in the house, wearing nothing special, named Player N until they choose */
  function addMember(S) {
    const id = EXTRA.find(k => !S.chars[k]); if (!id || members(S).length >= S.maxPlayers) return null;
    const n = members(S).length;
    S.chars[id] = character(id, HOME.x + 0.9 * (n - 2), HOME.z + 0.4); S.wear[id] = { top: null, hat: null, shoes: null };
    S.revision = (S.revision || 0) + 1; return id;
  }
  function removeMember(S, id) {
    if (!EXTRA.includes(id) || !S.chars[id]) return false;
    LG.actions.stop(S, id); delete S.chars[id]; delete S.wear[id];
    for (const t in S.seats) if (S.seats[t] === id) delete S.seats[t];
    S.revision = (S.revision || 0) + 1; return true;
  }
  function setGarden(S, name) { S.garden = cleanName(name, ID.GARDEN_MAX); S.revision = (S.revision || 0) + 1; return { ok: true, msg: 'This is now ' + title(S) }; }
  const title = S => S.garden || ID.TITLE;
  const pron = (S, id) => ID.pronouns[S.chars[id].pronouns] || ID.pronouns.they;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  /* {actor} is whoever speaks or acts and {partner} the other one.
     {subj} {obj} {poss} {be} {has} are the partner's pronouns and verbs; a capital gives a capital. */
  function fill(S, text, actor) {
    const other = OTHER[actor];
    return String(text).replace(/\{(actor|partner|subj|obj|poss|be|has)\}/gi, (_, k) => {
      const key = k.toLowerCase(), v = key === 'actor' ? nameOf(S, actor) : key === 'partner' ? nameOf(S, other) : pron(S, other)[key];
      return k[0] !== key[0] ? cap(v) : v;
    });
  }
  Object.assign(LG, { members, name: nameOf, pron, fill, title, subj: (S, id) => pron(S, id).subj, obj: (S, id) => pron(S, id).obj, poss: (S, id) => pron(S, id).poss });

  const serialize = S => { S.savedAt = Date.now(); return JSON.stringify(S, (k, v) => k === 'quiet' || k === 'offline' || k === 'coop' ? undefined : v); };
  const parse = text => validate(JSON.parse(text), { live: true }); // a loaded game carries on with whatever each was doing

  /* Pick which of the two you play; the other one is run by the AI from then on. */
  function choose(S, who) {
    if (who !== 'p1' && who !== 'p2') return false;
    if (S.chosen && S.player !== who) for (const w of members(S)) LG.actions.stop(S, w);
    S.player = who; S.chosen = true;
    for (const w of members(S)) S.chars[w].thought = '';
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
    return { state: create(), source: 'new', problems };
  }

  LG.state = { MAX_PLAYERS, EXTRA, members, addMember, removeMember, emptyTree, liveAct, choose, setIdentity, setGarden, cleanName, VERSION, KEY, BACKUP, MANUAL, create, validate, save, load, parse, serialize, newPet, emptyPlot, resetPlot };
})(globalThis.LG = globalThis.LG || {});
