/* Growing up: bedtimes and wake times, each child's own bed, and the chores a child is ready for at each age.
   Pure simulation: no window, document or THREE. */
(function () {
  const LG = globalThis.LG, D = LG.data, G = D.grid, c = LG.clamp;
  const H = () => LG.homestead;
  /* one little routine per age, nudged a little for each child so siblings do not all keep exactly the same hours */
  const BED = { baby: 19, toddler: 19.5, child: 20.5, teen: 22, adult: 22.5 }, WAKE = { baby: 6, toddler: 6.5, child: 7, teen: 7.5, adult: 6.5 };
  const jitter = q => ((q.id * 7) % 5 - 2) * 0.2;
  const bedHour = (q, st = H().stage(q)) => BED[st] + jitter(q);
  const wakeHour = (q, st = H().stage(q)) => WAKE[st] + jitter(q);
  const inWindow = (q, hour, st) => hour >= bedHour(q, st) || hour < wakeHour(q, st);
  /* parents may tuck a child in a little before bedtime */
  /* ready for bed: worn out, or inside the age's sleeping hours and not yet rested */
  const sleepy = (S, q, st = H().stage(q)) => { const cl = LG.clock(S), hour = cl.hour + cl.min / 60; return q.energy < 18 || inWindow(q, hour, st) && q.energy < 92; };
  const nearBedtime = (S, q) => { const h = LG.clock(S).hour + LG.clock(S).min / 60, st = H().stage(q); return h >= bedHour(q, st) - 1.5 || h < wakeHour(q, st); };

  /* all the beds a child could use */
  function beds(S) {
    const out = [];
    for (const b of S.build) if ((b.p === 'bed' || b.p === 'crib')) out.push({ id: b.id, kind: b.p, lv: b.lv, x: G.x0 + b.i * 2 + 1, z: G.z0 + b.j * 2 + 1, r: 1 });
    for (const o of S.items) if (o.p === 'bed' || o.p === 'crib') out.push({ id: o.id, kind: o.p, lv: o.lv, x: o.x, z: o.z, r: o.r });
    return out;
  }
  const fits = (b, st) => b.kind === 'crib' ? st === 'baby' || st === 'toddler' : st !== 'baby';
  const bedOf = (S, q) => q.bed ? beds(S).find(b => b.id === q.bed) : null;

  /* every child keeps their bed from night to night; a child with none gets the first free one that fits */
  function assign(S) {
    const all = beds(S), taken = new Set();
    for (const q of S.kids) {
      const st = H().stage(q), mine = all.find(b => b.id === q.bed);
      if (mine && fits(mine, st) && !taken.has(mine.id)) { taken.add(mine.id); continue; }
      if (q.bed && !(mine && fits(mine, st))) q.bed = 0;
    }
    for (const q of S.kids) {
      if (q.bed && taken.has(q.bed)) continue;
      const st = H().stage(q), free = all.filter(b => !taken.has(b.id) && fits(b, st)).sort((a, b) => (a.kind === (st === 'baby' || st === 'toddler' ? 'crib' : 'bed') ? 0 : 1) - (b.kind === (st === 'baby' || st === 'toddler' ? 'crib' : 'bed') ? 0 : 1) || a.lv - b.lv)[0];
      if (free) { q.bed = free.id; taken.add(free.id); q.bedWarn = 0; }
      else if (st !== 'baby' && q.bedWarn !== LG.clock(S).day && S.kids.length) { q.bedWarn = LG.clock(S).day; LG.emit(S, 'toast', q.name + ' has no bed of their own yet: place a Bed (Furniture shop) and ' + q.name + ' will use it. Until then they share the big bed.'); }
    }
  }
  /* where a sleeping child lies: their bed, or the parents' big bed if they have none */
  function sleepSpot(S, q) {
    const b = bedOf(S, q);
    if (b) return { x: b.x, z: b.z, y: b.lv * G.storey, lv: b.lv, rot: (b.r % 2) ? Math.PI / 2 : 0, h: b.kind === 'crib' ? 0.45 : 0.5, bed: b, own: true };
    return { x: -10.4, z: -12.5, y: 0, lv: 0, rot: 0, h: 0.5, bed: null, own: false };
  }
  /* where a child stands when getting in or out of bed: on the floor beside it, always on the ground floor first */
  function bedside(S, q) {
    const sp = sleepSpot(S, q);
    if (!sp.bed) return { x: -9.2, z: -11, y: 0 };
    if (sp.lv > 0) { const st = S.build.find(b => b.p === 'stairs' && !b.lv); return st ? { x: G.x0 + st.i * 2 + 1, z: G.z0 + st.j * 2 + 2.4, y: 0 } : { x: sp.x, z: sp.z + 2, y: 0 }; }
    const piece = S.build.find(b => b.id === sp.bed.id) || S.items.find(o => o.id === sp.bed.id);
    const t = piece ? (piece.i !== undefined ? LG.estate.beside(S, piece) : LG.furnish.beside(S, piece)) : null;
    return t ? { x: t.x, z: t.z, y: 0 } : { x: sp.x + 1, z: sp.z, y: 0 };
  }
  const lieDown = (S, q) => { const sp = sleepSpot(S, q); q.x = sp.x; q.z = sp.z; q.y = sp.y; q.rot = sp.rot; q.path = []; q.mode = 'sleep'; q.errand = null; };
  const getUp = (S, q) => { const s = bedside(S, q); q.x = s.x; q.z = s.z; q.y = 0; q.mode = 'idle'; q.timer = 5; q.path = []; q.tucked = 0; };

  /* the night routine. Returns 'sleep' or 'tobed' while it has the child, otherwise null and the normal day carries on. */
  function routine(S, q, st, m) {
    const cl = LG.clock(S), hour = cl.hour + cl.min / 60, win = inWindow(q, hour, st);
    if (q.mode === 'sleep') {
      const sp = sleepSpot(S, q); q.x = sp.x; q.z = sp.z; q.y = sp.y;
      if ((!win && q.energy >= 80) || q.hunger < 8) { getUp(S, q); return null; }
      return 'sleep';
    }
    const sleepy = q.energy < 18 || (win && q.energy < 92);
    if (q.mode === 'tobed') {
      if (!sleepy && !q.tucked) { q.mode = 'idle'; q.path = []; return null; }
      const sp = sleepSpot(S, q);
      if (!q.path || !q.path.length || Math.hypot(q.x - sp.x, q.z - sp.z) < 0.8 && !sp.lv) { lieDown(S, q); return 'sleep'; }
      return 'tobed';
    }
    if (!sleepy) return null;
    if (st === 'baby') { lieDown(S, q); return 'sleep'; }
    const to = bedside(S, q), sp = sleepSpot(S, q), path = sp.lv || !sp.own ? null : LG.nav.path(q, to);
    if (!path) { q.x = to.x; q.z = to.z; lieDown(S, q); return 'sleep'; }
    q.path = path; q.mode = 'tobed'; q.errand = null; return 'tobed';
  }

  /* ---- chores ---- */
  /* what a child is ready to do: toddlers follow and pet, children water, feed and tidy, teens take on the garden and the little ones */
  const CHORES = {
    child: ['water', 'plant', 'collect', 'fillFeed', 'fillWater', 'tidyUp'],
    teen: ['water', 'plant', 'harvest', 'collect', 'fillFeed', 'fillWater', 'tidyUp', 'pickTree', 'waterTree', 'feedKid', 'playKid', 'storyKid', 'clear']
  };
  CHORES.adult = CHORES.teen;
  const limit = { child: 2, teen: 4, adult: 6 };
  /* the chances of picking each kind: not every errand is work */
  function choreFor(S, q, st) {
    const ok = CHORES[st]; if (!ok) return null;
    const day = LG.clock(S).day; if (q.cd !== day) { q.cd = day; q.cn = 0; }
    const hour = LG.clock(S).hour; if (q.cn >= limit[st] || hour < wakeHour(q, st) + 0.5 || hour >= 18.5 || q.energy < 35 || q.hunger < 30 || q.happiness < 25) return null;
    const out = [], who = { name: q.name, x: q.x, z: q.z, y: 0, rot: q.rot, job: 'kid' }, C = LG.chores;
    const Cs = ['farm', 'garden', 'animal', 'clean'].map(j => { const o = []; C.JOBS[j].find(S, who, o); return o; }).flat().filter(t => t && ok.includes(t.type) && t.type !== 'tidyUp' || t && t.type === 'tidyUp' && ok.includes('tidyUp'));
    for (const t of Cs) { if (t.type === 'plant' && st === 'child' && t.target < 100) continue; out.push(t); }
    if (st === 'teen' || st === 'adult') for (const o of S.kids) { if (o.id === q.id || o.mode === 'sleep') continue; const so = H().stage(o); if (so !== 'baby' && so !== 'toddler') continue; for (const [type, why, need] of [['feedKid', 'Feeding ' + o.name, o.hunger < 50], ['playKid', 'Playing with ' + o.name, o.happiness < 45], ['storyKid', 'Reading to ' + o.name, o.happiness < 70 && LG.homestead.stage(o) !== 'baby']]) if (need) { const t = C.task(type, o.id, undefined, why, 70, S, who); if (t) out.push(t); } }
    return out.length ? out[Math.floor(LG.rand(S) * out.length)] : null;
  }
  /* the effect of a child's chore is smaller than a grown-up's */
  function doChore(S, q, t) {
    const C = LG.chores, before = S.house.clean;
    if (!C.stillOk(S, { name: q.name, x: q.x, z: q.z, y: 0 }, t)) return false;
    C.perform(S, { name: q.name, x: q.x, z: q.z, y: 0 }, t);
    if (t.type === 'tidyUp') S.house.clean = c(before + (S.house.clean - before) * 0.4);
    q.energy = c(q.energy - 5); q.hygiene = c(q.hygiene - 3); q.happiness = c(q.happiness + 4); q.cn = (q.cn || 0) + 1; q.learning = c(q.learning + 1);
    return true;
  }

  LG.family = { sleepy, bedHour, wakeHour, inWindow, nearBedtime, beds, bedOf, assign, sleepSpot, bedside, routine, lieDown, getUp, choreFor, doChore, fits, CHORES };
})();
