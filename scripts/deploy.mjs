/**
 * From a fresh checkout to a live game: `npm run deploy`.
 * Signs in to Firebase and picks the project the first time, then builds and publishes the game and the Firestore rules.
 * Anything after `--` is passed on, for example `npm run deploy -- --only hosting`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const firebase = (...args) => {
  const r = spawnSync('npx', ['--yes', 'firebase-tools@16', ...args], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
if (!existsSync('node_modules')) { console.error('Run `npm install` first.'); process.exit(1); }
firebase('login');
if (!existsSync('.firebaserc')) { console.log('\nWhich Firebase project should host the game? The choice is kept in .firebaserc, which is fine to commit.\n'); firebase('use', '--add'); }
firebase('deploy', ...process.argv.slice(2));
