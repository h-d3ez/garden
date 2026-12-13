/* Browser glue for multiplayer: room menus, mode switching, room saves, chat. Solo storage is never touched from a room. */
(function (LG) {
  'use strict';
  function create(app, ui, store) {
    const St = LG.state, Net = LG.net, T = LG.transport, A = LG.actions;
    const SESSION = 'lg-mp-session', ROOM = c => 'our-garden-room-' + c, UNDO = St.KEY + '-before-copy';
    const sess = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
    const read = k => { try { const t = store.getItem(k); return t ? St.parse(t) : null; } catch (e) { return null; } };
    const id = sess.get('lg-mp-id') || Net.makeId(); sess.set('lg-mp-id', id);
    let room = null; // { code, role, via, net, hadGuest }
    let soloSpeed = 1, lastStatus = '';
    let bubbles = {};

    const saveKey = () => ROOM(room.code) + (room.role === 'host' ? '-host' : '-mirror');
    const savedRoom = code => read(ROOM(code) + '-host') || read(ROOM(code) + '-mirror');
    const url = () => T.relayUrl(location);
    const defaultVia = () => url() ? 'relay' : 'tabs';
    const link = () => { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', room.code); if (room.via === 'tabs') u.searchParams.set('via', 'tabs'); return u.href; };
    function setUrl(code) { try { const u = new URL(location.href); if (code) u.searchParams.set('room', code); else { u.searchParams.delete('room'); u.searchParams.delete('via'); } history.replaceState(null, '', u.href); } catch (e) { /* file or sandbox */ } }

    function connect(code, role, via) {
      if (via === 'relay' && !url()) { ui.toast('No server address here. Open the deployed site, or use two tabs.'); return false; }
      if (via === 'tabs' && typeof BroadcastChannel === 'undefined') { ui.toast('This browser cannot link tabs'); return false; }
      room = { code, role, via, net: null, partner: false, max: app.state && app.state.maxPlayers > 1 ? app.state.maxPlayers : 4 };
      const hooks = {
        state: () => app.state, speed: () => app.speed,
        onStatus: statusChanged,
        onChat: (text, who) => heard(who || A.other(app.state.player), text),
        onPeer: (here, g, token, why) => { // host only
          const S = app.state, couple = g === A.other(S.player);
          if (couple) { S.coop = here; S.chars[g].thought = ''; }
          room.partner = room.net.players().some(p => p.live);
          const nm = LG.name(S, g);
          ui.toast(here ? nm + ' has joined' : why === 'kicked' ? nm + ' was removed' : nm + '’s player left. ' + (couple ? 'The AI looks after ' + LG.obj(S, g) + ' until they come back.' : 'Their seat is kept for a few minutes.'));
          roomChanged();
        },
        apply: (S, speed) => { // guest only
          const before = app.state.gameOver, first = !room.partner;
          const switched = S.player !== app.state.player;
          room.partner = true; app.speed = speed; app.state = S;
          if (!first && switched) { app.world.view.follow = S.player; ui.toast('You are now ' + LG.name(S, S.player)); }
          if (first) { app.world.reset(); app.world.view.follow = S.player; ui.closeModal(); ui.say('You are ' + LG.name(S, S.player) + ' in room ' + room.code); app.save(); }
          if (S.gameOver && (first || !before)) app.over(S.gameOver); else if (!S.gameOver && before) ui.closeModal();
        },
        selectedSeed: () => app.state.coop ? app.state.selectedSeed : null,
        onResult: r => { if (r.msg && (!r.ok || ['buy', 'sell', 'home', 'discard', 'identity', 'kitchen', 'staff'].includes(r.name))) ui.toast(r.msg); },
        onEvent: (type, text) => type === 'say' ? ui.say(text) : ui.toast(text)
      };
      const net = room.net = (role === 'host' ? Net.host : Net.guest)({ id, hooks });
      const opts = { room: code, id, onUp: () => net.up(), onDown: () => net.down(), onMessage: m => net.receive(m), onFull: () => net.full && net.full() };
      net.attach(via === 'tabs' ? T.tabs(opts) : T.webSocket(url(), opts));
      sess.set(SESSION, JSON.stringify({ code, role, via }));
      setUrl(code);
      return true;
    }

    function enterSolo() { if (!room) { app.save(); soloSpeed = app.speed; } else leaveRoom(true); }

    /* host a room with a given garden */
    function hostWith(state, code, via) {
      enterSolo();
      state.chosen = true; state.coop = false; if (state.maxPlayers < 2) state.maxPlayers = 4; state.savedAt = Date.now();
      if (!connect(code, 'host', via)) return restoreSolo();
      room.max = state.maxPlayers; app.speed = 1; app.swap(state); showRoom();
    }
    function createRoom(from, via) {
      if (room) return;
      app.save();
      const solo = app.state;
      if (from === 'copy' && solo.gameOver) return ui.toast('That garden has ended. Choose a new one.');
      const state = from === 'copy' ? St.parse(St.serialize(solo)) : St.create(solo.difficulty);
      state.player = solo.player; state.maxPlayers = Math.max(2, Math.min(St.MAX_PLAYERS, Math.floor(+($('mpmaxin') && $('mpmaxin').value) || 4))); state.seats = {};
      if (from !== 'copy') { state.garden = solo.garden; for (const w of ['p1', 'p2']) St.setIdentity(state, w, solo.chars[w]); }
      hostWith(state, Net.makeCode(), via);
    }
    function join(code, via) {
      code = Net.normalCode(code);
      if (!code) return ui.toast('Enter the room code');
      enterSolo();
      if (!connect(code, 'guest', via)) return restoreSolo();
      showRoom();
    }
    function rehost(code, via) { const s = savedRoom(code); if (!s) return ui.toast('No saved copy of that room here'); hostWith(s, code, via); }

    function leaveRoom(keepSession) {
      if (!room) return;
      if (room.role === 'host' || room.partner) app.save();
      room.net.close(); room = null; bubbles = {}; $('chat').hidden = true;
      if (!keepSession) { sess.set(SESSION, null); setUrl(null); }
    }
    function restoreSolo() {
      const s = St.load(store).state;
      s.savedAt = Date.now(); // the solo garden stays exactly as you left it while you were in a room
      app.speed = soloSpeed || 1; app.swap(s);
    }
    function leave() { if (!room) return; leaveRoom(false); restoreSolo(); ui.toast('Back in your solo garden'); }

    /* everybody in the room: name, colour, whether they are here and which one is you */
    function roster() {
      if (!room) return [];
      const S = app.state, me = S.player;
      if (room.role === 'guest') { const hum = room.net.humans(); return LG.members(S).filter(w => hum.includes(w) && !S.chars[w].away).map(w => ({ char: w, name: LG.name(S, w), color: S.chars[w].appearance.outfitColor, you: w === me, live: true })); }
      const here = new Map(room.net.players().map(p => [p.char, p]));
      return LG.members(S).filter(w => w === me || here.has(w)).map(w => ({ char: w, name: LG.name(S, w), color: S.chars[w].appearance.outfitColor, you: w === me, live: w === me || here.get(w).live, left: here.get(w) && here.get(w).left }));
    }
    function statusText() {
      if (!room) return '';
      const s = room.net.status(), S = app.state, partner = LG.name(S, A.other(S.player));
      if (s === 'connecting') return 'Connecting to the server…';
      if (s === 'rejected') return room.net.reason();
      if (room.role === 'host') { const n = roster().filter(r => r.live).length; return s === 'live' ? n + ' of ' + S.maxPlayers + ' players here' : 'Waiting for players. The AI is playing ' + partner + ' for now.'; }
      return s === 'live' ? 'Connected · ' + roster().length + ' players in the garden' : 'Waiting for the host. Check the code, and that their game is open.';
    }
    function playersHtml() {
      if (!room) return '';
      const rows = roster().map(r => `<li><span class="dot" style="background:${ui.esc(r.color)}"></span> ${ui.esc(r.name)}${r.you ? ' (you)' : ''}${r.live ? '' : ' <small>away, seat kept ' + Math.ceil((r.left || 0) / 60000) + ' min</small>'}${room.role === 'host' && !r.you ? ' ' + b('Remove', 'mpkick', r.char, 'mini danger') : ''}</li>`).join('');
      const hostCtl = room.role === 'host' ? `<p>Players allowed: ${b('−', 'mpmax', '-1', 'mini')} <b>${app.state.maxPlayers}</b> ${b('+', 'mpmax', '1', 'mini')} <small>(1 to ${St.MAX_PLAYERS}; players already inside stay)</small></p>` : '';
      return `<ul class="players">${rows}</ul>${hostCtl}`;
    }
    function roomChanged() { const el = $('mpplayers'); if (el) { el.innerHTML = playersHtml(); } statusChanged(); ui.render(); }
    function statusChanged() {
      if (!room) return;
      const s = room.net.status();
      if (room.role === 'guest' && s !== lastStatus && lastStatus === 'live') ui.toast('Lost the host. Reconnecting…');
      lastStatus = s;
      const el = $('mpstatus'); if (el) el.textContent = statusText();
    }

    const $ = x => document.getElementById(x);
    const b = ui.btn;
    function showRoom() {
      if (!room) return;
      const guestHint = room.role === 'guest' ? 'The host keeps the garden. You also keep a copy of this room on this device.' : 'You host this room: keep your game open while you play together.';
      const memory = room.via === 'relay' && room.net.relayKind() === 'memory' && location.hostname.endsWith('.vercel.app') ? '<p><small>This server has no Redis, so players may not always find each other.</small></p>' : '';
      ui.modal('Room ' + room.code, `<p id="mpstatus">${ui.esc(statusText())}</p><div id="mpplayers">${playersHtml()}</div><label class="field">Invite link<input id="mplink" readonly value="${ui.esc(link())}"></label>${room.via === 'tabs' ? '<p><small>Two-tab mode: the link only works in another tab of this same browser.</small></p>' : ''}<p><small>${guestHint}</small></p>${memory}`,
        b('Copy link', 'mpcopy', '') + b('Back to game', 'closemodal', '', 'on') + (room.role === 'guest' ? b('Copy to my solo save', 'mpkeep', '') : '') + b('Leave room', 'mpleave', '', 'danger'));
    }
    function showLobby(prefill = '', via = defaultVia()) {
      if (room) return showRoom();
      const known = prefill && savedRoom(prefill);
      const tabsNote = via === 'tabs' ? '<p><small>No game server is available from this page, so rooms only link two tabs of this browser.</small></p>' : '';
      ui.modal(prefill ? 'Join room ' + ui.esc(prefill) : 'Play together', `<p>Up to six players share one garden. Your solo garden stays saved separately.</p>
        ${prefill ? '' : `<label class="field">Players allowed in a new room (2 to ${St.MAX_PLAYERS})<input id="mpmaxin" type="number" min="2" max="${St.MAX_PLAYERS}" value="4"></label>`}
        <label class="field">Room code<input id="mpcode" maxlength="12" autocomplete="off" autocapitalize="characters" value="${ui.esc(prefill)}" placeholder="e.g. K7PQ2M"></label>
        <input type="hidden" id="mpvia" value="${via}">${tabsNote}${via === 'relay' ? `<p>${b('Use two tabs instead (no server)', 'mptabs', prefill, 'mini')}</p>` : ''}`,
        b('Join', 'mpjoin', '', prefill ? 'on' : '') + (prefill ? '' : b('Create room with a copy of my garden', 'mpcreate', 'copy', 'on') + b('Create room with a new garden', 'mpcreate', 'new')) +
        (known ? b('Re-open as host', 'mprehost', prefill) : '') + (store.getItem(UNDO) ? b('Undo last garden copy', 'mpundo', '') : '') + b('Stay solo', 'mpsolo', ''));
    }
    const via = () => ($('mpvia') && $('mpvia').value === 'tabs') ? 'tabs' : defaultVia();

    function heard(who, text) { bubbles[who] = { text, until: Date.now() + 6000 }; ui.say(LG.name(app.state, who) + ': ' + text); }
    function openChat() { if (!room) return; $('chat').hidden = false; $('chattext').focus(); }
    $('chat').addEventListener('submit', e => {
      e.preventDefault(); const box = $('chattext');
      if (room && box.value.trim()) { const sent = room.net.chat(box.value); if (sent) { heard(app.state.player, sent); box.value = ''; $('chat').hidden = true; box.blur(); } else ui.toast('Nobody to hear you yet'); }
    });
    $('chattext').addEventListener('keydown', e => { if (e.key === 'Escape') { $('chat').hidden = true; e.target.blur(); } });

    ui.register({
      mp: () => showLobby(), mpsolo: () => { sess.set(SESSION, null); setUrl(null); ui.closeModal(); },
      mpcreate: from => createRoom(from, via()), mpjoin: () => join($('mpcode').value, via()), mprehost: code => rehost(code, via()),
      mptabs: code => showLobby(code, 'tabs'), mpleave: leave,
      mpmax: d => { if (!room || room.role !== 'host') return; const S = app.state, floor = Math.max(1, room.net.players().length + 1); S.maxPlayers = Math.max(floor, Math.min(St.MAX_PLAYERS, S.maxPlayers + (+d || 0))); room.max = S.maxPlayers; S.revision = (S.revision || 0) + 1; roomChanged(); },
      mpkick: ch => { if (room && room.role === 'host' && room.net.kick(ch)) { ui.toast('Removed'); roomChanged(); } },
      mpcopy: () => { const box = $('mplink'); const fallback = () => { box.select(); ui.toast('Press copy on the selected link'); }; try { navigator.clipboard.writeText(box.value).then(() => ui.toast('Link copied'), fallback); } catch (e) { fallback(); } },
      mpkeep: () => ui.modal('Replace your solo garden?', 'Your solo save becomes a copy of this shared garden. You can undo this once from Play together.', b('Replace solo save', 'mpkeepyes', '', 'danger') + b('Cancel', 'mproom', '')),
      mpkeepyes: () => { try { const old = store.getItem(St.KEY); if (old) store.setItem(UNDO, old); const copy = St.parse(St.serialize(app.state)); St.save(copy, store); ui.toast('Copied to your solo save'); } catch (e) { ui.toast('Could not copy'); } showRoom(); },
      mproom: showRoom,
      mpundo: () => { const s = read(UNDO); if (s) { s.savedAt = Date.now(); St.save(s, store); store.removeItem(UNDO); ui.closeModal(); app.swap(s); ui.toast('Solo garden restored'); } },
      chat: openChat
    });

    const GUEST_BLOCKED = ['speed', 'difficulty', 'choose', 'save', 'askload', 'load', 'askreset', 'reset', 'restart', 'import'];

    return {
      active: () => !!room,
      /* a hosted garden that is loaded, reset or imported keeps the room's player setup */
      adopt(S) { if (room && room.role === 'host') { S.chosen = true; S.coop = false; S.maxPlayers = Math.max(2, room.max); } },
      /* after a loaded or new garden replaces the room's world, seat everybody again */
      reseat() { if (room && room.role === 'host') { room.net.reseat(); room.partner = room.net.players().some(p => p.live); roomChanged(); } },
      roster,
      isGuest: () => !!room && room.role === 'guest',
      allowed: cmd => !(room && room.role === 'guest' && GUEST_BLOCKED.includes(cmd)),
      label() { if (!room) return '👥 Play together'; const s = room.net.status(), n = roster().filter(r => r.live).length; return (s === 'live' ? '🟢 ' : s === 'rejected' ? '🔴 ' : '🟡 ') + room.code + (n > 1 ? ' · ' + n : ''); },
      open() { room ? showRoom() : showLobby(); },
      /* room progress goes to its own slot; a guest that never received a snapshot saves nothing */
      save() { if (!room || (room.role === 'guest' && !room.partner)) return false; return St.save(app.state, store, saveKey()); },
      manualKey: () => room ? saveKey() + '-manual' : St.MANUAL,
      command: (name, args) => room && room.role === 'guest' ? room.net.command(name, args) : Net.exec(app.state, app.state.player, name, args),
      canDrive: () => !room || room.role === 'host' || room.net.status() === 'live',
      drove(p) { if (room && room.role === 'guest') room.net.move(p); },
      simulates: () => !room || room.role === 'host',
      event(type, text, to) { if (room && room.role === 'host') room.net.event(type, text, to); },
      tick() { if (room) { room.net.tick(); statusChanged(); } },
      poses: () => room ? room.net.pose(Date.now()) : {},
      lag: () => room && room.role === 'guest' ? room.net.lag() : 0,
      bubble: w => bubbles[w] && bubbles[w].until > Date.now() ? bubbles[w].text : '',
      openChat, leave,
      bye() { if (room) { if (room.role === 'host' || room.partner) app.save(); room.net.close(); } },
      pendingResume() { try { const s = JSON.parse(sess.get(SESSION)); return s && Net.normalCode(s.code) && (s.role === 'guest' || savedRoom(s.code)) ? s : null; } catch (e) { return null; } },
      /* called once at start-up */
      boot() {
        const s = this.pendingResume(), q = new URLSearchParams(location.search), code = Net.normalCode(q.get('room'));
        if (s && (!code || code === s.code)) {
          soloSpeed = 1; const via = s.via === 'tabs' ? 'tabs' : 'relay';
          if (s.role === 'host') { const state = savedRoom(s.code); state.coop = false; if (connect(s.code, 'host', via)) { room.max = Math.max(2, state.maxPlayers); app.swap(state); } }
          else if (connect(s.code, 'guest', via)) showRoom();
          return true;
        }
        if (code) showLobby(code, q.get('via') === 'tabs' ? 'tabs' : defaultVia());
        return false;
      }
    };
  }
  LG.multiplayer = { create };
})(globalThis.LG = globalThis.LG || {});
