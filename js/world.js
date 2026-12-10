/* Scene, environment, plants, weather, camera and picking. */
(function (LG) {
  'use strict';
  function create(canvas) {
    const D = LG.data, C = LG.chars3d, { M, sph, cyl, box, cone, part, group } = C;
    const R = new THREE.WebGLRenderer({ canvas, antialias: true });
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0xbfe6f2); sc.fog = new THREE.Fog(0xbfe6f2, 45, 125);
    const cam = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x6f8f66, 0.75), sun = new THREE.DirectionalLight(0xfff2d6, 0.85);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006;
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, far: 90 }); sun.shadow.camera.updateProjectionMatrix(); sc.add(hemi, sun); if (sun.target) sc.add(sun.target);
    const lamps = [[-6, -6.5], [-10, -11.5]].map(([x, z]) => { const l = new THREE.PointLight(0xffc77a, 0, 11, 2); l.position.set(x, 2.3, z); sc.add(l); return l; });

    const ground = new THREE.MeshLambertMaterial({ color: 0x8fd18a });
    const land = part(sc, new THREE.CylinderGeometry(56, 56, 0.4, 80), ground, 0, -0.21, 0); land.castShadow = false;
    const flat = (x, z, w, d, color, y = 0.01, parent = sc) => { const o = part(parent, box(w, 0.02, d), color, x, y, z); o.castShadow = false; return o; };
    /* Merge meshes that never move into one mesh per material: far fewer draw calls, so a much higher frame rate. */
    function bake(root) {
      if (!THREE.Float32BufferAttribute || !root.updateWorldMatrix) return;
      try {
        root.updateWorldMatrix(true, true);
        const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert(), by = new Map();
        root.traverse(o => { if (!o.isMesh) return; let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
          let b = by.get(o.material); if (!b) by.set(o.material, b = { p: [], n: [], shadow: false }); const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i++) { b.p.push(p[i]); b.n.push(n[i]); } b.shadow = b.shadow || o.castShadow; g.dispose(); });
        const merged = [...by].map(([m, b]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); const mesh = new THREE.Mesh(g, m); mesh.castShadow = b.shadow; mesh.receiveShadow = true; return mesh; });
        root.traverse(o => { if (o.isMesh && o.geometry.userData && o.geometry.userData.merged) o.geometry.dispose(); });
        while (root.children.length) root.remove(root.children[0]);
        merged.forEach(m => { m.geometry.userData.merged = true; root.add(m); });
      } catch (e) { console.warn('Merging skipped:', e.message); }
    }
    const scenery = group(sc);

    /* paths */
    [[-6, -1.4, 1.4, 5.2, 0.01], [-3.5, 1, 22, 1.2, 0.012], [1.2, -6.5, 2.4, 1.2, 0.014], [-10.5, 2, 1.8, 2, 0.016], [7.4, 4.9, 1.2, 7, 0.018]].forEach(([x, z, w, d, y]) => flat(x, z, w, d, 0xe9d9b0, y, scenery));

    /* house */
    function label(text, x, y, z) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d');
      if (g) { g.font = '600 30px Fredoka, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.9)'; g.strokeText(text, 128, 32); g.fillStyle = '#4a3b5c'; g.fillText(text, 128, 32); }
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true, opacity: 0.85 })); s.position.set(x, y, z); s.scale.set(2.6, 0.65, 1); sc.add(s); return s;
    }
    /* the house keeps materials of its own so it can be repainted */
    const own = col => new THREE.MeshLambertMaterial({ color: col });
    const floorM = D.rooms.map(r => own(r.floor));
    const roomLabels = D.rooms.map((r, i) => { flat(r.x, r.z, 3.96, 4.96, floorM[i], 0.03); return label(r.n, r.x, 1.75, r.z + 0.4); });
    const wallM = own(0xfff0dc), trimM = own(0xc97b63);
    D.walls.forEach(([a, b, c, d]) => {
      const w = Math.abs(c - a) + 0.18, dp = Math.abs(d - b) + 0.18;
      part(scenery, box(w, 1.05, dp), wallM, (a + c) / 2, 0.52, (b + d) / 2); part(scenery, box(w + 0.03, 0.09, dp + 0.03), trimM, (a + c) / 2, 1.09, (b + d) / 2);
    });
    [[-10, -14], [-6, -14], [-2, -14]].forEach(([x, z]) => { part(sc, box(1.2, 0.55, 0.2), 0x9fd8ee, x, 0.65, z); part(sc, box(0.06, 0.58, 0.23), 0xffffff, x, 0.65, z); });
    const furn = {}, tints = {};
    D.furniture.forEach(source => {
      const main = own(source.col), f = Object.assign({}, source, { col: main }); tints[f.id] = main;
      const g = group(sc, f.x, 0, f.z); furn[f.id] = g;
      if (f.id === 'bed') { part(g, box(f.w, 0.3, f.d), 0x9a6a41, 0, 0.2, 0); part(g, box(f.w - 0.1, 0.2, f.d - 0.1), 0xfff8f0, 0, 0.43, 0); part(g, box(f.w - 0.08, 0.07, f.d * 0.55), f.col, 0, 0.56, f.d * 0.2); [-0.55, 0.55].forEach(x => part(g, box(0.8, 0.13, 0.4), 0xffffff, x, 0.58, -f.d * 0.33)); part(g, box(f.w, 0.9, 0.14), 0x8a5632, 0, 0.45, -f.d / 2); }
      else if (f.id === 'bath') { part(g, box(f.w, 0.45, f.d), f.col, 0, 0.25, 0); part(g, box(f.w - 0.2, 0.04, f.d - 0.2), 0x8fd3ee, 0, 0.49, 0); part(g, cyl(0.04, 0.04, 0.45), 0x9aa4ae, f.w / 2 - 0.12, 0.65, -0.2); }
      else if (f.id === 'sofa') { part(g, box(f.w, 0.35, f.d), f.col, 0, 0.22, 0); part(g, box(0.24, 0.55, f.d), f.col, -0.42, 0.65, 0); [-1, 1].forEach(s => part(g, box(f.w, 0.32, 0.2), 0x5b8fae, 0, 0.5, s * (f.d / 2 - 0.1))); [-0.45, 0.45].forEach(z => part(g, box(0.18, 0.32, 0.4), 0xffd666, -0.2, 0.58, z)); }
      else if (f.id === 'table') { part(g, box(f.w, 0.09, f.d), f.col, 0, 0.7, 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => part(g, cyl(0.045, 0.045, 0.68), f.col, a * 0.7, 0.34, b * 0.4)); part(g, cyl(0.1, 0.07, 0.2), 0x6fa8c9, 0, 0.85, 0); part(g, sph(0.12, 8, 8), 0xff8fb1, 0, 1.05, 0); [-0.45, 0.45].forEach(x => part(g, cyl(0.17, 0.17, 0.02, 16), 0xffffff, x, 0.76, 0)); }
      else if (f.id === 'counter') { part(g, box(f.w, 0.8, f.d), 0xb9824f, 0, 0.4, 0); part(g, box(f.w + 0.05, 0.08, f.d + 0.05), f.col, 0, 0.84, 0); part(g, box(0.5, 0.03, 0.4), 0x8fb8c8, 0.75, 0.89, 0); part(g, cyl(0.2, 0.18, 0.22), 0xe8605a, -0.5, 1, 0); part(g, cyl(0.025, 0.025, 0.3), 0x9aa4ae, 0.75, 1.02, -0.25); }
      else if (f.id === 'fridge') { part(g, box(f.w, f.h, f.d), f.col, 0, f.h / 2, 0); part(g, box(0.04, 0.5, 0.06), 0x8d949e, -f.w / 2 - 0.02, 1, 0.2); }
      else if (f.id === 'shelf') { part(g, box(f.w, f.h, f.d), f.col, 0, f.h / 2, 0); for (let i = 0; i < 6; i++) part(g, box(0.1, 0.25, 0.28), [0xe8605a, 0x6fa8c9, 0xffd666][i % 3], -0.3, 0.45 + (i % 2) * 0.55, -0.6 + Math.floor(i / 2) * 0.6); }
      else { part(g, box(f.w, 0.1, f.d), f.col, 0, 0.78, 0); [-0.95, 0.95].forEach(x => part(g, box(0.1, 0.75, f.d - 0.1), 0x6f4a2e, x, 0.38, 0)); part(g, box(0.4, 0.2, 0.3), 0xe8605a, -0.5, 0.93, 0); part(g, cyl(0.09, 0.09, 0.2), 0x6fa8c9, 0.4, 0.93, 0); part(g, box(0.5, 0.05, 0.35), 0xfff0c9, 0.05, 0.86, 0.1); }
      g.userData = { kind: 'furn', id: f.id };
    });
    flat(-10, -6.2, 2, 2.6, 0xc96f6f, 0.045);
    const dust = Array.from({ length: 18 }, (_, i) => { const o = flat(-11.4 + (i * 4.37) % 10.8, -13.3 + (i * 2.71) % 8.6, 0.22, 0.17, 0x8d7660, 0.06); o.rotation.y = i; return o; });

    /* trees and scatter */
    const leaves = new THREE.MeshLambertMaterial({ color: 0x4fa860 }), pine = new THREE.MeshLambertMaterial({ color: 0x35805a }), crowns = [];
    D.trees.forEach(([x, z], i) => {
      const g = group(sc, x, 0, z), s = 0.95 + (i % 3) * 0.2; g.scale.setScalar(s); part(g, cyl(0.2, 0.3, 1.4, 9), 0x8a5632, 0, 0.7, 0); const c = group(g, 0, 1.3, 0); crowns.push(c);
      if (i % 3 === 0) [0, 0.6, 1.15].forEach((y, j) => part(c, cone(1.05 - j * 0.24, 1, 10), pine, 0, 0.35 + y, 0));
      else { part(c, sph(0.95, 14, 12), leaves, 0, 0.75, 0); part(c, sph(0.6, 12, 10), leaves, 0.55, 0.4, 0.2); part(c, sph(0.55, 12, 10), leaves, -0.55, 0.55, -0.15); }
    });
    const flowers = new THREE.Group(); sc.add(flowers);
    const grassM = new THREE.MeshLambertMaterial({ color: 0x69b866 });
    const open = (x, z) => !(x > -17.5 && x < 0.8 && z > -14.8 && z < -2.8) && !(x > 2 && x < 14 && z > -9 && z < 0.6) && !(x > -17.5 && x < -3.5 && z > 2.5 && z < 13.5) && Math.hypot(x - D.lake.x, z - D.lake.z) > 5.6 && Math.abs(z - 1) > 1;
    for (let i = 0, n = 0; i < 900 && n < 340; i++) {
      const x = ((i * 12.9898) % 46) - 23, z = ((i * 7.233) % 40) - 20; if (!open(x, z)) continue; n++;
      if (n % 5 === 0) { part(flowers, cyl(0.012, 0.012, 0.18, 4), grassM, x, 0.09, z); part(flowers, sph(0.075, 6, 5), [0xff8fb1, 0xffd666, 0xffffff, 0xb69cff][i % 4], x, 0.2, z).castShadow = false; }
      else { const t = part(scenery, cone(0.07, 0.2 + (i % 3) * 0.06, 4), grassM, x, 0.1, z); t.castShadow = false; }
    }
    crowns.forEach(c => bake(c)); bake(flowers);

    /* lake */
    const waterM = new THREE.MeshPhongMaterial({ color: 0x4fb4d8, shininess: 90, transparent: true, opacity: 0.9 });
    const shore = part(sc, cyl(D.lake.r + 0.55, D.lake.r + 0.55, 0.04, 44), 0xe5d3a0, D.lake.x, 0.01, D.lake.z); shore.castShadow = false;
    const lakeMesh = part(sc, cyl(D.lake.r, D.lake.r, 0.05, 44), waterM, D.lake.x, 0.035, D.lake.z); lakeMesh.castShadow = false; lakeMesh.userData = { kind: 'lake' };
    Object.values(D.spots.fishing).forEach(s => { const a = Math.atan2(D.lake.x - s.x, D.lake.z - s.z); part(sc, box(0.7, 0.08, 1.5), 0xb9824f, s.x + Math.sin(a) * 0.5, 0.07, s.z + Math.cos(a) * 0.5).rotation.y = a; });
    const bushObjs = D.bushes.map((b, i) => { const g = group(sc, b.x, 0, b.z); [[0, 0.32, 0, 0.45], [0.3, 0.24, 0.15, 0.3], [-0.3, 0.26, -0.1, 0.32]].forEach(([x, y, z, r]) => part(g, sph(r, 10, 8), 0x3f8f4e, x, y, z));
      const fruit = group(g); for (let k = 0; k < 11; k++) { const a = k * 2.4; part(fruit, sph(0.065, 8, 6), 0x5b4bb5, Math.cos(a) * 0.4, 0.28 + (k % 4) * 0.13, Math.sin(a) * 0.4); }
      g.userData = { kind: 'bush', i }; return { g, fruit }; });
    for (let i = 0; i < 7; i++) part(sc, cyl(0.28, 0.28, 0.02, 10), 0x4f9a55, D.lake.x + Math.cos(i * 2.3) * (1 + i * 0.45), 0.075, D.lake.z + Math.sin(i * 2.3) * (1 + i * 0.45));
    const ducks = [0, 1].map(i => { const d = C.animal('duck'); d.egg.visible = false; sc.add(d.root); d.root.scale.setScalar(0.85); return d; });
    flat(7.4, 9, 2.8, 2, 0xe8605a, 0.05); flat(7.4, 9, 2.8, 0.35, 0xffffff, 0.065); part(sc, box(0.45, 0.3, 0.35), 0xb9824f, 7.4, 0.2, 9);

    /* pet yard */
    D.fences.forEach(([a, b, c, d]) => {
      const len = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(len / 1.1)), hz = Math.abs(d - b) < 0.01;
      [0.32, 0.58].forEach(y => part(scenery, box(hz ? len : 0.07, 0.07, hz ? 0.07 : len), 0xc9955f, (a + c) / 2, y, (b + d) / 2));
      for (let i = 0; i <= n; i++) part(scenery, box(0.13, 0.75, 0.13), 0xa8733f, a + (c - a) * i / n, 0.37, b + (d - b) * i / n);
    });
    const shelter = group(sc, -14.6, 0, 11.6); part(shelter, box(3.8, 0.08, 1.9), 0xe9d9b0, 0, 0.05, 0); [-1.8, 1.8].forEach(x => [-0.9, 0.9].forEach(z => part(shelter, box(0.14, 1.3, 0.14), 0x8a5632, x, 0.65, z))); part(shelter, box(4.2, 0.14, 2.3), 0xc8645a, 0, 1.4, 0);
    const trough = group(sc, -12, 0, 5.2); part(trough, box(1.5, 0.28, 0.6), 0x8a5632, 0, 0.15, 0); const feed = part(trough, box(1.35, 0.14, 0.46), 0xd9a441, 0, 0.3, 0); trough.userData = { kind: 'trough' };
    const camp = group(sc, D.camp.x, 0, D.camp.z); camp.userData = { kind: 'camp' };
    for (let n = 0; n < 8; n++) { const a = n / 8 * Math.PI * 2; part(camp, cyl(0.14, 0.17, 0.2, 7), 0x8d949e, Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55); }
    [0.3, 1.9, 3.6].forEach(a => { const l = part(camp, cyl(0.06, 0.06, 0.8, 6), 0x6b4a2e, Math.cos(a) * 0.12, 0.16, Math.sin(a) * 0.12); l.rotation.z = Math.PI / 2; l.rotation.y = a; });
    const flameM = new THREE.MeshBasicMaterial({ color: 0xff9a2e }), flame = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.6, 7), flameM); flame.position.y = 0.5; camp.add(flame);
    const bowl = group(sc, -8, 0, 5.2); part(bowl, cyl(0.55, 0.45, 0.24, 20), 0x8d949e, 0, 0.13, 0); const water = part(bowl, cyl(0.47, 0.47, 0.06, 20), 0x4fb4d8, 0, 0.24, 0); bowl.userData = { kind: 'bowl' };
    part(sc, sph(0.2, 12, 10), 0xe8605a, -6, 0.2, 11);
    const signs = [label('Pet yard', -10.5, 2.1, 3), label('Food garden', 8, 2, -9.6), label('Lakeside', 10, 2, 12.5)];

    bake(scenery);
    const wide = LG.world2.create(sc, { label, flat, bake });

    /* garden plots */
    const green = new THREE.MeshLambertMaterial({ color: 0x4fb04f }), wilt = new THREE.MeshLambertMaterial({ color: 0xb3a352 }), deadM = new THREE.MeshLambertMaterial({ color: 0x7d6b55 });
    const plotObjs = new Map();
    function plotObj(i) {
      const p = D.plotPos(i), g = group(sc, p.x, 0, p.z);
      const soilM = new THREE.MeshLambertMaterial({ color: 0x8a5632 }), rimM = new THREE.MeshLambertMaterial({ color: 0xb98d5c });
      part(g, box(1.55, 0.14, 1.55), rimM, 0, 0.06, 0); const soil = part(g, box(1.38, 0.16, 1.38), soilM, 0, 0.09, 0);
      [-0.4, 0, 0.4].forEach(x => part(g, box(0.17, 0.05, 1.25), soilM, x, 0.19, 0));
      const plants = group(g, 0, 0.18, 0); const ripe = part(g, sph(0.09, 8, 8), 0xffd666, 0, 1.5, 0);
      g.userData = { kind: 'plot', i };
      const rich = group(g); for (let k = 0; k < 14; k++) part(rich, box(0.09, 0.03, 0.07), 0x2f1d10, -0.55 + (k * 0.47) % 1.1, 0.19, -0.55 + (k * 0.31) % 1.1);
      const ill = group(g); const illM = new THREE.MeshLambertMaterial({ color: 0xffffff }); for (let k = 0; k < 13; k++) { const a = k * 2.4; part(ill, sph(0.065, 6, 5), illM, Math.cos(a) * (0.12 + (k % 3) * 0.1), 0.3 + (k % 5) * 0.11, Math.sin(a) * (0.12 + (k % 3) * 0.1)); }
      const alarm = group(g, 0, 1.3, 0); part(alarm, sph(0.15, 10, 8), 0xe8402f); part(alarm, box(0.04, 0.13, 0.31), 0xffffff, 0, 0.02, 0).scale.z = 0.12;
      return { g, soil, rimM, rich, ill, illM, alarm, plants, ripe, key: '' };
    }
    function buildPlant(o, p) {
      while (o.plants.children.length) o.plants.remove(o.plants.children[0]);
      if (!p.crop) return;
      const c = D.crops[p.crop], f = Math.min(1, p.growth / c.grow), stage = f >= 1 ? 3 : f > 0.55 ? 2 : f > 0.2 ? 1 : 0;
      const leaf = p.dead ? deadM : p.health < 55 || p.water < 15 ? wilt : green;
      const spotsXZ = p.crop === 'pumpkin' ? [[0, 0]] : p.crop === 'corn' || p.crop === 'sunflower' ? [[-0.4, 0], [0.4, 0.2], [0, -0.35]] : [[-0.4, -0.35], [0.4, -0.35], [-0.4, 0.35], [0.4, 0.35]];
      spotsXZ.forEach(([x, z], n) => {
        const s = group(o.plants, x, 0, z), tall = p.crop === 'corn' || p.crop === 'sunflower';
        if (p.dead) { [-0.5, 0.4, 0.9].forEach(r => part(s, cyl(0.015, 0.02, 0.34, 4), deadM, r * 0.08, 0.1, 0).rotation.z = r); return; }
        if (stage === 0) { [-1, 1].forEach(d => part(s, sph(0.06, 7, 6), leaf, d * 0.05, 0.07, 0).scale.set(1.3, 0.4, 0.7)); return; }
        const h = (tall ? 1 : 0.42) * [0, 0.5, 0.85, 1][stage];
        part(s, cyl(0.025, 0.035, h, 6), leaf, 0, h / 2, 0);
        for (let k = 0; k < 2 + stage; k++) { const a = k * 2.4 + n; const l = part(s, sph(0.12, 8, 6), leaf, Math.cos(a) * 0.12, h * (0.25 + 0.65 * k / (2 + stage)), Math.sin(a) * 0.12); l.scale.set(1.2, 0.35, 0.65); l.rotation.y = -a; }
        if (leaf === wilt) s.rotation.z = 0.3;
        if (stage < 3) return;
        if (c.col !== undefined && c.flower) { const bloom = (x2, y2, r) => part(s, sph(r, 9, 7), c.col, x2, y2, 0.03);
          if (p.crop === 'lavender') [-0.09, 0, 0.09].forEach(a => { for (let k = 0; k < 4; k++) bloom(a, 0.34 + k * 0.07, 0.045); });
          else if (p.crop === 'daisy') [[-0.08, 0.45], [0.09, 0.38], [0.01, 0.55]].forEach(([a, b]) => { bloom(a, b, 0.085).scale.z = 0.5; part(s, sph(0.035, 6, 6), 0xffd22e, a, b, 0.08); });
          else if (p.crop === 'tulip') [[-0.07, 0.43], [0.09, 0.5]].forEach(([a, b]) => bloom(a, b, 0.09).scale.set(0.85, 1.35, 0.85));
          else if (p.crop === 'rose') [[-0.09, 0.4], [0.08, 0.47], [0, 0.57]].forEach(([a, b]) => bloom(a, b, 0.085));
          else for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; bloom(Math.cos(a) * 0.1, 0.5 + Math.sin(a) * 0.1, 0.055); } }
        if (p.crop === 'onion') { part(s, sph(0.12, 10, 8), 0xd9a066, 0, 0.07, 0.06); [-0.06, 0.06].forEach(a => part(s, cyl(0.012, 0.02, 0.45, 5), green, a, 0.32, 0).rotation.z = -a * 2); }
        if (p.crop === 'herbs') for (let k = 0; k < 9; k++) { const a = k * 2.4; part(s, sph(0.07, 7, 6), green, Math.cos(a) * 0.13, 0.14 + (k % 3) * 0.1, Math.sin(a) * 0.13); }
        if (p.crop === 'carrot') { part(s, cone(0.11, 0.3, 9), 0xff8a2a, 0, 0.08, 0).rotation.x = Math.PI; part(s, cone(0.12, 0.3, 6), green, 0, 0.52, 0); }
        if (p.crop === 'tomato') [[0.12, 0.3], [-0.12, 0.22], [0.02, 0.46]].forEach(([a, b]) => part(s, sph(0.1, 10, 8), 0xe8402f, a, b, 0.09));
        if (p.crop === 'strawberry') [[0.14, 0.12], [-0.13, 0.16], [0.03, 0.22]].forEach(([a, b]) => part(s, cone(0.065, 0.12, 8), 0xe0305a, a, b, 0.13).rotation.x = Math.PI);
        if (p.crop === 'potato') { [[0.16, 0], [-0.1, 0.14]].forEach(([a, b]) => part(s, sph(0.09, 8, 7), 0xc9a06a, a, 0.05, b).scale.y = 0.7); part(s, sph(0.05, 6, 6), 0xffffff, 0, 0.46, 0); }
        if (p.crop === 'corn') [[0.09, 0.62], [-0.09, 0.45]].forEach(([a, b]) => part(s, cyl(0.045, 0.07, 0.27, 8), 0xffd22e, a, b, 0.04).rotation.z = -a * 3);
        if (p.crop === 'sunflower') { const hd = group(s, 0, h + 0.05, 0.05); hd.rotation.x = 1.2; part(hd, cyl(0.23, 0.23, 0.05, 14), 0xffd22e); part(hd, cyl(0.11, 0.11, 0.07, 12), 0x6b3f1d, 0, 0.025, 0); }
        if (p.crop === 'pumpkin') { part(s, sph(0.36, 14, 12), 0xf08a24, 0.1, 0.22, 0.1).scale.y = 0.72; part(s, cyl(0.035, 0.05, 0.13, 6), 0x5a7a2e, 0.1, 0.5, 0.1); }
      });
    }

    /* characters */
    const people = {};
    /* a figure is rebuilt when somebody changes how they look */
    function dress(k, look) {
      const sig = JSON.stringify(look), old = people[k]; if (old && old.sig === sig) return;
      const o = C.person(k, look); o.sig = sig; o.root.userData = { kind: 'person', who: k };
      if (old) { sc.remove(old.root); o.root.position.copy(old.root.position); o.root.rotation.y = old.root.rotation.y; o.px = old.px; o.pz = old.pz; o.py = old.py; }
      people[k] = o; sc.add(o.root);
    }
    for (const k of ['p1', 'p2']) dress(k, LG.data.identity.looks[k]);
    const petObjs = new Map();
    const marker = part(sc, new THREE.TorusGeometry(0.35, 0.045, 8, 24), 0xffd666, 0, 0.07, 0); marker.rotation.x = Math.PI / 2; marker.visible = false;
    const ring = part(sc, new THREE.TorusGeometry(0.46, 0.035, 8, 28), new THREE.MeshLambertMaterial({ color: 0x4a90d9 }), 0, 0.065, 0); ring.rotation.x = Math.PI / 2; ring.castShadow = false;

    /* weather */
    const N = 700, rp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { rp[i * 3] = Math.random() * 50 - 25; rp[i * 3 + 1] = Math.random() * 14; rp[i * 3 + 2] = Math.random() * 44 - 22; }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    const rain = new THREE.Points(rg, new THREE.PointsMaterial({ color: 0xa9d4ff, size: 0.11, transparent: true, opacity: 0.8 })); sc.add(rain);
    /* small particle pools: watering droplets, spores over sick plants, kitchen smoke, night fireflies */
    function pool(cap, color, size, opacity, g) {
      const pos = new Float32Array(cap * 3).fill(-50), vel = new Float32Array(cap * 3), life = new Float32Array(cap), geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity })); pts.frustumCulled = false; sc.add(pts); let head = 0, any = false;
      return { pts,
        emit(x, y, z, vx, vy, vz, l) { const i = head; head = (head + 1) % cap; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; life[i] = l; any = true; },
        step(dt, wind = 0) { if (!any) return; let live = 0; for (let i = 0; i < cap; i++) { if (life[i] <= 0) continue; life[i] -= dt; if (life[i] <= 0 || pos[i * 3 + 1] < 0) { life[i] = 0; pos[i * 3 + 1] = -50; continue; } live++; vel[i * 3 + 1] += g * dt; pos[i * 3] += (vel[i * 3] + wind) * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; } any = live > 0; geo.attributes.position.needsUpdate = true; } };
    }
    const fxDrop = pool(90, 0x8fd0ff, 0.09, 0.85, -7), fxSpore = pool(60, 0x3a2a30, 0.1, 0.7, 0.05), fxSmoke = pool(70, 0xcfcfcf, 0.28, 0.5, 0.15);
    const FLY = 26, flyPos = new Float32Array(FLY * 3), flyGeo = new THREE.BufferGeometry(), flySeed = Array.from({ length: FLY }, (_, i) => i * 1.7 + 0.3);
    for (let i = 0; i < FLY; i++) { flyPos[i * 3] = (Math.random() - 0.5) * 24; flyPos[i * 3 + 1] = 0.6 + Math.random() * 1.6; flyPos[i * 3 + 2] = (Math.random() - 0.5) * 24; }
    flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
    const flyM = new THREE.PointsMaterial({ color: 0xe9ff7a, size: 0.16, transparent: true, opacity: 0 }), flies = new THREE.Points(flyGeo, flyM); flies.frustumCulled = false; flies.visible = false; sc.add(flies);
    let acc = { drop: 0, spore: 0, smoke: 0 };
    function particles(S, t, dt) {
      const wnd = S.weather.type === 'storm' ? 1.2 : S.weather.type === 'rain' ? 0.5 : 0.1, cl = LG.clock(S);
      for (const id of LG.members(S)) {
        const p = S.chars[id], a = p.act; if (!a || a.stage !== 'do' || p.away) continue;
        if (a.type === 'water') { acc.drop += dt * 34; const tp = typeof a.target === 'number' && D.plotPos(a.target) || p; while (acc.drop >= 1) { acc.drop--; fxDrop.emit(tp.x + (Math.random() - 0.5) * 0.7, 0.9 + Math.random() * 0.4, tp.z + (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.4, -0.5, (Math.random() - 0.5) * 0.4, 0.55); } }
        if (a.type === 'cookAt' || a.type === 'campCook') { acc.smoke += dt * 9; const camp = a.type === 'campCook', o = camp ? D.camp : { x: -1.7, z: -8.4 }; while (acc.smoke >= 1) { acc.smoke--; fxSmoke.emit(o.x + (Math.random() - 0.5) * 0.3, camp ? 0.9 : 1.1, o.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.15, 0.55 + Math.random() * 0.3, (Math.random() - 0.5) * 0.15, 2.6); } }
      }
      let n = 0; acc.spore += dt * 3;
      if (acc.spore >= 1) { acc.spore = 0; for (const [i, q] of LG.allPlots(S)) { if (!q.crop || !q.sick || q.dead || n >= 5) continue; const pp = D.plotPos(i); n++; fxSpore.emit(pp.x + (Math.random() - 0.5) * 1.1, 0.35, pp.z + (Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.2, 0.28, (Math.random() - 0.5) * 0.2, 2.4); } }
      fxDrop.step(dt); fxSpore.step(dt, wnd * 0.1); fxSmoke.step(dt, wnd);
      const night = (cl.hour >= 20 || cl.hour < 5) && S.weather.type !== 'rain' && S.weather.type !== 'storm' && cl.season !== 3 && quality !== 'low';
      flies.visible = night; if (!night) return;
      flyM.opacity = 0.55 + 0.45 * Math.sin(t * 3.1);
      for (let i = 0; i < FLY; i++) {
        const s = flySeed[i]; flyPos[i * 3] += Math.sin(t * 0.7 + s) * dt * 0.5; flyPos[i * 3 + 1] = 0.7 + 0.8 * (0.5 + 0.5 * Math.sin(t * 0.9 + s * 2)); flyPos[i * 3 + 2] += Math.cos(t * 0.6 + s * 1.3) * dt * 0.5;
        if (Math.abs(flyPos[i * 3] - V.tx) > 14 || Math.abs(flyPos[i * 3 + 2] - V.tz) > 14) { flyPos[i * 3] = V.tx + (Math.random() - 0.5) * 24; flyPos[i * 3 + 2] = V.tz + (Math.random() - 0.5) * 24; }
      }
      flyGeo.attributes.position.needsUpdate = true;
    }
    const cloudM = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    const clouds = [0, 1, 2, 3, 4, 5, 6].map(i => { const g = group(sc, -28 + i * 9, 11 + (i % 3), -18 + (i * 13) % 30); [0, 1, 2].forEach(j => { part(g, sph(1.1 - j * 0.22, 9, 7), cloudM, j * 1.05 - 0.9, 0, 0).castShadow = false; }); return g; });

    /* sky by time of day */
    const K = [[0, 0x1b2244, 0.28, 0.12], [5, 0x2c3560, 0.32, 0.15], [7, 0xf6c7a8, 0.62, 0.6], [10, 0xbfe6f2, 0.75, 0.85], [16, 0xbfe6f2, 0.75, 0.82], [19, 0xf2a58a, 0.58, 0.5], [21, 0x2b2f5c, 0.34, 0.18], [24, 0x1b2244, 0.28, 0.12]];
    const ca = new THREE.Color(), cb = new THREE.Color(), grey = new THREE.Color(0x77849a);
    function sky(S, t) {
      const h = (S.time % 1440) / 60; let i = 0; while (h >= K[i + 1][0]) i++;
      const a = K[i], b = K[i + 1], f = (h - a[0]) / (b[0] - a[0]), w = S.weather.type;
      const dull = w === 'storm' ? 0.7 : w === 'rain' ? 0.5 : w === 'cloudy' ? 0.3 : 0;
      ca.setHex(a[1]).lerp(cb.setHex(b[1]), f); if (h > 6 && h < 20) ca.lerp(grey, dull);
      sc.background.copy(ca); sc.fog.color.copy(ca);
      hemi.intensity = (a[2] + (b[2] - a[2]) * f) * (1 - dull * 0.25); sun.intensity = (a[3] + (b[3] - a[3]) * f) * (1 - dull * 0.7);
      if (w === 'storm' && Math.sin(t * 1.7) > 0.995) hemi.intensity = 1.6;
      const sa = (h - 6) / 12 * Math.PI; sun.position.set(V.tx + Math.cos(sa) * 18, 6 + Math.max(0, Math.sin(sa)) * 16, V.tz + 9); if (sun.target) sun.target.position.set(V.tx, 0, V.tz);
      lamps.forEach(l => l.intensity = h >= 18 || h < 7 ? 0.9 : 0);
    }

    /* camera */
    const V = { th: 0, ph: 0.82, rad: 19, tx: -1, tz: -3, ty: 0, follow: 'p1' };
    function setCam() { const h = 0.5 + V.ty; cam.position.set(V.tx + V.rad * Math.sin(V.ph) * Math.sin(V.th), h + V.rad * Math.cos(V.ph), V.tz + V.rad * Math.sin(V.ph) * Math.cos(V.th)); cam.lookAt(V.tx, h, V.tz); }
    function resize() { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 60 : 46; cam.updateProjectionMatrix(); }
    function orbit(dx, dy) { V.th -= dx * 0.006; V.ph = LG.clamp(V.ph - dy * 0.005, 0.2, 1.3); }
    const zoom = f => { V.rad = LG.clamp(V.rad * f, 6, 70); };
    function focus(key) { const p = D.places[key]; if (!p) return; V.follow = null; V.tx = p.x; V.tz = p.z; V.rad = p.r; V.ph = 0.75; }

    const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
    /* small things (seedlings, sick plants, stairs, chicks) are hard to hit with a fingertip: when the ray lands on bare ground, the nearest such thing within a thumb's width on screen wins */
    const bx = new THREE.Box3(), ctr = new THREE.Vector3();
    function assist(x, y, groups) {
      let best = null, bd = 38 * 38;
      for (const g of groups) {
        let o = g; while (o && !(o.userData && o.userData.kind)) o = o.parent; if (!o || !(o.userData.kind === 'plot' || o.userData.kind === 'pet' || o.userData.kind === 'built' || o.userData.kind === 'bush' || o.userData.kind === 'node' || o.userData.kind === 'tree')) continue;
        bx.setFromObject(g); if (bx.isEmpty()) continue; bx.getCenter(ctr); ctr.y = Math.min(ctr.y, bx.min.y + 0.5);
        const s = screen(ctr.x, ctr.y, ctr.z); if (!s.ok) continue; const d = (s.x - x) ** 2 + (s.y - y) ** 2;
        if (d < bd) { bd = d; best = { t: o.userData, obj: g }; }
      }
      return best;
    }
    function pickFull(x, y, plain) {
      v2.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(v2, cam);
      const list = [...wide.pickables(), people.p1.root, people.p2.root, ...[...petObjs.values()].map(o => o.root), ...[...plotObjs.values()].filter(o => o.g.visible).map(o => o.g), ...Object.values(furn), trough, bowl, camp, lakeMesh, ...bushObjs.map(o => o.g)];
      const hits = ray.intersectObjects(list, true);
      /* upstairs, a tap on your own floor means that floor, not whatever lies underneath it */
      if (level && lastBuild) { const q = planeAt(level * D.grid.storey); if (q && !LG.nav.blocked(q.x, q.z, level * D.grid.storey) && (!hits.length || !(hits[0].distance < cam.position.distanceTo(hit) - 0.05))) return { t: { kind: 'ground', x: q.x, z: q.z, y: level * D.grid.storey } }; }
      if (hits.length) { let o = hits[0].object; while (o && !(o.userData && o.userData.kind)) o = o.parent; if (o) return { t: o.userData, obj: hits[0].object }; }
      if (!plain && !level) { const a = assist(x, y, list); if (a) return a; }
      return ray.ray.intersectPlane(plane, hit) ? { t: { kind: 'ground', x: hit.x, z: hit.z } } : null;
    }
    const pick = (x, y, plain) => { const r = pickFull(x, y, plain); return r && r.t; };
    /* a selRing on the ground under whatever a tap or the mouse would choose */
    const selRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40), new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
    selRing.rotation.x = -Math.PI / 2; selRing.renderOrder = 9; selRing.visible = false; sc.add(selRing);
    let ringObj = null, ringT = 0, hoverObj = null;
    const ringTo = (obj) => { ringObj = obj; if (obj) { bx.setFromObject(obj); const w = Math.max(bx.max.x - bx.min.x, bx.max.z - bx.min.z); ringBase = LG.clamp(w * 0.7, 0.8, 3); } };
    let ringBase = 1;
    function hover(x, y) { const r = pickFull(x, y); hoverObj = r && r.t.kind !== 'ground' ? (r.obj || null) : null; if (hoverObj) { let o = hoverObj; while (o.parent && !(o.userData && o.userData.kind)) o = o.parent; hoverObj = o; } if (hoverObj !== ringObj) ringTo(hoverObj); }
    function mark(x, y) { const r = pickFull(x, y); if (r && r.t.kind !== 'ground' && r.obj) { let o = r.obj; while (o.parent && !(o.userData && o.userData.kind)) o = o.parent; ringTo(o); ringT = 0.9; } }
    function planeAt(h) { plane.constant = -h; const got = ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null; plane.constant = 0; return got; }
    /* while building, a tap lands on the storey being built */
    function groundAt(x, y) { v2.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(v2, cam); return planeAt(V.build ? wide.working() * D.grid.storey : 0); }
    /* graphics quality: pixel density and shadows are what a slow phone or laptop feels most */
    let quality = '';
    function setQuality(q) {
      quality = q; const dpr = Math.min(devicePixelRatio || 1, q === 'high' ? 1.75 : q === 'medium' ? 1.2 : 0.9);
      R.setPixelRatio(dpr); sun.castShadow = q !== 'low'; const size = q === 'high' ? 2048 : 1024;
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(size, size); resize();
    }
    const proj = new THREE.Vector3();
    function screen(x, y, z) { proj.set(x, y, z).project(cam); return { x: (proj.x + 1) / 2 * innerWidth, y: (1 - proj.y) / 2 * innerHeight, ok: proj.z < 1 }; }

    let lastSeason = -1;
    const shade = (hex, k) => (Math.round((hex >> 16 & 255) * k) << 16) | (Math.round((hex >> 8 & 255) * k) << 8) | Math.round((hex & 255) * k);
    let paintKey = '';
    function repaint(h) {
      const key = [h.wall, h.floors.join(), D.tintable.map(k => h.tint[k]).join()].join(';'); if (key === paintKey) return; paintKey = key;
      const [, wall, trim] = D.paints.wall[h.wall]; wallM.color.setHex(wall); trimM.color.setHex(trim);
      floorM.forEach((m, i) => { const c = D.paints.floor[h.floors[i]][1]; m.color.setHex(c === null ? D.rooms[i].floor : c); });
      D.furniture.forEach(f => { const c = D.paints.furn[h.tint[f.id] || 0][1]; tints[f.id].color.setHex(c === null ? f.col : c); });
    }
    let level = 0, lastBuild = null;
    function update(S, t, dt, poses = {}) {
      if (ringT > 0) ringT -= dt;
      particles(S, t, dt);
      selRing.visible = !!ringObj && (ringT > 0 || !!hoverObj) && ringObj.visible !== false;
      if (selRing.visible) { bx.setFromObject(ringObj); bx.getCenter(ctr); selRing.position.set(ctr.x, 0.07 + (level ? level * D.grid.storey : 0) * 0, ctr.z); selRing.scale.setScalar(ringBase * (1 + 0.07 * Math.sin(t * 7))); } else if (ringT <= 0 && !hoverObj) ringObj = null;
      lastBuild = S.build; level = LG.nav.level(S.chars[S.player].y);
      repaint(S.house);
      const season = LG.clock(S).season, w = S.weather.type;
      if (season !== lastSeason) { lastSeason = season; ground.color.setHex(D.seasons[season].ground); leaves.color.setHex([0x5fb86a, 0x459a52, 0xd98a3d, 0xcfdcd8][season]); grassM.color.setHex([0x69b866, 0x7fb04f, 0xb39a45, 0xc4d6d0][season]); flowers.visible = season !== 3; }
      sky(S, t);
      const wind = w === 'storm' ? 0.07 : w === 'windy' ? 0.05 : 0.012;
      crowns.forEach((c, i) => c.rotation.z = Math.sin(t * (1.4 + wind * 20) + i) * wind);
      rain.visible = D.weather[w].rain > 0;
      if (rain.visible) { for (let i = 0; i < N; i++) { rp[i * 3 + 1] -= dt * (w === 'storm' ? 17 : 11); if (rp[i * 3 + 1] < 0) rp[i * 3 + 1] += 14; } rg.attributes.position.needsUpdate = true; }
      clouds.forEach((c, i) => { c.visible = w !== 'sunny' || i < 2; c.position.x += dt * (0.3 + wind * 14); if (c.position.x > 32) c.position.x = -32; });
      cloudM.color.setHex(w === 'storm' ? 0x7c8698 : w === 'rain' ? 0xaab4c4 : 0xffffff);
      waterM.opacity = 0.86 + Math.sin(t * 1.3) * 0.04;
      ducks.forEach((d, i) => { const a = t * 0.16 + i * 3; d.root.position.set(D.lake.x + Math.cos(a) * (1.8 + i), -0.12 + Math.sin(t * 2 + i) * 0.02, D.lake.z + Math.sin(a) * (1.8 + i)); d.root.rotation.y = -a; });
      const growing = LG.allPlots(S);
      growing.forEach(([i]) => { if (!plotObjs.has(i)) plotObjs.set(i, plotObj(i)); });
      plotObjs.forEach((o, i) => {
        const p = LG.plotAt(S, i); o.g.visible = !!p; if (!p) return;
        const c = p.crop && D.crops[p.crop], f = c ? Math.min(1, p.growth / c.grow) : 0;
        const key = !c ? '' : [p.crop, f >= 1 ? 3 : f > 0.55 ? 2 : f > 0.2 ? 1 : 0, p.dead, p.health < 55 || p.water < 15].join();
        if (key !== o.key) { o.key = key; buildPlant(o, p); }
        o.plants.scale.setScalar(!c || p.dead ? 1 : f >= 1 ? 1 : 0.65 + f * 0.35);
        const ground2 = D.soils[LG.estate.soilOf(i, p)].col, wet = p.water > 60 ? 0.5 : p.water > 25 ? 0.68 : 0.86;
        o.rimM.color.setHex(ground2); o.soil.material.color.setHex(shade(ground2, wet)); o.rich.visible = p.compost > 0;
        o.ill.visible = o.alarm.visible = !!c && !p.dead && !!p.sick; if (o.ill.visible) { o.illM.color.setHex(D.diseases[p.sick].col); o.alarm.position.y = (c.grow && f > 0.55 ? 1.45 : 1) + Math.abs(Math.sin(t * 3 + i)) * 0.12; }
        o.ripe.visible = !!c && !p.dead && f >= 1; o.ripe.position.y = (p.crop === 'corn' || p.crop === 'sunflower' ? 1.75 : 1.05) + Math.sin(t * 3 + i) * 0.08;
      });
      feed.visible = S.yard.feed >= 1; feed.scale.y = Math.max(0.2, Math.min(1, S.yard.feed / 16)); water.visible = S.yard.water > 4; water.position.y = 0.13 + S.yard.water / 100 * 0.12;
      dust.forEach((d, i) => d.visible = S.house.clean < 75 - i * 3.8);
      const anims = {};
      { const lit = S.weather.type !== 'rain' && S.weather.type !== 'storm'; flame.visible = lit; if (lit) { flame.scale.set(1 + Math.sin(t * 11) * 0.12, 1 + Math.sin(t * 7.3) * 0.2, 1 + Math.sin(t * 9) * 0.12); } }
      wide.update(S, t, dt, V);
      for (const k of LG.members(S)) if (!people[k]) dress(k, S.chars[k].appearance); // somebody joined
      for (const k in people) if (!S.chars[k]) { sc.remove(people[k].root); delete people[k]; } // somebody left the world for good
      for (const k in people) { dress(k, S.chars[k].appearance); C.setWear(people[k], S.wear[k]); anims[k] = C.animatePerson(people[k], S, t, dt, poses[k]); }
      const alive = new Set(S.pets.map(p => p.id));
      for (const [id, o] of petObjs) if (!alive.has(id) || o.type !== (S.pets.find(p => p.id === id) || {}).type) { sc.remove(o.root); petObjs.delete(id); }
      S.pets.forEach(p => { let o = petObjs.get(p.id); if (!o) { o = C.animal(p.type); o.type = p.type; o.root.userData = { kind: 'pet', id: p.id }; sc.add(o.root); petObjs.set(p.id, o); } C.animateAnimal(o, p, t, dt);
        const size = LG.estate.petSize(p); o.root.scale.setScalar(size); o.head.scale.setScalar(1 + (1 - size) * 0.65); // young animals have big heads
        if (o.acc !== (p.acc || '')) { if (o.accMesh) o.body.remove(o.accMesh); o.acc = p.acc || ''; o.accMesh = null; if (p.acc) { o.accMesh = group(o.body, 0, 0.45, 0.24); if (p.acc === 'collar') { part(o.accMesh, new THREE.TorusGeometry(0.15, 0.025, 6, 16), 0xe8402f, 0, 0, 0).rotation.x = 1.25; part(o.accMesh, sph(0.045, 8, 6), 0xffd666, 0, -0.07, 0.14); } else { [-1, 1].forEach(s => part(o.accMesh, cone(0.07, 0.13, 6), 0xff5f95, s * 0.07, 0.33, 0.07).rotation.z = s * Math.PI / 2); } } } });
      bushObjs.forEach((o, i) => o.fruit.visible = season !== 3 && S.time >= S.bushes[i]);
      /* purely visual: keep bodies from standing inside one another */
      const apart = (a, b, min) => { let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= min) return; if (d < 0.01) { dx = 1; dz = 0; d = 1; } const push = (min - Math.min(d, min)) / 2; a.x -= dx / d * push; a.z -= dz / d * push; b.x += dx / d * push; b.z += dz / d * push; };
      const list = [...petObjs.values()].map(o => o.root.position);
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) apart(list[i], list[j], 0.62);
      { const idle = Object.keys(people).filter(k => anims[k] === 'idle' && !S.chars[k].away); for (let i = 0; i < idle.length; i++) for (let j = i + 1; j < idle.length; j++) apart(people[idle[i]].root.position, people[idle[j]].root.position, 0.62); }
      for (const k in people) people[k].root.visible = !S.chars[k].away && (k === S.player || LG.nav.level(S.chars[k].y) <= wide.shown() || S.chars[k].x < D.grid.x0 || S.chars[k].z < D.grid.z0);
      const me = S.chars[S.player], a = me.act, mine = people[S.player].root;
      ring.material.color.setHex(people[S.player].baseTop);
      ring.position.x = mine.position.x; ring.position.z = mine.position.z; ring.position.y = mine.position.y + (mine.position.y > 0.05 ? 0.13 : 0.065); ring.visible = !(a && (a.type === 'sleep' || a.type === 'bathe') && a.stage === 'do');
      marker.visible = !!(a && a.stage === 'walk' && a.path.length); if (marker.visible) { const e = a.path[a.path.length - 1]; marker.position.x = e.x; marker.position.z = e.z; marker.position.y = (e.y || 0) + 0.14; marker.scale.setScalar(1 + Math.sin(t * 6) * 0.12); }
      if (V.follow) { const q = people[V.follow].root.position, k = 1 - Math.pow(0.03, dt); V.tx += (q.x - V.tx) * k; V.tz += (q.z - V.tz) * k; V.ty += ((q.y || 0) - V.ty) * k; } else V.ty *= 0.9;
      roomLabels.forEach(s => s.visible = V.rad < 26); signs.forEach(s => s.visible = V.rad > 13);
      setCam(); R.render(sc, cam);
      return anims;
    }
    function reset() { wide.reset(); for (const o of petObjs.values()) sc.remove(o.root); petObjs.clear(); plotObjs.forEach(o => sc.remove(o.g)); plotObjs.clear(); for (const k in people) people[k].px = null; }
    resize();
    return { ground: groundAt, setQuality, quality: () => quality, preview: wide.preview, update, resize, orbit, zoom, focus, pick, hover, mark, screen, reset, view: V, people };
  }
  LG.world = { create };
})(globalThis.LG = globalThis.LG || {});
