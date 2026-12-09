import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

import { cpSync, existsSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import pkg from './package.json' with { type: 'json' };

/** Receipt OCR files served from /ocr/ (own host, no CDN): Tesseract worker, LSTM cores, eng + ind data. */
const OCR_FILES: Record<string, string> = {
  'worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
  'tesseract-core-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'eng.traineddata.gz': 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  'ind.traineddata.gz': 'node_modules/@tesseract.js-data/ind/4.0.0_best_int/ind.traineddata.gz'
};
export function ocrFiles(): Plugin {
  return {
    name: 'ocr-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = req.url?.match(/^\/ocr\/([^?]+)/)?.[1];
        if (!name || !OCR_FILES[name]) return next();
        res.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        res.end(readFileSync(OCR_FILES[name]));
      });
    },
    generateBundle() {
      for (const [name, src] of Object.entries(OCR_FILES)) this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readFileSync(src) });
    }
  };
}

/**
 * The newest APK (releases/android, from npm run build:apk) goes out with every web deploy, so the
 * APK's update check keeps finding it. Not copied while building the APK itself (POPPY_APK=1).
 */
function apkRelease(): Plugin {
  return {
    name: 'apk-release',
    apply: 'build',
    closeBundle() {
      if (process.env.POPPY_APK !== '1' && existsSync('releases/android')) cpSync('releases/android', 'dist/android', { recursive: true });
    }
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    tailwindcss(),
    ocrFiles(),
    apkRelease(),
    VitePWA({
      registerType: 'prompt',
      // Own service worker (src/sw.ts): Workbox precache plus reminder push notifications.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: { globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'], globIgnores: ['ocr/**'], maximumFileSizeToCacheInBytes: 4 * 1024 * 1024 },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Poppy the Cat',
        short_name: 'Poppy the Cat',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#FBF0EE',
        theme_color: '#FBF0EE',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
    })
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'workers/**/*.test.ts'],
    setupFiles: ['tests/setup.ts']
  }
});
