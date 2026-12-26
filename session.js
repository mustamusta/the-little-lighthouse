// Everything between the lobby and the game: enter a room, keep the seat over a reload, notice a friend who leaves, sleeps or loses the line.
import { openRoom, newCode, readCode } from './net.js';

// game: short name of this game. make(who): a new Match or Coop for { seat, id, peer }. every: ms between messages (900 for taking turns, 100 for co-op).
export function makeSession({ game, make, every = 900, onNews = () => {} }) {
  let state = null, room = null, code = null, beat = 0;
  const keep = { get() { try { return JSON.parse(sessionStorage.getItem(game)) ?? {}; } catch { return {}; } }, set(o) { try { sessionStorage.setItem(game, JSON.stringify(o)); } catch {} } };
  const save = () => keep.set({ code, seat: state.seat, id: state.id, peer: state.peer });
  const tell = () => { if (room) { state.away = document.hidden; room.send(state.packet()); } }; // also call it at once after anything important

  function enter(c, seat) {
    leave(); const old = keep.get(), same = old.code === c && old.seat === seat;
    const here = make({ seat, id: same ? old.id : newCode() + newCode(), peer: same ? old.peer ?? null : null });
    state = here; code = c; save(); history.replaceState(null, '', `?r=${c}`);
    room = openRoom(game, c, seat, m => {
      if (state !== here) return; // a late message after leaving
      const before = here.peer, news = here.hear(m, Date.now());
      if (here.peer !== before) { save(); tell(); }
      if (news) onNews(here);
    }, () => { if (state === here) tell(); });
    beat = setInterval(tell, every);
  }
  function leave() {
    if (!room) return; clearInterval(beat); room.send({ ...state.packet(), bye: true });
    const old = room; setTimeout(() => old.close(), 400); room = state = code = null; keep.set({}); history.replaceState(null, '', location.pathname);
  }
  addEventListener('visibilitychange', () => { if (room) { if (!document.hidden) room.wake(); tell(); } });
  addEventListener('pagehide', () => { if (room) { state.away = true; room.send(state.packet()); } });
  addEventListener('pageshow', () => { if (room) { room.wake(); tell(); } });

  return {
    host() { enter(newCode(), 0); }, join(text) { const c = readCode(text); if (c) enter(c, 1); return c !== null; }, leave, tell,
    // on loading the page: 'back' = went on with the match after a reload, a code = invited by a link (ask for a tap, then join), null = neither
    arrive() { const c = readCode(new URLSearchParams(location.search).get('r')), old = keep.get(); if (c && old.code === c) { enter(c, old.seat); return 'back'; } return c; },
    get state() { return state; }, get code() { return code; }, get link() { return `${location.origin}${location.pathname}?r=${code}`; },
    // '' when all is well; otherwise pause the game and say so on the screen
    get trouble() {
      const now = Date.now(); if (!state) return '';
      if (state.full) return 'This room is already full'; if (state.left) return 'Your friend has left';
      if (!room.online) return 'Connecting'; if (state.peer === null || state.heard === -Infinity) return 'Waiting for your friend';
      return state.linked(now) && !(state.themAway ?? state.them?.away) && !state.behind ? '' : 'Waiting for your friend to come back';
    },
  };
}
