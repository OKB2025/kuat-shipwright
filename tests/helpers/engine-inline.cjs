// The game's engine (js/engine.js) run as the page runs it without a Worker: post jobs, await their messages. files: {url: bytes} served in place of the stored files.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),v8=require('node:v8');
module.exports=(root,{files={}}={})=>{
 const cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance,setTimeout,clearTimeout,structuredClone,URL,TextDecoder,TextEncoder,Blob,Response,DecompressionStream,CompressionStream,crypto:globalThis.crypto,
  KS_READ_ASSET:u=>new Blob([files[u]||fs.readFileSync(path.join(root,u))])});
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const X=vm.runInContext('({C:Core,E:YardEngine,Pack:KSPack,File:KSDesignFile,data:YardFleetData})',cx);let computed=0,serial=0;const stats=X.C.computeStats;X.C.computeStats=function(...a){computed++;return stats.apply(this,a);};
 const box=[],want=[],send=X.E.connectInline(m=>{const i=want.findIndex(w=>w.t(m));if(i>=0)want.splice(i,1)[0].r(m);else box.push(m);});
 const next=t=>{const i=box.findIndex(t);return i>=0?Promise.resolve(box.splice(i,1)[0]):new Promise(r=>want.push({t,r}));};
 const ask=async job=>{const id=++serial;send({...job,id});const m=await next(m=>m.id===id);if(m.type==='error')throw Object.assign(Error(m.message),{code:m.code});return m;};
 // the editor's request after a design is taken up (reset) or changed: the geometry, the outer faces and the figures of that generation
 const update=async(state,gen,{reset=false,what=['all']}={})=>{send({type:'update',designId:'t',gen,reset,state,what,view:{coded:true,deferSurfaces:true,structureFirst:true},statsDelay:0});
  const of=type=>next(m=>m.gen===gen&&(m.type===type||m.type==='error')),geometry=await of('geometry'),stats=await of('stats');for(const m of [geometry,stats])if(m.type==='error')throw Error(m.message);
  return {geometry,stats,surface:geometry.prepared?null:await of('surfaceGeometry')};};
 return {...X,send,next,ask,update,files,computed:()=>computed,setFile(key,bytes){const a=X.data.blueprints[key];files[a.url]=bytes;const h=require('node:crypto').createHash('sha256').update(bytes).digest('hex');a.sha256=h;if(X.data.designs[key]?.model?.preparedBlueprint)X.data.designs[key].model.preparedBlueprint.sha256=h;}};
};
// Differences of two results, as another realm posts them: numbers and typed arrays to the last bit, Maps and Sets in their order, shared and cyclic objects once.
const plain=v=>v8.deserialize(v8.serialize(v));
function diff(a,b,limit=8){const out=[],seen=new Set(),D=(a,b,p)=>{if(out.length>=limit||Object.is(a,b))return;if(typeof a!=='object'||typeof b!=='object'||!a||!b){out.push(p+': '+String(a).slice(0,60)+' / '+String(b).slice(0,60));return;}
  if(seen.has(a))return;seen.add(a);if(ArrayBuffer.isView(a)){if(!ArrayBuffer.isView(b)||a.byteLength!==b.byteLength||!Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength)))out.push(p+': array');return;}
  if(a instanceof Map||a instanceof Set){if(a.size!==b.size)out.push(p+': size '+a.size+' / '+b.size);else D([...a],[...b],p+'<>');return;}for(const k of new Set([...Object.keys(a),...Object.keys(b)]))D(a[k],b[k],p+'.'+k);};D(plain(a),plain(b),'');return out;}
const design=(root,key)=>zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz'))).toString('utf8');
// What was worked out of a bundled design and stands in its file (sections figures and shape: figures, whole profile, models, tables).
const bundled=async(root,key,X=module.exports(root))=>(await X.E.readDesignFile(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))).use();
Object.assign(module.exports,{plain,diff,design,bundled});
