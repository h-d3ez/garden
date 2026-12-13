/* Minimal stand-in for three.js, used ONLY to exercise game and UI code in tests without network access. Draws nothing. */
(function () {
  class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } setScalar(v) { return this.set(v, v, v); } copy(o) { return this.set(o.x, o.y, o.z); } distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } project() { this.x = Math.max(-1, Math.min(1, this.x / 30)); this.y = 0; this.z = 0.5; return this; } }
  class O { constructor() { this.position = new V3(); this.rotation = new V3(); this.scale = new V3(1, 1, 1); this.children = []; this.userData = {}; this.visible = true; this.parent = null; } add(...a) { a.forEach(c => { c.parent = this; this.children.push(c); }); } remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); } lookAt() {} updateProjectionMatrix() {} }
  class Color { constructor(h = 0) { this.h = h; } setHex(h) { this.h = h; return this; } lerp() { return this; } copy(c) { this.h = c.h; return this; } }
  class Mat { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color); } }
  class Geo { constructor() { this.attributes = {}; } setAttribute(n, a) { this.attributes[n] = a; } }
  class Mesh extends O { constructor(g, m) { super(); if (!g || !m) throw new Error('mesh without geometry or material'); this.geometry = g; this.material = m; } }
  class Light extends O { constructor(c, i) { super(); this.intensity = i; this.target = new O(); this.shadow = { mapSize: { set() {} }, camera: new O() }; } }
  class Hemi extends O { constructor(a, b, i) { super(); this.intensity = i; } }
  window.THREE = {
    __stub: true, DoubleSide: 2, PCFSoftShadowMap: 2, Vector3: V3, Vector2: class { set(x, y) { this.x = x; this.y = y; } }, Plane: class {}, Color,
    WebGLRenderer: class { constructor() { this.shadowMap = {}; window.__frames = 0; } setPixelRatio() {} setSize() {} render(s) { window.__frames++; window.__scene = s; } },
    Scene: O, Group: O, PerspectiveCamera: class extends O {}, Fog: class { constructor(c) { this.color = new Color(c); } }, HemisphereLight: Hemi, DirectionalLight: Light, PointLight: Light,
    Mesh, Points: Mesh, Sprite: class extends O {}, SpriteMaterial: Mat, CanvasTexture: class {}, BufferAttribute: class { constructor(a) { this.array = a; } }, BufferGeometry: Geo,
    RingGeometry: Geo, Box3: class { constructor() { this.min = { x: 0, y: 0, z: 0 }; this.max = { x: 0, y: 0, z: 0 }; } setFromObject() { return this; } isEmpty() { return true; } getCenter(v) { return v; } }, CylinderGeometry: Geo, SphereGeometry: Geo, BoxGeometry: Geo, ConeGeometry: Geo, TorusGeometry: Geo, MeshLambertMaterial: Mat, MeshBasicMaterial: Mat, MeshPhongMaterial: Mat, PointsMaterial: Mat,
    Raycaster: class { constructor() { this.ray = { intersectPlane: (p, v) => { if (!window.__pickPoint) return null; v.set(window.__pickPoint.x, 0, window.__pickPoint.z); return v; } }; } setFromCamera() {} intersectObjects(list) { const f = window.__pickFind; return f ? list.filter(f).map(o => ({ object: o })) : []; } }
  };
})();
