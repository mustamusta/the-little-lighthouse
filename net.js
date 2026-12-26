// Two phones, any network, no server of our own: every message goes through free public relays (MQTT over a secure web socket).
// All relays are used at once and the first copy wins, so one of them being down does not matter.
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const text = new TextEncoder(), untext = new TextDecoder();

const str = s => { const b = text.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(head, body) {
  const size = []; let n = body.length;
  do { size.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n);
  return new Uint8Array([head, ...size, ...body]);
}

// One relay. Keeps itself connected until closed.
function relay(url, topicIn, onText, onChange) {
  let ws = null, open = false, over = false, wait = 1000, beat, again, drop, heard = 0, buf = new Uint8Array(0);
  const connect = () => {
    clearTimeout(again); if (over) return;
    try { ws = new WebSocket(url, 'mqtt'); } catch { ws = null; again = setTimeout(connect, wait); return; }
    ws.binaryType = 'arraybuffer'; buf = new Uint8Array(0);
    const me = ws, giveUp = setTimeout(() => lost(), 9000);
    // a dead line can take minutes to say so by itself, so this does not wait for the browser's own close event
    const lost = drop = () => {
      clearTimeout(giveUp); if (me !== ws) return;
      ws = null; open = false; clearInterval(beat); me.close(); onChange();
      again = setTimeout(connect, wait); wait = Math.min(wait * 1.7, 12000);
    };
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str('hd' + Math.random().toString(36).slice(2, 14))]));
    ws.onmessage = e => {
      if (me !== ws) return; heard = Date.now();
      const more = new Uint8Array(e.data), all = new Uint8Array(buf.length + more.length); all.set(buf); all.set(more, buf.length); buf = all;
      for (;;) {
        let size = 0, k = 1, shift = 0, b;
        do { if (k >= buf.length) return; b = buf[k++]; size |= (b & 127) << shift; shift += 7; } while (b & 128 && shift < 28);
        if (size > 20000) return lost();
        if (buf.length < k + size) return;
        const kind = buf[0] >> 4, body = buf.slice(k, k + size); buf = buf.slice(k + size);
        if (kind === 2) {
          if (body[1] !== 0) return lost();
          clearTimeout(giveUp); open = true; wait = 1000;
          ws.send(packet(0x82, [0, 1, ...str(topicIn), 0])); 
          beat = setInterval(() => { if (Date.now() - heard > 50000) lost(); else ws.send(new Uint8Array([0xc0, 0])); }, 20000);
        } else if (kind === 9) onChange();
        else if (kind === 3) onText(untext.decode(body.slice(2 + (body[0] << 8 | body[1]))));
      }
    };
    ws.onclose = lost;
  };
  connect();
  return {
    get open() { return open; },
    send(topic, s) { if (open && ws.readyState === 1) ws.send(packet(0x30, [...str(topic), ...text.encode(s)])); },
    // the phone was asleep or changed networks: ask for a sign of life now, and start afresh without one
    wake() {
      if (!open) { wait = 1000; if (!ws && !over) connect(); return; }
      const me = ws, t = Date.now(); if (me.readyState === 1) me.send(new Uint8Array([0xc0, 0]));
      setTimeout(() => { if (me === ws && !over && heard < t) { wait = 200; drop(); } }, 3000);
    },
    close() { over = true; clearInterval(beat); clearTimeout(again); ws?.close(); },
  };
}

// The line between the two seats of a room. Messages are always the whole state, so losing some is harmless.
// game: a short name of your own, so that two games never share a room.
export function openRoom(game, code, seat, onMessage, onChange = () => {}) {
  const base = `${game}/v1/${code}/`, last = new Map();
  let count = 0;
  const heard = raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !Number.isFinite(m.at) || m.at <= (last.get(m.id) ?? 0)) return;
    if (last.size > 20 && !last.has(m.id)) return;
    last.set(m.id, m.at); onMessage(m);
  };
  const lines = RELAYS.map(url => relay(url, base + (1 - seat), heard, onChange));
  const wake = () => lines.forEach(l => l.wake());
  addEventListener('online', wake);
  return {
    get online() { return lines.some(l => l.open); },
    send(m) { const at = Math.max(Date.now(), count + 1); count = at; const s = JSON.stringify({ ...m, at }); for (const l of lines) l.send(base + seat, s); },
    wake,
    close() { removeEventListener('online', wake); lines.forEach(l => l.close()); },
  };
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), n => LETTERS[n % LETTERS.length]).join('');
export const readCode = s => { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 6 && [...c].every(l => LETTERS.includes(l)) ? c : null; };
