'use strict';
// 2026-12-28 (user「砲塔無しのシャリオットのAPCタイプを作って」「1個分隊あたり一両の兵員輸送車を配当したい。ソ連みたいに」「操作要員は分隊員の中に含むのでは？ 車長が分隊長」): docs/chariot-apc-2026-12-28.md.
// The Chariot without its turret takes a squad of ten, its crew of three among them; its body is the turret version's, part for part.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),F=require(path.join(root,'scripts/example-files.cjs'));
const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
vm.runInContext(fs.readFileSync(path.join(root,'js/core.js'),'utf8')+'\n;globalThis.__={C:Core,R:Rts,G:Ground,data:YardFleetData}',cx,{filename:'core.js'});const {C,R,G,data}=cx.__;
const plain=v=>JSON.parse(JSON.stringify(v)),gz=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f)))),APC='chariot_lavr_apc',TUR='chariot_lavr_turret',src=k=>gz(`assets/source/examples/${k}.json.gz`),apc=src(APC),tur=src(TUR);
const stats=d=>{const s=C.deserialize(plain(d));C.refreshPlacementGeometry(s);return {s,S:C.computeStats(s)};},A=stats(apc),T=stats(tur),part=(d,id)=>d.parts.find(p=>p.id===id);
const ring=tur.parts.find(p=>p.label==='砲塔・台座の環').id,mount=tur.parts.find(p=>p.label==='砲塔の旋回台'),turret=new Set([ring,mount.id,...mount.motion.members.parts]),gun=mount.motion.members.fits;

test('it is bundled as the Empire\'s vehicle, of the same generation as the others',()=>{
 const b=data.blueprints[APC];assert.deepEqual(plain(b.listing),{name:'Chariot LAVr (APC)',short:'Chariot APC'/* 2026-12-30 the short name of data/examples/names.json stands beside it */,faction:'empire',len:11.85,cls:'車両',craft:true,vehicle:true});assert.equal(apc.techGen,tur.techGen);assert.equal(data.designs[APC],undefined);
 assert.equal(fs.existsSync(path.join(root,F.combatPath(APC))),false);assert.ok(fs.existsSync(path.join(root,b.battle.url)));
});
test('a squad of ten rides: three seats for the crew, seven or more for the men, by the game\'s own rule',()=>{
 const room=A.s.parts.filter(p=>p.k==='hangar'&&p.troopSeats).sort((a,b)=>b.c[0]-a.c[0]),n=Math.floor(room.reduce((v,p)=>v+C.partVolume(p),0)/C.TROOP_SEAT_M3+1e-9);assert.equal(room.length,2,'the room and the way out behind its door (2026-12-30, docs/doors-that-open-2026-12-30.md)');
 assert.equal(A.S.seats,3);assert.equal(A.S.crew,3,'nobody else is asked for');assert.equal(A.S.seatTroops,n);assert.ok(n>=7,`${n} seats`);
 const v=R.VEHICLES['dv_'+APC],p=G.vehicleProfile('dv_'+APC);assert.deepEqual([v.crew,v.seats,p.crew,p.troops],[3,n,3,n]);assert.ok(v.crew+v.seats>=10);
 assert.ok(apc.parts.some(q=>q.k==='cockpit'&&/分隊長/.test(q.label)),'the commander is the squad leader');
 // the room lies right behind the boarding door, with nothing of the machinery between them, and reaches the commander's seat
 const r=room[0],out=room[1],x0=out.c[0]-out.room[0]/2,x1=r.c[0]+r.room[0]/2,door=part(apc,tur.parts.find(q=>q.label==='艇尾・乗降扉').id),lead=apc.parts.find(q=>/車長席/.test(q.label));
 assert.ok(x0-(door.c[0]+door.s[0]/2)<.1,'door');assert.ok(r.c[0]-r.room[0]/2-(out.c[0]+out.room[0]/2)<.05,'one way through');assert.ok(lead.c[0]-lead.room[0]/2-x1<.6/* .2 till the door took its share of the room */,'commander');
 for(const q of apc.parts)if(q.room&&q!==part(apc,r.id)&&q!==part(apc,out.id)&&q.k!=='cockpit'){const hit=[0,1,2].every(i=>{const e=[0,2,1][i];return Math.abs(q.c[i]-r.c[i])<(q.room[e]+r.room[e])/2-1e-6;});assert.ok(!hit,q.label+' stands in the room');}
});
test('the turret and its gun are gone, the belly gun is as it was',()=>{
 for(const id of turret)assert.equal(part(apc,id),undefined,part(tur,id).label);for(const id of gun)assert.ok(!apc.fits.some(f=>f.id===id));
 assert.ok(!apc.parts.some(p=>/砲塔|主砲/.test(p.label||''))&&!apc.groups.some(g=>/砲塔/.test(g.name)));for(const g of apc.groups)for(const id of g.parts)assert.ok(part(apc,id),`${g.name} ${id}`);
 assert.deepEqual(apc.fits.map(f=>f.id),tur.fits.filter(f=>!gun.includes(f.id)).map(f=>f.id));assert.equal(apc.fits.length,1);const was=tur.fits.find(f=>f.id===apc.fits[0].id);for(const k of ['k','p','boreM','barrelM','rateHz','fire','techGen'])assert.deepEqual(apc.fits[0][k],was[k],k);
 const g=data.blueprints[APC].ground.guns,t=data.blueprints[TUR].ground.guns;assert.equal(g.length,1);assert.equal(g[0].kt,t[1].kt);
});
test('every other piece of the body is the turret version\'s own, and none is added',()=>{
 const shape=p=>['struct','traverse'].includes(p.k),body=tur.parts.filter(p=>shape(p)&&!turret.has(p.id));assert.deepEqual(apc.parts.filter(shape).map(p=>p.id),body.map(p=>p.id));for(const p of body)assert.deepEqual(part(apc,p.id),p,p.label);
 assert.deepEqual(apc.armor,tur.armor);assert.deepEqual(apc.hatches,tur.hatches);assert.deepEqual(apc.hatches.map(h=>[h.face,h.door,h.leaf]),[['aft','flap','parts']]);assert.ok(apc.parts.every(p=>part(tur,p.id)),'no part of its own');
 // moved or resized inside: the men's room and the main cell, which keeps its volume
 const moved=apc.parts.filter(p=>JSON.stringify([p.c,p.room])!==JSON.stringify([part(tur,p.id).c,part(tur,p.id).room])).map(p=>p.k).sort();assert.deepEqual(moved,['chargeStore','hangar']);
 assert.ok(Math.abs(A.S.mainCharge.m3/T.S.mainCharge.m3-1)<.01);
 // the roof under the ring is the cabin's own closed plating: a line straight down anywhere in the ring meets it
 const cab=A.s.parts.find(p=>p.label==='船室・装甲殻'),R0=part(tur,ring),v=cab.mesh.v.map(p=>[cab.c[0]+p[0]*cab.s[0],cab.c[1]+p[1]*cab.s[2],cab.c[2]+p[2]*cab.s[1]]);
 const over=(x,z)=>{let top=-Infinity;for(const f of cab.mesh.f)for(let i=1;i+1<f.length;i++){const [a,b,c]=[v[f[0]],v[f[i]],v[f[i+1]]],D=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]);if(Math.abs(D)<1e-9)continue;const u=((x-a[0])*(c[2]-a[2])-(c[0]-a[0])*(z-a[2]))/D,w=((b[0]-a[0])*(z-a[2])-(x-a[0])*(b[2]-a[2]))/D;if(u>=-1e-9&&w>=-1e-9&&u+w<=1+1e-9)top=Math.max(top,a[1]+u*(b[1]-a[1])+w*(c[1]-a[1]));}return top;};
 for(let i=0;i<24;i++)for(const k of [0,.5,.85]){const a=i/24*2*Math.PI,x=R0.c[0]+Math.cos(a)*R0.s[0]/2*k,z=R0.c[2]+Math.sin(a)*R0.s[1]/2*k,y=over(x,z);assert.ok(y>2.9&&y<=R0.c[1],`open roof at ${x.toFixed(2)}, ${z.toFixed(2)}: ${y}`);}
});
test('all its parts and its gun are ones anybody can pick',()=>{
 for(const p of apc.parts){assert.ok(C.PARTS[p.k]||['struct','traverse'].includes(p.k),p.k);assert.ok(!p.skinAsset&&p.form!=='reference'&&!p.equipmentId,p.label);assert.ok(tur.parts.some(q=>q.k===p.k),p.k);}for(const f of apc.fits)assert.ok(C.FITS[f.k],f.k);
 assert.ok(!Object.keys(C.PARTS).concat(Object.keys(C.FITS)).some(k=>/apc|chariot/i.test(k)));
});
test('it drives as the turret version, with no warning that one has not',()=>{
 const code=S=>S.warnings.filter(w=>w.lv!=='info').map(w=>w.text);assert.deepEqual(plain(code(A.S)),plain(code(T.S)));assert.equal((A.S.ungrounded?.parts||[]).length,0);assert.equal(A.s.fits.filter(f=>f.float).length,0);assert.ok(!Object.values(A.S.info).some(i=>i?.overlap));
 assert.ok(A.S.mass<T.S.mass);const a=data.blueprints[APC].ground,t=data.blueprints[TUR].ground;assert.ok(a.hover>=t.hover);assert.ok(a.dims[2]<t.dims[2]-.7);for(const f of ['front','side','rear'])assert.ok(a.armor[f]>=t.armor[f]-.5,f);
 const p=G.vehicleProfile('dv_'+APC),q=G.vehicleProfile('dv_'+TUR);assert.equal(p.drive,q.drive);assert.equal(p.slope,q.slope);assert.ok(p.speed>=q.speed);assert.ok(A.S.MGLT>=T.S.MGLT*.99);
});
