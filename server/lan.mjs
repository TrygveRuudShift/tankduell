/**
 * Play on your own Wi-Fi, no internet needed:
 *   npm start            then open the printed address on both devices
 *   PORT=9000 npm start  if 3000 is taken
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';
import { LanRooms, lanUrls } from './lan-core.mjs';

const ROOT = fileURLToPath(new URL('../dist', import.meta.url)), PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
if (!existsSync(join(ROOT, 'index.html'))) { console.error('The game has not been built yet. Run: npm run build'); process.exit(1); }

const rooms = new LanRooms(() => PORT);
const http = createServer((req, res) => {
  let path; try { path = decodeURIComponent(String(req.url).split('?')[0]); } catch { path = ''; }
  if (path[0] !== '/' || path.includes('\0')) { res.writeHead(400).end(); return; }
  if (path === '/lan/info') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(rooms.info())); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let file = normalize(join(ROOT, path));
  if (file !== ROOT && !file.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { if (extname(path)) { res.writeHead(404).end(); return; } file = join(ROOT, 'index.html'); }
  const hashed = /\/assets\//.test(path);
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size, 'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache' });
  if (req.method === 'HEAD') res.end(); else createReadStream(file).pipe(res);
});
rooms.attach(http);
http.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Try: PORT=${PORT + 1} npm start` : e.message); process.exit(1); });
http.listen(PORT, '0.0.0.0', () => {
  const urls = lanUrls(PORT);
  console.log('\n  TANKDUELL is running on your network.\n');
  if (!urls.length) { console.log(`  Open http://localhost:${PORT}\n  No Wi-Fi or cable network was found, so only this computer can play.\n`); return; }
  const q = qrcode(0, 'L'); q.addData(urls[0]); q.make();
  // Two modules per character row, so the code stays square in a terminal.
  const n = q.getModuleCount(), on = (r, c) => r >= 0 && c >= 0 && r < n && c < n && q.isDark(r, c);
  for (let r = -2; r < n + 2; r += 2) { let line = '  '; for (let c = -2; c < n + 2; c++) line += on(r, c) ? (on(r + 1, c) ? ' ' : '▄') : on(r + 1, c) ? '▀' : '█'; console.log(line); }
  console.log(`\n  On your phone:     ${urls[0]}   (or scan the code)`);
  for (const u of urls.slice(1)) console.log(`                     ${u}`);
  console.log(`  On this computer:  http://localhost:${PORT}\n\n  Both devices must be on the same Wi-Fi. Press Ctrl+C to stop.\n`);
});
