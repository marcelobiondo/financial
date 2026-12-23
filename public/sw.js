// No private financial data is cached. A fresh authenticated connection is required.
const CACHE='financial-static-v1';
self.addEventListener('install',event=>{event.waitUntil(self.skipWaiting())});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const c of await caches.keys())if(c.startsWith('financial-static-')&&c!==CACHE)await caches.delete(c);await self.clients.claim()})())});
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(event.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Financial</title><body style="font-family:system-ui;background:#161616;color:white;padding:24px"><h1>Financial</h1><p>Você está sem conexão. Reconecte para acessar suas finanças.</p><button onclick="location.reload()">Tentar novamente</button></body>',{headers:{'content-type':'text/html; charset=utf-8'}})));return}
 if(u.pathname.startsWith('/assets/')||/^\/icon-\d+\.png$/.test(u.pathname))event.respondWith((async()=>{const c=await caches.open(CACHE),hit=await c.match(event.request);if(hit)return hit;const r=await fetch(event.request);if(r.ok&&!r.redirected)await c.put(event.request,r.clone());return r;})());
});

// A push must always be user-visible. Payloads never execute code.
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const title=typeof data.title==='string'?data.title:'Financial';
 const body=typeof data.body==='string'?data.body:'Você tem um novo lembrete.';
 let url='/';try{const u=new URL(data.url||'/',self.location.origin);if(u.origin===self.location.origin)url=u.pathname+u.search}catch{}
 event.waitUntil(self.registration.showNotification(title,{body,icon:'/icon-192.png',badge:'/icon-192.png',tag:typeof data.tag==='string'?data.tag:'notification',data:{url}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  let url=new URL('/',self.location.origin);try{const candidate=new URL(event.notification.data?.url||'/',self.location.origin);if(candidate.origin===self.location.origin)url=candidate}catch{}
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const current=windows.find(c=>new URL(c.url).origin===self.location.origin);
  if(current){if(current.url!==url.href)await current.navigate(url.href);return current.focus()}
  return self.clients.openWindow(url.href)
 })());
});
