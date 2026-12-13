/* 3D rigs and animation. Reads state; never changes it. */
(function (LG) {
  'use strict';
  const D = LG.data;
  const mats = new Map(), geos = new Map();
  const M = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshLambertMaterial({ color: c })); return mats.get(c); };
  const G = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
  const sph = (r, w = 14, h = 12) => G('s' + [r, w, h], () => new THREE.SphereGeometry(r, w, h));
  const cyl = (a, b, h, s = 12) => G('c' + [a, b, h, s], () => new THREE.CylinderGeometry(a, b, h, s));
  const box = (x, y, z) => G('b' + [x, y, z], () => new THREE.BoxGeometry(x, y, z));
  const cone = (r, h, s = 10) => G('k' + [r, h, s], () => new THREE.ConeGeometry(r, h, s));
  function part(parent, geo, color, x = 0, y = 0, z = 0) {
    const o = new THREE.Mesh(geo, typeof color === 'number' ? M(color) : color); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  }
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const arc = () => G('arc', () => new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI));

  const hex = c => parseInt(String(c).slice(1), 16) || 0;
  /* mix two colours: t = 0 gives a, t = 1 gives b */
  const blend = (a, b, t) => [16, 8, 0].reduce((n, s) => n | Math.round((a >> s & 255) * (1 - t) + (b >> s & 255) * t) << s, 0);
  /* who: whose state animates it; look: { skinTone, hairStyle, hairColor, outfitColor } */
  function person(who, look) {
    const skin = hex(look.skinTone), hair = hex(look.hairColor), top = hex(look.outfitColor), low = blend(top, 0x1b1730, 0.45), style = look.hairStyle;
    const root = new THREE.Group(), body = group(root);
    const shoe = blend(low, 0x3a2418, 0.6), topM = new THREE.MeshLambertMaterial({ color: top }), shoeM = new THREE.MeshLambertMaterial({ color: shoe });
    const legs = [-1, 1].map(s => { const p = group(body, s * 0.12, 0.6, 0); part(p, cyl(0.085, 0.07, 0.55), low, 0, -0.28, 0); part(p, box(0.15, 0.09, 0.24), shoeM, 0, -0.555, 0.04); return p; });
    part(body, cyl(0.23, 0.31, 0.62, 16), topM, 0, 0.92, 0); part(body, cyl(0.315, 0.315, 0.07, 16), low, 0, 0.63, 0);
    const arms = [-1, 1].map(s => { const p = group(body, s * 0.3, 1.18, 0); part(p, cyl(0.072, 0.065, 0.22), topM, 0, -0.1, 0); part(p, cyl(0.058, 0.05, 0.32), skin, 0, -0.34, 0); part(p, sph(0.065, 8, 8), skin, 0, -0.52, 0); p.rotation.z = s * 0.14; return p; });
    const head = group(body, 0, 1.52, 0);
    part(head, cyl(0.07, 0.08, 0.12), skin, 0, -0.22, 0);
    part(head, sph(0.26, 22, 18), skin);
    const eyes = [-1, 1].map(s => { const e = group(head, s * 0.095, 0.025, 0.232); part(e, sph(0.047, 10, 10), 0xffffff).scale.set(1, 1.15, 0.5); part(e, sph(0.027, 8, 8), 0x2b1b17, 0, 0, 0.022); part(e, sph(0.008, 6, 6), 0xffffff, 0.01, 0.012, 0.047); return e; });
    const brows = [-1, 1].map(s => part(head, box(0.085, 0.016, 0.02), hair, s * 0.095, 0.115, 0.242));
    part(head, sph(0.028, 8, 8), skin, 0, -0.045, 0.262);
    [-1, 1].forEach(s => part(head, sph(0.035, 8, 8), blend(skin, 0xd9534f, 0.35), s * 0.15, -0.065, 0.2).scale.set(1, 0.6, 0.35));
    const mouth = { smile: part(head, arc(), 0x8a2f3c, 0, -0.095, 0.242), frown: part(head, arc(), 0x8a2f3c, 0, -0.14, 0.236), open: part(head, sph(0.036, 10, 8), 0x6e2430, 0, -0.115, 0.232), flat: part(head, box(0.085, 0.014, 0.02), 0x8a2f3c, 0, -0.115, 0.242) };
    mouth.smile.rotation.z = Math.PI;
    const looks = { hair: group(head) }, h = looks.hair;
    const cap = () => part(h, G('cap', () => new THREE.SphereGeometry(0.278, 22, 12, 0, Math.PI * 2, 0, 1.15)), hair, 0, 0.015, -0.022);
    if (style === 'headscarf') {
      const cloth = blend(top, 0xffffff, 0.35);
      part(h, G('scarfcap', () => new THREE.SphereGeometry(0.295, 22, 16, 0, Math.PI * 2, 0, 1.08)), cloth, 0, 0.012, -0.012);
      part(h, G('scarfback', () => new THREE.SphereGeometry(0.295, 22, 16, Math.PI * 0.78, Math.PI * 1.44, 0.9, 1.65)), new THREE.MeshLambertMaterial({ color: cloth, side: THREE.DoubleSide }), 0, 0.012, -0.012);
      part(h, cyl(0.14, 0.33, 0.34, 18), cloth, 0, -0.33, -0.01);
    } else {
      cap();
      if (style === 'long') { part(h, sph(0.27, 18, 14), hair, 0, -0.02, -0.075).scale.set(1.06, 1.08, 0.86); part(h, cyl(0.22, 0.15, 0.48, 16), hair, 0, -0.27, -0.15).scale.z = 0.55; [-1, 1].forEach(s => part(h, sph(0.085, 10, 10), hair, s * 0.225, -0.1, 0.03).scale.set(0.65, 2, 0.8)); }
      if (style === 'bun') part(h, sph(0.13, 14, 12), hair, 0, 0.25, -0.14);
      if (style === 'ponytail') { part(h, sph(0.085, 10, 10), hair, 0, 0.08, -0.27); part(h, cyl(0.075, 0.02, 0.42, 10), hair, 0, -0.13, -0.33).rotation.x = 0.28; }
      if (style === 'curly') for (let i = 0; i < 22; i++) { const a = i * 2.4, r = i < 8 ? 0.15 : 0.255, y = i < 8 ? 0.23 : 0.13 - (i % 3) * 0.08, z = Math.sin(a) * r - 0.03; if (i < 8 || z < 0.13) part(h, sph(0.085, 9, 8), hair, Math.cos(a) * r, y, z); }
    }
    const props = { can: group(arms[1], 0, -0.6, 0.06), tool: group(arms[1], 0, -0.56, 0.05), food: group(arms[1], 0, -0.55, 0.07), rod: group(arms[1], 0, -0.52, 0.03) };
    part(props.rod, cyl(0.012, 0.022, 1.5), 0x8a5632, 0, -0.62, 0.34).rotation.x = -0.5; part(props.rod, cyl(0.004, 0.004, 0.8, 4), 0xffffff, 0, -1.25, 0.9);
    part(props.can, cyl(0.09, 0.09, 0.14), 0x6fa8c9); part(props.can, cyl(0.018, 0.025, 0.2), 0x6fa8c9, 0, 0.02, 0.15).rotation.x = 1.1;
    part(props.tool, cyl(0.018, 0.018, 0.26), 0x8a5632, 0, 0, 0.08).rotation.x = Math.PI / 2; part(props.tool, box(0.14, 0.07, 0.07), 0x8d949e, 0, 0, 0.21);
    part(props.food, sph(0.065, 8, 8), 0xff8a2a);
    /* anger effects: flushed cheeks, a pulsing mark and puffs of steam */
    const flush = group(head), mark = group(head, 0.3, 0.46, 0.12);
    [-1, 1].forEach(s => part(flush, sph(0.058, 10, 8), 0xe2483c, s * 0.15, -0.062, 0.205).scale.set(1, 0.65, 0.35));
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([x, y]) => { part(mark, box(0.075, 0.026, 0.03), 0xe8302a, x * 0.065, y * 0.028, 0); part(mark, box(0.026, 0.075, 0.03), 0xe8302a, x * 0.028, y * 0.065, 0); });
    const steam = [-1, 1, -1].map(s => part(head, sph(0.06, 8, 8), 0xf4f4f8, s * 0.2, 0.4, -0.05));
    /* wardrobe: hats the player can put on */
    const hatM = new THREE.MeshLambertMaterial({ color: 0xffffff }), hats = { beanie: group(head), cap: group(head), crown: group(head) };
    part(hats.beanie, G('beanie', () => new THREE.SphereGeometry(0.31, 18, 10, 0, Math.PI * 2, 0, 1.05)), hatM, 0, 0.05, -0.01); part(hats.beanie, sph(0.07, 8, 8), 0xffffff, 0, 0.38, 0);
    part(hats.cap, G('capdome', () => new THREE.SphereGeometry(0.3, 18, 10, 0, Math.PI * 2, 0, 0.95)), hatM, 0, 0.05, 0); part(hats.cap, box(0.3, 0.03, 0.22), hatM, 0, 0.2, 0.31);
    const ringo = part(hats.crown, G('crownring', () => new THREE.TorusGeometry(0.23, 0.025, 6, 20)), 0x4fa35a, 0, 0.21, 0); ringo.rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; part(hats.crown, sph(0.05, 7, 6), i % 2 ? hatM : 0xffd666, Math.cos(a) * 0.235, 0.22, Math.sin(a) * 0.235); }
    for (const k in hats) hats[k].visible = false;
    const belly = part(body, sph(0.2, 14, 12), top, 0, 0.84, 0.2); belly.visible = false;
    const o = { topM, shoeM, hatM, hats, baseTop: top, baseShoe: shoe, root, body, legs, arms, head, eyes, brows, mouth, flush, mark, steam, props, looks, belly, who, phase: 0, px: null, pz: null };
    return o;
  }
  function setWear(o, w) {
    const it = k => k && LG.data.clothes[k];
    const top = it(w && w.top), shoes = it(w && w.shoes), hat = w && w.hat;
    o.topM.color.setHex(top ? top.col : o.baseTop); o.shoeM.color.setHex(shoes ? shoes.col : o.baseShoe);
    for (const k in o.hats) o.hats[k].visible = k === hat;
    if (hat && it(hat)) o.hatM.color.setHex(it(hat).col);
  }

  /* 0 calm, 1 annoyed, 2 furious */
  function rage(p, act) {
    if (!p.alive || act === 'sleep' || act === 'hug' || act === 'kiss') return 0;
    return act === 'yell' || p.temper >= 70 ? 2 : act === 'stomp' || act === 'sulk' || p.temper >= 40 ? 1 : 0;
  }

  function face(o, S, act, t) {
    const p = S.chars[o.who], talking = act === 'talk', mad = rage(p, act), upset = (S.coop || o.who !== S.player) && S.rel.argument;
    let m = p.happiness > 55 ? 'smile' : p.happiness > 30 ? 'flat' : 'frown';
    if (upset || mad) m = 'frown';
    if (talking) m = Math.sin(t * 11) > 0 ? 'open' : 'smile';
    if (act === 'eat') m = Math.sin(t * 9) > 0 ? 'open' : 'flat';
    if (act === 'sleep') m = 'flat';
    if (act === 'hug' || act === 'kiss') m = act === 'kiss' ? 'open' : 'smile';
    if (act === 'yell') m = Math.sin(t * 13) > -0.5 ? 'open' : 'frown';
    if (act === 'flinch') m = 'open';
    for (const k in o.mouth) o.mouth[k].visible = k === m;
    o.mouth.open.scale.setScalar(act === 'yell' ? 1.9 : 1);
    const shut = act === 'sleep' || act === 'kiss' || !p.alive || (t + (o.who === 'p2' ? 1.7 : 0)) % 4.2 < 0.13;
    const lid = p.energy < 25 ? 0.5 : mad ? 0.7 : act === 'flinch' ? 1.2 : 1;
    o.eyes.forEach(e => e.scale.y = shut ? 0.1 : lid);
    const sad = p.happiness < 30 || p.hunger < 20 || act === 'flinch', tilt = mad ? 0.24 + mad * 0.14 : upset ? 0.3 : 0;
    o.brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = tilt ? s * tilt : sad ? -s * 0.28 : 0; b.position.y = 0.115 - mad * 0.012; });
    o.flush.visible = mad > 0;
    o.mark.visible = mad === 2; o.mark.scale.setScalar(1 + Math.abs(Math.sin(t * 7)) * 0.35);
    o.steam.forEach((q, i) => { const f = (t * 1.3 + i / 3) % 1; q.visible = mad === 2; q.position.y = 0.34 + f * 0.45; q.scale.setScalar(0.4 + Math.sin(f * Math.PI) * 0.9); });
  }

  /* pose: optional smoothed network position {x, z, rot} that overrides the state's */
  function animatePerson(o, S, t, dt, pose) {
    const p = S.chars[o.who], a = p.act, def = a && LG.actions.defs[a.type];
    const walking = a && a.stage === 'walk' && a.path.length > 0;
    let anim = !a || !def ? 'idle' : walking ? (a.run ? 'run' : 'walk') : a.stage === 'walk' ? 'idle' : def.anim || 'idle';
    if (a && a.type === 'engaged' && !walking) { const other = S.chars[LG.actions.other(o.who)].act; anim = other && other.stage === 'do' ? LG.actions.defs[other.type].anim : 'idle'; }
    const at = pose || p;
    if (pose && o.seen && Math.hypot(pose.x - o.seen.x, pose.z - o.seen.z) > 0.4 * dt) o.manual = Math.max(o.manual || 0, 0.15);
    o.seen = pose ? { x: pose.x, z: pose.z } : null;
    if (!a && o.manual > 0) anim = 'walk';
    o.manual = Math.max(0, (o.manual || 0) - dt);
    const q = S.chars[LG.actions.other(o.who)];
    if (p.alive && anim === 'idle' && q.alive && q.act && q.act.type === 'yell' && q.act.stage === 'do' && Math.hypot(q.x - p.x, q.z - p.z) < 3.5) anim = 'flinch';
    if (!p.alive) anim = 'sleep';
    const r = o.root, b = o.body;
    if (o.px === null || Math.hypot(at.x - o.px, at.z - o.pz) > 4) { o.px = at.x; o.pz = at.z; }
    const k = 1 - Math.pow(pose ? 1e-9 : 0.0001, dt); o.px += (at.x - o.px) * k; o.pz += (at.z - o.pz) * k;
    const high = pose && pose.y !== undefined ? pose.y : p.y || 0; // the storey, or part-way up a staircase
    o.py = o.py === undefined || Math.abs(high - o.py) > 1.2 ? high : o.py + (high - o.py) * Math.min(1, dt * 14);
    r.position.set(o.px, o.py, o.pz);
    let turn = (anim === 'flinch' ? Math.atan2(q.x - at.x, q.z - at.z) : at.rot) - r.rotation.y; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); r.rotation.y += turn * Math.min(1, dt * 10);
    /* reset pose */
    b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); o.head.rotation.set(0, 0, 0);
    o.arms.forEach((x, i) => x.rotation.set(0, 0, (i ? 1 : -1) * 0.14)); o.legs.forEach(x => x.rotation.set(0, 0, 0));
    for (const n in o.props) o.props[n].visible = false;
    const s = Math.sin, mad = rage(p, anim);
    const cross = () => { o.arms.forEach((x, i) => { x.rotation.x = -1.05; x.rotation.z = (i ? -1 : 1) * 0.72; }); o.legs[1].rotation.x = -Math.max(0, s(t * 9)) * 0.22; };
    if ((anim === 'walk' || anim === 'run') && (mad || a && a.type === 'storm')) { /* a heavy, fists-clenched march */
      o.phase += dt * (anim === 'run' ? 13 : 10); const sw = s(o.phase) * 0.85;
      o.legs[0].rotation.x = sw; o.legs[1].rotation.x = -sw; o.arms.forEach((x, i) => { x.rotation.x = (i ? 1 : -1) * sw * 0.45; x.rotation.z = (i ? 1 : -1) * 0.34; });
      b.position.y = Math.abs(s(o.phase)) * 0.11; b.rotation.x = 0.17; o.head.rotation.x = 0.16;
    } else if (anim === 'walk' || anim === 'run') {
      const run = anim === 'run'; o.phase += dt * (run ? 12 : 8) * (p.energy < 20 ? 0.6 : 1); const sw = s(o.phase) * (run ? 0.95 : 0.55);
      o.legs[0].rotation.x = sw; o.legs[1].rotation.x = -sw; o.arms[0].rotation.x = -sw; o.arms[1].rotation.x = sw;
      b.position.y = Math.abs(s(o.phase)) * (run ? 0.1 : 0.04); b.rotation.x = run ? 0.18 : p.depressed || p.energy < 20 ? 0.14 : 0.03;
    } else if (anim === 'idle' && mad) {
      cross(); o.head.rotation.y = S.rel.argument ? 0.55 : s(t * 1.7) * 0.15; o.head.rotation.x = 0.08;
      if (mad === 2) b.position.x = s(t * 43) * 0.008;
    } else if (anim === 'yell') {
      b.rotation.x = 0.2 + s(t * 7) * 0.07; b.position.y = Math.abs(s(t * 7)) * 0.04;
      o.arms.forEach((x, i) => { x.rotation.x = -1.1 - Math.abs(s(t * 7 + i * 1.4)) * 1; x.rotation.z = (i ? 1 : -1) * 0.5; }); o.head.rotation.x = s(t * 11) * 0.13;
    } else if (anim === 'stomp') {
      const k = s(t * 10); o.legs[0].rotation.x = -Math.max(0, k) * 1; o.legs[1].rotation.x = -Math.max(0, -k) * 1; b.position.y = Math.abs(k) * 0.07; b.rotation.x = 0.08;
      o.arms.forEach((x, i) => { x.rotation.x = -0.25 + s(t * 31) * 0.1; x.rotation.z = (i ? 1 : -1) * 0.42; }); o.head.rotation.y = s(t * 8) * 0.3;
    } else if (anim === 'sulk') {
      cross(); o.head.rotation.x = 0.22; o.head.rotation.y = 0.4;
    } else if (anim === 'calm') {
      const breath = (s(t * 1.8) + 1) / 2; o.arms.forEach((x, i) => { x.rotation.x = -0.2 - breath * 0.7; x.rotation.z = (i ? 1 : -1) * (0.15 + breath * 0.25); }); o.head.rotation.x = -breath * 0.18; b.position.y = breath * 0.025;
    } else if (anim === 'flinch') {
      b.rotation.x = -0.17; b.position.z = -0.12; o.arms.forEach((x, i) => { x.rotation.x = -1.35; x.rotation.z = (i ? -1 : 1) * 0.25; }); o.head.rotation.x = 0.12; o.head.rotation.z = 0.14;
    } else if (anim === 'idle') {
      b.position.y = s(t * 2) * 0.008; o.head.rotation.y = s(t * 0.6 + (o.who === 'p2' ? 2 : 0)) * 0.35; o.head.rotation.x = p.happiness < 30 || p.depressed ? 0.3 : 0;
    } else if (anim === 'sit' || anim === 'bathe') {
      b.position.y = anim === 'bathe' ? -0.25 : -0.12; o.legs.forEach(x => x.rotation.x = -1.45); o.arms.forEach(x => x.rotation.x = -0.5); o.head.rotation.z = s(t) * 0.06;
      if (anim === 'bathe' && a && a.type === 'bathe') { r.position.set(D.spots.bath.x, 0.1, -13.1); r.rotation.y = 0; o.arms[1].rotation.x = -2 + s(t * 6) * 0.3; }
      const doingNow = a && a.type === 'engaged' ? S.chars[LG.actions.other(o.who)].act : a;
      if (doingNow && doingNow.type === 'date') b.position.y = -0.47;
      if (a && a.type === 'relax') r.position.x = -10.72;
    } else if (anim === 'sleep') {
      const lie = a && a.type === 'sleep' ? D.spots.bed.lie[o.who] : null;
      const own = a && a.type === 'bunk' && a.stage === 'do' ? S.build.find(q => q.id === a.target) : null; // in a bed you placed yourself
      if (lie) r.position.set(lie.x, 0.62, lie.z + 0.75);
      else if (own) r.position.set(D.grid.x0 + own.i * 2 + 1, own.lv * D.grid.storey + 0.62, D.grid.z0 + own.j * 2 + 1.75);
      else r.position.y += 0.22;
      r.rotation.y = 0; b.rotation.x = -Math.PI / 2; b.position.z = s(t * 1.6) * 0.01;
    } else if (anim === 'eat') {
      o.props.food.visible = true; o.arms[1].rotation.x = -1.7 + s(t * 5) * 0.45; o.arms[1].rotation.z = -0.25; o.head.rotation.x = 0.12;
    } else if (anim === 'garden') {
      b.rotation.x = 0.5; b.position.y = -0.06; o.arms[0].rotation.x = -0.9; o.arms[1].rotation.x = -1.2 + s(t * 4) * 0.25; o.props.can.visible = !!a && /water|Water/.test(a.type); o.props.tool.visible = !o.props.can.visible;
    } else if (anim === 'fish') {
      o.props.rod.visible = true; o.arms[1].rotation.x = -1.05 + s(t * 1.4) * 0.07 + (s(t * 0.9) > 0.96 ? -0.35 : 0); o.arms[0].rotation.x = -0.7; o.head.rotation.x = 0.12;
    } else if (anim === 'build') {
      o.props.tool.visible = true; o.arms[1].rotation.x = -1.3 + s(t * 9) * 0.7; o.arms[0].rotation.x = -1; o.head.rotation.x = 0.25;
    } else if (anim === 'talk') {
      o.arms[1].rotation.x = -0.6 + s(t * 4) * 0.35; o.arms[0].rotation.x = -0.2 + s(t * 3) * 0.2; o.head.rotation.x = s(t * 5) * 0.07;
    } else if (anim === 'hug' || anim === 'kiss') {
      o.arms.forEach((x, i) => { x.rotation.x = -1.45; x.rotation.z = (i ? -1 : 1) * 0.3; }); b.position.z = 0.18; b.rotation.x = anim === 'kiss' ? 0.2 : 0.1; o.head.rotation.z = anim === 'kiss' ? 0.22 : 0.1;
    }
    /* a growing belly while expecting; arms cradling a child who is being carried */
    { const info = LG.homestead.pregInfo(S), on = !!info && info.carrier === o.who && info.prog > 0.22 && anim !== 'sleep'; o.belly.visible = on; if (on) o.belly.scale.setScalar(0.45 + info.prog * 0.85);
      if ((anim === 'idle' || anim === 'walk') && S.kids.some(q => q.carry === o.who)) o.arms.forEach((x, i) => { x.rotation.x = -1.15; x.rotation.z = (i ? -1 : 1) * 0.45; }); }
    face(o, S, anim, t);
    return anim;
  }

  function animal(type) {
    const root = new THREE.Group(), body = group(root), c = D.pets[type].col, dk = 0x2d2440, bird = type === 'duck' || type === 'chicken';
    part(body, sph(0.26, 14, 12), c, 0, 0.32, 0).scale.set(1, 0.9, 1.3);
    const head = group(body, 0, 0.55, 0.28);
    part(head, sph(0.19, 14, 12), c);
    [-1, 1].forEach(s => { part(head, sph(0.032, 8, 8), dk, s * 0.075, 0.04, 0.165); });
    const legs = (bird ? [[-0.09, 0], [0.09, 0]] : [[-0.14, 0.18], [0.14, 0.18], [-0.14, -0.18], [0.14, -0.18]]).map(([x, z]) => { const l = group(body, x, 0.2, z); part(l, cyl(0.035, 0.035, 0.2, 8), bird ? 0xff9a1f : c, 0, -0.1, 0); return l; });
    const tail = group(body, 0, 0.38, -0.32);
    if (type === 'cat' || type === 'dog') {
      [-1, 1].forEach(s => { const e = part(head, cone(0.07, type === 'dog' ? 0.2 : 0.14, 6), type === 'dog' ? 0x8a6238 : c, s * (type === 'dog' ? 0.17 : 0.11), type === 'dog' ? 0.05 : 0.19, 0); if (type === 'dog') e.rotation.z = s * 2.7; });
      part(tail, cyl(0.035, 0.025, type === 'cat' ? 0.42 : 0.26, 8), c, 0, 0.14, -0.06).rotation.x = -0.45;
      part(head, sph(0.075, 10, 8), 0xfff2e0, 0, -0.06, 0.15); part(head, sph(0.027, 6, 6), dk, 0, -0.035, 0.225);
    } else if (type === 'bunny') {
      [-1, 1].forEach(s => { part(head, cyl(0.035, 0.05, 0.32, 8), c, s * 0.075, 0.3, -0.03).rotation.z = -s * 0.15; });
      part(tail, sph(0.09, 8, 8), 0xffffff); part(head, sph(0.026, 6, 6), 0xff8fb1, 0, -0.03, 0.19);
    } else {
      part(head, cone(0.065, 0.15, 8), 0xff9a1f, 0, -0.03, 0.22).rotation.x = Math.PI / 2;
      part(tail, cone(0.09, 0.2, 8), c, 0, 0.06, 0).rotation.x = -0.9;
      [-1, 1].forEach(s => part(body, sph(0.13, 10, 8), c, s * 0.23, 0.34, 0).scale.set(0.4, 0.8, 1.2));
      if (type === 'chicken') { part(head, sph(0.065, 8, 8), 0xe8402f, 0, 0.19, 0.02).scale.set(0.4, 1, 1.2); part(head, sph(0.04, 6, 6), 0xe8402f, 0, -0.13, 0.15); }
    }
    const egg = part(root, sph(0.09, 10, 10), 0xfff4e0, 0.42, 0.1, 0); egg.scale.y = 1.3;
    return { root, body, head, legs, tail, egg, phase: 0, px: null, pz: null };
  }
  function animateAnimal(o, p, t, dt) {
    if (o.px === null || Math.hypot(p.x - o.px, p.z - o.pz) > 3) { o.px = p.x; o.pz = p.z; }
    const k = 1 - Math.pow(0.001, dt), dx = (p.x - o.px) * k, dz = (p.z - o.pz) * k; o.px += dx; o.pz += dz;
    const moving = Math.hypot(p.tx - p.x, p.tz - p.z) > 0.1;
    o.root.position.set(o.px, 0, o.pz); o.root.rotation.y = p.rot; o.egg.visible = p.hasEgg;
    o.body.position.y = 0; o.head.rotation.x = 0; o.body.rotation.z = 0;
    if (moving) o.phase += dt * (p.mode === 'play' ? 16 : 8);
    o.legs.forEach((l, i) => l.rotation.x = moving ? Math.sin(o.phase + (i % 3 ? Math.PI : 0)) * 0.6 : 0);
    o.tail.rotation.y = Math.sin(t * (p.happiness > 55 ? 9 : 1.5) + p.id) * (p.happiness > 30 ? 0.5 : 0.1);
    if (p.mode === 'sleep' && !moving) { o.body.position.y = -0.14 + Math.sin(t * 2 + p.id) * 0.008; o.head.rotation.x = 0.5; o.legs.forEach(l => l.rotation.x = -1.4); }
    else if (p.mode === 'eat') o.head.rotation.x = 0.6 + Math.sin(t * 8) * 0.2;
    else if (p.mode === 'play') o.body.position.y = Math.abs(Math.sin(t * 7 + p.id)) * 0.18;
    else if (p.mode === 'sad') o.head.rotation.x = 0.45;
  }

  LG.chars3d = { setWear, person, animal, animatePerson, animateAnimal, M, sph, cyl, box, cone, part, group };
})(globalThis.LG = globalThis.LG || {});
