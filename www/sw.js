const V='jim-shell-v-ios-00bae4d',SHELL=['./','index.html','demo.html','app.js','manifest.json','icon-192.png','icon-512.png','apple-touch-icon.png','demo.js','src/data/install.js','src/data/backend.js','src/data/foodSearch.js','src/data/browser-entry.js','src/data/jim-data.js','src/data/keys.js','src/data/mapSheet.js','src/data/repository.js','src/data/supabaseClient.js','native.js'];
// Precache from the network, not from HTTP cache. GitHub Pages sends max-age=600, and
// cache.addAll would store that stale copy under the new name.
async function putFresh(cache,url){
  const res=await fetch(new Request(url,{cache:'reload'}));
  if(!res||!res.ok)throw new Error(url);
  await cache.put(url,res);
}
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(V).then(cache=>Promise.all(SHELL.map(url=>putFresh(cache,url)))));
  self.skipWaiting();
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    const keys=await caches.keys();
    const hadOld=keys.some(k=>k.indexOf('jim-shell-')===0&&k!==V);
    await Promise.all(keys.filter(k=>k!==V).map(k=>caches.delete(k)));
    await self.clients.claim();
    // The open page was painted by the previous shell. Navigate only after this
    // activate handler finishes: waiting on the navigation here deadlocks, because
    // the new document cannot be fetched until activation completes.
    if(!hadOld)return;
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of windows){
      if(client.navigate)client.navigate(client.url).catch(()=>{});
    }
  })());
});
function shellToken(text){const m=/jim-shell-v-ios-[0-9a-f]{7}|jim-shell-v\d+/.exec(text||'');return m?m[0]:''}
// Cache-first so the app still opens offline. The refresh uses cache:'reload' so the
// 10-minute GitHub Pages header cannot keep serving the previous shell.
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.endsWith('/jim-ver')){e.respondWith(new Response(V,{headers:{'content-type':'text/plain','cache-control':'no-store'}}));return}
  const isApp=/\/app\.js$/.test(u.pathname)||u.pathname.endsWith('app.js');
  e.respondWith(caches.open(V).then(async cache=>{
    const hit=await cache.match(e.request,{ignoreSearch:true});
    const fresh=fetch(new Request(e.request.url,{cache:'reload'})).then(async res=>{
      if(!res||!res.ok)return res;
      if(isApp){
        const next=await res.clone().text();
        const token=shellToken(next);
        await cache.put(e.request,res.clone());
        if(token&&token!==V){
          const clients=await self.clients.matchAll({type:'window'});
          for(const client of clients)client.postMessage({type:'shell-updated',version:token});
        }
        return res;
      }
      await cache.put(e.request,res.clone());
      return res;
    }).catch(()=>hit||null);
    if(hit)return hit;
    const res=await fresh;
    if(res)return res;
    return new Response('Offline',{status:503,headers:{'content-type':'text/plain'}});
  }));
});
