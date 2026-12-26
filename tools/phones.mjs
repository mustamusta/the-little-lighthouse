// tiny driver: starts its own headless browser with a throwaway profile, opens "phones" that share nothing
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const EXE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(f => fs.existsSync(f));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function start(port, dir) {
  const proc = spawn(EXE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', 'about:blank'], { stdio: 'ignore' });
  let info; for (let i = 0; i < 60 && !info; i++) { await sleep(250); try { info = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch {} }
  const ws = new WebSocket(info.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let id = 0; const wait = new Map(), hear = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); } else hear.get(m.sessionId)?.(m); };
  const send = (method, params = {}, sessionId) => new Promise((a, b) => { wait.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  return {
    async phone(url, { w = 390, h = 844, dpr = 2, touch = true } = {}) {
      const { browserContextId } = await send('Target.createBrowserContext'), { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), s = (m, p) => send(m, p, sessionId), logs = [];
      hear.set(sessionId, m => { if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ' ' + m.params.args.map(a => a.value ?? a.description).join(' ')); });
      await s('Runtime.enable'); await s('Page.enable'); await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: touch }); if (touch) await s('Emulation.setTouchEmulationEnabled', { enabled: true });
      await s('Page.navigate', { url });
      const p = { logs, s, go: u => s('Page.navigate', { url: u }), reload: () => s('Page.reload'),
        async run(expression) { const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
        async until(expr, ms = 20000) { const t = Date.now(); while (Date.now() - t < ms) { try { if (await p.run(expr)) return true; } catch {} await sleep(60); } throw new Error('never happened: ' + expr); },
        async shot(file, q = 88) { const { data } = await s('Page.captureScreenshot', { format: 'jpeg', quality: q }); fs.writeFileSync(file, Buffer.from(data, 'base64')); },
        async tap(x, y) { await p.down(x, y); await p.up(); }, down: (x, y) => s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }), move: (x, y) => s('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }), up: () => s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
        close: () => send('Target.closeTarget', { targetId }) };
      return p;
    },
    async stop() { try { await send('Browser.close'); } catch {} proc.kill(); },
  };
}
