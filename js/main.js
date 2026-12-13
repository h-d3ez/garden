/* Boot, game loop, input and persistence wiring. */
(function (LG) {
  'use strict';
  const $ = id => document.getElementById(id);
  const fail = msg => { const f = $('fatal'); f.hidden = false; f.textContent = msg; };
  function boot() {
    if (!window.THREE) return fail('The 3D library could not load. Check your internet connection and reload.');
    const memory = {};
    let store;
    try { localStorage.setItem('lg-test', '1'); localStorage.removeItem('lg-test'); store = localStorage; }
    catch (e) { store = { getItem: k => k in memory ? memory[k] : null, setItem: (k, v) => memory[k] = v, removeItem: k => delete memory[k] }; }
    const St = LG.state, loaded = St.load(store);
    const app = {
      state: loaded.state, speed: 1, world: null,
      /* while in a room every save goes to the room's own slot, so the solo garden is never overwritten */
      save: () => app.mp && app.mp.active() ? app.mp.save() : St.save(app.state, store),
      manualSave: () => { app.save(); return St.save(app.state, store, app.mp.manualKey()); },
      manualLoad: () => { try { const t = store.getItem(app.mp.manualKey()); if (!t) return false; swap(St.parse(t)); return true; } catch (e) { return false; } },
      command: (name, args) => app.mp.command(name, args),
      choose: who => { if (!St.choose(app.state, who)) return; app.world.view.follow = who; app.save(); ui.say(LG.fill(app.state, 'You are {actor}. Tap the ground to walk, or tap {partner} to say hello.', who)); },
      /* a new game, as filled in on the creator screen */
      begin: d => { const S = app.state; St.setGarden(S, d.garden); for (const w of ['p1', 'p2']) St.setIdentity(S, w, d[w]); ui.closeModal(); app.choose(d.playAs); ui.render(); },
      reset: () => { if (app.mp.active()) store.removeItem(app.mp.manualKey()); else [St.KEY, St.BACKUP, St.MANUAL].forEach(k => store.removeItem(k)); swap(fresh()); },
      restart: () => swap(fresh()),
      askWho: () => ui.creator.openNew(),
      export: async () => {
        const data = St.serialize(app.state), filename = 'our-garden-save.json';
        if (window.claude && window.claude.use) { /* hosted page: downloads go through the viewer */
          try { const d = await window.claude.use('downloads'); if (d) { await d.save({ filename, data }); return; } } catch (e) { /* declined or unavailable */ }
          return ui.toast('The file was not saved');
        }
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      },
      import: text => { try { swap(St.parse(text)); return true; } catch (e) { return false; } }
    };
    const canvas = $('c');
    try { app.world = LG.world.create(canvas); } catch (e) { console.error(e); return fail('This device could not start the 3D view: ' + e.message); }
    /* graphics quality: chosen by the player, or stepped down automatically when frames are slow */
    const gfx = (() => {
      let choice = 'auto'; try { choice = store.getItem('lg-gfx') || 'auto'; } catch (e) { /* default */ }
      let level = ['high', 'medium', 'low'].includes(choice) ? choice : (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high'), frames = 0, since = performance.now(), fps = 60, slow = 0;
      app.world.setQuality(level);
      return { choice: () => choice, fps: () => Math.round(fps),
        set(v) { choice = v; try { store.setItem('lg-gfx', v); } catch (e) { /* this visit */ } level = v === 'auto' ? 'high' : v; app.world.setQuality(level); slow = 0; },
        frame(now) { frames++; if (now - since < 3000) return; fps = frames * 1000 / (now - since); frames = 0; since = now;
          if (choice !== 'auto' || document.hidden) return; slow = fps < 32 && fps > 2 ? slow + 1 : 0;
          if (slow >= 2 && level !== 'low') { level = level === 'high' ? 'medium' : 'low'; slow = 0; app.world.setQuality(level); } } };
    })();
    app.gfx = gfx;
    const audio = app.audio = LG.audio.create(store);
    ['pointerdown', 'keydown'].forEach(n => addEventListener(n, () => audio.unlock()));
    document.addEventListener('visibilitychange', () => audio.pause(document.hidden));
    app.voice = LG.voice.create(store, audio);
    const ui = LG.ui.create(app);
    const mp = app.mp = LG.multiplayer.create(app, ui, store);
    app.swap = swap; app.over = over;
    /* a new garden inside a room keeps the players' characters */
    function fresh() {
      const old = app.state, S = St.create(old.difficulty);
      if (mp.active()) { S.player = old.player; S.chosen = true; S.coop = old.coop; S.garden = old.garden; S.maxPlayers = old.maxPlayers; S.seats = { ...old.seats };
        for (const w of LG.members(old)) { if (!S.chars[w]) { S.chars[w] = JSON.parse(JSON.stringify(old.chars[w])); S.wear[w] = { ...old.wear[w] }; S.chars[w].act = null; S.chars[w].x = -6; S.chars[w].z = -2.5; S.chars[w].y = 0; } St.setIdentity(S, w, old.chars[w]); } }
      return S;
    }
    function swap(S) { mp.adopt(S); app.state = S; mp.reseat(); app.world.reset(); app.world.view.follow = S.player; ui.closeModal(); app.save(); if (S.gameOver) over(S.gameOver); ui.render(); }
    function over(text) {
      let saved = false; try { saved = !!store.getItem(mp.manualKey()); } catch (e) { /* ignore */ }
      const leave = mp.active() ? ui.btn('Leave room', 'mpleave', '') : '';
      if (mp.isGuest()) return ui.modal('A sad day', ui.esc(text) + '<br>The host can start again.', leave);
      ui.modal('A sad day', ui.esc(text), (saved ? ui.btn('Load saved game', 'load', '', 'on') : '') + ui.btn('Start again', 'restart') + leave);
    }
    LG.on((type, text, S, to) => { if (S !== app.state) return; mp.event(type, text, to); if (to && to !== S.player) return; if (type === 'toast') audio.play(/harvested|caught|picked|cooked|Collected|found/.test(text) ? 'good' : 'pop'); else if (type === 'say') audio.play('talk'); else if (type === 'gameover') audio.play('sad'); if (type === 'toast') ui.toast(text); else if (type === 'say') ui.say(text); else if (type === 'gameover') { app.save(); over(text); } });

    function comeBack() {
      const r = LG.sim.offline(app.state);
      if (r && r.realMinutes >= 3) ui.modal('Welcome back', `You were away ${r.realMinutes < 90 ? r.realMinutes + ' minutes' : Math.round(r.realMinutes / 60) + ' hours'}; about ${r.gameHours} game hours passed.<br>Coins ${r.coins >= 0 ? '+' : ''}${r.coins}${r.deadPlants > 0 ? '<br>' + r.deadPlants + ' plant(s) died' : ''}${r.lostPets > 0 ? '<br>' + r.lostPets + ' animal(s) were lost' : ''}`, ui.btn('Continue', 'closemodal', '', 'on'));
      app.save();
    }
    const resuming = !!mp.pendingResume(); // resuming a room must not touch the solo save
    if (!resuming) comeBack();
    if (!resuming && app.state.gameOver) over(app.state.gameOver);
    if (loaded.source === 'backup') ui.toast('The main save was damaged, so the backup was restored');
    if (loaded.source === 'new' && loaded.problems.length) ui.toast('The old save could not be read, so this is a new garden');
    app.world.view.follow = app.state.player;
    mp.boot();

    /* input */
    const pts = new Map(); let moved = 0, pinch = 0;
    canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) moved = 0; else moved = 99; pinch = 0; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => {
      if (ui.build.building() && !pts.size) { const g = app.world.ground(e.clientX, e.clientY); app.world.preview(ui.build.mode(), g && LG.homestead.cellAt(g.x, g.z)); }
      if (e.pointerType === 'mouse' && !pts.size && !ui.build.building() && performance.now() - lastHover > 60) { lastHover = performance.now(); app.world.hover(e.clientX, e.clientY); }
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) app.world.orbit(dx, dy); }
      else { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch && d) app.world.zoom(pinch / d); pinch = d; }
    });
    let lastHover = 0;
    const up = e => {
      if (!pts.delete(e.pointerId) || e.type === 'pointercancel' || moved > 8 || pts.size) return;
      if (ui.build.building()) { const g = app.world.ground(e.clientX, e.clientY); if (g) { ui.build.tap(g); ui.render(); } return; }
      const placing = ui.furnish && (ui.furnish.place || ui.furnish.move);
      const t = app.world.pick(e.clientX, e.clientY, placing); if (!t) return;
      if (t.kind !== 'ground') app.world.mark(e.clientX, e.clientY);
      if (ui.furnish && (ui.furnish.place || ui.furnish.move)) {
        const f = ui.furnish;
        if (t.kind !== 'ground') { ui.toast('Tap an empty bit of floor'); return; }
        const lv = LG.nav.level(t.y || 0), r = f.place ? app.command('home', { op: 'fput', p: f.place, x: t.x, z: t.z, lv, r: 0 }) : app.command('home', { op: 'fmove', id: f.move, x: t.x, z: t.z, lv });
        ui.toast(r.msg); if (r.ok) { app.save(); app.audio.play('good'); if (f.move || !app.state.furniture[f.place]) { f.place = f.move = null; } } return;
      }
      if (t.kind === 'ground') { ui.close(); if (!LG.nav.blocked(t.x, t.z, t.y)) ui.run('walk', { x: t.x, z: t.z, y: t.y || 0 }); }
      else { if (t.kind === 'pet') { const q = app.state.pets.find(p => p.id === t.id); if (q) audio.animal(q.type, LG.estate.petSize(q)); } ui.openMenu(t); }
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { app.world.zoom(Math.exp(e.deltaY * 0.001)); e.preventDefault(); }, { passive: false });
    const keys = new Set(), MOVE = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
      if (MOVE[k]) { keys.add(k); e.preventDefault(); }
      else if (e.repeat) return;
      else if (!$('modal').hidden) return;
      else if (k === 'e') ui.run('eat'); else if (k === 'f') ui.run('drink');
      else if (k === ' ' && e.target === document.body) { if (!mp.isGuest()) app.speed = app.speed ? 0 : 1; e.preventDefault(); }
      else if (k === 'enter' && mp.active() && e.target === document.body) { mp.openChat(); e.preventDefault(); }
      else if (k === 'escape') { ui.build.endBuild(); ui.close(); }
    });
    addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
    function drive(dt) {
      const S = app.state, me = S.player, p = S.chars[me]; if (!$('modal').hidden || !keys.size || !app.speed || !mp.canDrive() || !p.alive || S.gameOver || (p.act && p.act.type === 'nap')) return;
      let ix = 0, iz = 0; keys.forEach(k => { ix += MOVE[k][0]; iz += MOVE[k][1]; }); const n = Math.hypot(ix, iz); if (!n) return;
      const th = app.world.view.th, x = (ix * Math.cos(th) + iz * Math.sin(th)) / n, z = (-ix * Math.sin(th) + iz * Math.cos(th)) / n;
      LG.actions.stop(S, me);
      const step = dt * (p.energy < 20 || p.hunger < 15 ? 1.9 : 3.2), nx = p.x + x * step, nz = p.z + z * step;
      if (!LG.nav.blocked(nx, p.z, p.y)) p.x = nx; if (!LG.nav.blocked(p.x, nz, p.y)) p.z = nz;
      p.rot = Math.atan2(x, z); app.world.people[me].manual = 0.1; app.world.view.follow = me; mp.drove(p);
    }

    addEventListener('resize', () => app.world.resize());
    let hidden = document.hidden;
    document.addEventListener('visibilitychange', () => { if (document.hidden) { hidden = true; app.save(); } else if (hidden) { hidden = false; if (!mp.active()) comeBack(); last = performance.now(); } });
    addEventListener('pagehide', () => { if (mp.active()) mp.bye(); else if (!hidden) app.save(); });
    addEventListener('pageshow', e => { if (e.persisted && mp.active()) location.reload(); });
    setInterval(() => { if (!document.hidden || mp.active()) app.save(); }, 5000);

    /* Network heartbeat. A worker timer keeps a hosted room running when the host's tab is in the background. */
    let beatAt = performance.now();
    function beat() {
      const now = performance.now(), dt = Math.min(2, (now - beatAt) / 1000); beatAt = now;
      if (!mp.active()) return;
      if (document.hidden && mp.simulates() && app.speed) LG.sim.advance(app.state, dt * LG.data.MIN_PER_SEC * app.speed);
      mp.tick();
    }
    try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),100)'], { type: 'text/javascript' }))); w.onmessage = beat; w.onerror = () => setInterval(beat, 100); }
    catch (e) { setInterval(beat, 100); }

    const tags = { p1: $('tagp1'), p2: $('tagp2') };
    let last = performance.now(), t = 0, uiT = 0;
    function frame(now) {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; t += dt;
      try {
        if (!document.hidden) {
          if (!mp.active() && !app.state.chosen && !app.state.gameOver && $('modal').hidden) app.askWho();
          if (app.speed && mp.simulates() && (mp.active() || $('modal').hidden)) LG.sim.advance(app.state, dt * LG.data.MIN_PER_SEC * app.speed);
          drive(dt); audio.foley(app.state, dt); gfx.frame(now); LG.homestead.sync(app.state);
          const anims = app.world.update(app.state, t, dt, mp.poses());
          for (const w of LG.members(app.state)) if (!tags[w]) { const el = document.createElement('div'); el.className = 'tag'; el.id = 'tag' + w; el.hidden = true; document.body.appendChild(el); tags[w] = el; }
          for (const w in tags) { if (!app.state.chars[w] || !app.world.people[w] || app.state.chars[w].away) { tags[w].hidden = true; continue; } const r = app.world.people[w].root.position, s = app.world.screen(r.x, r.y + (anims[w] === 'sleep' ? 1.5 : 2.3), r.z), el = tags[w]; el.hidden = !s.ok; el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-100%)`; const a = app.state.chars[w].act, words = mp.bubble(w); el.classList.toggle('talking', !!words); el.textContent = LG.name(app.state, w) + (words ? ': ' + words : '') + (anims[w] === 'yell' || anims[w] === 'stomp' || app.state.chars[w].temper >= 70 && anims[w] !== 'sleep' ? ' 💢' : '') + (anims[w] === 'sleep' ? ' 💤' : anims[w] === 'hug' || anims[w] === 'kiss' ? ' 💕' : anims[w] === 'eat' ? ' 🍽️' : a && a.type === 'nap' ? ' 😵' : ''); }
          uiT -= dt; if (uiT <= 0) { uiT = 0.35; ui.render(); audio.ambient(app.state); app.voice.watch(app.state, ui.say.quiet); }
        }
      } catch (e) { console.error(e); fail('Something went wrong: ' + e.message + ' — reload to continue from your last save.'); return; }
      requestAnimationFrame(frame);
    }
    ui.render(); requestAnimationFrame(frame);
    LG.app = app;
  }
  boot();
})(globalThis.LG = globalThis.LG || {});
