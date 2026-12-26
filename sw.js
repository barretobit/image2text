/* Image2Text service worker: the app opens and works without a connection.
 *
 * Three kinds of files:
 *   - The app's own files (APP_FILES): network first, so a new version shows right away.
 *     Unchanged files come back as a cheap 304. Offline, or when the network takes longer
 *     than NETWORK_PATIENCE_MS, the kept copy answers.
 *   - The packages in vendor/ (PACKAGES): downloaded once, then always answered from the
 *     device without asking the network.
 *   - The speech and translation models are not handled here. models.js saves them.
 *
 * When releasing:
 *   - Raise the number in APP_CACHE. Every device then fetches all APP_FILES again.
 *   - After changing a package in vendor/, change its version in PACKAGES. Only that
 *     package is downloaded again.
 *
 * Other apps on barretobit.github.io share the browser's cache storage, so only caches that
 * start with CACHE_PREFIX are ever deleted.
 */

const CACHE_PREFIX = 'image2text-';
const APP_CACHE = `${CACHE_PREFIX}app-v2`;
const NETWORK_PATIENCE_MS = 4000;

// GitHub Pages lets the browser reuse a file for 10 minutes. Without this, a file of the
// version before could be kept as the new one.
const PAST_BROWSER_CACHE = { cache: 'no-cache' };

const APP_FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.json',
  'js/device.js',
  'js/dictation.js',
  'js/image-cleanup.js',
  'js/image-pane.js',
  'js/install.js',
  'js/languages.js',
  'js/main.js',
  'js/models.js',
  'js/ocr.js',
  'js/offline.js',
  'js/page.js',
  'js/settings.js',
  'js/split-text.js',
  'js/translation.js',
  'js/workers/speech-worker.js',
  'js/workers/translate-worker.js',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

const PACKAGES = [
  { folder: 'tesseract', version: '7.0.0', files: ['tesseract.min.js', 'worker.min.js'] },
  { folder: 'tesseract-core', version: '7.0.0', files: [tesseractCoreFile()] },
  {
    folder: 'tessdata',
    version: '1.0.0',
    files: ['eng.traineddata.gz', 'deu.traineddata.gz', 'fra.traineddata.gz', 'ita.traineddata.gz'],
  },
  { folder: 'transformers', version: '4.3.2', files: ['transformers.min.js'] },
  {
    folder: 'onnxruntime',
    version: '1.31.0-dev.20260914-8d85527a0',
    files: ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'],
  },
];

const APP_URLS = new Set(APP_FILES.map(toUrl));

function toUrl(path) {
  return new URL(path, self.location).href;
}

function packageCache({ folder, version }) {
  return `${CACHE_PREFIX}${folder}-${version}`;
}

// Tesseract loads one of three builds, by what the browser supports. These are the checks
// Tesseract makes itself: a tiny program that only runs where the feature exists.
function tesseractCoreFile() {
  const start = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10];
  const relaxedSimd = [...start, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11];
  const simd = [...start, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11];
  if (WebAssembly.validate(new Uint8Array(relaxedSimd))) {
    return 'tesseract-core-relaxedsimd-lstm.wasm.js';
  }
  return WebAssembly.validate(new Uint8Array(simd)) ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js';
}

// ---------- Install and update ----------

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP_CACHE);
      await cache.addAll(APP_FILES.map((path) => new Request(path, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  const current = new Set([APP_CACHE, ...PACKAGES.map(packageCache)]);
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const old = names.filter((name) => name.startsWith(CACHE_PREFIX) && !current.has(name));
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

// The page asks for this on every visit. It downloads the package files that are missing,
// for example after an interrupted first visit, and tells the page whether all are there.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'save-packages') {
    return;
  }
  event.waitUntil(
    savePackages().then(
      () => event.source.postMessage({ type: 'packages', saved: true }),
      () => event.source.postMessage({ type: 'packages', saved: false }),
    ),
  );
});

async function savePackages() {
  for (const entry of PACKAGES) {
    const cache = await caches.open(packageCache(entry));
    for (const file of entry.files) {
      const url = toUrl(`vendor/${entry.folder}/${file}`);
      if (!(await cache.match(url))) {
        await cache.add(new Request(url, PAST_BROWSER_CACHE));
      }
    }
  }
}

// ---------- Answering the page ----------

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  const url = origin + pathname; // Without "?utm_source=..." and the like.
  if (request.method !== 'GET') {
    return;
  }

  const entry = PACKAGES.find(({ folder }) => url.startsWith(toUrl(`vendor/${folder}/`)));
  if (entry) {
    event.respondWith(answerFromDevice(event, url, packageCache(entry)).then(withThreads));
  } else if (APP_URLS.has(url)) {
    event.respondWith(answerFromNetwork(event, url).then(withThreads));
  }
});

async function answerFromDevice(event, url, cacheName) {
  const cache = await caches.open(cacheName);
  const kept = await cache.match(url);
  if (kept) {
    return kept;
  }
  const response = await fetch(url, PAST_BROWSER_CACHE);
  if (response.ok) {
    event.waitUntil(cache.put(url, response.clone()));
  }
  return response;
}

async function answerFromNetwork(event, url) {
  const cache = await caches.open(APP_CACHE);
  const kept = await cache.match(url);
  const download = fetch(url, PAST_BROWSER_CACHE);
  // Also keeps a slow answer, for the next visit.
  const keep = download.then((response) => (response.ok ? cache.put(url, response.clone()) : undefined));
  event.waitUntil(keep.catch(() => {}));

  const fresh = download.then((response) => (response.ok ? response : (kept ?? response)));
  if (!kept) {
    return fresh;
  }
  const patience = new Promise((resolve) => {
    setTimeout(resolve, NETWORK_PATIENCE_MS, kept);
  });
  return Promise.race([fresh.catch(() => kept), patience]);
}

// These two headers let the page use several processor cores, which makes speech recognition
// and translation about three times as fast. GitHub Pages cannot send them. Safari does not
// know "credentialless" and stays on one core.
function withThreads(response) {
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
