// Who sits where: seat 0 made the room, seat 1 came in through the link. Shared by match.js (1vs1) and coop.js (together).
export const QUIET = 6000, GONE = 20000; // ms without a word: "waiting for your friend" / the seat is free again

export class Seat {
  constructor({ seat, id, peer = null }) {
    Object.assign(this, { seat, id, peer, away: false, heard: -Infinity, full: false, left: false });
  }
  linked(now) { return this.peer !== null && !this.left && now - this.heard < QUIET; }
  greet() { return this.seat === 0 ? { id: this.id, away: this.away, guest: this.peer } : { id: this.id, away: this.away }; }

  // False when the message is not from the player on the other seat. Sets newcomer when a different person sat down.
  admit(m, now) {
    this.newcomer = false;
    if (this.seat === 0) {
      if (m.bye && m.id !== this.peer) return false;
      if (this.peer !== null && m.id !== this.peer && now - this.heard < GONE) return false; // a third visitor
    } else {
      this.full = typeof m.guest === 'string' && m.guest !== this.id;
      if (m.guest !== this.id && !m.bye) return false;
    }
    this.newcomer = this.peer !== m.id; this.peer = m.id;
    this.heard = now; this.left = m.bye === true;
    return true;
  }
}
