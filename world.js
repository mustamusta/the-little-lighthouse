// The rules of the bay, without any graphics: trips, rocks, light, boat, and the simple computer friend.
// Angles: 0 looks from the lighthouse straight out to sea (+z), positive towards +x.
export const BAY = { wide: 1.12, near: 12.5, far: 94, dock: { x: 0, z: 15.5 } };
export const BEAM = { core: 0.12, edge: 0.25, near: 8, far: 100 };
export const BOAT_R = 1.35, SPEED = 5, REACH = 4.2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from)); // shortest way round
const at = (a, r) => ({ x: Math.sin(a) * r, z: Math.cos(a) * r });

// where: [angle, distance]. dest: not the pier but a place at sea. lanterns: sleeping sea lanterns the light can wake.
export const TRIPS = [
  { who: 'Pip', kind: 'duck', where: [[-0.38, 40]], rocks: 13, lanterns: [], seed: 11,
    before: 'Pip fell asleep in a wooden crate. When he woke up, the shore was gone. Now and then he peeps, in case someone is listening.',
    after: 'Someone was listening. Pip sleeps next to the lamp now. He still peeps at night, just to hear you answer.', goal: 'Find Pip and bring him to the pier' },
  { who: 'Moss and Fern', kind: 'otter', where: [[0.62, 46], [-0.6, 55]], rocks: 20, lanterns: [], seed: 23,
    before: 'Moss and Fern hold paws when they sleep, so the sea cannot part them. Last night it did.',
    after: 'They looked at each other for a long time. Tonight they are holding both paws.', goal: 'Bring both otters home together' },
  { who: 'Biscuit', kind: 'cat', where: [[0.82, 65]], rocks: 26, lanterns: [[0.35, 32], [0.62, 51]], seed: 37,
    before: 'Biscuit waits on an old raft. Her fisherman stopped coming in the spring. She keeps his place warm all the same.',
    after: 'He is not coming back, and she knows. But there is a chair by your fire. Tonight it is warm already.', goal: 'Find Biscuit and bring her to the pier' },
  { who: 'Nilo', kind: 'whale', where: [[-0.78, 49]], dest: [0.66, 73], rocks: 22, lanterns: [[-0.1, 54], [0.35, 65]], seed: 41,
    before: 'Nilo is small for a whale, and afraid of the dark. He has lost his mother. She is still singing, far out past the rocks.',
    after: 'She had been singing for three nights. Nilo sang the last note himself.', goal: 'Lead Nilo to his mother. He only swims where the light is' },
  { who: 'The little star', kind: 'star', where: [[-0.86, 60], [0.08, 76], [0.78, 46]], rocks: 30, lanterns: [[-0.45, 40], [0.4, 57]], seed: 59,
    before: 'A small star fell into the sea and broke in three. It says sorry for the mess. There is a gap in the sky where it used to be.',
    after: 'You put it back a little crooked. It shines right above your house now. It asked for that.', goal: 'Gather the three pieces of the star' },
  { who: 'Odo', kind: 'tortoise', where: [[-0.22, 81]], rocks: 36, lanterns: [[0.32, 32], [-0.42, 51], [0.2, 68]], needs: true, seed: 73,
    before: 'Odo kept this light once, all alone. No one ever came, so he rowed away to find a friend. Tonight he is coming home. He expects a dark house.',
    after: 'The lamp is on. Everyone is on the pier. Odo counts them, and then counts them again. “So this is where you all were,” he says.', goal: 'Light the three sea lanterns, then bring Odo home' },
];

function dice(seed) { let s = seed * 7919 + 17; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const maps = new Map();
// Everything fixed about a trip. Both phones work it out from the trip number, so it never has to be sent.
export function mapOf(n) {
  if (maps.has(n)) return maps.get(n);
  const T = TRIPS[n], roll = dice(T.seed), spots = T.where.map(w => at(...w)), lanterns = T.lanterns.map(w => at(...w)), dest = T.dest ? at(...T.dest) : null, rocks = [];
  const keep = [...spots.map(p => [p, 6.5]), ...lanterns.map(p => [p, 4.2]), [BAY.dock, 9], ...(dest ? [[dest, 11]] : [])];
  for (let i = 0; i < 9000 && rocks.length < T.rocks; i++) {
    const r = 1.5 + roll() * 1.6, p = at((roll() * 2 - 1) * (BAY.wide - 0.08), 23 + roll() * 66), look = Math.floor(roll() * 3), spin = roll() * 6.28;
    if (keep.some(([q, d]) => Math.hypot(p.x - q.x, p.z - q.z) < d + r)) continue;
    if (rocks.some(q => Math.hypot(p.x - q.x, p.z - q.z) < q.r + r + 5.2)) continue; // always a gap a boat fits through
    rocks.push({ ...p, r, look, spin });
  }
  const m = { spots, lanterns, dest, rocks }; maps.set(n, m); return m;
}

// ---- light ----
export function litAt(sin, cos, x, z) { // 0 dark ... 1 in the middle of the beam
  const r = Math.hypot(x, z), off = Math.abs(Math.atan2(x * cos - z * sin, x * sin + z * cos));
  return (1 - smooth(BEAM.core, BEAM.edge, off)) * smooth(BEAM.near - 3, BEAM.near, r) * (1 - smooth(BEAM.far - 6, BEAM.far, r));
}
export function stepLight(l, dt) { // l: { a, want }
  l.want = clamp(l.want, -BAY.wide - 0.06, BAY.wide + 0.06);
  l.a += clamp((l.want - l.a) * (1 - Math.exp(-dt * 9)), -1.7 * dt, 1.7 * dt);
}

// ---- boat ----
export const newBoat = () => ({ x: BAY.dock.x, z: BAY.dock.z + 3, h: 0, v: 0, nx: 0, nz: 0 }); // h: heading, nx nz: the nudge after a bump
// steer: { h, power } or null to drift. Gives back how hard it bumped, 0 for not at all.
export function stepBoat(b, steer, rocks, dt) {
  if (steer) {
    const d = turn(b.h, steer.h), full = SPEED * clamp(steer.power, 0, 1) * (1 - 0.55 * smooth(0.5, 2.4, Math.abs(d)));
    b.h += clamp(d * 4, -2.3, 2.3) * dt; b.v += (full - b.v) * (1 - Math.exp(-dt * 2.2));
  } else b.v *= Math.exp(-dt * 1.1);
  b.x += (Math.sin(b.h) * b.v + b.nx) * dt; b.z += (Math.cos(b.h) * b.v + b.nz) * dt; const fade = Math.exp(-dt * 2.6); b.nx *= fade; b.nz *= fade;
  let hit = 0;
  for (const k of rocks) {
    const dx = b.x - k.x, dz = b.z - k.z, d = Math.hypot(dx, dz) || 1e-6, room = k.r + BOAT_R; if (d >= room) continue;
    const ux = dx / d, uz = dz / d, into = -(Math.sin(b.h) * b.v + b.nx) * ux - (Math.cos(b.h) * b.v + b.nz) * uz; b.x = k.x + ux * room; b.z = k.z + uz * room;
    if (into > 2.2) { hit = Math.max(hit, into); b.nx = ux * (1.2 + into * 0.5); b.nz = uz * (1.2 + into * 0.5); b.v *= 0.35; } else if (into > 0) b.v = Math.max(0, b.v - into * dt * 6); // leaning on a rock just slides along it
  }
  // the bay ends softly: the boat slides along its edge
  const r = Math.hypot(b.x, b.z) || 1, a = clamp(Math.atan2(b.x, b.z), -BAY.wide, BAY.wide), rr = clamp(r, BAY.near + 1.6, BAY.far - 1.5);
  b.x = Math.sin(a) * rr; b.z = Math.cos(a) * rr;
  return hit;
}
export function stepWhale(w, boat, light, dt) { // shy of the dark: follows the boat only while the light is on it. w: { x, z, h, v }
  const dx = boat.x - w.x, dz = boat.z - w.z, d = Math.hypot(dx, dz), go = light > 0.25 && d > 4.6 ? Math.min(6, 2 + (d - 4.6) * 1.2) : 0;
  w.v += (go - w.v) * (1 - Math.exp(-dt * (go ? 1.8 : 1.2))); if (d > 0.5) w.h += clamp(turn(w.h, Math.atan2(dx, dz)) * 2.5, -1.8, 1.8) * dt;
  w.x += Math.sin(w.h) * w.v * dt; w.z += Math.cos(w.h) * w.v * dt;
}

// ---- the shared world ----
// phase: story (read, both say ok) > sail > home (the happy ending, both say ok) > the next story ... > end
export const newWorld = () => ({ trip: 0, phase: 'story', first: 0, got: [], lit: [], ok: [false, false], bumps: 0 });
export const boatSeat = w => (w.first + w.trip) % 2; // the jobs swap after every rescue
export const allIn = w => w.got.length === TRIPS[w.trip].where.length;
export const lanternsReady = w => !TRIPS[w.trip].needs || w.lit.length === TRIPS[w.trip].lanterns.length;
export function apply(w, a, seat) {
  if (!a || typeof a !== 'object' || a.t !== w.trip) return; // from an earlier trip
  const T = TRIPS[w.trip], boat = seat === boatSeat(w);
  if (a.ok !== undefined && a.ok === w.phase && w.phase !== 'sail') {
    w.ok[seat] = true; if (!w.ok[0] || !w.ok[1]) return; w.ok = [false, false];
    if (w.phase === 'story') Object.assign(w, { phase: 'sail', got: [], lit: [] });
    else if (w.phase === 'home') { if (w.trip + 1 < TRIPS.length) Object.assign(w, { trip: w.trip + 1, phase: 'story', got: [], lit: [] }); else w.phase = 'end'; }
    else Object.assign(w, newWorld(), { first: 1 - w.first }); // once more, the other way round
  } else if (w.phase === 'sail') {
    if (boat && Number.isInteger(a.pick) && a.pick >= 0 && a.pick < T.where.length && !w.got.includes(a.pick) && lanternsReady(w)) w.got.push(a.pick);
    if (!boat && Number.isInteger(a.lamp) && a.lamp >= 0 && a.lamp < T.lanterns.length && !w.lit.includes(a.lamp)) w.lit.push(a.lamp);
    if (boat && a.home && allIn(w)) { w.phase = 'home'; w.ok = [false, false]; }
    if (boat && a.bump) w.bumps = Math.min(999, w.bumps + 1);
  }
}
const few = (l, n) => Array.isArray(l) && l.length <= n && l.every((v, i) => Number.isInteger(v) && v >= 0 && v < n && l.indexOf(v) === i);
export function fits(w) {
  if (!w || typeof w !== 'object' || !Number.isInteger(w.trip) || !TRIPS[w.trip]) return false; const T = TRIPS[w.trip];
  return ['story', 'sail', 'home', 'end'].includes(w.phase) && (w.first === 0 || w.first === 1) && few(w.got, T.where.length) && few(w.lit, T.lanterns.length)
    && Array.isArray(w.ok) && w.ok.length === 2 && w.ok.every(o => typeof o === 'boolean') && Number.isInteger(w.bumps) && w.bumps >= 0 && w.bumps < 1000;
}
// What the other phone says about its own boat or light, or null when it cannot be right.
export function readMe(m, trip) {
  if (!m || typeof m !== 'object' || m.t !== trip) return null; const ok = (...l) => l.every(v => Number.isFinite(v) && Math.abs(v) < 200);
  if (m.job === 'light') return ok(m.s, m.c) && Number.isSafeInteger(m.n) && Math.hypot(m.s, m.c) > 0.5 ? m : null;
  return m.job === 'boat' && ok(m.x, m.z, m.s, m.c, m.v) && Number.isSafeInteger(m.n) && (m.wx === undefined || ok(m.wx, m.wz, m.ws, m.wc)) ? m : null;
}

// ---- the computer friend ----
// see: { w: world, map, boat, whale, seen: { spots, rocks, lanterns } (0..1, what the light has shown lately), light: angle }
export class Friend {
  constructor(roll = Math.random) { this.roll = roll; this.t = 0; this.pick = 0; this.wait = 0; }
  light(l, see, dt) { // turns the lamp: wakes lanterns, points at someone who waits, then goes back to show the boat its way
    this.t += dt; if ((this.wait -= dt) > 0) return;
    const { w, map, boat } = see, angle = p => Math.atan2(p.x, p.z), home = map.dest ?? BAY.dock, ahead = { x: boat.x + Math.sin(boat.h) * 5, z: boat.z + Math.cos(boat.h) * 5 };
    const open = map.spots.map((p, i) => ({ p, i })).filter(o => !w.got.includes(o.i)).sort((a, b) => Math.hypot(a.p.x - boat.x, a.p.z - boat.z) - Math.hypot(b.p.x - boat.x, b.p.z - boat.z));
    const asleep = map.lanterns.findIndex((_, i) => !w.lit.includes(i)); let to, stay = 1.4;
    if (asleep >= 0) { to = angle(map.lanterns[asleep]); stay = 1.2; }
    else if (allIn(w)) to = see.whale ? angle({ x: (boat.x + see.whale.x) / 2, z: (boat.z + see.whale.z) / 2 }) : Math.hypot(boat.x - home.x, boat.z - home.z) > 6 ? angle(ahead) : 0;
    else if (Math.abs(angle(open[0].p) - angle(boat)) < 0.22) to = (angle(open[0].p) + angle(ahead)) / 2;
    else { this.pick = 1 - this.pick; to = this.pick ? angle(open[0].p) : angle(ahead); stay = this.pick ? 2.4 : 1.5; }
    l.want = to + (this.roll() - 0.5) * 0.05; this.wait = stay * (see.whale || allIn(w) ? 0.15 : 1);
  }
  steer(see) { // sails to what the light shows, or waits where the light points
    const { w, map, boat, seen } = see, near = p => Math.hypot(p.x - boat.x, p.z - boat.z);
    let to = null, slow = 1;
    if (allIn(w)) { to = map.dest ?? BAY.dock; if (see.whale && near(see.whale) > 8) slow = 0.15; }
    else for (const [i, p] of map.spots.entries()) if (!w.got.includes(i) && seen.spots[i] > 0.25 && (!to || near(p) < near(to))) to = p;
    if (to && !allIn(w) && !lanternsReady(w)) slow = near(to) < 9 ? 0 : 0.6;
    if (!to) { to = at(see.light, 32); if (near(to) < 5) return null; slow = 0.7; }
    const want = Math.atan2(to.x - boat.x, to.z - boat.z), goal = near(to); let best = want, score = -1e9;
    for (let k = -8; k <= 8; k++) { // look a little to both sides for a clear way
      const h = want + k * 0.2, sx = Math.sin(h), sz = Math.cos(h); let s = -Math.abs(k) * 0.45 - Math.abs(turn(boat.h, h)) * 0.5;
      for (const [i, r] of map.rocks.entries()) {
        const dx = r.x - boat.x, dz = r.z - boat.z, along = dx * sx + dz * sz, side = Math.abs(dx * sz - dz * sx);
        if (seen.rocks[i] < 0.2 && near(r) > r.r + 6) continue; // not seen, so it does not know
        if (along > -1 && along < Math.min(14, goal) && side < r.r + BOAT_R + 0.7) s -= 9 * (1 - along / 18);
      }
      if (s > score) { score = s; best = h; }
    }
    return slow ? { h: best, power: slow * clamp(goal / 6, 0.45, 1) } : null;
  }
}
