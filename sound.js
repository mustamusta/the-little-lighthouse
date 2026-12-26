// Music, waves and small voices. Everything starts at the first touch, as browsers want it.
const NAMES = ['music', 'waves', 'peep', 'otter', 'meow', 'whale', 'star', 'hum', 'chime', 'bell', 'bump', 'plop', 'gull', 'glow'];
let ctx, out, song, sea = []; const bufs = {}, raw = {}; let quiet = false;
try { quiet = localStorage.getItem('lighthouse-quiet') === '1'; } catch {}
export const loadSounds = () => Promise.all(NAMES.map(async n => { try { raw[n] = await (await fetch(`sounds/${n}.mp3`)).arrayBuffer(); } catch {} })); // without a sound the game still works
export const isQuiet = () => quiet;
export function mute(on) { quiet = on; try { localStorage.setItem('lighthouse-quiet', on ? '1' : '0'); } catch {} if (out) out.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.1); }
const level = v => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; };
export async function unlock() {
  if (ctx) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); return; }
  ctx = new (window.AudioContext ?? window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = quiet ? 0 : 1; out.connect(ctx.destination); ctx.resume().catch(() => {});
  await Promise.all(Object.entries(raw).map(async ([n, b]) => { try { bufs[n] = await ctx.decodeAudioData(b); } catch {} })); 
  song = level(0); if (bufs.music) nextSong(ctx.currentTime + 0.3); song.gain.setTargetAtTime(0.34, ctx.currentTime, 2.5);
  if (bufs.waves) sea = [[0.92, 0.5], [0.71, 0.4]].map(([rate, v]) => { const s = ctx.createBufferSource(), g = level(0); s.buffer = bufs.waves; s.loop = true; s.loopStart = 0.06; s.loopEnd = s.buffer.duration - 0.06; s.playbackRate.value = rate; s.connect(g); s.start(); return { g, v }; });
}
function nextSong(at) { const s = ctx.createBufferSource(), len = bufs.music.duration; s.buffer = bufs.music; s.connect(song); s.start(at); s.onended = () => nextSong(ctx.currentTime + 2.5); return len; } // a little silence, then again
export function breathe(t) { sea.forEach((s, i) => s.g.gain.setTargetAtTime(s.v * (0.62 + 0.38 * Math.sin(t * (0.23 + i * 0.09) + i * 2)), ctx.currentTime, 0.4)); } // the waves come and go
export function play(name, volume = 1, rate = 1) { if (!ctx || !bufs[name] || document.hidden || volume < 0.01) return; const s = ctx.createBufferSource(); s.buffer = bufs[name]; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); s.connect(level(volume)); s.start(); }
document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume().catch(() => {}); });
