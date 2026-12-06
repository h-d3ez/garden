/* 3D for the wider world: forest, orchard, building land, buildings, children. Reads state; never changes it. */
(function (LG) {
  'use strict';
  function create(sc, kit) {
    const D = LG.data, C = LG.chars3d, H = () => LG.homestead, { M, sph, cyl, box, cone, part, group } = C, { label, flat, bake } = kit, G = D.grid, V = D.river;
    const empty = g => { while (g.children.length) g.remove(g.children[0]); };
    const tagged = (g, data) => { g.userData = data; return g; };
    const solid = (g, geo, color, x, y, z) => part(g, geo, color, x, y, z);

    /* ground markings and signs */
    const signs = [label('North meadow', 0, 3, -33), label('Forest', -31, 3, -19), label('Orchard', 30, 2.6, -21), label('Flower garden', 29, 2, 8), label('Building land', 0, 2, 16.8)];
    flat(-19.7, 1, 10.6, 1.2, 0xe9d9b0, 0.012); flat(18.9, 1, 23.4, 1.2, 0xe9d9b0, 0.012); flat(30, -1, 1.2, 5, 0xe9d9b0, 0.013); flat(0, 16.6, 40, 1.2, 0xe9d9b0, 0.014);

    /* forest scenery: merged afterwards because it never moves */
    const woods = group(sc), dark = new THREE.MeshLambertMaterial({ color: 0x2f7350 }), light = new THREE.MeshLambertMaterial({ color: 0x5a9e55 });
    const clearOf = (x, z) => !D.nodes.some(n => Math.hypot(x - n.x, z - n.z) < 2.6 || Math.hypot(x - n.sx, z - n.sz) < 1.8);
    for (let i = 0; i < 90; i++) {
      const x = -38.5 + (i * 7.77) % 15, z = -26 + (i * 5.31) % 52; if (!clearOf(x, z) || x > -23.5 || Math.abs(z - 1) < 1.8 || z < V.z1 + 1.2) continue;
      const g = group(woods, x, 0, z); g.scale.setScalar(0.65 + (i % 4) * 0.14); part(g, cyl(0.16, 0.24, 1.2, 7), 0x6f4a2e, 0, 0.6, 0);
      if (i % 3) { part(g, cone(0.85, 1.3, 8), dark, 0, 1.7, 0); part(g, cone(0.6, 1, 8), dark, 0, 2.45, 0); } else part(g, sph(0.8, 10, 8), light, 0, 1.8, 0);
    }
    for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2; part(woods, sph(1.2 + (i % 3) * 0.7, 8, 6), i % 2 ? light : dark, Math.cos(a) * 52, 0.4, Math.sin(a) * 47 + 3); }
    bake(woods);

    /* the stream, the meadow beyond it, and the two bridge sites */
    const width = D.bounds.x1 - D.bounds.x0 + 8, midZ = (V.z0 + V.z1) / 2;
    flat(0, midZ, width, V.z1 - V.z0 + 0.7, 0xd9c690, 0.014);
    const streamM = new THREE.MeshLambertMaterial({ color: 0x4fb4d8 });
    flat(0, midZ, width, V.z1 - V.z0, streamM, 0.03);
    const ripples = Array.from({ length: 16 }, (_, i) => flat(-38 + i * 5, midZ - 0.7 + (i % 3) * 0.7, 0.9, 0.08, 0xbfeaf6, 0.045));
    const meadow = group(sc);
    for (let i = 0; i < 150; i++) {
      const x = -38 + (i * 11.37) % 76, z = -35.4 + (i * 4.71) % 10.8; if (!clearOf(x, z) || D.bridges.some(b => Math.abs(x - b.x) < 1.6 && z > -27)) continue;
      if (i % 4 === 0) { part(meadow, cyl(0.012, 0.012, 0.22, 4), 0x69b866, x, 0.11, z); part(meadow, sph(0.09, 6, 5), [0xff8fb1, 0xffd666, 0xffffff, 0xb69cff][i % 3], x, 0.25, z); }
      else part(meadow, cone(0.09, 0.28 + (i % 3) * 0.08, 4), 0x69b866, x, 0.14, z);
    }
    bake(meadow);
    const bridgeObjs = D.bridges.map((b, i) => {
      const g = tagged(group(sc, b.x, 0, midZ), { kind: 'bridge', i }), len = V.z1 - V.z0 + 1.1, deck = group(g), site = group(g);
      for (let k = 0; k < 11; k++) part(deck, box(1.9, 0.09, len / 11 - 0.03), k % 2 ? 0xc9955f : 0xb9824f, 0, 0.09, -len / 2 + (k + 0.5) * len / 11);
      [-0.9, 0.9].forEach(x => { part(deck, box(0.08, 0.08, len), 0x8a5632, x, 0.65, 0); [-1, -0.33, 0.33, 1].forEach(q => part(deck, box(0.11, 0.62, 0.11), 0x8a5632, x, 0.36, q * (len / 2 - 0.1))); });
      [-0.85, 0.85].forEach(x => { part(site, box(0.12, 0.7, 0.12), 0x8a5632, x, 0.35, len / 2 + 0.15); part(site, sph(0.1, 8, 6), 0xffd666, x, 0.75, len / 2 + 0.15); });
      part(site, box(1.7, 0.1, 0.1), 0xd9a96a, 0, 0.55, len / 2 + 0.15); part(site, box(1.2, 0.28, 0.7), 0xc9955f, 0.1, 0.18, len / 2 + 0.9);
      flat(b.x, -19.6, 1.2, 2.6, 0xe9d9b0, 0.015); flat(b.x, -25.6, 1.2, 2.8, 0xe9d9b0, 0.015);
      return { g, deck, site };
    });

    const nodeObjs = D.nodes.map((n, i) => {
      const g = tagged(group(sc, n.x, 0, n.z), { kind: 'node', i }), full = group(g), spent = group(g);
      if (n.type === 'wood') { part(full, cyl(0.26, 0.34, 1.6, 9), 0x8a5632, 0, 0.8, 0); part(full, sph(0.95, 12, 10), 0x4c9a4a, 0, 2.1, 0); part(full, sph(0.6, 10, 8), 0x5cae55, 0.55, 1.75, 0.2); part(full, box(0.3, 0.12, 0.05), 0xf2d29b, 0, 0.85, 0.33); part(spent, cyl(0.3, 0.36, 0.32, 10), 0x8a5632, 0, 0.16, 0); part(spent, cyl(0.28, 0.28, 0.02, 10), 0xd9b27c, 0, 0.33, 0); }
      else if (n.type === 'stone') { [[0, 0.35, 0, 0.55], [0.42, 0.2, 0.2, 0.32], [-0.4, 0.18, -0.15, 0.3]].forEach(([x, y, z, r]) => part(full, sph(r, 7, 5), 0x9aa0a8, x, y, z).scale.y = 0.75); part(full, sph(0.09, 6, 5), 0xb86a45, 0.15, 0.62, 0.3); part(spent, sph(0.22, 6, 4), 0x80868e, 0, 0.08, 0).scale.y = 0.45; }
      else if (n.type === 'mushroom') { [[0, 0, 1], [0.35, 0.2, 0.7], [-0.3, 0.15, 0.8], [0.1, -0.32, 0.6]].forEach(([x, z, s]) => { part(full, cyl(0.05 * s, 0.07 * s, 0.24 * s, 7), 0xfff0dc, x, 0.12 * s, z); part(full, sph(0.17 * s, 10, 6), 0xd9483b, x, 0.26 * s, z).scale.y = 0.6; part(spent, cyl(0.05 * s, 0.06 * s, 0.05, 6), 0xd9c7a8, x, 0.03, z); }); }
      else if (n.type === 'ore') { [[0, 0.4, 0, 0.62], [0.45, 0.24, 0.2, 0.36]].forEach(([x, y, z, r]) => part(full, sph(r, 7, 5), 0x555a66, x, y, z)); [[0.1, 0.75, 0.38], [-0.3, 0.45, 0.45], [0.5, 0.4, 0.45]].forEach(([x, y, z]) => part(full, sph(0.11, 6, 5), 0xd9863f, x, y, z)); part(spent, sph(0.28, 6, 4), 0x555a66, 0, 0.1, 0); }
      else if (n.type === 'oldwood') { part(full, cyl(0.38, 0.52, 2.2, 10), 0x6f4a2e, 0, 1.1, 0); [[0, 2.9, 0, 1.25], [0.8, 2.4, 0.25, 0.75], [-0.75, 2.5, -0.2, 0.8], [0, 3.8, 0, 0.7]].forEach(([x, y, z, r]) => part(full, sph(r, 12, 10), 0x357a45, x, y, z)); part(spent, cyl(0.46, 0.54, 0.4, 12), 0x6f4a2e, 0, 0.2, 0); part(spent, cyl(0.4, 0.4, 0.03, 12), 0xf2d29b, 0, 0.42, 0); }
      else if (n.type === 'bloom') { for (let k = 0; k < 12; k++) { const a = k * 2.4, r = 0.15 + (k % 4) * 0.17, x = Math.cos(a) * r, z = Math.sin(a) * r; part(full, cyl(0.015, 0.015, 0.34, 4), 0x4fa35a, x, 0.17, z); part(full, sph(0.1, 8, 6), [0xe0305a, 0xff7fb0, 0x9b7bd8, 0xffffff, 0xffa04a][k % 5], x, 0.38, z); part(spent, cyl(0.015, 0.015, 0.1, 4), 0x4fa35a, x, 0.05, z); } }
      else { part(full, sph(0.7, 12, 7), 0xefd58f, 0, 0, 0).scale.y = 0.4; part(full, box(0.07, 0.6, 0.07), 0x8a5632, 0.25, 0.5, 0); part(spent, sph(0.7, 12, 6), 0xd9c07d, 0, -0.03, 0).scale.y = 0.15; }
      return { g, full, spent };
    });

    /* orchard */
    const lockSigns = { orchard: tagged(group(sc, 30, 0, -4.5), { kind: 'locked', k: 'orchard' }), flowers: tagged(group(sc, 29, 0, 9), { kind: 'locked', k: 'flowers' }) };
    for (const g of Object.values(lockSigns)) { part(g, box(0.14, 1, 0.14), 0x8a5632, 0, 0.5, 0); part(g, box(1.7, 0.8, 0.12), 0xd9a96a, 0, 1.25, 0); part(g, box(0.3, 0.28, 0.06), 0xffd666, 0, 1.2, 0.1); part(g, new THREE.TorusGeometry(0.1, 0.03, 6, 10, Math.PI), 0xffd666, 0, 1.34, 0.1); }
    const treeObjs = Array.from({ length: D.ORCHARD }, (_, i) => { const p = D.orchardPos(i), g = tagged(group(sc, p.x, 0, p.z), { kind: 'orchard', i }); const mound = part(g, cyl(0.9, 1.05, 0.12, 16), 0x9a7350, 0, 0.06, 0); return { g, mound, tree: group(g), key: '' }; });
    function buildTree(o, t, season) {
      empty(o.tree); if (!t.kind) return; const f = D.fruits[t.kind], grown = t.age >= f.grow, ripe = H().ripeTree(t);
      const leaf = t.water < 8 ? 0xa89a52 : season === 3 ? 0xb9c9bd : season === 2 ? 0xb59a3e : t.kind === 'cherry' && season === 0 ? 0xf6b8cc : t.kind === 'lemon' ? 0x7cb84a : 0x4fa35a;
      part(o.tree, cyl(0.12, 0.2, 1.3, 8), 0x8a5632, 0, 0.65, 0);
      const crown = [[0, 1.75, 0, 0.78], [0.5, 1.45, 0.15, 0.48], [-0.48, 1.55, -0.1, 0.5], [0.05, 2.25, 0, 0.45]];
      crown.forEach(([x, y, z, r]) => part(o.tree, sph(r, 12, 10), leaf, x, y, z));
      if (ripe || grown && t.fruit > f.cycle * 0.55) for (let k = 0; k < 11; k++) { const a = k * 2.4, y = 1.35 + (k % 5) * 0.22; part(o.tree, sph(ripe ? 0.11 : 0.06, 8, 6), ripe ? f.col : 0x9fc45a, Math.cos(a) * 0.72, y, Math.sin(a) * 0.72); }
    }

    /* building land */
    const land = flat(0, 25, 48, 14, 0xb9d39a, 0.008), lines = group(sc);
    for (let i = 0; i <= G.cols; i++) flat(0, 0, 0.04, G.rows * G.cell, 0xffffff, 0.03, lines).position.set(G.x0 + i * G.cell, 0.03, G.z0 + G.rows);
    for (let j = 0; j <= G.rows; j++) flat(0, 0, G.cols * G.cell, 0.04, 0xffffff, 0.03, lines).position.set(0, 0.03, G.z0 + j * G.cell);
    bake(lines);
    const posts = group(sc); [[-24.2, 17.8], [24.2, 17.8], [-24.2, 32.2], [24.2, 32.2]].forEach(([x, z]) => { part(posts, box(0.25, 0.8, 0.25), 0xc9955f, x, 0.4, z); part(posts, sph(0.17, 8, 6), 0xffd666, x, 0.9, z); });

    const roofM = new THREE.MeshLambertMaterial({ color: 0xc8645a }), glassM = new THREE.MeshLambertMaterial({ color: 0x9fd8ee, transparent: true, opacity: 0.65 });
    const lampM = new THREE.MeshLambertMaterial({ color: 0xfff0b0 });
    function furnitureMesh(g, k) {
      if (k === 'pantry' || k === 'shed' || k === 'barn') {
        const wall = k === 'pantry' ? 0xf2e3c6 : k === 'shed' ? 0xb9824f : 0xc0503f, top = k === 'pantry' ? 0x6f9469 : k === 'shed' ? 0x6b5b4a : 0x7a3b32, h = k === 'barn' ? 1.25 : 1.05;
        part(g, box(1.45, h, 1.35), wall, 0, h / 2, 0); const cap = part(g, cone(1.15, 0.62, 4), top, 0, h + 0.3, 0); cap.rotation.y = Math.PI / 4;
        part(g, box(k === 'barn' ? 0.72 : 0.44, 0.72, 0.05), 0x6f4a2e, 0, 0.37, 0.69);
        if (k === 'pantry') [-0.46, 0.46].forEach(x => part(g, cyl(0.13, 0.13, 0.28, 10), 0xd9a441, x, 0.15, 0.82));
        else if (k === 'shed') [0, 0.14].forEach((y, n) => part(g, cyl(0.09, 0.09, 0.5, 8), 0x8a5632, 0.52, 0.1 + y, 0.84 - n * 0.06).rotation.z = Math.PI / 2);
        else { [-0.5, 0.5].forEach(x => part(g, box(0.07, h, 0.07), 0xfff0dc, x, h / 2, 0.7)); part(g, box(0.34, 0.28, 0.3), 0xe8c66a, 0.58, 0.14, 0.82); }
        return;
      }
      const leg = (x, z, h, col) => part(g, cyl(0.05, 0.05, h, 6), col, x, h / 2, z);
      if (k === 'bed') { part(g, box(1.2, 0.28, 1.75), 0x9a6a41, 0, 0.2, 0); part(g, box(1.1, 0.18, 1.65), 0xfff8f0, 0, 0.42, 0); part(g, box(1.12, 0.07, 0.95), 0x7fb3e0, 0, 0.53, 0.34); part(g, box(0.7, 0.12, 0.35), 0xffffff, 0, 0.56, -0.55); part(g, box(1.2, 0.8, 0.12), 0x8a5632, 0, 0.4, -0.86); }
      else if (k === 'crib') { part(g, box(0.9, 0.12, 0.65), 0xfff0dc, 0, 0.32, 0); [-1, 1].forEach(s => { [-0.42, -0.14, 0.14, 0.42].forEach(x => part(g, box(0.05, 0.48, 0.05), 0xd9a96a, x, 0.46, s * 0.33)); part(g, box(0.95, 0.07, 0.07), 0xc9955f, 0, 0.72, s * 0.33); part(g, box(0.08, 0.75, 0.72), 0xc9955f, s * 0.47, 0.38, 0); }); }
      else if (k === 'chair') { part(g, box(0.55, 0.09, 0.55), 0xc9955f, 0, 0.45, 0); part(g, box(0.55, 0.6, 0.09), 0xc9955f, 0, 0.78, -0.24); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => leg(a * 0.22, b * 0.22, 0.45, 0x8a5632)); }
      else if (k === 'sofa') { part(g, box(1.45, 0.34, 0.75), 0xe0896f, 0, 0.24, 0); part(g, box(1.45, 0.55, 0.22), 0xe0896f, 0, 0.62, -0.28); [-1, 1].forEach(s => part(g, box(0.2, 0.3, 0.75), 0xc46f57, s * 0.68, 0.52, 0)); }
      else if (k === 'table') { part(g, cyl(0.62, 0.62, 0.08, 20), 0xb9824f, 0, 0.7, 0); part(g, cyl(0.09, 0.15, 0.68), 0x8a5632, 0, 0.34, 0); part(g, cyl(0.09, 0.07, 0.18), 0x6fa8c9, 0, 0.84, 0); part(g, sph(0.09, 8, 6), 0xffd666, 0, 1, 0); }
      else if (k === 'cabinet') { part(g, box(1.1, 1.3, 0.55), 0x9a6a41, 0, 0.65, 0); [-0.06, 0.06].forEach(x => part(g, sph(0.035, 6, 6), 0xffd666, x, 0.72, 0.3)); part(g, box(0.02, 1.2, 0.02), 0x6f4a2e, 0, 0.65, 0.285); }
      else if (k === 'bookshelf') { part(g, box(1.15, 1.45, 0.35), 0x8a5632, 0, 0.73, 0); for (let i = 0; i < 12; i++) part(g, box(0.17, 0.3, 0.08), [0xe8605a, 0x6fa8c9, 0xffd666, 0x7fbf72][i % 4], -0.36 + (i % 4) * 0.24, 0.38 + Math.floor(i / 4) * 0.4, 0.18); }
      else if (k === 'lamp') { part(g, cyl(0.2, 0.24, 0.07), 0x6b5b7a, 0, 0.04, 0); part(g, cyl(0.03, 0.03, 1), 0x6b5b7a, 0, 0.55, 0); part(g, cyl(0.17, 0.3, 0.32, 14), lampM, 0, 1.15, 0); }
      else if (k === 'plant') { part(g, cyl(0.25, 0.18, 0.35, 12), 0xc46f57, 0, 0.18, 0); [[0, 0.62, 0], [0.18, 0.5, 0.05], [-0.16, 0.52, -0.05]].forEach(([x, y, z]) => part(g, sph(0.2, 9, 7), 0x4fa35a, x, y, z)); }
      else if (k === 'rug') { part(g, box(1.7, 0.03, 1.3), 0xc96f8a, 0, 0.1, 0); part(g, box(1.2, 0.035, 0.85), 0xf2d29b, 0, 0.104, 0); }
      else if (k === 'toybox') { part(g, box(0.85, 0.42, 0.55), 0x6fa8c9, 0, 0.22, 0); part(g, sph(0.15, 10, 8), 0xe8605a, -0.18, 0.52, 0); part(g, box(0.2, 0.2, 0.2), 0xffd666, 0.18, 0.52, 0); }
      else if (k === 'bathtub') { part(g, box(1.5, 0.45, 0.85), 0xffffff, 0, 0.25, 0); part(g, box(1.3, 0.04, 0.66), 0x8fd3ee, 0, 0.49, 0); }
    }
    const built = group(sc); let shells = [], roofs = [], things = [], builtKey = '';
    const release = o => { if (o.geometry && o.geometry.userData && o.geometry.userData.merged) o.geometry.dispose(); o.children.forEach(release); };
    function rebuild(S) {
      release(built); empty(built); things = [];
      shells = Array.from({ length: G.levels }, () => group(built)); roofs = Array.from({ length: G.levels }, () => group(built));
      for (const b of S.build) {
        const x = G.x0 + b.i * G.cell, z = G.z0 + b.j * G.cell, y = b.lv * G.storey, slot = H().slotOf(b.p), shell = shells[b.lv];
        if (slot === 'edge') {
          const alongX = b.e === 'n', g = group(shell, alongX ? x + 1 : x, y, alongX ? z : z + 1); if (!alongX) g.rotation.y = Math.PI / 2;
          const col = b.p === 'wall' ? 0xd98d6c : 0xd9a96a;
          if (b.p === 'fence') { [0.3, 0.56].forEach(h => part(g, box(2, 0.07, 0.07), 0xc9955f, 0, h, 0)); [-0.97, -0.32, 0.32, 0.97].forEach(p => part(g, box(0.11, 0.72, 0.11), 0xa8733f, p, 0.36, 0)); }
          else if (b.p === 'door') { [-0.8, 0.8].forEach(p => part(g, box(0.4, 1.45, 0.16), col, p, 0.78, 0)); part(g, box(1.2, 0.25, 0.16), col, 0, 1.38, 0); const leaf = group(g, -0.58, 0, 0); leaf.rotation.y = -1.25; part(leaf, box(1.08, 1.18, 0.07), 0x8a5632, 0.54, 0.66, 0); part(leaf, sph(0.04, 6, 6), 0xffd666, 0.92, 0.66, 0.06); }
          else if (b.p === 'window') { part(g, box(2.1, 0.55, 0.16), col, 0, 0.34, 0); part(g, box(2.1, 0.25, 0.16), col, 0, 1.38, 0); [-0.82, 0.82].forEach(p => part(g, box(0.44, 0.66, 0.16), col, p, 0.93, 0)); part(g, box(1.2, 0.66, 0.05), glassM, 0, 0.93, 0); part(g, box(0.06, 0.66, 0.09), 0xffffff, 0, 0.93, 0); }
          else { part(g, box(2.12, 1.45, 0.16), col, 0, 0.78, 0); if (b.p === 'wall') [0.45, 0.8, 1.15].forEach(h => part(g, box(2.13, 0.025, 0.175), 0xf2d3c0, 0, h, 0)); else [-0.65, 0, 0.65].forEach(p => part(g, box(0.03, 1.45, 0.175), 0xb9824f, p, 0.78, 0)); }
        } else if (slot === 'ground') {
          const cx = x + 1, cz = z + 1;
          if (b.p === 'path') [[-0.45, -0.45], [0.45, -0.4], [-0.4, 0.45], [0.46, 0.46]].forEach(([a, c]) => part(shell, cyl(0.38, 0.38, 0.05, 9), 0xc9ccd1, cx + a, y + 0.05, cz + c));
          else if (b.p === 'soil') { part(shell, box(1.8, 0.1, 1.8), 0x8a5632, cx, y + 0.06, cz); for (let k = 0; k < 9; k++) { const a = (k % 3 - 1) * 0.55, c = (Math.floor(k / 3) - 1) * 0.55; part(shell, cyl(0.015, 0.015, 0.2, 4), 0x4fa35a, cx + a, y + 0.2, cz + c); part(shell, sph(0.1, 7, 6), [0xff8fb1, 0xffd666, 0xb69cff][(k + b.id) % 3], cx + a, y + 0.33, cz + c); } }
          else if (b.lv && S.build.some(q => q.p === 'stairs' && q.i === b.i && q.j === b.j && q.lv === b.lv - 1)) [-0.82, 0.82].forEach(a => part(shell, box(0.36, 0.1, 2), 0xd9b27c, cx + a, y + 0.05, cz)); // the stairwell stays open
          else part(shell, box(2, 0.1, 2), b.p === 'floor' ? 0xd9b27c : 0xa9adb3, cx, y + 0.05, cz);
        } else if (slot === 'roof') {
          const g = group(roofs[b.lv], x + 1, y + 1.58, z + 1); part(g, box(2.16, 0.14, 2.16), roofM, 0, 0, 0); const top = part(g, cone(1.42, 0.7, 4), roofM, 0, 0.4, 0); top.rotation.y = Math.PI / 4;
        } else {
          const g = tagged(group(built, x + 1, y + (b.lv ? 0.1 : 0.04), z + 1), { kind: 'built', id: b.id }); g.userData.lv = b.lv; g.userData.stairs = b.p === 'stairs'; things.push(g);
          if (b.p === 'stairs') for (let k = 0; k < 6; k++) part(g, box(1.1, 0.25 * (k + 1), 0.28), 0xc9955f, 0, 0.125 * (k + 1), 0.7 - k * 0.28);
          else furnitureMesh(g, b.p);
        }
      }
      shells.forEach(g => bake(g)); roofs.forEach(g => bake(g));
    }
    const ghost = new THREE.MeshLambertMaterial({ color: 0xffd666, transparent: true, opacity: 0.55 }), cursor = part(sc, box(1, 1, 1), ghost, 0, 0, 0); cursor.visible = false; cursor.castShadow = false;
    let working = 0, shown = D.grid.levels - 1, standing = 0;
    function preview(mode, at) {
      if (mode) working = mode.level;
      if (!mode || !at) { cursor.visible = false; return; }
      const slot = mode.tool === 'remove' || mode.tool === 'plan' ? null : H().slotOf(mode.piece), y = mode.level * G.storey, x = G.x0 + at.i * 2, z = G.z0 + at.j * 2;
      cursor.visible = true; ghost.color.setHex(mode.tool === 'remove' ? 0xe8402f : 0xffd666);
      if (mode.tool === 'plan') { const B = D.blueprints[mode.plan], i = LG.clamp(at.i, 0, G.cols - B.w), j = LG.clamp(at.j, 0, G.rows - B.d); cursor.scale.set(B.w * 2, 0.3 * B.levels, B.d * 2); cursor.position.set(G.x0 + i * 2 + B.w, 0.2, G.z0 + j * 2 + B.d); }
      else if (slot === 'edge') { const e = H().edgeOf(at.i, at.j, at.side), n = e.e === 'n'; cursor.scale.set(n ? 2 : 0.25, 1.3, n ? 0.25 : 2); cursor.position.set(G.x0 + e.i * 2 + (n ? 1 : 0), y + 0.7, G.z0 + e.j * 2 + (n ? 0 : 1)); }
      else { cursor.scale.set(1.9, slot === 'roof' ? 0.15 : 0.3, 1.9); cursor.position.set(x + 1, y + (slot === 'roof' ? 1.6 : 0.2), z + 1); }
    }

    /* children */
    const kidObjs = new Map();
    function makeKid(q, st) {
      const root = new THREE.Group(); let rig = null;
      if (st === 'baby') { part(root, sph(0.2, 12, 10), q.girl ? 0xf6a9c0 : 0x9fcbee, 0, 0.17, 0).scale.set(1, 0.8, 1.5); part(root, sph(0.15, 14, 12), 0xc08a66, 0, 0.24, -0.34); [-1, 1].forEach(s => part(root, sph(0.022, 6, 6), 0x2b1b17, s * 0.055, 0.37, -0.35)); part(root, sph(0.05, 6, 6), 0x2b1b17, 0, 0.35, -0.46); }
      else { rig = C.person(q.girl ? 'l' : 'h', false); C.setWear(rig, null); for (const n in rig.props) rig.props[n].visible = false; if (rig.baseHat) rig.baseHat.visible = false; rig.topM.color.setHex(q.girl ? 0xffb347 : 0x67c18c); rig.mark.visible = rig.flush.visible = false; rig.steam.forEach(s => s.visible = false); rig.mouth.frown.visible = rig.mouth.open.visible = rig.mouth.flat.visible = false; rig.root.scale.setScalar(st === 'toddler' ? 0.46 : 0.66); rig.head.scale.setScalar(st === 'toddler' ? 1.35 : 1.15); root.add(rig.root); }
      return { root, rig, st, px: q.x, pz: q.z, phase: 0 };
    }
    const cribAt = (S, q) => { const list = S.build.filter(b => b.p === 'crib' && !b.lv); return list.length ? list[(q.id - 1) % list.length] : null; };
    function kids(S, t, dt) {
      const alive = new Set(S.kids.map(q => q.id));
      for (const [id, o] of kidObjs) if (!alive.has(id)) { sc.remove(o.root); kidObjs.delete(id); }
      for (const q of S.kids) {
        const st = H().stage(q); let o = kidObjs.get(q.id);
        if (o && (o.st !== st || o.name !== q.girl)) { sc.remove(o.root); o = null; }
        if (!o) { o = makeKid(q, st); o.name = q.girl; o.root.userData = { kind: 'kid', id: q.id }; sc.add(o.root); kidObjs.set(q.id, o); }
        if (Math.hypot(q.x - o.px, q.z - o.pz) > 3) { o.px = q.x; o.pz = q.z; }
        const k = 1 - Math.pow(0.001, dt), dx = (q.x - o.px) * k, dz = (q.z - o.pz) * k; o.px += dx; o.pz += dz;
        const crib = st === 'baby' || q.mode === 'sleep' && q.z < -11 ? cribAt(S, q) : null;
        const y = st === 'baby' ? 0.45 : 0;
        o.root.position.set(crib ? G.x0 + crib.i * 2 + 1 : o.px, y, crib ? G.z0 + crib.j * 2 + 1 : o.pz); o.root.rotation.y = crib ? Math.PI / 2 : st === 'baby' ? 0 : q.rot;
        const r = o.rig; if (!r) { o.root.scale.setScalar(1 + Math.sin(t * 2 + q.id) * 0.02); continue; }
        const moving = Math.hypot(dx, dz) > 0.002, asleep = q.mode === 'sleep' && !moving;
        r.body.rotation.set(0, 0, 0); r.body.position.set(0, 0, 0); r.head.rotation.set(0, 0, 0);
        if (moving) o.phase += dt * (st === 'toddler' ? 9 : 11);
        r.legs.forEach((l, i) => l.rotation.x = moving ? Math.sin(o.phase + i * Math.PI) * 0.65 : 0);
        r.arms.forEach((a, i) => { a.rotation.x = moving ? Math.sin(o.phase + (i ? 0 : Math.PI)) * 0.55 : 0; });
        if (asleep) { r.body.rotation.x = -Math.PI / 2; r.body.position.y = q.z < -11 ? 0.9 : 0.35; }
        else if (q.mode === 'play' && !moving) { r.body.position.y = Math.abs(Math.sin(t * 6 + q.id)) * 0.3; r.arms.forEach((a, i) => a.rotation.z = (i ? 1 : -1) * (1.6 + Math.sin(t * 8) * 0.4)); }
        else if (q.mode === 'sad') r.head.rotation.x = 0.45;
        r.eyes.forEach(e => e.scale.y = asleep ? 0.1 : 1); r.mouth.smile.visible = q.happiness > 35; r.mouth.frown.visible = q.happiness <= 35;
      }
    }

    function update(S, t, dt, view) {
      const season = LG.clock(S).season;
      nodeObjs.forEach((o, i) => { const ready = S.time >= (S.nodes[i] || 0); o.full.visible = ready; o.spent.visible = !ready; });
      lockSigns.orchard.visible = !S.unlocks.orchard; lockSigns.flowers.visible = !S.unlocks.flowers;
      treeObjs.forEach((o, i) => { o.g.visible = S.unlocks.orchard; if (!S.unlocks.orchard) return; const tr = S.orchard[i], f = tr.kind && D.fruits[tr.kind];
        const key = !f ? '' : [tr.kind, tr.age >= f.grow, H().ripeTree(tr), tr.fruit > f.cycle * 0.55, tr.water < 8, season].join();
        if (key !== o.key) { o.key = key; buildTree(o, tr, season); }
        if (f) { const g = Math.min(1, tr.age / f.grow); o.tree.scale.setScalar(0.22 + g * 0.78); o.tree.rotation.z = Math.sin(t * 1.5 + i) * 0.012; } });
      const key = S.build.length + ':' + S.build.map(b => b.id + b.p).join();
      if (key !== builtKey) { builtKey = key; rebuild(S); }
      const building = !!view.build; lines.visible = building;
      if (building && view.build.level !== undefined) working = view.build.level;
      const square = p => ({ i: Math.floor((p.x - G.x0) / 2), j: Math.floor((p.z - G.z0) / 2), lv: LG.nav.level(p.y) });
      const covered = p => { const q = square(p); return S.build.some(b => b.i === q.i && b.j === q.j && (b.p === 'roof' && b.lv >= q.lv || b.lv > q.lv && H().slotOf(b.p) === 'ground')); };
      /* indoors or upstairs, everything above your own storey is lifted away so you can see yourself */
      const me = S.chars[S.player], mine = square(me), inside = covered(me) || mine.lv > 0, other = S.chars[S.player === 'h' ? 'l' : 'h'];
      standing = mine.lv;
      shown = building ? working : inside ? mine.lv : G.levels - 1;
      const lid = !building && view.roofs !== false && !inside && !covered(other);
      shells.forEach((g, lv) => g.visible = lv <= shown); roofs.forEach(g => g.visible = lid);
      things.forEach(g => g.visible = g.userData.lv <= shown);
      lines.position.y = building ? working * G.storey : 0;
      lampM.color.setHex(LG.clock(S).hour >= 18 || LG.clock(S).hour < 7 ? 0xfff6a8 : 0xe9dcc0);
      bridgeObjs.forEach((o, i) => { o.deck.visible = S.bridges[i]; o.site.visible = !S.bridges[i]; });
      ripples.forEach((r, i) => r.position.x = ((i * 5 + t * 1.1) % 80) - 40);
      streamM.color.setHex(LG.clock(S).season === 3 ? 0x8cc8dc : 0x4fb4d8);
      decorate(S);
      kids(S, t, dt);
      signs.forEach(s => s.visible = view.rad > 13);
    }
    /* the extra pieces you put inside the first house */
    const indoor = group(sc); let indoorKey = '';
    function decorate(S) {
      const key = S.house.decor.join(); if (key === indoorKey) return; indoorKey = key; empty(indoor);
      S.house.decor.forEach((k, i) => { if (!k) return; const s = D.decorSpots[i], g = group(indoor, s.x, 0, s.z); g.scale.setScalar(k === 'rug' ? 0.55 : k === 'plant' || k === 'lamp' ? 0.85 : 0.65); furnitureMesh(g, k); });
    }
    /* upstairs, only your own storey can be tapped: nothing underneath the floor */
    const usable = g => g.userData.lv <= shown && (!standing || g.userData.lv === standing || g.userData.stairs && g.userData.lv === standing - 1);
    const pickables = () => [...bridgeObjs.map(o => o.g), ...nodeObjs.map(o => o.g), ...treeObjs.filter(o => o.g.visible).map(o => o.g), ...Object.values(lockSigns).filter(g => g.visible), ...things.filter(usable), ...[...kidObjs.values()].map(o => o.root)];
    function reset() { for (const o of kidObjs.values()) sc.remove(o.root); kidObjs.clear(); builtKey = ''; indoorKey = '-'; treeObjs.forEach(o => o.key = ''); }
    return { update, pickables, preview, reset, kids: kidObjs, shown: () => shown, working: () => working };
  }
  LG.world2 = { create };
})(globalThis.LG = globalThis.LG || {});
