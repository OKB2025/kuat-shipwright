'use strict';
/* 2026-12-27 (docs/fortress-districts-2026-12-27.md; user「要塞は惑星と同じ仕組みを使えないか 全台の数はそのままに、場所場所にある数をバイオームとして生成させる。細部のトレンチなども同様に」): the skin of a great
   hull is divided into districts that follow from a seed. The whole number of guns is the one that was set, a place always holds the same guns, what is lost stays lost, and other ships keep their figures. */
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),plain=x=>JSON.parse(JSON.stringify(x));
function hull(L=20000,shape='sphere',W=L,H=L){const s=C.newShip({...C.HULLS[shape],L,W,H},'Fortress',shape==='sphere'?'station':'dreadnought');s.autoHabitation=false;s.fits=[];C.ensurePrimaryHull(s,{newDesign:true});s.parts.push({id:101,k:'gen',c:[L*.4,H/2,0],d:H*.1});s.nextId=110;return s;}
const set=(s,q)=>C.configureTrenchArmament(s,{districts:{op:'set',...q}}),mine=s=>s.fits.filter(f=>f.trenchRef?.hostId==='district'),sum=s=>mine(s).reduce((n,f)=>n+f.aggregateCount,0);
const COUNTS=[{kind:'oct70',count:1001},{kind:'twin40',count:777},{kind:'pd',count:3}];
const places=(s,k=60)=>{const m=C.districtMap(s);return m.squares.filter(q=>q.guns.length).slice(0,k).map(q=>[q.side,q.i,q.j,q.kind,q.guns.map(g=>[g.kind,g.n,C.districtGun(s,m,q,g,0).p,C.districtGun(s,m,q,g,g.n-1).p])]);};

test('the guns in the squares are as many as were set, kind by kind, and one group stands for each region and kind',()=>{
 for(const s of [hull(),hull(19000,'wedge',6000,1500)]){const r=set(s,{counts:COUNTS});assert.equal(r.ok,true,r.error);const m=C.districtMap(s);
  for(const c of COUNTS){assert.equal(m.squares.reduce((n,q)=>n+q.guns.reduce((a,g)=>a+(g.kind===c.kind?g.n:0),0),0),c.count,c.kind);assert.equal(mine(s).filter(f=>f.k===c.kind).reduce((n,f)=>n+f.aggregateCount,0),c.count);}
  assert.ok(mine(s).length<=24*COUNTS.length);assert.equal(r.report.kinds.reduce((n,k)=>n+k.guns,0),1781);assert.equal(r.report.kinds.find(k=>k.id==='plate').guns,0,'no gun where the density is 0');for(const k of r.report.kinds)assert.ok(Math.abs(k.share-C.DISTRICT_KINDS.find(q=>q.id===k.id).share/100)<.03,k.name+' '+k.share);
  for(const f of mine(s))assert.ok(Math.abs(f.trenchMuzzles.reduce((n,q)=>n+q.weight,0)-1)<1e-9);}
});
test('the same seed gives the same guns, also after saving and opening; another seed gives others, with the same number',()=>{
 const s=hull();assert.ok(set(s,{counts:COUNTS}).ok);const a=JSON.stringify(places(s)),t=C.deserialize(plain(C.serialize(s)));C.syncTrenchArmament(t);assert.equal(JSON.stringify(places(t)),a);assert.equal(JSON.stringify(plain(mine(t))),JSON.stringify(plain(mine(s))));
 assert.ok(set(s,{seed:7}).ok);assert.equal(sum(s),1781);assert.notEqual(JSON.stringify(places(s)),a);assert.ok(set(s,{seed:1}).ok);assert.equal(JSON.stringify(places(s)),a);
});
test('no two guns stand in one another',()=>{
 const s=hull(5000);assert.ok(set(s,{counts:[{kind:'oct70',count:300},{kind:'pd',count:300}]}).ok);const m=C.districtMap(s);
 for(const q of m.squares.slice().sort((a,b)=>b.used-a.used).slice(0,8)){const P=[];for(const g of q.guns)for(let i=0;i<g.n;i++)P.push([C.districtGun(s,m,q,g,i).p,Math.max(C.FITS[g.kind].fm,C.FITS[g.kind].wm)/2]);for(let i=0;i<P.length;i++)for(let j=0;j<i;j++)assert.ok(C.len(C.sub(P[i][0],P[j][0]))>P[i][1]+P[j][1],'square '+q.at);}
});
test('what is lost of a group is so many guns of it, and always the same ones first',()=>{
 for(const N of [1,7,400]){let last=new Set();for(const left of [1,.9,.5,.25,0]){const gone=new Set();for(let i=0;i<N;i++)if(C.districtGone(1,3,0,N,left,i))gone.add(i);assert.equal(gone.size,Math.round(N*(1-left)),N+' '+left);for(const i of last)assert.ok(gone.has(i));last=gone;}}
});
test('the figures of the groups are the gun\'s own times the number: ten times the guns, ten times the volley',()=>{
 const s=hull(),t=hull();assert.ok(set(s,{counts:[{kind:'oct70',count:200}]}).ok);assert.ok(set(t,{counts:[{kind:'oct70',count:2000}]}).ok);const A=C.computeStats(s),B=C.computeStats(t);for(const k of ['allGunVolleyTT','weaponCrew','chargingVolume','aimGuns']){assert.ok(A[k]>0,k);assert.ok(Math.abs(B[k]/A[k]-10)<1e-9,k+' '+B[k]/A[k]);}
});
test('guns placed by hand stay as they are; the districts can be taken away again; a hull under 5 km and a gun that does not fit are refused',()=>{
 const s=hull(),q=C.placeFit(s,'oct70',[10000,20000,0],[0,1,0],0,false);assert.ok(!q.err);const hand=JSON.stringify(plain(s.fits[0])),before=JSON.stringify(plain(C.serialize(s)));assert.ok(set(s,{counts:COUNTS}).ok);assert.equal(JSON.stringify(plain(s.fits.find(f=>!C.isTrenchBatteryGroup(f)))),hand);
 assert.ok(C.configureTrenchArmament(s,{districts:{op:'delete'}}).ok);assert.equal(s.districts,undefined);assert.equal(s.fits.length,1);assert.equal(JSON.stringify(plain({...C.serialize(s),nextId:0})),JSON.stringify({...JSON.parse(before),nextId:0}));
 const small=hull(1600);assert.equal(set(small,{counts:COUNTS}).code,'district-size');assert.equal(small.districts,undefined);assert.equal(set(hull(5000),{counts:[{kind:'oct70',count:9000000}]}).ok,false);
 for(const bad of [{seed:-1},{areas:[{id:'x',share:1,guns:1}]},{areas:[{id:'battery',share:0,guns:1}]},{counts:[{kind:'nothing',count:1}]}])assert.equal(set(hull(5000),{counts:COUNTS,...bad}).ok,false,JSON.stringify(bad));
});
test('in battle only the regions that see the enemy fire, and a hurt region fires that much less',()=>{
 const s=hull(30000);s.parts.push({id:102,k:'fuel',c:[19500,15000,0],d:2400},{id:103,k:'pump',c:[15000,15000,2400],d:500},{id:104,k:'command',c:[21000,18000,0],d:100});s.nextId=110;require(path.join(root,'tests/helpers/store-gas.cjs')).loadGas(C,s,1e8);
 assert.ok(set(s,{counts:[{kind:'oct70',count:1200}]}).ok);const p=plain(C.fleetProfile(C.computeStats(s),'F',s)),open=p.surface.mounts.filter(m=>m.open);assert.equal(open.reduce((n,m)=>n+m.aggregateCount,0),1200);
 const unit=()=>{const u=C.fleetUnit('a','a',p,0);u.pos=[0,0,0];u.crew=p.crewNeed;u.order={...u.order,type:'hold',power:'weapons',fire:true};u.surfaceBanks=Object.fromEntries(p.surface.mounts.map(m=>[m.id,m.capacity]));u.gunLock={target:'b',since:-1e3,at:0};return u;},u=unit(),f=C.fleetUnit('b','b',p,1);
 const at=d=>{f.pos=d.map(v=>v*19000);const q=C.surfaceFleetFire(u,f,C.fleetFireDistance(u,f));return q.gun+q.ion;},up=at([0,1,0]),down=at([0,-1,0]),all=open.reduce((n,m)=>n+m.gun+m.ion,0);assert.ok(up>0&&down>0,'the skin is in reach though the middle is not');assert.ok(up<all/2&&down<all/2);
 for(const m of open)if(m.trenchRegion>>2===2)u.mods[m.module]=.5;const hurt=at([0,1,0]);assert.ok(hurt>0&&hurt<up,hurt+' of '+up);assert.equal(at([0,-1,0]),down);
});
test('a ship without districts has none in its save, its picture or its figures',()=>{
 const s=hull();assert.ok(!('districts'in plain(C.serialize(s))));assert.equal(C.districtDraw(s),null);assert.equal(C.districtMap(s),null);
});
test('the picture: the bodies of a square are the same each time, and every gun is in it',()=>{
 const s=hull();assert.ok(set(s,{counts:COUNTS}).ok);const D=G.districtsOf(s),E=G.districtsOf(s),cells=G.districtLevels(D),q=D.squares.filter(x=>x.guns.length).sort((a,b)=>b.used-a.used)[0]||D.squares.find(x=>x.guns.length);
 const of=D=>{const g=G.districtPiece(D,q.side,0,q.i,q.j,D.cuts,cells,D.col,1);return [g.n,g.ni,Buffer.from(g.pos.slice(0,g.n*3).buffer).toString('base64'),g.gunAt?.size||0];};
 const a=of(D),b=of(E);assert.ok(a[1]>0);assert.deepEqual(a,b);let drawn=0;for(const x of D.squares)if(x.guns.length)drawn+=G.districtPiece(D,x.side,0,x.i,x.j,D.cuts,cells,D.col,1).gunAt?.size||0;assert.equal(drawn,1781,'every gun is in the picture');assert.equal(a[3],q.guns.reduce((n,g)=>n+g.n,0));
});
test('two ships of one design each show their own loss: the block of a lost gun goes, a mark takes its place, and nothing is built anew',()=>{
 const s=hull();assert.ok(set(s,{counts:[{kind:'oct70',count:600}]}).ok);const D=G.districtsOf(s),P=G.Renderer.prototype;let built=0,bound=null;
 const gl={UNSIGNED_INT:1,ELEMENT_ARRAY_BUFFER:2,CULL_FACE:3,bindBuffer(t,b){bound=b;},bufferSubData(t,at,A){bound.set(A,at/4);},deleteBuffer(){},enable(){},disable(){}},r=Object.assign(Object.create(P),{gl,meshes:{},off:[0,0,0],upload(n,g){built++;this.meshes[n]={type:1,idx:Uint32Array.from(g.idx.subarray(0,g.ni))};},drawMesh(){},districtGunModel:()=>null});
 const H={},m={eye:[10000,60000,0]},draw=(unit,left)=>{for(let i=0;i<4000;i++)if(!r.drawDistricts(m,D,H,{unit,left}))return;assert.fail('never finished');};
 const shown=unit=>{const Q=H.districtSets.get(unit);let block=0,mark=0,all=0;for(const [k,e] of Q.made)if(k[0]==='0'&&e.guns)for(const [,at] of e.guns){const I=r.meshes[e.name].idx,some=(a,n)=>I.subarray(a,a+n).some(v=>v>0);all++;if(some(at[0],at[1]))block++;if(some(at[0]+at[1],at[2]))mark++;}return [all,block,mark];};
 draw('a',null);draw('b',null);assert.deepEqual(shown('a'),[600,600,0]);const n=built,left=Object.fromEntries(Object.values(D.ids).map(id=>[id,.5])),gone=Object.values(D.counts).reduce((a,N)=>a+Math.round(N*.5),0);
 draw('b',left);draw('a',null);assert.deepEqual(shown('a'),[600,600,0]);assert.deepEqual(shown('b'),[600,600-gone,gone]);assert.equal(built,n);draw('b',null);assert.deepEqual(shown('b'),[600,600,0]);r.dropDistricts(H);assert.equal(Object.keys(r.meshes).length,0);
});
test('a hit breaks one gun of a district at the most, however strong it is',()=>{
 const s=hull();assert.ok(set(s,{counts:[{kind:'oct70',count:600}]}).ok);const p=plain(C.fleetProfile(C.computeStats(s),'F',s)),m=p.modules.map((q,i)=>[q,i]).filter(([q])=>q.guns>1);assert.equal(m.reduce((n,[q])=>n+q.guns,0)+p.modules.filter(q=>q.guns===1).length,600);
 const u=C.fleetUnit('a','a',p,0),[q,i]=m[0];C.combatModuleDamage({rand:()=>.99,ev(){}},u,i,1e6,{},'',0,1);assert.ok(Math.abs(u.mods[i]-(1-1/q.guns))<1e-12);
});
test('the edit screen: what is typed is what is asked of the Worker, and what comes back is shown',async()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),a=src.indexOf('const districtUI='),b=src.indexOf('function cutterActive()');assert.ok(a>0&&b>a);const s=hull();s.saveId='q';let asked=null;const said=[];
 const c=vm.createContext({C,ship:s,T:x=>x,esc:x=>String(x),num:x=>String(x),eng:{gen:1},st:{},toast:t=>said.push(t),renderPanel(){},requestDraw(){},mutate(l,f){f();return true;},meshStore:{},YardEngineClient:{request(type,q){asked=q.request;const d=JSON.parse(q.state),r=C.configureTrenchArmament(d,q.request);return Promise.resolve({result:r,state:r.ok?C.publicJSON(d):null});}}});
 vm.runInContext(src.slice(a,b).replace('const districtUI=','globalThis.districtUI='),c);const html=()=>vm.runInContext('districtPanelHTML()',c),go=async op=>{vm.runInContext(`districtSubmit('${op}')`,c);await new Promise(r=>setTimeout(r,5));};
 assert.match(html(),/地帯を作成/);for(const k of C.DISTRICT_KINDS)assert.ok(html().includes(k.name));c.districtUI.rows=[{kind:'oct70',count:'500'}];c.districtUI.areas[0].share='60';await go('set');assert.deepEqual(plain(asked.districts.counts),[{kind:'oct70',count:500}]);assert.equal(s.districts.areas[0].share,60);assert.equal(sum(s),500);
 c.meshStore.districts={report:C.districtReport(s)};assert.match(html(),/砲 \d+ 基/);c.districtUI.rows=[{kind:'oct70',count:'1.5'}];await go('set');assert.equal(said.length,1);assert.equal(sum(s),500);c.districtUI.rows=[];await go('set');assert.equal(sum(s),0);c.districtUI.areas[1].share='5';html();await go('set');assert.equal(sum(s),0,'none is added that was not asked for');await go('delete');assert.equal(s.districts,undefined);assert.equal(s.fits.length,0);
});
