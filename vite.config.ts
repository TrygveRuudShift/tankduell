import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

/** Changes whenever the rules of the game do. Two devices only play together when theirs match. */
function simHash(): string {
  const h = createHash('sha256');
  for (const d of ['core', 'data', 'sim', 'game']) for (const f of readdirSync(new URL(`./src/${d}/`, import.meta.url)).sort()) h.update(f).update(readFileSync(new URL(`./src/${d}/${f}`, import.meta.url), 'utf8').replace(/\r/g, ''));
  return h.digest('hex').slice(0, 10);
}

/** Wi-Fi rooms while developing, the same as `npm start` offers. */
function lan(): Plugin {
  return {
    name: 'tankduell-lan',
    apply: 'serve',
    async configureServer(server) {
      const { LanRooms } = await import('./server/lan-core.mjs');
      const rooms = new LanRooms(() => (server.httpServer?.address() as { port: number } | null)?.port ?? 5173);
      if (server.httpServer) rooms.attach(server.httpServer);
      server.middlewares.use('/lan/info', (_req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(rooms.info())); });
    },
  };
}

/** Emits sw.js with the list of built files, so the game keeps working offline once it has been opened. */
function serviceWorker(): Plugin {
  return {
    name: 'tankduell-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const art = readdirSync(new URL('./public/art/', import.meta.url)).filter(f => /\.(webp|png)$/.test(f)).map(f => `art/${f}`);
      const files = [...Object.keys(bundle).filter(f => !f.endsWith('.map') && f !== 'index.html'), 'manifest.webmanifest', ...art];
      const template = readFileSync(new URL('./src/sw.template.js', import.meta.url), 'utf8');
      const stamp = Date.now().toString(36);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('__VERSION__', JSON.stringify(stamp)).replace('__FILES__', JSON.stringify(files.map(f => '/' + f))),
      });
    },
  };
}

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __SIM_HASH__: JSON.stringify(simHash()) },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        advancedChunks: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three/ },
            { name: 'firebase', test: /node_modules[\\/](@firebase|firebase|idb)/ },
          ],
        },
      },
    },
  },
  server: { host: true, port: 5173 },
  plugins: [serviceWorker(), lan()],
});
