// 2026-12-22 #183 (user「作例は計算済み状態で入れ込んで」「3Dの形もなんらかの方法で設計図に同封することはできない？」「ゲームの側でもJSON＋3Dデータと割り付け表、性能表で設計図を書き出す
// 方式にはできない？」): a design file is the design's JSON followed by what the worker works out of it: figures, combat profile, 3D models, interior tables. The bundled designs and
// the game's export are the same form. What it brings must be what the worker computes, to the last bit; what it does not fit (another version, another design) is computed.
// All the bundled designs: KS_DESIGN_FILE_KEYS=all (about an hour on one core); by default two small craft.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),engine=require('./helpers/engine-inline.cjs'),{diff,plain,design}=engine;
const read=key=>fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')),clean=({totalMs,meshMs,packMs,syncMs,statsMs,surfaceMs,prepared,gen,type,...m})=>m,sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const all=Object.keys(engine(root).data.blueprints),keys=process.env.KS_DESIGN_FILE_KEYS==='all'?all:(process.env.KS_DESIGN_FILE_KEYS||'tie_ln_remodel,x_wing_remodel').split(',').filter(k=>all.includes(k)),key=keys[0];
// Tables that only remember what was asked so far (hull sections cut, the bare hull, a ray tree, the thin walls of a cut, a route's segments): one worker has filled them, the other not yet.
// Left out only where one side has none; where both have one, its content is compared (the sections: those both have cut).
const unasked=list=>list.filter(x=>!(/\._cache\.sec: size \d+ \/ \d+$/.test(x)||/(\._cache\.(sec|geo|key)|\._thinWalls|\.bvh|\.routeSegments|\.entrySegment|\._clipEnvelope): (undefined|null) \/ |(\._cache\.(sec|geo|key)|\._thinWalls|\.bvh|\.routeSegments|\.entrySegment|\._clipEnvelope): .* \/ (undefined|null)$/.test(x)));
// the design alone, as a file of an earlier form
const alone=(X,bytes)=>Buffer.from(X.File.split(new Uint8Array(bytes)).design);

test('the value format keeps values, shared and cyclic objects, holes, NaN, -0, typed arrays, Maps and Sets; broken bytes are refused',()=>{
 const {Pack}=engine(root),shared={a:1},v={n:[0,-0,1.5,NaN,Infinity,-Infinity,1e300,1/3],s:'ア<x>',u:undefined,z:null,b:[true,false],sh:[shared,shared],m:new Map([['k',{x:1}],[3,[1,2]]]),t:new Set([1,'two']),f:new Float32Array([1.5,-0,NaN,1.5,2,3]),d:new Float64Array([1/3,-0]),i:new Uint32Array([1,2,70000]),h:[1,,3]};v.self=v;
 const bytes=Pack.encode(v),w=Pack.decode(bytes);assert.deepEqual(diff(v,w),[]);assert.equal(w.self,w);assert.equal(w.sh[0],w.sh[1]);assert.ok(!(1 in w.h));assert.ok('u' in w);
 assert.throws(()=>Pack.decode(bytes.slice(0,bytes.length-9)));assert.throws(()=>Pack.decode(new Uint8Array(40)));
});
test('a design file is its design to a program that knows only the design: gunzip gives the JSON; a changed head or a section larger than it says is not taken',async()=>{
 const X=engine(root),bytes=read(key),raw=zlib.gunzipSync(bytes);assert.equal(sha(raw),X.data.blueprints[key].jsonSha256);const f=X.File.split(new Uint8Array(bytes));assert.equal(f.head.format,'kuat-design');assert.deepEqual(Object.keys(f.head.sections),['figures','shape','edit']);
 assert.ok(zlib.gunzipSync(alone(X,bytes)).equals(raw));assert.equal(X.File.split(new Uint8Array(alone(X,bytes))).head,null);assert.equal(X.File.split(new TextEncoder().encode('{"format":"starship-yard"}')),null);
 const broken=new Uint8Array(bytes);broken[broken.length-14]^=1;const g=X.File.split(broken);assert.equal(g.head,null,'a broken head: the design alone');
 await assert.rejects(X.File.gunzip(X.File.split(new Uint8Array(bytes)).design,1000),/larger than it says/);
});
test('every bundled design carries what is worked out of it, made under the present rules, of the design it stands beside',async()=>{
 const X=engine(root);for(const k of all){const f=await X.E.readDesignFile(read(k));assert.equal(f.current,true,k+': made under other rules; node scripts/refresh-examples.cjs --keys '+k);const use=await f.use(),d=JSON.parse(f.json),own=JSON.parse(JSON.stringify(use.serial));
  for(const s of [d,own]){delete s.structuralMaterial;delete s.armoredMaterial;}assert.deepEqual(own,d,k);assert.ok(use.profile&&use.displayStats&&use.model.meshes&&use.trial.meshes&&use.caches,k);if(X.data.designs[k])assert.equal(JSON.stringify(own.name),JSON.stringify(d.name));}
});
for(const k of keys)test(k+': opened from its file, the editor gets what it gets when the design is worked out, and so does the edit after it',{timeout:3600000},async()=>{
 const A=engine(root),B=engine(root);A.setFile(k,alone(A,read(k)));
 const a=await A.ask({type:'build',key:k}),b=await B.ask({type:'build',key:k});assert.equal(b.src,'prepared');assert.notEqual(a.src,'prepared');assert.equal(a.state,b.state);
 const x=await A.update(a.state,1,{reset:true}),y=await B.update(b.state,1,{reset:true});assert.equal(B.computed(),0,'nothing is computed');assert.ok(A.computed()>0);assert.equal(y.geometry.prepared,true);
 // The first request leaves the outer faces to a second message; the file brings them with the first. The drive's transmission is a table made after the first message was sent.
 const whole={...clean(plain(x.geometry)),...Object.fromEntries(['caches','surfaceReport','state'].map(q=>[q,plain(x.surface)[q]]))},from=clean(plain(y.geometry));delete whole.caches.ship._engineTransmission;delete from.caches.ship._engineTransmission;
 assert.deepEqual(diff(whole,from),[],'geometry');assert.deepEqual(diff(clean(plain(x.stats)),clean(plain(y.stats))),[],'figures');
 const s=JSON.parse(a.state),it=s.fits[0]||s.parts.at(-1);(it.p||it.c)[1]+=.01;const n=JSON.stringify(s),what=[s.fits[0]?'fits':'parts'],p=await A.update(n,2,{what}),q=await B.update(n,2,{what});
 assert.deepEqual(unasked(diff(clean(plain(p.geometry)),clean(plain(q.geometry)),500)),[],'geometry after an edit');assert.deepEqual(unasked(diff(clean(plain(p.surface)),clean(plain(q.surface)),500)),[],'outer faces after an edit');assert.deepEqual(diff(clean(plain(p.stats)),clean(plain(q.stats))),[],'figures after an edit');
});
test('a file made under other rules is not used: its design is worked out',{timeout:3600000},async()=>{
 const X=engine(root),bytes=new Uint8Array(read(key)),f=X.File.split(bytes),old=await X.File.join(new Uint8Array(f.design),f.head.design.sha256,{...f.head.made,shapes:f.head.made.shapes+1},{figures:X.Pack.encode({}),shape:X.Pack.encode({}),edit:X.Pack.encode({})});
 X.setFile(key,Buffer.from(old));const r=await X.ask({type:'build',key});assert.notEqual(r.src,'prepared');assert.ok(r.state);const q=await X.ask({type:'build',file:old.slice().buffer});assert.equal(q.src,'design');assert.equal(q.state,undefined);assert.equal(q.json,design(root,key));
});
test('the export of a design is a design file the game opens without computing; tables of another design, or with mark-up in them, are left aside',{timeout:3600000},async()=>{
 const X=engine(root),d=JSON.parse(design(root,key));d.name='書き出し試験';const it=d.fits[0]||d.parts.at(-1);(it.p||it.c)[1]+=.01;const own=JSON.parse(JSON.stringify(X.C.serialize(X.C.deserialize(d))));
 const e=await X.ask({type:'export',design:own}),file=new Uint8Array(e.file);assert.equal(e.src,'computed');assert.equal(zlib.gunzipSync(file).toString('utf8'),JSON.stringify(own));
 const Y=engine(root),o=await Y.ask({type:'build',file:file.slice().buffer});assert.equal(o.src,'prepared');assert.equal(JSON.parse(o.state).name,'書き出し試験');await Y.update(o.state,1,{reset:true});assert.equal(Y.computed(),0);
 const t=await Y.ask({type:'fleet',design:own,trial:true});assert.equal(t.profileSrc,'prepared');assert.equal(Y.computed(),0,'and flies it without computing');
 const back=await Y.ask({type:'export',design:own});assert.equal(back.src,'opened');assert.ok(Buffer.from(back.file).equals(Buffer.from(file)),'exported again unchanged: the same file');
 // another design's tables behind this design's JSON
 const zip=async b=>new Uint8Array(zlib.gzipSync(b)),parts=async g=>Object.fromEntries(await Promise.all(Object.keys(g.head.sections).map(async n=>[n,await g.section(n)]))),packed=o=>Object.fromEntries(Object.entries(o).map(([n,v])=>[n,X.Pack.encode(v)]));
 const f=X.File.split(file),wrong=await X.File.join(new Uint8Array(f.design),f.head.design.sha256,f.head.made,packed(await parts(X.File.split(new Uint8Array(read(key))))),zip),w=await Y.ask({type:'build',file:wrong.slice().buffer});assert.equal(w.src,'design');assert.equal(w.json,JSON.stringify(own));
 // mark-up in any of the three parts: the design alone is taken
 for(const put of [m=>{m.figures.displayStats.warnings=[{level:'x',text:'<img src=x onerror=alert(1)>'}];},m=>{m.figures.notes.stats.note='<b>';},m=>{m.shape.caches.note='<b>';},m=>{m.edit.geometry.note='<b>';}]){const mine=await parts(f);put(mine);
  const evil=await X.File.join(new Uint8Array(f.design),f.head.design.sha256,f.head.made,packed(mine),zip),v=await Y.ask({type:'build',file:evil.slice().buffer});assert.equal(v.src,'design',String(put));}
 const same=await Y.ask({type:'build',file:(await X.File.join(new Uint8Array(f.design),f.head.design.sha256,f.head.made,packed(await parts(f)),zip)).slice().buffer});assert.equal(same.src,'prepared','and the same parts unchanged are');
 await assert.rejects(Y.ask({type:'build',file:new TextEncoder().encode('{"a":1}').buffer}),{code:'design-file'});
});

// The browser and the scripts work out a table value with Math.pow to another last digit; the figures of a bundled file were then taken as another
// version's and never used in the browser. The model key does not follow the last digit.
test('the model key is the same in an engine whose Math.pow gives another last digit',()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
 const load=off=>{const X=vm.createContext({console,performance});if(off)vm.runInContext('{const p=Math.pow;Math.pow=(a,b)=>{const v=p(a,b);return Number.isInteger(v)?v:v*(1+2**-52);};}',X);
  for(const f of ['data/reference.js','data/imperial2.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),X,{filename:f});return vm.runInContext('({key:Core.profileModelKey(),cost:Core.costModelSignature(),text:JSON.stringify([Core.PARTS,Core.FITS])})',X);};
 const a=load(false),b=load(true);assert.notEqual(a.text,b.text,'the tables do differ in a last digit');assert.equal(b.key,a.key);assert.equal(b.cost,a.cost);
});
// A new part kind changes nothing in a design made without it: the files made before it stay in use (they are 180 MB, about an hour's work). A part kind that was there and is not what it was, or is gone, ends them.
test('a part kind added to the game later leaves the bundled files and the stored rows in use; a changed or a missing one does not',async()=>{
 const X=engine(root),{C}=X,used=async()=>(await X.E.readDesignFile(read(key))).current,row=Object.values(X.data.designs)[0].model,kinds=row.kinds,mark=C.profileModelKey(kinds);/* 2026-12-23 #178: the actuator and the wheel came after the files were made */
 assert.equal(await used(),true);assert.ok(kinds.split(',').every(k=>C.PARTS[k]));assert.equal(row.modelKey,mark);assert.equal(row.costSignature,C.costModelSignature(row.kinds));
 C.PARTS.laterPart={...C.PARTS.struct,name:'後から加えた部品'};
 try{assert.notEqual(C.modelKinds(),kinds);assert.equal(C.profileModelKey(kinds),mark);assert.equal(C.costModelSignature(kinds),row.costSignature);assert.notEqual(C.costModelSignature(),row.costSignature,'a file made now names the new kind too');assert.equal(await used(),true);
  const struct=C.PARTS.struct;C.PARTS.struct={...struct,dens:struct.dens*1.01};try{assert.notEqual(C.profileModelKey(kinds),mark);assert.equal(await used(),false,'a changed kind');}finally{C.PARTS.struct=struct;}
  assert.equal(await used(),true);
  const wheel=C.PARTS.laterPart;delete C.PARTS.laterPart;assert.equal(C.profileModelKey(kinds+',laterPart'),null,'a missing kind');C.PARTS.laterPart=wheel;
 }finally{delete C.PARTS.laterPart;}
});
