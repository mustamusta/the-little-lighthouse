// Are the free relays up, and how long does a message take? node tools/relays.mjs
import { openRoom, newCode } from '../net.js';
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
const code = newCode(), took = [], sleep = ms => new Promise(r => setTimeout(r, ms));
const A = openRoom('relay-check', code, 0, () => {}), B = openRoom('relay-check', code, 1, m => took.push(performance.now() - m.t));
for (let i = 0; i < 50 && !(A.online && B.online); i++) await sleep(200);
await sleep(800); for (let i = 0; i < 20; i++) { A.send({ id: 'check', t: performance.now() }); await sleep(150); }
await sleep(1000); took.sort((a, b) => a - b); console.log(took.length ? `${took.length}/20 arrived, middle ${Math.round(took[took.length >> 1])} ms, slowest ${Math.round(took.at(-1))} ms` : 'nothing arrived: relays down or blocked');
A.close(); B.close(); process.exit(took.length ? 0 : 1);
