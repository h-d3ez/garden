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
  (D.nodes || []).forEach(n => { if (n.type !== 'mushroom' && n.type !== 'sand') boxes.push([n.x - 0.45, n.z - 0.45, n.x + 0.45, n.z + 0.45]); });
  const wx = i => D.bounds.x0 + i * CELL, wz = j => D.bounds.z0 + j * CELL;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = wx(i), z = wz(j);
    if (boxes.some(b => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]) || Math.hypot(x - D.lake.x, z - D.lake.z) < D.lake.r + 0.3) grid[j * cols + i] = 1;
  }
  const base = grid.slice();
  /* solid things the players have built or planted, replaced as a whole */
  function setExtra(list) {
    grid.set(base);
    for (const [x0, z0, x1, z1] of list) {
      const a = Math.floor((x0 - R + 0.1 - D.bounds.x0) / CELL), b = Math.ceil((x1 + R - 0.1 - D.bounds.x0) / CELL), e = Math.floor((z0 - R + 0.1 - D.bounds.z0) / CELL), f = Math.ceil((z1 + R - 0.1 - D.bounds.z0) / CELL);
      for (let j = Math.max(0, e); j <= Math.min(rows - 1, f); j++) for (let i = Math.max(0, a); i <= Math.min(cols - 1, b); i++) { const x = wx(i), z = wz(j); if (x >= x0 - R + 0.08 && x <= x1 + R - 0.08 && z >= z0 - R + 0.08 && z <= z1 + R - 0.08) grid[j * cols + i] = 1; }
    }
  }
  const ci = x => LG.clamp(Math.round((x - D.bounds.x0) / CELL), 0, cols - 1);
  const cj = z => LG.clamp(Math.round((z - D.bounds.z0) / CELL), 0, rows - 1);
  const blocked = (x, z) => x < D.bounds.x0 || x > D.bounds.x1 || z < D.bounds.z0 || z > D.bounds.z1 || grid[cj(z) * cols + ci(x)] === 1;

  function nearestFree(i, j) {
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
  function clear(a, b) {
    const n = Math.ceil(LG.dist(a, b) / (CELL / 3));
    for (let k = 0; k <= n; k++) { const t = n ? k / n : 0; if (blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false; }
    return true;
  }
  /* returns a list of waypoints, or null when unreachable */
  function path(from, to) {
    const s = nearestFree(ci(from.x), cj(from.z)), g = nearestFree(ci(to.x), cj(to.z));
    if (!s || !g) return null;
    const start = s[1] * cols + s[0], goal = g[1] * cols + g[0];
    const end = blocked(to.x, to.z) ? { x: wx(g[0]), z: wz(g[1]) } : { x: to.x, z: to.z };
    if (clear(from, end)) return [end];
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
      let k = pts.length - 1; while (k > i && !clear(at, pts[k])) k--;
      out.push(pts[k]); at = pts[k]; i = k + 1;
    }
    return out;
  }
  LG.nav = { setExtra, path, blocked, clear };
})(globalThis.LG = globalThis.LG || {});
