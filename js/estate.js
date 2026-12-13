/* Soil and plant disease, bridges, staircases and upper floors, redecorating, and animals growing up.
   Pure logic: no DOM, no rendering. */
(function (LG) {
  'use strict';
  const D = LG.data, E = LG.economy, R = LG.rel, A = LG.actions, defs = A.defs, G = D.grid, c = LG.clamp;
  const ok = msg => ({ ok: true, msg }), no = msg => ({ ok: false, msg });
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const gain = (p, d) => { for (const k in d) p[k] = c(p[k] + (k === 'energy' && d[k] < 0 ? d[k] * D.ENERGY.cost : d[k])); }; // one-off effort costs are eased by D.ENERGY.cost
  const bump = S => { S.revision = (S.revision || 0) + 1; };
  const affords = (S, cost) => Object.entries(cost).every(([k, n]) => E.has(S, 'materials', k, n));
  const missing = (S, cost) => Object.entries(cost).filter(([k, n]) => (S.materials[k] || 0) < n).map(([k, n]) => (n - (S.materials[k] || 0)) + ' more ' + D.materials[k].n.toLowerCase()).join(', ');
  const pay = (S, cost) => Object.entries(cost).forEach(([k, n]) => E.take(S, 'materials', k, n));

  /* ---------- soil ---------- */
  const soilOf = (i, p) => p.soil || D.naturalSoil(i);
  const suits = (i, p) => !!p.crop && D.crops[p.crop].soil === soilOf(i, p);
  const growth = (i, p) => (suits(i, p) ? 1.25 : 1) * (p.compost ? 1.15 : 1) * (p.sick ? 0.4 : 1);

  /* ---------- disease ---------- */
  const RATE = 0.00003, SPREAD = 0.0002;
  const harsh = S => ({ relaxed: 0.4, normal: 1, survival: 1.6 }[S.difficulty] || 1);
  const neighbours = (S, i) => LG.allPlots(S).filter(([k]) => k !== i && LG.dist(D.plotPos(k), D.plotPos(i)) < 2.8);
  /* which disease today's conditions favour */
  function kindFor(S, i, p) {
    const w = S.weather.type, roll = LG.rand(S);
    if (w === 'rain' || w === 'storm' || p.water > 85) return roll < 0.6 ? 'mildew' : 'blight';
    if (w === 'sunny' || w === 'windy') return roll < 0.7 ? 'pests' : 'blight';
    return roll < 0.34 ? 'mildew' : roll < 0.67 ? 'blight' : 'pests';
  }
  function risk(S, i, p) {
    const w = S.weather.type, winter = LG.clock(S).season === 3;
    return RATE * harsh(S) * D.soils[soilOf(i, p)].sick * (p.compost ? 0.65 : 1) * (suits(i, p) ? 0.7 : 1)
      * (w === 'rain' || w === 'storm' ? 1.8 : 1) * (p.health < 50 ? 1.6 : 1) * (winter ? 0.4 : 1);
  }
  function fall(S, i, p, kind) {
    p.sick = kind; bump(S);
    LG.emit(S, 'toast', 'A ' + D.crops[p.crop].n.toLowerCase() + ' plant has ' + D.diseases[kind].n.toLowerCase() + ' ' + D.diseases[kind].e);
  }
  /* nothing starts, spreads or does damage while you are away */
  function disease(S, i, p, m) {
    if (S.offline || !p.crop || p.dead) return;
    if (!p.sick) { if (!p.immune && p.growth > 30 && LG.rand(S) < risk(S, i, p) * m) fall(S, i, p, kindFor(S, i, p)); return; }
    p.health = c(p.health - m * 0.035 * D.difficulty[S.difficulty].harm);
    if (S.difficulty === 'relaxed') p.health = Math.max(p.health, 10);
    if (p.health <= 0) { const n = D.diseases[p.sick].n.toLowerCase(); p.dead = true; p.sick = ''; bump(S); LG.emit(S, 'toast', 'A ' + D.crops[p.crop].n.toLowerCase() + ' plant was lost to ' + n + ' 🥀'); return; }
    for (const [k, q] of neighbours(S, i)) if (q.crop && !q.dead && !q.sick && !q.immune && LG.rand(S) < SPREAD * harsh(S) * D.soils[soilOf(k, q)].sick * m) fall(S, k, q, p.sick);
  }

  const plotSpot = (S, w, i) => { const p = D.plotPos(i); return { x: p.x, z: p.z + 0.95, face: Math.PI }; };
  Object.assign(defs, {
    treat: { label: 'Treating a sick plant', anim: 'garden', dur: 10, spot: plotSpot,
      check: (S, w, i) => { const p = LG.plotAt(S, i); return !p || !p.crop || p.dead || !p.sick ? 'That plant is not sick' : !E.has(S, 'supplies', 'remedy') ? 'Buy plant remedy at the seed shop' : null; },
      done: (S, w, i) => { const p = LG.plotAt(S, i); if (!p || !p.crop || p.dead || !p.sick || !E.take(S, 'supplies', 'remedy')) return; p.sick = ''; p.immune = 1440; bump(S); gain(S.chars[w], { energy: -2, creativity: 3 }); LG.emit(S, 'toast', LG.name(S, w) + ' treated the plant 🧴'); } },
    amend: { label: 'Preparing the soil', anim: 'garden', dur: 20, spot: plotSpot,
      check: (S, w, i, k) => { const p = LG.plotAt(S, i); if (!p) return 'No such plot'; if (p.crop) return 'Empty the plot first';
        if (k === 'compost') return p.compost >= 3 ? 'This soil is already rich' : !E.has(S, 'supplies', 'compost') ? 'Buy or craft compost' : null;
        if (!own(D.soils, k)) return 'Unknown soil'; if (soilOf(i, p) === k) return 'It is already ' + D.soils[k].n.toLowerCase(); return affords(S, D.soils[k].cost) ? null : 'You need ' + missing(S, D.soils[k].cost); },
      done: (S, w, i, k) => { if (defs.amend.check(S, w, i, k)) return; const p = LG.plotAt(S, i);
        if (k === 'compost') { E.take(S, 'supplies', 'compost'); p.compost = 3; } else { pay(S, D.soils[k].cost); p.soil = k; }
        bump(S); gain(S.chars[w], { energy: -5, hygiene: -4, creativity: 3 }); LG.emit(S, 'toast', k === 'compost' ? 'Compost dug in 🍂' : 'The plot is now ' + D.soils[k].n.toLowerCase()); } }
  });

  /* ---------- bridges ---------- */
  const bridgeSpot = i => ({ x: D.bridges[i].x, z: D.river.z1 + 0.85, face: Math.PI });
  defs.bridge = { label: 'Building a bridge', anim: 'build', dur: 90, spot: (S, w, i) => D.bridges[i] ? bridgeSpot(i) : null,
    check: (S, w, i) => !D.bridges[i] ? 'No bridge site there' : S.bridges[i] ? 'The bridge is already built' : !affords(S, D.BRIDGE_COST) ? 'You need ' + missing(S, D.BRIDGE_COST) : S.chars[w].energy < 20 ? 'Too tired to build' : null,
    done: (S, w, i) => { if (!D.bridges[i] || S.bridges[i] || !affords(S, D.BRIDGE_COST)) return; pay(S, D.BRIDGE_COST); S.bridges[i] = true; bump(S); LG.homestead.sync(S);
      gain(S.chars[w], { energy: -14, hygiene: -8, creativity: 12 }); R.remember(S, 'We built the ' + D.bridges[i].n.toLowerCase()); LG.emit(S, 'toast', D.bridges[i].n + ' is finished. The north meadow is open 🌉'); } };

  /* ---------- staircases and upper floors ---------- */
  const at = (S, slot, i, j, lv, e) => S.build.find(b => b.i === i && b.j === j && b.lv === lv && LG.homestead.slotOf(b.p) === slot && (slot !== 'edge' || b.e === e));
  const stairsAt = (S, i, j, lv) => S.build.some(b => b.p === 'stairs' && b.i === i && b.j === j && b.lv === lv);
  /* can someone stand in this square of this storey? */
  const floored = (S, i, j, lv) => lv === 0 || !!at(S, 'ground', i, j, lv) || stairsAt(S, i, j, lv - 1);
  const solidSide = (S, i, j, lv, side) => { const q = LG.homestead.edgeOf(i, j, side), b = at(S, 'edge', q.i, q.j, lv, q.e); return !!b && !!D.pieces[b.p].solid; };
  /* where to stand next to something that fills the middle of a square: south if open, otherwise another open side */
  function beside(S, b) {
    const x = G.x0 + b.i * 2, z = G.z0 + b.j * 2, y = b.lv * G.storey;
    /* offsets sit just clear of the thing itself on the walking grid */
    const sides = [[2, 0, 1, 1.85, Math.PI], [3, -1, 0.15, 1, Math.PI / 2], [1, 1, 1.85, 1, -Math.PI / 2], [0, 0, 1, 0.15, 0]];
    const dirs = { 2: [0, 1], 3: [-1, 0], 1: [1, 0], 0: [0, -1] };
    const free = sides.find(([s]) => !solidSide(S, b.i, b.j, b.lv, s) && floored(S, b.i + dirs[s][0], b.j + dirs[s][1], b.lv)) || sides.find(([s]) => !solidSide(S, b.i, b.j, b.lv, s)) || sides[0];
    return { x: x + free[2], z: z + free[3], y, face: free[0] === 2 ? 0 : free[4] };
  }
  /* the walking line of one staircase */
  function flight(S, b) {
    const x = G.x0 + b.i * 2, z = G.z0 + b.j * 2, f = beside(S, b);
    return { id: b.id, lv: b.lv, foot: { x: f.x, z: f.z }, base: { x: x + 1, z: z + 1.72 }, top: { x: x + 1, z: z + 0.42 } };
  }
  const objectBox = b => { const x = G.x0 + b.i * 2, z = G.z0 + b.j * 2, k = D.pieces[b.p] && D.pieces[b.p].store ? 0.25 : b.p === 'planter' ? 0.2 : 0.55; return [x + k, z + k, x + 2 - k, z + 2 - k]; };
  const wallBox = b => { const x = G.x0 + b.i * 2, z = G.z0 + b.j * 2; return b.e === 'n' ? [x - 0.1, z - 0.15, x + 2.1, z + 0.15] : [x - 0.15, z - 0.1, x + 0.15, z + 2.1]; };
  /* a glass-roofed room whose every open edge is closed by a wall, window or door keeps the frost out */
  let shelterMemo = { rev: -1, len: -1, set: new Set() };
  function shelterSet(S) {
    if (shelterMemo.rev === S.revision && shelterMemo.len === S.build.length) return shelterMemo.set;
    const roof = new Set(S.build.filter(b => b.p === 'glassroof' && b.lv === 0).map(b => b.i + ',' + b.j)), edge = new Set(S.build.filter(b => b.lv === 0 && LG.homestead.slotOf(b.p) === 'edge').map(b => b.i + ',' + b.j + ',' + b.e));
    const good = new Set(), seen = new Set();
    for (const start of roof) {
      if (seen.has(start)) continue;
      const comp = [], q = [start]; let sealed = true; seen.add(start);
      while (q.length && comp.length < 60) {
        const [i, j] = q.pop().split(',').map(Number); comp.push(i + ',' + j);
        for (const [di, dj, key] of [[0, -1, i + ',' + j + ',n'], [0, 1, i + ',' + (j + 1) + ',n'], [-1, 0, i + ',' + j + ',w'], [1, 0, (i + 1) + ',' + j + ',w']]) {
          if (edge.has(key)) continue;
          const nb = (i + di) + ',' + (j + dj);
          if (!roof.has(nb)) { sealed = false; continue; }
          if (!seen.has(nb)) { seen.add(nb); q.push(nb); }
        }
      }
      if (q.length) sealed = false;
      if (sealed) comp.forEach(k => good.add(k));
    }
    shelterMemo = { rev: S.revision, len: S.build.length, set: good }; return good;
  }
  /* is plot i protected from frost and rain? only greenhouse planters ever are */
  function sheltered(S, i) {
    if (i < 200) return false;
    const b = S.build.find(q => q.id === i - 200 && q.p === 'planter'); return !!b && shelterSet(S).has(b.i + ',' + b.j);
  }
  /* everything pathfinding needs beyond the ground-level boxes */
  function navParts(S) {
    const open = D.bridges.map((b, i) => S.bridges[i] ? [b.x - 0.85, D.river.z0 - 0.6, b.x + 0.85, D.river.z1 + 0.6] : null).filter(Boolean);
    const upper = [], stairs = [];
    for (let lv = 1; lv < G.levels; lv++) {
      const floors = [], solids = [];
      for (const b of S.build) {
        const slot = LG.homestead.slotOf(b.p), x = G.x0 + b.i * 2, z = G.z0 + b.j * 2;
        if (b.lv === lv - 1 && b.p === 'stairs') floors.push([x, z, x + 2, z + 2]);
        if (b.lv !== lv) continue;
        if (slot === 'ground') floors.push([x, z, x + 2, z + 2]);
        else if (slot === 'edge' && D.pieces[b.p].solid) solids.push(wallBox(b));
        else if (slot === 'object') solids.push(objectBox(b));
      }
      for (const o of S.items) if (o.lv === lv && !D.furn[o.p].soft) solids.push(LG.furnish.boxOf(o));
      upper.push({ floors, solids });
    }
    for (const b of S.build) if (b.p === 'stairs' && b.lv < G.levels - 1) stairs.push(flight(S, b));
    return { open, upper, stairs };
  }
  const squareOf = p => ({ i: Math.floor((p.x - G.x0) / 2), j: Math.floor((p.z - G.z0) / 2), lv: LG.nav.level(p.y) });
  /* extra building rules for staircases and storage buildings */
  function spotRule(S, p, i, j, lv) {
    const slot = LG.homestead.slotOf(p);
    if (D.pieces[p] && D.pieces[p].store && lv > 0) return 'Storage buildings stand on the ground';
    if (p === 'stairs') { if (lv >= G.levels - 1) return 'There is no storey above this one'; if (at(S, 'object', i, j, lv + 1)) return 'Something stands where the stairs would come out'; }
    if (slot === 'object' && lv > 0 && stairsAt(S, i, j, lv - 1)) return 'That is the top of the stairs';
    if (p === 'planter') {
      if (lv > 0) return 'Planter beds stand on the ground';
      if (!at(S, 'ground', i, j, 0)) return 'A planter bed needs a floor, foundation or path under it';
      if (S.build.filter(b => b.p === 'planter').length >= D.GH_MAX) return 'That is as many planter beds as the land can look after';
      const south = S.build.find(b => b.lv === 0 && b.i === i && b.j === j + 1 && b.e === 'n' && LG.homestead.slotOf(b.p) === 'edge' && D.pieces[b.p].solid);
      if (south) return 'Leave the south side open: you need room to stand and tend it';
    }
    return null;
  }
  function keepRule(S, b) {
    const up = Object.values(S.chars).filter(p => p.alive && (p.y || 0) > 0.05);
    if (b.p === 'stairs' && up.length) return 'Someone is upstairs';
    if (b.p === 'planter' && S.gplots && S.gplots[b.id] && S.gplots[b.id].crop) return 'Something is growing there: harvest or clear it first';
    if (up.some(p => { const q = squareOf(p); return q.lv === b.lv && q.i === b.i && q.j === b.j && LG.homestead.slotOf(b.p) === 'ground'; })) return 'Someone is standing on that';
    if (LG.homestead.slotOf(b.p) === 'ground' && LG.furnish.onCell(S, b.i, b.j, b.lv)) return 'Furniture is standing there: move it first';
    if (b.p === 'stairs' && LG.furnish.onCell(S, b.i, b.j, b.lv + 1)) return 'Furniture is standing at the top: move it first';
    const store = D.pieces[b.p] && D.pieces[b.p].store || (b.p === 'cabinet' ? { materials: 40, general: 40 } : null);
    if (store) { const full = Object.keys(store).find(bag => E.total(S, bag) > E.cap(S, bag) - E.bonus(b, bag)); if (full) return 'It is still holding things: use or sell some ' + (full === 'general' ? 'general items' : full) + ' first'; }
    return null;
  }
  /* nobody is ever left floating or standing in the stream */
  function settle(S) {
    for (const p of Object.values(S.chars)) {
      const walking = p.act && p.act.stage === 'walk' && p.act.path.length;
      if (!walking && p.y) {
        const q = squareOf(p); p.y = q.lv * G.storey;
        if (q.lv && !floored(S, q.i, q.j, q.lv)) { p.y = 0; p.act = null; }
      }
      if (!walking && LG.nav.blocked(p.x, p.z, p.y)) { // called away halfway up a staircase: step back to its foot
        const q = squareOf(p), st = S.build.find(b => b.p === 'stairs' && b.i === q.i && b.j === q.j && b.lv === q.lv);
        if (st) { const f = flight(S, st).foot; p.x = f.x; p.z = f.z; p.y = q.lv * G.storey; }
      }
      if (!p.y && p.z > D.river.z0 - 0.2 && p.z < D.river.z1 + 0.2 && !D.bridges.some((b, i) => S.bridges[i] && Math.abs(p.x - b.x) < 0.95)) { p.z = D.river.z1 + 0.7; p.act = null; }
    }
  }
  /* where "go upstairs" and "go downstairs" lead from a given staircase */
  const climbTarget = (S, b, up) => { const f = flight(S, b); return up ? { x: f.top.x, z: f.top.z, y: (b.lv + 1) * G.storey } : { x: f.foot.x, z: f.foot.z, y: b.lv * G.storey }; };
  /* the way back to the ground from wherever you are upstairs */
  function groundTarget(S, who) {
    const p = S.chars[who], list = S.build.filter(b => b.p === 'stairs' && b.lv === 0).sort((a, b) => LG.dist(p, flight(S, a).foot) - LG.dist(p, flight(S, b).foot));
    return list.length ? climbTarget(S, list[0], false) : null;
  }

  /* ---------- redecorating the first house ---------- */
  function paint(S, what, id, n) {
    if (!own(D.paints, what) || !Number.isInteger(n) || !D.paints[what][n]) return no('Unknown colour');
    const h = S.house, cost = D.PAINT_COST[what];
    let target, key, name;
    if (what === 'wall') { target = h; key = 'wall'; name = 'The walls'; }
    else if (what === 'floor') { if (!Number.isInteger(id) || !D.rooms[id]) return no('Unknown room'); target = h.floors; key = id; name = 'The ' + D.rooms[id].n.toLowerCase() + ' floor'; }
    else { if (!D.tintable.includes(id)) return no('That cannot be recoloured'); target = h.tint; key = id; name = 'The ' + D.furniture.find(f => f.id === id).n.toLowerCase(); }
    if (target[key] === n) return no('It is already that colour');
    if (S.coins < cost) return no('Not enough coins');
    S.coins -= cost; target[key] = n; bump(S);
    for (const p of Object.values(S.chars)) if (p.alive) gain(p, { happiness: 2, creativity: 4 });
    return ok(name + ': ' + D.paints[what][n][0].toLowerCase());
  }
  /* k: a piece of owned furniture, or '' to put the current one away */

  /* ---------- animals growing up ---------- */
  const petStage = p => p.age >= D.petGrow.adult ? 2 : p.age >= D.petGrow.baby ? 1 : 0;
  const stageName = p => D.petStages[p.type][petStage(p)];
  const petSize = p => 0.52 + 0.48 * Math.min(1, p.age / D.petGrow.adult);
  /* well kept animals grow at full speed, neglected ones slowly */
  function grow(S, p, m) {
    if (p.age >= D.petGrow.adult) return;
    const was = petStage(p), well = p.hunger > 35 && p.thirst > 35 && p.health > 50;
    p.age = Math.min(D.petGrow.adult, p.age + m * (well ? 1 : 0.35) * (S.offline ? 0.5 : 1));
    if (petStage(p) !== was) { bump(S); LG.emit(S, 'toast', p.name + ' has grown into a ' + stageName(p).toLowerCase() + (petStage(p) === 2 && D.pets[p.type].eggs ? ' and can lay eggs 🥚' : ' ' + D.pets[p.type].e)); if (petStage(p) === 2) R.remember(S, p.name + ' is all grown up'); }
  }

  /* the AI partner only prepares soil that is cheap to prepare; bridges stay a decision for the player */
  /* the nearest placed piece of one use, counting each storey of stairs as extra walking */
  function nearestUse(S, p, use) {
    let best = null, bc = 1e9;
    for (const b of S.build) {
      if (!D.furn[b.p] || D.furn[b.p].use !== use) continue;
      const m = LG.furnish.centre(b), c = Math.hypot(p.x - m.x, p.z - m.z) + Math.abs(b.lv * G.storey - (p.y || 0)) * 4;
      if (c < bc) { bc = c; best = b; }
    }
    for (const b of S.items) {
      if (D.furn[b.p].use !== use) continue;
      const c = Math.hypot(p.x - b.x, p.z - b.z) + Math.abs(b.lv * G.storey - (p.y || 0)) * 4;
      if (c < bc) { bc = c; best = b; }
    }
    return best && { b: best, cost: bc };
  }
  /* placed beds, tubs, shelves and chairs on any floor: the partner walks to them, up the stairs if need be */
  function furnitureOptions(S, who, add) {
    const p = S.chars[who], hour = LG.clock(S).hour, night = hour >= 22 || hour < 6, up = x => x.b.lv > 0 ? ' upstairs' : '';
    if ((night && p.energy < 88) || p.energy < 25) { const n = nearestUse(S, p, 'bunk'); if (n) add(Math.max(p.energy < 25 ? 46 + (25 - p.energy) * 2.8 : 0, night ? 68 : 0) + 1 - n.cost * 0.04, night ? 'It’s bedtime' + up(n) : 'I’m exhausted', 'bunk', n.b.id); }
    if (p.hygiene < 40) { const n = nearestUse(S, p, 'soak'); if (n) add(36 + (40 - p.hygiene) / 40 * 40 + 1 - n.cost * 0.03, 'A soak in the tub' + up(n), 'soak', n.b.id); }
    if (night) return;
    if (p.creativity < 75) { const n = nearestUse(S, p, 'study'); if (n) add(15 + (75 - p.creativity) * 0.35 - n.cost * 0.03, 'Some reading' + up(n), 'study', n.b.id); }
    if (p.happiness < 70 || p.energy < 50) { const n = nearestUse(S, p, 'lounge'); if (n) add(13.5 + (70 - p.happiness) * 0.3 - n.cost * 0.03, 'A sit-down' + up(n), 'lounge', n.b.id); }
  }
  function aiOptions(S, who, add) {
    furnitureOptions(S, who, add);
    const hour = LG.clock(S).hour; if (hour >= 22 || hour < 6 || S.chars[who].energy < 25) return;
    if (E.has(S, 'supplies', 'compost')) { const i = S.plots.findIndex(p => !p.crop && !p.compost); if (i >= 0) add(28, 'This soil could use compost', 'amend', i, 'compost'); }
  }

  LG.estate = { sheltered, soilOf, suits, growth, risk, disease, bridgeSpot, floored, beside, flight, objectBox, navParts, spotRule, keepRule, settle, climbTarget, groundTarget, nearestUse, paint, petStage, stageName, petSize, grow, aiOptions };
})(globalThis.LG = globalThis.LG || {});
