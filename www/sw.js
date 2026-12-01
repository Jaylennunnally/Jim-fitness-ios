const V='jim-shell-v-ios-6443d7b',SHELL=['./','index.html','demo.html','app.js','manifest.json','icon-192.png','icon-512.png','apple-touch-icon.png','demo.js','native.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))));self.clients.claim()});
// App shell: cache-first, refresh in background. API calls (script.google.com) are never cached here –
// the app keeps the last good data in localStorage instead, so it opens instantly offline.
// /jim-ver is answered only by this worker. jim-shell-v1 has no such response, so demo.html
// will not treat that older saved copy as safe to open the sample view.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
if(u.pathname.endsWith('/jim-ver')){e.respondWith(new Response(V,{headers:{'content-type':'text/plain','cache-control':'no-store'}}));return}
e.respondWith(caches.open(V).then(c=>c.match(e.request,{ignoreSearch:true}).then(hit=>{const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>hit);return hit||net})))});
