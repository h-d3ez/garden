/* The free indoor grid: furniture goes anywhere on a quarter-step grid inside the house or on any built floor, can be turned,
   moved and put away, and keeps clear of walls, doors, stairs, people and other furniture. Pure logic, no DOM, no rendering. */
(function (LG) {
  'use strict';
  const D = LG.data, E = LG.economy, G = D.grid;
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const ok = msg => ({ ok: true, msg }), no = msg => ({ ok: false, msg });
  const STEP = 0.25, MAX_ITEMS = 120, HOUSE = [-11.88, -13.88, -0.12, -4.12];
  const snap = v => Math.round(v / STEP) * STEP;
  const soft = p => !!D.furn[p].soft;
  const size = (p, r) => { const s = D.indoor[p]; return r % 2 ? [s.d, s.w] : [s.w, s.d]; };
  const boxOf = b => { const [w, d] = size(b.p, b.r); return [b.x - w / 2, b.z - d / 2, b.x + w / 2, b.z + d / 2]; };
  const hit = (a, b, pad) => { pad = pad || 0; return a[0] < b[2] - pad && a[2] > b[0] + pad && a[1] < b[3] - pad && a[3] > b[1] + pad; };
  const H = () => LG.homestead, Es = () => LG.estate;
  const stairsAt = (S, i, j, lv) => S.build.some(b => b.p === 'stairs' && b.i === i && b.j === j && b.lv === lv);

  /* can furniture stand on this spot of this storey? the first house is its own floor; elsewhere it needs a built floor */
  function floorAt(S, x, z, lv) {
    if (lv === 0 && x > HOUSE[0] && x < HOUSE[2] && z > HOUSE[1] && z < HOUSE[3]) return true;
    const i = Math.floor((x - G.x0) / G.cell), j = Math.floor((z - G.z0) / G.cell);
    const f = S.build.find(b => b.i === i && b.j === j && b.lv === lv && (b.p === 'floor' || b.p === 'foundation'));
    return !!f && !stairsAt(S, i, j, lv) && !(lv > 0 && stairsAt(S, i, j, lv - 1));
  }
  const edgeBox = (b, pad) => { const x = G.x0 + b.i * G.cell, z = G.z0 + b.j * G.cell; return b.e === 'n' ? [x, z - pad, x + G.cell, z + pad] : [x - pad, z, x + pad, z + G.cell]; };
  const thin = (s, pad) => [Math.min(s[0], s[2]) - pad, Math.min(s[1], s[3]) - pad, Math.max(s[0], s[2]) + pad, Math.max(s[1], s[3]) + pad];

  /* why this piece cannot stand here, or null */
  function reason(S, p, x, z, lv, r, ignore) {
    if (!own(D.indoor, p)) return 'That does not fit indoors';
    if (![lv, r].every(Number.isInteger) || lv < 0 || lv >= G.levels || r < 0 || r > 3 || !Number.isFinite(x) || !Number.isFinite(z)) return 'Not a place';
    const me = { p, x, z, r }, bx = boxOf(me);
    for (let a = bx[0] + 0.01; a <= bx[2]; a += STEP) for (let c = bx[1] + 0.01; c <= bx[3]; c += STEP) if (!floorAt(S, Math.min(a, bx[2] - 0.01), Math.min(c, bx[3] - 0.01), lv)) return 'It has to stand on a floor, inside the walls';
    if (lv === 0) {
      if (D.walls.some(w => hit(bx, thin(w, 0.08)))) return 'A wall is in the way';
      if (D.doorways.some(d => hit(bx, d))) return 'That would block a doorway';
      if (!soft(p) && D.furniture.some(f => hit(bx, [f.x - f.w / 2, f.z - f.d / 2, f.x + f.w / 2, f.z + f.d / 2], 0.02))) return 'Something is already there';
    }
    for (const b of S.build) {
      if (b.lv !== lv) continue; const slot = H().slotOf(b.p);
      if (slot === 'edge' && D.pieces[b.p].solid && hit(bx, edgeBox(b, 0.1))) return 'A wall is in the way';
      if (slot === 'edge' && b.p === 'door' && hit(bx, edgeBox(b, 0.85))) return 'That would block a doorway';
      if (slot === 'object' && !soft(p) && hit(bx, Es().objectBox(b), 0.02)) return 'Something is already there';
    }
    for (const o of S.items) {
      if (o.id === ignore || o.lv !== lv || soft(o.p) !== soft(p)) continue;
      if (hit(bx, boxOf(o), 0.02)) return 'Something is already there';
    }
    if (!soft(p)) {
      const pad = [bx[0] - 0.3, bx[1] - 0.3, bx[2] + 0.3, bx[3] + 0.3];
      if ([...Object.values(S.chars), ...S.kids].some(m => (m.alive === undefined || m.alive) && LG.nav.level(m.y || 0) === lv && m.x > pad[0] && m.x < pad[2] && m.z > pad[1] && m.z < pad[3])) return 'Someone is standing there';
    }
    return null;
  }
  const bump = S => { S.revision = (S.revision || 0) + 1; H().sync(S); };

  function put(S, p, x, z, lv, r) {
    if (!own(D.indoor, p)) return no('That does not fit indoors');
    x = snap(x); z = snap(z); r = r || 0;
    if (S.items.length >= MAX_ITEMS) return no('The house cannot hold more');
    const why = reason(S, p, x, z, lv, r); if (why) return no(why);
    if (!E.take(S, 'furniture', p)) return no('You have none of those. Buy or craft one first');
    S.items.push({ id: S.nextBuild++, p, x, z, lv, r }); bump(S); return ok(D.furn[p].n + ' placed');
  }
  const find = (S, id) => S.items.find(o => o.id === id);
  function move(S, id, x, z, lv, r) {
    const o = find(S, id); if (!o) return no('That is no longer there');
    x = snap(x); z = snap(z); r = r === undefined ? o.r : r;
    const why = reason(S, o.p, x, z, lv, r, id); if (why) return no(why);
    Object.assign(o, { x, z, lv, r }); bump(S); return ok('Moved');
  }
  function rotate(S, id) {
    const o = find(S, id); if (!o) return no('That is no longer there');
    const r = (o.r + 1) % 4, why = reason(S, o.p, o.x, o.z, o.lv, r, id); if (why) return no('No room to turn it: ' + why.toLowerCase());
    o.r = r; bump(S); return ok('Turned');
  }
  function stow(S, id) {
    const o = find(S, id); if (!o) return no('That is no longer there');
    if (!E.room(S, 'furniture')) return no('Furniture storage is full');
    E.add(S, 'furniture', o.p); S.items.splice(S.items.indexOf(o), 1); bump(S); return ok('Put away');
  }
  function command(S, who, a) {
    switch (a.op) {
      case 'fput': return put(S, a.p, +a.x, +a.z, a.lv, a.r);
      case 'fmove': return move(S, a.id, +a.x, +a.z, a.lv, a.r);
      case 'frotate': return rotate(S, a.id);
      case 'fstow': return stow(S, a.id);
    }
    return no('Unknown request');
  }

  /* where to stand to use a piece: its front first, then its other sides, whichever is open */
  function beside(S, b) {
    const [w, d] = size(b.p, 0), th = b.r * Math.PI / 2, c = Math.cos(th), s = Math.sin(th), y = b.lv * G.storey;
    const cands = [[0, d / 2 + 0.55], [w / 2 + 0.55, 0], [-w / 2 - 0.55, 0], [0, -d / 2 - 0.55]].map(([lx, lz]) => ({ x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c }));
    const open = cands.find(q => floorAt(S, q.x, q.z, b.lv) && !LG.nav.blocked(q.x, q.z, y)) || cands[0];
    return { x: open.x, z: open.z, y, face: Math.atan2(b.x - open.x, b.z - open.z) };
  }
  const centre = b => b.x !== undefined ? { x: b.x, z: b.z } : { x: G.x0 + b.i * 2 + 1, z: G.z0 + b.j * 2 + 1 };
  /* is anything standing on this cell of this storey (used before a floor is taken away)? */
  const onCell = (S, i, j, lv) => S.items.some(o => o.lv === lv && hit(boxOf(o), [G.x0 + i * G.cell, G.z0 + j * G.cell, G.x0 + (i + 1) * G.cell, G.z0 + (j + 1) * G.cell]));

  LG.furnish = { reason, put, move, rotate, stow, command, beside, boxOf, size, floorAt, centre, onCell, snap, MAX_ITEMS, HOUSE };
})(globalThis.LG = globalThis.LG || {});
