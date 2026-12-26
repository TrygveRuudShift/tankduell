/**
 * Renders the menu artwork into public/art. Needs the dev server (`npm run dev`) and Playwright.
 *   node scripts/make-art.mjs            everything
 *   node scripts/make-art.mjs weapons mode-duel    only these
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../public/art/', import.meta.url).pathname, base = process.env.DEV_URL ?? 'http://localhost:5173';
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async () => { const p = await b.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 }); p.on('pageerror', e => console.error('ERROR', e.message)); await p.goto(`${base}/dev/art.html`); await p.waitForFunction('window.ready===true', null, { timeout: 60000 }); return p; };
const first = await open(), all = await first.evaluate('art.list'), want = process.argv.slice(2);
const jobs = want.length ? all.filter(n => want.some(w => n === w || (w.endsWith('*') && n.startsWith(w.slice(0, -1))))) : all;
const work = async (p) => { while (jobs.length) { const n = jobs.shift(), t = Date.now(); try { for (const f of await p.evaluate(k => art.run(k), n)) { const d = f.url.startsWith('data:') ? Buffer.from(f.url.split(',')[1], 'base64') : f.url; writeFileSync(join(out, f.file), d); console.log(f.file, Math.round(d.length / 1024) + ' kB', ((Date.now() - t) / 1000).toFixed(1) + ' s'); } } catch (e) { console.error(n, 'FAILED', e.message.split('\n')[0]); } } };
const pages = [first]; while (pages.length < Math.min(4, jobs.length)) pages.push(await open());
await Promise.all(pages.map(work));
await b.close();
