/* Transport configuration and adapters. To plug in another realtime service, add an adapter with the same shape:
     open({ room, id, onUp, onDown, onMessage }) -> { send(object), close() }
   Nothing else in the game knows how messages travel. */
(function (LG) {
  'use strict';
  const BUILT = '__LG_RELAY_URL__'; // build.js fills this from the LG_RELAY_URL environment variable
  const config = {
    /* '' = same site at /api/ws (Vercel function or server/dev.js) */
    relayUrl: BUILT.startsWith('__') ? '' : BUILT
  };
  function relayUrl(loc) {
    if (config.relayUrl === 'none') return ''; // this build cannot reach a server (preview pages)
    if (config.relayUrl) return config.relayUrl;
    if (loc && /^https?:$/.test(loc.protocol)) return (loc.protocol === 'https:' ? 'wss://' : 'ws://') + loc.host + '/api/ws';
    return '';
  }

  /* WebSocket relay with automatic reconnect (Vercel closes sockets when a function reaches its time limit). */
  function webSocket(url, { room, id, onUp, onDown, onMessage, onFull }, WS = globalThis.WebSocket) {
    let ws = null, closed = false, delay = 500, timer = null;
    function connect() {
      if (closed) return;
      try { ws = new WS(url + (url.includes('?') ? '&' : '?') + 'room=' + encodeURIComponent(room) + '&id=' + encodeURIComponent(id)); }
      catch (e) { return retry(); }
      const mine = ws;
      mine.onopen = () => { delay = 500; onUp(); };
      mine.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && typeof m === 'object') onMessage(m); };
      mine.onerror = () => {};
      mine.onclose = e => { if (ws !== mine || closed) return; ws = null; onDown(); if (e && e.code === 4001) return; if (e && e.code === 4002 && onFull) { onFull(); delay = 8000; } retry(); }; // 4002: the relay already holds six connections
    }
    function retry() { if (closed) return; clearTimeout(timer); timer = setTimeout(connect, delay); delay = Math.min(delay * 2, 8000); }
    connect();
    return {
      /* state updates are replaceable: never queue them behind a slow uplink */
      send: m => { if (ws && ws.readyState === 1 && ws.bufferedAmount < (m.t === 'tick' || m.t === 'snap' || m.t === 'move' ? 24576 : 262144)) ws.send(JSON.stringify(m)); },
      close: () => { closed = true; clearTimeout(timer); if (ws) ws.close(); ws = null; }
    };
  }

  /* Two tabs of the same browser: needs no server. Handy for trying multiplayer. */
  function tabs({ room, onUp, onMessage }) {
    const ch = new BroadcastChannel('our-garden-' + room);
    let open = true;
    ch.onmessage = e => { if (open && e.data && typeof e.data === 'object') onMessage(e.data); };
    setTimeout(() => open && onUp(), 0);
    return { send: m => { if (open) ch.postMessage(m); }, close: () => { open = false; ch.close(); } };
  }

  LG.transport = { config, relayUrl, webSocket, tabs };
})(globalThis.LG = globalThis.LG || {});
