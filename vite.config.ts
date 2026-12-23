import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

/** Emits sw.js with the list of built files, so the game keeps working offline once it has been opened. */
function serviceWorker(): Plugin {
  return {
    name: 'tankduell-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter(f => !f.endsWith('.map') && f !== 'index.html');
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
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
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
  plugins: [serviceWorker()],
});
