/* Verified source downloads and interruptible stock-model preparation. */
const KSAssetCache = (() => {
'use strict';
const W=typeof window==='undefined'?globalThis:window, CACHE='ks-source-assets-v1';
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
async function digest(blob){return hex(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));}
// from: the address the bytes are fetched from (a second try past an old copy); they are checked and kept under url either way.
async function getBlob(url,expected,onBytes=()=>{},from=url){
 let cache=null,key=null;
 if(expected&&W.caches&&W.crypto?.subtle){try{cache=await W.caches.open(CACHE);key=new URL(url,W.KS_ASSET_BASE||W.document?.baseURI||W.location?.href);key.searchParams.set('_ksasset',expected);const hit=await cache.match(key.href);if(hit){const b=await hit.blob();if(await digest(b)===expected){onBytes(b.size);return b;}await cache.delete(key.href);}}catch{cache=null;}}
 const r=await fetch(from,{cache:'no-cache',priority:'low'});if(!r.ok)throw Error(url+' ('+r.status+')');
 const parts=[];if(r.body?.getReader){const reader=r.body.getReader();for(;;){const {done,value}=await reader.read();if(done)break;parts.push(value);onBytes(value.byteLength);}}else{const b=await r.arrayBuffer();parts.push(b);onBytes(b.byteLength);}
 const blob=new Blob(parts,{type:'text/javascript'});if(expected&&W.crypto?.subtle){const got=await digest(blob);if(got!==expected)throw Object.assign(Error('Source checksum mismatch: '+url),{sha256:got});}
 if(cache&&key)try{await cache.put(key.href,new Response(blob));for(const old of await cache.keys()){const u=new URL(old.url);if(u.origin===key.origin&&u.pathname===key.pathname&&u.href!==key.href)await cache.delete(old);}}catch{}
 return blob;
}
// Which of these files are on this device already, by their checksums. Only the names are read: the bytes are checked when a file is used (getBlob).
async function kept(assets){
 const out=new Set();if(!W.caches)return out;
 try{const cache=await W.caches.open(CACHE),base=W.KS_ASSET_BASE||W.document?.baseURI||W.location?.href,name=a=>{const u=new URL(a.url,base);u.searchParams.set('_ksasset',a.sha256);return u.href;};
  if(assets.length<4){for(const a of assets)if(await cache.match(name(a)))out.add(a.sha256);return out;}
  const have=new Set((await cache.keys()).map(r=>r.url));for(const a of assets)if(have.has(name(a)))out.add(a.sha256);}catch{}
 return out;
}
function preloadAssets({assets,concurrency=2,onProgress=()=>{},fetchAsset=getBlob}){
 const unique=new Map();for(const a of assets||[])if(a?.url&&/^[a-f0-9]{64}$/.test(a.sha256||''))unique.set(a.url+'#'+a.sha256,a);
 const list=[...unique.values()],state={phase:'downloading',total:list.length,ready:0,failed:0};let cursor=0,stopped=false;
 const notify=()=>onProgress({...state});
 const runner=async()=>{while(!stopped&&cursor<list.length){const a=list[cursor++];try{await fetchAsset(a.url,a.sha256);state.ready++;}catch{state.failed++;}notify();}};
 notify();const done=Promise.all(Array.from({length:Math.min(list.length,Math.max(1,concurrency))},runner)).then(()=>{state.phase=stopped?'stopped':'complete';notify();return {...state};});
 return {done,get state(){return {...state};},stop(){stopped=true;state.phase='stopped';notify();}};
}
function createPreloader({keys,createWorker,busy=()=>false,onProgress=()=>{},idleMs=2000,scope=W}){
 // Items are example keys, or {key, load} for a saved design (load() gives its JSON; user decision 2026-11-21: examples and the
 // user's designs are treated alike, so saved designs are prepared in the background as the examples are).
 const seen=new Set(),list=keys.map(k=>typeof k==='string'?{key:k}:k).filter(k=>k&&k.key&&!seen.has(k.key)&&seen.add(k.key)).map(k=>({...k,trial:false})),done=new Set(),failed=new Set();
 let worker=null,timer=null,monitor=null,inflight=null,token=0,stopped=false,quietUntil=0,serial=0,starting=false,unstarted=0;
 const state={phase:'waiting',ready:0,failed:0,total:list.length,current:null};
 const notify=phase=>{state.phase=phase;state.ready=done.size;state.failed=failed.size;onProgress({...state});};
 const blocked=()=>stopped||scope.document?.hidden||busy()||Date.now()<quietUntil;
 // 2026-12-22 (user「タイトル画面から動かなくなったので確認」): a Worker's start cannot be called off, so `starting` stays set until it has come up or failed.
 // It was cleared by any touch: a second start then ran beside the first, each made the other stale, and on a device where a start takes longer
 // than the idle wait one touch on the title started Workers without end (20 in 40 s, no design ever prepared).
 const close=()=>{token++;worker?.terminate();worker=null;inflight=null;clearInterval(monitor);monitor=null;};
 const schedule=()=>{clearTimeout(timer);if(stopped||!list.length)return;timer=setTimeout(run,Math.max(250,quietUntil-Date.now()));};
 function interrupt(){if(stopped||!list.length)return;/* nothing is left to do: the notice stays */quietUntil=Date.now()+idleMs;close();notify('waiting');schedule();}
 async function run(){
  timer=null;if(blocked()){schedule();return;}if(worker||starting||!list.length)return;
  starting=true;state.current=list[0].key;notify('preparing');let w=null;
  // A Worker that does not start is tried once more; one that fails twice in a row will not start for the next design either: the designs are then worked out when they are opened.
  try{w=await createWorker();unstarted=0;}catch(error){starting=false;if(stopped)return;state.lastError=String(error?.message||error);if(++unstarted<2){notify('waiting');schedule();return;}close();stopped=true;notify('unavailable');return;}
  // Touched while it started: the Worker that is up waits for the quiet time instead of being started again.
  while(!stopped&&!scope.document?.hidden&&!busy()&&Date.now()<quietUntil)await new Promise(r=>setTimeout(r,Math.max(20,quietUntil-Date.now())));
  starting=false;if(blocked()||!w){w?.terminate();if(!stopped)notify('waiting');schedule();return;}
  const ticket=++token;worker=w;if(state.phase!=='preparing')notify('preparing');
  try{
   const next=async()=>{if(!list.length)return;const item=list[0];state.current=item.key;const id=++serial;inflight=id;let design=null;if(item.load){try{design=item.design||(item.design=await item.load());}catch(error){design=null;}if(ticket!==token||inflight!==id)return;if(!design){failed.add(item.key);list.shift();close();notify(list.length?'waiting':'complete');schedule();return;}}worker.postMessage(design?{type:'fleet',id,design,trial:item.trial,prepareOnly:true,silent:true}:{type:'fleet',id,key:item.key,trial:item.trial,prepareOnly:true,silent:true});};
   worker.onmessage=e=>{if(ticket!==token||!inflight||e.data?.id!==inflight)return;const r=e.data,item=list[0];
    // A saved design whose data could not be kept (regression review 2026-11-21) is skipped; the examples behind it go on.
    if(item.load&&r.type==='fleet'&&!r.cacheSaved&&r.src!=='unavailable'){state.lastError='Completed data could not be saved';failed.add(item.key);list.shift();close();notify(list.length?'waiting':'complete');schedule();return;}
    if(r.src==='unavailable'||r.type==='fleet'&&!r.cacheSaved){state.lastError=r.src==='unavailable'?'Persistent storage is unavailable':'Completed data could not be saved';close();stopped=true;notify('unavailable');return;}
    if(r.type==='error'){state.lastError=r.message||'Example preparation failed';failed.add(item.key);list.shift();close();notify(list.length?'waiting':'complete');schedule();return;}
    if(r.type!=='fleet')return;
    if(!item.trial){item.trial=true;next();return;}
    done.add(item.key);list.shift();close();state.current=null;notify(list.length?'waiting':'complete');schedule();
   };
   worker.onerror=e=>{if(ticket!==token)return;state.lastError=e?.message||'Background worker failed';failed.add(list.shift().key);close();notify(list.length?'waiting':'complete');schedule();};
   monitor=setInterval(()=>{if(blocked())interrupt();},250);next();
  }catch(error){if(ticket!==token)return;state.lastError=String(error?.message||error);failed.add(list.shift().key);close();notify(list.length?'waiting':'complete');schedule();}
 }
 const events=['pointerdown','keydown','wheel','ks-engine-foreground'];for(const e of events)scope.addEventListener?.(e,interrupt,{passive:true});
 const visible=()=>{if(scope.document?.hidden)interrupt();else schedule();};scope.document?.addEventListener('visibilitychange',visible);
 schedule();notify('waiting');return {get state(){return {...state};},interrupt,stop(){stopped=true;clearTimeout(timer);close();for(const e of events)scope.removeEventListener?.(e,interrupt);scope.document?.removeEventListener('visibilitychange',visible);notify('stopped');}};
}
return {getBlob,kept,preloadAssets,createPreloader};
})();
if(typeof window!=='undefined')window.KSAssetCache=KSAssetCache;
if(typeof module!=='undefined')module.exports=KSAssetCache;
