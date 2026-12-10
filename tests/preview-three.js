/* A tiny software stand-in for the parts of three.js this game uses, so the 3D scene can be LOOKED AT without
   network access:  python3 tests/preview.py outdir.  Flat shading and no shadows: shapes and placement only. */
(function () {
  class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } setScalar(v) { return this.set(v, v, v); } copy(o) { return this.set(o.x, o.y, o.z); }
    project(c) { const v = c.view(this.x, this.y, this.z), f = c.focal(); const d = Math.max(0.01, -v[2]); return this.set(v[0] * f / c.aspect / d, v[1] * f / d, v[2] < -0.1 ? 0.5 : 2); } }
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c]; return o; };
  const ident = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const ap = (m, x, y, z) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
  function compose(p, r, s) { const cx = Math.cos(r.x), sx = Math.sin(r.x), cy = Math.cos(r.y), sy = Math.sin(r.y), cz = Math.cos(r.z), sz = Math.sin(r.z);
    const m = [cy * cz, -cy * sz, sy, 0, cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy, 0, sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy, 0, 0, 0, 0, 1];
    for (let i = 0; i < 3; i++) { m[i * 4] *= s.x; m[i * 4 + 1] *= s.y; m[i * 4 + 2] *= s.z; } m[3] = p.x; m[7] = p.y; m[11] = p.z; return m; }
  class M4 { constructor() { this.e = ident(); } copy(o) { this.e = o.e.slice(); return this; } multiplyMatrices(a, b) { this.e = mul(a.e, b.e); return this; }
    invert() { const m = this.e, a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10], det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
      const r = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det, 0, 0, 0, 0, 1];
      const t = ap(r, m[3], m[7], m[11]); r[3] = -t[0]; r[7] = -t[1]; r[11] = -t[2]; this.e = r; return this; } }
  class O { constructor() { this.position = new V3(); this.rotation = new V3(); this.scale = new V3(1, 1, 1); this.children = []; this.userData = {}; this.visible = true; this.parent = null; this.matrixWorld = new M4(); }
    add(...a) { a.forEach(c => { c.parent = this; this.children.push(c); }); } remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); } lookAt(x, y, z) { this.at = [x, y, z]; } updateProjectionMatrix() {}
    updateWorldMatrix(up) { if (up && this.parent) this.parent.updateWorldMatrix(true); const l = new M4(); l.e = compose(this.position, this.rotation, this.scale); if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, l); else this.matrixWorld = l; if (!up) return; const down = o => o.children.forEach(c => { const m = new M4(); m.e = compose(c.position, c.rotation, c.scale); c.matrixWorld.multiplyMatrices(o.matrixWorld, m); down(c); }); down(this); }
    traverse(f) { f(this); this.children.slice().forEach(c => c.traverse(f)); } }
  class Color { constructor(h = 0) { this.h = h; } setHex(h) { this.h = h; return this; } copy(c) { this.h = c.h; return this; } lerp(c, t) { const mix = s => Math.round(((this.h >> s) & 255) * (1 - t) + ((c.h >> s) & 255) * t); this.h = (mix(16) << 16) | (mix(8) << 8) | mix(0); return this; } }
  class Mat { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color === undefined ? 0xffffff : o.color); } dispose() {} }
  class Attr { constructor(a, n) { this.array = Float32Array.from(a); this.itemSize = n; } }
  class Geo { constructor() { this.attributes = {}; this.index = null; this.userData = {}; this.tris = []; } setAttribute(n, a) { this.attributes[n] = a; } dispose() {}
    from(tris) { const p = [], n = []; for (const t of tris) { const [a, b, c] = t, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...q) || 1; for (const s of t) { p.push(...s); n.push(q[0] / l, q[1] / l, q[2] / l); } } this.attributes = { position: new Attr(p, 3), normal: new Attr(n, 3) }; return this; }
    clone() { const g = new Geo(); for (const k in this.attributes) g.attributes[k] = new Attr(this.attributes[k].array, 3); return g; } toNonIndexed() { return this.clone(); }
    applyMatrix4(m) { const P = this.attributes.position.array, N = this.attributes.normal.array; for (let i = 0; i < P.length; i += 3) { const p = ap(m.e, P[i], P[i + 1], P[i + 2]); P.set(p, i); const q = [m.e[0] * N[i] + m.e[1] * N[i + 1] + m.e[2] * N[i + 2], m.e[4] * N[i] + m.e[5] * N[i + 1] + m.e[6] * N[i + 2], m.e[8] * N[i] + m.e[9] * N[i + 1] + m.e[10] * N[i + 2]], l = Math.hypot(...q) || 1; N.set([q[0] / l, q[1] / l, q[2] / l], i); } return this; } }
  const grid = (nu, nv, f) => { const t = []; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = f(i / nu, j / nv), b = f((i + 1) / nu, j / nv), c = f((i + 1) / nu, (j + 1) / nv), d = f(i / nu, (j + 1) / nv); t.push([a, d, b], [b, d, c]); } return t; };
  class Sphere extends Geo { constructor(r, w = 10, h = 8, ps = 0, pl = Math.PI * 2, ts = 0, tl = Math.PI) { super(); w = Math.min(w, 14); h = Math.min(h, 10); this.from(grid(w, h, (u, v) => { const p = ps + u * pl, t = ts + v * tl; return [-r * Math.cos(p) * Math.sin(t), r * Math.cos(t), r * Math.sin(p) * Math.sin(t)]; })); } }
  class Cyl extends Geo { constructor(a, b, h, s = 10) { super(); s = Math.min(s, 40); const at = (r, y, u) => [r * Math.sin(u * Math.PI * 2), y, r * Math.cos(u * Math.PI * 2)]; const t = grid(s, 1, (u, v) => at(a + (b - a) * v, h / 2 - h * v, u)); for (let i = 0; i < s; i++) { const u = i / s, w = (i + 1) / s; if (a) t.push([[0, h / 2, 0], at(a, h / 2, u), at(a, h / 2, w)]); if (b) t.push([[0, -h / 2, 0], at(b, -h / 2, w), at(b, -h / 2, u)]); } this.from(t); } }
  class Cone extends Cyl { constructor(r, h, s) { super(0, r, h, s); } }
  class Box extends Geo { constructor(x, y, z) { super(); const P = (i, j, k) => [i * x / 2, j * y / 2, k * z / 2], t = []; const q = (a, b, c, d) => t.push([a, b, c], [a, c, d]); q(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1)); q(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)); q(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)); q(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)); q(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)); q(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)); this.from(t); } }
  class Torus extends Geo { constructor(R, r, rs = 8, ts = 16, arc = Math.PI * 2) { super(); this.from(grid(Math.min(ts, 20), Math.min(rs, 6), (u, v) => { const a = u * arc, b = v * Math.PI * 2; return [(R + r * Math.cos(b)) * Math.cos(a), (R + r * Math.cos(b)) * Math.sin(a), r * Math.sin(b)]; })); } }
  class Mesh extends O { constructor(g, m) { super(); if (!g || !m) throw new Error('mesh without geometry or material'); this.geometry = g; this.material = m; this.isMesh = true; } }
  class Light extends O { constructor(c, i) { super(); this.intensity = i; this.color = new Color(c); this.target = new O(); this.shadow = { mapSize: { set() {} }, camera: new O(), map: null }; } }
  class Cam extends O { constructor(fov) { super(); this.fov = fov; this.aspect = 1; } focal() { return 1 / Math.tan(this.fov * Math.PI / 360); }
    view(x, y, z) { const p = this.position, a = this.at || [0, 0, 0], n = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }, f = n([a[0] - p.x, a[1] - p.y, a[2] - p.z]), s = n([-f[2], 0, f[0]]), u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]], d = [x - p.x, y - p.y, z - p.z], dot = v => v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; return [dot(s), dot(u), -dot(f)]; } }
  function draw(canvas, scene, cam) {
    const W = canvas.width = innerWidth, H = canvas.height = innerHeight, g = canvas.getContext('2d'), img = g.createImageData(W, H), px = img.data, Z = new Float32Array(W * H).fill(1e9), bg = scene.background.h;
    for (let i = 0; i < W * H; i++) px.set([bg >> 16, (bg >> 8) & 255, bg & 255, 255], i * 4);
    let hemi = 0.75, sun = null; scene.children.forEach(c => { if (c.kind === 'hemi') hemi = c.intensity; if (c.kind === 'sun') sun = c; });
    const sd = sun ? [sun.position.x - sun.target.position.x, sun.position.y, sun.position.z - sun.target.position.z] : [0.4, 1, 0.3], sl = Math.hypot(...sd), f = cam.focal();
    scene.updateWorldMatrix(false);
    const walk = (o, m) => { if (!o.visible) return; const local = compose(o.position, o.rotation, o.scale), w = mul(m, local);
      if (o.isMesh && o.geometry.attributes.position) { const P = o.geometry.attributes.position.array, N = o.geometry.attributes.normal.array, col = o.material.color.h, alpha = o.material.transparent ? o.material.opacity ?? 1 : 1;
        for (let i = 0; i < P.length; i += 9) {
          const vs = [0, 3, 6].map(k => cam.view(...ap(w, P[i + k], P[i + k + 1], P[i + k + 2])));
          const n = [w[0] * N[i] + w[1] * N[i + 1] + w[2] * N[i + 2], w[4] * N[i] + w[5] * N[i + 1] + w[6] * N[i + 2], w[8] * N[i] + w[9] * N[i + 1] + w[10] * N[i + 2]], nl = Math.hypot(...n) || 1;
          const light = hemi * (0.8 + 0.2 * n[1] / nl) + (sun ? sun.intensity : 0.8) * 0.6 * Math.max(0, (n[0] * sd[0] + n[1] * sd[1] + n[2] * sd[2]) / nl / sl);
          const rgb = [col >> 16, (col >> 8) & 255, col & 255].map(v => Math.min(255, v * light * 0.85));
          const poly = []; for (let k = 0; k < 3; k++) { const a = vs[k], b = vs[(k + 1) % 3], ia = a[2] < -0.2, ib = b[2] < -0.2; if (ia) poly.push(a); if (ia !== ib) { const t = (-0.2 - a[2]) / (b[2] - a[2]); poly.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, -0.2]); } }
          const s = poly.map(v => [(v[0] * f / cam.aspect / -v[2] + 1) * W / 2, (1 - v[1] * f / -v[2]) * H / 2, 1 / -v[2]]);
          for (let k = 1; k + 1 < s.length; k++) { const [a, b, c] = [s[0], s[k], s[k + 1]], area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(area) < 1e-6) continue;
            const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area, v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area, q = 1 - u - v; if (u < -1e-4 || v < -1e-4 || q < -1e-4) continue; const d = 1 / (u * a[2] + v * b[2] + q * c[2]), j = y * W + x; if (d >= Z[j]) continue; if (alpha >= 1) Z[j] = d; for (let t = 0; t < 3; t++) px[j * 4 + t] = alpha >= 1 ? rgb[t] : px[j * 4 + t] * (1 - alpha) + rgb[t] * alpha; } } } }
      o.children.forEach(c => walk(c, w)); };
    walk(scene, ident()); g.putImageData(img, 0, 0);
  }
  window.THREE = {
    __preview: true, DoubleSide: 2, PCFSoftShadowMap: 2, Vector3: V3, Vector2: class { set(x, y) { this.x = x; this.y = y; } }, Plane: class {}, Color, Matrix4: M4,
    WebGLRenderer: class { constructor(o) { this.canvas = o.canvas; this.shadowMap = {}; window.__frames = 0; } setPixelRatio() {} setSize() {} render(s, c) { window.__frames++; window.__scene = s; if (window.__shoot) { window.__shoot = false; draw(this.canvas, s, c); window.__shot = true; } } },
    Scene: O, Group: O, PerspectiveCamera: Cam, Fog: class { constructor(c) { this.color = new Color(c); } }, HemisphereLight: class extends Light { constructor(a, b, i) { super(a, i); this.kind = 'hemi'; } }, DirectionalLight: class extends Light { constructor(c, i) { super(c, i); this.kind = 'sun'; } }, PointLight: Light,
    Mesh, Points: class extends O { constructor(g, m) { super(); this.geometry = g; this.material = m; } }, Sprite: class extends O {}, SpriteMaterial: Mat, CanvasTexture: class {}, BufferAttribute: Attr, Float32BufferAttribute: class extends Attr { constructor(a) { super(a, 3); } }, BufferGeometry: Geo,
    RingGeometry: class extends Torus { constructor(a, b) { super((a + b) / 2, (b - a) / 2, 4, 16); } }, Box3: class { constructor() { this.min = { x: 0, y: 0, z: 0 }; this.max = { x: 0, y: 0, z: 0 }; } setFromObject() { return this; } isEmpty() { return true; } getCenter(v) { return v; } }, CylinderGeometry: Cyl, SphereGeometry: Sphere, BoxGeometry: Box, ConeGeometry: Cone, TorusGeometry: Torus, MeshLambertMaterial: Mat, MeshBasicMaterial: Mat, MeshPhongMaterial: Mat, PointsMaterial: Mat,
    Raycaster: class { constructor() { this.ray = { intersectPlane: () => null }; } setFromCamera() {} intersectObjects() { return []; } }
  };
})();
