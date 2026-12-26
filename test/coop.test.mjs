import test from 'node:test'; import assert from 'node:assert/strict'; import { Coop, Smooth } from '../coop.js';
const rules = () => ({ world: { coins: 0, by: [0, 0] }, apply: (w, a, seat) => { if (a.coin) { w.coins += a.coin; w.by[seat]++; } }, fits: w => Number.isInteger(w?.coins) && Array.isArray(w.by) });
const make = (seat, id, peer) => new Coop({ seat, id, peer, ...rules() }), copy = x => JSON.parse(JSON.stringify(x));
const send = (a, b, now = 0) => b.hear(copy(a.packet()), now), talk = (a, b, now) => { for (let i = 0; i < 3; i++) { send(a, b, now); send(b, a, now); } };

test('both see one world and each other', () => {
  const a = make(0, 'a'), b = make(1, 'b'); talk(a, b); a.me = { x: 1 }; b.me = { x: 2 }; a.act({ coin: 1 }); b.act({ coin: 2 }); talk(a, b);
  assert.deepEqual(a.world, { coins: 3, by: [1, 1] }); assert.deepEqual(b.world, a.world); assert.equal(a.them.x, 2); assert.equal(b.them.x, 1); assert.ok(!b.change(w => { w.coins = 99; }));
});
test('every action counts exactly once while half of the messages get lost', () => {
  const a = make(0, 'a'), b = make(1, 'b'); talk(a, b); let seed = 7; const lucky = () => (seed = (seed * 16807) % 2147483647) % 2;
  for (let i = 0; i < 200; i++) { if (i < 100) b.act({ coin: 1 }); if (lucky()) send(b, a); if (lucky()) send(a, b); if (lucky()) send(b, a); }
  talk(a, b); assert.equal(a.world.coins, 100); assert.equal(b.world.coins, 100); assert.equal(b.queue.length, 0);
});
test('either phone can reload and the world is still there', () => {
  let a = make(0, 'a'), b = make(1, 'b'); talk(a, b); for (let i = 0; i < 5; i++) { a.act({ coin: 1 }); b.act({ coin: 1 }); talk(a, b); }
  a = make(0, 'a', 'b'); send(b, a); assert.ok(!a.running(0)); talk(a, b); assert.ok(a.running(0)); assert.equal(a.world.coins, 10); b.act({ coin: 1 }); talk(a, b); assert.equal(a.world.coins, 11);
  b = make(1, 'b'); talk(a, b); assert.equal(b.world.coins, 11); b.act({ coin: 1 }); talk(a, b); assert.equal(a.world.coins, 12); assert.equal(b.world.coins, 12);
});
test('the game pauses for an away or silent friend, a third visitor stays out', () => {
  const a = make(0, 'a'), b = make(1, 'b'), c = make(1, 'c'); talk(a, b, 0); assert.ok(a.running(1)); b.away = true; send(b, a, 10); assert.ok(!a.running(11)); b.away = false; send(b, a, 20); assert.ok(a.running(21)); assert.ok(!a.running(9000));
  send(a, c, 100); assert.ok(!send(c, a, 100)); assert.ok(c.full);
});
test('nonsense changes nothing', () => {
  const a = make(0, 'a'), b = make(1, 'b'); talk(a, b); for (const bad of [{}, { v: 99, world: null }, { v: 99, world: { coins: 'x' } }, { acts: 'x' }, { acts: [null, 3, [5, { coin: 1 }]] }, { v: 1e99 }]) a.hear({ id: 'b', ...bad }, 1);
  assert.deepEqual(a.world, { coins: 0, by: [0, 0] });
});
test('the friend glides between two pieces of news', () => {
  const s = new Smooth(100); assert.equal(s.at(0), null); s.push({ x: 0, pose: 'run' }, 0); s.push({ x: 10, pose: 'jump' }, 100); assert.equal(s.at(150).x, 5); assert.equal(s.at(150).pose, 'run'); assert.equal(s.at(900).x, 10); assert.equal(s.at(50).x, 0);
});
