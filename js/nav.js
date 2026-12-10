/* Grid pathfinding (A* + line-of-sight smoothing) over the shared world layout. */
(function (LG) {
  'use strict';
  const D = LG.data, CELL = 0.4, R = 0.28;
  const cols = Math.ceil((D.bounds.x1 - D.bounds.x0) / CELL) + 1, rows = Math.ceil((D.bounds.z1 - D.bounds.z0) / CELL) + 1;
  const grid = new Uint8Array(cols * rows);
  const boxes = [];
  [...D.walls, ...D.fences].forEach(([a, b, c, d]) => boxes.push([Math.min(a, c) - R, Math.min(b, d) - R, Math.max(a, c) + R, Math.max(b, d) + R]));
  D.furniture.forEach(f => boxes.push([f.x - f.w / 2 - 0.15, f.z - f.d / 2 - 0.15, f.x + f.w / 2 + 0.15, f.z + f.d / 2 + 0.15]));
  D.trees.forEach(([x, z]) => boxes.push([x - 0.5, z - 0.5, x + 0.5, z + 0.5]));
  (D.nodes || []).forEach(n => { if (!['mushroom', 'sand', 'bloom'].includes(n.type)) boxes.push([n.x - 0.45, n.z - 0.45, n.x + 0.45, n.z + 0.45]); });
  if (D.river) boxes.push([D.bounds.x0 - 1, D.river.z0 - 0.1, D.bounds.x1 + 1, D.river.z1 + 0.1]);
  const wx = i => D.bounds.x0 + i * CELL, wz = j => D.bounds.z0 + j * CELL;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = wx(i), z = wz(j);
    if (boxes.some(b => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]) || Math.hypot(x - D.lake.x, z - D.lake.z) < D.lake.r + 0.3) grid[j * cols + i] = 1;
  }
  const base = grid.slice();
  /* one grid per storey: the ground, plus upper floors that only exist where somebody has laid one */
  const STOREY = D.grid ? D.grid.storey : 1.5, LEVELS = D.grid ? D.grid.levels : 1;
  const grids = [grid, ...Array.from({ length: LEVELS - 1 }, () => new Uint8Array(cols * rows).fill(1))];
  const level = y => LG.clamp(Math.round((y || 0) / STOREY), 0, LEVELS - 1);
  let stairs = [], version = 0;
  function paint(g, [x0, z0, x1, z1], value, pad) {
    const a = Math.floor((x0 - pad - D.bounds.x0) / CELL), b = Math.ceil((x1 + pad - D.bounds.x0) / CELL), e = Math.floor((z0 - pad - D.bounds.z0) / CELL), f = Math.ceil((z1 + pad - D.bounds.z0) / CELL);
    for (let j = Math.max(0, e); j <= Math.min(rows - 1, f); j++) for (let i = Math.max(0, a); i <= Math.min(cols - 1, b); i++) { const x = wx(i), z = wz(j); if (x >= x0 - pad && x <= x1 + pad && z >= z0 - pad && z <= z1 + pad) g[j * cols + i] = value; }
  }
  /* solid things the players have built or planted, replaced as a whole.
     open: places made passable again (bridges). upper: [{ floors, solids }] for storey 1, 2, … links: staircases */
  function setExtra(list, open = [], upper = [], links = []) {
    version++;
    grid.set(base);
    for (const box of list) paint(grid, box, 1, R - 0.08);
    for (const box of open) paint(grid, box, 0, 0);
    for (let lv = 1; lv < LEVELS; lv++) {
      const g = grids[lv], u = upper[lv - 1]; g.fill(1); if (!u) continue;
      for (const box of u.floors) paint(g, box, 0, 0.001);
      for (const box of u.solids) paint(g, box, 1, R - 0.08);
    }
    stairs = links.slice(0, 12);
  }
  const ci = x => LG.clamp(Math.round((x - D.bounds.x0) / CELL), 0, cols - 1);
  const cj = z => LG.clamp(Math.round((z - D.bounds.z0) / CELL), 0, rows - 1);
  const blocked = (x, z, y) => x < D.bounds.x0 || x > D.bounds.x1 || z < D.bounds.z0 || z > D.bounds.z1 || grids[level(y)][cj(z) * cols + ci(x)] === 1;

  function nearestFree(grid, i, j) {
    if (!grid[j * cols + i]) return [i, j];
    for (let r = 1; r < 16; r++) {
      let best = null, bd = 1e9;
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
        const x = i + a, y = j + b;
        if (x < 0 || y < 0 || x >= cols || y >= rows || grid[y * cols + x]) continue;
        const d = a * a + b * b; if (d < bd) { bd = d; best = [x, y]; }
      }
      if (best) return best;
    }
    return null;
  }
  function clear(a, b, y = a.y) {
    const n = Math.ceil(LG.dist(a, b) / (CELL / 3));
    for (let k = 0; k <= n; k++) { const t = n ? k / n : 0; if (blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, y)) return false; }
    return true;
  }
  /* waypoints on one storey, or null when unreachable */
  function flat(lv, from, to) {
    const grid = grids[lv], y = lv * STOREY;
    const s = nearestFree(grid, ci(from.x), cj(from.z)), g = nearestFree(grid, ci(to.x), cj(to.z));
    if (!s || !g) return null;
    const start = s[1] * cols + s[0], goal = g[1] * cols + g[0];
    const end = blocked(to.x, to.z, y) ? { x: wx(g[0]), z: wz(g[1]) } : { x: to.x, z: to.z };
    if (clear(from, end, y)) return [end];
    /* Float64 and a visited set: with rounded costs a node could look improvable forever and flood the queue */
    const done = new Uint8Array(cols * rows), cost = new Float64Array(cols * rows).fill(Infinity), prev = new Int32Array(cols * rows).fill(-1), heap = [];
    const push = (f, n) => { heap.push([f, n]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = i * 2 + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
    const h = n => Math.hypot(n % cols - g[0], Math.floor(n / cols) - g[1]);
    cost[start] = 0; push(h(start), start);
    while (heap.length) {
      const n = pop()[1];
      if (n === goal) break;
      if (done[n]) continue;
      done[n] = 1;
      const x = n % cols, y = (n / cols) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue;
        const nx = x + a, ny = y + b;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || grid[ny * cols + nx] || done[ny * cols + nx]) continue;
        if (a && b && (grid[y * cols + nx] || grid[ny * cols + x])) continue;
        const m = ny * cols + nx, c = cost[n] + (a && b ? 1.414 : 1);
        if (c < cost[m]) { cost[m] = c; prev[m] = n; push(c + h(m), m); }
      }
    }
    if (prev[goal] < 0 && goal !== start) return null;
    const pts = [];
    for (let n = goal; n >= 0 && n !== start; n = prev[n]) pts.push({ x: wx(n % cols), z: wz((n / cols) | 0) });
    pts.reverse(); pts.push(end);
    const out = []; let at = from, i = 0;
    while (i < pts.length) {
      let k = pts.length - 1; while (k > i && !clear(at, pts[k], y)) k--;
      out.push(pts[k]); at = pts[k]; i = k + 1;
    }
    return out;
  }
  const at = (q, lv) => ({ x: q.x, z: q.z, y: lv * STOREY });
  const length = (from, pts) => pts.reduce((n, q) => { const d = Math.hypot(q.x - from.x, q.z - from.z) + Math.abs((q.y || 0) - (from.y || 0)); from = q; return n + d; }, 0);
  /* walk to a staircase, climb or descend it, and carry on from there; shortest of the choices */
  function route(from, lv, to, goal, detoured) {
    if (lv === goal) {
      const p = flat(lv, from, to);
      if (p) return p.map(q => at(q, lv));
      if (!lv || detoured) return null; // two separate upper floors are joined through the ground
    }
    const dir = lv < goal ? 1 : -1;
    let best = null, bd = Infinity;
    for (const st of stairs) {
      if (st.lv !== (dir > 0 ? lv : lv - 1)) continue;
      const entry = dir > 0 ? st.foot : st.top, climb = dir > 0 ? [at(st.base, lv), at(st.top, lv + 1)] : [at(st.base, lv - 1), at(st.foot, lv - 1)];
      const first = flat(lv, from, entry); if (!first) continue;
      const last = climb[climb.length - 1], rest = route(last, lv + dir, to, goal, detoured || lv === goal); if (!rest) continue;
      const all = [...first.map(q => at(q, lv)), ...(dir > 0 ? climb : [at(st.top, lv), ...climb]), ...rest], d = length(at(from, lv), all);
      if (d < bd) { bd = d; best = all; }
    }
    return best;
  }
  /* returns a list of waypoints, or null when unreachable. y says which storey. */
  function path(from, to) {
    const a = level(from.y), b = level(to.y);
    if (!a && !b) return flat(0, from, to);
    return route(from, a, to, b, false);
  }
  LG.nav = { setExtra, path, blocked, clear, level, version: () => version };
})(globalThis.LG = globalThis.LG || {});
