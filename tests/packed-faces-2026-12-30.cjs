// 2026-12-30 (user「3. 座標の小数精度を適正化」, docs/memory-2026-12-30.md): the faces that shots meet go to the page as one block of numbers instead of lists that hold each number as an object of its own. The numbers are the same to the last
// digit, so a battle runs exactly as it did.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),FILES=['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'];
const load=more=>{const cx=vm.createContext({console,performance,structuredClone,setTimeout,clearTimeout,...more});for(const f of FILES)vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});return cx;};
const {C,G,E}=vm.runInContext('({C:Core,G:Gfx,E:YardEngine})',load({})),file=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/prepared.json.gz`))).toString('utf8'),E.preparedReviver).profile;
const sent=(p,packed)=>{const move=[],q=packed?C.packFaces(p,move):p;return structuredClone(q,{transfer:move});}/* as a message brings it */,list=v=>JSON.stringify(v,(k,x)=>ArrayBuffer.isView(x)?Array.from(x):x);

test('the same faces in one block, the open ones first: the shell is that block and no list of its own',()=>{
 for(const key of ['gozanti','raider_ii','marauder']){const p=file(key),was=JSON.stringify(p),a=sent(p,false),b=sent(p,true);assert.equal(JSON.stringify(p),was,key+': the Worker\'s own figures are left as they were');
  assert.equal(list(b),list(a),key+': the same figures to the last digit');
  const blocks=new Set();let n=0;for(const q of b.surface.patches)for(const T of [q.triangles,q.plated?.triangles])if(T){assert.equal(T.constructor,Float64Array);blocks.add(T.buffer);n+=T.length;}assert.equal(blocks.size,1);assert.ok(n>5000,key+': '+n+' numbers');
  const x=C.surfaceShell(a.surface),y=C.surfaceShell(b.surface);assert.ok(Array.isArray(x));assert.equal(y.constructor.name,'Float64Array');assert.ok(blocks.has(y.buffer),'no second copy');assert.equal(list(y),list(x));assert.equal(C.surfaceShell(b.surface),y,'made once');
  assert.equal(list(G.standGeometry(b).meshes.hull.geo),list(G.standGeometry(a).meshes.hull.geo),'the stand-in drawn from it');}
});
test('the same figures can be sent again and again: each message carries a block of its own, and the one that has gone takes nothing with it',()=>{
 const p=file('gozanti'),was=JSON.stringify(p),out=[];for(let i=0;i<3;i++){const move=[],q=C.packFaces(p,move);assert.equal(move.length,1);const got=structuredClone(q,{transfer:move});assert.equal(move[0].byteLength,0,'the block has gone to the page');out.push(got);assert.equal(JSON.stringify(p),was,'time '+(i+1));}
 assert.equal(new Set(out.map(q=>q.surface.patches.find(x=>x.triangles).triangles.buffer)).size,3);for(const q of out)assert.equal(list(q),list(out[0]));
});
test('faces that do not lie one after the other are put together as before, and figures without any pass as they are',()=>{
 const T=(...v)=>Float64Array.from(v),nine=k=>Array.from({length:9},(_,i)=>k+i),loose={patches:[{exposed:true,triangles:T(...nine(0))},{exposed:true,triangles:T(...nine(9))}]};assert.deepEqual(Array.from(C.surfaceShell(loose)),[...nine(0),...nine(9)]);
 // a closed face between two open ones, and one whose plating is the open face itself
 const same=nine(30),p={surface:{patches:[{exposed:true,triangles:nine(0)},{exposed:false,triangles:nine(10)},{exposed:true,triangles:same,plated:{triangles:same,area:1}},{exposed:true}]}},move=[],q=C.packFaces(p,move);
 assert.deepEqual(Array.from(C.surfaceShell(q.surface)),[...nine(0),...same]);assert.equal(move.length,1);assert.equal(move[0].byteLength,27*8,'one place for the triangles that two of them share');assert.equal(q.surface.patches[2].plated.area,1);assert.equal('triangles' in q.surface.patches[3],false);
 for(const p of [null,{},{surface:{}},{surface:{patches:[]}},{surface:{patches:[{exposed:true}]}}])assert.equal(C.packFaces(p,[]),p);
});
test('a battle runs the same, tick by tick, with the figures in either form',()=>{
 const keys=['dreadnaught','marauder'],figures=Object.fromEntries(keys.map(k=>[k,file(k)]));
 const state=(x,seen=new Set())=>{if(x===null||typeof x!=='object')return typeof x==='function'?'f':Object.is(x,-0)?'-0':String(x);if(seen.has(x))return 'again';seen.add(x);
  const r=ArrayBuffer.isView(x)||Array.isArray(x)?'['+Array.from(x,v=>state(v,seen)).join()+']':typeof x.entries==='function'?'m'+[...x].map(v=>state(v,seen)).join(';'):'{'+Object.keys(x).filter(k=>k[0]!=='_'&&!x[k]?.surface?.patches).map(k=>k+':'+state(x[k],seen)).join()+'}';seen.delete(x);return r;};
 const fly=packed=>{const units=[['dreadnaught',0,[0,-200,0]],['marauder',1,[1500,-200,0]]].map(([k,team,pos],i)=>Object.assign(C.fleetUnit('u'+i,k,sent(figures[k],packed),team),{pos,yaw:team?-Math.PI*.9:.1})),b=C.fleetBattle(units,true),out=[];b.seed=5;
  const rules={range:40000,engagementDistance:1200,step:.25,damage:.7};for(let i=0;i<80;i++){if(i%8===0)for(const u of b.units)if(!u.dead&&!u.out){const foe=b.units.find(q=>q.team!==u.team&&!q.dead&&!q.absent);u.order={...u.order,type:foe?'attack':'hold',target:foe?.id,fire:true,launch:true};}out.push(state(C.fleetTick(b,.25,{rules,extra:new Map(),gravity:true,onHit:()=>{}}))+state(b));}
  return {out,hit:b.units.some(u=>Object.keys(u.surfaceArmor||{}).length)};};
 const a=fly(false),b=fly(true);assert.ok(a.hit,'armour is struck');assert.equal(a.out.findIndex((s,i)=>s!==b.out[i]),-1,'the first tick that differs');
});
test('the Worker sends a battle\'s figures in this form and keeps its own; what the page runs without a Worker is as it was',async()=>{
 const answer=async start=>{
  const cx=load({URL,TextDecoder,TextEncoder,DecompressionStream,Response,Blob,crypto:globalThis.crypto,location:{href:'http://game/'},fetch:async u=>new Response(fs.readFileSync(path.join(root,new URL(u,'http://game/').pathname)))});const E=vm.runInContext('YardEngine',cx);return new Promise((done,fail)=>{const timer=setTimeout(()=>fail(Error('no answer')),60000);
   start(E,(m,t)=>{if(m.type==='figures'){clearTimeout(timer);done({m,t});}},{type:'figures',id:1,key:'gozanti'});});};
 const twice=[];const {m,t}=await answer((E,got,ask)=>{const scope={postMessage:(m,t)=>{if(m.type!=='figures')return got(m,t);const q=structuredClone(m,{transfer:t});twice.push(q);if(twice.length===1)scope.onmessage({data:{...ask,id:2}});else got(q,[q.profile.surface.patches.find(x=>x.triangles).triangles.buffer]);}};E.listenWorker(scope);scope.onmessage({data:ask});});assert.equal(twice.length,2);assert.equal(list(twice[1].profile),list(twice[0].profile),'the second answer holds the same as the first, whose block had gone');assert.ok(m.profile,'the figures that ship with the game');assert.equal(t.length,1);
 const F=m.profile.surface.patches.filter(q=>q.triangles);assert.ok(F.length&&F.every(q=>ArrayBuffer.isView(q.triangles)&&q.triangles.buffer===t[0]));assert.equal(list(m.profile),JSON.stringify({...file('gozanti'),name:m.profile.name}),'the file\'s own figures under the name of the list');
 const inline=await answer((E,got,ask)=>{E.connectInline(got)(ask);});assert.ok(inline.m.profile.surface.patches.every(q=>!ArrayBuffer.isView(q.triangles)));
});
