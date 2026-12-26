/** Runs before `npm start`: builds the game if there is no build yet, or if the source is newer. */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), out = join(root, 'dist/index.html');
const newest = p => { if (!existsSync(p)) return 0; const s = statSync(p); return s.isDirectory() ? Math.max(0, ...readdirSync(p).map(f => newest(join(p, f)))) : s.mtimeMs; };
const src = Math.max(...['src', 'public', 'index.html', 'vite.config.ts', 'package.json'].map(f => newest(join(root, f))));
if (!existsSync(out) || src > statSync(out).mtimeMs) {
  console.log('Building the game, this takes a few seconds...');
  const r = spawnSync(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit' });
  if (r.status) { console.error('The build failed. If you just downloaded the project, run `npm install` first.'); process.exit(r.status ?? 1); }
}
