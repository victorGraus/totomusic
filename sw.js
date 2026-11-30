/* TotoMusic service worker — app shell + audio offline com Range */
const SHELL='toto-shell-v3';
const AUDIO='toto-audio-v1';
const ARTC='toto-art-v1';
const MINI='toto-mini-v1';   // miniaturas de capa do Google, guardadas como vieram
const FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];

let baixados=new Set();
let listaPronta=false;
async function carregaBaixados(){
  try{
    const c=await caches.open(AUDIO);
    const ks=await c.keys();
    baixados=new Set(ks.map(r=>{try{return new URL(r.url).pathname.replace('/__audio/','')}catch(e){return ''}}).filter(Boolean));
  }catch(e){}
  listaPronta=true;
}
carregaBaixados();
self.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.tipo==='offline'){baixados=new Set(d.ids||[]);listaPronta=true}
});

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES)).catch(()=>{}).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys()
      .then(k=>Promise.all(k.filter(n=>n!==SHELL&&n!==AUDIO&&n!==ARTC&&n!==MINI).map(n=>caches.delete(n))))
      .then(()=>self.clients.claim())
      .then(carregaBaixados)
  );
});

function rangeOf(h){
  const m=/bytes=(\d*)-(\d*)/.exec(h||'');
  if(!m)return null;
  return {start:m[1]?parseInt(m[1],10):null,end:m[2]?parseInt(m[2],10):null};
}

async function serveAudio(req,id){
  const cache=await caches.open(AUDIO);
  const hit=await cache.match(new Request('/__audio/'+id));
  if(!hit){
    baixados.delete(id);
    return fetch(req);
  }
  const type=hit.headers.get('Content-Type')||'audio/mpeg';
  const r=rangeOf(req.headers.get('Range'));
  const buf=await hit.arrayBuffer();
  const total=buf.byteLength;
  if(!r){
    return new Response(buf,{status:200,headers:{'Content-Type':type,'Content-Length':String(total),'Accept-Ranges':'bytes'}});
  }
  let start=r.start==null?0:r.start;
  let end=r.end==null?total-1:Math.min(r.end,total-1);
  if(r.start==null&&r.end!=null){start=Math.max(0,total-r.end);end=total-1}
  if(start>=total||start>end){
    return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}});
  }
  const slice=buf.slice(start,end+1);
  return new Response(slice,{status:206,headers:{
    'Content-Type':type,
    'Content-Length':String(slice.byteLength),
    'Content-Range':'bytes '+start+'-'+end+'/'+total,
    'Accept-Ranges':'bytes'
  }});
}

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  let u;
  try{u=new URL(req.url)}catch(err){return}

  // áudio do Drive
  if(u.hostname==='www.googleapis.com'&&u.pathname.indexOf('/drive/v3/files/')===0&&u.searchParams.get('alt')==='media'){
    const id=u.pathname.split('/drive/v3/files/')[1].split('/')[0];
    // IMPORTANTE: só assume a requisição quando o arquivo está mesmo no cache.
    // O Safari não consegue refazer requisição de mídia dentro do service
    // worker (TypeError: Load failed), então tudo que vai pra rede precisa
    // passar direto, sem respondWith.
    if(id&&listaPronta&&baixados.has(id)){
      e.respondWith(serveAudio(req,id));
    }
    return;
  }

  // miniatura de capa: guarda a MESMA resposta que a imagem ja pediu.
  // Nao gera nenhum pedido novo ao Google -- so evita os pedidos seguintes,
  // que e o que fazia o Google bloquear a rede inteira.
  if(u.hostname==='drive.google.com'&&u.pathname==='/thumbnail'){
    e.respondWith((async()=>{
      const c=await caches.open(MINI);
      const hit=await c.match(req,{ignoreVary:true});
      if(hit)return hit;
      try{
        const r=await fetch(req);
        if(r&&(r.ok||r.type==='opaque'))c.put(req,r.clone()).catch(()=>{});
        return r;
      }catch(err){
        return new Response('',{status:504});
      }
    })());
    return;
  }

  // listagem do Drive e qualquer outra API: sempre rede
  if(u.origin!==self.location.origin)return;

  // a página em si: rede primeiro (pra atualização chegar na hora), cache como reserva
  if(req.mode==='navigate'||u.pathname.endsWith('/')||u.pathname.endsWith('.html')){
    e.respondWith((async()=>{
      const cache=await caches.open(SHELL);
      try{
        const r=await fetch(req);
        if(r&&r.ok)cache.put(req,r.clone());
        return r;
      }catch(err){
        return (await cache.match(req,{ignoreSearch:true}))||(await cache.match('./index.html'))||new Response('offline',{status:503});
      }
    })());
    return;
  }
  // resto (ícones, manifest): cache primeiro, atualiza por trás
  e.respondWith((async()=>{
    const cache=await caches.open(SHELL);
    const hit=await cache.match(req,{ignoreSearch:true});
    const live=fetch(req).then(r=>{if(r&&r.ok)cache.put(req,r.clone());return r}).catch(()=>null);
    return hit||(await live)||new Response('offline',{status:503});
  })());
});
