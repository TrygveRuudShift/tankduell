import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/lilita-one/latin-ext-400.css';
import '@fontsource-variable/nunito/wght.css';
import './ui/ui.css';
import './ui/screens.css';
import './ui/hud.css';
import { render } from 'preact';
import { audio } from './audio/audio.ts';
import { app } from './ui/app.ts';
import { Root } from './ui/root.tsx';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const splash = $('splash');
function sorry(html: string): void { splash.classList.remove('off'); splash.querySelector('img')?.remove(); splash.querySelector('span')!.innerHTML = html; }

async function start(): Promise<void> {
  const probe = document.createElement('canvas');
  if (!probe.getContext('webgl2')) { sorry('Tankduell needs WebGL 2, and this browser does not offer it.<br>Try a recent Chrome, Edge, Firefox or Safari, and make sure hardware acceleration is on.'); return; }
  // Labels are measured by the browser, so the fonts should be there first. Do not wait forever, though.
  await Promise.race([Promise.all([document.fonts.load('20px "Lilita One"'), document.fonts.load('700 16px "Nunito Variable"')]), new Promise(r => setTimeout(r, 1800))]);
  app.boot($('world'), $('c') as HTMLCanvasElement, $('labels'));
  render(<Root />, $('ui'));
  requestAnimationFrame(() => requestAnimationFrame(() => { splash.classList.add('off'); setTimeout(() => splash.classList.add('gone'), 400); }));
}
start().catch(e => { console.error(e); sorry('Something went wrong while starting the game.<br><a href="/">Try again</a>'); });

if (import.meta.env.PROD && import.meta.env.BASE_URL === '/' && 'serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
// Handy in the console and for automated checks.
Object.assign(window, { tankduell: app, tankaudio: audio });
