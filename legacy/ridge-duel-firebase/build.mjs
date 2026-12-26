// Builds public/classic/index.html: the Ridge Duel page with its connect() swapped for the Firestore one.
// Usage: node legacy/ridge-duel-firebase/build.mjs [path/to/ridge-duel.html]
// With no path it starts from site/worker/assets/index.html, which holds the same game.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = new URL('.', import.meta.url);
const source = process.argv[2] || fileURLToPath(new URL('../../site/worker/assets/index.html', here));
let html = readFileSync(source, 'utf8');

function swap(from, to, what) {
  const count = typeof from === 'string' ? html.split(from).length - 1 : (html.match(new RegExp(from.source, from.flags + 'g')) || []).length;
  if (count !== 1) throw new Error(`Expected one ${what} in ${source}, found ${count}. The game changed here; update build.mjs.`);
  html = html.replace(from, () => to);
}

const firestoreConnect = readFileSync(new URL('connect.js', here), 'utf8').replace(/^[\s\S]*?(?=async function connect\(\))/, '');
swap(/async function connect\(\) \{\n[\s\S]*?\n\}\n(?=function start\()/, firestoreConnect.trimEnd() + '\n', 'connect() function');

// Wording that only makes sense inside Claude.
swap("'Open this page signed in to Claude to take a seat. You can still play the computer or a friend on this device.'",
     "'The game could not reach its server. Reload the page to try again. You can still play the computer or a friend on this device.'", 'offline message');
swap("'You have a seat. Share this page with your friend and invite them by email as an Editor, so they can take the other seat. The game starts when they join.'",
     "'You have a seat. Send your friend the invite link at the top of the page. The game starts when they take the other seat.'", 'waiting message');
swap('<meta name="claude:search" ', '<meta name="description" ', 'claude:search tag');

const out = new URL('../../public/classic/', here);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('index.html', out), html);
console.log(`Wrote public/classic/index.html (${Buffer.byteLength(html)} bytes) from ${source}`);
