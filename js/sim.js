/* The simulation clock. Pure logic: runs identically in the browser, offline catch-up and tests. */
(function (LG) {
  'use strict';
  const D = LG.data, A = LG.actions, R = LG.rel, c = LG.clamp;

  function nextWeather(S) {
    const season = LG.clock(S).season;
    const table = [
      { sunny: 4, cloudy: 3, windy: 1, rain: 3, storm: 0.4 },
      { sunny: 7, cloudy: 2, windy: 1, rain: 1, storm: 0.8 },
      { sunny: 2, cloudy: 4, windy: 3, rain: 3, storm: 0.8 },
      { sunny: 3, cloudy: 4, windy: 2, rain: 2, storm: 0.5 }][season];
    let r = LG.rand(S) * Object.values(table).reduce((a, b) => a + b, 0);
    for (const k in table) { r -= table[k]; if (r <= 0) return { type: k, left: 180 + Math.floor(LG.rand(S) * 360) }; }
    return { type: 'sunny', left: 240 };
  }

  function die(S, who, cause) {
    const p = S.chars[who];
    if (who !== 'p1' && who !== 'p2') { /* a housemate who collapses is taken home and looked after: one player's mistake does not end everybody's garden */
      A.stop(S, who); Object.assign(p, { health: 45, hunger: 55, thirst: 55, energy: 40, x: -6, z: -2.5, y: 0 });
      LG.emit(S, 'toast', LG.name(S, who) + ' collapsed from ' + cause + ' and was taken home to recover'); return;
    }
    A.stop(S, who); p.alive = false;
    S.gameOver = LG.name(S, who) + ' died of ' + cause + ' on day ' + LG.clock(S).day + '.';
    LG.emit(S, 'gameover', S.gameOver);
  }

  function character(S, who, m, off) {
    const p = S.chars[who], d = D.difficulty[S.difficulty], h = m / 60;
    if (!p.alive || p.away) return;
    const asleep = p.act && p.act.stage === 'do' && (p.act.type === 'sleep' || p.act.type === 'nap');
    const k = h * d.decay * (off ? 0.5 : 1);
    p.hunger = c(p.hunger - k * (asleep ? 1.6 : 3.6));
    p.thirst = c(p.thirst - k * (asleep ? 2 : 4.8));
    if (!asleep) p.energy = c(p.energy - k * D.ENERGY.awake * (p.buffs && p.buffs.energized > 0 ? 0.7 : 1));
    p.hygiene = c(p.hygiene - k * (asleep ? 0.8 : 2.1));
    if (!asleep) p.social = c(p.social - k * 2.6);
    if (!asleep) p.creativity = c(p.creativity - k * 1.8);

    /* happiness follows how well the rest of life is going */
    let mood = -0.5;
    for (const [v, low, w] of [[p.hunger, 30, 2.2], [p.thirst, 30, 1.6], [p.energy, 25, 1.6], [p.hygiene, 30, 1.2], [p.social, 30, 2], [S.house.clean, 35, 1]]) if (v < low) mood -= w;
    if (p.hunger > 60 && p.energy > 50 && p.social > 50 && S.house.clean > 55) mood += 1.6;
    if (!S.coop && who !== S.player) { if (p.creativity < 20) mood -= 1; if (S.rel.harmony < 35) mood -= 1.2; }
    if (S.rel.argument) mood -= 1.2;
    p.happiness = c(p.happiness + mood * k);

    /* temper builds when life is uncomfortable and fades when it is not */
    let heat = 0;
    if (p.hunger < 30) heat += 7;
    if (p.thirst < 30) heat += 4;
    if (p.energy < 25) heat += 5;
    if (S.house.clean < 35) heat += 3;
    if (S.rel.harmony < 35) heat += 3;
    if (S.rel.argument && p.temper < 65) heat += 6;
    p.temper = c(p.temper + h * (asleep ? -20 : heat && !off ? heat * d.decay : -10));

    /* health */
    let harm = 0;
    if (p.hunger <= 0) harm += 3.2;
    if (p.thirst <= 0) harm += 4.5;
    if (p.energy <= 0) harm += 1;
    if (p.hygiene <= 5) harm += 0.5;
    if (harm) p.health = c(p.health - harm * h * d.harm * (off ? 0.4 : 1));
    else if (p.hunger > 45 && p.thirst > 45 && p.energy > 20) p.health = c(p.health + h * (asleep ? 2.6 : 1.2));
    const floor = off ? Math.max(15, d.healthFloor) : d.healthFloor;
    if (p.health < floor) p.health = floor;

    /* depression: sustained low mood, lifted only by sustained better mood */
    if (p.happiness < 20) { p.lowMood += m * (off ? 0.25 : 1); p.goodMood = 0; }
    else if (p.happiness > 50) { p.goodMood += m; p.lowMood = Math.max(0, p.lowMood - m); }
    else p.goodMood = 0;
    if (!p.depressed && p.lowMood >= d.depressAfter) { p.depressed = true; LG.emit(S, 'toast', LG.name(S, who) + ' has become depressed. Time, care and company will help.'); R.log(S, LG.name(S, who) + ' became depressed'); }
    if (p.depressed && p.goodMood >= 480) { p.depressed = false; p.lowMood = 0; LG.emit(S, 'toast', LG.name(S, who) + ' is feeling more like ' + LG.poss(S, who) + ' old self again.'); R.remember(S, LG.name(S, who) + ' came through a hard time'); }

    if (p.health <= 0 && d.deaths) { die(S, who, p.thirst <= 0 ? 'dehydration' : p.hunger <= 0 ? 'starvation' : 'neglect'); return; }
    if (p.energy <= 0 && !asleep && !(p.act && (p.act.type === 'sleep' || p.act.type === 'nap'))) {
      A.stop(S, who);
      p.act = { type: 'nap', stage: 'do', path: [], t: 0 };
      LG.emit(S, 'toast', LG.name(S, who) + ' collapsed from exhaustion and must rest where ' + LG.subj(S, who) + ' ' + LG.pron(S, who).be);
    }
  }

  let warnedDay = -1;
  function plots(S, m) {
    const se = D.seasons[LG.clock(S).season], w = D.weather[S.weather.type], d = D.difficulty[S.difficulty], off = S.offline;
    const Es = LG.estate;
    LG.allPlots(S).forEach(([i, p]) => {
      if (p.immune > 0) p.immune = Math.max(0, p.immune - m);
      if (!p.crop || p.dead) return;
      const warm = Es.sheltered(S, i);   /* glass keeps rain and frost out, and holds the warmth */
      p.water = c(p.water + (warm ? 0 : w.rain * m) - (m * 0.12 * (warm ? 0.7 : w.dry) * se.dry * D.soils[Es.soilOf(i, p)].drain * (off ? 0.5 : 1)));
      const frost = !warm && LG.clock(S).season === 3 && (LG.clock(S).hour >= 21 || LG.clock(S).hour < 7) && !D.crops[p.crop].hardy;
      if (frost && !off) {
        p.health = c(p.health - m * 0.2 * d.harm);
        if (S.difficulty === 'relaxed') p.health = Math.max(p.health, 10);
        if (p.health <= 0) { p.dead = true; p.sick = ''; LG.emit(S, 'toast', 'Frost killed a ' + D.crops[p.crop].n.toLowerCase() + ' plant ❄️'); return; }
        if (warnedDay !== LG.clock(S).day) { warnedDay = LG.clock(S).day; LG.emit(S, 'toast', 'Frost tonight ❄️ Carrots and potatoes are hardy; shelter the rest in a greenhouse.'); }
      }
      if (p.water > 8) {
        p.growth = Math.min(D.crops[p.crop].grow, p.growth + m * (warm ? Math.max(se.grow, 0.85) : se.grow) * Es.growth(i, p) * (p.fert ? 1.5 : 1) * (p.water > 35 ? 1 : 0.6) * (p.health / 100 * 0.5 + 0.5));
        if (!p.sick) p.health = c(p.health + m * 0.06);
      } else {
        p.health = c(p.health - m * 0.11 * d.harm);
        if (off || S.difficulty === 'relaxed') p.health = Math.max(p.health, 10);
        if (p.health <= 0) { p.dead = true; p.sick = ''; LG.emit(S, 'toast', 'A ' + D.crops[p.crop].n.toLowerCase() + ' plant died of thirst 🥀'); }
      }
      if (!p.dead) Es.disease(S, i, p, m);
    });
  }

  function pets(S, m) {
    const d = D.difficulty[S.difficulty], off = S.offline, h = m / 60, k = h * d.decay * (off ? 0.5 : 1);
    const night = LG.clock(S).hour >= 21 || LG.clock(S).hour < 6, Y = D.petYard;
    S.yard.clean = c(S.yard.clean - h * 0.3 * Math.min(S.pets.length, 8) * (off ? 0.5 : 1));
    for (let i = S.pets.length - 1; i >= 0; i--) {
      const p = S.pets[i], sleeping = p.mode === 'sleep';
      p.hunger = c(p.hunger - k * 3); p.thirst = c(p.thirst - k * 3.6);
      if (S.yard.clean < 40) p.clean = c(p.clean - k * (S.yard.clean < 15 ? 3 : 1.2)); // a dirty yard dirties the animals
      /* illness: neglect makes it likely, a clean well-fed animal shakes it off; the sick are weak and do not lay */
      const risk = (S.yard.clean < 25 ? 0.05 : 0) + (p.clean < 15 ? 0.05 : 0) + (p.hunger < 10 || p.thirst < 10 ? 0.04 : 0);
      if (!p.sick && risk && !off && LG.rand(S) < risk * h * d.harm) { p.sick = true; LG.emit(S, 'toast', p.name + ' looks unwell 🤒'); }
      else if (p.sick && !risk && p.hunger > 40 && p.thirst > 40 && S.yard.clean > 50 && LG.rand(S) < 0.04 * h) p.sick = false;
      if (p.sick) { p.health = c(p.health - h * 1.2 * d.harm); p.happiness = c(p.happiness - k * 1.5); }
      p.energy = c(p.energy + (sleeping ? h * 14 : -k * 3));
      p.clean = c(p.clean - k * 1.5); p.affection = c(p.affection - k * 0.3);
      p.happiness = c(p.happiness - k * (2 + (p.hunger < 30 ? 2 : 0) + (p.clean < 25 ? 1.5 : 0)) + (p.mode === 'play' ? h * 8 : 0));
      if (p.hunger < 55 && S.yard.feed >= 1) { S.yard.feed -= 1; p.hunger = c(p.hunger + 30); p.mode = 'eat'; p.timer = 20; }
      if (p.thirst < 55 && S.yard.water >= 6) { S.yard.water -= 6; p.thirst = c(p.thirst + 40); p.mode = 'eat'; p.timer = 12; }
      let harm = (p.hunger <= 0 ? 3 : 0) + (p.thirst <= 0 ? 4 : 0) + (p.clean <= 0 ? 0.6 : 0) + (p.happiness <= 0 ? 0.4 : 0);
      if (harm) p.health = c(p.health - harm * h * d.harm * (off ? 0.4 : 1)); else if (p.hunger > 40 && p.thirst > 40) p.health = c(p.health + h * 1.5);
      if (off) p.health = Math.max(p.health, 15);
      if (!d.deaths) p.health = Math.max(p.health, d.healthFloor);
      if (p.health <= 0) { S.pets.splice(i, 1); LG.emit(S, 'toast', p.name + (S.difficulty === 'survival' ? ' died of neglect.' : ' was too neglected and was taken in by a rescue.')); R.change(S, { harmony: -8, trust: -6 }); R.log(S, 'Lost ' + p.name + ' to neglect'); continue; }

      LG.estate.grow(S, p, m);
      if (D.pets[p.type].eggs && !p.sick && LG.estate.petStage(p) === 2 && !p.hasEgg && p.hunger > 40 && p.thirst > 30 && p.health > 60) { p.egg += m; if (p.egg >= 900) { p.egg = 0; p.hasEgg = true; } }
      if (p.happiness > 65 && p.affection > 45) { p.found += m; if (p.found >= 720) { p.found = 0; S.coins += 3; LG.emit(S, 'toast', p.name + ' found 🪙3 for you!'); } }

      if (D.pets[p.type].companion && LG.kitchen.companion(S, p, m)) continue;
      /* behaviour */
      p.timer -= m;
      if (p.timer <= 0) {
        if (p.energy < 25 || night && p.energy < 90) { p.mode = 'sleep'; p.timer = 60; p.tx = -15 + (p.id % 4) * 0.9; p.tz = 11.2; }
        else if (p.happiness > 45 && LG.rand(S) < 0.25) { p.mode = 'play'; p.timer = 25; p.tx = -9 + LG.rand(S) * 3; p.tz = 8 + LG.rand(S) * 3; }
        else { p.mode = p.health < 35 || p.happiness < 20 ? 'sad' : 'idle'; p.timer = 15 + LG.rand(S) * 40; p.tx = Y.x0 + 1 + LG.rand(S) * (Y.x1 - Y.x0 - 2); p.tz = Y.z0 + 1 + LG.rand(S) * (Y.z1 - Y.z0 - 2);
          if (p.hunger < 55) { p.tx = D.spots.trough.x + LG.rand(S) - 0.5; p.tz = 5; } }
      }
      const busyWithPerson = Object.values(S.chars).some(q => q.act && q.act.target === p.id && /Pet|collect/.test(q.act.type));
      if (!busyWithPerson) {
        const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz), sp = (p.mode === 'play' ? 1.1 : p.mode === 'sad' ? 0.25 : 0.55) * D.PACE * m;
        if (dist > 0.05) { const s = Math.min(sp, dist); p.x += dx / dist * s; p.z += dz / dist * s; p.rot = Math.atan2(dx, dz); }
        else if (p.mode === 'play') { p.tx = -9 + LG.rand(S) * 3; p.tz = 8 + LG.rand(S) * 3; }
      }
    }
  }

  function endOfDay(S) {
    const done = S.chores.done, missed = [];
    if (!done.water && S.plots.some(p => p.crop && !p.dead && p.water < 35)) missed.push('the garden went unwatered');
    if (S.kids.some(k => k.hunger < 20 || k.happiness < 20)) missed.push('a child was left wanting');
    if (S.pets.length && S.yard.feed < 1) missed.push('the feeder was left empty');
    if (S.house.clean < 40) missed.push('the house is a mess');
    S.chores.last = missed;
    if (missed.length) { R.change(S, { harmony: -4 * missed.length, trust: -2 * missed.length }); R.log(S, 'Neglected chores: ' + missed.join(', ')); }
    else { R.change(S, { harmony: 3, trust: 2 }); }
    S.chores.done = {};
    return missed;
  }

  function relationship(S, m) {
    const h = m / 60, d = D.difficulty[S.difficulty].decay;
    const l = S.chars.p2, me = S.chars.p1;
    S.rel.apartFor += m * (S.offline ? 0.25 : 1);
    if (S.rel.apartFor > 600) R.change(S, { affection: -h * 0.9 * d, harmony: -h * 0.8 * d });
    R.change(S, { affection: -h * 0.15 * d });
    if (LG.dist(l, me) < 2.5 && !S.rel.argument) { l.social = c(l.social + h * 6); me.social = c(me.social + h * 6); R.change(S, { harmony: h * 0.5 }); }
    if (!S.offline && !S.rel.argument && S.rel.harmony < 32 && LG.rand(S) < h * 0.12)
      R.startArgument(S, S.rel.apartFor > 600 ? 'You’ve been ignoring me.' : S.house.clean < 40 ? 'The house is a mess.' : 'I’m carrying too much on my own.');
    if (S.rel.argument) R.change(S, { harmony: -h * 0.6, affection: -h * 0.4 });
    if (S.rel.harmony < 8) R.change(S, { love: -h * 0.5 });
  }

  /* soft separation: people, children and animals that are free to move drift apart instead of stacking on one spot.
     Anyone busy at a spot (eating, sleeping, working), asleep, or on another floor stays exactly where they are. */
  function separate(S, m) {
    const who = [];
    for (const id of LG.members(S)) { const p = S.chars[id]; if (p.alive && !p.away && (!p.act || p.act.stage === 'walk')) who.push({ o: p, r: 0.34 }); }
    for (const k of S.kids) if (k.mode === 'idle' || k.mode === 'play') who.push({ o: k, r: 0.3, kid: true });
    for (const w of S.staff || []) if (w.mode === 'idle' || w.mode === 'rest') who.push({ o: w, r: 0.32 });
    for (const q of S.pets) if (q.mode === 'idle' || q.mode === 'sad') who.push({ o: q, r: 0.26 });
    const n = who.length; if (n < 2) return;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const A1 = who[a], B1 = who[b], dx = B1.o.x - A1.o.x, dz = B1.o.z - A1.o.z, lim = A1.r + B1.r, d2 = dx * dx + dz * dz;
      if (d2 >= lim * lim || Math.abs((A1.o.y || 0) - (B1.o.y || 0)) > 1) continue;
      const d = Math.sqrt(d2) || 0.001, nx = d < 0.01 ? 1 : dx / d, nz = d < 0.01 ? 0 : dz / d, push = Math.min(0.06 * m, (lim - d) * 0.25);
      for (const [e, s] of [[A1, -1], [B1, 1]]) {
        const x = e.o.x + nx * push * s, z = e.o.z + nz * push * s, y = e.o.y || 0;
        if (!LG.nav.blocked(x, z, y)) { e.o.x = x; e.o.z = z; }
      }
    }
  }

  function tick(S, m) {
    if (S.gameOver) return;
    const before = LG.clock(S);
    S.time += m;
    const after = LG.clock(S);
    S.weather.left -= m;
    if (S.weather.left <= 0) { S.weather = nextWeather(S); LG.emit(S, 'weather', D.weather[S.weather.type].n); }
    if (after.day !== before.day) { endOfDay(S); S.chores.day = after.day; }
    if (after.season !== before.season) LG.emit(S, 'toast', D.seasons[after.season].n + ' has arrived ' + D.seasons[after.season].e);
    S.house.clean = c(S.house.clean - m / 60 * 0.9 * (S.offline ? 0.4 : 1));
    for (const w of LG.members(S)) character(S, w, m, S.offline);
    if (S.gameOver) return;
    plots(S, m); pets(S, m); relationship(S, m); LG.homestead.tick(S, m); LG.kitchen.tick(S, m); LG.staff.tick(S, m);
    if (!S.coop) LG.ai.think(S, A.other(S.player), false); // with two real players nobody is run by the AI
    if (S.offline) LG.ai.think(S, S.player, true); // while you are away your character looks after only basic needs
    for (const w of LG.members(S)) if (!S.chars[w].away) A.update(S, w, m);
    separate(S, m);
    LG.economy.aid(S);
  }
  /* advance by any amount in small, stable steps */
  function advance(S, minutes) {
    let left = minutes;
    while (left > 1e-9 && !S.gameOver) { const m = Math.min(1, left); tick(S, m); left -= m; }
  }

  /* Offline: 1 real minute away = 2 game minutes (live play is 90), capped at 2 game days. Never fatal. */
  const OFFLINE_RATE = 2, OFFLINE_CAP = 2880;
  function offline(S, now = Date.now()) {
    const awayMin = Math.max(0, (now - S.savedAt) / 60000);
    const game = Math.min(OFFLINE_CAP, awayMin * OFFLINE_RATE);
    S.savedAt = now;
    if (game < 5 || S.gameOver) return null;
    const dead = () => S.plots.filter(p => p.dead).length;
    const was = { coins: S.coins, pets: S.pets.length, dead: dead() };
    S.quiet = true; S.offline = true;
    advance(S, game);
    S.quiet = false; S.offline = false;
    return { realMinutes: Math.round(awayMin), gameHours: Math.round(game / 60), coins: S.coins - was.coins, lostPets: was.pets - S.pets.length, deadPlants: dead() - was.dead };
  }
  LG.sim = { tick, advance, offline, endOfDay, OFFLINE_RATE, OFFLINE_CAP };
})(globalThis.LG = globalThis.LG || {});
