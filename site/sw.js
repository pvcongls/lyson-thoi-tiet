// Cho trang chạy như ứng dụng: luôn lấy bản mới từ mạng, mất mạng thì dùng bản đã lưu gần nhất.
const C='lyson-v2',KEEP=['./','manifest.webmanifest','icon-192.png','cfg.js?v=3','model.js?v=17'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(KEEP)).catch(()=>{}))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin||/admin/.test(u.pathname))return;
 const key=/\/data\//.test(u.pathname)?u.origin+u.pathname:r; // số liệu: chỉ giữ bản mới nhất
 e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(key,cp))}return res})
  .catch(()=>caches.match(key).then(m=>m||(r.mode==='navigate'?caches.match('./'):undefined)).then(m=>m||Response.error())));
});
