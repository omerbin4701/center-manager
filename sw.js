/* sw.js — تخزين نسخة من صفحات البرنامج على الجهاز عشان يفتح بدون نت */
var CACHE = 'ctr-v8';
var FILES = [
  './', './index.html', './students.html', './groups.html', './scan.html',
  './cards.html', './settings.html', './money.html', './reports.html', './parent.html', './app.css', './config.js', './core.js', './store.js', './nav.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { if (k !== CACHE) return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var url = e.request.url;
  /* طلبات السيرفر (Apps Script) ماتتخزنش أبدًا */
  if (url.indexOf('script.google.com') >= 0 || url.indexOf('script.googleusercontent.com') >= 0) return;
  if (url.indexOf('/api') >= 0) return;
  if (e.request.method !== 'GET') return;

  var isPage = e.request.mode === 'navigate' || /\.html($|\?)/.test(url) || /\/$/.test(url);

  if (isPage) {
    /* الصفحات: الشبكة الأول (عشان التحديثات توصل فورًا) والكاش لو مفيش نت */
    e.respondWith(
      fetch(e.request).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match('./index.html');
        });
      })
    );
    return;
  }

  /* الملفات الثابتة: الكاش الأول مع تحديث في الخلفية */
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(e.request).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
