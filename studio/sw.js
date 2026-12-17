// Service worker: permite instalar o app e abri-lo mesmo sem internet.
// Sempre tenta a versão mais nova na rede primeiro; sem rede, usa a cópia guardada.
const CACHE = 'send-to-portfolio-v2';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/util.js', './js/icons.js', './js/db.js', './js/format.js', './js/model.js',
  './js/repo.js', './js/images.js', './js/sortable.js', './js/cropper.js', './js/preview.js', './js/ui.js',
  './icons/icon-192.png', './icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Só cuida dos arquivos do próprio app (a pasta onde ele está, ex.: /studio/).
// As imagens e o CSS do site, usados na grade e na pré-visualização, passam direto.
const SCOPE = new URL(self.registration.scope).pathname;

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(SCOPE) || url.pathname.includes('/__site/')) return;
  // Abrir o app: com internet, quem busca a página é o próprio navegador, que é quem sabe
  // mostrar a caixa de senha da pasta (um service worker não consegue). Sem internet, usa a cópia guardada.
  if (e.request.mode === 'navigate') {
    if (self.navigator.onLine !== false) return;
    e.respondWith(caches.match('./index.html').then(r => r || Response.error()));
    return;
  }
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error()))
  );
});
