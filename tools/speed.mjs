// How smoothly it runs with the processor slowed down six times: node tools/speed.mjs (needs serve.mjs on 5240)
import { start, sleep } from './phones.mjs'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path';
const b = await start(9950, mkdtempSync(path.join(tmpdir(), 'speed-')));
const frames = 'new Promise(r=>{const o=[];let l=performance.now();const f=t=>{o.push(t-l);l=t;o.length<=180?requestAnimationFrame(f):r(o.slice(1))};requestAnimationFrame(f)})';
try {
  const p = await b.phone('http://localhost:5240/', { dpr: 3 }); await p.until('!!window.game'); console.log(await p.run("(()=>{const g=document.createElement('canvas').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e.UNMASKED_RENDERER_WEBGL)})()"));
  await p.run('document.querySelector("#solo").click()');
  for (const slow of [1, 6]) { await p.s('Emulation.setCPUThrottlingRate', { rate: slow }); for (const trip of [0, 5]) for (const first of [0, 1]) {
    await p.run(`game.solo.change(w=>Object.assign(w,{trip:${trip},first:${first},phase:'sail',got:[],lit:[],ok:[false,false]}))`); await sleep(2500); const l = (await p.run(frames)).sort((a, c) => a - c), i = await p.run('(()=>{const r=game.scene.gl.info.render;return [game.G.job,r.calls,r.triangles,game.scene.level]})()');
    console.log(`slowed ${slow}x, night ${trip + 1}, ${i[0]}: middle ${l[90].toFixed(1)} ms, slowest 1 in 20 ${l[171].toFixed(1)} ms, ${i[1]} draws, ${i[2]} triangles, quality step ${i[3]}`); } }
  if (p.logs.length) console.log(p.logs.slice(0, 3));
} finally { await b.stop(); }
