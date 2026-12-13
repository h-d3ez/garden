'use strict';
/* Minimal RFC 6455 server for local play with no npm install. Text messages only. Not for production. */
const crypto = require('crypto');
const { EventEmitter } = require('events');
const MAX = 64 * 1024;

function frame(opcode, payload) {
  const n = payload.length;
  const head = n < 126 ? Buffer.from([0x80 | opcode, n]) : n < 65536 ? Buffer.from([0x80 | opcode, 126, n >> 8, n & 255]) : null;
  if (head) return Buffer.concat([head, payload]);
  const h = Buffer.alloc(10); h[0] = 0x80 | opcode; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); return Buffer.concat([h, payload]);
}

function upgrade(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return null; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  const ws = new EventEmitter();
  let buf = Buffer.alloc(0), parts = [], size = 0, open = true;
  const finish = () => { if (!open) return; open = false; ws.readyState = 3; socket.destroy(); ws.emit('close'); };
  ws.readyState = 1;
  ws.send = text => { if (open) socket.write(frame(1, Buffer.from(text))); };
  ws.close = (code = 1000) => { if (!open) return; const b = Buffer.alloc(2); b.writeUInt16BE(code); socket.write(frame(8, b)); setImmediate(finish); };
  socket.on('data', d => {
    buf = Buffer.concat([buf, d]);
    while (open && buf.length >= 2) {
      const fin = buf[0] & 0x80, op = buf[0] & 15, masked = buf[1] & 0x80;
      let len = buf[1] & 127, at = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); at = 10; }
      if (!masked || len > MAX) return finish();
      if (buf.length < at + 4 + len) return;
      const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + len);
      if (op === 8) return ws.close();
      if (op === 9) { socket.write(frame(10, data)); continue; }
      if (op === 10) continue;
      parts.push(data); size += data.length;
      if (size > MAX) return finish();
      if (fin) { const text = Buffer.concat(parts).toString(); parts = []; size = 0; ws.emit('message', text); }
    }
  });
  socket.on('close', finish); socket.on('error', finish);
  return ws;
}
module.exports = { upgrade };
