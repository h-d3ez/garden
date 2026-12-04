/* Multiplayer protocol. No DOM and no rendering.
   The HOST runs the one true simulation. The GUEST sends requests and draws the snapshots it receives. */
(function (LG) {
  'use strict';
  const D = LG.data, A = LG.actions, E = LG.economy, St = LG.state;
  const PROTOCOL = 1, SNAP_MS = 150, SLOW_MS = 4000, PING_MS = 1500, TIMEOUT_MS = 7000, CHAT_MAX = 140;
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const no = msg => ({ ok: false, msg });
  const cleanText = t => String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, CHAT_MAX);
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const makeCode = (rnd = Math.random) => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(rnd() * CODE_CHARS.length)]).join('');
  const normalCode = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length >= 4 && c.length <= 8 ? c : ''; };
  const makeId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');

  /* Every player request, local or remote, is validated and applied here. */
  function exec(S, who, name, args) {
    const a = args && typeof args === 'object' ? args : {};
    if (name === 'action') {
      const type = a.type;
      if (!own(A.defs, type) || type === 'engaged' || type === 'nap') return no('Unknown action');
      let target, extra;
      const index = n => Number.isInteger(n) && n >= 0 && n < S.plots.length;
      if (type === 'walk') { const t = a.target; if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z) || LG.nav.blocked(t.x, t.z)) return no('Cannot walk there'); target = { x: t.x, z: t.z }; }
      else if (type === 'eat') { if (a.target != null) { if (!own(S.food, a.target)) return no('Unknown food'); target = a.target; } }
      else if (type === 'gift') { if (!own(S.food, a.target)) return no('Unknown gift'); target = a.target; }
      else if (['plant', 'water', 'harvest', 'clear'].includes(type)) { if (!index(a.target)) return no('No such plot'); target = a.target; if (type === 'plant' && a.extra != null) { if (!own(D.crops, a.extra)) return no('Unknown seed'); extra = a.extra; } else if (a.extra === 'all' && (type === 'water' || type === 'harvest')) extra = 'all'; }
      else if (type === 'forage') { if (!Number.isInteger(a.target) || !D.bushes[a.target]) return no('No such bush'); target = a.target; }
      else if (['playPet', 'washPet', 'collect'].includes(type)) { if (!Number.isInteger(a.target)) return no('No such animal'); target = a.target; }
      return A.start(S, who, type, target, extra);
    }
    if (name === 'stop') { const p = S.chars[who]; if (p.act && p.act.type === 'nap') return no('Too exhausted to get up'); A.stop(S, who); return { ok: true, msg: '' }; }
    if (S.gameOver) return no('Not possible right now');
    if (name === 'buy') {
      const table = { seed: D.crops, good: D.goods, pet: D.pets }[own({ seed: 1, good: 1, pet: 1, plot: 1 }, a.kind) ? a.kind : ''];
      if (a.kind !== 'plot' && (!table || !own(table, a.k))) return no('Not for sale');
      return E.buy(S, a.kind, a.k);
    }
    if (name === 'sell') { if ((a.bag !== 'food' && a.bag !== 'supplies') || !own(S[a.bag], a.k)) return no('Nothing to sell'); return E.sell(S, a.bag, a.k); }
    if (name === 'sellExtras') return E.sellExtras(S);
    if (name === 'look') { S.look.scarf = a.scarf === true; return { ok: true, msg: '' }; }
    return no('Unknown request');
  }

  /* Keyboard movement reported by the other player: accept only plausible, unobstructed steps. */
  function applyMove(S, who, m, elapsedMs) {
    const p = S.chars[who];
    if (!p.alive || S.gameOver || (p.act && p.act.type === 'nap')) return false;
    if (![m.x, m.z, m.rot].every(Number.isFinite)) return false;
    const to = { x: m.x, z: m.z }, reach = 0.9 + 5 * Math.min(1, Math.max(0, elapsedMs) / 1000);
    if (LG.dist(p, to) > reach || LG.nav.blocked(to.x, to.z)) return false;
    const stuck = LG.nav.blocked(p.x, p.z) && LG.dist(p, to) < 0.9; // a walk can end grazing a corner; let them step out
    const via = c => LG.nav.clear(p, c) && LG.nav.clear(c, to); // keyboard movement slides along one axis at a time
    if (!stuck && !LG.nav.clear(p, to) && !via({ x: to.x, z: p.z }) && !via({ x: p.x, z: to.z })) return false;
    A.stop(S, who); p.x = to.x; p.z = to.z; p.rot = m.rot;
    return true;
  }

  /* Smooth playback of positions that arrive in bursts: render slightly in the past and blend. */
  function interpolator(delay = 200) {
    let buf = [];
    return {
      push(t, p) {
        const last = buf[buf.length - 1];
        if (last && Math.hypot(p.x - last.x, p.z - last.z) > 4) buf = [];
        buf.push({ t, x: p.x, z: p.z, rot: p.rot }); if (buf.length > 20) buf.shift();
      },
      at(now) {
        if (!buf.length) return null;
        const t = now - delay;
        let i = buf.length - 1; while (i > 0 && buf[i].t > t) i--;
        const a = buf[i], b = buf[i + 1];
        if (!b || t <= a.t) return { x: a.x, z: a.z, rot: a.rot };
        const f = Math.min(1, (t - a.t) / (b.t - a.t || 1)), turn = Math.atan2(Math.sin(b.rot - a.rot), Math.cos(b.rot - a.rot));
        return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, rot: a.rot + turn * f };
      },
      clear() { buf = []; }
    };
  }

  /* Snapshots leave out the long relationship history unless it changed. */
  function pack(S) {
    const o = JSON.parse(St.serialize(S));
    const slow = { memories: o.rel.memories, log: o.rel.log };
    o.rel.memories = []; o.rel.log = []; o.rel.recent = [];
    return { state: o, slow };
  }
  function unpack(msg, keep) {
    const raw = msg.state;
    if (!raw || !raw.rel) throw new Error('bad snapshot');
    const slow = msg.slow || keep || { memories: [], log: [] };
    raw.rel.memories = slow.memories; raw.rel.log = slow.log;
    return { state: St.validate(raw, { live: true }), slow };
  }

  /* hooks: state(), speed(), onPeer(connected), onChat(text), onStatus() */
  function host({ id, hooks, clock = Date.now }) {
    let link = null, guest = null, seq = 0, lastSnap = 0, lastSlow = 0, slowText = '', up = false, relayKind = '';
    const epoch = makeId(), pose = interpolator(160);
    let movedAt = -1e9;
    const send = m => { if (link) link.send({ ...m, from: id }); };
    const guestChar = () => A.other(hooks.state().player);
    function snapshot(now, full) {
      const { state, slow } = pack(hooks.state()), text = JSON.stringify(slow);
      const m = { t: 'snap', to: guest.id, epoch, seq: ++seq, speed: hooks.speed(), you: guestChar(), state };
      if (full || text !== slowText || now - lastSlow > SLOW_MS) { m.slow = slow; slowText = text; lastSlow = now; }
      lastSnap = now; send(m);
    }
    function admit(from, now) {
      const fresh = !guest || guest.id !== from;
      guest = { id: from, seen: now, n: guest && guest.id === from ? guest.n : 0, moveAt: now };
      if (fresh) { pose.clear(); hooks.onPeer(true); }
      snapshot(now, true); hooks.onStatus();
    }
    function drop() { if (!guest) return; guest = null; pose.clear(); hooks.onPeer(false); hooks.onStatus(); }
    return {
      role: 'host',
      attach(t) { link = t; },
      up() { up = true; if (guest) snapshot(clock(), true); hooks.onStatus(); },
      down() { up = false; hooks.onStatus(); },
      receive(m) {
        if (m.t === 'relay') { relayKind = m.bus; return; }
        if (typeof m.from !== 'string' || m.from === id || (m.to && m.to !== id)) return;
        const now = clock();
        if (m.t === 'hello' || m.t === 'ping') {
          if (m.v !== PROTOCOL) return send({ t: 'reject', to: m.from, reason: 'Different game versions. Reload both pages.' });
          if (guest && guest.id !== m.from && now - guest.seen < TIMEOUT_MS) return send({ t: 'reject', to: m.from, reason: 'This room already has two players' });
          if (!guest || guest.id !== m.from || m.t === 'hello') admit(m.from, now); else guest.seen = now;
          return;
        }
        if (!guest || m.from !== guest.id) return;
        guest.seen = now;
        const S = hooks.state();
        if (m.t === 'cmd' && Number.isInteger(m.n) && m.n > guest.n) {
          guest.n = m.n;
          const r = exec(S, guestChar(), m.name, m.args);
          send({ t: 'res', to: guest.id, n: m.n, name: m.name, ok: r.ok, msg: r.msg }); snapshot(now);
        } else if (m.t === 'move') {
          if (applyMove(S, guestChar(), m, now - guest.moveAt)) { guest.moveAt = now; movedAt = now; pose.push(now, S.chars[guestChar()]); }
        } else if (m.t === 'chat') { const text = cleanText(m.text); if (text) hooks.onChat(text); }
        else if (m.t === 'bye') drop();
      },
      tick() {
        const now = clock();
        if (guest && now - guest.seen > TIMEOUT_MS) drop();
        if (guest && now - lastSnap >= SNAP_MS) snapshot(now);
      },
      event(type, text, to) { if (guest && (!to || to === guestChar())) send({ t: 'event', to: guest.id, type, text }); },
      chat(text) { const c = cleanText(text); if (c && guest) send({ t: 'chat', to: guest.id, text: c }); return c; },
      pose: now => now - movedAt < 400 ? { [guestChar()]: pose.at(now) } : {},
      close() { send({ t: 'bye' }); if (link) link.close(); link = null; guest = null; },
      status: () => !up ? 'connecting' : guest ? 'live' : 'waiting',
      relayKind: () => relayKind
    };
  }

  /* hooks: apply(state, speed), onResult(res), onEvent(type, text), onChat(text), onStatus(), selectedSeed() */
  function guest({ id, hooks, clock = Date.now }) {
    let link = null, up = false, hostId = null, epoch = '', seq = 0, slow = null, seen = 0, sent = 0, n = 0, status = 'connecting', reason = '', relayKind = '', predict = null, movedSent = 0, myChar = null, speed = 1;
    const poses = { h: interpolator(), l: interpolator() };
    const send = m => { if (link && up) link.send({ ...m, from: id }); };
    const to = m => send({ ...m, to: hostId });
    const hello = () => { sent = clock(); send({ t: 'hello', v: PROTOCOL }); };
    function set(s, why = '') { if (s !== status || why !== reason) { status = s; reason = why; hooks.onStatus(); } }
    return {
      role: 'guest',
      attach(t) { link = t; },
      up() { up = true; set('waiting'); hello(); },
      down() { up = false; set('connecting'); },
      receive(m) {
        if (m.t === 'relay') { relayKind = m.bus; return; }
        if (typeof m.from !== 'string' || m.from === id || (m.to && m.to !== id)) return;
        const now = clock();
        if (m.t === 'reject' && status !== 'live') return set('rejected', cleanText(m.reason));
        if (m.t === 'snap') {
          if (hostId && m.from !== hostId && status === 'live') return;
          if (m.epoch === epoch && m.seq <= seq) return;
          if (m.epoch !== epoch) { slow = null; poses.h.clear(); poses.l.clear(); predict = null; }
          if (m.you !== 'h' && m.you !== 'l') return;
          if (!m.slow && !slow) return;
          let u; try { u = unpack(m, slow); } catch (e) { return; }
          hostId = m.from; epoch = m.epoch; seq = m.seq; slow = u.slow; seen = now; myChar = m.you; speed = m.speed;
          const S = u.state;
          S.player = myChar; S.chosen = true; S.coop = true;
          const seed = hooks.selectedSeed(); if (seed && D.crops[seed]) S.selectedSeed = seed;
          for (const w of ['h', 'l']) poses[w].push(now, S.chars[w]);
          if (predict && now - predict.at < 600) { const p = S.chars[myChar]; p.x = predict.x; p.z = predict.z; p.rot = predict.rot; p.act = null; }
          set('live'); hooks.apply(S, speed);
          return;
        }
        if (m.from !== hostId) return;
        seen = now;
        if (m.t === 'res') hooks.onResult({ ok: !!m.ok, msg: cleanText(m.msg), name: m.name });
        else if (m.t === 'event' && ['toast', 'say'].includes(m.type)) hooks.onEvent(m.type, String(m.text).slice(0, 300));
        else if (m.t === 'chat') { const text = cleanText(m.text); if (text) hooks.onChat(text); }
        else if (m.t === 'bye') { seen = 0; set('waiting'); }
      },
      tick() {
        const now = clock();
        if (status === 'live' && now - seen > TIMEOUT_MS) set('waiting');
        if (status === 'live') { if (now - sent >= PING_MS) { sent = now; to({ t: 'ping', v: PROTOCOL }); } }
        else if (now - sent >= 2000) hello();
      },
      command(name, args) { if (status !== 'live') return no('Not connected to the host yet'); if (name !== 'look') predict = null; to({ t: 'cmd', n: (n = Math.max(n + 1, clock())), name, args }); return { ok: true, msg: '', pending: true }; },
      move(p) { const now = clock(); predict = { x: p.x, z: p.z, rot: p.rot, at: now }; if (status === 'live' && now - movedSent >= 66) { movedSent = now; to({ t: 'move', x: p.x, z: p.z, rot: p.rot }); } },
      chat(text) { const c = cleanText(text); if (c && status === 'live') { to({ t: 'chat', text: c }); return c; } return ''; },
      pose(now) { const out = {}; for (const w of ['h', 'l']) if (!(w === myChar && predict && now - predict.at < 600)) { const p = poses[w].at(now); if (p) out[w] = p; } return out; },
      close() { to({ t: 'bye' }); if (link) link.close(); link = null; },
      status: () => status, reason: () => reason, relayKind: () => relayKind
    };
  }

  LG.net = { PROTOCOL, TIMEOUT_MS, exec, applyMove, interpolator, pack, unpack, host, guest, makeCode, normalCode, makeId, cleanText };
})(globalThis.LG = globalThis.LG || {});
