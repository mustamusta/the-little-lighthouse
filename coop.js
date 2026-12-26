// Two people in one world at the same time. Each phone owns its own player; seat 0 runs everything shared.
//   me      what only this phone decides (place, facing, pose ...): set it freely, the other phone sees it as `them`
//   world   everything shared (score, enemies, doors, lives ...): only seat 0 changes it, with change()
//   act()   "I did this" (picked up the key, hit enemy 4): reaches seat 0 exactly once, even over a line that loses messages
// Every message carries the whole state, so a lost one is repaired by the next.
import { Seat } from './seat.js';
export { QUIET, GONE } from './seat.js';

export class Coop extends Seat {
  // world: the starting state. apply(world, action, seat): the rules, run only on seat 0. fits(world): false for a world that cannot be right.
  constructor({ world, apply, fits = w => w !== null && typeof w === 'object', ...who }) {
    super(who); Object.assign(this, { world, apply, fits, v: 0, done: 0, count: 0, queue: [], me: null, them: null, themAway: false, hostV: 0, behind: false });
  }
  running(now) { return this.linked(now) && !this.away && !this.themAway && !this.behind; } // otherwise pause for both

  change(fn) { if (this.seat !== 0) return false; fn(this.world); this.v++; return true; }
  act(action) {
    if (this.seat === 0) return this.change(w => this.apply(w, action, 0));
    if (this.peer === null || this.queue.length >= 50) return false;
    this.queue.push([++this.count, action]); return true;
  }

  packet() {
    const m = { ...this.greet(), me: this.me, v: this.v, done: this.done };
    if (this.seat === 0) m.world = this.world;
    else { m.acts = this.queue; if (this.hostV < this.v) m.world = this.world; } // seat 0 reloaded and forgot: give the world back
    return m;
  }

  hear(m, now) {
    if (!this.admit(m, now)) return false;
    if (this.left) return true;
    this.them = m.me ?? null; this.themAway = m.away === true;
    const v = Number.isSafeInteger(m.v) && m.v >= 0 ? m.v : 0, done = Number.isSafeInteger(m.done) && m.done >= 0 ? m.done : 0;
    if (v > this.v && m.world !== undefined && this.fits(m.world)) { this.world = m.world; this.v = v; this.done = done; }
    this.behind = v > this.v; // this phone reloaded and has not got the world back yet
    if (this.seat === 1) {
      this.hostV = v;
      if (v >= this.v) { this.queue = this.queue.filter(([k]) => k > done); this.count = Math.max(this.count, done); }
      return true;
    }
    for (const a of Array.isArray(m.acts) ? m.acts.slice(0, 50) : []) {
      if (!Array.isArray(a) || a[0] !== this.done + 1) continue;
      this.done++; this.change(w => this.apply(w, a[1], 1));
    }
    return true;
  }
}

// Makes the other player glide although news comes only about ten times a second: shows them a moment in the past.
export class Smooth {
  constructor(delay = 180) { this.delay = delay; this.seen = []; }
  push(state, now) { this.seen.push([now, state]); if (this.seen.length > 20) this.seen.shift(); }
  at(now) { // numbers glide, everything else switches. Angles: send sin and cos, not degrees
    const t = now - this.delay, s = this.seen; if (!s.length) return null;
    let i = s.length - 1; while (i > 0 && s[i][0] > t) i--;
    const [t0, a] = s[i], next = s[i + 1]; if (!next || t <= t0) return a;
    const k = Math.min(1, (t - t0) / (next[0] - t0 || 1)), out = { ...a };
    for (const key in a) if (Number.isFinite(a[key]) && Number.isFinite(next[1][key])) out[key] = a[key] + (next[1][key] - a[key]) * k;
    return out;
  }
}
