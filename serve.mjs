// Shows the game on this computer: node serve.mjs [port], then open http://localhost:5240
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url)), port = Number(process.argv[2] ?? 5240), types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', webp: 'image/webp', glb: 'model/gltf-binary', mp3: 'audio/mpeg' };
http.createServer(async (q, r) => {
  const p = path.normalize(path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname))), file = p.endsWith(path.sep) ? p + 'index.html' : p;
  if (!file.startsWith(root + path.sep)) return r.writeHead(403).end();
  try { const b = await readFile(file); r.writeHead(200, { 'content-type': types[file.split('.').pop()] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(b); } catch { r.writeHead(404).end(); }
}).listen(port, '127.0.0.1');
