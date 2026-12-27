// 2026-12-27 (user「アートステーションなどで写真を使える作品からベースに作って」): the Marauder-class corvette from
// Fractalsponge's pictures (docs/marauder-corvette-2026-12-27.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),KEY='marauder',near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),copy=v=>JSON.parse(JSON.stringify(v));

test('the design is parts and structures of its own and guns of the weapon list, for the Empire',()=>{
 const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+KEY+'.json.gz')))),row=F.designs[KEY],line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));
 assert.equal(d.faction,'empire');assert.equal(row.faction,'empire');
 const n={};for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||C.STRUCTURE_GUN_KEYS.includes(f.k),f.k+' is in the weapon list');}
 assert.deepEqual(n,{twinL500MT:8});
 assert.ok(d.parts.every(p=>!p.skinAsset&&p.form!=='reference'),'no part shows a model of another work');
});

test('size, speed and hyperdrive of the documentation',()=>{
 const {p,info}=F.designs[KEY];near(p.len,195.3,.5,'length');near(p.width,150,.5,'width');near(p.height,34.3,.5,'height');near(info.mass/4.19e6,1,.05,'mass');near(info.hyper,2,.1,'hyperdrive class');assert.ok(p.mglt>95&&p.mglt<108,'MGLT '+p.mglt);assert.ok(info.crew<260,'crew '+info.crew);
});

test('the open rack below the neck holds a squadron of TIE/ln fighters, two to a clamp',()=>{
 const L=C.clampList(C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+KEY+'.json.gz'))))));assert.equal(L.length,6);
 const d=[7.24,6.7,8.82];/* TIE/ln, as the planned loads of the Imperial designs name it */assert.equal(L.reduce((n,c)=>n+C.clampFit(c,d).n,0),12);
 for(let i=1;i<L.length;i++)assert.ok(Math.abs(L[i].at[0]-L[i-1].at[0])>=d[0],'one row does not touch the next');
});

test('the hung fighters clear the walls, the beams and the hull round the rack',()=>{
 const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+KEY+'.json.gz'))))),L=C.clampList(s),hit=new Set();
 // Held by the ball: 7.24 m long, the wings 3.1 m above the clamp, two abreast. A triangle counts when a piece of it lies inside that box.
 const inside=(t,lo,hi)=>{for(let a=0;a<3&&t.length;a++)for(const [m,v] of [[1,lo[a]],[-1,-hi[a]]]){const o=[];t.forEach((q,i)=>{const r=t[(i+1)%t.length],d=m*q[a]-v,e=m*r[a]-v;if(d>0)o.push(q);if(d*e<0)o.push(q.map((x,j)=>x+(r[j]-x)*d/(d-e)));});t=o;}return t.length>0;};
 for(const p of s.parts){if(p.k!=='struct'||L.some(c=>c.id===p.id))continue;const T=C.structTriangles(p);if(!T)continue;
  for(const {at:[x,y]} of L)for(let i=0;i<T.length;i+=9)if(inside([0,3,6].map(j=>[T[i+j],T[i+j+1],T[i+j+2]]),[x-3.62,y+.35,-7],[x+3.62,y+3.1,7]))hit.add(p.label);}
 assert.deepEqual([...hit],[]);
});

test('in the menu\'s fleet battle its main guns fire at a ship beside the power kept for the point defence',()=>{
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[KEY,'gozanti'].map(k=>({key:k,name:k,p:copy(F.designs[k].p),info:copy(F.designs[k].info)})),sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],
  fleets:[[{design:KEY,air:[],ground:[],troops:0}],[{design:'gozanti',air:[],ground:[],troops:0}]]}),U=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const u of U){const g=[...w.groups.values()].find(q=>q.units.includes(u.id));Object.assign(g,{sys:home,transit:null,inbound:null,order:{type:'hold'}});Object.assign(u,{sys:home,pos:[(u.side?1:-1)*3000,0,0],velocity:[0,0,0],yaw:u.side?Math.PI:0,warp:null,jump:null});}
 const a=U.find(u=>u.side===0),b=U.find(u=>u.side===1);let fired=0;
 for(let t=0;t<120&&!b.dead;t+=.25){a.order={...a.order,type:'attack',target:b.id,fire:true};R.tick(w,.25);fired+=a.gunFiredTT||0;}
 assert.ok(fired>0,'the main guns fired');assert.ok(a.dmgDone>0,'and hit');
});

test('in the menu\'s fleet battle the fighters on its rack go out by the clamps',()=>{
 const key=Object.keys(R.CRAFT).find(k=>R.CRAFT[k].ref==='tie_ln_remodel'),w=R.createWorld({mode:'test',sensors:false,region:'kuat',seed:37,designs:[KEY,'munificent'].map(k=>({...copy(F.designs[k]),key:k})),sides:[{faction:'empire',ai:false},{faction:'cis',ai:false}],
  fleets:[[{design:KEY,air:[{craft:key,n:12,wingNo:1}]}],[{design:'munificent',air:[]}]]}),u=[...w.units.values()].find(x=>x.side===0),t=[...w.units.values()].find(x=>x.side===1),s=[...w.squads.values()][0];
 assert.equal(C.launchMouths(u.p).length,6);t.sys=u.sys;w.groups.get(t.group).sys=u.sys;u.pos=[-20000,0,0];t.pos=[20000,0,0];
 for(const x of [u,t]){x.velocity=[0,0,0];x.warp=x.jump=null;R.orderUnit(w,x.id,{type:'hold'});x.order.fire=true;}
 R.orderWing(w,[...w.wings.values()][0].id,{type:'strike',target:t.id});for(let i=0;i<4*60&&s.state!=='out';i++)R.tick(w,.25);
 assert.equal(s.state,'out');assert.equal(s.n,12);
});
