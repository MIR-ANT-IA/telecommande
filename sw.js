// Notifications de JARVIS et ouverture sans internet. Aucun message n'est gardé ici.
'use strict';
const COFFRET='jarvis-1',PAGES=['./','index.html','app.js','qr.js','manifest.webmanifest','icone-180.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(COFFRET).then(c=>c.addAll(PAGES.map(p=>new Request(p,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(async r=>{if(r.ok)(await caches.open(COFFRET)).put(e.request,r.clone());return r}).catch(async()=>await caches.match(e.request,{ignoreSearch:true})||Response.error()))});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}
  e.waitUntil(self.registration.showNotification(String(d.titre||'JARVIS'),{body:String(d.texte||'Ouvre JARVIS pour voir.'),icon:'icone-180.png'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>L[0]?L[0].focus():self.clients.openWindow('./')))});
