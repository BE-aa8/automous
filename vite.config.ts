/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Files copied from public/ that the offline cache should hold too. */
const PUBLIC_FILES = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];

/**
 * Emits sw.js with the build's own file list, so the game (dictionary
 * included) works offline after one visit. Bundle files are content-hashed,
 * so the cache name is a hash of the list: a new build gets a new cache and
 * the old one is dropped once no tab uses it.
 */
function serviceWorker(): Plugin {
  return {
    name: 'automous-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        // Cyrillic and Vietnamese subsets are never used by the game's text, and every browser
        // with service workers reads woff2, so the .woff fallbacks can stay out.
        .filter((f) => !/cyrillic|vietnamese|\.woff$|\.map$/.test(f))
        .concat(PUBLIC_FILES)
        .sort();
      let h = 0x811c9dc5;
      for (const ch of files.join('\n')) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
      const version = h.toString(36);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource(version, files) });
    },
  };
}

function swSource(version: string, files: string[]): string {
  return `// Generated at build time by vite.config.ts. Do not edit.
const CACHE = 'automous-${version}';
const PRECACHE = ${JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')])};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('automous-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Pages: fresh when online, the cached shell when not.
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((cache) => cache.put('./', res.clone()));
          return res;
        })
        .catch(() => caches.match('./', { ignoreVary: true })),
    );
    return;
  }
  // Hashed assets never change: cache first, then the network (and keep it).
  event.respondWith(
    // ignoreVary: module scripts send Origin, the precache requests did not.
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) caches.open(CACHE).then((cache) => cache.put(req, res.clone()));
          return res;
        }),
    ),
  );
});
`;
}

export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 30000,
  },
});
