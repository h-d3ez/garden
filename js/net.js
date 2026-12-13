/* Multiplayer protocol. No DOM and no rendering.
   The HOST runs the one true simulation. The GUEST sends requests and draws the snapshots it receives. */
(function (LG) {
  'use strict';
  const D = LG.data, A = LG.actions, E = LG.economy, St = LG.state;
  const PROTOCOL = 5, TICK_MS = 100, FULL_MS = 1000, SLOW_MS = 4000, PING_MS = 600, BEHIND = 45, LEAD_MAX = 700, TIMEOUT_MS = 7000, CHAT_MAX = 140;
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
      if (!own(A.defs, type) || type === 'engaged' || type === 'nap' || type === 'labor') return no('Unknown action');
      let target, extra;
      const index = n => Number.isInteger(n) && !!LG.plotAt(S, n);
      const int = n => Number.isInteger(n) && n >= 0;
      if (type === 'walk') { const t = a.target; if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z) || t.y !== undefined && !Number.isFinite(t.y) || LG.nav.blocked(t.x, t.z, t.y)) return no('Cannot walk there'); target = { x: t.x, z: t.z, y: LG.nav.level(t.y) * D.grid.storey }; }
      else if (type === 'eat') { if (a.target != null) { if (!own(S.food, a.target)) return no('Unknown food'); target = a.target; } }
      else if (type === 'gift') { if (!own(S.food, a.target)) return no('Unknown gift'); target = a.target; }
      else if (['gather', 'waterTree', 'pickTree', 'felltree'].includes(type)) { if (!int(a.target)) return no('Nothing there'); target = a.target; }
      else if (type === 'plantTree') { if (!int(a.target) || !own(D.fruits, a.extra)) return no('No sapling'); target = a.target; extra = a.extra; }
      else if (['feedKid', 'washKid', 'playKid', 'teachKid', 'tuckKid', 'wakeKid', 'storyKid', 'yardKid', 'picnic', 'bunk', 'lounge', 'study', 'soak', 'carryKid', 'putDownKid'].includes(type)) { if (!int(a.target)) return no('Nothing there'); target = a.target; }
      else if (type === 'bridge') { if (!int(a.target) || !D.bridges[a.target]) return no('No bridge site there'); target = a.target; }
      else if (type === 'amend') { if (!index(a.target) || !(a.extra === 'compost' || own(D.soils, a.extra))) return no('Unknown soil'); target = a.target; extra = a.extra; }
      else if (['plant', 'water', 'harvest', 'clear', 'fertilize', 'treat'].includes(type)) { if (!index(a.target)) return no('No such plot'); target = a.target; if (type === 'plant' && a.extra != null) { if (!own(D.crops, a.extra)) return no('Unknown seed'); extra = a.extra; } else if (a.extra === 'all' && (type === 'water' || type === 'harvest')) extra = 'all'; }
      else if (type === 'fishAt') { if (a.target !== 'lake' && a.target !== 'stream') return no('Fish where?'); target = a.target; }
      else if (type === 'tend') { if (!int(a.target)) return no('Nothing there'); target = a.target; }
      else if (['cookAt', 'campCook'].includes(type)) { if (!own(D.dishes, a.target)) return no('Unknown recipe'); target = a.target; }
      else if (type === 'forage') { if (!Number.isInteger(a.target) || !D.bushes[a.target]) return no('No such bush'); target = a.target; }
      else if (['playPet', 'washPet', 'collect', 'treatPet'].includes(type)) { if (!Number.isInteger(a.target)) return no('No such animal'); target = a.target; }
      else if (type === 'family') extra = a.extra === 'p1' || a.extra === 'p2' ? a.extra : undefined;
      else if (type === 'slaughter') { if (!Number.isInteger(a.target)) return no('No such animal'); target = a.target; extra = a.extra === 'confirm' ? 'confirm' : undefined; }
      return A.start(S, who, type, target, extra);
    }
    if (name === 'stop') { const p = S.chars[who]; if (p.act && (p.act.type === 'nap' || p.act.type === 'labor')) return no(p.act.type === 'labor' ? 'The baby is on the way' : 'Too exhausted to get up'); A.stop(S, who); return { ok: true, msg: '' }; }
    if (S.gameOver) return no('Not possible right now');
    if (name === 'kitchen') return LG.kitchen.command(S, who, a);
    if (name === 'staff') return LG.staff.command(S, who, a);
    if (name === 'home') return LG.homestead.command(S, who, a);
    if (name === 'buy') {
      const table = { seed: D.crops, good: D.goods, pet: D.pets }[own({ seed: 1, good: 1, pet: 1, plot: 1 }, a.kind) ? a.kind : ''];
      if (a.kind !== 'plot' && (!table || !own(table, a.k))) return no('Not for sale');
      return E.buy(S, a.kind, a.k);
    }
    if (name === 'sell') { if (!['food', 'supplies', 'materials', 'furniture', 'wardrobe', 'general'].includes(a.bag) || !own(S[a.bag], a.k)) return no('Nothing to sell'); return E.sell(S, a.bag, a.k); }
    if (name === 'sellExtras') return E.sellExtras(S);
    if (name === 'discard') { if (!['seeds', 'supplies', 'materials', 'general'].includes(a.bag) || !own(S[a.bag], a.k) || !E.take(S, a.bag, a.k)) return no('Nothing to discard'); return { ok: true, msg: 'Thrown away' }; }
    /* a second player may only change who they are themselves; the host (and solo play) may change either */
    if (name === 'identity') { if (!S.chars[a.who] || who !== S.player && a.who !== who) return no('You can only change your own character'); return LG.state.setIdentity(S, a.who, a.data); }
    if (name === 'garden') { if (who !== S.player) return no('Only the host can rename the garden'); return LG.state.setGarden(S, a.name); }
    return no('Unknown request');
  }

  /* Keyboard movement reported by the other player: accept only plausible, unobstructed steps. */
  function applyMove(S, who, m, elapsedMs) {
    const p = S.chars[who];
    if (!p.alive || S.gameOver || (p.act && p.act.type === 'nap')) return false;
    if (![m.x, m.z, m.rot].every(Number.isFinite)) return false;
    const to = { x: m.x, z: m.z, y: p.y || 0 }, reach = 0.9 + 5 * Math.min(1, Math.max(0, elapsedMs) / 1000);
    if (LG.dist(p, to) > reach || LG.nav.blocked(to.x, to.z, to.y)) return false;
    const stuck = LG.nav.blocked(p.x, p.z, p.y) && LG.dist(p, to) < 0.9; // a walk can end grazing a corner; let them step out
    const via = c => LG.nav.clear(p, c, to.y) && LG.nav.clear(c, to, to.y); // keyboard movement slides along one axis at a time
    if (!stuck && !LG.nav.clear(p, to, to.y) && !via({ x: to.x, z: p.z }) && !via({ x: p.x, z: to.z })) return false;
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
        if (t <= a.t) return { x: a.x, z: a.z, rot: a.rot };
        if (!b) { /* a late packet: carry on briefly in the same direction instead of freezing */
          const o = buf[i - 1], span = o ? a.t - o.t : 0;
          if (!span || span > 400) return { x: a.x, z: a.z, rot: a.rot };
          const e = Math.min(110, t - a.t) / span;
          return { x: a.x + (a.x - o.x) * e, z: a.z + (a.z - o.z) * e, rot: a.rot };
        }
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
    o.kids.forEach(k => { k.path = (k.path || []).slice(0, 8); });
    return { state: o, slow };
  }
  function unpack(msg, keep) {
    const raw = msg.state;
    if (!raw || !raw.rel) throw new Error('bad snapshot');
    const slow = msg.slow || keep || { memories: [], log: [] };
    raw.rel.memories = slow.memories; raw.rel.log = slow.log;
    return { state: St.validate(raw, { live: true }), slow };
  }

  /* Between full snapshots only the things that move are sent: a few hundred bytes instead of several thousand. */
  const r2 = v => Math.round(v * 100) / 100;
  const slimAct = a => a && { type: a.type, stage: a.stage, run: a.run, t: r2(a.t), path: a.path.slice(0, 10).map(q => q.y === undefined ? { x: r2(q.x), z: r2(q.z) } : { x: r2(q.x), z: r2(q.z), y: r2(q.y) }), target: a.target, extra: a.extra, social: a.social, face: a.face };
  function light(S) {
    const who = c => [r2(c.x), r2(c.z), r2(c.rot), slimAct(c.act), r2(c.y || 0), c.away ? 1 : 0], c = {};
    for (const w of LG.members(S)) c[w] = who(S.chars[w]);
    return { time: r2(S.time), c, p: S.pets.map(p => [p.id, r2(p.x), r2(p.z), r2(p.rot), p.mode, r2(p.tx), r2(p.tz)]),
      k: (S.kids || []).map(k => [k.id, r2(k.x), r2(k.z), r2(k.rot), k.mode, r2(k.tx), r2(k.tz)]) };
  }
  function applyLight(S, d) {
    if (!d || !d.c || typeof d.c !== 'object' || !Number.isFinite(d.time)) return false;
    S.time = d.time;
    for (const w of Object.keys(d.c)) {
      const v = d.c[w], p = S.chars[w]; if (!p) continue; // somebody who joined a moment ago arrives with the next full snapshot
      if (!Array.isArray(v) || !v.slice(0, 3).every(Number.isFinite)) return false;
      p.x = v[0]; p.z = v[1]; p.rot = v[2]; p.act = St.liveAct(v[3]); p.y = Number.isFinite(v[4]) ? v[4] : 0; p.away = v[5] === 1;
    }
    for (const [list, rows] of [[S.pets, d.p], [S.kids || [], d.k]]) (Array.isArray(rows) ? rows : []).forEach(v => {
      const o = list.find(q => q.id === v[0]); if (o && [v[1], v[2], v[3], v[5], v[6]].every(Number.isFinite)) Object.assign(o, { x: v[1], z: v[2], rot: v[3], mode: String(v[4]), tx: v[5], tz: v[6] });
    });
    return true;
  }
  /* Anything here changing means everybody should get a full snapshot at once. */
  const signature = (S, speed) => [speed, S.player, S.coins, S.weather.type, S.rel.argument, S.gameOver, S.pets.length, S.revision || 0, S.maxPlayers,
    ...LG.members(S).map(w => { const c = S.chars[w], a = c.act; return w + c.alive + c.away + (a ? a.type + a.stage + a.target : ''); })].join('|');

  /* Where is a walking character *now*, given where it was `ms` ago? Follows the same path rules as the host. */
  function ahead(p, act, ms, speed) {
    const q = { x: p.x, z: p.z, y: p.y || 0, rot: p.rot, energy: p.energy, hunger: p.hunger, health: p.health, depressed: p.depressed };
    A.move(q, { run: act.run, walked: 0, path: act.path.slice() }, Math.max(0, ms) / 1000 * D.MIN_PER_SEC * speed);
    return { x: q.x, z: q.z, y: q.y, rot: q.rot };
  }

  const GRACE_MS = 180000, CHUNK = 16000;

  /* The host runs the world for any number of guests (the host's own seat counts: S.maxPlayers is the total of humans).
     One snapshot is broadcast to everybody, saying which seat belongs to which guest, instead of one per guest.
     hooks: state(), speed(), onPeer(here, char, token), onChat(text, char), onStatus() */
  function host({ id, hooks, clock = Date.now }) {
    let link = null, seq = 0, lastSnap = 0, lastTick = 0, sig = '', lastSlow = 0, slowText = '', up = false, relayKind = '';
    const epoch = makeId(), guests = new Map(), gone = new Map();
    const send = m => { if (link) link.send({ ...m, from: id }); };
    const seatMap = () => Object.fromEntries([...guests.values()].map(g => [g.id, g.char]));
    const nMap = () => Object.fromEntries([...guests.values()].map(g => [g.id, g.n]));
    const byChar = c => [...guests.values()].find(g => g.char === c);
    function snapshot(now, full) {
      const S = hooks.state(), { state, slow } = pack(S), slowJson = JSON.stringify(slow);
      delete state.seats; // reconnection tokens stay on the host
      const m = { t: 'snap', epoch, seq: ++seq, seats: seatMap(), ns: nMap(), speed: hooks.speed(), state };
      if (full || slowJson !== slowText || now - lastSlow > SLOW_MS) { m.slow = slow; slowText = slowJson; lastSlow = now; }
      lastSnap = lastTick = now; sig = signature(S, hooks.speed());
      /* the relay refuses messages over 64 KB, and a big garden is bigger than that: send it in pieces that are rebuilt on arrival */
      const text = JSON.stringify(m);
      if (text.length <= CHUNK) return send(m);
      const n = Math.ceil(text.length / CHUNK);
      for (let i = 0; i < n; i++) send({ t: 'snapc', epoch, seq: m.seq, i, n, d: text.slice(i * CHUNK, (i + 1) * CHUNK) });
    }
    /* which seat does a newcomer get: the one they held before, else the partner's, else a new housemate's */
    function seatFor(token) {
      const S = hooks.state(), had = S.seats[token];
      if (had && S.chars[had]) return { char: had, back: true };
      if (Object.keys(S.seats).length + 1 >= S.maxPlayers) return null;
      const taken = new Set(Object.values(S.seats)), partner = A.other(S.player);
      const char = !taken.has(partner) ? partner : St.addMember(S);
      return char ? { char, back: false } : null;
    }
    function admit(from, now) {
      const S = hooks.state(), seat = seatFor(from);
      if (!seat) return send({ t: 'reject', to: from, reason: 'This room is full (' + S.maxPlayers + ' ' + (S.maxPlayers === 1 ? 'player' : 'players') + ' at most)' });
      const g = { id: from, char: seat.char, seen: now, n: 0, moveAt: now, ack: seq, pose: interpolator(160), movedAt: -1e9 };
      guests.set(from, g); gone.delete(from); S.seats[from] = seat.char;
      A.stop(S, seat.char); S.chars[seat.char].away = false; S.chars[seat.char].thought = '';
      hooks.onPeer(true, seat.char, from); snapshot(now, true); hooks.onStatus();
    }
    function drop(g, now, why) {
      if (!guests.delete(g.id)) return;
      const S = hooks.state(); gone.set(g.id, now); A.stop(S, g.char);
      if (g.char !== A.other(S.player)) S.chars[g.char].away = true; // a housemate is put away and the seat is kept for them
      hooks.onPeer(false, g.char, g.id, why); snapshot(now, true); hooks.onStatus();
    }
    function release(token, now) { // the seat's reservation ends: the character leaves the world
      const S = hooks.state(), c = S.seats[token]; gone.delete(token); delete S.seats[token];
      if (c && c !== 'p1' && c !== 'p2') St.removeMember(S, c);
      if (guests.size) snapshot(now, true);
    }
    return {
      role: 'host',
      attach(t) { link = t; },
      up() { up = true; if (guests.size) snapshot(clock(), true); hooks.onStatus(); },
      down() { up = false; hooks.onStatus(); },
      receive(m) {
        if (m.t === 'relay') { relayKind = m.bus; return; }
        if (typeof m.from !== 'string' || m.from === id || (m.to && m.to !== id)) return;
        const now = clock();
        if (m.t === 'hello' || m.t === 'ping') {
          if (m.v !== PROTOCOL) return send({ t: 'reject', to: m.from, reason: 'Different game versions. Reload both pages.' });
          const g = guests.get(m.from);
          if (!g) { if (/^[a-z0-9]{4,12}$/.test(m.from)) admit(m.from, now); else send({ t: 'reject', to: m.from, reason: 'Bad player id' }); }
          else if (m.t === 'hello') { g.seen = now; snapshot(now, true); }
          else { g.seen = now; if (Number.isInteger(m.ack)) g.ack = m.ack; send({ t: 'pong', to: g.id, ts: m.ts }); }
          return;
        }
        const g = guests.get(m.from); if (!g) return;
        g.seen = now;
        const S = hooks.state();
        if (m.t === 'cmd' && Number.isInteger(m.n) && m.n > g.n) {
          g.n = m.n;
          const r = exec(S, g.char, m.name, m.args);
          send({ t: 'res', to: g.id, n: m.n, name: m.name, ok: r.ok, msg: r.msg }); snapshot(now);
        } else if (m.t === 'move') {
          if (applyMove(S, g.char, m, now - g.moveAt)) { g.moveAt = now; g.movedAt = now; g.pose.push(now, S.chars[g.char]); }
        } else if (m.t === 'chat') { const text = cleanText(m.text); if (text) { hooks.onChat(text, g.char); send({ t: 'chat', text, who: g.char }); } }
        else if (m.t === 'bye') drop(g, now, 'left');
      },
      tick() {
        const now = clock(), S = hooks.state();
        for (const g of [...guests.values()]) if (now - g.seen > TIMEOUT_MS) drop(g, now, 'timeout');
        for (const t of Object.keys(S.seats)) if (!guests.has(t) && !gone.has(t)) gone.set(t, now); // seats left over from a saved room
        for (const [t, since] of [...gone]) if (now - since > GRACE_MS) release(t, now);
        if (!guests.size) return;
        /* if half the guests are on slow links everybody gets fewer messages, so a backlog can never build into seconds of delay */
        const list = [...guests.values()], slow = list.filter(g => seq - g.ack > BEHIND).length, behind = slow * 2 >= list.length;
        if (now - lastSnap >= (behind ? FULL_MS * 2 : FULL_MS) || !behind && now - lastSnap >= TICK_MS && signature(S, hooks.speed()) !== sig) snapshot(now);
        else if (!behind && now - lastTick >= TICK_MS) { lastTick = now; send({ t: 'tick', epoch, seq: ++seq, ns: nMap(), d: light(S) }); }
      },
      event(type, text, to) { if (!guests.size) return; if (!to) return send({ t: 'event', type, text }); const g = byChar(to); if (g) send({ t: 'event', to: g.id, type, text }); },
      chat(text) { const c = cleanText(text); if (c && guests.size) send({ t: 'chat', text: c, who: hooks.state().player }); return c; },
      pose: now => { const o = {}; for (const g of guests.values()) if (now - g.movedAt < 400) { const q = g.pose.at(now); if (q) o[g.char] = q; } return o; },
      /* who is here: connected players and seats held for players who dropped out */
      players() {
        const S = hooks.state(), now = clock();
        return [...guests.values()].map(g => ({ id: g.id, char: g.char, live: true })).concat([...gone].filter(([t]) => S.seats[t]).map(([t, since]) => ({ id: t, char: S.seats[t], live: false, left: Math.max(0, GRACE_MS - (now - since)) })));
      },
      /* the world was replaced (loaded, reset): everybody connected is seated again in the new world */
      reseat() {
        const now = clock(), S = hooks.state(); gone.clear();
        for (const g of [...guests.values()]) {
          const seat = seatFor(g.id);
          if (!seat) { send({ t: 'reject', to: g.id, reason: 'There is no room for you in this garden' }); guests.delete(g.id); continue; }
          g.char = seat.char; S.seats[g.id] = seat.char; S.chars[seat.char].away = false; hooks.onPeer(true, seat.char, g.id);
        }
        if (guests.size) snapshot(now, true); hooks.onStatus();
      },
      kick(char) {
        const now = clock(), S = hooks.state(), token = Object.keys(S.seats).find(t => S.seats[t] === char); if (!token) return false;
        const g = guests.get(token); if (g) { send({ t: 'reject', to: token, reason: 'The host removed you from the room' }); drop(g, now, 'kicked'); }
        release(token, now); return true;
      },
      close() { send({ t: 'bye' }); if (link) link.close(); link = null; guests.clear(); },
      status: () => !up ? 'connecting' : guests.size ? 'live' : 'waiting',
      relayKind: () => relayKind
    };
  }

  /* hooks: apply(state, speed), onResult(res), onEvent(type, text), onChat(text, char), onStatus(), selectedSeed() */
  function guest({ id, hooks, clock = Date.now }) {
    let link = null, up = false, hostId = null, epoch = '', seq = 0, slow = null, seen = 0, sent = 0, n = 0, status = 'connecting', reason = '', relayKind = '', predict = null, movedSent = 0, myChar = null, latest = null, speed = 1, got = 0, lead = 60, start = null, humans = [], parts = null;
    const poses = new Map(), pose = w => { if (!poses.has(w)) poses.set(w, interpolator()); return poses.get(w); };
    const send = m => { if (link && up) link.send({ ...m, from: id }); };
    const to = m => send({ ...m, to: hostId });
    const hello = () => { sent = clock(); send({ t: 'hello', v: PROTOCOL }); };
    /* start walking the moment the button is pressed, without waiting for the host's answer */
    function optimistic(name, args, num) {
      const S = latest; if (name !== 'action' || !S || !myChar) return;
      const def = A.defs[args.type], p = S.chars[myChar]; if (!def || !def.spot || def.social || !p.alive) return;
      try {
        if (def.check && def.check(S, myChar, args.target, args.extra)) return;
        const spot = def.spot(S, myChar, args.target), path = spot && LG.nav.path(p, spot);
        if (path) start = { n: num, at: clock(), from: { ...p }, act: { run: args.type === 'storm', path } };
      } catch (e) { /* the host will answer */ }
    }
    function set(s, why = '') { if (s !== status || why !== reason) { status = s; reason = why; hooks.onStatus(); } }
    const pushPoses = (S, now) => { for (const w of LG.members(S)) pose(w).push(now, S.chars[w]); };
    return {
      role: 'guest',
      attach(t) { link = t; },
      up() { up = true; set('waiting'); hello(); },
      full() { if (status !== 'live') set('rejected', 'This room is full (the server holds six players at most). Trying again every few seconds.'); },
      down() { up = false; set('connecting'); },
      receive(m) {
        if (m.t === 'relay') { relayKind = m.bus; return; }
        if (typeof m.from !== 'string' || m.from === id || (m.to && m.to !== id)) return;
        if (m.t === 'snapc') { // one snapshot arriving in several pieces
          if (!Number.isInteger(m.i) || !Number.isInteger(m.n) || m.n < 2 || m.n > 64 || m.i < 0 || m.i >= m.n || typeof m.d !== 'string' || typeof m.epoch !== 'string' || !Number.isInteger(m.seq)) return;
          const key = m.from + m.epoch + ':' + m.seq;
          if (!parts || parts.key !== key) parts = { key, n: m.n, got: new Array(m.n).fill(null), have: 0 };
          if (parts.got[m.i] === null) { parts.got[m.i] = m.d; parts.have++; }
          if (parts.have < parts.n) return;
          let whole; try { whole = JSON.parse(parts.got.join('')); } catch (e) { parts = null; return; }
          parts = null; if (!whole || typeof whole !== 'object') return;
          return this.receive({ ...whole, from: m.from });
        }
        const now = clock();
        if (m.t === 'reject' && m.to === id) { if (status !== 'live') return set('rejected', cleanText(m.reason)); set('rejected', cleanText(m.reason)); myChar = null; return; }
        if (m.t === 'snap') {
          if (hostId && m.from !== hostId && status === 'live') return;
          const mine = m.seats && typeof m.seats === 'object' ? m.seats[id] : null;
          if (typeof mine !== 'string' || !/^p[1-6]$/.test(mine)) { if (status === 'live' && m.from === hostId) { set('waiting'); } return; } // not seated (yet)
          if (m.epoch === epoch && m.seq <= seq) return;
          if (m.epoch !== epoch) { slow = null; poses.clear(); predict = null; }
          if (!m.slow && !slow) return;
          let u; try { u = unpack(m, slow); } catch (e) { return; }
          if (!u.state.chars[mine]) return;
          hostId = m.from; epoch = m.epoch; seq = m.seq; slow = u.slow; seen = got = now; myChar = mine; speed = m.speed; humans = [u.state.player, ...Object.values(m.seats)];
          const mn = m.ns && m.ns[id]; if (start && Number.isFinite(mn) && mn >= start.n) start = null;
          const S = u.state;
          S.player = myChar; S.chosen = true; S.coop = true;
          const seed = hooks.selectedSeed(); if (seed && D.crops[seed]) S.selectedSeed = seed;
          pushPoses(S, now);
          if (predict && now - predict.at < 600) { const p = S.chars[myChar]; p.x = predict.x; p.z = predict.z; p.rot = predict.rot; p.act = null; }
          latest = S; set('live'); hooks.apply(S, speed);
          return;
        }
        if (m.from !== hostId) return;
        seen = now;
        if (m.t === 'tick') {
          if (status !== 'live' || m.epoch !== epoch || m.seq <= seq) return;
          const S = latest; if (!S || !applyLight(S, m.d)) return;
          seq = m.seq; got = now;
          const mn = m.ns && m.ns[id]; if (start && Number.isFinite(mn) && mn >= start.n) start = null;
          pushPoses(S, now);
          if (predict && now - predict.at < 600) { const p = S.chars[myChar]; p.x = predict.x; p.z = predict.z; p.rot = predict.rot; p.act = null; }
        }
        else if (m.t === 'pong') { if (Number.isFinite(m.ts)) { const half = Math.max(0, Math.min(400, (now - m.ts) / 2)); lead = lead * 0.6 + half * 0.4; } }
        else if (m.t === 'res') { if (m.to !== id) return; if (!m.ok && start && m.n === start.n) start = null; hooks.onResult({ ok: !!m.ok, msg: cleanText(m.msg), name: m.name }); }
        else if (m.t === 'event' && ['toast', 'say'].includes(m.type)) hooks.onEvent(m.type, String(m.text).slice(0, 300));
        else if (m.t === 'chat') { const text = cleanText(m.text); if (text && m.who !== myChar) hooks.onChat(text, typeof m.who === 'string' ? m.who : null); }
        else if (m.t === 'bye') { seen = 0; set('waiting'); }
      },
      tick() {
        const now = clock();
        if (status === 'live' && now - seen > TIMEOUT_MS) set('waiting');
        if (status === 'live') { if (now - sent >= PING_MS) { sent = now; to({ t: 'ping', v: PROTOCOL, ts: now, ack: seq }); } }
        else if (status !== 'rejected' && now - sent >= 2000 || status === 'rejected' && now - sent >= 8000) hello();
      },
      command(name, args) { if (status !== 'live') return no('Not connected to the host yet'); if (name !== 'identity') predict = null; n = Math.max(n + 1, clock()); optimistic(name, args || {}, n); to({ t: 'cmd', n, name, args }); return { ok: true, msg: '', pending: true }; },
      move(p) { const now = clock(); start = null; predict = { x: p.x, z: p.z, rot: p.rot, at: now }; if (status === 'live' && now - movedSent >= 66) { movedSent = now; to({ t: 'move', x: p.x, z: p.z, rot: p.rot }); } },
      chat(text) { const c = cleanText(text); if (c && status === 'live') { to({ t: 'chat', text: c }); return c; } return ''; },
      pose(now) {
        const out = {}, S = latest; if (!S) return out;
        for (const w of LG.members(S)) {
          if (S.chars[w].away) continue;
          if (w === myChar && predict && now - predict.at < 600) continue;
          if (w === myChar && start && now - start.at < 1500) { out[w] = ahead(start.from, start.act, now - start.at, speed); continue; }
          const p = S.chars[w], a = p && p.act;
          if (status === 'live' && a && a.stage === 'walk' && a.path.length) out[w] = ahead(p, a, Math.min(LEAD_MAX, now - got + lead), speed);
          else { const q = pose(w).at(now + 80); if (q) out[w] = q; }
        }
        return out;
      },
      lag: () => Math.round(lead * 2),
      close() { to({ t: 'bye' }); if (link) link.close(); link = null; },
      status: () => status, reason: () => reason, relayKind: () => relayKind, char: () => myChar, humans: () => humans.slice()
    };
  }

  LG.net = { PROTOCOL, TIMEOUT_MS, light, applyLight, ahead, exec, applyMove, interpolator, pack, unpack, host, guest, makeCode, normalCode, makeId, cleanText };
})(globalThis.LG = globalThis.LG || {});
