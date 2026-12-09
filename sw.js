// sw.js — ทำให้ติดตั้งเกมเป็นแอปได้ และเปิดเร็วขึ้นในครั้งต่อไป
// ไฟล์เกม (html/js/css): ใช้ของใหม่จากเว็บก่อนเสมอ ถ้าเน็ตหลุดค่อยใช้ของที่เก็บไว้
// โมเดล 3 มิติ ไอคอน และไลบรารีจาก CDN: ใช้ของที่เก็บไว้ (ไฟล์ไม่เปลี่ยน)
// ข้อมูลเกมจาก Firebase ไม่ผ่านไฟล์นี้
const CACHE = 'kitchen-v2'; // เปลี่ยนเลขเมื่อไอคอนหรือไฟล์ใน assets เปลี่ยน เพื่อให้เครื่องที่ติดตั้งแล้วโหลดของใหม่
const CORE = ['./', './index.html', './style.css', './common.js', './engine.js', './kitchen3d.js', './assets.js', './host.js', './tourney.js', './fb.js', './firebase-config.js', './manifest.webmanifest', './icons/icon-192.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => null)))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const STATIC_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && !STATIC_HOSTS.includes(url.hostname)) return; // Firebase และอื่น ๆ ไม่ยุ่ง
  const cacheFirst = !same || /\/(assets|icons)\//.test(url.pathname);
  if (cacheFirst) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
  } else {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html'))));
  }
});
