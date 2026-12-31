// 2026-12-27 (user「共和国カラーリングのテクターとインペリアルI(インペレーター級として)」「共和国のドレッドノートも赤線を入れて」「ヴィクトリーもアーキテンスも共和国側にも追加」
// 「セキューターも共和国カラーで追加」; docs/republic-colors-2026-12-27.md): the Republic's ships in red bands. They are the listed designs under their own name, side and
// paint, with the same files and figures; the bands (ship.livery) can be laid on any design.
// Run: node --test tests/republic-colors-2026-12-27.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),C=run('C'),R=run('R'),data=run('YardFleetData'),D=data.designs,B=data.blueprints,J=v=>JSON.parse(JSON.stringify(v));
const G=(()=>{const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});return vm.runInContext('({C:Core,G:Gfx})',cx);})();
const file=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,B[k].url)))),ship=k=>G.C.applyVariant(G.C.deserialize(file(k)),B[k].variant);
const OF={imperator:['imperial','Imperator-class Star Destroyer'],tector_republic:['tector','Tector-class Star Destroyer (Republic)'],secutor_republic:['secutor','Secutor-class Star Destroyer (Republic)'],victory_republic:['victory','Victory-class Star Destroyer (Republic)'],arquitens_republic:['arquitens_546','Arquitens-class Light Cruiser (Republic)']},KEYS=[...Object.keys(OF),'dreadnaught_vwing','provocator','proclamator'/* 2026-12-28 user「赤い帯でマージ」 */];

test('each is the listed design in the Republic\'s name and colours: the same file, the same figures, and the Empire\'s own is untouched',()=>{
 for(const [k,[of,name]] of Object.entries(OF)){const b=B[k],o=B[of];assert.equal(b.listing.name,name);assert.equal(b.listing.faction,'republic');assert.equal(o.listing.faction,'empire',of);
  for(const f of ['url','sha256','jsonSha256','blueprintSha256'])assert.equal(b[f],o[f],`${k} ${f}`);assert.ok(!o.variant,of);
  const {name:n1,...p}=J(D[k].p),{name:n2,...q}=J(D[of].p);assert.equal(n1,name);assert.deepEqual(p,q,k);assert.deepEqual(J(D[k].info),J(D[of].info),k);if(D[of].ground)assert.ok(D[k].ground.every(r=>!['atat','atst','itt','dv_chariot_lavr_apc'/* 2026-12-28 what the ITT is now */].includes(r.type)),k+' lands its own navy\'s vehicles');assert.equal(D[k].side,'銀河共和国');assert.equal(D[k].key,k);assert.equal(D[k].paint,'republic');assert.equal(D[k].air,undefined,'no shuttles of the other navy');}
 for(const k of ['dreadnaught_vwing','provocator','proclamator']){assert.equal(B[k].listing.faction,'republic',k);assert.equal(D[k].paint,'republic',k);}
});
test('the design that opens has the name, side, paint and bands, keeps them through a save, and nothing else has moved',()=>{
 for(const k of KEYS){const a=G.C.deserialize(file(k)),b=ship(k);assert.equal(b.faction,'republic',k);assert.equal(b.paint,'republic');assert.ok(b.livery.marks.length>0);if(OF[k])assert.equal(b.name,OF[k][1]);
  const s=J(G.C.serialize(b)),t=J(G.C.serialize(a));assert.deepEqual(s.livery,J(b.livery),k);assert.deepEqual(J(G.C.deserialize(J(s)).livery),s.livery);
  for(const x of [s,t])for(const f of ['name','faction','paint','livery'])delete x[f];assert.deepEqual(s,t,k);}
});
test('the bands lie on the ship, alike on both sides, in the red of the Venator\'s bow',()=>{
 for(const k of KEYS){const s=ship(k);delete s.decals;const g=G.G.meshDecals(s);assert.ok(g.ni>300,`${k}: ${g.ni}`);const b=G.C.shipBounds(s,{simple:true}),area=[0,0];
  for(let i=0;i<g.n;i++){assert.deepEqual([g.col[i*4],g.col[i*4+1],g.col[i*4+2],g.col[i*4+3]],[132,48,56,248]);for(let a=0;a<3;a++)assert.ok(g.pos[i*3+a]>b[a]-2&&g.pos[i*3+a]<b[a+3]+2,`${k}: on the ship`);}
  for(let i=0;i<g.ni;i+=3){const P=[0,1,2].map(e=>{const j=g.idx[i+e];return [g.pos[j*3],g.pos[j*3+1],g.pos[j*3+2]];}),c=G.C.len(G.C.cross(G.C.sub(P[1],P[0]),G.C.sub(P[2],P[0])))/2,z=P[0][2]+P[1][2]+P[2][2];area[z>0?0:1]+=c;}
  assert.ok(area[0]>0&&Math.abs(area[0]-area[1])<.1*(area[0]+area[1]),`${k}: ${area}`);}
});
test('any design takes bands of each kind, and what is not a band is dropped',()=>{
 const s=G.C.deserialize(file('procursator'));assert.equal(G.G.meshDecals(s).ni,0);
 for(const [k,d] of Object.entries(G.C.LIVERY_KINDS)){s.livery={color:'#224488',marks:[{...d.mark}]};const g=G.G.meshDecals(s);assert.ok(g.ni>0,k);assert.deepEqual([g.col[0],g.col[1],g.col[2]],[0x22,0x44,0x88]);}
 const n=G.C.normalizeLivery;for(const bad of [null,1,{},{marks:[]},{marks:[{k:'spots'}]},{marks:[{k:'hoop',from:.5,to:.5}]}])assert.equal(n(bad),null);
 assert.deepEqual(J(n({color:'red',marks:[{k:'edge',from:-1,to:9,at:'x',w:2}]})),{color:'#843038',marks:[{k:'edge',from:0,to:1,at:.09,w:1}]});
 assert.equal(n({marks:Array.from({length:30},()=>({k:'hoop'}))}).marks.length,G.C.LIVERY_MARKS);
 // whatever the ship is painted: the hull itself is never taken for a window
 for(const c of ['#ffffff','#5a6068','#1c1c1c']){const t=G.C.deserialize(file('imperial'));for(const p of t.parts)if(p.k==='struct')p.paint=c;t.livery={marks:[{...G.C.LIVERY_KINDS.edge.mark}]};assert.ok(G.G.meshDecals(t).ni>300,c);}
 const o=J(G.C.serialize(s));delete o.livery;const t=G.C.deserialize(o);assert.equal(t.livery,undefined);
});
test('the Republic is offered them in the fleet battles, in its automatic fleets and as an enemy; the Empire is not',()=>{
 run('voyEnsureExamples()');const doc=run('VOY_FLEET_DOCTRINE'),foes=run(`voyPatrolFoes('republic')`);
 for(const k of KEYS){assert.equal(run(`voyServes(voyDesign('${k}'),'republic')`),true,k);assert.equal(run(`voyServes(voyDesign('${k}'),'empire')`),false,k);assert.ok([...doc.republic.caps,...doc.republic.escorts].includes(k),k);assert.ok(foes.includes(k),k);
  assert.equal(run(`voyFactionDesign(voyDesign('${k}'),'republic').key`),k);}
 for(const [of] of Object.values(OF))assert.equal(run(`voyServes(voyDesign('${of}'),'republic')`),false,of);assert.equal(run(`voyServes(voyDesign('dreadnaught'),'republic')`),false,'the grey Dreadnought is the Empire\'s');
 const keys=run(`voyObShips(voyAutoOrbat('republic','decisive',R.rng(7))).map(s=>s.key)`);for(const k of KEYS)assert.ok(keys.includes(k),k+' sails in a great fleet');assert.ok(keys.includes('venator'));
 for(const scale of ['standard','large']/* 2026-12-30 a small fleet comes to one group of Venators and its scouts (docs/auto-fleet-strength-2026-12-30.md) */)assert.ok(run(`voyObShips(voyAutoOrbat('republic','${scale}',R.rng(7))).map(s=>s.key)`).some(k=>KEYS.includes(k)),scale);
 // the enemies a patrol really meets (patrolPickGroup)
 assert.ok(run(`PATROL_FOES.republic`).every(k=>k!=='dreadnaught'));for(const k of KEYS)assert.ok(run(`PATROL_FOES.republic`).includes(k),k);
 const ground=run(`voyAutoLoad(voyDesign('imperator'),'republic').ground`);assert.ok(ground.length>0,'it lands a force');
 const wing=run(`voyAutoLoad(voyDesign('imperator'),'republic').air.map(q=>R.CRAFT[q.craft].faction)`);assert.ok(wing.length>0&&wing.every(f=>f==='republic'||f==='any')&&wing.includes('republic'),String(wing));
});
test('each fights in the computed battle as the design it is made from',()=>{
 const fight=k=>{const d=J(D[k]),e=J(D.munificent);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:11,sensors:false,designs:[d,e],sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[[{design:'A',air:[]}],[{design:'B',air:[]}]]}),us=[...w.units.values()],a=us.find(u=>u.side===0),b=us.find(u=>u.side===1);
  w.groups.get(b.group).sys=a.sys;b.sys=a.sys;b.pos=C.add(a.pos,[15000,0,1000]);R.orderGroup(w,a.group,{type:'attack',target:b.id});R.orderGroup(w,b.group,{type:'attack',target:a.id});for(let s=0;s<60;s+=.5)R.tick(w,.5);return [a.dmgDone,b.dmgDone,a.shield,...a.pos];};
 for(const [k,[of]] of Object.entries(OF)){const x=fight(k);assert.ok(x[0]>0,k);assert.deepEqual(x,fight(of),k);}
});
test('the worker opens and prepares them from the shared files: their own name, bands in the model, and no performance calculation',async()=>{
 const cx=vm.createContext({console:{log(){},warn(){},error:console.error},setTimeout,clearTimeout,setInterval,clearInterval,structuredClone,performance,URL,Blob,Response,TextDecoder,TextEncoder,DecompressionStream,crypto:globalThis.crypto,KS_READ_ASSET:u=>new Blob([fs.readFileSync(path.join(root,u))])});
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {C:C2,E}=vm.runInContext('({C:Core,E:YardEngine})',cx);let computed=0;const cs=C2.computeStats;C2.computeStats=function(...a){computed++;return cs.apply(this,a);};
 const msgs=[],scope={postMessage(m){msgs.push(m);}};E.listenWorker(scope);const ask=async job=>{const id=msgs.length+1;scope.onmessage({data:{id,...job}});for(;;){const m=msgs.find(m=>m.id===id&&(m.type==='fleet'||m.type==='built'||m.type==='error'));if(m)return m;await new Promise(r=>setTimeout(r,50));}};
 const r=await ask({type:'fleet',key:'victory_republic',lite:true});assert.equal(r.type,'fleet',r.message);assert.equal(r.profileSrc,'prepared');assert.equal(computed,0);assert.equal(r.profile.name,OF.victory_republic[1]);assert.equal(r.design.name,OF.victory_republic[1]);assert.equal(r.design.faction,'republic');assert.ok(r.design.livery);assert.ok(r.geometry.meshes.decals,'its bands are in the model');assert.equal(r.geometry.paint,'republic');
 const b=await ask({type:'build',key:'arquitens_republic'}),s=JSON.parse(b.state);assert.equal(s.name,OF.arquitens_republic[1]);assert.equal(s.faction,'republic');assert.equal(s.livery.marks.length,1);
});
test('a copy kept among the player\'s own ships is in the Republic\'s colours too',async()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),i=app.indexOf('  async design(key) {'),j=app.indexOf('  // Copy one into',i);assert.ok(i>0&&j>i);
 const make=new Function('KSAssetCache','C','YardFleetData','return {asset:k=>YardFleetData.blueprints[k],'+app.slice(i,j)+'}'),L=make({getBlob:async url=>new Blob([fs.readFileSync(path.join(root,url))])}/* 2026-12-30 the one cache of the files (docs/one-design-list-2026-12-30.md) */,G.C,data);
 for(const k of KEYS){const design=await L.design(k);assert.equal(design.faction,'republic',k);assert.equal(design.paint,'republic');assert.ok(design.livery.marks.length>0,k);if(OF[k])assert.equal(design.name,OF[k][1]);}
 assert.equal((await L.design('tector')).faction,'empire');
});
