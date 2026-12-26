import test from 'node:test'; import assert from 'node:assert/strict';
import { TRIPS, BAY, BOAT_R, SPEED, REACH, mapOf, litAt, stepLight, newBoat, stepBoat, stepWhale, newWorld, apply, fits, readMe, boatSeat, allIn, lanternsReady, Friend, turn } from '../world.js';
const copy = x => JSON.parse(JSON.stringify(x)), both = (w, ok) => { apply(w, { t: w.trip, ok }, 0); apply(w, { t: w.trip, ok }, 1); };

test('every trip has its rocks, free places and a way for the boat to everything', () => {
  TRIPS.forEach((T, n) => {
    const m = mapOf(n), free = (x, z) => { const r = Math.hypot(x, z); return r > BAY.near + 1.6 && r < BAY.far - 1.5 && Math.abs(Math.atan2(x, z)) < BAY.wide && m.rocks.every(k => Math.hypot(k.x - x, k.z - z) > k.r + BOAT_R + 0.3); };
    assert.equal(m.rocks.length, T.rocks); const seen = new Set(['0,18']), todo = [[0, 18]];
    while (todo.length) { const [x, z] = todo.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${z + dz}`; if (!seen.has(k) && free(x + dx, z + dz)) { seen.add(k); todo.push([x + dx, z + dz]); } } }
    for (const p of [...m.spots, ...(m.dest ? [m.dest] : [])]) assert.ok(seen.has(`${Math.round(p.x)},${Math.round(p.z)}`), `trip ${n}`);
  });
});
test('the light: full in the middle, soft at the edge, dark elsewhere', () => {
  assert.equal(litAt(0, 1, 0, 40), 1); assert.ok(litAt(0, 1, 7.5, 40) > 0.1 && litAt(0, 1, 7.5, 40) < 0.9); assert.equal(litAt(0, 1, 30, 30), 0); assert.equal(litAt(0, 1, 0, -40), 0);
  const l = { a: 0, want: 9 }; for (let i = 0; i < 300; i++) stepLight(l, 1 / 60); assert.ok(l.a > 1.1 && l.a < 1.2);
});
test('news that is 0.2 s old still lights what the lamp follows', () => { // the lamp follows a boat at full speed across the bay
  const r = 25, late = SPEED * 0.2 / r; assert.ok(litAt(Math.sin(late), Math.cos(late), 0, r) > 0.99);
});
test('the boat sails, turns, bumps softly and stays in the bay', () => {
  const b = newBoat(); for (let i = 0; i < 120; i++) stepBoat(b, { h: 0, power: 1 }, [], 1 / 60); assert.ok(b.z > 24 && Math.abs(b.x) < 0.01);
  const rock = { x: 0, z: b.z + 5, r: 2 }; let hits = 0; for (let i = 0; i < 90; i++) if (stepBoat(b, { h: 0, power: 1 }, [rock], 1 / 60)) hits++;
  assert.ok(hits >= 1 && hits < 4); assert.ok(Math.hypot(b.x - rock.x, b.z - rock.z) >= 2 + BOAT_R - 1e-6);
  for (let i = 0; i < 3000; i++) stepBoat(b, { h: 1.9, power: 1 }, [], 1 / 60); assert.ok(Math.atan2(b.x, b.z) <= BAY.wide + 1e-9 && Math.hypot(b.x, b.z) <= BAY.far && Math.hypot(b.x, b.z) > BAY.near);
});
test('the little whale follows only in the light', () => {
  const w = { x: 0, z: 30, h: 0, v: 0 }, boat = { x: 0, z: 45 }; for (let i = 0; i < 60; i++) stepWhale(w, boat, 0, 1 / 60); assert.equal(w.z, 30); for (let i = 0; i < 400; i++) stepWhale(w, boat, 1, 1 / 60); assert.ok(w.z > 38 && w.z < 44);
});
test('a whole evening by the rules, jobs swap, then once more the other way round', () => {
  const w = newWorld(); TRIPS.forEach((T, n) => {
    assert.equal(boatSeat(w), n % 2); const b = boatSeat(w), l = 1 - b; apply(w, { t: n, pick: 0 }, b); assert.deepEqual(w.got, []);
    apply(w, { t: n, ok: 'story' }, 0); assert.equal(w.phase, 'story'); apply(w, { t: n, ok: 'story' }, 1); assert.equal(w.phase, 'sail');
    apply(w, { t: n, home: 1 }, b); assert.equal(w.phase, 'sail'); apply(w, { t: n, pick: 0 }, l); assert.equal(w.got.length, 0);
    if (T.needs) { apply(w, { t: n, pick: 0 }, b); assert.equal(w.got.length, 0); }
    T.lanterns.forEach((_, i) => { apply(w, { t: n, lamp: i }, b); assert.ok(!w.lit.includes(i)); apply(w, { t: n, lamp: i }, l); apply(w, { t: n, lamp: i }, l); }); assert.equal(w.lit.length, T.lanterns.length);
    T.where.forEach((_, i) => { apply(w, { t: n, pick: i }, b); apply(w, { t: n, pick: i }, b); }); assert.ok(allIn(w)); assert.ok(fits(copy(w)));
    apply(w, { t: n, bump: 1 }, b); apply(w, { t: n - 1, home: 1 }, b); assert.equal(w.phase, 'sail'); apply(w, { t: n, home: 1 }, b); assert.equal(w.phase, 'home'); both(w, 'home');
  });
  assert.equal(w.phase, 'end'); assert.equal(w.bumps, 6); assert.ok(fits(w)); both(w, 'end'); assert.deepEqual(w, { ...newWorld(), first: 1 });
});
test('nonsense from the line is refused', () => {
  for (const bad of [null, 3, {}, { ...newWorld(), trip: 9 }, { ...newWorld(), phase: 'x' }, { ...newWorld(), got: [4] }, { ...newWorld(), got: [0, 0] }, { ...newWorld(), ok: [1, 0] }, { ...newWorld(), lit: 'a' }, { ...newWorld(), bumps: -1 }]) assert.ok(!fits(bad));
  const w = newWorld(); for (const a of [null, 5, { t: 0 }, { t: 0, ok: 'sail' }, { t: 0, ok: 'home' }, { t: 0, pick: '0' }]) apply(w, a, 0); assert.deepEqual(w, newWorld());
  for (const m of [null, {}, { t: 0, job: 'boat', x: 'a' }, { t: 0, job: 'light', s: 0, c: 0, n: 0 }, { t: 1, job: 'light', s: 0, c: 1, n: 0 }, { t: 0, job: 'boat', x: 1e9, z: 0, s: 0, c: 1, v: 0, n: 0 }]) assert.equal(readMe(m, 0), null);
  assert.ok(readMe({ t: 0, job: 'light', s: 0, c: 1, n: 0 }, 0));
});
test('two computer friends can finish every trip', () => {
  TRIPS.forEach((T, n) => {
    const w = { ...newWorld(), trip: n, phase: 'sail' }, map = mapOf(n), b = boatSeat(w), boat = newBoat(), l = { a: 0, want: 0 }, bot = new Friend(() => 0.5), dt = 1 / 30, seen = { spots: map.spots.map(() => 0), rocks: map.rocks.map(() => 0) }; let whale = null, t = 0, bumps = 0; const hold = map.lanterns.map(() => 0);
    for (; t < 300 && w.phase === 'sail'; t += dt) {
      const lit = p => litAt(Math.sin(l.a), Math.cos(l.a), p.x, p.z); for (const k of ['spots', 'rocks']) map[k].forEach((p, i) => { seen[k][i] = Math.max(lit(p), seen[k][i] - dt / 3); });
      map.lanterns.forEach((p, i) => { hold[i] = lit(p) > 0.5 ? hold[i] + dt : 0; if (hold[i] > 0.9) apply(w, { t: n, lamp: i }, 1 - b); });
      const see = { w, map, boat, whale, seen, light: l.a }; bot.light(l, see, dt); stepLight(l, dt); if (stepBoat(boat, bot.steer(see), map.rocks, dt)) bumps++;
      map.spots.forEach((p, i) => { if (!w.got.includes(i) && Math.hypot(p.x - boat.x, p.z - boat.z) < REACH && lit(p) > 0.3) { apply(w, { t: n, pick: i }, b); if (T.kind === 'whale' && w.got.length) whale = { ...p, h: 0, v: 0 }; } });
      if (whale) stepWhale(whale, boat, lit(whale), dt); const d = map.dest ?? BAY.dock, q = whale ?? boat; if (allIn(w) && Math.hypot(q.x - d.x, q.z - d.z) < (whale ? 8 : 5)) apply(w, { t: n, home: 1 }, b);
    }
    console.log(`trip ${n + 1}: ${Math.round(t)} s, ${bumps} bumps`); assert.equal(w.phase, 'home', `trip ${n} not finished: ${JSON.stringify([w, boat, whale])}`);
  });
});
