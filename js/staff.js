/* Hired help: who works for you, when, for what wage, and what they do on their own.
   A worker walks to real jobs found from the real state (see chores.js), does them with the game's own actions, and is paid every evening.
   Pure simulation: no window, document or THREE. */
(function () {
  const LG = globalThis.LG, D = LG.data, C = LG.chores, c = LG.clamp;
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const MAX_STAFF = 6, MAX_PER_JOB = 2, GATE = { x: -6, z: -1.4 };
  const SHIFTS = [{ from: 6, to: 14, n: 'Early (6–14)' }, { from: 8, to: 16, n: 'Day (8–16)' }, { from: 14, to: 22, n: 'Late (14–22)' }];
  const SKINS = ['#f1c9a5', '#d9a47a', '#b57c52', '#8a5a3b', '#5e3b26'], HAIRS = ['#2b1b17', '#5a3a22', '#a0522d', '#d9b36a', '#4a4a4a'];
  const no = msg => ({ ok: false, msg }), ok = msg => ({ ok: true, msg });
  const clock = S => { const k = LG.clock(S); return { day: k.day, hour: k.hour + k.min / 60 }; };
  const onShift = (w, hour) => hour >= SHIFTS[w.shift].from && hour < SHIFTS[w.shift].to;

  function hire(S, job) {
    if (!own(C.JOBS, job)) return no('No such job');
    const j = C.JOBS[job];
    if (S.staff.length >= MAX_STAFF) return no('You have all the help the property can use (' + MAX_STAFF + ')');
    if (S.staff.filter(w => w.job === job).length >= MAX_PER_JOB) return no('Two ' + j.n.toLowerCase() + 's is plenty');
    if (S.coins < j.wage) return no('The agency fee is ' + j.wage + ' coins');
    const used = [...S.kids.map(k => k.name), ...S.staff.map(w => w.name), LG.name(S, 'p1'), LG.name(S, 'p2')].map(n => n.toLowerCase());
    const free = D.identity.names.filter(n => !used.includes(n.toLowerCase())), name = free[Math.floor(LG.rand(S) * free.length)] || 'Helper';
    const girl = LG.rand(S) < 0.5, pick = a => a[Math.floor(LG.rand(S) * a.length)];
    S.coins -= j.wage;
    const w = { id: S.nextStaff++, name, girl, job, look: { skin: pick(SKINS), hair: pick(HAIRS), style: girl ? 'ponytail' : 'short' }, x: 0, z: 0, y: 0, rot: 0, shift: 1, wage: j.wage, skill: 0, xp: 0, mood: 80, unpaid: 0, mode: 'off', doing: '', since: clock(S).day, path: [], timer: 0, wait: 0 };
    const home = C.post(S, w); w.x = home.x; w.z = home.z; w.rot = home.face;
    S.staff.push(w);
    LG.emit(S, 'toast', name + ' is now your ' + j.n.toLowerCase() + ' ' + j.e);
    return ok(name + ' joined as ' + j.n.toLowerCase() + '. Shift: ' + SHIFTS[1].n + ', ' + j.wage + ' coins a day');
  }
  const find = (S, id) => S.staff.find(w => w.id === id);
  function fire(S, id) {
    const w = find(S, id); if (!w) return no('No such worker');
    S.staff.splice(S.staff.indexOf(w), 1); return ok(w.name + ' has left');
  }
  function shift(S, id, k) {
    const w = find(S, id); if (!w) return no('No such worker'); if (!Number.isInteger(k) || k < 0 || k >= SHIFTS.length) return no('No such shift');
    w.shift = k; return ok(w.name + ' now works ' + SHIFTS[k].n);
  }
  function command(S, who, a) {
    if (!a || typeof a !== 'object') return no('Not understood');
    switch (a.op) {
      case 'hire': return hire(S, a.job);
      case 'fire': return Number.isInteger(a.id) ? fire(S, a.id) : no('No such worker');
      case 'shift': return Number.isInteger(a.id) ? shift(S, a.id, a.k) : no('No such worker');
      default: return no('Unknown staff command');
    }
  }

  /* ---- wages, every evening ---- */
  function wages(S, day, hour) {
    if (hour < 20 || S.staffPay >= day) return;
    S.staffPay = day;
    for (const w of S.staff.slice()) {
      if (S.coins >= w.wage) { S.coins -= w.wage; w.unpaid = 0; w.mood = c(w.mood + 4); }
      else {
        w.unpaid++; w.mood = c(w.mood - 25);
        if (w.unpaid >= 3) { S.staff.splice(S.staff.indexOf(w), 1); LG.emit(S, 'toast', w.name + ' quit after three days without pay'); }
        else LG.emit(S, 'toast', 'You could not pay ' + w.name + ' today (' + w.wage + ' coins)');
      }
    }
  }

  function walk(w, m, speed) {
    let left = speed * D.PACE * m;
    while (left > 0 && w.path.length) {
      const t = w.path[0], dx = t.x - w.x, dz = t.z - w.z, d = Math.hypot(dx, dz);
      if (d <= left) { w.x = t.x; w.z = t.z; left -= d; w.path.shift(); } else { w.x += dx / d * left; w.z += dz / d * left; w.rot = Math.atan2(dx, dz); left = 0; }
    }
  }
  const release = (w, taken) => { if (w.task) taken.delete(w.task.key); w.task = null; };

  const night = hour => hour >= 22 || hour < 5.5;
  const near = (a, b, d) => Math.hypot(a.x - b.x, a.z - b.z) <= d;
  function goTo(w, spot) { const p = LG.nav.path(w, spot); if (!p) return false; w.path = p; return true; }

  function tick(S, m) {
    if (!S.staff.length) return;
    const { day, hour } = clock(S);
    wages(S, day, hour);
    const taken = new Set(S.staff.filter(w => w.task).map(w => w.task.key));
    const bedtime = q => hour >= 18.5 && LG.family.nearBedtime(S, q) && q.energy < 85;
    for (const w of S.staff) {
      const speed = 1.3 * (1 + 0.06 * w.skill) * (w.mood < 25 ? 0.6 : 1), post = C.post(S, w);
      w.last = w.last || {};
      if (!onShift(w, hour)) {
        if (w.mode === 'off') continue;
        if (w.mode === 'rest') { if (night(hour)) { w.mode = 'off'; w.doing = ''; } continue; }
        if (w.mode !== 'leave') { release(w, taken); w.mode = 'leave'; w.doing = 'Heading to ' + C.POSTS[w.job].n + ' to rest'; if (!goTo(w, post)) { w.x = post.x; w.z = post.z; w.path = []; } }
        walk(w, m, speed);
        if (!w.path.length) { w.mode = 'rest'; w.doing = 'Off duty'; w.rot = post.face; w.x = post.x; w.z = post.z; }
        continue;
      }
      if (w.mode === 'off' || w.mode === 'rest' || w.mode === 'leave') {
        if (w.mode === 'off') { w.x = post.x; w.z = post.z; w.y = 0; w.rot = post.face; }
        w.mode = 'idle'; w.path = []; w.wait = 0; w.task = null; w.doing = '';
      }
      if (w.mode === 'idle') {
        w.wait -= m; if (w.wait > 0) continue;
        let chosen = null;
        const tryList = list => { for (const t of list) {
          if (w.bad && w.bad[t.key] > S.time) continue;
          if (taken.has(t.key)) continue;
          const path = LG.nav.path(w, t.spot);
          if (!path) { (w.bad = w.bad || {})[t.key] = S.time + 90; continue; }
          chosen = t; w.path = path; return true;
        } return false; };
        if (!tryList(C.find(S, w, taken, bedtime))) tryList(C.rounds(S, w));
        if (!chosen) {
          /* nothing to fix and nothing to look over: wait at the workplace, facing it, rather than wherever they stopped */
          if (!near(w, post, 1.2) && goTo(w, post)) { w.mode = 'walk'; w.task = null; w.doing = 'Going back to ' + C.POSTS[w.job].n; w.walkT = 0; continue; }
          w.rot = post.face; w.doing = 'Waiting at ' + C.POSTS[w.job].n + ' for work'; w.wait = 3 + LG.rand(S) * 3; continue;
        }
        w.task = chosen; taken.add(chosen.key); w.mode = 'walk'; w.doing = chosen.label; w.walkT = 0; continue;
      }
      if (w.mode === 'walk') {
        walk(w, m, speed); w.walkT = (w.walkT || 0) + m;
        if (w.walkT > 150) { if (w.task) (w.bad = w.bad || {})[w.task.key] = S.time + 240; release(w, taken); w.mode = 'idle'; w.path = []; w.wait = 0; continue; } // stuck: try something else
        if (!w.path.length) {
          const t = w.task;
          if (!t) { w.mode = 'idle'; w.wait = 2; w.rot = post.face; continue; }
          const mover = C.moving(t) ? C.aim(S, t) : null; // children and animals move: go to where they are now
          if (mover && LG.dist(mover, w) > 1.6 && (w.chase = (w.chase || 0) + 1) < 8) { const p = LG.nav.path(w, { x: mover.x + 0.75, z: mover.z }); if (p && p.length) { w.path = p; continue; } }
          w.chase = 0;
          if (!C.stillOk(S, w, t)) { release(w, taken); w.mode = 'idle'; w.wait = 0; continue; } // someone got there first
          const f = C.facing(S, t, w); if (f !== undefined) w.rot = f;
          w.mode = 'work'; w.timer = (t.dur || 8) * (1 - 0.1 * w.skill);
        }
        continue;
      }
      if (w.mode === 'work') {
        const t = w.task;
        if (t && C.moving(t)) { const mv = C.aim(S, t); if (mv && LG.dist(mv, w) > 2 && (w.chase = (w.chase || 0) + 1) < 8) { const p = LG.nav.path(w, { x: mv.x + 0.75, z: mv.z }); if (p && p.length) { w.path = p; w.mode = 'walk'; w.walkT = 0; continue; } } }
        if (t) { const f = C.facing(S, t, w); if (f !== undefined) w.rot = f; }
        w.timer -= m * (w.mood < 25 ? 0.6 : 1);
        if (w.timer <= 0) {
          if (t && C.stillOk(S, w, t)) { C.perform(S, w, t); w.last[t.key] = S.time; w.xp++; if (w.xp % 12 === 0 && w.skill < 3) { w.skill++; LG.emit(S, 'toast', w.name + ' has become more skilled ⭐'); } }
          release(w, taken); w.mode = 'idle'; w.wait = 0.5 + LG.rand(S);
        }
      }
    }
  }

  LG.staff = { hire, fire, shift, command, tick, find, SHIFTS, MAX_STAFF, MAX_PER_JOB, GATE, JOBS: C.JOBS, onShift };
})();
