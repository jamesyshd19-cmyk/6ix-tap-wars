import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { precomputeMap } from './scripts/precompute-map.js'

// Precache only build outputs. Supabase requests always go directly to the server.
export default defineConfig({
  plugins: [precomputeMap(), {
    name: 'offline-pitch',
    generateBundle(_, bundle) {
      const urls = ['/index.html', '/crown.svg', ...Object.keys(bundle)
        .filter(name => name.startsWith('assets/')).map(name => '/' + name)]
      const version = createHash('sha256').update(urls.join('|')).update(readFileSync('index.html')).update(readFileSync('public/crown.svg')).digest('hex').slice(0, 12)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const CACHE = '6ix-pitch-${version}';
const ASSETS = ${JSON.stringify(urls)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names
    .filter(name => name.startsWith('6ix-pitch-') && name !== CACHE)
    .map(name => caches.delete(name)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname)) {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
  } else if (ASSETS.includes(url.pathname)) {
    event.respondWith(caches.match(request).then(hit => hit || fetch(request)));
  }
});
` })
    },
  }],
})
