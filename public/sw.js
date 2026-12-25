// Lets the installed app open without a connection. Scores are never cached here.
const CACHE='on-now-v1';
const SHELL=['/','/styles.css','/app.js','/leagues.js','/manifest.webmanifest','/icon-192.png'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));
});
// network first, so updates show up right away; the saved copy is only for offline
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==location.origin||!SHELL.includes(url.pathname))return;
  e.respondWith(fetch(e.request).then(r=>{
    if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(url.pathname,copy))}
    return r;
  }).catch(()=>caches.match(url.pathname)));
});
