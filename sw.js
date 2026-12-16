const C='finanze-t2',F=['./','index.html','stile.css','app.js','lettori.js','pdf.min.js','pdf.worker.min.js','manifest.webmanifest','icona.svg','icona-192.png','icona-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x.startsWith('finanze-')).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// prima la rete, poi la copia salvata: cosi gli aggiornamenti arrivano e l'app funziona anche senza connessione
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(e.request,x))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
