/* Rules for the wider world, trading, building and family. Pure logic: no DOM, no rendering. */
(function (LG) {
  'use strict';
  const D = LG.data, E = LG.economy, R = LG.rel, A = LG.actions, c = LG.clamp, defs = A.defs;
  const ok = msg => ({ ok: true, msg }), no = msg => ({ ok: false, msg });
  /* whose clothes: your own, or (for the host and solo play) anybody's; a guest never dresses another player */
  const dresses = (S, who, t) => (typeof t === 'string' && S.chars[t] && (t === who || who === S.player)) ? t : who;
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const gain = (p, d) => { for (const k in d) p[k] = c(p[k] + (k === 'energy' && d[k] < 0 ? d[k] * D.ENERGY.cost : d[k])); }; // one-off effort costs are eased by D.ENERGY.cost
  const bump = S => { S.revision = (S.revision || 0) + 1; };

  /* ---------- plots, beds and orchard ---------- */
  const plotAt = (S, i) => i >= 200 ? (S.gplots && Object.prototype.hasOwnProperty.call(S.gplots, i - 200) ? S.gplots[i - 200] : undefined) : i >= 100 ? (S.unlocks.flowers ? S.beds[i - 100] : undefined) : S.plots[i];
  const allPlots = S => [...S.plots.map((p, i) => [i, p]), ...(S.unlocks.flowers ? S.beds.map((p, i) => [i + 100, p]) : []), ...Object.keys(S.gplots || {}).map(k => [+k + 200, S.gplots[k]])];
  const tree = (S, i) => S.unlocks.orchard ? S.orchard[i] : undefined;
  const ripeTree = t => !!t && !!t.kind && t.age >= D.fruits[t.kind].grow && t.fruit >= D.fruits[t.kind].cycle;
  const treeSpot = i => { const p = D.orchardPos(i); return { x: p.x, z: p.z + 1.5, face: Math.PI }; };

  Object.assign(defs, {
    plantTree: { label: 'Planting a tree', anim: 'garden', dur: 30, spot: (S, w, i) => treeSpot(i),
      check: (S, w, i, k) => { const t = tree(S, i); if (!t) return 'Open the orchard first'; if (t.kind) return 'A tree already grows here'; if (!own(D.fruits, k) || !E.has(S, 'seeds', k)) return 'You need a sapling from the seed shop'; return null; },
      done: (S, w, i, k) => { const t = tree(S, i); if (t && !t.kind && E.take(S, 'seeds', k)) { Object.assign(t, { kind: k, age: 0, water: 80, fruit: 0 }); bump(S); gain(S.chars[w], { creativity: 6, energy: -5 }); LG.emit(S, 'toast', D.fruits[k].n + ' tree planted'); } } },
    waterTree: { label: 'Watering a tree', anim: 'garden', dur: 12, spot: (S, w, i) => treeSpot(i), check: (S, w, i) => { const t = tree(S, i); return !t || !t.kind ? 'No tree here' : t.water > 85 ? 'Already watered' : null; }, done: (S, w, i) => { const t = tree(S, i); if (t) t.water = 100; S.chores.done.water = true; } },
    pickTree: { label: 'Picking fruit', anim: 'garden', dur: 25, spot: (S, w, i) => treeSpot(i), check: (S, w, i) => !ripeTree(tree(S, i)) ? 'The fruit is not ready' : !E.room(S, 'food') ? 'Food storage is full' : null,
      done: (S, w, i) => { const t = tree(S, i); if (!ripeTree(t)) return; const f = D.fruits[t.kind], n = E.add(S, 'food', t.kind, f.yield); t.fruit = 0; bump(S); gain(S.chars[w], { energy: -4, happiness: 3 }); LG.emit(S, 'toast', 'You picked ' + n + ' ' + f.e); } },
    felltree: { label: 'Removing a tree', anim: 'build', dur: 30, spot: (S, w, i) => treeSpot(i), check: (S, w, i) => { const t = tree(S, i); return !t || !t.kind ? 'No tree here' : null; }, done: (S, w, i) => { const t = tree(S, i); if (!t || !t.kind) return; E.add(S, 'materials', 'wood', t.age >= D.fruits[t.kind].grow ? 8 : 2); Object.assign(t, { kind: null, age: 0, water: 0, fruit: 0 }); bump(S); } },
    fertilize: { label: 'Fertilizing', anim: 'garden', dur: 10, spot: (S, w, i) => { const p = D.plotPos(i); return { x: p.x, z: p.z + 0.95, face: Math.PI }; },
      check: (S, w, i) => { const p = plotAt(S, i); if (!p || !p.crop || p.dead) return 'Nothing growing'; if (p.fert) return 'Already fertilized'; return !E.has(S, 'supplies', 'fertilizer') ? 'You have no fertilizer' : null; },
      done: (S, w, i) => { const p = plotAt(S, i); if (p && p.crop && E.take(S, 'supplies', 'fertilizer')) { p.fert = true; bump(S); } } }
  });

  /* ---------- gathering ---------- */
  const nodeSpot = i => { const n = D.nodes[i]; return { x: n.sx, z: n.sz, face: Math.atan2(n.x - n.sx, n.z - n.sz) }; };
  function rare(S, k, odds) { if (LG.rand(S) < odds && E.add(S, 'general', k)) { LG.emit(S, 'toast', 'Rare find: ' + D.general[k].e + ' ' + D.general[k].n); R.remember(S, 'Found a ' + D.general[k].n.toLowerCase()); } }
  defs.gather = { label: 'Gathering', anim: 'build', dur: 35, spot: (S, w, i) => D.nodes[i] && nodeSpot(i),
    check: (S, w, i) => { const n = D.nodes[i]; if (!n) return 'Nothing there'; if (S.time < (S.nodes[i] || 0)) return 'It needs time to recover'; if (S.chars[w].energy < 12) return 'Too tired'; const bag = n.type === 'mushroom' ? 'food' : 'materials'; return !E.room(S, bag) ? 'Storage is full' : null; },
    done: (S, w, i) => { const n = D.nodes[i]; if (!n || S.time < S.nodes[i]) return; const p = S.chars[w], winter = LG.clock(S).season === 3; S.nodes[i] = S.time + D.nodeKinds[n.type].regrow; gain(p, { energy: -7, hygiene: -3, creativity: 3 }); bump(S);
      let msg;
      if (n.type === 'wood') { const q = E.add(S, 'materials', 'wood', 5 + (E.has(S, 'general', 'axe') ? 2 : 0)); msg = 'You collected ' + q + ' 🪵'; rare(S, 'acorn', 0.06); }
      else if (n.type === 'stone') { const q = E.add(S, 'materials', 'stone', 4 + (E.has(S, 'general', 'pickaxe') ? 2 : 0)); msg = 'You collected ' + q + ' 🪨'; if (LG.rand(S) < (E.has(S, 'general', 'pickaxe') ? 0.6 : 0.35)) msg += ' and ' + E.add(S, 'materials', 'iron', 1) + ' ⛓️'; rare(S, 'crystal', 0.06); }
      else if (n.type === 'sand') { msg = 'You collected ' + E.add(S, 'materials', 'sand', 4) + ' sand'; rare(S, 'relic', 0.05); }
      else if (n.type === 'ore') { msg = 'You mined ' + E.add(S, 'materials', 'iron', 3 + (E.has(S, 'general', 'pickaxe') ? 1 : 0)) + ' ⛓️ and ' + E.add(S, 'materials', 'stone', 2) + ' 🪨'; rare(S, 'crystal', 0.15); }
      else if (n.type === 'oldwood') { msg = 'You collected ' + E.add(S, 'materials', 'wood', 12 + (E.has(S, 'general', 'axe') ? 3 : 0)) + ' 🪵'; rare(S, 'acorn', 0.18); }
      else if (n.type === 'bloom') { const kinds = ['rose', 'tulip', 'lavender', 'daisy', 'lily'], k = kinds[Math.floor(LG.rand(S) * kinds.length)]; msg = 'You collected ' + E.add(S, 'seeds', k, 3) + ' ' + D.crops[k].n.toLowerCase() + ' seeds ' + D.crops[k].e; rare(S, 'feather', 0.1); }
      else { msg = 'You collected ' + E.add(S, 'food', 'mushroom', winter ? 1 : 3) + ' 🍄'; rare(S, 'feather', 0.08); }
      LG.emit(S, 'toast', msg); } };
  const baseFishDone = defs.fish.done;
  defs.fish.done = (...a) => { baseFishDone(...a); const S = a[0]; rare(S, 'pearl', 0.04); if (E.has(S, 'general', 'rod') && LG.rand(S) < 0.3 && E.add(S, 'food', 'fish')) LG.emit(S, 'toast', 'The fine rod caught a second fish 🐟'); };
  const baseForageDone = defs.forage.done;
  defs.forage.done = (...a) => { baseForageDone(...a); rare(a[0], 'feather', 0.04); };

  /* ---------- building ---------- */
  const G = D.grid;
  const slotOf = p => own(D.pieces, p) ? D.pieces[p].slot : own(D.furn, p) ? (D.furn[p].soft ? 'rug' : 'object') : null;
  /* a wall belongs to a cell edge: store every edge as the north ('n') or west ('w') side of a cell */
  const edgeOf = (i, j, side) => side === 1 ? { i: i + 1, j, e: 'w' } : side === 2 ? { i, j: j + 1, e: 'n' } : side === 3 ? { i, j, e: 'w' } : { i, j, e: 'n' };
  const cellAt = (x, z) => { const fx = (x - G.x0) / G.cell, fz = (z - G.z0) / G.cell, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= G.cols || j >= G.rows) return null;
    const u = fx - i - 0.5, v = fz - j - 0.5; return { i, j, side: Math.abs(u) > Math.abs(v) ? (u > 0 ? 1 : 3) : (v > 0 ? 2 : 0) }; };
  const at = (S, slot, i, j, lv, e) => S.build.find(b => b.i === i && b.j === j && b.lv === lv && slotOf(b.p) === slot && (slot !== 'edge' || b.e === e));
  const cellEdges = (S, i, j, lv) => [0, 1, 2, 3].map(s => { const q = edgeOf(i, j, s); return at(S, 'edge', q.i, q.j, lv, q.e); });
  function validSpot(S, p, i, j, lv, side) {
    const slot = slotOf(p);
    if (!slot) return 'Unknown piece';
    if (![i, j, lv, side].every(Number.isInteger) || i < 0 || j < 0 || i >= G.cols || j >= G.rows || lv < 0 || lv >= G.levels || side < 0 || side > 3) return 'Outside the building land';
    const q = slot === 'edge' ? edgeOf(i, j, side) : { i, j };
    if (at(S, slot, q.i, q.j, lv, q.e)) return 'Something is already there';
    if (lv > 0 && !cellEdges(S, i, j, lv - 1).some(Boolean)) return 'Upper floors need walls underneath';
    if (slot === 'roof' && !cellEdges(S, i, j, lv).some(Boolean)) return 'A roof needs a wall to rest on';
    const why = LG.estate.spotRule(S, p, i, j, lv); if (why) return why;
    if (slot === 'object' && lv === 0) { const x = G.x0 + i * 2 + 1, z = G.z0 + j * 2 + 1; if ([S.chars.p1, S.chars.p2].some(m => Math.abs(m.x - x) < 0.9 && Math.abs(m.z - z) < 0.9)) return 'Someone is standing there'; }
    if (S.build.length >= 600) return 'That is as much as this land can hold';
    return null;
  }
  const price = p => own(D.pieces, p) ? { bag: 'materials', cost: D.pieces[p].cost } : { bag: 'furniture', cost: { [p]: 1 } };
  const affords = (S, bag, cost) => Object.entries(cost).every(([k, n]) => (S[bag][k] || 0) >= n);
  const missing = (S, bag, cost) => Object.entries(cost).filter(([k, n]) => (S[bag][k] || 0) < n).map(([k, n]) => (n - (S[bag][k] || 0)) + ' more ' + LG.item(k).n.toLowerCase()).join(', ');
  const pay = (S, bag, cost) => Object.entries(cost).forEach(([k, n]) => E.take(S, bag, k, n));
  function put(S, p, i, j, lv, side) { const slot = slotOf(p), q = slot === 'edge' ? edgeOf(i, j, side) : { i, j }, id = S.nextBuild++; S.build.push({ id, p, i: q.i, j: q.j, lv, e: q.e || '' }); if (p === 'planter') { if (!S.gplots) S.gplots = {}; S.gplots[id] = LG.state.emptyPlot(); } }
  /* does the walk from here along these waypoints pass through the 2x2 cell centred on (cx, cz)? */
  function crosses(from, path, cx, cz) {
    let a = from;
    for (const b of path) {
      if (b.y > 0.1) return false;
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
      for (let s = 0; s <= n; s++) { const x = a.x + (b.x - a.x) * s / n, z = a.z + (b.z - a.z) * s / n; if (Math.abs(x - cx) < 1.15 && Math.abs(z - cz) < 1.15) return true; }
      a = b;
    }
    return false;
  }
  function place(S, p, i, j, lv, side) {
    const why = validSpot(S, p, i, j, lv, side); if (why) return no(why);
    const { bag, cost } = price(p);
    if (!affords(S, bag, cost)) return no('You need ' + (bag === 'furniture' ? 'to buy or craft one first' : missing(S, bag, cost)));
    pay(S, bag, cost); put(S, p, i, j, lv, side); bump(S); sync(S);
    /* anyone whose planned route now runs through the new piece stops instead of walking into it */
    if (lv === 0) { const cx = G.x0 + i * 2 + 1, cz = G.z0 + j * 2 + 1;
      for (const id of LG.members(S)) { const a = S.chars[id].act; if (a && a.path && a.path.length && crosses(S.chars[id], a.path, cx, cz)) LG.actions.stop(S, id); } }
    return ok('');
  }
  function unplace(S, id) {
    const k = S.build.findIndex(b => b.id === id); if (k < 0) return no('Nothing to remove');
    const b = S.build[k], edges = s => cellEdges(S, b.i, b.j, s);
    if (slotOf(b.p) === 'edge' && S.build.some(o => o.lv === b.lv + 1)) return no('Remove the storey above first');
    const why = LG.estate.keepRule(S, b); if (why) return no(why);
    S.build.splice(k, 1); if (S.gplots) delete S.gplots[b.id];
    const { bag, cost } = price(b.p); for (const m in cost) E.add(S, bag, m, cost[m]);
    bump(S); sync(S); return ok('Removed');
  }
  function plan(name) {
    const B = D.blueprints[name], list = [];
    if (B.glass) {   /* stone floor, glass walls with a door in the middle of the front, glass roof, planters along the back */
      for (let a = 0; a < B.w; a++) for (let b = 0; b < B.d; b++) {
        list.push(['foundation', a, b, 0, 0], ['glassroof', a, b, 0, 0]);
        if (b === 0) list.push(['glasswall', a, b, 0, 0], ['planter', a, b, 0, 0]);
        if (b === B.d - 1) list.push([a === 1 ? 'door' : 'glasswall', a, b, 0, 2]);
        if (a === 0) list.push(['glasswall', a, b, 0, 3]);
        if (a === B.w - 1) list.push(['glasswall', a, b, 0, 1]);
      }
      return list;
    }
    for (let lv = 0; lv < B.levels; lv++) for (let a = 0; a < B.w; a++) for (let b = 0; b < B.d; b++) {
      list.push([lv ? 'floor' : 'foundation', a, b, lv, 0]);
      if (b === 0) list.push([a % 2 ? 'window' : 'woodwall', a, b, lv, 0]);
      if (b === B.d - 1) list.push([!lv && a === 0 ? 'door' : 'window', a, b, lv, 2]);
      if (a === 0) list.push([b % 2 ? 'window' : 'woodwall', a, b, lv, 3]);
      if (a === B.w - 1) list.push(['woodwall', a, b, lv, 1]);
    }
    for (let a = 0; a < B.w; a++) for (let b = 0; b < B.d; b++) list.push(['roof', a, b, B.levels - 1, 0]);
    if (B.levels > 1) list.push(['stairs', B.w - 1, 0, 0, 0]);
    return list;
  }
  function planCost(name) {
    const total = {}; const lv = D.blueprints[name].levels;
    plan(name).forEach(([p, , , l]) => { for (const [k, n] of Object.entries(D.pieces[p].cost)) total[k] = (total[k] || 0) + n; });
    /* inner roof cells have no wall of their own but are still part of the house */
    return total;
  }
  function blueprint(S, name, i, j) {
    if (!own(D.blueprints, name) || !Number.isInteger(i) || !Number.isInteger(j)) return no('Unknown house');
    const B = D.blueprints[name]; i = c(i, 0, G.cols - B.w); j = c(j, 0, G.rows - B.d);
    if (S.build.some(b => b.i >= i && b.i <= i + B.w && b.j >= j && b.j <= j + B.d && !(b.i === i + B.w && b.e !== 'w') && !(b.j === j + B.d && b.e !== 'n'))) return no('Clear that land first, or pick another spot');
    const x0 = G.x0 + i * 2, z0 = G.z0 + j * 2;
    if ([S.chars.p1, S.chars.p2].some(m => m.x > x0 - 0.4 && m.x < x0 + B.w * 2 + 0.4 && m.z > z0 - 0.4 && m.z < z0 + B.d * 2 + 0.4)) return no('Step off that land first');
    const cost = planCost(name);
    if (!affords(S, 'materials', cost)) return no('You need ' + missing(S, 'materials', cost));
    pay(S, 'materials', cost); plan(name).forEach(([p, a, b, lv, side]) => put(S, p, i + a, j + b, lv, side));
    S.chars.p1.energy = c(S.chars.p1.energy - 8); S.chars.p2.energy = c(S.chars.p2.energy - 8);
    bump(S); sync(S); R.remember(S, 'We built a ' + B.n.toLowerCase()); R.change(S, { harmony: 8, love: 3 }); return ok(B.n + ' built!');
  }
  /* roofed, floored cells make a home; bigger homes are happier and fit more children */
  function home(S) {
    const roofs = S.build.filter(b => b.p === 'roof'); let cells = 0, tall = false;
    roofs.forEach(r => { if (at(S, 'ground', r.i, r.j, r.lv)) { cells += r.lv + 1; if (r.lv) tall = true; } });
    const size = cells >= 16 ? 3 : cells >= 9 ? 2 : cells >= 4 ? 1 : 0;
    return { cells, tall, size, name: ['No new house yet', 'Starter house', 'Medium house', 'Large family house'][size] + (tall ? ', two storeys' : '') };
  }
  const comfort = S => new Set([...S.build.filter(b => own(D.furn, b.p)).map(b => b.p), ...S.items.map(o => o.p)]).size;
  const capBonus = S => S.build.filter(b => b.p === 'cabinet').length * 40;

  /* tell pathfinding about solid things that were built */
  let navSig = null, navVersion = -1;
  function sync(S) {
    const list = [];
    for (const b of S.build) {
      if (b.lv) continue; const x = G.x0 + b.i * 2, z = G.z0 + b.j * 2, slot = slotOf(b.p);
      if (slot === 'edge' && D.pieces[b.p].solid) list.push(b.e === 'n' ? [x - 0.1, z - 0.15, x + 2.1, z + 0.15] : [x - 0.15, z - 0.1, x + 0.15, z + 2.1]);
      else if (slot === 'object') list.push(LG.estate.objectBox(b));
    }
    for (const k in D.gpos) delete D.gpos[k];
    for (const b of S.build) if (b.p === 'planter') D.gpos[b.id] = { x: G.x0 + b.i * 2 + 1, z: G.z0 + b.j * 2 + 1 };
    for (const o of S.items) if (o.lv === 0 && !D.furn[o.p].soft) list.push(LG.furnish.boxOf(o));
    if (S.unlocks.orchard) S.orchard.forEach((t, i) => { if (t.kind) { const p = D.orchardPos(i); list.push([p.x - 0.35, p.z - 0.35, p.x + 0.35, p.z + 0.35]); } });
    const more = LG.estate.navParts(S), sig = JSON.stringify([list, more]);
    if (sig !== navSig || navVersion !== LG.nav.version()) { navSig = sig; LG.nav.setExtra(list, more.open, more.upper, more.stairs); navVersion = LG.nav.version(); }
  }

  const piece = (S, id) => S.build.find(b => b.id === id) || S.items.find(b => b.id === id);
  const use = (label, anim, kind, extra) => Object.assign({ label, anim, spot: (S, w, id) => { const b = piece(S, id); return b ? (b.x !== undefined ? LG.furnish.beside(S, b) : LG.estate.beside(S, b)) : null; },
    check: (S, w, id) => { const b = piece(S, id); return !b || D.furn[b.p] === undefined || D.furn[b.p].use !== kind ? 'That is no longer there' : null; } }, extra);
  Object.assign(defs, {
    bunk: use('Sleeping', 'sleep', 'bunk', { dur: Infinity, tick: (S, w, m) => gain(S.chars[w], { energy: m * 0.22 }), until: (S, w, a) => { const p = S.chars[w], h = LG.clock(S).hour, slept = a ? a.t : 0; return slept >= D.SLEEP_MIN && p.energy >= 90 || p.energy >= 99 && !(h >= 22 || h < 6) || p.hunger < 8 || p.thirst < 8; } }),
    lounge: use('Sitting comfortably', 'sit', 'lounge', { dur: 45, tick: (S, w, m) => gain(S.chars[w], { happiness: m * 0.2, energy: m * 0.06 }) }),
    study: use('Reading', 'sit', 'study', { dur: 45, tick: (S, w, m) => gain(S.chars[w], { creativity: m * 0.8, happiness: m * 0.08 }) }),
    soak: use('Having a soak', 'sit', 'soak', { dur: 30, done: (S, w) => gain(S.chars[w], { hygiene: 80, happiness: 5 }) })
  });

  /* ---------- family ---------- */
  const PREGNANCY = 4320, BABY = 4320, TODDLER = 11520, CHILD = 23040, MAX_KIDS = 3;
  const stage = k => k.age < BABY ? 'baby' : k.age < TODDLER ? 'toddler' : k.age < CHILD ? 'child' : 'teen';
  const big = q => { const s = stage(q); return s === 'child' || s === 'teen'; };
  const kidBy = (S, id) => S.kids.find(k => k.id === id);
  const cribs = S => S.furniture.crib + S.build.filter(b => b.p === 'crib').length + S.items.filter(o => o.p === 'crib').length;
  const maxKids = S => Math.min(MAX_KIDS, 1 + home(S).size);
  function familyBlock(S) {
    if (S.preg > 0) return 'A baby is already on the way';
    if (S.kids.length >= maxKids(S)) return S.kids.length >= MAX_KIDS ? 'Your family is complete' : 'Build a bigger house for another child';
    if (cribs(S) <= S.kids.length) return 'You need a crib for each child (furniture shop or workbench)';
    if (S.rel.argument) return 'Make up first';
    if (R.score(S) < 70) return 'Grow closer first (relationship ' + R.score(S) + ' of 70)';
    return null;
  }
  defs.family = { label: 'Talking about a baby', anim: 'hug', dur: 40, social: true, spot: (S, w) => { const o = S.chars[A.other(w)]; return { x: o.x + 0.9, z: o.z, y: o.y || 0, face: -Math.PI / 2 }; },
    check: (S, w) => { const o = S.chars[A.other(w)]; if (!o.alive) return LG.name(S, A.other(w)) + ' is gone'; if (o.act && (o.act.social || o.act.stage === 'do' && (o.act.type === 'sleep' || S.coop))) return LG.name(S, A.other(w)) + ' is busy'; return familyBlock(S); },
    done: S => { if (familyBlock(S)) return; S.preg = PREGNANCY; bump(S); R.change(S, { love: 8, affection: 6, harmony: 6 }); R.remember(S, 'We decided to grow our family'); LG.emit(S, 'toast', 'A baby is on the way! About three days to go. You will both need extra food and rest.'); } };

    function newKid(S) {
    const id = S.nextKid++, used = [...S.kids.map(k => k.name), LG.name(S, 'p1'), LG.name(S, 'p2')], free = D.identity.names.filter(n => !used.includes(n)), name = free[Math.floor(LG.rand(S) * free.length)];
    return { id, name, girl: LG.rand(S) < 0.5, age: 0, x: -8.7, z: -12.9 + (id % 3) * 0.1, rot: 0, hunger: 80, energy: 80, hygiene: 90, happiness: 80, health: 100, learning: 0, bond1: 40, bond2: 40, mode: 'idle', tx: -8.7, tz: -12.9, timer: 0, doctor: 0, bed: 0, y: 0, cd: 0, cn: 0, tucked: 0, bedWarn: 0 };
  }
  /* a child's own ideas: trail a parent, water the flower beds, pet an animal. Returns true when one is chosen. */
  function errand(S, q, st) {
    const wet = !fair(S), r = LG.rand(S), go = (pos, k, extra) => { const path = LG.nav.path(q, pos); if (!path) return false; q.path = path; q.errand = Object.assign({ k }, extra); return true; };
    if (big(q) && r > 0.85) { const t = LG.family.choreFor(S, q, st); if (t && go(t.spot, 'chore', { t })) { q.mode = 'play'; q.timer = 20; return true; } }
    if (big(q) && !wet && r < 0.2 && S.unlocks.flowers) {
      const beds = S.beds.map((b, i) => [i + 100, b]).filter(([, b]) => b.crop && !b.dead && b.water < 55);
      if (beds.length) { const [i] = beds[Math.floor(LG.rand(S) * beds.length)], pos = D.plotPos(i); if (go({ x: pos.x + 0.6, z: pos.z }, 'water', { i })) { q.mode = 'play'; q.timer = 14; return true; } }
    }
    if (r >= 0.2 && r < 0.4 && S.pets.length) { const pet = S.pets[Math.floor(LG.rand(S) * S.pets.length)]; if (go({ x: pet.x + 0.6, z: pet.z }, 'pet', { id: pet.id })) { q.mode = 'play'; q.timer = 14; return true; } }
    if (r >= 0.4 && r < 0.75) {
      const par = LG.members(S).map(w => S.chars[w]).filter(p => p.alive && !p.away && (p.y || 0) < 0.5).sort((a, b) => LG.dist(a, q) - LG.dist(b, q))[0];
      if (par && LG.dist(par, q) > 2.2 && go({ x: par.x + (q.id % 2 ? 0.9 : -0.9), z: par.z + 0.8 }, 'follow')) { q.mode = 'idle'; q.timer = 12; return true; }
    }
    return false;
  }
  function endErrand(S, q) {
    const e = q.errand; q.errand = null; if (!e) return;
    if (e.k === 'water') { const p = LG.plotAt(S, e.i); if (p && p.crop && !p.dead) { p.water = Math.min(100, p.water + 30); gain(q, { happiness: 4 }); if (LG.rand(S) < 0.3) LG.emit(S, 'toast', q.name + ' watered the flowers 🌼'); } }
    else if (e.k === 'chore') { const fz = LG.chores.facing(S, e.t, q); if (fz !== undefined) q.rot = fz; if (LG.family.doChore(S, q, e.t) && LG.rand(S) < 0.5) LG.emit(S, 'toast', q.name + ' helped out: ' + e.t.label.toLowerCase() + ' 🌟'); }
    else if (e.k === 'pet') { const pet = S.pets.find(x => x.id === e.id); if (pet) { pet.happiness = Math.min(100, pet.happiness + 8); gain(q, { happiness: 6 }); if (LG.rand(S) < 0.3) LG.emit(S, 'toast', q.name + ' petted ' + pet.name + ' 🐾'); } }
  }
  function walk(q, st, m) {
    const t = q.path[0], dx = t.x - q.x, dz = t.z - q.z, dist = Math.hypot(dx, dz), sp = (st === 'toddler' ? 0.5 : st === 'teen' ? 1.2 : 0.95) * D.PACE * m;
    if (dist <= sp) { q.x = t.x; q.z = t.z; q.path.shift(); } else { q.x += dx / dist * sp; q.z += dz / dist * sp; q.rot = Math.atan2(dx, dz); }
    q.tx = t.x; q.tz = t.z;
  }
  function kids(S, m) {
    LG.family.assign(S);
    const d = D.difficulty[S.difficulty], off = S.offline, h = m / 60, k = h * d.decay * (off ? 0.4 : 1), hour = LG.clock(S).hour, night = hour >= 20 || hour < 7;
    if (S.preg > 0) {
      for (const w of ['p1', 'p2']) { const e = S.chars[w]; gain(e, { hunger: -k * 0.6, energy: e.act && e.act.type === 'sleep' ? 0 : -k * 0.6 }); }
      S.preg -= m;
      if (S.preg <= 0) { S.preg = 0; const kid = newKid(S); S.kids.push(kid); bump(S); R.change(S, { love: 10, harmony: 10 }); for (const w of ['p1', 'p2']) gain(S.chars[w], { happiness: 20, energy: -10 }); R.remember(S, kid.name + ' was born'); LG.emit(S, 'toast', 'Welcome, little ' + kid.name + '! 👶'); }
    }
    const toys = S.build.some(b => b.p === 'toybox') || S.furniture.toybox > 0 || S.items.some(o => o.p === 'toybox');
    for (const q of S.kids) {
      const was = stage(q); q.age += m * (off ? 0.5 : 1); const st = stage(q);
      if (st !== was) { bump(S); R.remember(S, q.name + ' is now a ' + st); LG.emit(S, 'toast', q.name + ' has grown into a ' + st + ' 🎉'); }
      const asleep = q.mode === 'sleep';
      gain(q, { hunger: -k * (asleep ? 2 : st === 'baby' ? 5 : 3.8), energy: asleep ? h * 13 : -k * 4.5, hygiene: -k * (st === 'baby' ? 3 : 2), happiness: -k * (toys ? 1.5 : 2.5) - (q.hunger < 30 ? k * 3 : 0) - (q.hygiene < 20 ? k * 2 : 0) - (S.rel.argument ? k * 2 : 0) });
      for (const w of LG.members(S)) if (S.chars[w].alive && !S.chars[w].away && LG.dist(S.chars[w], q) < 3) { gain(q, { happiness: k * 1.6 }); gain(S.chars[w], { social: k * 1.5, happiness: q.happiness > 50 ? k * 0.4 : 0 }); }
      if (q.hunger <= 0 || q.hygiene <= 0 || q.happiness <= 0) gain(q, { health: -h * 2 * d.harm * (off ? 0.4 : 1) }); else if (q.hunger > 45) gain(q, { health: h * 2 });
      q.health = Math.max(15, q.health); // children are never lost; serious neglect brings a doctor and a bill
      if (q.health < 25 && LG.clock(S).day > q.doctor) { q.doctor = LG.clock(S).day; S.coins = Math.max(0, S.coins - 40); gain(q, { health: 35, hunger: 35, hygiene: 20 }); R.change(S, { harmony: -10, trust: -8 }); R.log(S, 'The doctor had to see ' + q.name); LG.emit(S, 'toast', 'A doctor came to look after ' + q.name + ' (🪙40). Please take better care.'); }
      const cared = LG.members(S).some(w => { const a = S.chars[w].act; return a && a.stage === 'do' && /Kid$/.test(a.type) && a.target === q.id; });
      q.timer -= m;
      if (cared) { q.tx = q.x; q.tz = q.z; continue; }
      const rt = LG.family.routine(S, q, st, m);
      if (rt === 'sleep') { q.tx = q.x; q.tz = q.z; continue; }
      if (rt === 'tobed') { walk(q, st, m); continue; }
      if (q.timer <= 0) {
        if (st === 'baby') { const sp = LG.family.sleepSpot(S, q); q.mode = 'idle'; q.timer = 30; q.y = 0; q.x = q.tx = sp.own ? sp.x : -8.7; q.z = q.tz = sp.own ? sp.z : -12.9 + (q.id % 3) * 0.35; }
        else {
          q.mode = q.happiness < 25 ? 'sad' : LG.rand(S) < 0.4 ? 'play' : 'idle'; q.timer = 25 + LG.rand(S) * 40;
          if (errand(S, q, st)) continue;
          const areas = st === 'toddler' || night || LG.clock(S).season === 3 ? [[-10, -5.2], [-6, -5.4], [-2.4, -5.4]] : [[-6, 0], [-3, 2], [4, 3], [-10, 8], [-6, -5.4]];
          const [ax, az] = areas[Math.floor(LG.rand(S) * areas.length)], path = LG.nav.path(q, { x: ax + LG.rand(S) - 0.5, z: az + LG.rand(S) - 0.5 });
          q.path = path || [];
          if (big(q) && q.hunger < 30 && E.take(S, 'food', 'bread')) { gain(q, { hunger: 25 }); LG.emit(S, 'toast', q.name + ' helped themselves to bread'); }
        }
      }
      if (q.mode !== 'sleep' && st !== 'baby' && q.path && q.path.length) walk(q, st, m); else { q.tx = q.x; q.tz = q.z; }
      if (q.errand && (!q.path || !q.path.length) && q.errand.k !== 'yard') endErrand(S, q);
    }
  }
  const care = (label, anim, dur, check, done) => ({ label, anim, dur, spot: (S, w, id) => { const q = kidBy(S, id); return q && { x: q.x + 0.75, z: q.z, face: -Math.PI / 2 }; },
    check: (S, w, id) => { const q = kidBy(S, id); return !q ? 'No such child' : check(S, q, w); },
    done: (S, w, id) => { const q = kidBy(S, id); if (!q || LG.dist(q, S.chars[w]) > 3) return; done(S, q, w); if (w === 'p1' || w === 'p2') gain(q, w === 'p1' ? { bond1: 6 } : { bond2: 6 }); gain(S.chars[w], { social: 8, happiness: 4 }); } });
  const feedWith = S => A.bestFood(S, 'p2');
  const fair = S => S.weather.type !== 'rain' && S.weather.type !== 'storm';
  const bookshelves = S => S.build.filter(b => b.p === 'bookshelf');
  /* the yard where children play and families picnic */
  const YARD = { x: 4, z: 6.5 };
  Object.assign(defs, {
    storyKid: Object.assign(care('Reading a story', 'sit', 30, (S, q) => big(q) ? q.name + ' is old enough to read alone' : !bookshelves(S).length ? 'Storytime needs a bookshelf (Furniture shop)' : q.mode === 'sleep' ? q.name + ' is asleep' : q.hunger < 20 ? q.name + ' is too hungry to listen' : null,
      (S, q, w) => { gain(q, { happiness: 22, learning: stage(q) === 'toddler' ? 6 : 3, energy: 4 }); gain(S.chars[w], { creativity: 6, happiness: 3 }); }), {}),
    yardKid: { label: 'Playing in the yard', anim: 'talk', dur: 40, spot: () => ({ x: YARD.x, z: YARD.z, face: 0 }),
      check: (S, w, id) => { const q = kidBy(S, id); return !q ? 'No such child' : stage(q) === 'baby' ? q.name + ' is too small for the yard' : !fair(S) ? 'It is too wet to play outside' : LG.clock(S).hour < 7 || LG.clock(S).hour >= 20 ? 'It is too dark to play outside' : q.mode === 'sleep' ? q.name + ' is asleep' : q.energy < 20 ? q.name + ' is too tired' : null; },
      begin: (S, w, id) => { const q = kidBy(S, id); if (!q) return; const path = LG.nav.path(q, { x: YARD.x + 1, z: YARD.z }); q.path = path || []; q.errand = { k: 'yard' }; q.mode = 'play'; q.timer = 45; },
      done: (S, w, id) => { const q = kidBy(S, id); if (!q) return; gain(q, { happiness: 30, energy: -10, hygiene: -6, hunger: -4 }); gain(q, w === 'p1' ? { bond1: 7 } : w === 'p2' ? { bond2: 7 } : {}); gain(S.chars[w], { social: 10, happiness: 6, energy: -4 }); if (q.errand) q.errand = null; q.timer = 0; } },
    picnic: use('Having a picnic', 'sit', 'picnic', { dur: 45, spot: (S, w, id) => { const b = piece(S, id); return b ? LG.estate.beside(S, b) : null; },
      check: (S, w, id) => { const b = piece(S, id); return !b || b.p !== 'blanket' ? 'That is no longer there' : !fair(S) ? 'It is too wet for a picnic' : !A.bestFood(S, w) ? 'Bring something to eat' : null; },
      done: (S, w, id) => {
        S.rel.cool.picnicAi = LG.clock(S).day;
        const b = piece(S, id), at = LG.estate.beside(S, b), p = S.chars[w], o = S.chars[A.other(w)], near = q => q.alive && LG.dist(q, at) < 4 && Math.abs((q.y || 0) - (at.y || 0)) < 0.5;
        defs.eat.done(S, w, undefined);
        if (near(o)) { if (A.bestFood(S, A.other(w))) defs.eat.done(S, A.other(w), undefined); A.together(S, w, { social: 30, joy: 14, affection: 5, love: 4, trust: 2, harmony: 6 }, 'blanket', 600); LG.emit(S, 'toast', LG.name(S, w) + ' and ' + LG.name(S, A.other(w)) + ' shared a meal on the blanket 🧺'); }
        for (const q of S.kids) if (LG.dist(q, at) < 5) gain(q, { happiness: 12, hunger: stage(q) === 'baby' ? 0 : 12 });
        gain(p, { happiness: 6 });
      } })
  });
  Object.assign(defs, {
    feedKid: care('Feeding a child', 'build', 15, (S, q) => q.hunger > 90 ? q.name + ' is full' : stage(q) !== 'baby' && !feedWith(S) ? 'There is nothing to eat' : stage(q) === 'baby' && S.coins < 3 && !feedWith(S) ? 'You need food or 3 coins for milk' : null,
      (S, q) => { if (stage(q) === 'baby' && S.coins >= 3) { S.coins -= 3; gain(q, { hunger: 50 }); } else { const f = feedWith(S); if (!f || !E.take(S, 'food', f)) return; gain(q, { hunger: Math.max(30, LG.item(f).food + 15) }); } gain(q, { happiness: 6 }); q.mode = 'idle'; }),
    washKid: care('Bathing a child', 'garden', 18, (S, q) => q.hygiene > 85 ? q.name + ' is already clean' : null, (S, q) => gain(q, { hygiene: 75, happiness: 3 })),
    playKid: care('Playing together', 'talk', 30, (S, q) => stage(q) !== 'baby' && q.energy < 12 ? q.name + ' is too tired' : null, (S, q) => { gain(q, { happiness: 28, energy: -8 }); q.mode = 'play'; }),
    teachKid: care('Teaching', 'talk', 40, (S, q) => !big(q) ? 'Lessons start at the child stage' : q.energy < 20 || q.hunger < 25 ? q.name + ' cannot concentrate' : null,
      (S, q, w) => { const was = Math.floor(q.learning / 25); gain(q, { learning: 8, energy: -8 }); gain(S.chars[w], { creativity: 5 }); if (Math.floor(q.learning / 25) > was) { LG.emit(S, 'toast', q.name + ' reached lesson level ' + Math.floor(q.learning / 25) + ' 📘'); R.remember(S, q.name + ' learned something new'); } }),
    tuckKid: care('Tucking in', 'hug', 12, (S, q) => q.mode === 'sleep' ? q.name + ' is already asleep' : q.energy > 70 && !LG.family.nearBedtime(S, q) ? q.name + ' is not sleepy yet' : null,
      (S, q) => { LG.family.lieDown(S, q); q.tucked = 1; gain(q, { happiness: 8, energy: 6 }); }),
    wakeKid: care('Waking a child', 'hug', 8, (S, q) => q.mode !== 'sleep' ? q.name + ' is awake' : null, (S, q) => { LG.family.getUp(S, q); gain(q, { happiness: -3 }); })
  });

  /* ---------- shops, trading, wardrobe ---------- */
  const SHOPS = { furniture: 'furniture', materials: 'materials', clothes: 'wardrobe', supplies: 'supplies', general: 'general' };
  const TABLES = { furniture: D.furn, materials: D.materials, clothes: D.clothes, supplies: D.supplies, general: D.general };
  function shop(S, kind, k, n = 1) {
    if (!own(SHOPS, kind) || !own(TABLES[kind], k) || !TABLES[kind][k].cost || ![1, 10].includes(n)) return no('Not for sale');
    const it = TABLES[kind][k], bag = SHOPS[kind];
    if (E.room(S, bag) < n) return no('Storage is full');
    if (S.coins < it.cost * n) return no('Not enough coins');
    S.coins -= it.cost * n; E.add(S, bag, k, n); bump(S); return ok('Bought ' + (n > 1 ? n + ' × ' : '') + it.n);
  }
  function sapling(S, k) { if (!own(D.fruits, k)) return no('Unknown tree'); if (!E.room(S, 'seeds')) return no('Seed storage is full'); if (S.coins < D.fruits[k].sap) return no('Not enough coins'); S.coins -= D.fruits[k].sap; E.add(S, 'seeds', k); return ok('Bought a ' + D.fruits[k].n.toLowerCase() + ' sapling'); }
  /* a travelling trader swaps goods; three offers that change each day */
  const OFFERS = [['materials', 'wood', 10, 'materials', 'iron', 2], ['food', 'carrot', 6, 'seeds', 'pumpkin', 2], ['food', 'fish', 3, 'materials', 'glass', 3], ['materials', 'stone', 8, 'materials', 'brick', 6], ['food', 'berries', 6, 'seeds', 'strawberry', 3], ['food', 'tomato', 5, 'supplies', 'petfood', 6], ['food', 'sunflower', 4, 'furniture', 'plant', 1], ['materials', 'iron', 4, 'furniture', 'cabinet', 1], ['food', 'egg', 5, 'seeds', 'mango', 1]];
  const offers = S => { const d = LG.clock(S).day; return [0, 1, 2].map(n => { const i = (d * 3 + n * 4) % OFFERS.length; return { n, give: OFFERS[i].slice(0, 3), get: OFFERS[i].slice(3), used: S.traded.day === d && S.traded.list.includes(n) }; }); };
  function trade(S, n) {
    const o = offers(S)[n]; if (!o) return no('No such offer'); if (o.used) return no('Already traded today');
    const [gb, gk, gn] = o.give, [tb, tk, tn] = o.get;
    if (!E.has(S, gb, gk, gn)) return no('You need ' + gn + ' ' + LG.item(gk).n.toLowerCase());
    if (E.room(S, tb) + (tb === gb ? gn : 0) < tn) return no('Storage is full');
    E.take(S, gb, gk, gn); E.add(S, tb, tk, tn); const d = LG.clock(S).day; if (S.traded.day !== d) S.traded = { day: d, list: [] }; S.traded.list.push(n); bump(S); return ok('Traded');
  }
  /* move things between inventories where that makes sense */
  const transfers = {
    seed: { label: 'Save seed', ok: (b, k) => b === 'food' && own(D.crops, k), from: 1, to: ['seeds', null, 1] },
    feed: { label: 'Make 2 pet food', ok: (b, k) => b === 'food' && ['carrot', 'corn', 'potato', 'fish'].includes(k), from: 1, to: ['supplies', 'petfood', 2] }
  };
  function transfer(S, how, bag, k) {
    const t = own(transfers, how) && transfers[how]; if (!t || !t.ok(bag, k)) return no('That cannot be moved there');
    const [tb, tk, tn] = t.to; if (!E.room(S, tb)) return no('Storage is full'); if (!E.take(S, bag, k, t.from)) return no('Nothing to move');
    E.add(S, tb, tk || k, tn); bump(S); return ok(how === 'seed' ? 'Saved a seed' : 'Made pet food');
  }
  function wear(S, who, k) {
    const it = own(D.clothes, k) && D.clothes[k]; if (!it) return no('Unknown clothing');
    const w = S.wear[who]; if (!E.take(S, 'wardrobe', k)) return no('Not in the wardrobe');
    if (w[it.slot]) E.add(S, 'wardrobe', w[it.slot]); w[it.slot] = k; bump(S); return ok(LG.name(S, who) + ' put on the ' + it.n.toLowerCase());
  }
  function undress(S, who, slot) { const w = S.wear[who]; if (!own(w, slot) || !w[slot]) return no('Nothing to take off'); if (!E.room(S, 'wardrobe')) return no('The wardrobe is full'); E.add(S, 'wardrobe', w[slot]); w[slot] = null; bump(S); return ok('Put away'); }
  function dressPet(S, id, k) { const p = S.pets.find(q => q.id === id); if (!p || !['collar', 'bow'].includes(k)) return no('Cannot do that'); if (p.acc === k) { E.add(S, 'supplies', k); p.acc = null; } else { if (!E.take(S, 'supplies', k)) return no('Buy one at the pet shop first'); if (p.acc) E.add(S, 'supplies', p.acc); p.acc = k; } bump(S); return ok(''); }
  function make(S, who, k) {
    const r = own(D.recipes, k) && D.recipes[k]; if (!r) return no('Unknown recipe');
    if (!affords(S, 'materials', r.cost)) return no('You need ' + missing(S, 'materials', r.cost));
    if (E.room(S, r.bag) < r.q) return no('Storage is full');
    if (S.chars[who].energy < 8) return no('Too tired to craft');
    pay(S, 'materials', r.cost); E.add(S, r.bag, r.k, r.q); gain(S.chars[who], { energy: -4, creativity: 6 }); bump(S); return ok('Crafted ' + r.n.toLowerCase());
  }
  function unlock(S, k) { const u = own(D.unlocks, k) && D.unlocks[k]; if (!u || S.unlocks[k]) return no('Already open'); if (S.coins < u.cost) return no('Not enough coins'); S.coins -= u.cost; S.unlocks[k] = true; bump(S); R.remember(S, 'We opened the ' + u.n.toLowerCase()); return ok('The ' + u.n.toLowerCase() + ' is open!'); }
  function rename(S, id, name) { const q = kidBy(S, id), n = String(name || '').replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 16); if (!q || !n) return no('Enter a name'); q.name = n; bump(S); return ok('Hello, ' + n); }

  /* every non-walking request about the homestead, from either player */
  function command(S, who, a) {
    if (S.gameOver) return no('Not possible right now');
    switch (a.op) {
      case 'place': return place(S, a.p, a.i, a.j, a.lv, a.side);
      case 'unplace': return unplace(S, a.id);
      case 'blueprint': return blueprint(S, a.name, a.i, a.j);
      case 'shop': return shop(S, a.kind, a.k, a.n);
      case 'sapling': return sapling(S, a.k);
      case 'trade': return trade(S, a.n);
      case 'transfer': return transfer(S, a.how, a.bag, a.k);
      case 'wear': return wear(S, dresses(S, who, a.who), a.k);
      case 'undress': return undress(S, dresses(S, who, a.who), a.slot);
      case 'dressPet': return dressPet(S, a.id, a.k);
      case 'make': return make(S, who, a.k);
      case 'unlock': return unlock(S, a.k);
      case 'rename': return rename(S, a.id, a.name);
      case 'paint': return LG.estate.paint(S, a.what, a.id, a.c);
      case 'fput': case 'fmove': case 'frotate': case 'fstow': return LG.furnish.command(S, who, a);
      case 'kidbed': {
        const q = kidBy(S, a.id); if (!q) return no('No such child'); if (!Number.isInteger(a.bed) || a.bed < 0) return no('No such bed');
        if (!a.bed) { q.bed = 0; LG.family.assign(S); return ok(q.name + ' will use ' + (q.bed ? 'the first free bed' : 'the big bed')); }
        const b = LG.family.beds(S).find(x => x.id === a.bed); if (!b || !LG.family.fits(b, stage(q))) return no('That bed does not suit ' + q.name);
        const other = S.kids.find(x => x.id !== q.id && x.bed === b.id); if (other) other.bed = 0;
        q.bed = b.id; LG.family.assign(S); bump(S); return ok(q.name + ' has a new bed');
      }
      case 'focus': { if (!own(D.focus, a.k)) return no('Unknown focus'); S.focus = a.k; return ok(D.focus[a.k].n); }
      default: return no('Unknown request');
    }
  }

  /* ---------- time ---------- */
  function tick(S, m) {
    sync(S);
    const d = D.difficulty[S.difficulty], off = S.offline, season = LG.clock(S).season, se = D.seasons[season], w = D.weather[S.weather.type], h = m / 60;
    if (S.unlocks.orchard) S.orchard.forEach(t => {
      if (!t.kind) return; const f = D.fruits[t.kind];
      t.water = c(t.water + w.rain * m - m * 0.05 * w.dry * se.dry * (off ? 0.5 : 1));
      if (t.water > 5) { if (t.age < f.grow) t.age += m * se.grow; else if (season !== 3) t.fruit = Math.min(f.cycle, t.fruit + m * se.grow); }
    });
    const cz = comfort(S), hs = home(S).size;
    for (const id of LG.members(S)) {
      const p = S.chars[id]; if (!p.alive || p.away) continue;
      if (cz || hs) gain(p, { happiness: h * (Math.min(8, cz) * 0.08 + hs * 0.2) });
      const top = S.wear[id].top, warm = top && D.clothes[top].warm || p.buffs && p.buffs.warm > 0, outdoors = !(p.x > -12 && p.x < 0 && p.z > -14 && p.z < -4);
      if (season === 3 && outdoors && !warm) gain(p, { happiness: -h * 1.2 * d.decay, temper: h * 1.5 });
      if (!S.coop && id !== S.player && season === 3 && !warm) { const k = ['coat', 'parka'].find(q => S.wardrobe[q] > 0); if (k) wear(S, id, k); }
    }
    if (S.supplies.ball > 0) S.pets.forEach(p => { p.happiness = c(p.happiness + h * 0.6); });
    S.pets.forEach(p => { if (p.acc === 'collar') p.affection = c(p.affection + h * 0.2); });
    kids(S, m);
    LG.estate.settle(S);
  }
  function aiOptions(S, who, add) {
    const p = S.chars[who];
    if (p.energy < 15) return;
    const hour0 = LG.clock(S).hour;
    for (const q of S.kids) {
      const st = stage(q);
      if (q.hunger < 55) add(62 + (55 - q.hunger) * 0.6, q.name + ' is hungry', 'feedKid', q.id);
      if (q.hygiene < 35) add(48, q.name + ' needs a bath', 'washKid', q.id);
      if (q.happiness < 55 && q.mode !== 'sleep') add(40 + (55 - q.happiness) * 0.4, q.name + ' wants to play', 'playKid', q.id);
      if ((st === 'baby' || st === 'toddler') && bookshelves(S).length && q.happiness < 80 && q.mode !== 'sleep' && q.hunger > 30 && hour0 >= 9 && hour0 < 20) add(33, 'A story for ' + q.name, 'storyKid', q.id);
      if ((st === 'toddler' || st === 'child') && fair(S) && hour0 >= 9 && hour0 < 18 && q.happiness < 65 && q.energy > 30 && q.mode !== 'sleep') add(31, q.name + ' needs some fresh air', 'yardKid', q.id);
      if (q.mode !== 'sleep' && q.mode !== 'tobed' && LG.family.nearBedtime(S, q) && q.energy < 80 && hour0 >= 18.5) add(72, 'Time to put ' + q.name + ' to bed', 'tuckKid', q.id);
      if (big(q) && q.learning < 100 && LG.clock(S).hour >= 9 && LG.clock(S).hour < 17) add(24, 'Time for a lesson with ' + q.name, 'teachKid', q.id);
    }
    const hour = LG.clock(S).hour; if (hour >= 22 || hour < 6) return;
    const blanket = S.build.find(b => b.p === 'blanket');
    if (blanket && hour >= 11 && hour < 15 && fair(S) && p.hunger < 78 && A.bestFood(S, who) && S.rel.cool.picnicAi !== LG.clock(S).day) add(23, 'A picnic on the blanket sounds nice', 'picnic', blanket.id);
    if (S.unlocks.orchard) S.orchard.forEach((t, i) => { if (!t.kind) return; if (ripeTree(t)) add(36, 'The fruit is ripe', 'pickTree', i); else if (t.water < 30 && S.weather.type !== 'rain') add(35, 'A tree looks dry', 'waterTree', i); });
    if (S.materials.wood < 30 && p.energy > 55) { const i = D.nodes.findIndex((n, k) => n.type === 'wood' && S.time >= (S.nodes[k] || 0)); if (i >= 0) add(19, 'We could use some wood', 'gather', i); }
    if (S.materials.stone < 15 && p.energy > 55) { const i = D.nodes.findIndex((n, k) => n.type === 'stone' && S.time >= (S.nodes[k] || 0)); if (i >= 0) add(17, 'We could use some stone', 'gather', i); }
  }

  LG.plotAt = plotAt; LG.allPlots = allPlots;
  LG.homestead = { tick, aiOptions, command, sync, cellAt, edgeOf, validSpot, slotOf, home, comfort, capBonus, planCost, plan, offers, transfers, stage, big, familyBlock, maxKids, cribs, ripeTree, PREGNANCY };
})(globalThis.LG = globalThis.LG || {});
