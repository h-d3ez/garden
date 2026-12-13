/* Phase 2 rules: cooking from recipes (stove or campfire) and the meal buffs. Pure logic: no DOM, no rendering. */
(function (LG) {
  'use strict';
  const D = LG.data, E = LG.economy, A = LG.actions, defs = A.defs, c = LG.clamp;
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

  /* ---------- buffs: minutes remaining, per character ---------- */
  const has = (p, k) => !!(p && p.buffs && p.buffs[k] > 0);
  function give(S, who, k) {
    const p = S.chars[who], b = D.buffs[k]; if (!p || !b) return false;
    if (!p.buffs) p.buffs = {};
    p.buffs[k] = b.min; return true;
  }
  function tick(S, m) {
    for (const id of LG.members(S)) {
      const p = S.chars[id]; if (!p || !p.buffs) continue;
      for (const k in p.buffs) { p.buffs[k] -= m; if (p.buffs[k] <= 0) delete p.buffs[k]; }
    }
  }

  /* ---------- recipes ---------- */
  const missing = (S, d) => Object.entries(d.need).filter(([k, n]) => (S.food[k] || 0) < n).map(([k, n]) => (n - (S.food[k] || 0)) + ' more ' + LG.item(k).n.toLowerCase());
  const canCook = (S, id) => own(D.dishes, id) && !missing(S, D.dishes[id]).length;
  /* every dish that could be cooked right now, best first */
  const cookable = S => Object.values(D.dishes).filter(d => canCook(S, d.id)).sort((a, b) => (b.food + b.joy) - (a.food + a.joy));
  const fireOut = S => S.weather.type === 'rain' || S.weather.type === 'storm';

  function checkCook(camp) {
    return (S, w, id) => {
      const d = D.dishes[id]; if (!own(D.dishes, id)) return 'Unknown recipe';
      if (!camp && d.where === 'camp') return d.n + ' needs a campfire';
      if (camp && fireOut(S)) return 'The campfire will not light in this weather';
      const m = missing(S, d); if (m.length) return 'Needs ' + m.join(', ');
      return !E.room(S, 'food') ? 'Food storage is full' : null;
    };
  }
  function finish(camp) {
    return (S, w, id) => {
      if (checkCook(camp)(S, w, id)) return;
      const d = D.dishes[id], p = S.chars[w];
      for (const k in d.need) E.take(S, 'food', k, d.need[k]);
      E.add(S, 'food', id);
      S.chores.done.cook = true; if (!camp) S.house.clean = c(S.house.clean - 3);
      p.creativity = c(p.creativity + 8); p.happiness = c(p.happiness + 3);
      LG.emit(S, 'toast', LG.name(S, w) + ' cooked ' + d.e + ' ' + d.n);
    };
  }
  Object.assign(defs, {
    cookAt: { label: 'Cooking at the stove', anim: 'build', dur: 30, spot: () => D.spots.counter, check: checkCook(false), done: finish(false) },
    campCook: { label: 'Cooking over the fire', anim: 'build', dur: 30, spot: () => D.spots.camp, check: checkCook(true), done: finish(true) }
  });

  /* eating a dish gives its buff */
  const eatDone = defs.eat.done;
  defs.eat.done = function (S, w, k) {
    const f = k && E.has(S, 'food', k) ? k : A.bestFood(S, w), before = f ? S.food[f] : 0;
    eatDone(S, w, k);
    if (f && D.dishes[f] && S.food[f] < before) give(S, w, D.dishes[f].buff);
  };


  /* ---------- artisan machines: hives, cheese press, preserve jars, loom ---------- */
  const G = D.grid;
  const piece = (S, id) => S.build.find(b => b.id === id);
  const kindOf = b => b && D.furn[b.p] && D.furn[b.p].machine;
  const mach = (S, b) => S.machines[b.id] || (S.machines[b.id] = { prog: 0, out: 0, left: 0, done: false, job: '', food: 0, fish: [] });
  const centre = b => ({ x: G.x0 + b.i * 2 + 1, z: G.z0 + b.j * 2 + 1 });
  /* a flower bed that is growing and past half way counts as blooming */
  function bloomNear(S, b) {
    const at = centre(b);
    return LG.allPlots(S).some(([i, q]) => q.crop && !q.dead && D.crops[q.crop].flower && q.growth >= D.crops[q.crop].grow * 0.5 && LG.dist(D.plotPos(i), at) <= 10);
  }
  const HONEY = 720, HIVE_MAX = 6;
  const JOBS = {
    cheese: { out: ['food', 'cheese'], mins: 480, label: 'Pressing cheese', take: S => S.food.milk >= 2 ? { food: { milk: 2 } } : null, lack: 'Needs 2 milk' },
    jam:    { out: ['food', 'jam'],    mins: 360, label: 'Preserving fruit', take: S => { const k = Object.keys(D.fruits).sort((a, b) => S.food[b] - S.food[a])[0]; return S.food[k] >= 2 ? { food: { [k]: 2 } } : null; }, lack: 'Needs 2 of the same fruit' },
    loom:   { out: ['materials', 'cloth'], mins: 480, label: 'Weaving cloth', take: S => S.materials.wool >= 2 ? { materials: { wool: 2 } } : S.materials.cotton >= 2 ? { materials: { cotton: 2 } } : null, lack: 'Needs 2 wool or 2 cotton' }
  };
  const JOBKEY = { cheese: 'cheese', jam: 'jam', loom: 'cloth' };
  function machines(S, m) {
    for (const id in S.machines) if (!piece(S, +id)) delete S.machines[id];
    for (const b of S.build) {
      const kind = kindOf(b); if (!kind) continue;
      const q = mach(S, b);
      if (kind === 'hive') { if (q.out < HIVE_MAX) { q.prog += m * (bloomNear(S, b) ? 2 : 1); while (q.prog >= HONEY && q.out < HIVE_MAX) { q.prog -= HONEY; q.out++; } if (q.out >= HIVE_MAX) q.prog = 0; } }
      else if (JOBS[kind] && q.job && !q.done) { q.left -= m; if (q.left <= 0) { q.left = 0; q.done = true; } }
    }
  }
  const tendCheck = (S, w, id) => {
    const b = piece(S, id), kind = kindOf(b); if (!kind || kind === 'pond') return 'That is no longer there';
    const q = mach(S, b);
    if (kind === 'hive') return q.out > 0 ? (E.room(S, 'food') ? null : 'Food storage is full') : 'No honey yet';
    if (kind === 'bowl') return S.supplies.petfood < 1 ? 'You need pet food' : q.food >= 8 ? 'The bowl is full' : null;
    const j = JOBS[kind];
    if (q.done) return E.room(S, j.out[0]) ? null : 'Storage is full';
    if (q.job) return 'Still working: about ' + Math.ceil(q.left / 60) + ' h left';
    return j.take(S) ? null : j.lack;
  };
  defs.tend = { label: 'Tending', anim: 'garden', dur: 10, spot: (S, w, id) => { const b = piece(S, id); return b ? LG.estate.beside(S, b) : null; }, check: tendCheck,
    done: (S, w, id) => {
      if (tendCheck(S, w, id)) return;
      const b = piece(S, id), kind = kindOf(b), q = mach(S, b), p = S.chars[w];
      if (kind === 'hive') { const n = q.out; q.out = 0; E.add(S, 'food', 'honey', n); LG.emit(S, 'toast', LG.name(S, w) + ' collected ' + n + ' 🍯'); }
      else if (kind === 'bowl') { E.take(S, 'supplies', 'petfood'); q.food += 4; }
      else {
        const j = JOBS[kind];
        if (q.done) { E.add(S, j.out[0], j.out[1]); q.done = false; q.job = ''; LG.emit(S, 'toast', LG.name(S, w) + ' collected ' + LG.item(j.out[1]).e + ' ' + LG.item(j.out[1]).n); }
        else { const t = j.take(S); for (const bag in t) for (const k in t[bag]) E.take(S, bag, k, t[bag][k]); q.job = JOBKEY[kind]; q.left = j.mins; q.done = false; }
      }
      p.creativity = c(p.creativity + 2);
    } };

  /* ---------- fishing ---------- */
  const inHours = (h, r) => !r || (h >= r[0] && h < r[1]) || (h + 24 >= r[0] && h + 24 < r[1]);
  function catchable(S, where) {
    const k = LG.clock(S), rain = S.weather.type === 'rain';
    return Object.values(D.fishes).filter(f => f.where === where && f.seasons.includes(k.season) && inHours(k.hour, f.hours) && (!f.rain || rain));
  }
  function pickFish(S, where) {
    const list = catchable(S, where); if (!list.length) return null;
    const wt = f => f.rare ? 0.3 : 1, total = list.reduce((a, f) => a + wt(f), 0); let r = LG.rand(S) * total;
    for (const f of list) { r -= wt(f); if (r <= 0) return f; }
    return list[list.length - 1];
  }
  const K = { where: 'lake' };
  /* the bite roll, species and bag; called by every fishing action */
  function angle(S, w) {
    const where = K.where;
    if (LG.rand(S) >= A.fishOdds(S) - (where === 'stream' ? 0.05 : 0)) { LG.emit(S, 'toast', 'Nothing was biting for ' + LG.name(S, w)); return; }
    const f = pickFish(S, where); if (!f) { LG.emit(S, 'toast', 'Nothing was biting for ' + LG.name(S, w)); return; }
    const n = E.add(S, 'food', f.id, !f.rare && LG.rand(S) < 0.25 ? 2 : 1);
    S.fishdex[f.id] = (S.fishdex[f.id] || 0) + n; S.chars[w].happiness = c(S.chars[w].happiness + (f.rare ? 9 : 5));
    LG.emit(S, 'toast', LG.name(S, w) + ' caught ' + n + ' ' + f.e + ' ' + f.n + (f.rare ? ' — a rare one!' : ''));
  }
  const streamSpot = (S, w) => D.streamSpots[w];
  defs.fishAt = Object.assign({}, defs.fish, {
    spot: (S, w, t) => t === 'stream' ? streamSpot(S, w) : defs.fish.spot(S, w),
    check: (S, w, t) => t !== 'lake' && t !== 'stream' ? 'Fish where?' : defs.fish.check(S, w),
    done: (S, w, t) => { K.where = t === 'stream' ? 'stream' : 'lake'; try { defs.fish.done(S, w); } finally { K.where = 'lake'; } }
  });

  /* ---------- the daily fish trader ---------- */
  function trader(S) {
    const day = LG.clock(S).day;
    if (S.fishtrade.day !== day) { const ids = Object.keys(D.fishes); S.fishtrade = { day, want: ids[Math.floor(LG.rand(S) * ids.length)] }; }
    return S.fishtrade;
  }
  const fishPrice = (S, k) => { const f = D.fishes[k]; return Math.round(f.sell * (k === trader(S).want ? D.fishPrices.wantBonus : f.rare ? D.fishPrices.rareBonus : 1)); };

  /* ---------- festivals on the last day of each season ---------- */
  function festival(S) {
    const k = LG.clock(S);
    if (((k.day - 1) % D.DAYS_PER_SEASON) + 1 !== D.DAYS_PER_SEASON) return null;
    const f = D.festivals[k.season];
    return Object.assign({ day: k.day, entered: S.fest.day === k.day, place: S.fest.day === k.day ? S.fest.place : 0 }, f);
  }
  const eligible = (S, f, k) => !!k && (f.cat === 'flower' ? D.crops[k] && D.crops[k].flower && S.food[k] > 0 : f.cat === 'harvest' ? (D.crops[k] && !D.crops[k].flower || D.fishes[k]) && S.food[k] > 0
    : f.cat === 'dish' ? D.dishes[k] && S.food[k] > 0 : f.cat === 'lantern' ? k === 'lantern' && S.general.lantern > 0 : false);
  const entries = (S, f) => (f.cat === 'lantern' ? ['lantern'] : Object.keys(S.food)).filter(k => eligible(S, f, k));
  function enter(S, k) {
    const f = festival(S); if (!f) return { ok: false, msg: 'There is no festival today' };
    if (f.entered) return { ok: false, msg: 'You have already entered today' };
    if (typeof k !== 'string' || !eligible(S, f, k)) return { ok: false, msg: 'That cannot be entered' };
    const it = LG.item(k), score = (it.sell || 0) + (D.dishes[k] ? D.dishes[k].food / 4 : 0) + LG.rand(S) * 8;
    if (f.cat === 'lantern') E.take(S, 'general', 'lantern'); else E.take(S, 'food', k);
    const rivals = [0, 1, 2].map(() => 12 + LG.rand(S) * 38), place = 1 + rivals.filter(r => r > score).length;
    S.fest = { day: f.day, place, item: k };
    const coins = place <= 3 ? f.coins[place - 1] : 5; S.coins += coins;
    let msg = it.e + ' ' + it.n + ' placed ' + ['', '1st', '2nd', '3rd', 'outside the ribbons'][place] + ' at the ' + f.n + ' and won 🪙' + coins + '.';
    if (place === 1) {
      E.add(S, 'furniture', f.trophy);
      if (f.prize.seeds) for (const sd in f.prize.seeds) E.add(S, 'seeds', sd, f.prize.seeds[sd]);
      if (f.prize.wardrobe) E.add(S, 'wardrobe', f.prize.wardrobe);
      msg += ' A trophy for the garden' + (f.prize.seeds ? ', rare seeds' : '') + (f.prize.wardrobe ? ' and a ' + LG.item(f.prize.wardrobe).n : '') + ' too!';
    }
    return { ok: true, msg };
  }

  /* ---------- commands: fish trader, fish display, festival ---------- */
  function command(S, who, a) {
    const ok = msg => ({ ok: true, msg }), no = msg => ({ ok: false, msg });
    if (a.op === 'sellfish') {
      if (!own(D.fishes, a.k) || !E.take(S, 'food', a.k)) return no('No such fish');
      const n = fishPrice(S, a.k); S.coins += n; return ok('The trader paid 🪙' + n + ' for the ' + D.fishes[a.k].n);
    }
    if (a.op === 'festival') return enter(S, a.k);
    if (a.op === 'stock' || a.op === 'unstock') {
      const b = Number.isInteger(a.id) && piece(S, a.id);
      if (!b || kindOf(b) !== 'pond' || !own(D.fishes, a.k)) return no('Nothing to put it in');
      const q = mach(S, b);
      if (a.op === 'stock') { if (q.fish.length >= D.furn[b.p].slots) return no('It is full'); if (!E.take(S, 'food', a.k)) return no('You have none'); q.fish.push(a.k); S.revision = (S.revision || 0) + 1; return ok(D.fishes[a.k].n + ' now swims here'); }
      const i = q.fish.indexOf(a.k); if (i < 0) return no('Not in there'); if (!E.add(S, 'food', a.k)) return no('Food storage is full');
      q.fish.splice(i, 1); S.revision = (S.revision || 0) + 1; return ok('Taken out');
    }
    return no('Unknown request');
  }

  /* ---------- companion dogs and cats ---------- */
  const night = S => { const h = LG.clock(S).hour; return h >= 21 || h < 6; };
  const rugs = S => S.build.filter(b => b.lv === 0 && D.furn[b.p] && D.furn[b.p].use === undefined && D.furn[b.p].soft && b.p === 'rug');
  const bowls = S => S.build.filter(b => b.lv === 0 && kindOf(b) === 'bowl');
  function goto(p, t, speed, m) {
    if (!p.cgoal || LG.dist(p.cgoal, t) > 1) { p.cgoal = { x: t.x, z: t.z }; p.cpath = LG.nav.path({ x: p.x, z: p.z, y: 0 }, { x: t.x, z: t.z }) || []; }
    let left = speed * D.PACE * m;
    while (left > 0 && p.cpath.length) {
      const n = p.cpath[0], dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz);
      if (d > 0.001) p.rot = Math.atan2(dx, dz);
      if (d <= left) { p.x = n.x; p.z = n.z; left -= d; p.cpath.shift(); } else { p.x += dx / d * left; p.z += dz / d * left; left = 0; }
    }
    return !p.cpath.length;
  }
  /* returns true when this pet is handled here (it follows, sleeps on a rug or eats at a bowl) */
  function companion(S, p, m) {
    if (Object.values(S.chars).some(q => q.act && q.act.target === p.id && /Pet|collect/.test(q.act.type))) return true;
    const h = m / 60, near = LG.members(S).map(i => S.chars[i]).filter(q => q.alive && !q.away && q.y < 0.5).sort((a, b) => LG.dist(a, p) - LG.dist(b, p))[0];
    const bowl = p.hunger < 55 && bowls(S).find(b => mach(S, b).food >= 1);
    const rug = (night(S) || p.energy < 25) && rugs(S)[0];
    let arrived;
    if (bowl) { const t = centre(bowl); arrived = goto(p, t, 1.4, m); p.mode = 'idle'; if (arrived || LG.dist(p, t) < 1) { const q = mach(S, bowl); q.food -= 1; p.hunger = c(p.hunger + 30); p.mode = 'eat'; p.timer = 8; } return true; }
    if (rug) { const t = centre(rug); arrived = goto(p, t, 1.4, m); p.mode = arrived || LG.dist(p, t) < 0.6 ? 'sleep' : 'idle'; p.timer = 10; return true; }
    if (!near) return false;
    if (LG.dist(p, near) > 1.8) { const a = p.id * 2.1, t = { x: near.x + Math.cos(a) * 1.2, z: near.z + Math.sin(a) * 1.2 }; goto(p, t, 1.8, m); p.mode = 'idle'; }
    else { p.cpath = []; p.cgoal = null; p.mode = 'idle'; }
    if (LG.dist(p, near) < 2.6) { near.social = c(near.social + h * 3); near.happiness = c(near.happiness + h * 1); p.affection = c(p.affection + h * 2); }
    p.timer = 10; return true;
  }

  function tickAll(S, m) { tick(S, m); machines(S, m); }
  Object.assign(K, { has, give, tick: tickAll, missing, canCook, cookable, fireOut, bloomNear, catchable, pickFish, angle, trader, fishPrice, festival, entries, eligible, enter, command, companion, JOBS, mach, piece, kindOf });
  LG.kitchen = K;
})(globalThis.LG = globalThis.LG || {});
