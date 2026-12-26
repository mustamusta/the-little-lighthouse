// The Little Lighthouse: puts the rules (world.js), the picture (scene.js) and the connection (session.js) together.
import qrcode from './vendor/qrcode.mjs';
import { makeSession } from './session.js';
import { Coop, Smooth } from './coop.js';
import { BAY, REACH, TRIPS, mapOf, clamp, smooth, litAt, stepLight, stepBoat, stepWhale, newBoat, newWorld, boatSeat, allIn, lanternsReady, apply, fits, readMe, Friend } from './world.js';
import { makeScene } from './scene.js';
import { loadSounds, unlock, play, breathe, mute, isQuiet } from './sound.js';

const $ = s => document.querySelector(s), say = (el, text) => { if (el.textContent !== text) el.textContent = text; }, show = (el, on) => { if (el.hidden === on) el.hidden = !on; };
const VOICE = { duck: 'peep', otter: 'otter', cat: 'meow', whale: 'whale', star: 'star', tortoise: 'hum' }, WAKE = 0.9;
const memo = { get(k) { try { return JSON.parse(sessionStorage.getItem('lighthouse-' + k)); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem('lighthouse-' + k, JSON.stringify(v)); } catch {} } };
const best = () => { try { return clamp(Number(localStorage.getItem('lighthouse-home')) || 0, 0, TRIPS.length); } catch { return 0; } }, keepBest = n => { try { if (n > best()) localStorage.setItem('lighthouse-home', n); } catch {} };

let scene, playing = false, solo = null, friend = null, turned = 0; // playing: past the lobby. solo: a Coop without a line
const make = who => new Coop({ ...who, world: newWorld(), apply, fits });
const session = makeSession({ game: 'lighthouse', make, every: 100, onNews: hear });
const G = { shown: '', trip: 0, phase: 'menu', job: 'boat', boat: newBoat(), light: { a: 0, want: 0 }, whale: null, hold: [], got: 0, lit: 0, n: 0, theirN: null, flash: 0, ringing: 0, glide: new Smooth(170), busy: false, asked: '', auto: null, used: 0, warned: 0, saved: 0 };
const state = () => solo ?? session.state, act = a => { const c = state(); c.act({ t: G.trip, ...a }); if (!solo) session.tell(); };

// ---- the friend's boat or light
function hear(c) {
  const m = readMe(c.them, c.world.trip); if (!m || m.t !== G.trip || m.job === G.job) return;
  G.glide.push(m, performance.now()); if (G.theirN !== null && m.n > G.theirN) signal(m.job); G.theirN = m.n;
}
function signal(job) { if (job === 'light') { G.flash = 1; play('glow', 0.5); } else { G.ringing = 1.6; play('bell', G.job === 'boat' ? 0.45 : 0.32); scene.ring(G.boat.x, G.boat.z, 7, 1.8, 0.9, '#ffe9b8'); } }
function mine() {
  const l = G.light, b = G.boat, r = v => Math.round(v * 1000) / 1000;
  if (G.job === 'light') return { t: G.trip, job: 'light', s: r(Math.sin(l.a)), c: r(Math.cos(l.a)), n: G.n };
  const w = G.whale; return { t: G.trip, job: 'boat', x: r(b.x), z: r(b.z), s: r(Math.sin(b.h)), c: r(Math.cos(b.h)), v: r(b.v), n: G.n, ...(w ? { wx: r(w.x), wz: r(w.z), ws: r(Math.sin(w.h)), wc: r(Math.cos(w.h)) } : {}) };
}

// ---- moving from story to sea and home again
const keyOf = w => `${w.first} ${w.trip} ${w.phase}`;
function follow() { // the shared world went on: show it
  const w = state().world, key = keyOf(w); if (G.busy || G.shown === key) return;
  const soft = G.phase === 'sail' && w.phase === 'home' && TRIPS[w.trip].kind !== 'whale';
  if (soft) return enter(); G.busy = true; show($('#page'), false); $('#veil').classList.add('on'); setTimeout(() => { G.busy = false; if (state()) enter(); scene.jump(); $('#veil').classList.remove('on'); }, 480);
}
function enter() {
  const c = state(), w = c.world, T = TRIPS[w.trip], fresh = w.trip !== scene.trip || w.phase === 'story' || w.phase === 'sail';
  Object.assign(G, { shown: keyOf(w), trip: w.trip, phase: w.phase, job: boatSeat(w) === c.seat ? 'boat' : 'light', theirN: null, hold: mapOf(w.trip).lanterns.map(() => 0), asked: '' }); drop();
  if (fresh && w.phase !== 'end') { scene.ashore(); scene.setTrip(w.trip, w.got); }
  if (w.phase === 'story' || w.phase === 'sail') {
    Object.assign(G, { boat: newBoat(), light: { a: 0, want: 0 }, whale: null, got: w.got.length, lit: w.lit.length, glide: new Smooth(170), used: 0 }); friend = solo ? new Friend() : null; scene.yaw = 0; scene.setHome(w.trip);
    if (w.phase === 'sail') { const old = memo.get('me'); if (old && old.t === w.trip && old.id === c.id) { Object.assign(G.boat, old.boat); G.light = old.light; G.whale = old.whale; scene.yaw = G.job === 'light' ? G.light.a * 0.82 : G.boat.h; } if (T.kind !== 'whale') w.got.forEach((_, i) => scene.board(T.kind, i)); else if (w.got.length && !G.whale && G.job === 'boat') G.whale = { ...mapOf(w.trip).spots[0], h: 0, v: 0 }; }
    else memo.set('me', null);
  }
  if (w.phase === 'home') { scene.ashore(); scene.setHome(w.trip + 1, true); keepBest(w.trip + 1); play('chime', 0.55); if (T.kind === 'whale') setTimeout(() => play('whale', 0.5), 900); }
  if (w.phase === 'end') { scene.ashore(); scene.setHome(TRIPS.length); play('chime', 0.5); }
  $('#toast').className = ''; page(); goal();
}
function page() { // the storybook card
  const w = state()?.world, on = playing && w && G.phase !== 'sail' && G.phase !== 'menu' && !G.busy; clearTimeout(page.later); document.body.classList.toggle('reading', !!on); if (!on) return show($('#page'), false);
  const T = TRIPS[G.trip], n = `Night ${G.trip + 1} of ${TRIPS.length}`;
  if (G.phase === 'story') { say($('#chapter'), n); say($('#who'), T.who); say($('#tale'), T.before); say($('#role'), G.job === 'boat' ? 'You steer the boat tonight.' : 'You turn the light tonight.'); }
  else if (G.phase === 'home') { say($('#chapter'), n); say($('#who'), T.kind === 'whale' ? 'Nilo found her' : T.kind === 'star' ? 'The star is back' : `${T.who} ${T.who.includes(' and ') ? 'are' : 'is'} home`); say($('#tale'), T.after); say($('#role'), ''); }
  else { say($('#chapter'), 'Morning is coming'); say($('#who'), 'Nobody is missing tonight'); say($('#tale'), 'The sea is quiet and every window is lit. Odo has finished counting. He got one more than he expected, every time. He had forgotten to count himself.'); say($('#role'), ''); }
  G.label = { story: 'I am ready', home: G.trip + 1 < TRIPS.length ? 'Go on' : 'Go to the island', end: 'Play once more' }[G.phase];
  const open = () => { button(); show($('#page'), true); $('#page').scrollTop = 0; }; $('#page').hidden = true; page.later = setTimeout(open, G.phase === 'home' ? (T.kind === 'star' ? 5200 : 3400) : 700);
}
function button() { const c = state(); if (!c) return; const done = c.world.ok[c.seat] || G.asked === G.shown, b = $('#ok'); b.disabled = done; say(b, done ? 'Waiting for your friend' : c.world.ok[1 - c.seat] && !solo ? `${G.label} (your friend is)`.replace(/^(?!I am).*$/, G.label) : G.label); }
$('#ok').onclick = () => { G.asked = G.shown; act({ ok: G.phase }); if (solo) solo.change(w => apply(w, { t: G.trip, ok: G.phase }, 1)); button(); play('glow', 0.3); };

function goal() {
  if (G.phase !== 'sail') return; const w = state().world, T = TRIPS[w.trip], all = allIn(w), dots = [];
  say($('#job'), G.job === 'boat' ? 'You steer the boat' : 'You turn the light'); say($('#todo'), all ? (T.dest ? 'Lead Nilo to his mother. He only swims in the light' : 'Now home to the pier') : T.goal);
  if (T.needs) T.lanterns.forEach((_, i) => dots.push(i < w.lit.length)); else if (T.where.length > 1) T.where.forEach((_, i) => dots.push(i < w.got.length)); $('#dots').innerHTML = dots.map(d => `<i class="${d ? 'on' : ''}"></i>`).join('');
}
function toast(text, ms = 3200) { const t = $('#toast'); say(t, text); t.className = 'on'; clearTimeout(toast.off); toast.off = setTimeout(() => { t.className = ''; }, ms); }
function notice() { // something new in the shared world
  const w = state().world, T = TRIPS[w.trip]; if (G.phase !== 'sail' || w.phase !== 'sail' || w.trip !== G.trip) return;
  while (G.got < w.got.length) { const i = G.got++; play('chime', 0.4, 1.15); play(VOICE[T.kind], 0.5); navigator.vibrate?.(25);
    if (T.kind === 'whale') { if (G.job === 'boat') G.whale = { ...mapOf(w.trip).spots[0], h: Math.atan2(G.boat.x - mapOf(w.trip).spots[0].x, G.boat.z - mapOf(w.trip).spots[0].z), v: 0 }; toast(G.job === 'light' ? 'Nilo is with you. Keep the light on him' : 'Nilo follows you, as long as it is light'); }
    else { scene.board(T.kind, i); toast(allIn(w) ? { duck: 'Pip is aboard', otter: 'There you are. Both of you', cat: 'Biscuit is aboard. She is purring', star: 'All three pieces. They fit', tortoise: 'Odo is aboard. He wants to row too' }[T.kind] : { otter: 'One otter is aboard. Where is the other?', star: `Piece ${w.got.length} of 3. It says thank you` }[T.kind]); } goal(); }
  while (G.lit < w.lit.length) { G.lit++; play('chime', 0.35, 0.9 + G.lit * 0.12); toast(T.needs && w.lit.length < T.lanterns.length ? `Lantern ${w.lit.length} of 3 is awake` : T.needs ? 'All three are awake. Odo can see the way' : 'A sea lantern woke up. It stays on for you', 2600); goal(); }
}

// ---- one thumb
const touch = { id: null, x: 0, y: 0, x0: 0, y0: 0, t: 0, far: 0 }, keys = new Set(), view = $('#view');
const drop = () => { touch.id = null; show($('#stick'), false); };
view.addEventListener('pointerdown', e => { if (touch.id !== null || G.phase !== 'sail') return; try { view.setPointerCapture(e.pointerId); } catch {} Object.assign(touch, { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), far: 0 }); });
view.addEventListener('pointermove', e => {
  if (e.pointerId !== touch.id) return; const dx = e.clientX - touch.x; touch.x = e.clientX; touch.y = e.clientY; touch.far = Math.max(touch.far, Math.hypot(touch.x - touch.x0, touch.y - touch.y0));
  if (G.job === 'light') { G.light.want -= dx / clamp(innerWidth, 320, 700) * 2; G.used += Math.abs(dx) / 200; }
  else if (touch.far > 8) { const d = Math.hypot(touch.x - touch.x0, touch.y - touch.y0), k = Math.max(1, d / 62); if (k > 1.5) { touch.x0 += (touch.x - touch.x0) * (1 - 1.5 / k); touch.y0 += (touch.y - touch.y0) * (1 - 1.5 / k); } const s = $('#stick'); s.style.left = touch.x0 + 'px'; s.style.top = touch.y0 + 'px'; s.firstChild.style.transform = `translate(${(touch.x - touch.x0) / k}px,${(touch.y - touch.y0) / k}px)`; show(s, true); }
});
const lift = e => { if (e.pointerId !== touch.id) return; if (touch.far < 10 && performance.now() - touch.t < 350) wave(); drop(); };
view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', e => { if (e.pointerId === touch.id) drop(); });
function wave() { if (G.phase !== 'sail' || trouble()) return; G.n++; signal(G.job); if (!solo) session.tell(); } // a short tap: hello
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; keys.add(e.key.toLowerCase()); if (e.key === ' ' && G.phase === 'sail' && !e.repeat) { wave(); e.preventDefault(); } if (e.key.startsWith('Arrow') && G.phase === 'sail') e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => { keys.clear(); drop(); });
const key = (...k) => k.some(q => keys.has(q)) ? 1 : 0;
function steering() { // where the thumb points, seen from the camera
  let x = key('arrowright', 'd') - key('arrowleft', 'a'), y = key('arrowup', 'w') - key('arrowdown', 's'), power = 1;
  if (touch.id !== null && touch.far > 8) { x = touch.x - touch.x0; y = touch.y0 - touch.y; const d = Math.hypot(x, y); if (d < 8) return null; power = clamp((d - 4) / 50, 0.25, 1); } else if (!x && !y) return null; else if (x && !y) y = 0.35;
  return { h: scene.yaw - Math.atan2(x, y), power };
}

// ---- every moment
const trouble = () => (solo ? '' : session.trouble);
let last = performance.now(), T = 0, botThinks = 0, botSteer = null, turning = 0;
function tick(now) {
  requestAnimationFrame(tick); const real = (now - last) / 1000, dt = Math.min(0.05, real); last = now; T += dt; step(dt, now); scene.watchSpeed(real); breathe(T);
}
function step(dt, now) {
  const c = state(), bad = c ? trouble() : ''; let mode = 'menu', waking = G.hold.map(h => h / WAKE), look;
  if (playing && c) {
    const paused = !!bad; show($('#pause'), paused); if (paused) { say($('#why'), bad); say($('#whymore'), bad.includes('left') ? 'The boat is safe in the harbour.' : bad.includes('full') ? 'Two friends are already playing here.' : 'The sea waits. You go on where you were.'); say($('#leave'), /left|full/.test(bad) ? 'Back to the start' : 'Leave the game'); drop(); }
    if (!paused) { follow(); if (!$('#page').hidden) button(); }
    if (G.phase !== 'menu') mode = G.phase; show($('#hud'), G.phase === 'sail' && !G.busy);
    const w = c.world, map = mapOf(G.trip), here = w.trip === G.trip, sailing = G.phase === 'sail' && w.phase === 'sail' && here && !paused && !G.busy;
    if (sailing) {
      notice(); const L = G.light, b = G.boat, them = solo ? null : G.glide.at(now), was = b.h, see = (solo || G.auto) && { w, map, boat: b, whale: G.whale, seen: scene.seen, light: L.a };
      if (G.job === 'light') { const k = key('arrowleft', 'a') - key('arrowright', 'd'); if (k) { L.want += k * dt * 1.1; G.used += dt; } G.auto?.light(L, see, dt); stepLight(L, dt); }
      else if (solo) { friend.light(L, see, dt); stepLight(L, dt); } else if (them?.job === 'light') { const a = Math.atan2(them.s, them.c); L.a = L.want = a; }
      if (G.job === 'boat' || solo) {
        const bot = G.job === 'boat' ? G.auto : friend; let s; if (!bot) { s = steering(); if (s) G.used += dt * 0.35; } else { if ((botThinks -= dt) < 0) { botThinks = 0.12; botSteer = bot.steer(see); } s = botSteer; }
        const hit = stepBoat(b, s, map.rocks, dt); turning += (clamp((b.h - was) / Math.max(dt, 1e-3), -2, 2) - turning) * Math.min(1, dt * 6);
        if (hit) { scene.bump(hit); scene.splash(b.x + Math.sin(b.h) * 1.6, b.z + Math.cos(b.h) * 1.6); play('bump', clamp(hit / 7, 0.2, 0.6)); navigator.vibrate?.(30); if (T - G.warned > 0.8) { G.warned = T; G.job === 'boat' ? act({ bump: 1 }) : 0; } }
        if (G.whale) stepWhale(G.whale, b, litAt(Math.sin(L.a), Math.cos(L.a), G.whale.x, G.whale.z), dt);
      } else if (them?.job === 'boat') { const h = Math.atan2(them.s, them.c); turning += (clamp(Math.atan2(Math.sin(h - b.h), Math.cos(h - b.h)) / Math.max(dt, 1e-3), -2, 2) - turning) * Math.min(1, dt * 4); Object.assign(b, { x: them.x, z: them.z, h, v: them.v }); if (them.wx !== undefined && w.got.length) G.whale = { x: them.wx, z: them.wz, h: Math.atan2(them.ws, them.wc), v: 0 }; }
      const s = Math.sin(L.a), cs = Math.cos(L.a), as = (job, a) => { if (G.job === job) act(a); else if (solo) solo.change(q => apply(q, { t: G.trip, ...a }, 1 - solo.seat)); };
      if (G.job === 'light' || solo) map.lanterns.forEach((p, i) => { if (w.lit.includes(i)) { G.hold[i] = 0; return; } const on = litAt(s, cs, p.x, p.z) > 0.5; G.hold[i] = clamp(G.hold[i] + (on ? dt : -dt * 1.5), 0, WAKE); if (G.hold[i] >= WAKE) once('l' + i, () => as('light', { lamp: i })); });
      if (G.job === 'boat' || solo) {
        map.spots.forEach((p, i) => { if (w.got.includes(i) || Math.hypot(p.x - b.x, p.z - b.z) > REACH) return; if (Math.max(litAt(s, cs, p.x, p.z), scene.seen.spots[i] ?? 0) < 0.3) return; if (!lanternsReady(w)) { if (T - (G.told ?? -99) > 7) { G.told = T; toast('Odo looks at the dark lanterns. “Those used to be on,” he says', 4500); } return; } once('p' + i, () => as('boat', { pick: i })); });
        const d = map.dest, there = d ? G.whale && Math.hypot(G.whale.x - d.x, G.whale.z - d.z) < 9 : Math.hypot(b.x - BAY.dock.x, b.z - BAY.dock.z) < 5; if (allIn(w) && there) once('home', () => as('boat', { home: 1 }));
      }
      const all = allIn(w), way = $('#way'); show(way, G.job === 'boat' && all && !map.dest); if (!way.hidden) way.style.transform = `rotate(${(scene.yaw - Math.atan2(BAY.dock.x - b.x, BAY.dock.z - b.z)) * 57.3}deg)`;
      const hint = $('#hint'); if (G.used < 1.6 && T > 0) say(hint, G.job === 'boat' ? (G.trip < 2 ? 'Hold and pull to steer. A short tap rings the bell' : 'Hold and pull to steer') : G.trip < 2 ? 'Slide left and right to turn the light. The music notes show who is calling' : 'Slide left and right to turn the light'); hint.classList.toggle('on', G.used < 1.6);
      if (T - G.saved > 0.5) { G.saved = T; memo.set('me', { t: G.trip, id: c.id, boat: b, light: L, whale: G.whale }); }
    }
    if (!solo && G.phase !== 'menu') c.me = mine();
  } else show($('#pause'), false);
  G.flash *= Math.exp(-dt * 2.6); G.ringing -= dt; const idle = mode === 'menu' || mode === 'end' || mode === 'story';
  scene.update(dt, { mode, job: G.job, boat: G.boat, light: idle ? Math.sin(T * 0.13) * 0.75 : G.light.a, whale: G.whale, w: c?.world.trip === G.trip ? c?.world : null, flash: G.flash, ringing: G.ringing, turning, waking, look,
    onCall: (kind, i, d) => { if (G.job === 'light') play(VOICE[kind], 0.42, kind === 'otter' && i ? 1.15 : 1); else if (d < 34) play(VOICE[kind], 0.3); },
    onSong: (big, d) => play('whale', mode === 'home' ? 0.3 : big ? (G.job === 'light' ? 0.34 : 0.3 * smooth(60, 15, d)) : 0.12, big ? 0.72 : 1.2), onGull: () => { if (Math.random() < 0.5) play('gull', 0.12); }, onPlop: d => play('plop', 0.35 * smooth(60, 10, d)), onHop: () => play('plop', 0.3, 1.3) });
}
const sent = new Map(); function once(k, fn) { const id = G.shown + k; if (T - (sent.get(id) ?? -9) < 1.2) return; sent.set(id, T); fn(); } // do not say the same thing sixty times a second while the friend's phone answers

// ---- the lobby
function menu(name) { show($('#menu'), !!name); for (const s of document.querySelectorAll('#menu section')) show(s, s.id === name); if (name) $('#menu').scrollTop = 0; show($('#quit'), playing); }
function start() { playing = true; G.shown = ''; menu(null); navigator.wakeLock?.request('screen').catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && playing) navigator.wakeLock?.request('screen').catch(() => {}); });
function stop() { if (!solo) session.leave(); solo = friend = null; playing = false; G.phase = 'menu'; G.shown = ''; G.busy = false; G.whale = null; drop(); scene.ashore(); scene.setHome(best()); document.body.classList.remove('reading'); clearTimeout(page.later); for (const s of ['#hud', '#page', '#pause']) show($(s), false); menu('home'); }
$('#friend').onclick = () => { session.host(); const q = qrcode(0, 'M'); q.addData(session.link); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); say($('#mycode'), session.code); menu('invite'); };
$('#solo').onclick = () => { solo = make({ seat: 0, id: 'alone', peer: 'friend' }); start(); };
$('#share').onclick = async () => { if (!navigator.share) return copy(); try { await navigator.share({ title: 'The Little Lighthouse', text: 'Someone is lost at sea tonight. Will you help me?', url: session.link }); } catch {} };
async function copy() { try { await navigator.clipboard.writeText(session.link); say($('#line'), 'Copied. Now paste it to your friend'); } catch { say($('#line'), session.link); } copy.until = performance.now() + 4000; }
$('#copy').onclick = copy; $('#leave').onclick = stop; for (const b of document.querySelectorAll('.back')) b.onclick = stop;
$('#quit').onclick = () => { if (!solo && !$('#pause').hidden) return stop(); if (T - turned < 3) { turned = 0; return stop(); } turned = T; show($('#hud'), true); toast('Tap the cross again to leave', 2600); };
$('#enter').onsubmit = e => { e.preventDefault(); $('#code').blur(); if (!session.join($('#code').value)) say($('#homeline'), 'A code has six letters and numbers'); else { say($('#homeline'), ''); coming(); } };
function coming() { menu('join'); show($('#accept'), false); } let invited = null;
$('#accept').onclick = () => { session.join(invited); coming(); };
setInterval(() => { // lobby: the game starts when both are here
  if (playing || !session.state) return; const t = session.trouble; if (!t) return start(); if (performance.now() > (copy.until ?? 0)) say($('#line'), t === 'Waiting for your friend' ? 'Waiting for your friend' : t); say($('#joinline'), t === 'Waiting for your friend' ? 'Looking for your friend' : t);
}, 150);
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock); addEventListener('pointerup', unlock);
const sounds = $('#sound'); sounds.setAttribute('aria-pressed', !isQuiet()); sounds.onclick = () => { mute(!isQuiet()); sounds.setAttribute('aria-pressed', !isQuiet()); };

const heard = loadSounds(); scene = await makeScene(view); scene.setHome(best());
const from = session.arrive(); if (from === 'back') { start(); } else if (from) { invited = from; menu('join'); show($('#accept'), true); } else menu('home');
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.game = { G, session, scene, step, state, stop, Friend, get solo() { return solo; }, get trouble() { return trouble(); } };
last = performance.now(); requestAnimationFrame(tick); setTimeout(() => $('#load').classList.add('done'), 150); await heard;
