// 2026-12-27 (user「ネピュロンBはフラクタルのインペリアルネピュロンBとそれをベースに真ん中が骨組み化したネピュロンB」): the Imperial Nebulon-B from
// Fractalsponge's pictures and the one with an open framework in place of the enclosed spine (docs/nebulon-b-2026-12-27.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),copy=v=>JSON.parse(JSON.stringify(v));
const SHIPS={nebulon_b_imperial:{faction:'empire',foe:'rebel'},nebulon_b:{faction:'rebel',foe:'empire'}},KEYS=Object.keys(SHIPS),file={},ship={};
for(const k of KEYS){file[k]=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+k+'.json.gz'))));ship[k]=C.deserialize(copy(file[k]));}
const TIE=[7.24,6.7,8.82];/* TIE/ln, as the planned loads of the Imperial designs name it */

test('both designs are parts and structures of their own and guns of the weapon list: twelve turrets and one launcher',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));
 for(const k of KEYS){const d=file[k];assert.equal(d.faction,SHIPS[k].faction);assert.equal(F.designs[k].faction,SHIPS[k].faction);
  const n={};for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||C.STRUCTURE_GUN_KEYS.includes(f.k),f.k+' is in the weapon list');}
  assert.deepEqual(n,{twinL500MT:6,pd:6,shipMsl:1});assert.ok(d.parts.every(p=>!p.skinAsset&&p.form!=='reference'),'no part shows a model of another work');}
});

test('size, speed, hyperdrive and crew of the documentation',()=>{
 for(const [k,g,crew] of [['nebulon_b_imperial',4.46e6,962],['nebulon_b',4.34e6,950]]){const {p,info}=F.designs[k];near(p.len,300.8,.5,k+' length');near(p.width,60.8,.5,k+' width');near(p.height,112.4,.5,k+' height');near(info.mass/g,1,.05,k+' mass');near(info.hyper,2,.1,k+' hyperdrive class');near(info.crew,crew,25,k+' crew');near(p.mglt,k==='nebulon_b'?100.5:101,1.5,k+' MGLT');near(p.accel/9.80665*100,k==='nebulon_b'?1276:1616,40,k+' acceleration in battle, G');}
});

test('the framework takes the place of the enclosed spine and nothing else of the outside',()=>{
 const names=k=>new Set(file[k].parts.filter(p=>p.k==='struct').map(p=>p.label)),a=names('nebulon_b_imperial'),b=names('nebulon_b');
 for(const l of a)if(!b.has(l))assert.match(l,/^(中央|格納架)/,l+' only on the Imperial ship');for(const l of b)if(!a.has(l))assert.match(l,/^(骨組み|通路の筒|格納架)/,l+' only on the open ship');
  // every other outside part stands where it stands on the Imperial ship
 const at=k=>new Map(file[k].parts.filter(p=>p.k==='struct'&&!/^(中央|格納架|骨組み|通路の筒)/.test(p.label)).map(p=>[p.label,JSON.stringify([p.c,p.s,p.mesh?.v])])),A=at('nebulon_b_imperial'),B=at('nebulon_b');assert.equal(A.size,B.size);assert.deepEqual([...A].filter(([l,v])=>B.get(l)!==v).map(([l])=>l),[]);
 for(const l of ['骨組み・縦通材・上','骨組み・縦通材・中','骨組み・縦通材・下','通路の筒','骨組みの配管・燃料の主管（右）','骨組みの配管・燃料の主管（左）'])assert.ok([...b].some(x=>x===l||x===l.replace(/（.）$/,'')),l);
});

test('eleven clamps hold twenty-two TIE/ln fighters, and the hung fighters clear the hull, the framework and one another',()=>{
 const inside=(t,lo,hi)=>{for(let a=0;a<3&&t.length;a++)for(const [m,v] of [[1,lo[a]],[-1,-hi[a]]]){const o=[];t.forEach((q,i)=>{const r=t[(i+1)%t.length],d=m*q[a]-v,e=m*r[a]-v;if(d>0)o.push(q);if(d*e<0)o.push(q.map((x,j)=>x+(r[j]-x)*d/(d-e)));});t=o;}return t.length>0;};
 for(const k of KEYS){const s=ship[k],L=C.clampList(s),hit=new Set();assert.equal(L.length,11);assert.equal(L.reduce((n,c)=>n+C.clampFit(c,TIE).n,0),22);
  for(let i=1;i<L.length;i++)assert.ok(Math.abs(L[i].at[0]-L[i-1].at[0])>=TIE[0],'one row does not touch the next');
  // held by the ball: the wings reach 3.1 m above the clamp and 5.72 m below it, two abreast where the game hangs them, 0.5 m kept free above, below and to the sides
  for(const p of s.parts){if(p.k!=='struct'||L.some(c=>c.id===p.id))continue;const T=C.structTriangles(p);if(!T)continue;
   for(const c of L)for(const n of [0,1]){const [dx,z]=C.clampPlace(c,TIE,n),x=c.at[0]+dx,y=c.at[1];for(let i=0;i<T.length;i+=9)if(inside([0,3,6].map(j=>[T[i+j],T[i+j+1],T[i+j+2]]),[x-3.62,y-6.22,z-3.85],[x+3.62,y+3.6,z+3.85]))hit.add(p.label);}}
  assert.deepEqual([...hit],[],k);}
});

const setup=(k,foe,km)=>{const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[k,foe].map(q=>({...copy(F.designs[q]),key:q,name:q})),sides:[{faction:SHIPS[k].faction,ai:false},{faction:SHIPS[k].foe,ai:false}],
  fleets:[[{design:k,air:[],ground:[],troops:0}],[{design:foe,air:[],ground:[],troops:0}]]}),U=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const u of U){const g=[...w.groups.values()].find(q=>q.units.includes(u.id));Object.assign(g,{sys:home,transit:null,inbound:null,order:{type:'hold'}});Object.assign(u,{sys:home,pos:[(u.side?1:-1)*km*500,0,0],velocity:[0,0,0],yaw:u.side?Math.PI:0,warp:null,jump:null});}
 return {w,a:U.find(u=>u.side===0),b:U.find(u=>u.side===1)};};

test('in the menu\'s fleet battle their main guns fire and hit',()=>{
 for(const k of KEYS){const {w,a,b}=setup(k,'gozanti',6);let fired=0;for(let t=0;t<120&&!b.dead;t+=.25){a.order={...a.order,type:'attack',target:b.id,fire:true};R.tick(w,.25);fired+=a.gunFiredTT||0;}assert.ok(fired>0,k+' fired');assert.ok(a.dmgDone>0,k+' hit');}
});

test('in the menu\'s fleet battle the fighters on the rack go out by the clamps',()=>{
 for(const k of KEYS){const craft=Object.keys(R.CRAFT).find(q=>R.CRAFT[q].ref===(k==='nebulon_b'?'a_wing_remodel':'tie_ln_remodel')),w=R.createWorld({mode:'test',sensors:false,region:'kuat',seed:37,designs:[k,'munificent'].map(q=>({...copy(F.designs[q]),key:q})),sides:[{faction:SHIPS[k].faction,ai:false},{faction:'cis',ai:false}],
   fleets:[[{design:k,air:[{craft,n:12,wingNo:1}]}],[{design:'munificent',air:[]}]]}),u=[...w.units.values()].find(x=>x.side===0),t=[...w.units.values()].find(x=>x.side===1),s=[...w.squads.values()][0];
  assert.equal(C.launchMouths(u.p).length,11);t.sys=u.sys;w.groups.get(t.group).sys=u.sys;u.pos=[-20000,0,0];t.pos=[20000,0,0];
  for(const x of [u,t]){x.velocity=[0,0,0];x.warp=x.jump=null;R.orderUnit(w,x.id,{type:'hold'});x.order.fire=true;}
  R.orderWing(w,[...w.wings.values()][0].id,{type:'strike',target:t.id});for(let i=0;i<4*60&&s.state!=='out';i++)R.tick(w,.25);
  assert.equal(s.state,'out',k);assert.equal(s.n,12,k);}
});
