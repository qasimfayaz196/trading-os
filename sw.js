// Keeps a copy of the site so it opens offline. Online visits always get the newest files.
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||!(u.origin===location.origin||/gstatic\.com$|googleapis\.com$/.test(u.hostname)&&!u.hostname.startsWith('firestore'))) return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open('tos').then(x=>x.put(e.request,c));return r})
    .catch(()=>caches.match(e.request,{ignoreSearch:u.origin===location.origin})));
});
