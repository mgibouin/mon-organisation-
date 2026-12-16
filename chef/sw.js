const CACHE="chef-app-v7";
const ASSETS=["./","./index.html","./style.css?v=7","./recipes.js?v=7","./creator.js?v=7","./language.js?v=7","./compose.js?v=7","./nutrition.js?v=7","./app.js?v=7","./food-inspiration.webp","./manifest.webmanifest","./chef-icon.svg","./chef-192.png","./chef-512.png","./apple-touch-icon.png","./favicon.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("chef-app-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{let r=e.request;if(r.method!=="GET"||!r.url.startsWith(self.registration.scope))return;if(r.mode==="navigate"){e.respondWith(fetch(r).then(res=>{if(res.ok){let copy=res.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put("./index.html",copy)))}return res}).catch(()=>caches.match("./index.html")));return}
 e.respondWith(caches.match(r).then(hit=>hit||fetch(r)));
});
