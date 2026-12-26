import test from 'node:test'; import assert from 'node:assert/strict';
// a small pretend relay: enough MQTT to connect, subscribe, publish and answer a ping
const subs = new Set(), made = []; let dead = false;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
globalThis.WebSocket = class {
  constructor(url) { this.url = url; this.readyState = 0; made.push(this); setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 5); }
  answer(bytes) { setTimeout(() => { if (!this.mute) this.onmessage?.({ data: new Uint8Array(bytes).buffer }); }, 5); }
  send(b) {
    if (this.mute) return; const kind = b[0] >> 4; let k = 1; while (b[k++] & 128); const body = b.slice(k);
    if (kind === 1) this.answer([0x20, 2, 0, 0]);
    if (kind === 8) { this.topic = new TextDecoder().decode(body.slice(4, 4 + body[3])); subs.add(this); this.answer([0x90, 3, 0, 1, 0]); }
    if (kind === 12) this.answer([0xd0, 0]);
    if (kind === 3) { const t = new TextDecoder().decode(body.slice(2, 2 + body[1])); for (const s of subs) if (s.topic === t && s.url === this.url) s.answer(b); }
  }
  close() { this.readyState = 3; subs.delete(this); if (!this.mute) setTimeout(() => this.onclose?.(), 1); } // a dead line never says that it closed
};
const { openRoom, newCode, readCode } = await import('../net.js');
const run = (t, ms) => { for (let i = 0; i < ms; i += 5) t.mock.timers.tick(5); };

test('the two seats hear each other once, although every message travels twice', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1e12 });
  const a = [], b = [], A = openRoom('test', 'ABC234', 0, m => a.push(m.x)), B = openRoom('test', 'ABC234', 1, m => b.push(m.x)); run(t, 100);
  assert.ok(A.online && B.online); A.send({ id: 'a', x: 1 }); A.send({ id: 'a', x: 2 }); B.send({ id: 'b', x: 3 }); run(t, 50);
  assert.deepEqual([a, b], [[3], [1, 2]]); A.close(); B.close(); run(t, 50);
});
test('a line that died while the phone slept is replaced within seconds of waking', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 2e12 });
  const b = [], A = openRoom('test', 'ABC234', 0, () => {}), B = openRoom('test', 'ABC234', 1, m => b.push(m.x)); run(t, 100);
  for (const s of made.slice(-2)) { s.mute = true; subs.delete(s); }
  A.send({ id: 'a', x: 1 }); run(t, 50); assert.deepEqual(b, []);
  B.wake(); run(t, 3500); A.send({ id: 'a', x: 2 }); run(t, 50); assert.deepEqual(b, [2]); const n = made.length;
  B.wake(); run(t, 5000); assert.equal(made.length, n, 'a healthy line is left alone'); A.close(); B.close(); run(t, 20000); assert.equal(made.length, n, 'closed is closed');
});
test('room codes', () => { for (let i = 0; i < 50; i++) { const c = newCode(); assert.equal(readCode(` ${c.toLowerCase()} `), c); } assert.equal(readCode('ABC01O'), null); assert.equal(readCode(null), null); });
